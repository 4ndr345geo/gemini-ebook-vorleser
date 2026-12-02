export type BookFormat = 'epub' | 'txt' | 'md' | 'html' | 'klassiker';

export interface InlineSegment {
  text: string;
  italic?: boolean;
  bold?: boolean;
}

export type BookBlockType = 'heading' | 'subheading' | 'paragraph' | 'quote' | 'separator' | 'image';

export interface BookBlock {
  type: BookBlockType;
  segments: InlineSegment[];
  imageUrl?: string;
  caption?: string;
}

export interface Chapter {
  id: string;
  title: string;
  subtitle?: string;
  blocks: BookBlock[];
  wordCount: number;
}

export interface CoverPalette {
  bg: string;
  ink: string;
  accent: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  year?: string;
  language: string;
  category: string;
  description: string;
  coverUrl?: string;
  coverPalette?: CoverPalette;
  format: BookFormat;
  chapters: Chapter[];
  totalWords: number;
  currentChapterIndex: number;
  currentBlockIndex: number;
  scrollProgress: number;
  addedAt: number;
  lastReadAt?: number;
  isPreloaded?: boolean;
}

export interface Bookmark {
  id: string;
  bookId: string;
  chapterIndex: number;
  blockIndex: number;
  label: string;
  excerpt: string;
  createdAt: number;
}

export type HighlightColor = 'amber' | 'sage' | 'lapis';

export interface Annotation {
  id: string;
  bookId: string;
  chapterIndex: number;
  blockIndex: number;
  startOffset: number;
  endOffset: number;
  text: string;
  note?: string;
  color: HighlightColor;
  createdAt: number;
}

export type ReaderTheme = 'buetten' | 'alabaster' | 'nacht';
export type ReaderFontFamily = 'source-serif' | 'lora' | 'cormorant' | 'sans';
export type ReaderMeasure = 'schmal' | 'mittel' | 'breit';
export type ReaderLayoutMode = 'fortlaufend' | 'seitenweise';

export interface ReaderSettings {
  theme: ReaderTheme;
  fontFamily: ReaderFontFamily;
  fontSize: number;
  lineHeight: number;
  measure: ReaderMeasure;
  layoutMode: ReaderLayoutMode;
  dropCaps: boolean;
  speechRate: number;
  speechPitch: number;
  speechVoiceURI: string;
  speechDurationMinutes: number; // 0 = unbegrenzt / bis Buch-Ende
}

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: 'buetten',
  fontFamily: 'source-serif',
  fontSize: 19,
  lineHeight: 1.75,
  measure: 'mittel',
  layoutMode: 'fortlaufend',
  dropCaps: true,
  speechRate: 1.0,
  speechPitch: 1.0,
  speechVoiceURI: '',
  speechDurationMinutes: 15,
};
