import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { LibraryView } from './components/LibraryView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ReaderView } from './components/ReaderView';
import { TopBar, type LibrarySection } from './components/TopBar';
import { createPreloadedBooks } from './data/classics';
import type { Annotation, Book, Bookmark, ReaderSettings } from './types/ebook';
import { parseBookFile } from './utils/epubParser';
import {
  deleteAnnotation,
  deleteBook,
  deleteBookmark,
  getAllAnnotations,
  getAllBooks,
  getAllBookmarks,
  isLibrarySeeded,
  loadReaderSettings,
  markLibrarySeeded,
  saveAnnotation,
  saveBook,
  saveBookmark,
  saveReaderSettings,
} from './utils/storage';

export default function App() {
  const [books, setBooks] = useState<Book[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [section, setSection] = useState<LibrarySection>('bibliothek');
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [openTarget, setOpenTarget] = useState<{ chapterIndex: number; blockIndex: number }>({
    chapterIndex: 0,
    blockIndex: 0,
  });

  const [readerSettings, setReaderSettings] = useState<ReaderSettings>(() => loadReaderSettings());
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    registerSW({ immediate: true });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let loadedBooks = await getAllBooks();
        if (loadedBooks.length === 0 && !isLibrarySeeded()) {
          const seeded = createPreloadedBooks();
          for (const book of seeded) {
            await saveBook(book);
          }
          markLibrarySeeded();
          loadedBooks = await getAllBooks();
        }
        const [loadedBookmarks, loadedAnnotations] = await Promise.all([
          getAllBookmarks(),
          getAllAnnotations(),
        ]);

        if (!cancelled) {
          setBooks(loadedBooks);
          setBookmarks(loadedBookmarks);
          setAnnotations(loadedAnnotations);
          setIsLoading(false);
        }
      } catch {
        if (!cancelled) {
          setBooks(createPreloadedBooks());
          setIsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const activeBook = useMemo(
    () => books.find((b) => b.id === activeBookId) ?? null,
    [books, activeBookId]
  );

  const handleUpdateSettings = useCallback((next: ReaderSettings) => {
    setReaderSettings(next);
    saveReaderSettings(next);
  }, []);

  const handleOpenBook = useCallback(
    (book: Book, chapterIndex = book.currentChapterIndex, blockIndex = book.currentBlockIndex) => {
      setOpenTarget({ chapterIndex, blockIndex });
      setActiveBookId(book.id);
      const updated: Book = {
        ...book,
        currentChapterIndex: chapterIndex,
        currentBlockIndex: blockIndex,
        lastReadAt: Date.now(),
      };
      setBooks((prev) => prev.map((b) => (b.id === book.id ? updated : b)));
      saveBook(updated).catch(() => {});
    },
    []
  );

  const handleUpdateProgress = useCallback(
    (bookId: string, chapterIndex: number, blockIndex: number, scrollProgress: number) => {
      setBooks((prev) => {
        const target = prev.find((b) => b.id === bookId);
        if (!target) return prev;
        if (
          target.currentChapterIndex === chapterIndex &&
          target.scrollProgress === scrollProgress
        ) {
          return prev;
        }
        const updated: Book = {
          ...target,
          currentChapterIndex: chapterIndex,
          currentBlockIndex: blockIndex,
          scrollProgress,
          lastReadAt: Date.now(),
        };
        saveBook(updated).catch(() => {});
        return prev.map((b) => (b.id === bookId ? updated : b));
      });
    },
    []
  );

  const handleDeleteBook = useCallback(async (bookId: string) => {
    setBooks((prev) => prev.filter((b) => b.id !== bookId));
    setBookmarks((prev) => prev.filter((bm) => bm.bookId !== bookId));
    setAnnotations((prev) => prev.filter((a) => a.bookId !== bookId));
    if (activeBookId === bookId) {
      setActiveBookId(null);
    }
    await deleteBook(bookId).catch(() => {});
  }, [activeBookId]);

  const handleToggleBookmark = useCallback(
    async (chapterIndex: number, blockIndex: number, excerpt: string) => {
      if (!activeBook) return;
      const existing = bookmarks.find(
        (b) => b.bookId === activeBook.id && b.chapterIndex === chapterIndex
      );
      if (existing) {
        setBookmarks((prev) => prev.filter((b) => b.id !== existing.id));
        await deleteBookmark(existing.id).catch(() => {});
        return;
      }

      const chapterTitle =
        activeBook.chapters[chapterIndex]?.title ?? `Kapitel ${chapterIndex + 1}`;
      const newBookmark: Bookmark = {
        id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        bookId: activeBook.id,
        chapterIndex,
        blockIndex,
        label: chapterTitle,
        excerpt,
        createdAt: Date.now(),
      };
      setBookmarks((prev) => [newBookmark, ...prev]);
      await saveBookmark(newBookmark).catch(() => {});
    },
    [activeBook, bookmarks]
  );

  const handleDeleteBookmark = useCallback(async (id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
    await deleteBookmark(id).catch(() => {});
  }, []);

  const handleAddAnnotation = useCallback(async (draft: Omit<Annotation, 'id' | 'createdAt'>) => {
    const newAnnotation: Annotation = {
      ...draft,
      id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
    };
    setAnnotations((prev) => [newAnnotation, ...prev]);
    await saveAnnotation(newAnnotation).catch(() => {});
  }, []);

  const handleDeleteAnnotation = useCallback(async (id: string) => {
    setAnnotations((prev) => prev.filter((a) => a.id !== id));
    await deleteAnnotation(id).catch(() => {});
  }, []);

  const processFiles = useCallback(
    async (fileList: FileList) => {
      if (fileList.length === 0) return;
      setIsImporting(true);
      setImportError(null);

      try {
        const imported: Book[] = [];
        for (const file of Array.from(fileList)) {
          const parsed = await parseBookFile(file);
          await saveBook(parsed);
          imported.push(parsed);
        }

        setBooks((prev) => [...imported, ...prev]);
        if (imported.length === 1) {
          handleOpenBook(imported[0], 0, 0);
        } else {
          setSection('bibliothek');
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Die Datei konnte nicht als E-Book eingelesen werden.';
        setImportError(msg);
      } finally {
        setIsImporting(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    },
    [handleOpenBook]
  );

  const triggerFilePicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-[#1C1917]">
      <input
        ref={fileInputRef}
        type="file"
        accept=".epub,.txt,.md,.markdown,.html,.htm"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            processFiles(e.target.files);
          }
        }}
      />

      {activeBook ? (
        <ReaderView
          key={`${activeBook.id}-${openTarget.chapterIndex}-${openTarget.blockIndex}`}
          book={activeBook}
          initialChapterIndex={openTarget.chapterIndex}
          initialBlockIndex={openTarget.blockIndex}
          bookmarks={bookmarks}
          annotations={annotations}
          settings={readerSettings}
          onUpdateSettings={handleUpdateSettings}
          onUpdateProgress={handleUpdateProgress}
          onToggleBookmark={handleToggleBookmark}
          onDeleteBookmark={handleDeleteBookmark}
          onAddAnnotation={handleAddAnnotation}
          onDeleteAnnotation={handleDeleteAnnotation}
          onExit={() => setActiveBookId(null)}
        />
      ) : (
        <>
          <TopBar
            activeSection={section}
            onNavigate={setSection}
            onImportClick={triggerFilePicker}
          />
          {isLoading ? (
            <div className="mx-auto max-w-[1200px] px-6 py-20 text-center text-sm text-[#57534E]">
              Bibliothek wird geladen…
            </div>
          ) : (
            <LibraryView
              section={section}
              books={books}
              bookmarks={bookmarks}
              annotations={annotations}
              isImporting={isImporting}
              importError={importError}
              onDismissError={() => setImportError(null)}
              onOpenBook={handleOpenBook}
              onDeleteBook={handleDeleteBook}
              onDeleteBookmark={handleDeleteBookmark}
              onDeleteAnnotation={handleDeleteAnnotation}
              onTriggerImport={triggerFilePicker}
              onFilesDropped={processFiles}
            />
          )}
        </>
      )}
      <OfflineIndicator />
    </div>
  );
}
