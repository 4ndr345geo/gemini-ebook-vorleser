package de.folio.ebookleser.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.SecondaryTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRowDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.folio.ebookleser.BuildConfig
import de.folio.ebookleser.model.Annotation
import de.folio.ebookleser.model.Book
import de.folio.ebookleser.model.Bookmark
import de.folio.ebookleser.ui.components.BookCoverCard
import de.folio.ebookleser.ui.theme.paletteForTheme
import de.folio.ebookleser.model.ReaderTheme

@Composable
fun LibraryScreen(
    books: List<Book>,
    bookmarks: List<Bookmark>,
    annotations: List<Annotation>,
    isImporting: Boolean,
    importError: String?,
    onDismissError: () -> Unit,
    onImportClick: () -> Unit,
    onOpenBook: (Book, Int, Int) -> Unit,
    onDeleteBook: (String) -> Unit,
    onDeleteBookmark: (String) -> Unit,
    onDeleteAnnotation: (String) -> Unit,
) {
    val palette = paletteForTheme(ReaderTheme.BUETTEN)
    var selectedTab by remember { mutableIntStateOf(0) }
    var searchQuery by remember { mutableStateOf("") }
    var bookPendingDelete by remember { mutableStateOf<Book?>(null) }

    val filteredBooks = remember(books, searchQuery) {
        val q = searchQuery.trim().lowercase()
        if (q.isEmpty()) books
        else books.filter {
            it.title.lowercase().contains(q) ||
                it.author.lowercase().contains(q) ||
                it.category.lowercase().contains(q)
        }
    }

    val featuredBook = remember(books) {
        books.firstOrNull { it.lastReadAt != null } ?: books.firstOrNull()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(palette.background)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        // Header
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 14.dp),
        ) {
            Column {
                Text(
                    text = "Folio",
                    fontFamily = FontFamily.Serif,
                    fontSize = 26.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = palette.ink,
                )
                Text(
                    text = "EBook-Leser · v${BuildConfig.VERSION_NAME}",
                    fontSize = 11.sp,
                    color = palette.muted,
                )
            }

            Button(
                onClick = onImportClick,
                enabled = !isImporting,
                colors = ButtonDefaults.buttonColors(
                    containerColor = palette.accent,
                    contentColor = palette.onAccent,
                ),
                shape = RoundedCornerShape(8.dp),
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
            ) {
                if (isImporting) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(16.dp),
                        strokeWidth = 2.dp,
                        color = palette.onAccent,
                    )
                    Spacer(Modifier.width(8.dp))
                    Text("Import…", fontSize = 13.sp)
                } else {
                    Icon(
                        imageVector = Icons.Default.Add,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp),
                    )
                    Spacer(Modifier.width(6.dp))
                    Text("Buch öffnen", fontSize = 13.sp)
                }
            }
        }

        // Section Tabs
        val tabs = listOf(
            "Bibliothek (${books.size})",
            "Lesezeichen (${bookmarks.size})",
            "Notizen (${annotations.size})",
        )
        SecondaryTabRow(
            selectedTabIndex = selectedTab,
            containerColor = palette.background,
            contentColor = palette.accent,
            indicator = {
                TabRowDefaults.SecondaryIndicator(
                    modifier = Modifier.tabIndicatorOffset(selectedTab, matchContentSize = false),
                    color = palette.accent,
                )
            },
            divider = { HorizontalDivider(color = palette.border) },
        ) {
            tabs.forEachIndexed { index, title ->
                Tab(
                    selected = selectedTab == index,
                    onClick = { selectedTab = index },
                    text = {
                        Text(
                            text = title,
                            fontSize = 12.sp,
                            fontWeight = if (selectedTab == index) FontWeight.SemiBold else FontWeight.Normal,
                            color = if (selectedTab == index) palette.accent else palette.muted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    },
                )
            }
        }

        if (!importError.isNullOrBlank()) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color(0xFFFEE2E2))
                    .padding(horizontal = 16.dp, vertical = 10.dp),
            ) {
                Text(
                    text = importError,
                    color = Color(0xFF991B1B),
                    fontSize = 12.sp,
                    modifier = Modifier.weight(1f),
                )
                IconButton(onClick = onDismissError, modifier = Modifier.size(28.dp)) {
                    Icon(Icons.Default.Close, contentDescription = "Schließen", tint = Color(0xFF991B1B))
                }
            }
        }

        when (selectedTab) {
            0 -> {
                LazyColumn(
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                    modifier = Modifier.fillMaxSize(),
                ) {
                    if (featuredBook != null && searchQuery.isBlank()) {
                        item {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(palette.surface)
                                    .border(1.dp, palette.border, RoundedCornerShape(10.dp))
                                    .clickable {
                                        onOpenBook(
                                            featuredBook,
                                            featuredBook.currentChapterIndex,
                                            featuredBook.currentBlockIndex,
                                        )
                                    }
                                    .padding(16.dp),
                            ) {
                                Text(
                                    text = "ZULETZT GELESEN",
                                    fontSize = 10.sp,
                                    letterSpacing = 1.4.sp,
                                    color = palette.accent,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Spacer(Modifier.height(10.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                                    BookCoverCard(
                                        book = featuredBook,
                                        modifier = Modifier.width(88.dp),
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = featuredBook.title,
                                            fontFamily = FontFamily.Serif,
                                            fontSize = 19.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = palette.ink,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                        Spacer(Modifier.height(2.dp))
                                        Text(
                                            text = featuredBook.author,
                                            fontSize = 13.sp,
                                            color = palette.muted,
                                        )
                                        Spacer(Modifier.height(8.dp))
                                        Text(
                                            text = featuredBook.description,
                                            fontSize = 12.sp,
                                            color = palette.muted,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                        Spacer(Modifier.height(10.dp))
                                        LinearProgressIndicator(
                                            progress = { (featuredBook.scrollProgress.coerceIn(0, 100)) / 100f },
                                            color = palette.accent,
                                            trackColor = palette.border,
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(4.dp)
                                                .clip(RoundedCornerShape(2.dp)),
                                        )
                                        Spacer(Modifier.height(4.dp))
                                        Text(
                                            text = "${featuredBook.scrollProgress} % gelesen · Weiterlesen →",
                                            fontSize = 11.sp,
                                            color = palette.accent,
                                            fontWeight = FontWeight.Medium,
                                        )
                                    }
                                }
                            }
                        }
                    }

                    item {
                        OutlinedTextField(
                            value = searchQuery,
                            onValueChange = { searchQuery = it },
                            singleLine = true,
                            placeholder = { Text("Titel oder Autor suchen…", fontSize = 13.sp) },
                            leadingIcon = {
                                Icon(Icons.Default.Search, contentDescription = null, tint = palette.muted)
                            },
                            trailingIcon = {
                                if (searchQuery.isNotEmpty()) {
                                    IconButton(onClick = { searchQuery = "" }) {
                                        Icon(Icons.Default.Close, contentDescription = "Leeren")
                                    }
                                }
                            },
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = palette.accent,
                                unfocusedBorderColor = palette.border,
                                focusedTextColor = palette.ink,
                                unfocusedTextColor = palette.ink,
                            ),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }

                    if (filteredBooks.isEmpty()) {
                        item {
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 36.dp),
                            ) {
                                Text(
                                    text = "Keine passenden Bücher gefunden.",
                                    color = palette.muted,
                                    fontSize = 14.sp,
                                )
                            }
                        }
                    } else {
                        items(filteredBooks, key = { it.id }) { book ->
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .border(1.dp, palette.border, RoundedCornerShape(8.dp))
                                    .clickable {
                                        onOpenBook(book, book.currentChapterIndex, book.currentBlockIndex)
                                    }
                                    .padding(12.dp),
                            ) {
                                BookCoverCard(book = book, modifier = Modifier.width(64.dp))
                                Spacer(Modifier.width(14.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "${book.category} · ${book.format.label}",
                                        fontSize = 11.sp,
                                        color = palette.muted,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Spacer(Modifier.height(2.dp))
                                    Text(
                                        text = book.title,
                                        fontFamily = FontFamily.Serif,
                                        fontSize = 16.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = palette.ink,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        text = book.author,
                                        fontSize = 12.sp,
                                        color = palette.muted,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Spacer(Modifier.height(6.dp))
                                    Text(
                                        text = "${book.chapters.size} Kapitel · ${book.scrollProgress} %",
                                        fontSize = 11.sp,
                                        color = palette.accent,
                                    )
                                }
                                IconButton(onClick = { bookPendingDelete = book }) {
                                    Icon(
                                        imageVector = Icons.Default.DeleteOutline,
                                        contentDescription = "Buch entfernen",
                                        tint = palette.muted,
                                    )
                                }
                            }
                        }
                    }

                    item {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 8.dp, bottom = 20.dp),
                        ) {
                            Text(
                                text = "Unterstützte Formate: EPUB, TXT, Markdown und HTML",
                                fontSize = 11.sp,
                                color = palette.muted,
                            )
                            Text(
                                text = "Folio Android (Kotlin) · Version ${BuildConfig.VERSION_NAME}",
                                fontSize = 11.sp,
                                color = palette.muted,
                            )
                        }
                    }
                }
            }

            1 -> {
                if (bookmarks.isEmpty()) {
                    EmptySectionPlaceholder(
                        icon = Icons.Default.Bookmark,
                        text = "Noch keine Lesezeichen gesetzt. Tippen Sie beim Lesen oben auf das Lesezeichen-Symbol.",
                        mutedColor = palette.muted,
                    )
                } else {
                    LazyColumn(
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        items(bookmarks, key = { it.id }) { bm ->
                            val parentBook = books.firstOrNull { it.id == bm.bookId }
                            Row(
                                verticalAlignment = Alignment.Top,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .border(1.dp, palette.border, RoundedCornerShape(8.dp))
                                    .clickable(enabled = parentBook != null) {
                                        parentBook?.let { onOpenBook(it, bm.chapterIndex, bm.blockIndex) }
                                    }
                                    .padding(14.dp),
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = parentBook?.title ?: "Buch",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = palette.accent,
                                    )
                                    Text(
                                        text = bm.label,
                                        fontFamily = FontFamily.Serif,
                                        fontSize = 15.sp,
                                        fontWeight = FontWeight.Medium,
                                        color = palette.ink,
                                    )
                                    if (bm.excerpt.isNotBlank()) {
                                        Spacer(Modifier.height(4.dp))
                                        Text(
                                            text = bm.excerpt,
                                            fontSize = 12.sp,
                                            color = palette.muted,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                }
                                IconButton(onClick = { onDeleteBookmark(bm.id) }) {
                                    Icon(
                                        imageVector = Icons.Default.DeleteOutline,
                                        contentDescription = "Lesezeichen löschen",
                                        tint = palette.muted,
                                    )
                                }
                            }
                        }
                    }
                }
            }

            else -> {
                if (annotations.isEmpty()) {
                    EmptySectionPlaceholder(
                        icon = Icons.AutoMirrored.Filled.MenuBook,
                        text = "Noch keine Markierungen oder Notizen. Halten Sie beim Lesen einen Absatz kurz gedrückt.",
                        mutedColor = palette.muted,
                    )
                } else {
                    LazyColumn(
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        items(annotations, key = { it.id }) { ann ->
                            val parentBook = books.firstOrNull { it.id == ann.bookId }
                            Row(
                                verticalAlignment = Alignment.Top,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .border(1.dp, palette.border, RoundedCornerShape(8.dp))
                                    .clickable(enabled = parentBook != null) {
                                        parentBook?.let { onOpenBook(it, ann.chapterIndex, ann.blockIndex) }
                                    }
                                    .padding(14.dp),
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = parentBook?.title ?: "Buch",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = palette.accent,
                                    )
                                    Spacer(Modifier.height(4.dp))
                                    Text(
                                        text = "„${ann.excerpt}“",
                                        fontFamily = FontFamily.Serif,
                                        fontStyle = FontStyle.Italic,
                                        fontSize = 14.sp,
                                        color = palette.ink,
                                        maxLines = 3,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    if (!ann.note.isNullOrBlank()) {
                                        Spacer(Modifier.height(4.dp))
                                        Text(
                                            text = "Notiz: ${ann.note}",
                                            fontSize = 12.sp,
                                            color = palette.muted,
                                        )
                                    }
                                }
                                IconButton(onClick = { onDeleteAnnotation(ann.id) }) {
                                    Icon(
                                        imageVector = Icons.Default.DeleteOutline,
                                        contentDescription = "Notiz löschen",
                                        tint = palette.muted,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    bookPendingDelete?.let { target ->
        AlertDialog(
            onDismissRequest = { bookPendingDelete = null },
            title = { Text("Buch entfernen?") },
            text = { Text("„${target.title}“ sowie zugehörige Lesezeichen und Notizen werden vom Gerät gelöscht.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        onDeleteBook(target.id)
                        bookPendingDelete = null
                    }
                ) {
                    Text("Entfernen", color = palette.accent)
                }
            },
            dismissButton = {
                TextButton(onClick = { bookPendingDelete = null }) {
                    Text("Abbrechen")
                }
            },
        )
    }
}

@Composable
private fun EmptySectionPlaceholder(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    text: String,
    mutedColor: Color,
) {
    Box(
        contentAlignment = Alignment.Center,
        modifier = Modifier
            .fillMaxSize()
            .padding(32.dp),
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(icon, contentDescription = null, tint = mutedColor, modifier = Modifier.size(32.dp))
            Spacer(Modifier.height(12.dp))
            Text(
                text = text,
                color = mutedColor,
                fontSize = 13.sp,
                lineHeight = 19.sp,
            )
        }
    }
}
