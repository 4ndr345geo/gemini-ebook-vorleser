import type { Annotation, BookBlock, HighlightColor, ReaderTheme } from '../types/ebook';
import { isSafeImageSrc } from '../utils/epubParser';

interface ReaderParagraphProps {
  block: BookBlock;
  blockIndex: number;
  isFirstParagraph: boolean;
  dropCaps: boolean;
  theme: ReaderTheme;
  annotations: Annotation[];
  isHighlightedSearchTarget: boolean;
  isSpeakingTarget?: boolean;
  onAnnotationClick: (annotation: Annotation) => void;
}

interface TextSlice {
  text: string;
  italic?: boolean;
  bold?: boolean;
  annotation?: Annotation;
}

function getHighlightClass(color: HighlightColor, theme: ReaderTheme): string {
  if (theme === 'nacht') {
    switch (color) {
      case 'amber':
        return 'bg-amber-500/25 text-amber-100 border-b border-amber-400/50';
      case 'sage':
        return 'bg-emerald-500/22 text-emerald-100 border-b border-emerald-400/50';
      case 'lapis':
        return 'bg-sky-500/25 text-sky-100 border-b border-sky-400/50';
    }
  }
  switch (color) {
    case 'amber':
      return 'bg-amber-200/70 text-[#1C1917] border-b border-amber-500/50';
    case 'sage':
      return 'bg-emerald-200/65 text-[#1C1917] border-b border-emerald-600/45';
    case 'lapis':
      return 'bg-sky-200/65 text-[#1C1917] border-b border-sky-700/45';
  }
}

function buildSlices(block: BookBlock, blockAnnotations: Annotation[]): TextSlice[] {
  if (blockAnnotations.length === 0) {
    return block.segments.map((s) => ({
      text: s.text,
      italic: s.italic,
      bold: s.bold,
    }));
  }

  // Build character-level slices aligned to segments & sorted non-overlapping annotations
  const sorted = [...blockAnnotations].sort((a, b) => a.startOffset - b.startOffset);
  const fullText = block.segments.map((s) => s.text).join('');
  const totalLen = fullText.length;

  // Map each character index to italic/bold flags
  const segStyles: { italic?: boolean; bold?: boolean }[] = new Array(totalLen);
  let cursor = 0;
  for (const seg of block.segments) {
    for (let i = 0; i < seg.text.length; i++) {
      segStyles[cursor + i] = { italic: seg.italic, bold: seg.bold };
    }
    cursor += seg.text.length;
  }

  // Collect boundary points
  const boundaries = new Set<number>([0, totalLen]);
  let pos = 0;
  for (const seg of block.segments) {
    pos += seg.text.length;
    boundaries.add(pos);
  }
  for (const ann of sorted) {
    const start = Math.max(0, Math.min(totalLen, ann.startOffset));
    const end = Math.max(start, Math.min(totalLen, ann.endOffset));
    boundaries.add(start);
    boundaries.add(end);
  }

  const points = Array.from(boundaries).sort((a, b) => a - b);
  const slices: TextSlice[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i];
    const end = points[i + 1];
    if (start >= end) continue;
    const style = segStyles[start] ?? {};
    const activeAnn = sorted.find((a) => start >= a.startOffset && end <= a.endOffset);
    slices.push({
      text: fullText.slice(start, end),
      italic: style.italic,
      bold: style.bold,
      annotation: activeAnn,
    });
  }

  return slices;
}

export function ReaderParagraph({
  block,
  blockIndex,
  isFirstParagraph,
  dropCaps,
  theme,
  annotations,
  isHighlightedSearchTarget,
  isSpeakingTarget = false,
  onAnnotationClick,
}: ReaderParagraphProps) {
  const borderSubtle = theme === 'nacht' ? 'border-[#2E2B27]' : 'border-[#E5DEC9]';
  const mutedText = theme === 'nacht' ? 'text-[#A8A29E]' : 'text-[#57534E]';
  const speakingRing = isSpeakingTarget
    ? theme === 'nacht'
      ? 'bg-[#25221E] ring-1 ring-[#9A3412]/50 rounded px-3 -mx-3 py-1.5 transition-colors'
      : 'bg-[#F3EFE7] ring-1 ring-[#9A3412]/35 rounded px-3 -mx-3 py-1.5 transition-colors'
    : '';
  const targetRing = isHighlightedSearchTarget
    ? theme === 'nacht'
      ? 'bg-amber-500/10 ring-1 ring-amber-400/40 rounded px-2 -mx-2'
      : 'bg-amber-100/60 ring-1 ring-amber-500/40 rounded px-2 -mx-2'
    : speakingRing;

  if (block.type === 'separator') {
    return (
      <div
        data-block-index={blockIndex}
        aria-hidden="true"
        className={`my-9 flex items-center justify-center gap-4 select-none ${mutedText}`}
      >
        <span className={`h-px w-12 ${theme === 'nacht' ? 'bg-[#2E2B27]' : 'bg-[#D6CEBE]'}`} />
        <span className="font-display text-lg tracking-[0.4em]">* * *</span>
        <span className={`h-px w-12 ${theme === 'nacht' ? 'bg-[#2E2B27]' : 'bg-[#D6CEBE]'}`} />
      </div>
    );
  }

  if (block.type === 'image' && block.imageUrl && isSafeImageSrc(block.imageUrl)) {
    return (
      <figure data-block-index={blockIndex} className="my-8 text-center">
        <img
          src={block.imageUrl}
          alt={block.caption || 'Buchillustration'}
          referrerPolicy="no-referrer"
          className="mx-auto max-h-[60vh] w-auto object-contain"
        />
        {block.caption && (
          <figcaption className={`mt-2.5 text-xs italic ${mutedText}`}>{block.caption}</figcaption>
        )}
      </figure>
    );
  }

  if (block.type === 'heading') {
    return (
      <h2
        data-block-index={blockIndex}
        className={`font-display mt-10 mb-5 text-2xl sm:text-3xl font-semibold leading-snug tracking-tight ${targetRing}`}
      >
        {block.segments.map((s) => s.text).join('')}
      </h2>
    );
  }

  if (block.type === 'subheading') {
    return (
      <h3
        data-block-index={blockIndex}
        className={`font-display mt-8 mb-3 text-xl font-semibold tracking-tight ${targetRing}`}
      >
        {block.segments.map((s) => s.text).join('')}
      </h3>
    );
  }

  const slices = buildSlices(block, annotations);

  const renderSlices = () =>
    slices.map((slice, idx) => {
      let content: React.ReactNode = slice.text;
      if (slice.italic && slice.bold) {
        content = (
          <strong>
            <em>{slice.text}</em>
          </strong>
        );
      } else if (slice.italic) {
        content = <em>{slice.text}</em>;
      } else if (slice.bold) {
        content = <strong>{slice.text}</strong>;
      }

      if (slice.annotation) {
        const ann = slice.annotation;
        return (
          <mark
            key={idx}
            onClick={(e) => {
              e.stopPropagation();
              onAnnotationClick(ann);
            }}
            title={ann.note ? `Notiz: ${ann.note}` : 'Markierung anzeigen'}
            className={`cursor-pointer rounded-[2px] px-0.5 transition-opacity hover:opacity-85 ${getHighlightClass(
              ann.color,
              theme
            )}`}
          >
            {content}
          </mark>
        );
      }

      return <span key={idx}>{content}</span>;
    });

  if (block.type === 'quote') {
    return (
      <blockquote
        data-block-index={blockIndex}
        className={`my-8 border-y ${borderSubtle} py-5 px-2 sm:px-6 text-center italic ${targetRing}`}
      >
        <p className="text-[1.06em] leading-relaxed">{renderSlices()}</p>
      </blockquote>
    );
  }

  return (
    <p
      data-block-index={blockIndex}
      className={`mb-5 ${isFirstParagraph && dropCaps ? 'reader-drop-cap' : ''} ${targetRing}`}
    >
      {renderSlices()}
    </p>
  );
}
