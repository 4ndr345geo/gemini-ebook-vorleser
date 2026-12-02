import { useMemo, useState } from 'react';
import {
  BookOpen,
  Bookmark as BookmarkIcon,
  Highlighter,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Annotation, Book, Bookmark } from '../types/ebook';
import { APP_NAME, APP_VERSION } from '../version';
import { BookCover } from './BookCover';
import { PWAInstallButton } from './PWAInstallButton';
import type { LibrarySection } from './TopBar';

interface LibraryViewProps {
  section: LibrarySection;
  books: Book[];
  bookmarks: Bookmark[];
  annotations: Annotation[];
  isImporting: boolean;
  importError: string | null;
  onDismissError: () => void;
  onOpenBook: (book: Book, chapterIndex?: number, blockIndex?: number) => void;
  onDeleteBook: (bookId: string) => void;
  onDeleteBookmark: (id: string) => void;
  onDeleteAnnotation: (id: string) => void;
  onTriggerImport: () => void;
  onFilesDropped: (files: FileList) => void;
}

type ShelfFilter = 'alle' | 'klassiker' | 'eigene' | 'begonnen';
type SortOrder = 'recent' | 'title' | 'author';

function estimateMinutes(words: number): number {
  return Math.max(1, Math.round(words / 220));
}

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(timestamp));
}

export function LibraryView({
  section,
  books,
  bookmarks,
  annotations,
  isImporting,
  importError,
  onDismissError,
  onOpenBook,
  onDeleteBook,
  onDeleteBookmark,
  onDeleteAnnotation,
  onTriggerImport,
  onFilesDropped,
}: LibraryViewProps) {
  const [filter, setFilter] = useState<ShelfFilter>('alle');
  const [sortOrder, setSortOrder] = useState<SortOrder>('recent');
  const [query, setQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const featuredBook = useMemo(() => {
    const started = books.filter((b) => b.lastReadAt || b.scrollProgress > 0);
    if (started.length > 0) {
      return [...started].sort((a, b) => (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0))[0];
    }
    return books[0] ?? null;
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = books.filter((b) => {
      if (filter === 'klassiker' && !b.isPreloaded) return false;
      if (filter === 'eigene' && b.isPreloaded) return false;
      if (filter === 'begonnen' && b.scrollProgress === 0 && !b.lastReadAt) return false;
      if (q) {
        return (
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.category.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'title') return a.title.localeCompare(b.title, 'de');
      if (sortOrder === 'author') return a.author.localeCompare(b.author, 'de');
      return (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt);
    });
  }, [books, filter, sortOrder, query]);

  const startedBooks = useMemo(
    () =>
      books
        .filter((b) => b.lastReadAt || b.scrollProgress > 0)
        .sort((a, b) => (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0)),
    [books]
  );

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesDropped(e.dataTransfer.files);
    }
  };

  return (
    <main
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative mx-auto min-h-[calc(100vh-73px)] max-w-[1200px] px-6 py-10 md:py-14"
    >
      {/* Drag & drop overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#FBF9F5]/90 backdrop-blur-xs">
          <div className="mx-6 max-w-md border border-dashed border-[#9A3412] bg-[#F3EFE7] px-10 py-12 text-center">
            <Upload className="mx-auto mb-4 h-7 w-7 text-[#9A3412]" aria-hidden="true" />
            <p className="font-display text-2xl font-semibold text-[#1C1917]">
              Ausgabe ablegen
            </p>
            <p className="mt-2 text-sm text-[#57534E]">
              Unterstützt werden EPUB-, TXT-, Markdown- und HTML-Dateien.
            </p>
          </div>
        </div>
      )}

      {/* Import feedback banner */}
      {importError && (
        <div
          role="alert"
          className="mb-8 flex items-center justify-between gap-4 border border-[#9A3412]/30 bg-[#9A3412]/5 px-5 py-3.5 text-sm text-[#7C2D12]"
        >
          <span>{importError}</span>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Fehlermeldung schließen"
            className="p-1 hover:opacity-70 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {isImporting && (
        <div className="mb-8 border border-[#E5DEC9] bg-[#F3EFE7] px-5 py-3.5 text-sm text-[#57534E]">
          Buchdatei wird eingelesen und typografisch aufbereitet…
        </div>
      )}

      {/* SECTION: BIBLIOTHEK */}
      {section === 'bibliothek' && (
        <>
          <div className="mb-8 flex flex-wrap items-center justify-between gap-2 border-b border-[#EBE6DF] pb-3 text-xs text-[#78716C]">
            <span>Persönliche Lesebibliothek</span>
            <span className="font-mono-num">
              Version {APP_VERSION} · {books.length} {books.length === 1 ? 'Ausgabe' : 'Ausgaben'}
            </span>
          </div>
          {/* Featured Reading Spotlight */}
          {featuredBook && (
            <section aria-label="Aktuelle Lektüre" className="pb-12 border-b border-[#E5DEC9]">
              <div className="grid grid-cols-1 gap-8 md:grid-cols-12 md:items-stretch md:gap-12">
                <div className="md:col-span-4 lg:col-span-3">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenBook(
                        featuredBook,
                        featuredBook.currentChapterIndex,
                        featuredBook.currentBlockIndex
                      )
                    }
                    className="group block w-full max-w-[260px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9A3412]"
                  >
                    <BookCover
                      book={featuredBook}
                      className="aspect-[3/4] w-full shadow-[0_14px_34px_-12px_rgba(28,25,23,0.22)]"
                    />
                  </button>
                </div>

                <div className="flex flex-col justify-between md:col-span-8 lg:col-span-9 py-1">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs tracking-[0.14em] uppercase text-[#57534E]">
                      <span>
                        {featuredBook.scrollProgress > 0 ? 'Zuletzt gelesen' : 'Empfohlene Ausgabe'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{featuredBook.category}</span>
                      {featuredBook.year && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{featuredBook.year}</span>
                        </>
                      )}
                    </div>

                    <h1 className="font-display text-balance mt-3 text-[clamp(2.25rem,4vw,3.4rem)] leading-[1.08] font-medium tracking-tight text-[#1C1917]">
                      {featuredBook.title}
                    </h1>

                    <p className="mt-2.5 text-base font-medium text-[#44403C]">
                      {featuredBook.author}
                    </p>

                    <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-[#57534E]">
                      {featuredBook.description}
                    </p>
                  </div>

                  <div className="mt-8 pt-6 border-t border-[#EBE6DF]">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="min-w-[220px] flex-1 max-w-sm">
                        <div className="flex items-center justify-between text-xs text-[#57534E]">
                          <span>
                            Kapitel{' '}
                            <span className="font-mono-num">
                              {featuredBook.currentChapterIndex + 1} / {featuredBook.chapters.length}
                            </span>
                          </span>
                          <span className="font-mono-num">
                            {featuredBook.scrollProgress} % gelesen · ca.{' '}
                            {estimateMinutes(featuredBook.totalWords)} Min.
                          </span>
                        </div>
                        <div className="mt-2 h-[3px] w-full bg-[#E5DEC9]">
                          <div
                            style={{ width: `${Math.max(featuredBook.scrollProgress, 2)}%` }}
                            className="h-full bg-[#9A3412] transition-all duration-300"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenBook(
                              featuredBook,
                              featuredBook.currentChapterIndex,
                              featuredBook.currentBlockIndex
                            )
                          }
                          className="inline-flex items-center gap-2 rounded-lg bg-[#1C1917] px-5 py-2.5 text-sm font-medium text-[#FBF9F5] transition-colors duration-150 hover:bg-[#9A3412] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3412]"
                        >
                          <BookOpen className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {featuredBook.scrollProgress > 0 ? 'Weiterlesen' : 'Lesen beginnen'}
                          </span>
                        </button>

                        {featuredBook.currentChapterIndex > 0 && (
                          <button
                            type="button"
                            onClick={() => onOpenBook(featuredBook, 0, 0)}
                            className="rounded-lg border border-[#D6CEBE] px-4 py-2.5 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE7] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Ab Kapitel 1
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Library Catalog Controls */}
          <section aria-label="Bücherregal" className="pt-10">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F3EFE7] p-1">
                {(
                  [
                    { id: 'alle', label: 'Alle Ausgaben' },
                    { id: 'klassiker', label: 'Kuratierte Klassiker' },
                    { id: 'eigene', label: 'Eigene Dateien' },
                    { id: 'begonnen', label: 'Begonnen' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      filter === tab.id
                        ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                        : 'text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <div className="relative flex-1 sm:w-60">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#78716C]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Titel oder Autor suchen…"
                    aria-label="Bibliothek durchsuchen"
                    className="w-full rounded-lg border border-[#E5DEC9] bg-[#FBF9F5] py-2 pr-3 pl-9 text-xs text-[#1C1917] placeholder:text-[#78716C] focus:border-[#9A3412] focus:outline-none"
                  />
                </div>

                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                  aria-label="Sortierung"
                  className="rounded-lg border border-[#E5DEC9] bg-[#FBF9F5] px-3 py-2 text-xs text-[#1C1917] focus:border-[#9A3412] focus:outline-none cursor-pointer"
                >
                  <option value="recent">Zuletzt geöffnet</option>
                  <option value="title">Titel A–Z</option>
                  <option value="author">Autor A–Z</option>
                </select>
              </div>
            </div>

            {/* Book Shelf Grid */}
            {filteredBooks.length === 0 ? (
              <div className="mt-10 border border-dashed border-[#D6CEBE] bg-[#F3EFE7]/50 px-8 py-14 text-center">
                <p className="font-display text-2xl text-[#1C1917]">
                  Keine passenden Ausgaben gefunden
                </p>
                <p className="mt-2 text-sm text-[#57534E]">
                  Ziehen Sie eine .epub-, .txt-, .md- oder .html-Datei in dieses Fenster oder ändern
                  Sie den Suchfilter.
                </p>
                <button
                  type="button"
                  onClick={onTriggerImport}
                  className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#9A3412] px-4 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#7C2D12] cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Datei auswählen</span>
                </button>
              </div>
            ) : (
              <div className="mt-8 grid grid-cols-1 gap-x-7 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
                {filteredBooks.map((book) => {
                  const isConfirming = confirmDeleteId === book.id;
                  return (
                    <article key={book.id} className="group flex flex-col">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenBook(book, book.currentChapterIndex, book.currentBlockIndex)
                        }
                        className="relative block w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9A3412]"
                      >
                        <BookCover
                          book={book}
                          className="aspect-[3/4] w-full shadow-[0_10px_26px_-10px_rgba(28,25,23,0.2)] transition-shadow duration-200 group-hover:shadow-[0_18px_36px_-12px_rgba(28,25,23,0.28)]"
                        />
                      </button>

                      <div className="mt-4 flex flex-1 flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenBook(book, book.currentChapterIndex, book.currentBlockIndex)
                              }
                              className="text-left cursor-pointer"
                            >
                              <h2 className="font-display text-xl leading-snug font-semibold text-[#1C1917] transition-colors group-hover:text-[#9A3412]">
                                {book.title}
                              </h2>
                            </button>

                            {!isConfirming ? (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(book.id)}
                                aria-label={`${book.title} entfernen`}
                                title="Aus Bibliothek entfernen"
                                className="mt-1 p-1 text-[#78716C] opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 hover:text-[#9A3412] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ) : (
                              <div className="flex items-center gap-1.5 text-xs shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteBook(book.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="font-medium text-[#9A3412] hover:underline cursor-pointer"
                                >
                                  Löschen
                                </button>
                                <span className="text-[#A8A29E]">/</span>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-[#57534E] hover:underline cursor-pointer"
                                >
                                  Abbruch
                                </button>
                              </div>
                            )}
                          </div>

                          <p className="mt-0.5 text-sm text-[#57534E]">{book.author}</p>
                        </div>

                        <div className="mt-3 pt-3 border-t border-[#EBE6DF]">
                          <div className="flex items-center justify-between text-xs text-[#78716C]">
                            <span>
                              {book.category} ·{' '}
                              <span className="font-mono-num">{book.chapters.length}</span> Kap.
                            </span>
                            <span className="font-mono-num">
                              {book.scrollProgress > 0
                                ? `${book.scrollProgress} %`
                                : `${estimateMinutes(book.totalWords)} Min.`}
                            </span>
                          </div>
                          {book.scrollProgress > 0 && (
                            <div className="mt-2 h-[2px] w-full bg-[#E5DEC9]">
                              <div
                                style={{ width: `${book.scrollProgress}%` }}
                                className="h-full bg-[#9A3412]"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Quiet Import Drop Strip */}
            <div className="mt-16 border-t border-[#E5DEC9] pt-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-sm text-[#57534E]">
              <p>
                Eigene Bücher im Format <span className="font-medium text-[#1C1917]">EPUB</span>,{' '}
                <span className="font-medium text-[#1C1917]">TXT</span>,{' '}
                <span className="font-medium text-[#1C1917]">Markdown</span> oder{' '}
                <span className="font-medium text-[#1C1917]">HTML</span> werden lokal im Browser
                gespeichert.
              </p>
              <button
                type="button"
                onClick={onTriggerImport}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#9A3412] hover:text-[#7C2D12] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Lokale Datei hinzufügen</span>
              </button>
            </div>
          </section>
        </>
      )}

      {/* SECTION: ZULETZT GELESEN */}
      {section === 'aktuell' && (
        <section aria-label="Zuletzt gelesene Bücher">
          <div className="border-b border-[#E5DEC9] pb-6">
            <p className="text-xs tracking-[0.14em] uppercase text-[#57534E]">Leseverlauf</p>
            <h1 className="font-display mt-2 text-4xl font-medium text-[#1C1917]">
              Zuletzt gelesene Ausgaben
            </h1>
          </div>

          {startedBooks.length === 0 ? (
            <div className="mt-10 border border-[#E5DEC9] bg-[#F3EFE7]/60 px-8 py-12 text-center">
              <p className="font-display text-2xl text-[#1C1917]">Noch keine Lektüre begonnen</p>
              <p className="mt-2 text-sm text-[#57534E]">
                Öffnen Sie eine Ausgabe aus der Bibliothek, um Ihren Lesefortschritt hier
                festzuhalten.
              </p>
            </div>
          ) : (
            <div className="mt-8 divide-y divide-[#E5DEC9]">
              {startedBooks.map((book) => (
                <div
                  key={book.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 py-6"
                >
                  <div className="flex items-center gap-6">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenBook(book, book.currentChapterIndex, book.currentBlockIndex)
                      }
                      className="w-20 shrink-0 cursor-pointer"
                    >
                      <BookCover book={book} className="aspect-[3/4] w-full shadow-sm" />
                    </button>
                    <div>
                      <p className="text-xs text-[#78716C]">
                        {book.lastReadAt ? `Geöffnet am ${formatDate(book.lastReadAt)}` : 'Begonnen'}
                        {' · '}
                        Kapitel {book.currentChapterIndex + 1} von {book.chapters.length}
                      </p>
                      <h2 className="font-display mt-1 text-2xl font-semibold text-[#1C1917]">
                        {book.title}
                      </h2>
                      <p className="text-sm text-[#57534E]">{book.author}</p>
                      <div className="mt-3 flex items-center gap-3">
                        <div className="h-[3px] w-36 bg-[#E5DEC9]">
                          <div
                            style={{ width: `${Math.max(book.scrollProgress, 2)}%` }}
                            className="h-full bg-[#9A3412]"
                          />
                        </div>
                        <span className="font-mono-num text-xs text-[#57534E]">
                          {book.scrollProgress} %
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenBook(book, book.currentChapterIndex, book.currentBlockIndex)
                    }
                    className="inline-flex items-center gap-2 self-start sm:self-center rounded-lg bg-[#1C1917] px-4 py-2 text-xs font-medium text-[#FBF9F5] transition-colors hover:bg-[#9A3412] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Weiterlesen</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SECTION: MARKIERUNGEN */}
      {section === 'markierungen' && (
        <section aria-label="Gesammelte Markierungen und Notizen">
          <div className="border-b border-[#E5DEC9] pb-6">
            <p className="text-xs tracking-[0.14em] uppercase text-[#57534E]">
              Exzerpte &amp; Randbemerkungen
            </p>
            <h1 className="font-display mt-2 text-4xl font-medium text-[#1C1917]">
              Markierungen ({annotations.length})
            </h1>
          </div>

          {annotations.length === 0 ? (
            <div className="mt-10 border border-[#E5DEC9] bg-[#F3EFE7]/60 px-8 py-12 text-center">
              <Highlighter className="mx-auto mb-3 h-6 w-6 text-[#78716C]" aria-hidden="true" />
              <p className="font-display text-2xl text-[#1C1917]">Keine Markierungen vorhanden</p>
              <p className="mt-2 text-sm text-[#57534E]">
                Markieren Sie im Leseraum eine beliebige Textstelle mit der Maus, um sie hier
                aufzubewahren oder mit einer Notiz zu versehen.
              </p>
            </div>
          ) : (
            <div className="mt-6 divide-y divide-[#E5DEC9]">
              {annotations.map((ann) => {
                const book = bookMap.get(ann.bookId);
                if (!book) return null;
                const chapterTitle =
                  book.chapters[ann.chapterIndex]?.title ?? `Kapitel ${ann.chapterIndex + 1}`;
                const accentDot =
                  ann.color === 'amber'
                    ? 'bg-amber-400'
                    : ann.color === 'sage'
                    ? 'bg-emerald-600'
                    : 'bg-sky-700';

                return (
                  <article key={ann.id} className="py-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
                      <div className="flex items-center gap-2">
                        <span className={`inline-block h-2 w-2 rounded-full ${accentDot}`} />
                        <span className="font-medium text-[#1C1917]">{book.title}</span>
                        <span aria-hidden="true">·</span>
                        <span>{chapterTitle}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDate(ann.createdAt)}</span>
                      </div>

                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => onOpenBook(book, ann.chapterIndex, ann.blockIndex)}
                          className="font-medium text-[#9A3412] hover:underline cursor-pointer"
                        >
                          Zur Textstelle
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAnnotation(ann.id)}
                          aria-label="Markierung löschen"
                          className="text-[#78716C] hover:text-[#9A3412] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <blockquote className="mt-3 font-reader-source text-lg leading-relaxed italic text-[#1C1917]">
                      „{ann.text}“
                    </blockquote>

                    {ann.note && (
                      <p className="mt-2.5 text-sm text-[#44403C]">
                        <span className="font-medium text-[#1C1917]">Notiz:</span> {ann.note}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION: LESEZEICHEN */}
      {section === 'lesezeichen' && (
        <section aria-label="Gespeicherte Lesezeichen">
          <div className="border-b border-[#E5DEC9] pb-6">
            <p className="text-xs tracking-[0.14em] uppercase text-[#57534E]">
              Gemerkte Stellen
            </p>
            <h1 className="font-display mt-2 text-4xl font-medium text-[#1C1917]">
              Lesezeichen ({bookmarks.length})
            </h1>
          </div>

          {bookmarks.length === 0 ? (
            <div className="mt-10 border border-[#E5DEC9] bg-[#F3EFE7]/60 px-8 py-12 text-center">
              <BookmarkIcon className="mx-auto mb-3 h-6 w-6 text-[#78716C]" aria-hidden="true" />
              <p className="font-display text-2xl text-[#1C1917]">Noch keine Lesezeichen</p>
              <p className="mt-2 text-sm text-[#57534E]">
                Setzen Sie im Leseraum über das Lesezeichen-Symbol eine Marke, um schnell an eine
                Passage zurückzukehren.
              </p>
            </div>
          ) : (
            <div className="mt-6 divide-y divide-[#E5DEC9]">
              {bookmarks.map((bm) => {
                const book = bookMap.get(bm.bookId);
                if (!book) return null;
                return (
                  <div
                    key={bm.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-5"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#57534E]">
                        <span className="font-medium text-[#1C1917]">{book.title}</span>
                        <span aria-hidden="true">·</span>
                        <span>{bm.label}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDate(bm.createdAt)}</span>
                      </div>
                      <p className="mt-2 font-reader-source text-base text-[#44403C] line-clamp-2">
                        {bm.excerpt}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenBook(book, bm.chapterIndex, bm.blockIndex)}
                        className="rounded-lg border border-[#D6CEBE] px-3.5 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE7] cursor-pointer"
                      >
                        Aufschlagen
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBookmark(bm.id)}
                        aria-label="Lesezeichen löschen"
                        className="p-1 text-[#78716C] hover:text-[#9A3412] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <footer className="mt-16 border-t border-[#E5DEC9] pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[#78716C]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-[#1C1917]">{APP_NAME}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">Version {APP_VERSION}</span>
          <span aria-hidden="true">·</span>
          <span>Offlinefähige Web- &amp; Android-App (PWA)</span>
        </div>
        <PWAInstallButton />
      </footer>
    </main>
  );
}
