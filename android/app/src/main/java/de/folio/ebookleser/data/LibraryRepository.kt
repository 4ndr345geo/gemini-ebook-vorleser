package de.folio.ebookleser.data

import android.content.Context
import de.folio.ebookleser.model.Annotation
import de.folio.ebookleser.model.BlockType
import de.folio.ebookleser.model.Book
import de.folio.ebookleser.model.BookBlock
import de.folio.ebookleser.model.BookFormat
import de.folio.ebookleser.model.Bookmark
import de.folio.ebookleser.model.Chapter
import de.folio.ebookleser.model.HighlightColor
import de.folio.ebookleser.model.ReaderFontFamily
import de.folio.ebookleser.model.ReaderLayoutMode
import de.folio.ebookleser.model.ReaderSettings
import de.folio.ebookleser.model.ReaderTheme
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class LibraryRepository(context: Context) {
    private val appContext = context.applicationContext
    private val prefs = appContext.getSharedPreferences("folio_reader_prefs", Context.MODE_PRIVATE)
    private val coversDir = File(appContext.filesDir, "covers")
    private val booksFile = File(appContext.filesDir, "books_v1.json")
    private val bookmarksFile = File(appContext.filesDir, "bookmarks_v1.json")
    private val annotationsFile = File(appContext.filesDir, "annotations_v1.json")

    companion object {
        private const val MAX_PERSISTED_JSON_BYTES = 32L * 1024 * 1024 // 32 MB
    }

    private fun isConfinedCoverPath(path: String?): Boolean {
        if (path.isNullOrBlank()) return false
        return runCatching {
            val base = coversDir.canonicalPath + File.separator
            val target = File(path).canonicalPath
            target.startsWith(base)
        }.getOrDefault(false)
    }

    fun deleteCoverFileIfConfined(path: String?) {
        if (!isConfinedCoverPath(path)) return
        runCatching { File(path!!).delete() }
    }

    private fun readBoundedJsonText(file: File): String? {
        if (!file.exists() || file.length() > MAX_PERSISTED_JSON_BYTES) return null
        return file.readText(Charsets.UTF_8)
    }

    private fun writeAtomicText(target: File, content: String) {
        val parent = target.parentFile ?: appContext.filesDir
        if (!parent.exists()) parent.mkdirs()
        val tmp = File(parent, "${target.name}.tmp")
        tmp.writeText(content, Charsets.UTF_8)
        if (!tmp.renameTo(target)) {
            target.writeText(content, Charsets.UTF_8)
            tmp.delete()
        }
    }

    fun loadSettings(): ReaderSettings {
        val themeName = prefs.getString("theme", ReaderTheme.BUETTEN.name)
        val fontName = prefs.getString("fontFamily", ReaderFontFamily.SERIF.name)
        val layoutName = prefs.getString("layoutMode", ReaderLayoutMode.SEITENWEISE.name)

        return ReaderSettings(
            theme = runCatching { ReaderTheme.valueOf(themeName ?: "") }.getOrDefault(ReaderTheme.BUETTEN),
            fontFamily = runCatching { ReaderFontFamily.valueOf(fontName ?: "") }.getOrDefault(ReaderFontFamily.SERIF),
            fontSize = prefs.getInt("fontSize", 19).coerceIn(13, 30),
            lineHeightMultiplier = prefs.getFloat("lineHeightMultiplier", 1.72f).coerceIn(1.35f, 2.2f),
            layoutMode = runCatching { ReaderLayoutMode.valueOf(layoutName ?: "") }.getOrDefault(ReaderLayoutMode.SEITENWEISE),
            speechRate = prefs.getFloat("speechRate", 1.0f).coerceIn(0.6f, 2.0f),
            speechPitch = prefs.getFloat("speechPitch", 1.0f).coerceIn(0.6f, 1.5f),
            speechVoiceName = prefs.getString("speechVoiceName", "")?.take(250) ?: "",
            speechDurationMinutes = prefs.getInt("speechDurationMinutes", 15).coerceIn(0, 180),
        )
    }

    fun saveSettings(settings: ReaderSettings) {
        prefs.edit()
            .putString("theme", settings.theme.name)
            .putString("fontFamily", settings.fontFamily.name)
            .putString("layoutMode", settings.layoutMode.name)
            .putInt("fontSize", settings.fontSize.coerceIn(13, 30))
            .putFloat("lineHeightMultiplier", settings.lineHeightMultiplier.coerceIn(1.35f, 2.2f))
            .putFloat("speechRate", settings.speechRate.coerceIn(0.6f, 2.0f))
            .putFloat("speechPitch", settings.speechPitch.coerceIn(0.6f, 1.5f))
            .putString("speechVoiceName", settings.speechVoiceName.take(250))
            .putInt("speechDurationMinutes", settings.speechDurationMinutes.coerceIn(0, 180))
            .apply()
    }

    fun loadBooks(): List<Book> {
        val seeded = prefs.getBoolean("library_seeded_v1", false)
        if (!booksFile.exists()) {
            if (!seeded) {
                val initial = ClassicLibrary.createPreloadedBooks()
                saveBooks(initial)
                prefs.edit().putBoolean("library_seeded_v1", true).apply()
                return initial
            }
            return emptyList()
        }

        return runCatching {
            val raw = readBoundedJsonText(booksFile) ?: return emptyList()
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    parseBook(obj)?.let { add(it) }
                }
            }.sortedByDescending { it.lastReadAt ?: it.addedAt }
        }.getOrElse {
            ClassicLibrary.createPreloadedBooks()
        }
    }

    fun saveBooks(books: List<Book>) {
        val arr = JSONArray()
        books.forEach { arr.put(serializeBook(it)) }
        writeAtomicText(booksFile, arr.toString())
    }

    fun loadBookmarks(): List<Bookmark> {
        if (!bookmarksFile.exists()) return emptyList()
        return runCatching {
            val raw = readBoundedJsonText(bookmarksFile) ?: return emptyList()
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val id = obj.optString("id")
                    val bookId = obj.optString("bookId")
                    if (id.isNotBlank() && bookId.isNotBlank()) {
                        add(
                            Bookmark(
                                id = id,
                                bookId = bookId,
                                chapterIndex = obj.optInt("chapterIndex", 0).coerceAtLeast(0),
                                blockIndex = obj.optInt("blockIndex", 0).coerceAtLeast(0),
                                label = obj.optString("label", "Lesezeichen"),
                                excerpt = obj.optString("excerpt", ""),
                                createdAt = obj.optLong("createdAt", System.currentTimeMillis()),
                            )
                        )
                    }
                }
            }.sortedByDescending { it.createdAt }
        }.getOrDefault(emptyList())
    }

    fun saveBookmarks(bookmarks: List<Bookmark>) {
        val arr = JSONArray()
        bookmarks.forEach { bm ->
            arr.put(
                JSONObject().apply {
                    put("id", bm.id)
                    put("bookId", bm.bookId)
                    put("chapterIndex", bm.chapterIndex)
                    put("blockIndex", bm.blockIndex)
                    put("label", bm.label)
                    put("excerpt", bm.excerpt)
                    put("createdAt", bm.createdAt)
                }
            )
        }
        writeAtomicText(bookmarksFile, arr.toString())
    }

    fun loadAnnotations(): List<Annotation> {
        if (!annotationsFile.exists()) return emptyList()
        return runCatching {
            val raw = readBoundedJsonText(annotationsFile) ?: return emptyList()
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val id = obj.optString("id")
                    val bookId = obj.optString("bookId")
                    val excerpt = obj.optString("excerpt")
                    if (id.isNotBlank() && bookId.isNotBlank() && excerpt.isNotBlank()) {
                        val color = runCatching {
                            HighlightColor.valueOf(obj.optString("color", HighlightColor.AMBER.name))
                        }.getOrDefault(HighlightColor.AMBER)
                        add(
                            Annotation(
                                id = id,
                                bookId = bookId,
                                chapterIndex = obj.optInt("chapterIndex", 0).coerceAtLeast(0),
                                blockIndex = obj.optInt("blockIndex", 0).coerceAtLeast(0),
                                excerpt = excerpt,
                                note = obj.optString("note").takeIf { it.isNotBlank() },
                                color = color,
                                createdAt = obj.optLong("createdAt", System.currentTimeMillis()),
                            )
                        )
                    }
                }
            }.sortedByDescending { it.createdAt }
        }.getOrDefault(emptyList())
    }

    fun saveAnnotations(annotations: List<Annotation>) {
        val arr = JSONArray()
        annotations.forEach { ann ->
            arr.put(
                JSONObject().apply {
                    put("id", ann.id)
                    put("bookId", ann.bookId)
                    put("chapterIndex", ann.chapterIndex)
                    put("blockIndex", ann.blockIndex)
                    put("excerpt", ann.excerpt)
                    put("note", ann.note ?: "")
                    put("color", ann.color.name)
                    put("createdAt", ann.createdAt)
                }
            )
        }
        writeAtomicText(annotationsFile, arr.toString())
    }

    private fun serializeBook(book: Book): JSONObject {
        val chaptersArr = JSONArray()
        book.chapters.forEach { ch ->
            val blocksArr = JSONArray()
            ch.blocks.forEach { b ->
                blocksArr.put(
                    JSONObject().apply {
                        put("type", b.type.name)
                        put("text", b.text)
                        put("italic", b.italic)
                    }
                )
            }
            chaptersArr.put(
                JSONObject().apply {
                    put("id", ch.id)
                    put("title", ch.title)
                    put("subtitle", ch.subtitle ?: "")
                    put("wordCount", ch.wordCount)
                    put("blocks", blocksArr)
                }
            )
        }

        return JSONObject().apply {
            put("id", book.id)
            put("title", book.title)
            put("author", book.author)
            put("year", book.year ?: "")
            put("language", book.language)
            put("category", book.category)
            put("description", book.description)
            put("coverAsset", book.coverAsset ?: "")
            put("coverFilePath", book.coverFilePath ?: "")
            put("format", book.format.name)
            put("chapters", chaptersArr)
            put("totalWords", book.totalWords)
            put("currentChapterIndex", book.currentChapterIndex)
            put("currentBlockIndex", book.currentBlockIndex)
            put("scrollProgress", book.scrollProgress)
            put("addedAt", book.addedAt)
            put("lastReadAt", book.lastReadAt ?: -1L)
            put("isPreloaded", book.isPreloaded)
        }
    }

    private fun parseBook(obj: JSONObject): Book? {
        val id = obj.optString("id")
        val title = obj.optString("title")
        val chArr = obj.optJSONArray("chapters") ?: return null
        if (id.isBlank() || title.isBlank() || chArr.length() == 0) return null

        val chapters = buildList {
            for (c in 0 until chArr.length()) {
                val cObj = chArr.optJSONObject(c) ?: continue
                val bArr = cObj.optJSONArray("blocks") ?: continue
                val blocks = buildList {
                    for (b in 0 until bArr.length()) {
                        val bObj = bArr.optJSONObject(b) ?: continue
                        val type = runCatching {
                            BlockType.valueOf(bObj.optString("type", BlockType.PARAGRAPH.name))
                        }.getOrDefault(BlockType.PARAGRAPH)
                        add(
                            BookBlock(
                                type = type,
                                text = bObj.optString("text"),
                                italic = bObj.optBoolean("italic", false),
                            )
                        )
                    }
                }
                add(
                    Chapter(
                        id = cObj.optString("id", "ch-${c + 1}"),
                        title = cObj.optString("title", "Kapitel ${c + 1}"),
                        subtitle = cObj.optString("subtitle").takeIf { it.isNotBlank() },
                        blocks = blocks,
                        wordCount = cObj.optInt("wordCount", 0).coerceAtLeast(0),
                    )
                )
            }
        }
        if (chapters.isEmpty()) return null

        val lastRead = obj.optLong("lastReadAt", -1L).takeIf { it > 0 }
        return Book(
            id = id,
            title = title,
            author = obj.optString("author", "Unbekannter Autor"),
            year = obj.optString("year").takeIf { it.isNotBlank() },
            language = obj.optString("language", "Deutsch"),
            category = obj.optString("category", "Buch"),
            description = obj.optString("description", ""),
            coverAsset = obj.optString("coverAsset").takeIf { it.isNotBlank() && it.startsWith("covers/") && !it.contains("..") },
            coverFilePath = obj.optString("coverFilePath").takeIf { isConfinedCoverPath(it) },
            format = runCatching {
                BookFormat.valueOf(obj.optString("format", BookFormat.KLASSIKER.name))
            }.getOrDefault(BookFormat.KLASSIKER),
            chapters = chapters,
            totalWords = obj.optInt("totalWords", 0).coerceAtLeast(1),
            currentChapterIndex = obj.optInt("currentChapterIndex", 0).coerceIn(0, chapters.lastIndex),
            currentBlockIndex = obj.optInt("currentBlockIndex", 0).coerceAtLeast(0),
            scrollProgress = obj.optInt("scrollProgress", 0).coerceIn(0, 100),
            addedAt = obj.optLong("addedAt", System.currentTimeMillis()),
            lastReadAt = lastRead,
            isPreloaded = obj.optBoolean("isPreloaded", false),
        )
    }
}
