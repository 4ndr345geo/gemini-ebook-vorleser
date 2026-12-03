package de.folio.ebookleser.data

import de.folio.ebookleser.BuildConfig
import android.content.Context
import android.graphics.BitmapFactory
import android.net.Uri
import android.provider.OpenableColumns
import android.text.Html
import de.folio.ebookleser.model.BlockType
import de.folio.ebookleser.model.Book
import de.folio.ebookleser.model.BookBlock
import de.folio.ebookleser.model.BookFormat
import de.folio.ebookleser.model.Chapter
import org.xmlpull.v1.XmlPullParser
import org.xmlpull.v1.XmlPullParserFactory
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.StringReader
import java.net.URLDecoder
import java.util.UUID

object EpubImporter {
    private const val MAX_UPLOAD_BYTES = 50L * 1024 * 1024 // 50 MB
    private const val MAX_ZIP_ENTRIES = 1500
    private const val MAX_ENTRY_BYTES = 8 * 1024 * 1024 // 8 MB per archive entry
    private const val MAX_TOTAL_UNCOMPRESSED_BYTES = 48L * 1024 * 1024 // 48 MB cumulative uncompressed cap
    private const val MAX_COVER_BYTES = 4 * 1024 * 1024 // 4 MB
    private const val MAX_COVER_DIMENSION_PX = 4096
    private const val MAX_CHAPTER_HTML_CHARS = 2_000_000
    private const val MAX_TOTAL_TEXT_CHARS = 15_000_000

    fun importFromUri(context: Context, uri: Uri): Book {
        val fileName = resolveFileName(context, uri)
        val fileSize = resolveFileSize(context, uri)
        if (fileSize != null && fileSize > MAX_UPLOAD_BYTES) {
            throw IllegalArgumentException("Die gewählte Datei ist größer als 50 MB.")
        }

        val lower = fileName.lowercase()
        val mime = context.contentResolver.getType(uri)?.lowercase().orEmpty()

        return when {
            lower.endsWith(".epub") || mime.contains("epub") -> {
                importEpub(context, uri, fileName)
            }
            lower.endsWith(".html") || lower.endsWith(".htm") || mime.contains("html") -> {
                val text = readTextBounded(context, uri)
                importHtml(text, fileName)
            }
            lower.endsWith(".md") || lower.endsWith(".markdown") || mime.contains("markdown") -> {
                val text = readTextBounded(context, uri)
                importPlainOrMarkdown(text, fileName, isMarkdown = true)
            }
            else -> {
                val text = readTextBounded(context, uri)
                importPlainOrMarkdown(text, fileName, isMarkdown = false)
            }
        }
    }

    private fun resolveFileName(context: Context, uri: Uri): String {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            ?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (idx >= 0) {
                        val name = cursor.getString(idx)
                        if (!name.isNullOrBlank()) return stripControlChars(name)
                    }
                }
            }
        return stripControlChars(uri.lastPathSegment ?: "Importiertes Buch")
    }

    private fun resolveFileSize(context: Context, uri: Uri): Long? {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)
            ?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val idx = cursor.getColumnIndex(OpenableColumns.SIZE)
                    if (idx >= 0 && !cursor.isNull(idx)) {
                        return cursor.getLong(idx)
                    }
                }
            }
        return null
    }

    private fun readTextBounded(context: Context, uri: Uri): String {
        val bytes = context.contentResolver.openInputStream(uri)?.use { input ->
            readStreamBounded(input, MAX_UPLOAD_BYTES.toInt())
        } ?: throw IllegalStateException("Die Datei konnte nicht geöffnet werden.")
        return stripControlChars(bytes.toString(Charsets.UTF_8)).take(MAX_TOTAL_TEXT_CHARS)
    }

    private fun readStreamBounded(input: java.io.InputStream, maxBytes: Int): ByteArray {
        val out = ByteArrayOutputStream()
        val buf = ByteArray(16 * 1024)
        var total = 0
        while (true) {
            val read = input.read(buf)
            if (read <= 0) break
            total += read
            if (total > maxBytes) {
                throw IllegalArgumentException("Die Datei überschreitet das zulässige Größenlimit.")
            }
            out.write(buf, 0, read)
        }
        return out.toByteArray()
    }

    private fun stripControlChars(input: String): String {
        return input.replace(Regex("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]"), "")
    }

    private fun safePercentDecode(value: String): String {
        return runCatching { URLDecoder.decode(value.replace("+", "%2B"), "UTF-8") }.getOrDefault(value)
    }

    private fun resolvePath(baseDir: String, relativePath: String): String {
        val cleanRel = stripControlChars(relativePath).substringBefore('#').substringBefore('?')
        val decodedRel = safePercentDecode(cleanRel)
        val combined = if (baseDir.isBlank()) decodedRel.trimStart('/') else "$baseDir/$decodedRel"
        val resolved = mutableListOf<String>()
        for (part in combined.split('/')) {
            when {
                part.isEmpty() || part == "." -> Unit
                part == ".." -> if (resolved.isNotEmpty()) resolved.removeAt(resolved.lastIndex)
                else -> resolved.add(part)
            }
        }
        return resolved.joinToString("/")
    }

    private fun countWords(blocks: List<BookBlock>): Int {
        return blocks.sumOf { block ->
            block.text.trim().split(Regex("\\s+")).count { it.isNotEmpty() }
        }
    }

    private fun isSkippableBinaryEntry(safeName: String): Boolean {
        val ext = safeName.substringAfterLast('.', "").lowercase()
        return ext in setOf("ttf", "otf", "woff", "woff2", "eot", "mp3", "mp4", "m4a", "wav", "ogg", "webm", "pdf")
    }

    private fun isValidDecodedRasterImage(bytes: ByteArray): Boolean {
        if (bytes.isEmpty() || bytes.size > MAX_COVER_BYTES) return false
        val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
        val mime = opts.outMimeType?.lowercase().orEmpty()
        return opts.outWidth in 1..MAX_COVER_DIMENSION_PX &&
            opts.outHeight in 1..MAX_COVER_DIMENSION_PX &&
            mime in setOf("image/jpeg", "image/png", "image/gif", "image/webp")
    }

    private fun importEpub(context: Context, uri: Uri, fileName: String): Book {
        val entries = LinkedHashMap<String, ByteArray>()
        var entryCount = 0
        var totalUncompressedBytes = 0L

        // Zentralverzeichnis statt ZipInputStream: Streaming-Zips (Data Descriptors an
        // gespeicherten Eintraegen) bringen ZipInputStream aus dem Tritt, sodass spaete
        // Eintraege wie META-INF/container.xml nie gelesen werden.
        var tmpSize = 0L
        val tmp = File.createTempFile("epub-import", ".zip", context.cacheDir)
        try {
            (context.contentResolver.openInputStream(uri)
                ?: throw IllegalStateException("EPUB-Archiv konnte nicht gelesen werden.")).use { input ->
                tmp.outputStream().use { input.copyTo(it) }
            }
            tmpSize = tmp.length()
            java.util.zip.ZipFile(tmp).use { zf ->
                for (entry in zf.entries()) {
                    entryCount++
                    if (entryCount > MAX_ZIP_ENTRIES) {
                        throw IllegalArgumentException("Die EPUB-Datei überschreitet die maximale Anzahl interner Einträge.")
                    }
                    if (entry.isDirectory) continue
                    val safeName = resolvePath("", entry.name)
                    if (safeName.isEmpty() || isSkippableBinaryEntry(safeName)) continue
                    val remainingBudget = (MAX_TOTAL_UNCOMPRESSED_BYTES - totalUncompressedBytes)
                        .coerceAtMost(MAX_ENTRY_BYTES.toLong())
                        .toInt()
                    if (remainingBudget <= 0) {
                        throw IllegalArgumentException("Die entpackte EPUB-Datei überschreitet das Speicherlimit von 48 MB.")
                    }
                    val data = zf.getInputStream(entry).use { readBounded(it, remainingBudget) }
                        ?: throw IllegalArgumentException("Ein EPUB-Eintrag überschreitet das Speicherlimit.")
                    totalUncompressedBytes += data.size
                    if (totalUncompressedBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
                        throw IllegalArgumentException("Die entpackte EPUB-Datei überschreitet das Speicherlimit von 48 MB.")
                    }
                    entries[safeName] = data
                }
            }
        } finally {
            tmp.delete()
        }

        val containerBytes = entries["META-INF/container.xml"]
            ?: throw IllegalArgumentException(
            "Ungültige EPUB-Datei: container.xml fehlt. [v${BuildConfig.VERSION_NAME}, ${entries.size} Einträge gelesen, $entryCount im Archiv, Datei ${tmpSize} B, z.B. ${entries.keys.take(3)}]"
        )
        val opfRelPath = parseOpfPath(containerBytes.toString(Charsets.UTF_8))
            ?: throw IllegalArgumentException("Ungültige EPUB-Datei: OPF-Pfad nicht gefunden.")
        val opfPath = resolvePath("", opfRelPath)
        val opfDir = opfPath.substringBeforeLast('/', "")
        val opfBytes = entries[opfPath]
            ?: throw IllegalArgumentException("OPF-Metadatendatei nicht im Archiv gefunden.")

        val opf = parseOpf(opfBytes.toString(Charsets.UTF_8))
        val title = opf.title?.takeIf { it.isNotBlank() }
            ?: stripControlChars(fileName).replace(Regex("\\.epub$", RegexOption.IGNORE_CASE), "")
        val author = opf.author?.takeIf { it.isNotBlank() } ?: "Unbekannter Autor"
        val language = when {
            opf.language.orEmpty().lowercase().startsWith("de") -> "Deutsch"
            opf.language.orEmpty().lowercase().startsWith("en") -> "Englisch"
            !opf.language.isNullOrBlank() -> opf.language.take(12).uppercase()
            else -> "Deutsch"
        }

        // Optional cover extraction (validated raster images only, confined inside filesDir/covers)
        var savedCoverPath: String? = null
        var coverDiag = ""
        val coverItem = opf.coverId?.let { opf.manifest[it] }
            ?: opf.manifest.values.firstOrNull {
                it.mediaType.startsWith("image/") && it.href.contains("cover", ignoreCase = true)
            }
        if (coverItem == null) {
            coverDiag = "kein Cover-Eintrag im OPF (coverId=${opf.coverId})"
        } else if (!isAllowedRasterImage(coverItem.href, coverItem.mediaType)) {
            coverDiag = "Format nicht erlaubt: ${coverItem.href} (${coverItem.mediaType})"
        } else {
            val coverPath = resolvePath(opfDir, coverItem.href)
            val coverBytes = entries[coverPath]
            if (coverBytes == null) {
                coverDiag = "Datei nicht im Archiv gelesen: $coverPath"
            } else if (!isValidDecodedRasterImage(coverBytes)) {
                val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                BitmapFactory.decodeByteArray(coverBytes, 0, coverBytes.size, o)
                coverDiag = "Bild abgelehnt: ${coverBytes.size} B, ${o.outWidth}x${o.outHeight}, ${o.outMimeType}"
            } else {
                val coversDir = File(context.filesDir, "covers").apply { mkdirs() }
                val coverFile = File(coversDir, "cover-${UUID.randomUUID()}.img")
                coverFile.writeBytes(coverBytes)
                savedCoverPath = coverFile.absolutePath
                coverDiag = "gespeichert: ${coverFile.length()} B, existiert=${coverFile.exists()}, $coverPath"
            }
        }

        val chapters = mutableListOf<Chapter>()
        var cumulativeChars = 0

        for (idref in opf.spine) {
            val item = opf.manifest[idref] ?: continue
            if (!item.mediaType.contains("html") && !item.mediaType.contains("xml")) continue
            val chapterPath = resolvePath(opfDir, item.href)
            val bytes = entries[chapterPath] ?: continue
            val html = bytes.toString(Charsets.UTF_8)
            cumulativeChars += html.length
            if (cumulativeChars > MAX_TOTAL_TEXT_CHARS) {
                throw IllegalArgumentException("Die Textmenge dieser EPUB-Datei überschreitet das Speicherlimit.")
            }

            val parsed = extractBlocksFromHtml(html)
            if (parsed.blocks.isEmpty()) continue

            val chapterTitle = parsed.detectedTitle
                ?.takeIf { it.isNotBlank() }
                ?: "Kapitel ${chapters.size + 1}"
            chapters.add(
                Chapter(
                    id = "ch-${chapters.size + 1}",
                    title = chapterTitle,
                    blocks = parsed.blocks,
                    wordCount = countWords(parsed.blocks),
                )
            )
        }

        if (chapters.isEmpty()) {
            throw IllegalArgumentException("Keine lesbaren Kapitel in dieser EPUB-Datei gefunden.")
        }

        val totalWords = chapters.sumOf { it.wordCount }
        val fallbackDesc = chapters.first().blocks
            .firstOrNull { it.type == BlockType.PARAGRAPH }
            ?.text
            ?.take(190)
            ?.plus("…")
            ?: "Importierte EPUB-Ausgabe."

        return Book(
            id = "book-${UUID.randomUUID()}",
            title = title,
            author = author,
            language = language,
            category = "EPUB-Ausgabe",
            description = (opf.description?.takeIf { it.isNotBlank() } ?: fallbackDesc) + "\n\n[Cover-Diagnose v${BuildConfig.VERSION_NAME}: $coverDiag]",
            coverFilePath = savedCoverPath,
            format = BookFormat.EPUB,
            chapters = chapters,
            totalWords = totalWords,
            addedAt = System.currentTimeMillis(),
        )
    }

    private fun readBounded(zis: java.io.InputStream, maxBytes: Int): ByteArray? {
        val out = ByteArrayOutputStream()
        val buf = ByteArray(8192)
        var total = 0
        while (true) {
            val read = zis.read(buf)
            if (read <= 0) break
            total += read
            if (total > maxBytes) return null
            out.write(buf, 0, read)
        }
        return out.toByteArray()
    }

    private fun isAllowedRasterImage(href: String, mediaType: String): Boolean {
        val mime = mediaType.lowercase().substringBefore(';').trim()
        if (mime in setOf("image/jpeg", "image/png", "image/gif", "image/webp")) return true
        val ext = href.substringAfterLast('.', "").lowercase()
        return ext in setOf("jpg", "jpeg", "png", "gif", "webp")
    }

    private fun newSafeXmlPullParser(): XmlPullParser {
        val factory = XmlPullParserFactory.newInstance().apply {
            isNamespaceAware = true
            runCatching { setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL, false) }
        }
        return factory.newPullParser()
    }

    private fun parseOpfPath(containerXml: String): String? {
        val parser = newSafeXmlPullParser()
        parser.setInput(StringReader(containerXml))
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            if (event == XmlPullParser.START_TAG && parser.name == "rootfile") {
                val fullPath = parser.getAttributeValue(null, "full-path")
                if (!fullPath.isNullOrBlank()) return fullPath
            }
            event = parser.next()
        }
        return null
    }

    private data class ManifestItem(val href: String, val mediaType: String, val properties: String)
    private data class ParsedOpf(
        val title: String? = null,
        val author: String? = null,
        val language: String? = null,
        val description: String? = null,
        val coverId: String? = null,
        val manifest: Map<String, ManifestItem> = emptyMap(),
        val spine: List<String> = emptyList(),
    )

    private fun parseOpf(opfXml: String): ParsedOpf {
        val parser = newSafeXmlPullParser()
        parser.setInput(StringReader(opfXml))

        var title: String? = null
        var author: String? = null
        var language: String? = null
        var description: String? = null
        var coverId: String? = null
        val manifest = LinkedHashMap<String, ManifestItem>()
        val spine = mutableListOf<String>()

        var currentTag: String? = null
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            when (event) {
                XmlPullParser.START_TAG -> {
                    currentTag = parser.name?.lowercase()
                    when (currentTag) {
                        "meta" -> {
                            if (parser.getAttributeValue(null, "name") == "cover") {
                                coverId = parser.getAttributeValue(null, "content")
                            }
                        }
                        "item" -> {
                            val id = parser.getAttributeValue(null, "id").orEmpty()
                            val href = parser.getAttributeValue(null, "href").orEmpty()
                            val mediaType = parser.getAttributeValue(null, "media-type").orEmpty()
                            val props = parser.getAttributeValue(null, "properties").orEmpty()
                            if (id.isNotEmpty() && href.isNotEmpty()) {
                                manifest[id] = ManifestItem(href, mediaType, props)
                                if (coverId == null && (props.contains("cover-image") || id.equals("cover-image", true))) {
                                    coverId = id
                                }
                            }
                        }
                        "itemref" -> {
                            val idref = parser.getAttributeValue(null, "idref")
                            if (!idref.isNullOrBlank()) spine.add(idref)
                        }
                    }
                }
                XmlPullParser.TEXT -> {
                    val txt = stripControlChars(parser.text.orEmpty()).trim()
                    if (txt.isNotEmpty()) {
                        when (currentTag) {
                            "title" -> if (title == null) title = txt
                            "creator" -> if (author == null) author = txt
                            "language" -> if (language == null) language = txt
                            "description" -> if (description == null) {
                                description = stripHtmlTags(txt)
                            }
                        }
                    }
                }
                XmlPullParser.END_TAG -> {
                    currentTag = null
                }
            }
            event = parser.next()
        }

        return ParsedOpf(title, author, language, description, coverId, manifest, spine)
    }

    private data class HtmlParseResult(val blocks: List<BookBlock>, val detectedTitle: String?)

    private fun stripHtmlTags(raw: String): String {
        return Html.fromHtml(raw, Html.FROM_HTML_MODE_LEGACY).toString()
            .replace('\u00A0', ' ')
            .replace(Regex("\\s+"), " ")
            .trim()
    }

    private fun stripDangerousContainers(html: String): String {
        val blockedTags = setOf("script", "style", "nav", "iframe", "object", "embed", "svg", "noscript")
        val out = StringBuilder(html.length)
        var i = 0
        var activeBlockedTag: String? = null
        var blockedDepth = 0

        while (i < html.length) {
            if (html[i] == '<') {
                val closeBracket = html.indexOf('>', i + 1)
                if (closeBracket == -1) break

                val tagBody = html.substring(i + 1, closeBracket).trim()
                val isClosing = tagBody.startsWith("/")
                val tagName = tagBody.removePrefix("/")
                    .takeWhile { it.isLetterOrDigit() }
                    .lowercase()

                if (activeBlockedTag != null) {
                    if (tagName == activeBlockedTag) {
                        if (isClosing) {
                            blockedDepth--
                            if (blockedDepth <= 0) {
                                activeBlockedTag = null
                                blockedDepth = 0
                            }
                        } else if (!tagBody.endsWith("/")) {
                            blockedDepth++
                        }
                    }
                    i = closeBracket + 1
                    continue
                }

                if (!isClosing && tagName in blockedTags) {
                    if (!tagBody.endsWith("/")) {
                        activeBlockedTag = tagName
                        blockedDepth = 1
                    }
                    i = closeBracket + 1
                    continue
                }

                if (!isClosing && tagName == "hr") {
                    out.append("<p>@@FOLIO_SEP@@</p>")
                    i = closeBracket + 1
                    continue
                }

                out.append(html, i, closeBracket + 1)
                i = closeBracket + 1
            } else {
                if (activeBlockedTag == null) {
                    out.append(html[i])
                }
                i++
            }
        }
        return out.toString()
    }

    private fun extractBlocksFromHtml(rawHtml: String): HtmlParseResult {
        val bounded = rawHtml.take(MAX_CHAPTER_HTML_CHARS)
        val cleaned = stripDangerousContainers(bounded)
        val blocks = mutableListOf<BookBlock>()
        var detectedTitle: String? = null

        val targetTags = setOf("h1", "h2", "h3", "h4", "blockquote", "p", "li")
        var pos = 0

        while (pos < cleaned.length && blocks.size < 5000) {
            val openIdx = cleaned.indexOf('<', pos)
            if (openIdx == -1) break
            val openEnd = cleaned.indexOf('>', openIdx + 1)
            if (openEnd == -1) break

            val tagHeader = cleaned.substring(openIdx + 1, openEnd).trim()
            if (tagHeader.startsWith("/") || tagHeader.endsWith("/")) {
                pos = openEnd + 1
                continue
            }

            val tagName = tagHeader.takeWhile { it.isLetterOrDigit() }.lowercase()
            if (tagName !in targetTags) {
                pos = openEnd + 1
                continue
            }

            val closeMarker = "</$tagName"
            val closeIdx = cleaned.indexOf(closeMarker, openEnd + 1, ignoreCase = true)
            if (closeIdx == -1) {
                pos = openEnd + 1
                continue
            }
            val closeEnd = cleaned.indexOf('>', closeIdx + closeMarker.length)
            if (closeEnd == -1) break

            val inner = cleaned.substring(openEnd + 1, closeIdx)
            val text = stripControlChars(stripHtmlTags(inner))
            if (text.isNotEmpty()) {
                if (text == "@@FOLIO_SEP@@") {
                    blocks.add(BookBlock(BlockType.SEPARATOR, "* * *"))
                } else {
                    when (tagName) {
                        "h1", "h2" -> {
                            if (detectedTitle == null) detectedTitle = text
                            blocks.add(BookBlock(BlockType.HEADING, text))
                        }
                        "h3", "h4" -> blocks.add(BookBlock(BlockType.SUBHEADING, text))
                        "blockquote" -> blocks.add(BookBlock(BlockType.QUOTE, text, italic = true))
                        else -> blocks.add(BookBlock(BlockType.PARAGRAPH, text))
                    }
                }
            }
            pos = closeEnd + 1
        }

        if (blocks.isEmpty()) {
            val plain = stripControlChars(
                Html.fromHtml(cleaned, Html.FROM_HTML_MODE_LEGACY).toString()
            )
            plain.split(Regex("\\n\\s*\\n")).forEach { para ->
                val trimmed = para.replace(Regex("\\s+"), " ").trim()
                if (trimmed.isNotEmpty()) {
                    if (trimmed == "@@FOLIO_SEP@@") {
                        blocks.add(BookBlock(BlockType.SEPARATOR, "* * *"))
                    } else {
                        blocks.add(BookBlock(BlockType.PARAGRAPH, trimmed))
                    }
                }
                if (blocks.size >= 5000) return@forEach
            }
        }

        return HtmlParseResult(blocks, detectedTitle)
    }

    private fun importHtml(html: String, fileName: String): Book {
        val baseTitle = stripControlChars(fileName).replace(Regex("\\.html?$", RegexOption.IGNORE_CASE), "")
        val parsed = extractBlocksFromHtml(html)
        val blocks = parsed.blocks.ifEmpty {
            listOf(BookBlock(BlockType.PARAGRAPH, "Kein lesbarer Inhalt gefunden."))
        }
        val title = parsed.detectedTitle ?: baseTitle.ifBlank { "HTML-Dokument" }
        val chapter = Chapter("ch-1", title, null, blocks, countWords(blocks))
        val desc = blocks.firstOrNull { it.type == BlockType.PARAGRAPH }?.text?.take(180)?.plus("…")
            ?: "Importiertes HTML-Dokument."
        return Book(
            id = "book-${UUID.randomUUID()}",
            title = title,
            author = "HTML-Dokument",
            language = "Deutsch",
            category = "Web-Ausgabe",
            description = desc,
            format = BookFormat.HTML,
            chapters = listOf(chapter),
            totalWords = chapter.wordCount,
            addedAt = System.currentTimeMillis(),
        )
    }

    private fun importPlainOrMarkdown(raw: String, fileName: String, isMarkdown: Boolean): Book {
        val baseTitle = stripControlChars(fileName)
            .replace(Regex("\\.(txt|md|markdown)$", RegexOption.IGNORE_CASE), "")
            .replace('_', ' ')
            .replace('-', ' ')
            .trim()
            .ifBlank { "Textdokument" }

        val lines = raw.replace("\r\n", "\n").split('\n')
        val chapters = mutableListOf<Chapter>()
        var currentTitle = baseTitle
        var currentBlocks = mutableListOf<BookBlock>()
        val paraBuffer = mutableListOf<String>()

        fun flushParagraph() {
            if (paraBuffer.isEmpty()) return
            val text = paraBuffer.joinToString(" ").replace(Regex("\\s+"), " ").trim()
            paraBuffer.clear()
            if (text.isNotEmpty()) {
                val cleanedText = if (isMarkdown) text.replace(Regex("\\*\\*|__|\\*|_"), "") else text
                currentBlocks.add(BookBlock(BlockType.PARAGRAPH, cleanedText))
            }
        }

        fun pushChapterIfNonEmpty() {
            flushParagraph()
            if (currentBlocks.isNotEmpty()) {
                chapters.add(
                    Chapter(
                        id = "ch-${chapters.size + 1}",
                        title = currentTitle,
                        blocks = currentBlocks,
                        wordCount = countWords(currentBlocks),
                    )
                )
                currentBlocks = mutableListOf()
            }
        }

        val chapterRegex = Regex("^(kapitel|chapter|teil|part|abschnitt|brief|act)\\s+[ivxlcdm\\d]+", RegexOption.IGNORE_CASE)

        for (rawLine in lines) {
            val line = rawLine.trim()
            if (line.isEmpty()) {
                flushParagraph()
                continue
            }
            if (isMarkdown && line.startsWith("# ")) {
                pushChapterIfNonEmpty()
                currentTitle = line.drop(2).trim()
                currentBlocks.add(BookBlock(BlockType.HEADING, currentTitle))
                continue
            }
            if (!isMarkdown && chapterRegex.containsMatchIn(line) && line.length < 90) {
                pushChapterIfNonEmpty()
                currentTitle = line
                currentBlocks.add(BookBlock(BlockType.HEADING, line))
                continue
            }
            if (isMarkdown && line.startsWith("## ")) {
                flushParagraph()
                currentBlocks.add(BookBlock(BlockType.SUBHEADING, line.drop(3).trim()))
                continue
            }
            if (line == "---" || line == "***" || line == "* * *") {
                flushParagraph()
                currentBlocks.add(BookBlock(BlockType.SEPARATOR, "* * *"))
                continue
            }
            if (isMarkdown && line.startsWith("> ")) {
                flushParagraph()
                currentBlocks.add(BookBlock(BlockType.QUOTE, line.drop(2).trim(), italic = true))
                continue
            }
            paraBuffer.add(line)
        }
        pushChapterIfNonEmpty()

        if (chapters.size == 1 && chapters[0].blocks.size > 35) {
            val chunks = chapters[0].blocks.chunked(22).mapIndexed { index, slice ->
                Chapter(
                    id = "ch-${index + 1}",
                    title = "Abschnitt ${index + 1}",
                    blocks = slice,
                    wordCount = countWords(slice),
                )
            }
            chapters.clear()
            chapters.addAll(chunks)
        }

        if (chapters.isEmpty()) {
            val emptyBlocks = listOf(BookBlock(BlockType.PARAGRAPH, "Dieses Dokument enthält keinen lesbaren Text."))
            chapters.add(Chapter("ch-1", baseTitle, null, emptyBlocks, countWords(emptyBlocks)))
        }

        val totalWords = chapters.sumOf { it.wordCount }
        val desc = chapters.first().blocks.firstOrNull { it.type == BlockType.PARAGRAPH }?.text?.take(180)?.plus("…")
            ?: "Importiertes Textdokument."

        return Book(
            id = "book-${UUID.randomUUID()}",
            title = baseTitle,
            author = "Unbekannter Autor",
            language = "Deutsch",
            category = if (isMarkdown) "Markdown-Ausgabe" else "Textausgabe",
            description = desc,
            format = if (isMarkdown) BookFormat.MD else BookFormat.TXT,
            chapters = chapters,
            totalWords = totalWords,
            addedAt = System.currentTimeMillis(),
        )
    }
}
