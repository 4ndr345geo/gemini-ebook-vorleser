import { useState } from 'react';
import type { Book } from '../types/ebook';
import { isSafeImageSrc } from '../utils/epubParser';

interface BookCoverProps {
  book: Book;
  className?: string;
}

export function BookCover({ book, className = '' }: BookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const palette = book.coverPalette ?? { bg: '#2C2623', ink: '#F5F0E8', accent: '#B45309' };

  if (book.coverUrl && isSafeImageSrc(book.coverUrl) && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#EBE6DF] ${className}`}>
        <img
          src={book.coverUrl}
          alt={`Einband von ${book.title}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
        />
        {/* Subtle book spine crease */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/20 via-black/5 to-transparent"
        />
      </div>
    );
  }

  return (
    <div
      style={{ backgroundColor: palette.bg, color: palette.ink }}
      className={`relative flex flex-col justify-between overflow-hidden p-5 select-none ${className}`}
    >
      {/* Subtle spine shadow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-3.5 bg-gradient-to-r from-black/30 via-black/10 to-transparent"
      />
      {/* Delicate inner frame */}
      <div
        aria-hidden="true"
        style={{ borderColor: `${palette.ink}26` }}
        className="pointer-events-none absolute inset-3 border"
      />

      <div className="relative z-10 flex items-center justify-between text-[10px] tracking-[0.18em] uppercase opacity-75">
        <span className="truncate">{book.category}</span>
        {book.year && <span className="font-mono-num shrink-0">{book.year}</span>}
      </div>

      <div className="relative z-10 my-auto py-3">
        <div
          style={{ backgroundColor: palette.accent }}
          className="mb-3 h-[2px] w-7 opacity-90"
        />
        <h3 className="font-display text-xl leading-tight font-semibold tracking-tight line-clamp-3">
          {book.title}
        </h3>
        <p className="mt-2 text-xs tracking-wide opacity-80 truncate">{book.author}</p>
      </div>

      <div className="relative z-10 flex items-center justify-between text-[10px] tracking-[0.14em] uppercase opacity-65">
        <span>{book.language}</span>
        <span className="font-mono-num">{book.chapters.length} Kap.</span>
      </div>
    </div>
  );
}
