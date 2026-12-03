package de.folio.ebookleser.model

enum class BookFormat(val label: String) {
    KLASSIKER("Klassiker"),
    EPUB("EPUB"),
    TXT("TXT"),
    MD("Markdown"),
    HTML("HTML"),
}

enum class BlockType {
    HEADING,
    SUBHEADING,
    PARAGRAPH,
    QUOTE,
    SEPARATOR,
}

data class BookBlock(
    val type: BlockType,
    val text: String,
    val italic: Boolean = false,
)

data class Chapter(
    val id: String,
    val title: String,
    val subtitle: String? = null,
    val blocks: List<BookBlock>,
    val wordCount: Int,
)

data class Book(
    val id: String,
    val title: String,
    val author: String,
    val year: String? = null,
    val language: String = "Deutsch",
    val category: String = "Buch",
    val description: String = "",
    val coverAsset: String? = null,
    val coverFilePath: String? = null,
    val format: BookFormat = BookFormat.KLASSIKER,
    val chapters: List<Chapter>,
    val totalWords: Int,
    val currentChapterIndex: Int = 0,
    val currentBlockIndex: Int = 0,
    val scrollProgress: Int = 0,
    val addedAt: Long = System.currentTimeMillis(),
    val lastReadAt: Long? = null,
    val isPreloaded: Boolean = false,
)

data class Bookmark(
    val id: String,
    val bookId: String,
    val chapterIndex: Int,
    val blockIndex: Int,
    val label: String,
    val excerpt: String,
    val createdAt: Long = System.currentTimeMillis(),
)

enum class HighlightColor(val hex: Long, val label: String) {
    AMBER(0xFFFDE68A, "Bernstein"),
    SAGE(0xFFA7F3D0, "Salbei"),
    LAPIS(0xFFBAE6FD, "Lapis"),
}

data class Annotation(
    val id: String,
    val bookId: String,
    val chapterIndex: Int,
    val blockIndex: Int,
    val excerpt: String,
    val note: String? = null,
    val color: HighlightColor = HighlightColor.AMBER,
    val createdAt: Long = System.currentTimeMillis(),
)

enum class ReaderTheme(val label: String) {
    BUETTEN("Büttenpapier"),
    ALABASTER("Alabaster"),
    NACHT("Nachtausgabe"),
}

enum class ReaderFontFamily(val label: String, val subtitle: String) {
    SERIF("Buchdruck Serif", "Klassisch"),
    SANS("Grotesk", "Klar & Modern"),
    MONO("Monospace", "Sachlich"),
}

enum class ReaderLayoutMode(val label: String) {
    SEITENWEISE("Seitenweise (Wischen)"),
    FORTLAUFEND("Fortlaufend"),
}

data class ReaderSettings(
    val theme: ReaderTheme = ReaderTheme.BUETTEN,
    val fontFamily: ReaderFontFamily = ReaderFontFamily.SERIF,
    val fontSize: Int = 19,
    val lineHeightMultiplier: Float = 1.72f,
    val layoutMode: ReaderLayoutMode = ReaderLayoutMode.SEITENWEISE,
    val speechRate: Float = 1.0f,
    val speechPitch: Float = 1.0f,
    val speechVoiceName: String = "",
    val speechDurationMinutes: Int = 15,
)
