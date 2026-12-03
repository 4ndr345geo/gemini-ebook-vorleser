import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  ChevronLeft,
  ChevronRight,
  Copy,
  List,
  MessageSquare,
  Search,
  Trash2,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import type {
  Annotation,
  Book,
  Bookmark,
  HighlightColor,
  ReaderSettings,
} from '../types/ebook';
import { ReaderParagraph } from './ReaderParagraph';
import { ReaderSettingsPanel } from './ReaderSettingsPanel';
import { SpeechPlayerBar } from './SpeechPlayerBar';

interface ReaderViewProps {
  book: Book;
  initialChapterIndex: number;
  initialBlockIndex: number;
  bookmarks: Bookmark[];
  annotations: Annotation[];
  settings: ReaderSettings;
  onUpdateSettings: (next: ReaderSettings) => void;
  onUpdateProgress: (
    bookId: string,
    chapterIndex: number,
    blockIndex: number,
    scrollProgress: number
  ) => void;
  onToggleBookmark: (chapterIndex: number, blockIndex: number, excerpt: string) => void;
  onDeleteBookmark: (id: string) => void;
  onAddAnnotation: (ann: Omit<Annotation, 'id' | 'createdAt'>) => void;
  onDeleteAnnotation: (id: string) => void;
  onExit: () => void;
}

type DrawerMode = 'none' | 'toc' | 'search' | 'notes';

interface SelectionDraft {
  blockIndex: number;
  startOffset: number;
  endOffset: number;
  text: string;
  rect: { top: number; left: number };
}

function getThemeStyles(theme: ReaderSettings['theme']) {
  switch (theme) {
    case 'alabaster':
      return {
        page: 'bg-[#FFFFFF] text-[#0A0A0A]',
        bar: 'bg-[#FFFFFF]/95 border-[#E5E5E5] text-[#0A0A0A]',
        drawer: 'bg-[#FFFFFF] border-[#E5E5E5] text-[#0A0A0A]',
        muted: 'text-[#666666]',
        border: 'border-[#E5E5E5]',
        hover: 'hover:bg-[#F5F5F5]',
      };
    case 'nacht':
      return {
        page: 'bg-[#141413] text-[#E7E2D8] tracking-[0.008em]',
        bar: 'bg-[#141413]/95 border-[#292724] text-[#E7E2D8]',
        drawer: 'bg-[#1C1B19] border-[#292724] text-[#E7E2D8]',
        muted: 'text-[#A8A29E]',
        border: 'border-[#292724]',
        hover: 'hover:bg-[#252320]',
      };
    case 'buetten':
    default:
      return {
        page: 'bg-[#FBF9F5] text-[#1C1917]',
        bar: 'bg-[#FBF9F5]/95 border-[#E5DEC9] text-[#1C1917]',
        drawer: 'bg-[#FBF9F5] border-[#E5DEC9] text-[#1C1917]',
        muted: 'text-[#57534E]',
        border: 'border-[#E5DEC9]',
        hover: 'hover:bg-[#F3EFE7]',
      };
  }
}

function getFontClass(fontFamily: ReaderSettings['fontFamily']): string {
  switch (fontFamily) {
    case 'lora':
      return 'font-reader-lora';
    case 'cormorant':
      return 'font-reader-cormorant';
    case 'sans':
      return 'font-reader-sans';
    case 'source-serif':
    default:
      return 'font-reader-source';
  }
}

function getMeasureClass(measure: ReaderSettings['measure']): string {
  switch (measure) {
    case 'schmal':
      return 'max-w-[56ch]';
    case 'breit':
      return 'max-w-[78ch]';
    case 'mittel':
    default:
      return 'max-w-[66ch]';
  }
}

export function ReaderView({
  book,
  initialChapterIndex,
  initialBlockIndex,
  bookmarks,
  annotations,
  settings,
  onUpdateSettings,
  onUpdateProgress,
  onToggleBookmark,
  onDeleteBookmark,
  onAddAnnotation,
  onDeleteAnnotation,
  onExit,
}: ReaderViewProps) {
  const [chapterIndex, setChapterIndex] = useState(
    Math.min(Math.max(0, initialChapterIndex), book.chapters.length - 1)
  );
  const [drawer, setDrawer] = useState<DrawerMode>('none');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [speechOpen, setSpeechOpen] = useState(false);
  const [speakingBlockIndex, setSpeakingBlockIndex] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [highlightedBlock, setHighlightedBlock] = useState<number | null>(
    initialBlockIndex > 0 ? initialBlockIndex : null
  );

  // Selection & annotation creation
  const [selectionDraft, setSelectionDraft] = useState<SelectionDraft | null>(null);
  const [noteInputOpen, setNoteInputOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [copiedFeedback, setCopiedFeedback] = useState(false);

  // Pagination & horizontal swipe state
  const [currentPage, setCurrentPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [pageStride, setPageStride] = useState(0);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDraggingPage, setIsDraggingPage] = useState(false);

  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const paginatedViewportRef = useRef<HTMLDivElement>(null);
  const paginatedTrackRef = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const pendingLastPageRef = useRef(false);
  const touchGestureRef = useRef<{
    x: number;
    y: number;
    time: number;
    lock: 'none' | 'horizontal' | 'vertical';
  } | null>(null);
  const suppressTapUntilRef = useRef(0);
  const wheelCooldownRef = useRef(0);

  const chapter = book.chapters[chapterIndex] ?? book.chapters[0];
  const themeStyles = getThemeStyles(settings.theme);

  const bookBookmarks = useMemo(
    () => bookmarks.filter((b) => b.bookId === book.id),
    [bookmarks, book.id]
  );

  const bookAnnotations = useMemo(
    () => annotations.filter((a) => a.bookId === book.id),
    [annotations, book.id]
  );

  const chapterAnnotations = useMemo(
    () => bookAnnotations.filter((a) => a.chapterIndex === chapterIndex),
    [bookAnnotations, chapterIndex]
  );

  const isCurrentChapterBookmarked = useMemo(
    () => bookBookmarks.some((b) => b.chapterIndex === chapterIndex),
    [bookBookmarks, chapterIndex]
  );

  // Calculate overall book progress percentage
  const overallProgress = useMemo(() => {
    const wordsBefore = book.chapters
      .slice(0, chapterIndex)
      .reduce((sum, ch) => sum + ch.wordCount, 0);
    const total = Math.max(1, book.totalWords);
    if (settings.layoutMode === 'seitenweise' && totalPages > 0) {
      const chapterRatio = (currentPage + 1) / totalPages;
      const readWords = wordsBefore + chapter.wordCount * chapterRatio;
      return Math.min(100, Math.max(1, Math.round((readWords / total) * 100)));
    }
    const base = Math.round(((wordsBefore + chapter.wordCount * 0.5) / total) * 100);
    return Math.min(100, Math.max(book.chapters.length === 1 ? 10 : 1, base));
  }, [book, chapterIndex, chapter.wordCount, settings.layoutMode, currentPage, totalPages]);

  const remainingMinutes = useMemo(() => {
    const readRatio = overallProgress / 100;
    const wordsLeft = Math.max(0, book.totalWords * (1 - readRatio));
    return Math.max(1, Math.round(wordsLeft / 220));
  }, [book.totalWords, overallProgress]);

  // Persist progress when chapter or page changes
  useEffect(() => {
    onUpdateProgress(book.id, chapterIndex, 0, overallProgress);
  }, [book.id, chapterIndex, overallProgress, onUpdateProgress]);

  // Scroll to target block when jumping from bookmark/annotation/search
  const scrollToBlock = useCallback((blockIdx: number) => {
    setHighlightedBlock(blockIdx);
    requestAnimationFrame(() => {
      const target = articleRef.current?.querySelector(`[data-block-index="${blockIdx}"]`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
    const timer = window.setTimeout(() => setHighlightedBlock(null), 2600);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (initialBlockIndex > 0 && settings.layoutMode === 'fortlaufend') {
      scrollToBlock(initialBlockIndex);
    } else if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTo({ top: 0 });
    }
    if (!pendingLastPageRef.current) {
      setCurrentPage(0);
    }
  }, [chapterIndex, initialBlockIndex, scrollToBlock, settings.layoutMode]);

  // Recalculate paginated columns when settings, chapter, or viewport size changes
  const measurePagination = useCallback(() => {
    if (settings.layoutMode !== 'seitenweise') return;
    const viewport = paginatedViewportRef.current;
    const track = paginatedTrackRef.current;
    if (!viewport || !track) return;

    const vw = viewport.clientWidth;
    if (vw <= 0) return;
    const gap = 56;
    const stride = vw + gap;
    const sw = track.scrollWidth;
    const count = Math.max(1, Math.round((sw + gap) / stride));
    setPageStride(stride);
    setTotalPages(count);
    if (pendingLastPageRef.current) {
      pendingLastPageRef.current = false;
      setCurrentPage(count - 1);
    } else {
      setCurrentPage((prev) => Math.min(prev, count - 1));
    }
  }, [settings.layoutMode]);

  useEffect(() => {
    if (settings.layoutMode !== 'seitenweise') return;
    const id = requestAnimationFrame(() => {
      measurePagination();
    });
    const onResize = () => measurePagination();
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('resize', onResize);
    };
  }, [
    settings.layoutMode,
    settings.fontSize,
    settings.lineHeight,
    settings.fontFamily,
    settings.dropCaps,
    speechOpen,
    chapterIndex,
    measurePagination,
  ]);

  const goToNextPageOrChapter = useCallback(() => {
    if (settings.layoutMode === 'seitenweise') {
      if (currentPage < totalPages - 1) {
        setCurrentPage((p) => p + 1);
      } else if (chapterIndex < book.chapters.length - 1) {
        pendingLastPageRef.current = false;
        setChapterIndex((c) => c + 1);
        setCurrentPage(0);
      }
    } else if (chapterIndex < book.chapters.length - 1) {
      setChapterIndex((c) => c + 1);
    }
  }, [settings.layoutMode, currentPage, totalPages, chapterIndex, book.chapters.length]);

  const goToPrevPageOrChapter = useCallback(() => {
    if (settings.layoutMode === 'seitenweise') {
      if (currentPage > 0) {
        setCurrentPage((p) => p - 1);
      } else if (chapterIndex > 0) {
        pendingLastPageRef.current = true;
        setChapterIndex((c) => c - 1);
      }
    } else if (chapterIndex > 0) {
      setChapterIndex((c) => c - 1);
    }
  }, [settings.layoutMode, currentPage, chapterIndex]);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    touchGestureRef.current = {
      x: t.clientX,
      y: t.clientY,
      time: Date.now(),
      lock: 'none',
    };
  }, []);

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      const gesture = touchGestureRef.current;
      if (!gesture || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - gesture.x;
      const dy = t.clientY - gesture.y;

      if (gesture.lock === 'none') {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          gesture.lock = 'horizontal';
          setIsDraggingPage(true);
        } else if (Math.abs(dy) > 10) {
          gesture.lock = 'vertical';
          return;
        } else {
          return;
        }
      }

      if (gesture.lock === 'horizontal') {
        const atVeryStart =
          settings.layoutMode === 'seitenweise'
            ? chapterIndex === 0 && currentPage === 0
            : chapterIndex === 0;
        const atVeryEnd =
          settings.layoutMode === 'seitenweise'
            ? chapterIndex === book.chapters.length - 1 && currentPage >= totalPages - 1
            : chapterIndex === book.chapters.length - 1;

        let adjusted = dx;
        if ((atVeryStart && dx > 0) || (atVeryEnd && dx < 0)) {
          adjusted = dx * 0.28;
        }
        setDragOffsetX(adjusted);
      }
    },
    [settings.layoutMode, chapterIndex, currentPage, totalPages, book.chapters.length]
  );

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      const gesture = touchGestureRef.current;
      touchGestureRef.current = null;
      setIsDraggingPage(false);

      if (!gesture || gesture.lock !== 'horizontal') {
        setDragOffsetX(0);
        return;
      }

      const touch = e.changedTouches[0];
      const dx = touch ? touch.clientX - gesture.x : dragOffsetX;
      const elapsed = Math.max(1, Date.now() - gesture.time);
      const velocity = dx / elapsed;

      setDragOffsetX(0);
      suppressTapUntilRef.current = Date.now() + 260;

      if (dx < -45 || (velocity < -0.3 && dx < -18)) {
        goToNextPageOrChapter();
      } else if (dx > 45 || (velocity > 0.3 && dx > 18)) {
        goToPrevPageOrChapter();
      }
    },
    [dragOffsetX, goToNextPageOrChapter, goToPrevPageOrChapter]
  );

  const handleTouchCancel = useCallback(() => {
    touchGestureRef.current = null;
    setIsDraggingPage(false);
    setDragOffsetX(0);
  }, []);

  const handlePaginatedWheel = useCallback(
    (e: React.WheelEvent) => {
      if (settings.layoutMode !== 'seitenweise') return;
      if (Math.abs(e.deltaX) > 32 && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.4) {
        const now = Date.now();
        if (now - wheelCooldownRef.current < 320) return;
        wheelCooldownRef.current = now;
        if (e.deltaX > 0) {
          goToNextPageOrChapter();
        } else {
          goToPrevPageOrChapter();
        }
      }
    },
    [settings.layoutMode, goToNextPageOrChapter, goToPrevPageOrChapter]
  );

  const handlePaginatedViewportClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (Date.now() < suppressTapUntilRef.current) return;
      if (!window.getSelection()?.isCollapsed) return;
      setSelectionDraft(null);

      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, input, select, textarea, mark')) return;

      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0) return;
      const relX = (e.clientX - rect.left) / rect.width;
      if (relX < 0.16) {
        goToPrevPageOrChapter();
      } else if (relX > 0.84) {
        goToNextPageOrChapter();
      }
    },
    [goToPrevPageOrChapter, goToNextPageOrChapter]
  );

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'Escape') {
        if (selectionDraft) {
          setSelectionDraft(null);
          setNoteInputOpen(false);
        } else if (settingsOpen) {
          setSettingsOpen(false);
        } else if (drawer !== 'none') {
          setDrawer('none');
        }
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        if (settings.layoutMode === 'seitenweise') {
          e.preventDefault();
          goToNextPageOrChapter();
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        if (settings.layoutMode === 'seitenweise') {
          e.preventDefault();
          goToPrevPageOrChapter();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    drawer,
    settingsOpen,
    selectionDraft,
    settings.layoutMode,
    goToNextPageOrChapter,
    goToPrevPageOrChapter,
  ]);

  // Handle text selection for highlighting & notes
  const handleMouseUp = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 3) return;

    const range = sel.getRangeAt(0);
    const startNode = range.startContainer;
    const endNode = range.endContainer;

    const startEl =
      startNode.nodeType === Node.ELEMENT_NODE
        ? (startNode as Element)
        : startNode.parentElement;
    const endEl =
      endNode.nodeType === Node.ELEMENT_NODE ? (endNode as Element) : endNode.parentElement;

    const startBlockEl = startEl?.closest('[data-block-index]');
    const endBlockEl = endEl?.closest('[data-block-index]');

    if (!startBlockEl || startBlockEl !== endBlockEl) {
      return;
    }

    const blockIdx = Number(startBlockEl.getAttribute('data-block-index'));
    if (Number.isNaN(blockIdx)) return;

    // Compute exact character offsets within the block element
    const preRange = document.createRange();
    preRange.selectNodeContents(startBlockEl);
    preRange.setEnd(range.startContainer, range.startOffset);
    const startOffset = preRange.toString().length;
    const endOffset = startOffset + range.toString().length;

    const rect = range.getBoundingClientRect();
    setSelectionDraft({
      blockIndex: blockIdx,
      startOffset,
      endOffset,
      text: range.toString().trim(),
      rect: {
        top: Math.max(72, rect.top - 52),
        left: Math.min(window.innerWidth - 280, Math.max(16, rect.left + rect.width / 2 - 130)),
      },
    });
    setNoteInputOpen(false);
    setNoteText('');
  };

  const commitHighlight = (color: HighlightColor, withNote?: string) => {
    if (!selectionDraft) return;
    onAddAnnotation({
      bookId: book.id,
      chapterIndex,
      blockIndex: selectionDraft.blockIndex,
      startOffset: selectionDraft.startOffset,
      endOffset: selectionDraft.endOffset,
      text: selectionDraft.text,
      note: withNote?.trim() || undefined,
      color,
    });
    window.getSelection()?.removeAllRanges();
    setSelectionDraft(null);
    setNoteInputOpen(false);
    setNoteText('');
  };

  const handleCopySelection = async () => {
    if (!selectionDraft) return;
    try {
      await navigator.clipboard.writeText(selectionDraft.text);
      setCopiedFeedback(true);
      window.setTimeout(() => {
        setCopiedFeedback(false);
        setSelectionDraft(null);
        window.getSelection()?.removeAllRanges();
      }, 900);
    } catch {
      setSelectionDraft(null);
    }
  };

  // Search across all chapters of the book
  const searchResults = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: {
      chapterIndex: number;
      chapterTitle: string;
      blockIndex: number;
      snippet: string;
    }[] = [];

    book.chapters.forEach((ch, cIdx) => {
      ch.blocks.forEach((b, bIdx) => {
        if (b.type === 'image' || b.type === 'separator') return;
        const full = b.segments.map((s) => s.text).join('');
        const matchPos = full.toLowerCase().indexOf(q);
        if (matchPos !== -1) {
          const start = Math.max(0, matchPos - 45);
          const end = Math.min(full.length, matchPos + q.length + 75);
          const prefix = start > 0 ? '…' : '';
          const suffix = end < full.length ? '…' : '';
          hits.push({
            chapterIndex: cIdx,
            chapterTitle: ch.title,
            blockIndex: bIdx,
            snippet: `${prefix}${full.slice(start, end)}${suffix}`,
          });
        }
      });
    });
    return hits.slice(0, 60);
  }, [book.chapters, searchTerm]);

  const handleBookmarkCurrent = () => {
    const firstParaIndex = chapter.blocks.findIndex((b) => b.type === 'paragraph');
    const targetIdx = firstParaIndex >= 0 ? firstParaIndex : 0;
    const excerpt =
      chapter.blocks[targetIdx]?.segments.map((s) => s.text).join('').slice(0, 140) ||
      chapter.title;
    onToggleBookmark(chapterIndex, targetIdx, excerpt);
  };

  const firstParagraphIdx = useMemo(
    () => chapter.blocks.findIndex((b) => b.type === 'paragraph'),
    [chapter.blocks]
  );

  return (
    <div
      className={`${
        settings.layoutMode === 'seitenweise'
          ? 'h-[100dvh] flex flex-col overflow-hidden'
          : 'min-h-screen'
      } transition-colors duration-200 ${themeStyles.page}`}
    >
      {/* Top Reader Chrome */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-sm transition-colors duration-200 ${themeStyles.bar}`}
      >
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${themeStyles.hover}`}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bibliothek</span>
            </button>
            <span className={`hidden sm:inline ${themeStyles.muted}`} aria-hidden="true">
              /
            </span>
            <span className="hidden sm:inline font-display text-lg font-semibold truncate max-w-[240px] md:max-w-xs">
              {book.title}
            </span>
          </div>

          <div className={`hidden lg:flex items-center gap-2 text-xs ${themeStyles.muted}`}>
            <span className="truncate max-w-[260px]">{chapter.title}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{overallProgress} %</span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setDrawer(drawer === 'toc' ? 'none' : 'toc')}
              aria-label="Inhaltsverzeichnis"
              title="Inhaltsverzeichnis"
              className={`rounded-md p-2 transition-colors cursor-pointer ${
                drawer === 'toc' ? 'text-[#9A3412]' : `${themeStyles.muted} ${themeStyles.hover}`
              }`}
            >
              <List className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setDrawer(drawer === 'search' ? 'none' : 'search')}
              aria-label="Im Buch suchen"
              title="Im Buch suchen"
              className={`rounded-md p-2 transition-colors cursor-pointer ${
                drawer === 'search'
                  ? 'text-[#9A3412]'
                  : `${themeStyles.muted} ${themeStyles.hover}`
              }`}
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleBookmarkCurrent}
              aria-label={
                isCurrentChapterBookmarked ? 'Lesezeichen entfernen' : 'Lesezeichen setzen'
              }
              title={isCurrentChapterBookmarked ? 'Lesezeichen entfernen' : 'Lesezeichen setzen'}
              className={`rounded-md p-2 transition-colors cursor-pointer ${
                isCurrentChapterBookmarked
                  ? 'text-[#9A3412]'
                  : `${themeStyles.muted} ${themeStyles.hover}`
              }`}
            >
              <BookmarkIcon
                className="h-4 w-4"
                fill={isCurrentChapterBookmarked ? 'currentColor' : 'none'}
              />
            </button>

            <button
              type="button"
              onClick={() => setDrawer(drawer === 'notes' ? 'none' : 'notes')}
              aria-label="Markierungen und Notizen"
              title="Markierungen & Notizen"
              className={`relative rounded-md p-2 transition-colors cursor-pointer ${
                drawer === 'notes'
                  ? 'text-[#9A3412]'
                  : `${themeStyles.muted} ${themeStyles.hover}`
              }`}
            >
              <MessageSquare className="h-4 w-4" />
              {bookAnnotations.length + bookBookmarks.length > 0 && (
                <span className="font-mono-num ml-1 text-[10px] font-medium">
                  {bookAnnotations.length + bookBookmarks.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSpeechOpen((o) => !o)}
              aria-label="Buch vorlesen"
              title="Vorlesen (Stimmen & Dauer)"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                speechOpen ? 'text-[#9A3412]' : `${themeStyles.muted} ${themeStyles.hover}`
              }`}
            >
              <Volume2 className="h-4 w-4" />
              <span className="hidden md:inline">Vorlesen</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen((o) => !o)}
              aria-label="Schriftart und Schriftgröße"
              title="Schriftart, Größe & Papier"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                settingsOpen ? 'text-[#9A3412]' : `${themeStyles.muted} ${themeStyles.hover}`
              }`}
            >
              <Type className="h-4 w-4" />
              <span className="hidden md:inline">Schrift</span>
            </button>
          </div>
        </div>

        {/* Hairline progress bar */}
        <div className={`h-[2px] w-full ${settings.theme === 'nacht' ? 'bg-[#292724]' : 'bg-[#E5DEC9]/60'}`}>
          <div
            style={{ width: `${overallProgress}%` }}
            className="h-full bg-[#9A3412] transition-all duration-300"
          />
        </div>
      </header>

      {/* Voice Narration & Sleep Timer Bar */}
      {speechOpen && (
        <SpeechPlayerBar
          chapter={chapter}
          chapterIndex={chapterIndex}
          totalChapters={book.chapters.length}
          bookLanguage={book.language}
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          onSpeakingBlockChange={(idx) => {
            setSpeakingBlockIndex(idx);
            if (idx !== null) {
              const target = articleRef.current?.querySelector(
                `[data-block-index="${idx}"]`
              ) as HTMLElement | null;
              if (!target) return;
              if (settings.layoutMode === 'fortlaufend') {
                target.scrollIntoView({ behavior: 'smooth', block: 'center' });
              } else if (pageStride > 0) {
                const targetPage = Math.max(
                  0,
                  Math.min(totalPages - 1, Math.floor((target.offsetLeft + 16) / pageStride))
                );
                setCurrentPage(targetPage);
              }
            }
          }}
          onRequestNextChapter={() => {
            if (chapterIndex < book.chapters.length - 1) {
              setChapterIndex((c) => c + 1);
            }
          }}
          onClose={() => {
            setSpeechOpen(false);
            setSpeakingBlockIndex(null);
          }}
        />
      )}

      {/* Typography & Theme Popover */}
      {settingsOpen && (
        <ReaderSettingsPanel
          settings={settings}
          onChange={onUpdateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* Floating Selection Bar for Highlighting & Notes */}
      {selectionDraft && (
        <div
          style={{ top: selectionDraft.rect.top, left: selectionDraft.rect.left }}
          className={`fixed z-50 border px-2.5 py-2 shadow-lg ${themeStyles.drawer}`}
        >
          {!noteInputOpen ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Bernsteinfarben markieren"
                title="Bernstein"
                onClick={() => commitHighlight('amber')}
                className="h-5 w-5 rounded-full bg-amber-300 border border-amber-600/40 cursor-pointer hover:scale-110 transition-transform"
              />
              <button
                type="button"
                aria-label="Salbeigrün markieren"
                title="Salbei"
                onClick={() => commitHighlight('sage')}
                className="h-5 w-5 rounded-full bg-emerald-300 border border-emerald-700/40 cursor-pointer hover:scale-110 transition-transform"
              />
              <button
                type="button"
                aria-label="Lapisblau markieren"
                title="Lapis"
                onClick={() => commitHighlight('lapis')}
                className="h-5 w-5 rounded-full bg-sky-300 border border-sky-700/40 cursor-pointer hover:scale-110 transition-transform"
              />
              <span className={`mx-1 h-4 w-px ${settings.theme === 'nacht' ? 'bg-[#3F3C38]' : 'bg-[#D6CEBE]'}`} />
              <button
                type="button"
                onClick={() => setNoteInputOpen(true)}
                className="text-xs font-medium hover:text-[#9A3412] whitespace-nowrap cursor-pointer"
              >
                + Notiz
              </button>
              <button
                type="button"
                onClick={handleCopySelection}
                aria-label="Text kopieren"
                className={`inline-flex items-center gap-1 text-xs ${themeStyles.muted} hover:text-[#9A3412] whitespace-nowrap cursor-pointer`}
              >
                <Copy className="h-3 w-3" />
                <span>{copiedFeedback ? 'Kopiert' : 'Kopieren'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectionDraft(null)}
                aria-label="Schließen"
                className={`p-0.5 ${themeStyles.muted} cursor-pointer`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitHighlight('amber', noteText);
              }}
              className="w-64 space-y-2"
            >
              <input
                type="text"
                autoFocus
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Randnotiz verfassen…"
                className={`w-full border px-2.5 py-1.5 text-xs focus:border-[#9A3412] focus:outline-none ${themeStyles.border} bg-transparent`}
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNoteInputOpen(false)}
                  className={`text-xs ${themeStyles.muted} cursor-pointer`}
                >
                  Zurück
                </button>
                <button
                  type="submit"
                  className="rounded bg-[#9A3412] px-3 py-1 text-xs font-medium text-[#FBF9F5] cursor-pointer"
                >
                  Speichern
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Main Reading Area */}
      {settings.layoutMode === 'fortlaufend' ? (
        <div
          ref={scrollAreaRef}
          onMouseUp={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchCancel}
          onClick={() => {
            if (window.getSelection()?.isCollapsed) {
              setSelectionDraft(null);
            }
          }}
          style={{
            transform: dragOffsetX ? `translateX(${dragOffsetX * 0.45}px)` : undefined,
            transition: isDraggingPage ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
            touchAction: 'pan-y',
          }}
          className="mx-auto px-6 py-12 sm:py-16 overflow-x-hidden"
        >
          <article
            ref={articleRef}
            style={{
              fontSize: `${settings.fontSize}px`,
              lineHeight: settings.lineHeight,
            }}
            className={`mx-auto ${getMeasureClass(settings.measure)} ${getFontClass(
              settings.fontFamily
            )}`}
          >
            {/* Chapter Header */}
            <header className={`mb-10 pb-8 border-b ${themeStyles.border}`}>
              <p className={`font-sans text-xs tracking-[0.16em] uppercase ${themeStyles.muted}`}>
                <span className="font-mono-num">
                  Kapitel {chapterIndex + 1} von {book.chapters.length}
                </span>
                {chapter.subtitle && (
                  <>
                    <span className="mx-2" aria-hidden="true">
                      ·
                    </span>
                    <span>{chapter.subtitle}</span>
                  </>
                )}
              </p>
              <h1 className="font-display text-balance mt-3 text-3xl sm:text-4xl font-semibold leading-tight">
                {chapter.title}
              </h1>
            </header>

            {/* Chapter Body */}
            <div>
              {chapter.blocks.map((block, bIdx) => (
                <ReaderParagraph
                  key={`${chapter.id}-${bIdx}`}
                  block={block}
                  blockIndex={bIdx}
                  isFirstParagraph={bIdx === firstParagraphIdx}
                  dropCaps={settings.dropCaps}
                  theme={settings.theme}
                  annotations={chapterAnnotations.filter((a) => a.blockIndex === bIdx)}
                  isHighlightedSearchTarget={highlightedBlock === bIdx}
                  isSpeakingTarget={speakingBlockIndex === bIdx}
                  onAnnotationClick={() => setDrawer('notes')}
                />
              ))}
            </div>

            {/* Chapter Footer Navigation */}
            <footer
              className={`mt-16 pt-8 border-t ${themeStyles.border} font-sans flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
            >
              <button
                type="button"
                disabled={chapterIndex === 0}
                onClick={() => setChapterIndex((c) => Math.max(0, c - 1))}
                className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium transition-colors disabled:opacity-30 cursor-pointer disabled:cursor-default ${themeStyles.border} ${themeStyles.hover}`}
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Vorheriges Kapitel</span>
              </button>

              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
                <span className={`font-mono-num text-xs ${themeStyles.muted}`}>
                  {overallProgress} % gelesen · ca. {remainingMinutes} Min. verbleibend
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, layoutMode: 'seitenweise' })}
                  className="text-xs font-medium text-[#9A3412] hover:underline cursor-pointer"
                >
                  Seitenweise wischen
                </button>
              </div>

              {chapterIndex < book.chapters.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setChapterIndex((c) => c + 1)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#9A3412] px-4 py-2 text-xs font-medium text-[#FBF9F5] transition-colors hover:bg-[#7C2D12] cursor-pointer"
                >
                  <span>Nächstes Kapitel</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onExit}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium transition-colors cursor-pointer ${themeStyles.border} ${themeStyles.hover}`}
                >
                  <span>Buch abschließen</span>
                </button>
              )}
            </footer>
          </article>
        </div>
      ) : (
        /* Paginated Book Mode ('seitenweise') with horizontal swipe & slide */
        <div
          onMouseUp={handleMouseUp}
          className="mx-auto flex w-full flex-1 min-h-0 max-w-[1160px] flex-col justify-between px-4 sm:px-10 py-4 sm:py-6 select-text"
        >
          <div className="relative flex-1 min-h-0 overflow-hidden">
            {/* Click edge affordances */}
            <button
              type="button"
              aria-label="Vorherige Seite"
              onClick={goToPrevPageOrChapter}
              disabled={chapterIndex === 0 && currentPage === 0}
              className="hidden sm:flex absolute inset-y-0 -left-9 z-10 w-9 items-center justify-center opacity-45 hover:opacity-100 disabled:opacity-10 cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div
              ref={paginatedViewportRef}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onTouchCancel={handleTouchCancel}
              onWheel={handlePaginatedWheel}
              onClick={handlePaginatedViewportClick}
              style={{ touchAction: 'pan-y' }}
              className="h-full w-full overflow-hidden"
            >
              <div
                ref={paginatedTrackRef}
                style={{
                  height: '100%',
                  width: '100%',
                  columnWidth: pageStride ? `${pageStride - 56}px` : '100%',
                  columnGap: '56px',
                  columnFill: 'auto',
                  transform: `translateX(${-currentPage * pageStride + dragOffsetX}px)`,
                  transition: isDraggingPage
                    ? 'none'
                    : 'transform 240ms cubic-bezier(0.16, 1, 0.3, 1)',
                  fontSize: `${settings.fontSize}px`,
                  lineHeight: settings.lineHeight,
                  willChange: 'transform',
                }}
                className={getFontClass(settings.fontFamily)}
              >
                <article ref={articleRef} className="break-words">
                  <header className={`mb-6 pb-4 border-b ${themeStyles.border}`}>
                    <p
                      className={`font-sans text-[11px] tracking-[0.15em] uppercase ${themeStyles.muted}`}
                    >
                      Kapitel {chapterIndex + 1} / {book.chapters.length}
                    </p>
                    <h1 className="font-display mt-1.5 text-2xl sm:text-3xl font-semibold leading-tight">
                      {chapter.title}
                    </h1>
                  </header>

                  {chapter.blocks.map((block, bIdx) => (
                    <ReaderParagraph
                      key={`${chapter.id}-${bIdx}`}
                      block={block}
                      blockIndex={bIdx}
                      isFirstParagraph={bIdx === firstParagraphIdx}
                      dropCaps={settings.dropCaps}
                      theme={settings.theme}
                      annotations={chapterAnnotations.filter((a) => a.blockIndex === bIdx)}
                      isHighlightedSearchTarget={highlightedBlock === bIdx}
                      isSpeakingTarget={speakingBlockIndex === bIdx}
                      onAnnotationClick={() => setDrawer('notes')}
                    />
                  ))}
                </article>
              </div>
            </div>

            <button
              type="button"
              aria-label="Nächste Seite"
              onClick={goToNextPageOrChapter}
              disabled={chapterIndex === book.chapters.length - 1 && currentPage >= totalPages - 1}
              className="hidden sm:flex absolute inset-y-0 -right-9 z-10 w-9 items-center justify-center opacity-45 hover:opacity-100 disabled:opacity-10 cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          {/* Paginated Footer */}
          <footer
            className={`mt-3 pt-2 border-t ${themeStyles.border} flex items-center justify-between text-xs ${themeStyles.muted}`}
          >
            <button
              type="button"
              onClick={goToPrevPageOrChapter}
              disabled={chapterIndex === 0 && currentPage === 0}
              className="min-h-[44px] px-2 inline-flex items-center gap-1 disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Zurück</span>
            </button>

            <span className="font-mono-num text-center">
              Seite {currentPage + 1} von {totalPages} · {overallProgress} %
            </span>

            <button
              type="button"
              onClick={goToNextPageOrChapter}
              disabled={chapterIndex === book.chapters.length - 1 && currentPage >= totalPages - 1}
              className="min-h-[44px] px-2 inline-flex items-center gap-1 disabled:opacity-30 cursor-pointer"
            >
              <span>Weiter</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </footer>
        </div>
      )}

      {/* Side Drawers (TOC, Search, Notes & Bookmarks) */}
      {drawer !== 'none' && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/25"
            onClick={() => setDrawer('none')}
            aria-hidden="true"
          />
          <aside
            aria-label="Lesewerkzeuge"
            className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l shadow-2xl ${themeStyles.drawer}`}
          >
            <div className={`flex items-center justify-between border-b px-6 py-4 ${themeStyles.border}`}>
              <h2 className="font-display text-xl font-semibold">
                {drawer === 'toc' && 'Inhaltsverzeichnis'}
                {drawer === 'search' && 'Im Buch suchen'}
                {drawer === 'notes' && 'Notizen & Lesezeichen'}
              </h2>
              <button
                type="button"
                onClick={() => setDrawer('none')}
                aria-label="Seitenleiste schließen"
                className={`p-1.5 rounded-md ${themeStyles.hover} cursor-pointer`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="editorial-scroll flex-1 overflow-y-auto px-6 py-5">
              {/* TOC */}
              {drawer === 'toc' && (
                <ol className={`divide-y ${themeStyles.border}`}>
                  {book.chapters.map((ch, idx) => {
                    const active = idx === chapterIndex;
                    return (
                      <li key={ch.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setChapterIndex(idx);
                            setDrawer('none');
                          }}
                          className={`flex w-full items-baseline justify-between gap-4 py-3.5 text-left transition-colors cursor-pointer ${
                            active ? 'text-[#9A3412] font-semibold' : themeStyles.hover
                          }`}
                        >
                          <div className="min-w-0">
                            <span className={`font-mono-num mr-2.5 text-xs ${themeStyles.muted}`}>
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="text-sm">{ch.title}</span>
                          </div>
                          <span className={`font-mono-num text-xs shrink-0 ${themeStyles.muted}`}>
                            {Math.max(1, Math.round(ch.wordCount / 220))} Min.
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}

              {/* SEARCH */}
              {drawer === 'search' && (
                <div>
                  <input
                    type="search"
                    autoFocus
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Begriff oder Zitat eingeben…"
                    className={`w-full rounded-lg border bg-transparent px-3.5 py-2.5 text-sm focus:border-[#9A3412] focus:outline-none ${themeStyles.border}`}
                  />

                  {searchTerm.trim().length >= 2 && (
                    <p className={`mt-3 text-xs ${themeStyles.muted}`}>
                      <span className="font-mono-num">{searchResults.length}</span> Treffer gefunden
                    </p>
                  )}

                  <div className={`mt-4 divide-y ${themeStyles.border}`}>
                    {searchResults.map((hit, idx) => (
                      <button
                        key={`${hit.chapterIndex}-${hit.blockIndex}-${idx}`}
                        type="button"
                        onClick={() => {
                          setChapterIndex(hit.chapterIndex);
                          setDrawer('none');
                          window.setTimeout(() => scrollToBlock(hit.blockIndex), 60);
                        }}
                        className={`block w-full py-3.5 text-left transition-colors cursor-pointer ${themeStyles.hover}`}
                      >
                        <p className="text-xs font-medium text-[#9A3412]">{hit.chapterTitle}</p>
                        <p className={`mt-1 text-sm leading-relaxed ${themeStyles.muted}`}>
                          {hit.snippet}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* NOTES & BOOKMARKS */}
              {drawer === 'notes' && (
                <div className="space-y-8">
                  <div>
                    <h3 className={`text-xs font-medium tracking-wider uppercase ${themeStyles.muted}`}>
                      Markierungen ({bookAnnotations.length})
                    </h3>
                    {bookAnnotations.length === 0 ? (
                      <p className={`mt-3 text-sm ${themeStyles.muted}`}>
                        Markieren Sie einen Textabschnitt mit der Maus, um ihn hervorzuheben oder
                        eine Notiz anzufügen.
                      </p>
                    ) : (
                      <div className={`mt-3 divide-y ${themeStyles.border}`}>
                        {bookAnnotations.map((ann) => (
                          <div key={ann.id} className="py-3.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setChapterIndex(ann.chapterIndex);
                                  setDrawer('none');
                                  window.setTimeout(() => scrollToBlock(ann.blockIndex), 60);
                                }}
                                className="font-medium text-[#9A3412] hover:underline cursor-pointer"
                              >
                                {book.chapters[ann.chapterIndex]?.title ??
                                  `Kapitel ${ann.chapterIndex + 1}`}
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteAnnotation(ann.id)}
                                aria-label="Markierung löschen"
                                className={`${themeStyles.muted} hover:text-[#9A3412] cursor-pointer`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <p className="mt-1.5 font-reader-source text-sm italic">„{ann.text}“</p>
                            {ann.note && (
                              <p className={`mt-1.5 text-xs ${themeStyles.muted}`}>
                                Notiz: {ann.note}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className={`border-t pt-6 ${themeStyles.border}`}>
                    <h3 className={`text-xs font-medium tracking-wider uppercase ${themeStyles.muted}`}>
                      Lesezeichen ({bookBookmarks.length})
                    </h3>
                    {bookBookmarks.length === 0 ? (
                      <p className={`mt-3 text-sm ${themeStyles.muted}`}>
                        Noch keine Lesezeichen in diesem Buch gesetzt.
                      </p>
                    ) : (
                      <div className={`mt-3 divide-y ${themeStyles.border}`}>
                        {bookBookmarks.map((bm) => (
                          <div key={bm.id} className="py-3.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setChapterIndex(bm.chapterIndex);
                                  setDrawer('none');
                                  window.setTimeout(() => scrollToBlock(bm.blockIndex), 60);
                                }}
                                className="font-medium text-[#9A3412] hover:underline cursor-pointer"
                              >
                                {bm.label}
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteBookmark(bm.id)}
                                aria-label="Lesezeichen löschen"
                                className={`${themeStyles.muted} hover:text-[#9A3412] cursor-pointer`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <p className={`mt-1 text-xs line-clamp-2 ${themeStyles.muted}`}>
                              {bm.excerpt}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
