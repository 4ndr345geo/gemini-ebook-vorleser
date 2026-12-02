import type {
  Annotation,
  Book,
  Bookmark,
  ReaderFontFamily,
  ReaderLayoutMode,
  ReaderMeasure,
  ReaderSettings,
  ReaderTheme,
} from '../types/ebook';
import { DEFAULT_READER_SETTINGS } from '../types/ebook';

const DB_NAME = 'folio_ebook_db';
const DB_VERSION = 1;
const SETTINGS_KEY = 'folio_reader_settings_v1';
const SEEDED_KEY = 'folio_library_seeded_v1';

const VALID_THEMES = new Set<ReaderTheme>(['buetten', 'alabaster', 'nacht']);
const VALID_FONTS = new Set<ReaderFontFamily>(['source-serif', 'lora', 'cormorant', 'sans']);
const VALID_MEASURES = new Set<ReaderMeasure>(['schmal', 'mittel', 'breit']);
const VALID_LAYOUTS = new Set<ReaderLayoutMode>(['fortlaufend', 'seitenweise']);

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, val));
}

function sanitizeReaderSettings(rawObj: unknown): ReaderSettings {
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    return DEFAULT_READER_SETTINGS;
  }
  const obj = rawObj as Record<string, unknown>;
  return {
    theme: VALID_THEMES.has(obj.theme as ReaderTheme)
      ? (obj.theme as ReaderTheme)
      : DEFAULT_READER_SETTINGS.theme,
    fontFamily: VALID_FONTS.has(obj.fontFamily as ReaderFontFamily)
      ? (obj.fontFamily as ReaderFontFamily)
      : DEFAULT_READER_SETTINGS.fontFamily,
    fontSize: Math.round(clampNumber(obj.fontSize, 13, 30, DEFAULT_READER_SETTINGS.fontSize)),
    lineHeight: clampNumber(obj.lineHeight, 1.35, 2.2, DEFAULT_READER_SETTINGS.lineHeight),
    measure: VALID_MEASURES.has(obj.measure as ReaderMeasure)
      ? (obj.measure as ReaderMeasure)
      : DEFAULT_READER_SETTINGS.measure,
    layoutMode: VALID_LAYOUTS.has(obj.layoutMode as ReaderLayoutMode)
      ? (obj.layoutMode as ReaderLayoutMode)
      : DEFAULT_READER_SETTINGS.layoutMode,
    dropCaps:
      typeof obj.dropCaps === 'boolean' ? obj.dropCaps : DEFAULT_READER_SETTINGS.dropCaps,
    speechRate: clampNumber(obj.speechRate, 0.6, 2.0, DEFAULT_READER_SETTINGS.speechRate),
    speechPitch: clampNumber(obj.speechPitch, 0.6, 1.5, DEFAULT_READER_SETTINGS.speechPitch),
    speechVoiceURI:
      typeof obj.speechVoiceURI === 'string' && obj.speechVoiceURI.length <= 250
        ? obj.speechVoiceURI
        : DEFAULT_READER_SETTINGS.speechVoiceURI,
    speechDurationMinutes: Math.round(
      clampNumber(
        obj.speechDurationMinutes,
        0,
        180,
        DEFAULT_READER_SETTINGS.speechDurationMinutes
      )
    ),
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('books')) {
        db.createObjectStore('books', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('bookmarks')) {
        const bmStore = db.createObjectStore('bookmarks', { keyPath: 'id' });
        bmStore.createIndex('bookId', 'bookId', { unique: false });
      }
      if (!db.objectStoreNames.contains('annotations')) {
        const anStore = db.createObjectStore('annotations', { keyPath: 'id' });
        anStore.createIndex('bookId', 'bookId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getAllBooks(): Promise<Book[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('books', 'readonly');
    const store = tx.objectStore('books');
    const req = store.getAll();
    req.onsuccess = () => {
      const raw = Array.isArray(req.result) ? req.result : [];
      const books = (raw as Book[])
        .filter(
          (b) =>
            b &&
            typeof b.id === 'string' &&
            typeof b.title === 'string' &&
            Array.isArray(b.chapters)
        )
        .sort((a, b) => {
          const aTime = a.lastReadAt ?? a.addedAt;
          const bTime = b.lastReadAt ?? b.addedAt;
          return bTime - aTime;
        });
      resolve(books);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveBook(book: Book): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('books', 'readwrite');
    tx.objectStore('books').put(book);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteBook(bookId: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['books', 'bookmarks', 'annotations'], 'readwrite');
    tx.objectStore('books').delete(bookId);

    const bmIdx = tx.objectStore('bookmarks').index('bookId');
    const bmReq = bmIdx.getAllKeys(bookId);
    bmReq.onsuccess = () => {
      for (const key of bmReq.result) {
        tx.objectStore('bookmarks').delete(key);
      }
    };

    const anIdx = tx.objectStore('annotations').index('bookId');
    const anReq = anIdx.getAllKeys(bookId);
    anReq.onsuccess = () => {
      for (const key of anReq.result) {
        tx.objectStore('annotations').delete(key);
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllBookmarks(): Promise<Bookmark[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('bookmarks', 'readonly');
    const req = tx.objectStore('bookmarks').getAll();
    req.onsuccess = () => {
      const raw = Array.isArray(req.result) ? req.result : [];
      const items = (raw as Bookmark[])
        .filter((bm) => bm && typeof bm.id === 'string' && typeof bm.bookId === 'string')
        .sort((a, b) => b.createdAt - a.createdAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveBookmark(bookmark: Bookmark): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('bookmarks', 'readwrite');
    tx.objectStore('bookmarks').put(bookmark);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteBookmark(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('bookmarks', 'readwrite');
    tx.objectStore('bookmarks').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllAnnotations(): Promise<Annotation[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('annotations', 'readonly');
    const req = tx.objectStore('annotations').getAll();
    req.onsuccess = () => {
      const raw = Array.isArray(req.result) ? req.result : [];
      const items = (raw as Annotation[])
        .filter(
          (a) =>
            a &&
            typeof a.id === 'string' &&
            typeof a.bookId === 'string' &&
            typeof a.text === 'string'
        )
        .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveAnnotation(annotation: Annotation): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('annotations', 'readwrite');
    tx.objectStore('annotations').put(annotation);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteAnnotation(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('annotations', 'readwrite');
    tx.objectStore('annotations').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function loadReaderSettings(): ReaderSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_READER_SETTINGS;
    const parsed: unknown = JSON.parse(raw);
    return sanitizeReaderSettings(parsed);
  } catch {
    return DEFAULT_READER_SETTINGS;
  }
}

export function saveReaderSettings(settings: ReaderSettings): void {
  try {
    const safe = sanitizeReaderSettings(settings);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(safe));
  } catch {
    // Ignore storage quota errors
  }
}

export function isLibrarySeeded(): boolean {
  return localStorage.getItem(SEEDED_KEY) === 'true';
}

export function markLibrarySeeded(): void {
  localStorage.setItem(SEEDED_KEY, 'true');
}
