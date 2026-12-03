package de.folio.ebookleser

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import de.folio.ebookleser.data.EpubImporter
import de.folio.ebookleser.data.LibraryRepository
import de.folio.ebookleser.model.Annotation
import de.folio.ebookleser.model.Book
import de.folio.ebookleser.model.Bookmark
import de.folio.ebookleser.model.HighlightColor
import de.folio.ebookleser.model.ReaderSettings
import de.folio.ebookleser.tts.NativeSpeechController
import de.folio.ebookleser.ui.LibraryScreen
import de.folio.ebookleser.ui.ReaderScreen
import de.folio.ebookleser.ui.theme.FolioAppTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.UUID

class MainActivity : ComponentActivity() {
    private lateinit var repository: LibraryRepository
    private lateinit var speechController: NativeSpeechController
    private var incomingBookUri by mutableStateOf<Uri?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        repository = LibraryRepository(this)
        speechController = NativeSpeechController(this)

        if (intent?.action == Intent.ACTION_VIEW) {
            val uri = intent.data
            if (uri != null && uri.scheme in setOf("content", "file")) {
                incomingBookUri = uri
            }
        }

        setContent {
            FolioAppTheme {
                val scope = rememberCoroutineScope()
                var books by remember { mutableStateOf(repository.loadBooks()) }
                var bookmarks by remember { mutableStateOf(repository.loadBookmarks()) }
                var annotations by remember { mutableStateOf(repository.loadAnnotations()) }
                var settings by remember { mutableStateOf(repository.loadSettings()) }

                var activeBookId by remember { mutableStateOf<String?>(null) }
                var openChapterIdx by remember { mutableIntStateOf(0) }
                var openBlockIdx by remember { mutableIntStateOf(0) }
                var isImporting by remember { mutableStateOf(false) }
                var importError by remember { mutableStateOf<String?>(null) }

                fun importUri(uri: Uri) {
                    scope.launch {
                        isImporting = true
                        importError = null
                        try {
                            val imported = withContext(Dispatchers.IO) {
                                EpubImporter.importFromUri(applicationContext, uri)
                            }
                            val updated = listOf(imported) + books
                            books = updated
                            withContext(Dispatchers.IO) { repository.saveBooks(updated) }
                            openChapterIdx = 0
                            openBlockIdx = 0
                            activeBookId = imported.id
                        } catch (err: Exception) {
                            importError = err.message ?: "Die Datei konnte nicht importiert werden."
                        } finally {
                            isImporting = false
                        }
                    }
                }

                LaunchedEffect(incomingBookUri) {
                    val uri = incomingBookUri ?: return@LaunchedEffect
                    incomingBookUri = null
                    importUri(uri)
                }

                val filePickerLauncher = rememberLauncherForActivityResult(
                    contract = ActivityResultContracts.OpenDocument(),
                ) { uri ->
                    if (uri != null) {
                        importUri(uri)
                    }
                }

                val activeBook = remember(books, activeBookId) {
                    books.firstOrNull { it.id == activeBookId }
                }

                if (activeBook != null) {
                    ReaderScreen(
                        book = activeBook,
                        initialChapterIndex = openChapterIdx,
                        initialBlockIndex = openBlockIdx,
                        bookmarks = bookmarks,
                        annotations = annotations,
                        settings = settings,
                        speechController = speechController,
                        onUpdateSettings = { next: ReaderSettings ->
                            settings = next
                            repository.saveSettings(next)
                        },
                        onUpdateProgress = { bookId, chIdx, bIdx, progress ->
                            val target = books.firstOrNull { it.id == bookId } ?: return@ReaderScreen
                            if (target.currentChapterIndex != chIdx || target.scrollProgress != progress) {
                                val updatedList = books.map { b ->
                                    if (b.id == bookId) {
                                        b.copy(
                                            currentChapterIndex = chIdx,
                                            currentBlockIndex = bIdx,
                                            scrollProgress = progress,
                                            lastReadAt = System.currentTimeMillis(),
                                        )
                                    } else b
                                }
                                books = updatedList
                                scope.launch(Dispatchers.IO) { repository.saveBooks(updatedList) }
                            }
                        },
                        onToggleBookmark = { chIdx, bIdx, excerpt ->
                            val existing = bookmarks.firstOrNull {
                                it.bookId == activeBook.id && it.chapterIndex == chIdx
                            }
                            val nextBookmarks = if (existing != null) {
                                bookmarks.filterNot { it.id == existing.id }
                            } else {
                                val label = activeBook.chapters.getOrNull(chIdx)?.title ?: "Kapitel ${chIdx + 1}"
                                listOf(
                                    Bookmark(
                                        id = "bm-${UUID.randomUUID()}",
                                        bookId = activeBook.id,
                                        chapterIndex = chIdx,
                                        blockIndex = bIdx,
                                        label = label,
                                        excerpt = excerpt,
                                    )
                                ) + bookmarks
                            }
                            bookmarks = nextBookmarks
                            scope.launch(Dispatchers.IO) { repository.saveBookmarks(nextBookmarks) }
                        },
                        onDeleteBookmark = { id ->
                            val next = bookmarks.filterNot { it.id == id }
                            bookmarks = next
                            scope.launch(Dispatchers.IO) { repository.saveBookmarks(next) }
                        },
                        onAddAnnotation = { chIdx, bIdx, excerpt, note, color: HighlightColor ->
                            val next = listOf(
                                Annotation(
                                    id = "ann-${UUID.randomUUID()}",
                                    bookId = activeBook.id,
                                    chapterIndex = chIdx,
                                    blockIndex = bIdx,
                                    excerpt = excerpt,
                                    note = note,
                                    color = color,
                                )
                            ) + annotations
                            annotations = next
                            scope.launch(Dispatchers.IO) { repository.saveAnnotations(next) }
                        },
                        onDeleteAnnotation = { id ->
                            val next = annotations.filterNot { it.id == id }
                            annotations = next
                            scope.launch(Dispatchers.IO) { repository.saveAnnotations(next) }
                        },
                        onExit = { activeBookId = null },
                    )
                } else {
                    LibraryScreen(
                        books = books,
                        bookmarks = bookmarks,
                        annotations = annotations,
                        isImporting = isImporting,
                        importError = importError,
                        onDismissError = { importError = null },
                        onImportClick = {
                            filePickerLauncher.launch(
                                arrayOf(
                                    "application/epub+zip",
                                    "text/plain",
                                    "text/markdown",
                                    "text/html",
                                    "application/octet-stream",
                                    "*/*",
                                )
                            )
                        },
                        onOpenBook = { book: Book, chIdx: Int, bIdx: Int ->
                            openChapterIdx = chIdx
                            openBlockIdx = bIdx
                            activeBookId = book.id
                            val updatedList = books.map {
                                if (it.id == book.id) it.copy(lastReadAt = System.currentTimeMillis()) else it
                            }
                            books = updatedList
                            scope.launch(Dispatchers.IO) { repository.saveBooks(updatedList) }
                        },
                        onDeleteBook = { id ->
                            val removedBook = books.firstOrNull { it.id == id }
                            val nextBooks = books.filterNot { it.id == id }
                            val nextBookmarks = bookmarks.filterNot { it.bookId == id }
                            val nextAnnotations = annotations.filterNot { it.bookId == id }
                            books = nextBooks
                            bookmarks = nextBookmarks
                            annotations = nextAnnotations
                            scope.launch(Dispatchers.IO) {
                                repository.deleteCoverFileIfConfined(removedBook?.coverFilePath)
                                repository.saveBooks(nextBooks)
                                repository.saveBookmarks(nextBookmarks)
                                repository.saveAnnotations(nextAnnotations)
                            }
                        },
                        onDeleteBookmark = { id ->
                            val next = bookmarks.filterNot { it.id == id }
                            bookmarks = next
                            scope.launch(Dispatchers.IO) { repository.saveBookmarks(next) }
                        },
                        onDeleteAnnotation = { id ->
                            val next = annotations.filterNot { it.id == id }
                            annotations = next
                            scope.launch(Dispatchers.IO) { repository.saveAnnotations(next) }
                        },
                    )
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.action == Intent.ACTION_VIEW) {
            val uri = intent.data
            if (uri != null && uri.scheme in setOf("content", "file")) {
                incomingBookUri = uri
            }
        }
    }

    override fun onDestroy() {
        speechController.shutdown()
        super.onDestroy()
    }
}
