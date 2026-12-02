import { Upload } from 'lucide-react';

export type LibrarySection = 'bibliothek' | 'aktuell' | 'markierungen' | 'lesezeichen';

interface TopBarProps {
  activeSection: LibrarySection;
  onNavigate: (section: LibrarySection) => void;
  onImportClick: () => void;
}

const NAV_ITEMS: { id: LibrarySection; label: string }[] = [
  { id: 'bibliothek', label: 'Bibliothek' },
  { id: 'aktuell', label: 'Zuletzt gelesen' },
  { id: 'markierungen', label: 'Markierungen' },
  { id: 'lesezeichen', label: 'Lesezeichen' },
];

export function TopBar({ activeSection, onNavigate, onImportClick }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E5DEC9] bg-[#FBF9F5]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-4">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('bibliothek')}
          className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9A3412]"
        >
          Folio
        </button>

        {/* Zone 2: 4 concise single-line text navigation links */}
        <nav
          aria-label="Hauptnavigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9A3412] ${
                  isActive
                    ? 'text-[#1C1917]'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#9A3412]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onImportClick}
            className="inline-flex items-center gap-2 rounded-lg bg-[#9A3412] px-4 py-2 text-xs font-medium text-[#FBF9F5] transition-colors duration-150 hover:bg-[#7C2D12] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3412]"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Buch importieren</span>
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobile Navigation"
        className="flex md:hidden items-center gap-5 overflow-x-auto border-t border-[#EBE6DF] px-6 py-2.5 text-xs font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isActive ? 'text-[#9A3412] font-semibold' : 'text-[#57534E]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
