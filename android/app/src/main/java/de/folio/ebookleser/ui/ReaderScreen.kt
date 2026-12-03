package de.folio.ebookleser.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.FormatListBulleted
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.BookmarkBorder
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.TextFields
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.rememberSliderState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.folio.ebookleser.BuildConfig
import de.folio.ebookleser.model.Annotation
import de.folio.ebookleser.model.BlockType
import de.folio.ebookleser.model.Book
import de.folio.ebookleser.model.BookBlock
import de.folio.ebookleser.model.Bookmark
import de.folio.ebookleser.model.HighlightColor
import de.folio.ebookleser.model.ReaderFontFamily
import de.folio.ebookleser.model.ReaderLayoutMode
import de.folio.ebookleser.model.ReaderSettings
import de.folio.ebookleser.model.ReaderTheme
import de.folio.ebookleser.tts.NativeSpeechController
import de.folio.ebookleser.ui.theme.FolioPalette
import de.folio.ebookleser.ui.theme.paletteForTheme
import de.folio.ebookleser.ui.theme.toComposeFontFamily
import kotlinx.coroutines.launch
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.roundToInt

private data class PageBlockSlice(
    val blockIndex: Int,
    val block: BookBlock,
)

private data class ReaderPage(
    val chapterIndex: Int,
    val chapterTitle: String,
    val chapterSubtitle: String?,
    val showChapterHeader: Boolean,
    val blocks: List<PageBlockSlice>,
)

private enum class ReaderSheetMode {
    NONE,
    SETTINGS,
    TOC,
    SEARCH,
    NOTES,
}

private data class VoiceProfile(
    val label: String,
    val pitch: Float,
    val rate: Float,
)

private val VOICE_PROFILES = listOf(
    VoiceProfile("Klar & Neutral", 1.0f, 1.0f),
    VoiceProfile("Tief & Ruhig", 0.84f, 0.95f),
    VoiceProfile("Hell & Lebhaft", 1.14f, 1.04f),
    VoiceProfile("Warm & Getragen", 0.92f, 0.92f),
)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalFoundationApi::class, ExperimentalLayoutApi::class)
@Composable
fun ReaderScreen(
    book: Book,
    initialChapterIndex: Int,
    initialBlockIndex: Int,
    bookmarks: List<Bookmark>,
    annotations: List<Annotation>,
    settings: ReaderSettings,
    speechController: NativeSpeechController,
    onUpdateSettings: (ReaderSettings) -> Unit,
    onUpdateProgress: (String, Int, Int, Int) -> Unit,
    onToggleBookmark: (Int, Int, String) -> Unit,
    onDeleteBookmark: (String) -> Unit,
    onAddAnnotation: (Int, Int, String, String?, HighlightColor) -> Unit,
    onDeleteAnnotation: (String) -> Unit,
    onExit: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val palette = paletteForTheme(settings.theme)
    val readerFont = settings.fontFamily.toComposeFontFamily()

    var chapterIndex by remember(book.id) {
        mutableIntStateOf(initialChapterIndex.coerceIn(0, book.chapters.lastIndex))
    }
    var speechBarOpen by remember { mutableStateOf(false) }
    var sheetMode by remember { mutableStateOf(ReaderSheetMode.NONE) }
    var blockMenuTarget by remember { mutableStateOf<Pair<Int, BookBlock>?>(null) }
    var noteDraft by remember { mutableStateOf("") }
    var selectedHighlightColor by remember { mutableStateOf(HighlightColor.AMBER) }

    val currentChapter = book.chapters.getOrElse(chapterIndex) { book.chapters.first() }
    val bookBookmarks = remember(bookmarks, book.id) { bookmarks.filter { it.bookId == book.id } }
    val bookAnnotations = remember(annotations, book.id) { annotations.filter { it.bookId == book.id } }
    val chapterAnnotations = remember(bookAnnotations, chapterIndex) {
        bookAnnotations.filter { it.chapterIndex == chapterIndex }
    }
    val isChapterBookmarked = remember(bookBookmarks, chapterIndex) {
        bookBookmarks.any { it.chapterIndex == chapterIndex }
    }

    // Bind active chapter to native TTS controller
    LaunchedEffect(book.id, chapterIndex) {
        speechController.bindChapter(
            chapter = currentChapter,
            bookLanguage = book.language,
            onChapterFinished = {
                if (chapterIndex < book.chapters.lastIndex) {
                    chapterIndex++
                } else {
                    speechController.stop()
                }
            },
        )
    }

    LaunchedEffect(
        settings.speechVoiceName,
        settings.speechRate,
        settings.speechPitch,
        settings.speechDurationMinutes,
    ) {
        speechController.updateParameters(
            voiceName = settings.speechVoiceName,
            rate = settings.speechRate,
            pitch = settings.speechPitch,
            durationMinutes = settings.speechDurationMinutes,
        )
    }

    DisposableEffect(Unit) {
        onDispose {
            speechController.stop()
        }
    }

    val scrollProgressPercent = remember(book, chapterIndex) {
        val wordsBefore = book.chapters.take(chapterIndex).sumOf { it.wordCount }
        val total = max(1, book.totalWords)
        val pct = ((wordsBefore + currentChapter.wordCount * 0.5) / total * 100.0).roundToInt()
        pct.coerceIn(1, 100)
    }

    LaunchedEffect(book.id, chapterIndex, scrollProgressPercent) {
        onUpdateProgress(book.id, chapterIndex, 0, scrollProgressPercent)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(palette.background)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        // Top Reader Bar
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 6.dp, vertical = 4.dp),
        ) {
            IconButton(onClick = {
                speechController.stop()
                onExit()
            }) {
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                    contentDescription = "Zurück zur Bibliothek",
                    tint = palette.ink,
                )
            }

            Column(
                modifier = Modifier
                    .weight(1f)
                    .padding(horizontal = 4.dp),
            ) {
                Text(
                    text = book.title,
                    fontFamily = FontFamily.Serif,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = palette.ink,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = currentChapter.title,
                    fontSize = 11.sp,
                    color = palette.muted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { sheetMode = ReaderSheetMode.TOC }) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.FormatListBulleted,
                        contentDescription = "Inhaltsverzeichnis",
                        tint = palette.muted,
                        modifier = Modifier.size(20.dp),
                    )
                }
                IconButton(onClick = { sheetMode = ReaderSheetMode.SEARCH }) {
                    Icon(
                        imageVector = Icons.Default.Search,
                        contentDescription = "Suchen",
                        tint = palette.muted,
                        modifier = Modifier.size(20.dp),
                    )
                }
                IconButton(onClick = {
                    val firstParaIdx = currentChapter.blocks.indexOfFirst { it.type == BlockType.PARAGRAPH }.coerceAtLeast(0)
                    val excerpt = currentChapter.blocks.getOrNull(firstParaIdx)?.text?.take(140) ?: currentChapter.title
                    onToggleBookmark(chapterIndex, firstParaIdx, excerpt)
                }) {
                    Icon(
                        imageVector = if (isChapterBookmarked) Icons.Default.Bookmark else Icons.Default.BookmarkBorder,
                        contentDescription = "Lesezeichen",
                        tint = if (isChapterBookmarked) palette.accent else palette.muted,
                        modifier = Modifier.size(20.dp),
                    )
                }
                IconButton(onClick = {
                    speechBarOpen = !speechBarOpen
                    if (speechBarOpen) speechController.refreshVoices()
                }) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.VolumeUp,
                        contentDescription = "Vorlesen",
                        tint = if (speechBarOpen || speechController.isPlaying) palette.accent else palette.muted,
                        modifier = Modifier.size(20.dp),
                    )
                }
                IconButton(onClick = { sheetMode = ReaderSheetMode.SETTINGS }) {
                    Icon(
                        imageVector = Icons.Default.TextFields,
                        contentDescription = "Schrift und Papier",
                        tint = palette.muted,
                        modifier = Modifier.size(20.dp),
                    )
                }
            }
        }

        LinearProgressIndicator(
            progress = { scrollProgressPercent / 100f },
            color = palette.accent,
            trackColor = palette.border,
            modifier = Modifier
                .fillMaxWidth()
                .height(2.dp),
        )

        // Expandable Native Android Voice Narration Panel
        AnimatedVisibility(visible = speechBarOpen) {
            SpeechControlPanel(
                palette = palette,
                settings = settings,
                speechController = speechController,
                onUpdateSettings = onUpdateSettings,
                onClose = {
                    speechController.stop()
                    speechBarOpen = false
                },
            )
        }

        // Main Reading Area
        if (settings.layoutMode == ReaderLayoutMode.SEITENWEISE) {
            BoxWithConstraints(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
            ) {
                val widthDp = maxWidth.value
                val heightDp = maxHeight.value
                val pages = remember(
                    book.id,
                    widthDp,
                    heightDp,
                    settings.fontSize,
                    settings.lineHeightMultiplier,
                    settings.fontFamily,
                ) {
                    paginateBook(
                        book = book,
                        availableWidthDp = widthDp - 44f,
                        availableHeightDp = heightDp - 78f,
                        fontSizeSp = settings.fontSize.toFloat(),
                        lineHeightMultiplier = settings.lineHeightMultiplier,
                    )
                }

                val initialPagerIdx = remember(book.id, pages) {
                    val exactBlockIdx = if (initialBlockIndex > 0) {
                        pages.indexOfFirst {
                            it.chapterIndex == chapterIndex &&
                                it.blocks.any { slice -> slice.blockIndex == initialBlockIndex }
                        }
                    } else {
                        -1
                    }
                    if (exactBlockIdx >= 0) exactBlockIdx
                    else pages.indexOfFirst { it.chapterIndex >= chapterIndex }.coerceAtLeast(0)
                }
                val pagerState = rememberPagerState(
                    initialPage = initialPagerIdx,
                    pageCount = { max(1, pages.size) },
                )

                // Keep active chapter synced with horizontal page swiping
                LaunchedEffect(pagerState.currentPage, pages) {
                    val page = pages.getOrNull(pagerState.currentPage)
                    if (page != null && page.chapterIndex != chapterIndex) {
                        chapterIndex = page.chapterIndex
                    }
                    if (pages.isNotEmpty()) {
                        val pagePct = (((pagerState.currentPage + 1).toFloat() / pages.size) * 100f).roundToInt().coerceIn(1, 100)
                        onUpdateProgress(book.id, page?.chapterIndex ?: chapterIndex, 0, pagePct)
                    }
                }

                // Jump pager when chapter changes externally (TOC / next chapter from TTS / search)
                LaunchedEffect(chapterIndex, pages) {
                    val currentPageObj = pages.getOrNull(pagerState.currentPage)
                    if (currentPageObj?.chapterIndex != chapterIndex) {
                        val targetIdx = pages.indexOfFirst { it.chapterIndex == chapterIndex }
                        if (targetIdx >= 0) {
                            pagerState.scrollToPage(targetIdx)
                        }
                    }
                }

                // Auto-turn page as native TTS speaks paragraphs
                LaunchedEffect(speechController.activeBlockIndex, chapterIndex, pages) {
                    val activeIdx = speechController.activeBlockIndex ?: return@LaunchedEffect
                    val pageIdx = pages.indexOfFirst { page ->
                        page.chapterIndex == chapterIndex &&
                            page.blocks.any { it.blockIndex == activeIdx }
                    }
                    if (pageIdx >= 0 && pageIdx != pagerState.currentPage) {
                        pagerState.animateScrollToPage(pageIdx)
                    }
                }

                Column(modifier = Modifier.fillMaxSize()) {
                    HorizontalPager(
                        state = pagerState,
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth(),
                    ) { pageIdx ->
                        val page = pages.getOrNull(pageIdx)
                        if (page != null) {
                            val pageAnns = remember(bookAnnotations, page.chapterIndex) {
                                bookAnnotations.filter { it.chapterIndex == page.chapterIndex }
                            }
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .padding(horizontal = 22.dp, vertical = 14.dp),
                            ) {
                                Column(modifier = Modifier.fillMaxSize()) {
                                    if (page.showChapterHeader) {
                                        Text(
                                            text = "KAPITEL ${page.chapterIndex + 1} VON ${book.chapters.size}" +
                                                (page.chapterSubtitle?.let { " · $it" } ?: ""),
                                            fontSize = 10.sp,
                                            letterSpacing = 1.2.sp,
                                            color = palette.muted,
                                        )
                                        Spacer(Modifier.height(6.dp))
                                        Text(
                                            text = page.chapterTitle,
                                            fontFamily = FontFamily.Serif,
                                            fontSize = (settings.fontSize + 7).sp,
                                            lineHeight = ((settings.fontSize + 7) * 1.25f).sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = palette.ink,
                                        )
                                        Spacer(Modifier.height(10.dp))
                                        HorizontalDivider(color = palette.border)
                                        Spacer(Modifier.height(14.dp))
                                    }

                                    page.blocks.forEach { slice ->
                                        val blockHighlight = pageAnns.firstOrNull { it.blockIndex == slice.blockIndex }
                                        val isSpeaking =
                                            page.chapterIndex == chapterIndex &&
                                                speechController.activeBlockIndex == slice.blockIndex
                                        ReaderBlockItem(
                                            block = slice.block,
                                            fontSize = settings.fontSize,
                                            lineHeightMultiplier = settings.lineHeightMultiplier,
                                            fontFamily = readerFont,
                                            palette = palette,
                                            highlightColor = blockHighlight?.color,
                                            isSpeaking = isSpeaking,
                                            onLongPress = {
                                                noteDraft = ""
                                                selectedHighlightColor = HighlightColor.AMBER
                                                blockMenuTarget = slice.blockIndex to slice.block
                                            },
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // Bottom Paginated Footer
                    HorizontalDivider(color = palette.border)
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 4.dp),
                    ) {
                        TextButton(
                            enabled = pagerState.currentPage > 0,
                            onClick = {
                                scope.launch {
                                    if (pagerState.currentPage > 0) {
                                        pagerState.animateScrollToPage(pagerState.currentPage - 1)
                                    }
                                }
                            },
                        ) {
                            Icon(
                                Icons.AutoMirrored.Filled.KeyboardArrowLeft,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp),
                            )
                            Text("Zurück", fontSize = 12.sp)
                        }

                        val displayPct = (((pagerState.currentPage + 1).toFloat() / max(1, pages.size)) * 100f)
                            .roundToInt()
                            .coerceIn(1, 100)
                        Text(
                            text = "Seite ${pagerState.currentPage + 1} / ${max(1, pages.size)} · $displayPct %",
                            fontSize = 12.sp,
                            color = palette.muted,
                        )

                        TextButton(
                            enabled = pagerState.currentPage < pages.lastIndex,
                            onClick = {
                                scope.launch {
                                    if (pagerState.currentPage < pages.lastIndex) {
                                        pagerState.animateScrollToPage(pagerState.currentPage + 1)
                                    }
                                }
                            },
                        ) {
                            Text("Weiter", fontSize = 12.sp)
                            Icon(
                                Icons.AutoMirrored.Filled.KeyboardArrowRight,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }
                }
            }
        } else {
            // Vertical continuous mode ('FORTLAUFEND')
            val listState = rememberLazyListState()
            LaunchedEffect(chapterIndex, initialBlockIndex) {
                if (initialBlockIndex > 0) {
                    listState.animateScrollToItem(initialBlockIndex + 1)
                } else {
                    listState.scrollToItem(0)
                }
            }
            LaunchedEffect(speechController.activeBlockIndex) {
                val activeIdx = speechController.activeBlockIndex ?: return@LaunchedEffect
                listState.animateScrollToItem((activeIdx + 1).coerceIn(0, currentChapter.blocks.size))
            }

            LazyColumn(
                state = listState,
                contentPadding = PaddingValues(horizontal = 22.dp, vertical = 20.dp),
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
            ) {
                item {
                    Text(
                        text = "KAPITEL ${chapterIndex + 1} VON ${book.chapters.size}" +
                            (currentChapter.subtitle?.let { " · $it" } ?: ""),
                        fontSize = 10.sp,
                        letterSpacing = 1.2.sp,
                        color = palette.muted,
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = currentChapter.title,
                        fontFamily = FontFamily.Serif,
                        fontSize = (settings.fontSize + 8).sp,
                        lineHeight = ((settings.fontSize + 8) * 1.25f).sp,
                        fontWeight = FontWeight.SemiBold,
                        color = palette.ink,
                    )
                    Spacer(Modifier.height(12.dp))
                    HorizontalDivider(color = palette.border)
                    Spacer(Modifier.height(16.dp))
                }

                itemsIndexed(currentChapter.blocks) { idx, block ->
                    val blockHighlight = chapterAnnotations.firstOrNull { it.blockIndex == idx }
                    val isSpeaking = speechController.activeBlockIndex == idx
                    ReaderBlockItem(
                        block = block,
                        fontSize = settings.fontSize,
                        lineHeightMultiplier = settings.lineHeightMultiplier,
                        fontFamily = readerFont,
                        palette = palette,
                        highlightColor = blockHighlight?.color,
                        isSpeaking = isSpeaking,
                        onLongPress = {
                            noteDraft = ""
                            selectedHighlightColor = HighlightColor.AMBER
                            blockMenuTarget = idx to block
                        },
                    )
                }

                item {
                    Spacer(Modifier.height(16.dp))
                    HorizontalDivider(color = palette.border)
                    Spacer(Modifier.height(12.dp))
                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        OutlinedButton(
                            enabled = chapterIndex > 0,
                            onClick = { chapterIndex-- },
                        ) {
                            Text("Vorheriges Kapitel", fontSize = 12.sp)
                        }
                        if (chapterIndex < book.chapters.lastIndex) {
                            Button(
                                onClick = { chapterIndex++ },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = palette.accent,
                                    contentColor = palette.onAccent,
                                ),
                            ) {
                                Text("Nächstes Kapitel", fontSize = 12.sp)
                            }
                        } else {
                            OutlinedButton(onClick = onExit) {
                                Text("Buch abschließen", fontSize = 12.sp)
                            }
                        }
                    }
                    Spacer(Modifier.height(24.dp))
                }
            }
        }
    }

    // Long-press paragraph highlight / margin note / copy dialog
    blockMenuTarget?.let { (bIdx, block) ->
        AlertDialog(
            onDismissRequest = { blockMenuTarget = null },
            title = { Text("Absatz markieren oder vorlesen", fontSize = 16.sp) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = block.text.take(140) + if (block.text.length > 140) "…" else "",
                        fontFamily = FontFamily.Serif,
                        fontStyle = FontStyle.Italic,
                        fontSize = 13.sp,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        HighlightColor.entries.forEach { colorOption ->
                            val selected = selectedHighlightColor == colorOption
                            Box(
                                modifier = Modifier
                                    .size(28.dp)
                                    .clip(CircleShape)
                                    .background(Color(colorOption.hex))
                                    .border(
                                        width = if (selected) 2.5.dp else 1.dp,
                                        color = if (selected) palette.accent else Color.Gray,
                                        shape = CircleShape,
                                    )
                                    .clickable { selectedHighlightColor = colorOption },
                            )
                        }
                    }
                    OutlinedTextField(
                        value = noteDraft,
                        onValueChange = { noteDraft = it },
                        placeholder = { Text("Optionale Randnotiz…", fontSize = 13.sp) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        TextButton(onClick = {
                            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                            cm.setPrimaryClip(ClipData.newPlainText("Folio", block.text))
                            Toast.makeText(context, "Text kopiert", Toast.LENGTH_SHORT).show()
                            blockMenuTarget = null
                        }) {
                            Text("Kopieren", fontSize = 12.sp)
                        }
                        TextButton(onClick = {
                            speechBarOpen = true
                            speechController.jumpToBlock(bIdx)
                            blockMenuTarget = null
                        }) {
                            Text("Ab hier vorlesen", fontSize = 12.sp, color = palette.accent)
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    onAddAnnotation(
                        chapterIndex,
                        bIdx,
                        block.text.take(260),
                        noteDraft.trim().takeIf { it.isNotEmpty() },
                        selectedHighlightColor,
                    )
                    blockMenuTarget = null
                }) {
                    Text("Markieren", color = palette.accent)
                }
            },
            dismissButton = {
                TextButton(onClick = { blockMenuTarget = null }) {
                    Text("Schließen")
                }
            },
        )
    }

    // Bottom Sheets: Typography/Paper Settings, TOC, Search, Notes
    if (sheetMode != ReaderSheetMode.NONE) {
        ModalBottomSheet(
            onDismissRequest = { sheetMode = ReaderSheetMode.NONE },
            containerColor = palette.surface,
            contentColor = palette.ink,
        ) {
            when (sheetMode) {
                ReaderSheetMode.SETTINGS -> {
                    SettingsSheetContent(
                        settings = settings,
                        palette = palette,
                        notesAndBookmarksCount = bookAnnotations.size + bookBookmarks.size,
                        onOpenNotesSheet = { sheetMode = ReaderSheetMode.NOTES },
                        onUpdateSettings = onUpdateSettings,
                    )
                }
                ReaderSheetMode.TOC -> {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp)
                            .padding(bottom = 28.dp),
                    ) {
                        Text(
                            text = "Inhaltsverzeichnis",
                            fontFamily = FontFamily.Serif,
                            fontSize = 20.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Spacer(Modifier.height(12.dp))
                        LazyColumn(modifier = Modifier.height(340.dp)) {
                            itemsIndexed(book.chapters) { idx, ch ->
                                val active = idx == chapterIndex
                                Row(
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            chapterIndex = idx
                                            sheetMode = ReaderSheetMode.NONE
                                        }
                                        .padding(vertical = 12.dp),
                                ) {
                                    Text(
                                        text = "${idx + 1}. ${ch.title}",
                                        fontSize = 14.sp,
                                        fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,
                                        color = if (active) palette.accent else palette.ink,
                                        modifier = Modifier.weight(1f),
                                    )
                                    Text(
                                        text = "${max(1, ch.wordCount / 220)} Min.",
                                        fontSize = 12.sp,
                                        color = palette.muted,
                                    )
                                }
                                HorizontalDivider(color = palette.border)
                            }
                        }
                    }
                }
                ReaderSheetMode.SEARCH -> {
                    var query by remember { mutableStateOf("") }
                    val hits = remember(book.chapters, query) {
                        val q = query.trim().lowercase()
                        if (q.length < 2) emptyList()
                        else buildList {
                            book.chapters.forEachIndexed { cIdx, ch ->
                                ch.blocks.forEachIndexed { bIdx, b ->
                                    if (b.text.lowercase().contains(q)) {
                                        add(Triple(cIdx, ch.title, bIdx to b.text.take(150)))
                                    }
                                }
                            }
                        }.take(40)
                    }
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp)
                            .padding(bottom = 28.dp),
                    ) {
                        Text(
                            text = "Im Buch suchen",
                            fontFamily = FontFamily.Serif,
                            fontSize = 20.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Spacer(Modifier.height(10.dp))
                        OutlinedTextField(
                            value = query,
                            onValueChange = { query = it },
                            singleLine = true,
                            placeholder = { Text("Begriff eingeben…", fontSize = 13.sp) },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Spacer(Modifier.height(10.dp))
                        LazyColumn(modifier = Modifier.height(280.dp)) {
                            items(hits) { (cIdx, cTitle, payload) ->
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            chapterIndex = cIdx
                                            sheetMode = ReaderSheetMode.NONE
                                        }
                                        .padding(vertical = 10.dp),
                                ) {
                                    Text(cTitle, fontSize = 11.sp, color = palette.accent, fontWeight = FontWeight.SemiBold)
                                    Text(payload.second, fontSize = 13.sp, color = palette.muted, maxLines = 2)
                                }
                                HorizontalDivider(color = palette.border)
                            }
                        }
                    }
                }
                ReaderSheetMode.NOTES -> {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp)
                            .padding(bottom = 28.dp),
                    ) {
                        Text("Notizen & Lesezeichen", fontFamily = FontFamily.Serif, fontSize = 20.sp)
                        Spacer(Modifier.height(12.dp))
                        LazyColumn(modifier = Modifier.height(320.dp)) {
                            items(bookAnnotations, key = { it.id }) { ann ->
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            chapterIndex = ann.chapterIndex
                                            sheetMode = ReaderSheetMode.NONE
                                        }
                                        .padding(vertical = 8.dp),
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("„${ann.excerpt}“", fontSize = 13.sp, maxLines = 2)
                                        if (!ann.note.isNullOrBlank()) {
                                            Text(ann.note, fontSize = 12.sp, color = palette.muted)
                                        }
                                    }
                                    IconButton(onClick = { onDeleteAnnotation(ann.id) }) {
                                        Icon(Icons.Default.DeleteOutline, contentDescription = "Löschen", tint = palette.muted)
                                    }
                                }
                                HorizontalDivider(color = palette.border)
                            }
                            items(bookBookmarks, key = { it.id }) { bm ->
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            chapterIndex = bm.chapterIndex
                                            sheetMode = ReaderSheetMode.NONE
                                        }
                                        .padding(vertical = 8.dp),
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(bm.label, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                                        Text(bm.excerpt, fontSize = 12.sp, color = palette.muted, maxLines = 1)
                                    }
                                    IconButton(onClick = { onDeleteBookmark(bm.id) }) {
                                        Icon(Icons.Default.DeleteOutline, contentDescription = "Löschen", tint = palette.muted)
                                    }
                                }
                                HorizontalDivider(color = palette.border)
                            }
                        }
                    }
                }
                ReaderSheetMode.NONE -> Unit
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ReaderBlockItem(
    block: BookBlock,
    fontSize: Int,
    lineHeightMultiplier: Float,
    fontFamily: FontFamily,
    palette: FolioPalette,
    highlightColor: HighlightColor?,
    isSpeaking: Boolean,
    onLongPress: () -> Unit,
) {
    val bgColor = when {
        isSpeaking -> palette.accent.copy(alpha = 0.14f)
        highlightColor != null -> Color(highlightColor.hex).copy(alpha = 0.32f)
        else -> Color.Transparent
    }

    when (block.type) {
        BlockType.SEPARATOR -> {
            Text(
                text = "*  *  *",
                color = palette.muted,
                fontSize = 14.sp,
                textAlign = TextAlign.Center,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 10.dp),
            )
        }
        BlockType.HEADING -> {
            Text(
                text = block.text,
                fontFamily = FontFamily.Serif,
                fontSize = (fontSize + 5).sp,
                lineHeight = ((fontSize + 5) * 1.3f).sp,
                fontWeight = FontWeight.SemiBold,
                color = palette.ink,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp, bottom = 10.dp),
            )
        }
        BlockType.SUBHEADING -> {
            Text(
                text = block.text,
                fontFamily = fontFamily,
                fontSize = (fontSize + 2).sp,
                lineHeight = ((fontSize + 2) * 1.35f).sp,
                fontWeight = FontWeight.SemiBold,
                color = palette.ink,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp, bottom = 8.dp),
            )
        }
        BlockType.QUOTE -> {
            Text(
                text = block.text,
                fontFamily = fontFamily,
                fontStyle = FontStyle.Italic,
                fontSize = fontSize.sp,
                lineHeight = (fontSize * lineHeightMultiplier).sp,
                color = palette.muted,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(6.dp))
                    .background(bgColor)
                    .combinedClickable(onClick = {}, onLongClick = onLongPress)
                    .padding(horizontal = 14.dp, vertical = 6.dp),
            )
            Spacer(Modifier.height(10.dp))
        }
        BlockType.PARAGRAPH -> {
            Text(
                text = block.text,
                fontFamily = fontFamily,
                fontStyle = if (block.italic) FontStyle.Italic else FontStyle.Normal,
                fontSize = fontSize.sp,
                lineHeight = (fontSize * lineHeightMultiplier).sp,
                color = palette.ink,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(4.dp))
                    .background(bgColor)
                    .combinedClickable(onClick = {}, onLongClick = onLongPress)
                    .padding(vertical = 2.dp),
            )
            Spacer(Modifier.height(12.dp))
        }
    }
}

@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
private fun SpeechControlPanel(
    palette: FolioPalette,
    settings: ReaderSettings,
    speechController: NativeSpeechController,
    onUpdateSettings: (ReaderSettings) -> Unit,
    onClose: () -> Unit,
) {
    var voiceMenuOpen by remember { mutableStateOf(false) }
    var customMinutesText by remember { mutableStateOf("") }

    val selectedVoice = remember(speechController.voices, settings.speechVoiceName) {
        speechController.voices.firstOrNull { it.id == settings.speechVoiceName }
            ?: speechController.voices.firstOrNull { it.langTag.lowercase().startsWith("de") }
            ?: speechController.voices.firstOrNull()
    }

    Column(
        verticalArrangement = Arrangement.spacedBy(10.dp),
        modifier = Modifier
            .fillMaxWidth()
            .background(palette.surface)
            .border(1.dp, palette.border)
            .padding(horizontal = 16.dp, vertical = 12.dp),
    ) {
        // Transport controls
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column {
                Text(
                    text = when {
                        speechController.isPlaying && !speechController.isPaused -> "Vorlesen · Aktiv"
                        speechController.isPaused -> "Vorlesen · Pausiert"
                        else -> "Vorlesen"
                    },
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = palette.ink,
                )
                val timerText = speechController.remainingTimerSeconds?.let { sec ->
                    " · Rest ${sec / 60}:${(sec % 60).toString().padStart(2, '0')}"
                }.orEmpty()
                Text(
                    text = "Absatz ${speechController.currentSpeakableIndex + 1} / ${max(1, speechController.totalSpeakableCount)}$timerText",
                    fontSize = 11.sp,
                    color = palette.muted,
                )
            }

            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(
                    enabled = speechController.currentSpeakableIndex > 0,
                    onClick = { speechController.jumpToSpeakable(speechController.currentSpeakableIndex - 1) },
                ) {
                    Icon(Icons.Default.SkipPrevious, contentDescription = "Vorheriger Absatz")
                }
                Button(
                    onClick = { speechController.togglePlayPause() },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = palette.accent,
                        contentColor = palette.onAccent,
                    ),
                    shape = RoundedCornerShape(8.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                ) {
                    Icon(
                        imageVector = if (speechController.isPlaying && !speechController.isPaused) {
                            Icons.Default.Pause
                        } else {
                            Icons.Default.PlayArrow
                        },
                        contentDescription = null,
                        modifier = Modifier.size(16.dp),
                    )
                    Spacer(Modifier.width(4.dp))
                    Text(
                        text = when {
                            speechController.isPlaying && !speechController.isPaused -> "Pause"
                            speechController.isPaused -> "Weiter"
                            else -> "Starten"
                        },
                        fontSize = 12.sp,
                    )
                }
                IconButton(
                    enabled = speechController.currentSpeakableIndex < speechController.totalSpeakableCount - 1,
                    onClick = { speechController.jumpToSpeakable(speechController.currentSpeakableIndex + 1) },
                ) {
                    Icon(Icons.Default.SkipNext, contentDescription = "Nächster Absatz")
                }
                if (speechController.isPlaying || speechController.isTestingVoice) {
                    IconButton(onClick = { speechController.stop() }) {
                        Icon(Icons.Default.Stop, contentDescription = "Stopp")
                    }
                }
                IconButton(onClick = onClose) {
                    Icon(Icons.Default.Close, contentDescription = "Schließen", modifier = Modifier.size(18.dp))
                }
            }
        }

        speechController.errorMessage?.let { err ->
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(6.dp))
                    .background(palette.background)
                    .padding(horizontal = 10.dp, vertical = 8.dp),
            ) {
                Text(err, fontSize = 11.sp, color = palette.accent, modifier = Modifier.weight(1f))
                TextButton(onClick = { speechController.openSystemTtsInstall() }) {
                    Text("Android-Stimmen", fontSize = 11.sp, color = palette.accent)
                }
            }
        }

        // Voice picker + Test + Refresh
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Box(modifier = Modifier.weight(1f)) {
                OutlinedButton(
                    onClick = {
                        speechController.refreshVoices()
                        voiceMenuOpen = true
                    },
                    shape = RoundedCornerShape(6.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = selectedVoice?.label ?: "Systemstimme (${speechController.voices.size} geladen)",
                        fontSize = 12.sp,
                        color = palette.ink,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                }
                DropdownMenu(
                    expanded = voiceMenuOpen,
                    onDismissRequest = { voiceMenuOpen = false },
                ) {
                    if (speechController.voices.isEmpty()) {
                        DropdownMenuItem(
                            text = { Text("Keine Stimmen gemeldet – Android-TTS prüfen", fontSize = 12.sp) },
                            onClick = {
                                voiceMenuOpen = false
                                speechController.openSystemTtsInstall()
                            },
                        )
                    } else {
                        speechController.voices.forEach { v ->
                            DropdownMenuItem(
                                text = { Text(v.label, fontSize = 12.sp) },
                                onClick = {
                                    voiceMenuOpen = false
                                    onUpdateSettings(settings.copy(speechVoiceName = v.id))
                                },
                            )
                        }
                    }
                }
            }

            IconButton(onClick = { speechController.refreshVoices() }, modifier = Modifier.size(34.dp)) {
                Icon(Icons.Default.Refresh, contentDescription = "Stimmen aktualisieren", tint = palette.muted, modifier = Modifier.size(18.dp))
            }

            TextButton(onClick = {
                speechController.testVoice(
                    voiceName = settings.speechVoiceName,
                    rate = settings.speechRate,
                    pitch = settings.speechPitch,
                )
            }) {
                Text(
                    text = if (speechController.isTestingVoice) "Spielt…" else "Testen",
                    fontSize = 12.sp,
                    color = palette.accent,
                    textDecoration = TextDecoration.Underline,
                )
            }
        }

        // Tone Profiles
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            VOICE_PROFILES.forEach { profile ->
                val active = kotlin.math.abs(settings.speechPitch - profile.pitch) < 0.03f
                TextButton(
                    onClick = {
                        onUpdateSettings(
                            settings.copy(
                                speechPitch = profile.pitch,
                                speechRate = profile.rate,
                            )
                        )
                    },
                    colors = ButtonDefaults.textButtonColors(
                        containerColor = if (active) palette.accent else palette.background,
                        contentColor = if (active) palette.onAccent else palette.muted,
                    ),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                ) {
                    Text(profile.label, fontSize = 11.sp)
                }
            }
        }

        // Speed & Duration presets
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(
                text = "Tempo ${String.format(java.util.Locale.GERMAN, "%.2f", settings.speechRate)}×",
                fontSize = 11.sp,
                color = palette.muted,
            )
            val rateSliderState = rememberSliderState(
                value = settings.speechRate.coerceIn(0.75f, 1.6f),
                valueRange = 0.75f..1.6f,
            )
            LaunchedEffect(settings.speechRate) {
                val clamped = settings.speechRate.coerceIn(0.75f, 1.6f)
                if (kotlin.math.abs(rateSliderState.value - clamped) > 0.005f) {
                    rateSliderState.value = clamped
                }
            }
            Slider(
                state = rateSliderState,
                onValueChange = { newRate ->
                    rateSliderState.value = newRate
                    onUpdateSettings(settings.copy(speechRate = newRate))
                },
                colors = SliderDefaults.colors(thumbColor = palette.accent, activeTrackColor = palette.accent),
                modifier = Modifier
                    .weight(1f)
                    .padding(horizontal = 10.dp),
            )
        }

        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            listOf(0 to "Unbegrenzt", 5 to "5 Min.", 15 to "15 Min.", 30 to "30 Min.", 60 to "60 Min.").forEach { (mins, label) ->
                val active = settings.speechDurationMinutes == mins
                TextButton(
                    onClick = {
                        onUpdateSettings(settings.copy(speechDurationMinutes = mins))
                        speechController.setSleepTimerMinutes(mins)
                    },
                    colors = ButtonDefaults.textButtonColors(
                        containerColor = if (active) palette.accent else palette.background,
                        contentColor = if (active) palette.onAccent else palette.muted,
                    ),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                ) {
                    Text(label, fontSize = 11.sp)
                }
            }
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            OutlinedTextField(
                value = customMinutesText,
                onValueChange = { customMinutesText = it.filter(Char::isDigit).take(3) },
                singleLine = true,
                placeholder = { Text("Eigene Min. (1–180)", fontSize = 12.sp) },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.width(170.dp),
            )
            OutlinedButton(
                onClick = {
                    val mins = customMinutesText.toIntOrNull()
                    if (mins != null && mins in 1..180) {
                        onUpdateSettings(settings.copy(speechDurationMinutes = mins))
                        speechController.setSleepTimerMinutes(mins)
                        customMinutesText = ""
                    }
                },
            ) {
                Text("Timer setzen", fontSize = 12.sp, color = palette.ink)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
private fun SettingsSheetContent(
    settings: ReaderSettings,
    palette: FolioPalette,
    notesAndBookmarksCount: Int,
    onOpenNotesSheet: () -> Unit,
    onUpdateSettings: (ReaderSettings) -> Unit,
) {
    Column(
        verticalArrangement = Arrangement.spacedBy(16.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 20.dp)
            .padding(bottom = 28.dp),
    ) {
        Text("Schrift & Papier", fontFamily = FontFamily.Serif, fontSize = 20.sp, fontWeight = FontWeight.SemiBold)

        // Paper Theme
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            ReaderTheme.entries.forEach { theme ->
                val tPal = paletteForTheme(theme)
                val active = settings.theme == theme
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(8.dp))
                        .background(tPal.background)
                        .border(
                            width = if (active) 2.dp else 1.dp,
                            color = if (active) palette.accent else tPal.border,
                            shape = RoundedCornerShape(8.dp),
                        )
                        .clickable { onUpdateSettings(settings.copy(theme = theme)) }
                        .padding(vertical = 10.dp),
                ) {
                    Text("Aa", fontFamily = FontFamily.Serif, fontSize = 16.sp, color = tPal.ink, fontWeight = FontWeight.SemiBold)
                    Text(theme.label, fontSize = 11.sp, color = tPal.muted)
                }
            }
        }

        // Layout mode
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            ReaderLayoutMode.entries.forEach { mode ->
                val active = settings.layoutMode == mode
                Button(
                    onClick = { onUpdateSettings(settings.copy(layoutMode = mode)) },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (active) palette.accent else palette.background,
                        contentColor = if (active) palette.onAccent else palette.ink,
                    ),
                    modifier = Modifier.weight(1f),
                ) {
                    Text(mode.label, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }

        // Font Family
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            ReaderFontFamily.entries.forEach { font ->
                val active = settings.fontFamily == font
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(8.dp))
                        .border(
                            width = if (active) 2.dp else 1.dp,
                            color = if (active) palette.accent else palette.border,
                            shape = RoundedCornerShape(8.dp),
                        )
                        .clickable { onUpdateSettings(settings.copy(fontFamily = font)) }
                        .padding(10.dp),
                ) {
                    Text(font.label, fontFamily = font.toComposeFontFamily(), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = if (active) palette.accent else palette.ink)
                    Text(font.subtitle, fontSize = 10.sp, color = palette.muted)
                }
            }
        }

        // Font Size
        Column {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Schriftgröße", fontSize = 13.sp, fontWeight = FontWeight.Medium)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    OutlinedButton(
                        enabled = settings.fontSize > 13,
                        onClick = { onUpdateSettings(settings.copy(fontSize = (settings.fontSize - 1).coerceAtLeast(13))) },
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                    ) {
                        Text("−", fontSize = 16.sp)
                    }
                    Text("${settings.fontSize} px", fontSize = 13.sp, modifier = Modifier.padding(horizontal = 12.dp))
                    OutlinedButton(
                        enabled = settings.fontSize < 30,
                        onClick = { onUpdateSettings(settings.copy(fontSize = (settings.fontSize + 1).coerceAtMost(30))) },
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                    ) {
                        Text("+", fontSize = 16.sp)
                    }
                }
            }
            val fontSliderState = rememberSliderState(
                value = settings.fontSize.toFloat().coerceIn(13f, 30f),
                valueRange = 13f..30f,
            )
            LaunchedEffect(settings.fontSize) {
                val target = settings.fontSize.toFloat().coerceIn(13f, 30f)
                if (kotlin.math.abs(fontSliderState.value - target) > 0.55f) {
                    fontSliderState.value = target
                }
            }
            Slider(
                state = fontSliderState,
                onValueChange = { newSize ->
                    fontSliderState.value = newSize
                    onUpdateSettings(settings.copy(fontSize = newSize.roundToInt().coerceIn(13, 30)))
                },
                colors = SliderDefaults.colors(thumbColor = palette.accent, activeTrackColor = palette.accent),
            )
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(15 to "Klein", 19 to "Mittel", 23 to "Groß", 27 to "Sehr groß").forEach { (sz, label) ->
                    val active = settings.fontSize == sz
                    TextButton(
                        onClick = { onUpdateSettings(settings.copy(fontSize = sz)) },
                        colors = ButtonDefaults.textButtonColors(
                            containerColor = if (active) palette.accent else palette.background,
                            contentColor = if (active) palette.onAccent else palette.muted,
                        ),
                    ) {
                        Text(label, fontSize = 11.sp)
                    }
                }
            }
        }

        OutlinedButton(
            onClick = onOpenNotesSheet,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text("Notizen & Lesezeichen ($notesAndBookmarksCount)", fontSize = 12.sp, color = palette.ink)
        }

        HorizontalDivider(color = palette.border)
        Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
            Text("Folio (Kotlin Nativ)", fontSize = 11.sp, color = palette.muted)
            Text("Version ${BuildConfig.VERSION_NAME}", fontSize = 11.sp, color = palette.muted)
        }
    }
}

private fun paginateBook(
    book: Book,
    availableWidthDp: Float,
    availableHeightDp: Float,
    fontSizeSp: Float,
    lineHeightMultiplier: Float,
): List<ReaderPage> {
    val safeWidth = max(220f, availableWidthDp)
    val safeHeight = max(260f, availableHeightDp)
    val lineHeightDp = fontSizeSp * lineHeightMultiplier
    val avgCharWidthDp = fontSizeSp * 0.50f
    val charsPerLine = max(24, (safeWidth / avgCharWidthDp).toInt())
    val maxLinesPerPage = max(8, (safeHeight / lineHeightDp).toInt())

    val pages = mutableListOf<ReaderPage>()

    book.chapters.forEachIndexed { chIdx, chapter ->
        var currentSlices = mutableListOf<PageBlockSlice>()
        var usedLines = 6 // space for chapter header on first page of chapter
        var isFirstPageOfChapter = true

        fun flushPage() {
            if (currentSlices.isNotEmpty()) {
                pages.add(
                    ReaderPage(
                        chapterIndex = chIdx,
                        chapterTitle = chapter.title,
                        chapterSubtitle = chapter.subtitle,
                        showChapterHeader = isFirstPageOfChapter,
                        blocks = currentSlices,
                    )
                )
                currentSlices = mutableListOf()
                usedLines = 0
                isFirstPageOfChapter = false
            }
        }

        chapter.blocks.forEachIndexed { bIdx, block ->
            if (block.type == BlockType.SEPARATOR) {
                if (usedLines + 2 > maxLinesPerPage) flushPage()
                currentSlices.add(PageBlockSlice(bIdx, block))
                usedLines += 2
                return@forEachIndexed
            }

            val blockCharsPerLine = if (block.type == BlockType.HEADING || block.type == BlockType.SUBHEADING) {
                max(18, (charsPerLine * 0.82f).toInt())
            } else {
                charsPerLine
            }
            val blockExtraLines = if (block.type == BlockType.PARAGRAPH || block.type == BlockType.QUOTE) 1 else 2

            val words = block.text.split(Regex("\\s+")).filter { it.isNotEmpty() }
            if (words.isEmpty()) return@forEachIndexed

            var remainingWords = words
            while (remainingWords.isNotEmpty()) {
                val linesLeft = maxLinesPerPage - usedLines - blockExtraLines
                if (linesLeft <= 1 && currentSlices.isNotEmpty()) {
                    flushPage()
                    continue
                }
                val allowedLines = max(2, maxLinesPerPage - usedLines - blockExtraLines)
                val maxCharsOnPage = allowedLines * blockCharsPerLine

                val chunkWords = mutableListOf<String>()
                var charSum = 0
                for (w in remainingWords) {
                    val addLen = if (chunkWords.isEmpty()) w.length else w.length + 1
                    if (charSum + addLen > maxCharsOnPage && chunkWords.isNotEmpty()) break
                    chunkWords.add(w)
                    charSum += addLen
                }

                val sliceText = chunkWords.joinToString(" ")
                val sliceLines = max(1, ceil(sliceText.length.toFloat() / blockCharsPerLine).toInt()) + blockExtraLines
                currentSlices.add(
                    PageBlockSlice(
                        blockIndex = bIdx,
                        block = block.copy(text = sliceText),
                    )
                )
                usedLines += sliceLines
                remainingWords = remainingWords.drop(chunkWords.size)

                if (remainingWords.isNotEmpty()) {
                    flushPage()
                }
            }
        }

        flushPage()
    }

    if (pages.isEmpty() && book.chapters.isNotEmpty()) {
        val ch = book.chapters.first()
        pages.add(
            ReaderPage(
                chapterIndex = 0,
                chapterTitle = ch.title,
                chapterSubtitle = ch.subtitle,
                showChapterHeader = true,
                blocks = ch.blocks.mapIndexed { idx, b -> PageBlockSlice(idx, b) },
            )
        )
    }

    return pages
}
