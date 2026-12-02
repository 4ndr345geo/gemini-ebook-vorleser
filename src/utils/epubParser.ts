import JSZip from 'jszip';
import type { Book, BookBlock, Chapter, CoverPalette, InlineSegment } from '../types/ebook';

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_ZIP_ENTRIES = 1500;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_TOTAL_TEXT_CHARS = 15_000_000;
const MAX_DOM_DEPTH = 64;
const MAX_BLOCKS_PER_CHAPTER = 5000;

const SAFE_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function readSafeImageDataUrl(
  file: JSZip.JSZipObject,
  mime: string
): Promise<string | undefined> {
  const internalMeta = (file as unknown as { _data?: { uncompressedSize?: number } })._data;
  if (
    internalMeta &&
    typeof internalMeta.uncompressedSize === 'number' &&
    internalMeta.uncompressedSize > MAX_IMAGE_BYTES
  ) {
    return undefined;
  }
  const bytes = await file.async('uint8array');
  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    return undefined;
  }
  const candidate = `data:${mime};base64,${uint8ToBase64(bytes)}`;
  return isSafeImageSrc(candidate) ? candidate : undefined;
}

const ARCHIVAL_PALETTES: CoverPalette[] = [
  { bg: '#2C2623', ink: '#F5F0E8', accent: '#B45309' },
  { bg: '#1E293B', ink: '#F8FAFC', accent: '#93C5FD' },
  { bg: '#1B3327', ink: '#F2F5F0', accent: '#A7C4A0' },
  { bg: '#3B2322', ink: '#FBF6F0', accent: '#D97757' },
  { bg: '#2E2B26', ink: '#F4EFE6', accent: '#C2A878' },
];

export function isSafeImageSrc(src: string | undefined): boolean {
  if (!src) return false;
  if (src.startsWith('/src/assets/')) return true;
  return /^data:image\/(jpeg|png|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(src);
}

function stripControlChars(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

function pickPalette(seed: string): CoverPalette {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return ARCHIVAL_PALETTES[Math.abs(hash) % ARCHIVAL_PALETTES.length];
}

function countWordsInBlocks(blocks: BookBlock[]): number {
  return blocks.reduce((acc, block) => {
    const text = block.segments.map((s) => s.text).join(' ');
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    return acc + words;
  }, 0);
}

function resolvePath(baseDir: string, relativePath: string): string {
  const cleanRel = stripControlChars(relativePath).split('#')[0].split('?')[0];
  if (!baseDir) {
    const parts = cleanRel.replace(/^\/+/, '').split('/');
    const resolved: string[] = [];
    for (const part of parts) {
      if (!part || part === '.') continue;
      if (part === '..') resolved.pop();
      else resolved.push(part);
    }
    return resolved.join('/');
  }
  const parts = (baseDir + '/' + cleanRel).split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return resolved.join('/');
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function getSafeImageMimeType(filename: string, declaredMime?: string): string | null {
  if (declaredMime) {
    const normalized = declaredMime.trim().toLowerCase().split(';')[0];
    if (SAFE_IMAGE_MIMES.has(normalized)) {
      return normalized;
    }
  }
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'gif':
      return 'image/gif';
    case 'webp':
      return 'image/webp';
    default:
      return null;
  }
}

function mergeAdjacentSegments(segments: InlineSegment[]): InlineSegment[] {
  const merged: InlineSegment[] = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && Boolean(prev.italic) === Boolean(seg.italic) && Boolean(prev.bold) === Boolean(seg.bold)) {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }
  return merged;
}

function extractInlineSegments(node: Node, italic = false, bold = false): InlineSegment[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = stripControlChars(node.textContent ?? '').replace(/\s+/g, ' ');
    return text ? [{ text, italic, bold }] : [];
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'iframe' || tag === 'object') {
    return [];
  }
  if (tag === 'br') return [{ text: '\n', italic, bold }];

  const nextItalic = italic || tag === 'em' || tag === 'i' || tag === 'cite';
  const nextBold = bold || tag === 'strong' || tag === 'b';
  const segments: InlineSegment[] = [];
  el.childNodes.forEach((child) => {
    segments.push(...extractInlineSegments(child, nextItalic, nextBold));
  });
  return mergeAdjacentSegments(segments);
}

async function extractBlocksFromHtml(
  htmlContent: string,
  chapterDir: string,
  zip?: JSZip
): Promise<{ blocks: BookBlock[]; detectedTitle?: string }> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlContent, 'text/html');
  const body = doc.body ?? doc.documentElement;
  const blocks: BookBlock[] = [];
  let detectedTitle: string | undefined;

  const processNode = async (el: Element, depth = 0) => {
    if (depth > MAX_DOM_DEPTH || blocks.length >= MAX_BLOCKS_PER_CHAPTER) {
      return;
    }
    const tag = el.tagName.toLowerCase();
    if (
      tag === 'script' ||
      tag === 'style' ||
      tag === 'nav' ||
      tag === 'iframe' ||
      tag === 'object' ||
      tag === 'embed'
    ) {
      return;
    }

    if (tag === 'h1' || tag === 'h2') {
      const segments = extractInlineSegments(el);
      const text = segments.map((s) => s.text).join('').trim();
      if (text) {
        if (!detectedTitle) detectedTitle = text;
        blocks.push({ type: 'heading', segments: [{ text }] });
      }
      return;
    }

    if (tag === 'h3' || tag === 'h4' || tag === 'h5') {
      const segments = extractInlineSegments(el);
      const text = segments.map((s) => s.text).join('').trim();
      if (text) {
        blocks.push({ type: 'subheading', segments: [{ text }] });
      }
      return;
    }

    if (tag === 'blockquote') {
      const segments = extractInlineSegments(el);
      const text = segments.map((s) => s.text).join('').trim();
      if (text) {
        blocks.push({ type: 'quote', segments });
      }
      return;
    }

    if (tag === 'hr') {
      blocks.push({ type: 'separator', segments: [{ text: '* * *' }] });
      return;
    }

    if (tag === 'img') {
      const src = el.getAttribute('src');
      if (src && zip) {
        const fullPath = resolvePath(chapterDir, src);
        const file = zip.file(fullPath) ?? zip.file(safeDecodeURIComponent(fullPath));
        const mime = getSafeImageMimeType(fullPath);
        if (file && mime) {
          const dataUrl = await readSafeImageDataUrl(file, mime);
          if (dataUrl) {
            blocks.push({
              type: 'image',
              segments: [],
              imageUrl: dataUrl,
              caption: stripControlChars(el.getAttribute('alt') || '') || undefined,
            });
          }
        }
      }
      return;
    }

    if (tag === 'p' || tag === 'li' || tag === 'pre') {
      const img = el.querySelector('img');
      if (img && el.textContent?.trim() === '') {
        await processNode(img, depth + 1);
        return;
      }
      const segments = extractInlineSegments(el);
      const trimmed = segments.map((s) => s.text).join('').trim();
      if (trimmed) {
        if (segments.length > 0) {
          segments[0] = { ...segments[0], text: segments[0].text.replace(/^\s+/, '') };
        }
        blocks.push({ type: 'paragraph', segments: mergeAdjacentSegments(segments) });
      }
      return;
    }

    const childEls = Array.from(el.children);
    if (childEls.length === 0) {
      const text = stripControlChars(el.textContent ?? '').trim();
      if (text) {
        blocks.push({ type: 'paragraph', segments: [{ text }] });
      }
    } else {
      for (const child of childEls) {
        await processNode(child, depth + 1);
      }
    }
  };

  if (body) {
    for (const child of Array.from(body.children)) {
      await processNode(child, 0);
    }
  }

  return { blocks, detectedTitle };
}

function parseInlineMarkdown(line: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: line.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      segments.push({ text: token.slice(2, -2), bold: true });
    } else {
      segments.push({ text: token.slice(1, -1), italic: true });
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    segments.push({ text: line.slice(lastIndex) });
  }
  return mergeAdjacentSegments(segments);
}

function parsePlainOrMarkdown(raw: string, filename: string, isMarkdown: boolean): Book {
  const cleaned = stripControlChars(raw).slice(0, MAX_TOTAL_TEXT_CHARS);
  const normalized = cleaned.replace(/\r\n/g, '\n').trim();
  const baseTitle = stripControlChars(filename)
    .replace(/\.(txt|md|markdown)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();

  const lines = normalized.split('\n');
  const chapters: Chapter[] = [];
  let currentTitle = baseTitle || 'Textdokument';
  let currentBlocks: BookBlock[] = [];
  let paragraphBuffer: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuffer.length === 0) return;
    const text = paragraphBuffer.join(' ').replace(/\s+/g, ' ').trim();
    paragraphBuffer = [];
    if (!text) return;
    currentBlocks.push({
      type: 'paragraph',
      segments: isMarkdown ? parseInlineMarkdown(text) : [{ text }],
    });
  };

  const pushChapterIfNonEmpty = () => {
    flushParagraph();
    if (currentBlocks.length > 0) {
      const wordCount = countWordsInBlocks(currentBlocks);
      chapters.push({
        id: `ch-${chapters.length + 1}`,
        title: currentTitle,
        blocks: currentBlocks,
        wordCount,
      });
      currentBlocks = [];
    }
  };

  const chapterHeadingPattern = /^(kapitel|chapter|teil|part|abschnitt|brief|act)\s+[ivxlcdm\d]+/i;

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      flushParagraph();
      continue;
    }

    if (isMarkdown && line.startsWith('# ')) {
      pushChapterIfNonEmpty();
      currentTitle = line.slice(2).trim();
      currentBlocks.push({ type: 'heading', segments: [{ text: currentTitle }] });
      continue;
    }

    if (!isMarkdown && chapterHeadingPattern.test(line) && line.length < 90) {
      pushChapterIfNonEmpty();
      currentTitle = line;
      currentBlocks.push({ type: 'heading', segments: [{ text: line }] });
      continue;
    }

    if (isMarkdown && line.startsWith('## ')) {
      flushParagraph();
      currentBlocks.push({ type: 'subheading', segments: [{ text: line.slice(3).trim() }] });
      continue;
    }

    if (isMarkdown && (line === '---' || line === '***')) {
      flushParagraph();
      currentBlocks.push({ type: 'separator', segments: [{ text: '* * *' }] });
      continue;
    }

    if (isMarkdown && line.startsWith('> ')) {
      flushParagraph();
      currentBlocks.push({ type: 'quote', segments: parseInlineMarkdown(line.slice(2).trim()) });
      continue;
    }

    if (line === '* * *' || line === '---') {
      flushParagraph();
      currentBlocks.push({ type: 'separator', segments: [{ text: '* * *' }] });
      continue;
    }

    paragraphBuffer.push(line);
  }

  pushChapterIfNonEmpty();

  if (chapters.length === 1 && chapters[0].blocks.length > 35) {
    const allBlocks = chapters[0].blocks;
    const chunked: Chapter[] = [];
    const chunkSize = 22;
    for (let i = 0; i < allBlocks.length; i += chunkSize) {
      const slice = allBlocks.slice(i, i + chunkSize);
      chunked.push({
        id: `ch-${chunked.length + 1}`,
        title: `Abschnitt ${chunked.length + 1}`,
        blocks: slice,
        wordCount: countWordsInBlocks(slice),
      });
    }
    chapters.splice(0, chapters.length, ...chunked);
  }

  if (chapters.length === 0) {
    chapters.push({
      id: 'ch-1',
      title: baseTitle || 'Leeres Dokument',
      blocks: [{ type: 'paragraph', segments: [{ text: 'Dieses Dokument enthält keinen lesbaren Text.' }] }],
      wordCount: 6,
    });
  }

  const totalWords = chapters.reduce((acc, ch) => acc + ch.wordCount, 0);
  const firstParagraph = chapters[0]?.blocks.find((b) => b.type === 'paragraph');
  const excerpt = firstParagraph
    ? firstParagraph.segments.map((s) => s.text).join('').slice(0, 180) + '…'
    : 'Importiertes Textdokument.';

  return {
    id: `book-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: baseTitle || 'Unbenanntes Buch',
    author: 'Unbekannter Autor',
    language: 'Deutsch',
    category: isMarkdown ? 'Markdown-Ausgabe' : 'Textausgabe',
    description: excerpt,
    coverPalette: pickPalette(baseTitle || filename),
    format: isMarkdown ? 'md' : 'txt',
    chapters,
    totalWords,
    currentChapterIndex: 0,
    currentBlockIndex: 0,
    scrollProgress: 0,
    addedAt: Date.now(),
  };
}

async function parseEpubFile(file: File): Promise<Book> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const entryCount = Object.keys(zip.files).length;
  if (entryCount > MAX_ZIP_ENTRIES) {
    throw new Error('Die EPUB-Datei überschreitet die maximal zulässige Anzahl interner Einträge.');
  }

  const parser = new DOMParser();

  const containerFile = zip.file('META-INF/container.xml');
  if (!containerFile) {
    throw new Error('Ungültige EPUB-Datei: container.xml fehlt.');
  }
  const containerXml = await containerFile.async('string');
  const containerDoc = parser.parseFromString(containerXml, 'application/xml');
  const rootfileEl = containerDoc.querySelector('rootfile');
  const rawOpfPath = rootfileEl?.getAttribute('full-path');
  if (!rawOpfPath) {
    throw new Error('Ungültige EPUB-Datei: OPF-Pfad nicht gefunden.');
  }

  const opfPath = resolvePath('', rawOpfPath);
  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';
  const opfFile = zip.file(opfPath);
  if (!opfFile) {
    throw new Error('OPF-Metadatendatei nicht im Archiv gefunden.');
  }

  const opfXml = await opfFile.async('string');
  const opfDoc = parser.parseFromString(opfXml, 'application/xml');

  const getDcText = (localName: string): string | undefined => {
    const byTag =
      opfDoc.getElementsByTagName(`dc:${localName}`)[0] ??
      opfDoc.getElementsByTagName(localName)[0];
    const val = stripControlChars(byTag?.textContent ?? '').trim();
    return val || undefined;
  };

  const title = getDcText('title') || stripControlChars(file.name).replace(/\.epub$/i, '');
  const author = getDcText('creator') || 'Unbekannter Autor';
  const languageRaw = getDcText('language') || 'de';
  const language = languageRaw.toLowerCase().startsWith('de')
    ? 'Deutsch'
    : languageRaw.toLowerCase().startsWith('en')
    ? 'Englisch'
    : languageRaw.slice(0, 12).toUpperCase();
  const descriptionRaw = getDcText('description') || '';
  const description = stripControlChars(descriptionRaw.replace(/<[^>]+>/g, '')).trim();

  const manifest = new Map<string, { href: string; mediaType: string; properties: string }>();
  const itemEls = Array.from(opfDoc.querySelectorAll('manifest > item'));
  let ncxHref: string | undefined;
  let navHref: string | undefined;
  let coverItemId: string | undefined;

  const coverMeta = opfDoc.querySelector('metadata > meta[name="cover"]');
  if (coverMeta) {
    coverItemId = coverMeta.getAttribute('content') ?? undefined;
  }

  for (const item of itemEls) {
    const id = item.getAttribute('id') ?? '';
    const href = item.getAttribute('href') ?? '';
    const mediaType = item.getAttribute('media-type') ?? '';
    const properties = item.getAttribute('properties') ?? '';
    if (id && href) {
      manifest.set(id, { href, mediaType, properties });
      if (mediaType === 'application/x-dtbncx+xml' || id === 'ncx') {
        ncxHref = href;
      }
      if (properties.includes('nav')) {
        navHref = href;
      }
      if (!coverItemId && (properties.includes('cover-image') || id.toLowerCase() === 'cover-image')) {
        coverItemId = id;
      }
    }
  }

  if (!coverItemId) {
    for (const [id, info] of manifest.entries()) {
      if (info.mediaType.startsWith('image/') && /cover/i.test(info.href)) {
        coverItemId = id;
        break;
      }
    }
  }

  let coverUrl: string | undefined;
  if (coverItemId && manifest.has(coverItemId)) {
    const coverInfo = manifest.get(coverItemId)!;
    const coverPath = resolvePath(opfDir, coverInfo.href);
    const coverFile = zip.file(coverPath) ?? zip.file(safeDecodeURIComponent(coverPath));
    const safeMime = getSafeImageMimeType(coverPath, coverInfo.mediaType);
    if (coverFile && safeMime) {
      coverUrl = await readSafeImageDataUrl(coverFile, safeMime);
    }
  }

  const tocTitles = new Map<string, string>();
  if (navHref) {
    const navPath = resolvePath(opfDir, navHref);
    const navDir = navPath.includes('/') ? navPath.slice(0, navPath.lastIndexOf('/')) : '';
    const navFile = zip.file(navPath);
    if (navFile) {
      const navHtml = await navFile.async('string');
      const navDoc = parser.parseFromString(navHtml, 'text/html');
      const links = Array.from(navDoc.querySelectorAll('nav a'));
      for (const a of links) {
        const href = a.getAttribute('href');
        const label = stripControlChars(a.textContent ?? '').trim();
        if (href && label) {
          tocTitles.set(resolvePath(navDir, href), label);
        }
      }
    }
  } else if (ncxHref) {
    const ncxPath = resolvePath(opfDir, ncxHref);
    const ncxDir = ncxPath.includes('/') ? ncxPath.slice(0, ncxPath.lastIndexOf('/')) : '';
    const ncxFile = zip.file(ncxPath);
    if (ncxFile) {
      const ncxXml = await ncxFile.async('string');
      const ncxDoc = parser.parseFromString(ncxXml, 'application/xml');
      const navPoints = Array.from(ncxDoc.querySelectorAll('navPoint'));
      for (const np of navPoints) {
        const label = stripControlChars(np.querySelector('navLabel > text')?.textContent ?? '').trim();
        const src = np.querySelector('content')?.getAttribute('src');
        if (label && src) {
          tocTitles.set(resolvePath(ncxDir, src), label);
        }
      }
    }
  }

  const spineItems = Array.from(opfDoc.querySelectorAll('spine > itemref'));
  const chapters: Chapter[] = [];
  let cumulativeTextChars = 0;

  for (const itemref of spineItems) {
    const idref = itemref.getAttribute('idref');
    if (!idref) continue;
    const item = manifest.get(idref);
    if (!item) continue;
    if (!item.mediaType.includes('html') && !item.mediaType.includes('xml')) continue;

    const chapterPath = resolvePath(opfDir, item.href);
    const chapterDir = chapterPath.includes('/') ? chapterPath.slice(0, chapterPath.lastIndexOf('/')) : '';
    const chapterFile = zip.file(chapterPath) ?? zip.file(safeDecodeURIComponent(chapterPath));
    if (!chapterFile) continue;

    const html = await chapterFile.async('string');
    cumulativeTextChars += html.length;
    if (cumulativeTextChars > MAX_TOTAL_TEXT_CHARS) {
      throw new Error('Die Textmenge dieser EPUB-Datei überschreitet das zulässige Speicherlimit.');
    }

    const { blocks, detectedTitle } = await extractBlocksFromHtml(html, chapterDir, zip);

    const hasText = blocks.some((b) => b.type !== 'image' && b.type !== 'separator');
    if (!hasText && blocks.length === 0) continue;

    const tocTitle = tocTitles.get(chapterPath);
    const chapterTitle = tocTitle || detectedTitle || `Kapitel ${chapters.length + 1}`;
    const wordCount = countWordsInBlocks(blocks);

    if (wordCount < 4 && blocks.every((b) => b.type === 'image') && coverUrl) continue;

    chapters.push({
      id: `ch-${chapters.length + 1}`,
      title: chapterTitle,
      blocks,
      wordCount,
    });
  }

  if (chapters.length === 0) {
    throw new Error('Keine lesbaren Kapitel in dieser EPUB-Datei gefunden.');
  }

  const totalWords = chapters.reduce((acc, ch) => acc + ch.wordCount, 0);
  const firstPara = chapters[0]?.blocks.find((b) => b.type === 'paragraph');
  const fallbackDesc = firstPara
    ? firstPara.segments.map((s) => s.text).join('').slice(0, 190) + '…'
    : 'Importierte EPUB-Ausgabe.';

  return {
    id: `book-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title,
    author,
    language,
    category: 'EPUB-Ausgabe',
    description: description || fallbackDesc,
    coverUrl,
    coverPalette: coverUrl ? undefined : pickPalette(title),
    format: 'epub',
    chapters,
    totalWords,
    currentChapterIndex: 0,
    currentBlockIndex: 0,
    scrollProgress: 0,
    addedAt: Date.now(),
  };
}

export async function parseBookFile(file: File): Promise<Book> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Die gewählte Datei ist größer als 50 MB und kann nicht verarbeitet werden.');
  }

  const lower = file.name.toLowerCase();
  if (lower.endsWith('.epub')) {
    return parseEpubFile(file);
  }
  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    const html = await file.text();
    if (html.length > MAX_TOTAL_TEXT_CHARS) {
      throw new Error('Die HTML-Datei überschreitet das zulässige Textlimit.');
    }
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const title =
      stripControlChars(doc.title ?? '').trim() ||
      stripControlChars(file.name).replace(/\.html?$/i, '');
    const { blocks } = await extractBlocksFromHtml(html, '');
    const wordCount = countWordsInBlocks(blocks);
    const firstPara = blocks.find((b) => b.type === 'paragraph');
    return {
      id: `book-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      author: 'HTML-Dokument',
      language: 'Deutsch',
      category: 'Web-Ausgabe',
      description: firstPara
        ? firstPara.segments.map((s) => s.text).join('').slice(0, 180) + '…'
        : 'Importiertes HTML-Dokument.',
      coverPalette: pickPalette(title),
      format: 'html',
      chapters: [
        {
          id: 'ch-1',
          title,
          blocks:
            blocks.length > 0
              ? blocks
              : [{ type: 'paragraph', segments: [{ text: 'Kein Inhalt gefunden.' }] }],
          wordCount,
        },
      ],
      totalWords: wordCount,
      currentChapterIndex: 0,
      currentBlockIndex: 0,
      scrollProgress: 0,
      addedAt: Date.now(),
    };
  }
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
    const text = await file.text();
    return parsePlainOrMarkdown(text, file.name, true);
  }
  if (lower.endsWith('.txt')) {
    const text = await file.text();
    return parsePlainOrMarkdown(text, file.name, false);
  }

  throw new Error(
    'Nicht unterstütztes Dateiformat. Bitte wählen Sie eine .epub-, .txt-, .md- oder .html-Datei.'
  );
}
