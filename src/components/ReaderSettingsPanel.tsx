import { Minus, Plus } from 'lucide-react';
import type {
  ReaderFontFamily,
  ReaderLayoutMode,
  ReaderMeasure,
  ReaderSettings,
  ReaderTheme,
} from '../types/ebook';
import { APP_NAME, APP_VERSION } from '../version';

interface ReaderSettingsPanelProps {
  settings: ReaderSettings;
  onChange: (next: ReaderSettings) => void;
  onClose: () => void;
}

const THEMES: { id: ReaderTheme; label: string; bg: string; text: string; ring: string }[] = [
  { id: 'buetten', label: 'Büttenpapier', bg: '#FBF9F5', text: '#1C1917', ring: '#D6CEBE' },
  { id: 'alabaster', label: 'Alabaster', bg: '#FFFFFF', text: '#0A0A0A', ring: '#D4D4D4' },
  { id: 'nacht', label: 'Nachtausgabe', bg: '#141413', text: '#E7E2D8', ring: '#3F3C38' },
];

const FONTS: { id: ReaderFontFamily; label: string; subtitle: string; sampleClass: string }[] = [
  { id: 'source-serif', label: 'Source Serif', subtitle: 'Buchdruck', sampleClass: 'font-reader-source' },
  { id: 'lora', label: 'Lora', subtitle: 'Klassisch', sampleClass: 'font-reader-lora' },
  { id: 'cormorant', label: 'Garamond', subtitle: 'Antiqua', sampleClass: 'font-reader-cormorant' },
  { id: 'sans', label: 'Grotesk', subtitle: 'Klar & Modern', sampleClass: 'font-reader-sans' },
];

const MEASURES: { id: ReaderMeasure; label: string }[] = [
  { id: 'schmal', label: 'Schmal' },
  { id: 'mittel', label: 'Mittel' },
  { id: 'breit', label: 'Breit' },
];

const LAYOUT_MODES: { id: ReaderLayoutMode; label: string }[] = [
  { id: 'seitenweise', label: 'Seitenweise (Wischen)' },
  { id: 'fortlaufend', label: 'Fortlaufend' },
];

const FONT_SIZE_PRESETS = [
  { label: 'Klein', size: 15 },
  { label: 'Mittel', size: 19 },
  { label: 'Groß', size: 23 },
  { label: 'Sehr groß', size: 27 },
];

export function ReaderSettingsPanel({ settings, onChange, onClose }: ReaderSettingsPanelProps) {
  const isDark = settings.theme === 'nacht';
  const panelBg = isDark
    ? 'bg-[#1C1B19] border-[#2E2B27] text-[#E7E2D8]'
    : 'bg-[#FBF9F5] border-[#E5DEC9] text-[#1C1917]';
  const subLabel = isDark ? 'text-[#A8A29E]' : 'text-[#57534E]';
  const segBg = isDark ? 'bg-[#141413]' : 'bg-[#F3EFE7]';
  const segActive = isDark
    ? 'bg-[#292724] text-[#F5F0E8]'
    : 'bg-[#FFFFFF] text-[#1C1917] shadow-xs';
  const borderLine = isDark ? 'border-[#2E2B27]' : 'border-[#E5DEC9]';

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-label="Schriftart, Schriftgröße und Papiermodus"
        className={`fixed top-16 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] max-w-sm border p-5 shadow-xl max-h-[calc(100vh-5rem)] overflow-y-auto editorial-scroll ${panelBg}`}
      >
        {/* Paper Theme */}
        <div>
          <p className={`text-xs font-medium tracking-wider uppercase ${subLabel}`}>Papier &amp; Licht</p>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {THEMES.map((t) => {
              const active = settings.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChange({ ...settings, theme: t.id })}
                  style={{ backgroundColor: t.bg, color: t.text, borderColor: active ? '#9A3412' : t.ring }}
                  className={`flex flex-col items-center justify-center rounded-md border py-2.5 px-2 text-xs font-medium transition-transform cursor-pointer ${
                    active ? 'ring-1 ring-[#9A3412]' : ''
                  }`}
                >
                  <span className="font-display text-base font-semibold">Aa</span>
                  <span className="mt-0.5 text-[11px]">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Reading Mode */}
        <div className={`mt-5 border-t pt-4 ${borderLine}`}>
          <p className={`text-xs font-medium tracking-wider uppercase ${subLabel}`}>Darstellung</p>
          <div className={`mt-2 grid grid-cols-2 gap-1 rounded-lg p-1 ${segBg}`}>
            {LAYOUT_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChange({ ...settings, layoutMode: m.id })}
                className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  settings.layoutMode === m.id ? segActive : subLabel
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Font Family */}
        <div className={`mt-5 border-t pt-4 ${borderLine}`}>
          <p className={`text-xs font-medium tracking-wider uppercase ${subLabel}`}>Schriftart</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {FONTS.map((f) => {
              const active = settings.fontFamily === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onChange({ ...settings, fontFamily: f.id })}
                  className={`rounded-md border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                    active
                      ? 'border-[#9A3412] text-[#9A3412] font-semibold'
                      : `${borderLine} ${subLabel} hover:border-[#A8A29E]`
                  }`}
                >
                  <span className={`block text-sm ${f.sampleClass}`}>{f.label}</span>
                  <span className="block text-[10px] opacity-70">{f.subtitle}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Font Size & Line Height */}
        <div className={`mt-5 border-t pt-4 ${borderLine} space-y-4`}>
          <div>
            <div className="flex items-center justify-between">
              <span className={`text-xs font-medium ${subLabel}`}>Schriftgröße</span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  aria-label="Schrift verkleinern"
                  disabled={settings.fontSize <= 13}
                  onClick={() =>
                    onChange({ ...settings, fontSize: Math.max(13, settings.fontSize - 1) })
                  }
                  className={`rounded-md border p-1.5 disabled:opacity-35 cursor-pointer ${borderLine}`}
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono-num w-11 text-center text-xs font-medium">
                  {settings.fontSize} px
                </span>
                <button
                  type="button"
                  aria-label="Schrift vergrößern"
                  disabled={settings.fontSize >= 30}
                  onClick={() =>
                    onChange({ ...settings, fontSize: Math.min(30, settings.fontSize + 1) })
                  }
                  className={`rounded-md border p-1.5 disabled:opacity-35 cursor-pointer ${borderLine}`}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <input
              type="range"
              min={13}
              max={30}
              step={1}
              value={settings.fontSize}
              onChange={(e) => onChange({ ...settings, fontSize: Number(e.target.value) })}
              aria-label="Schriftgröße schieben"
              className="mt-3 w-full accent-[#9A3412] cursor-pointer"
            />

            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {FONT_SIZE_PRESETS.map((preset) => (
                <button
                  key={preset.size}
                  type="button"
                  onClick={() => onChange({ ...settings, fontSize: preset.size })}
                  className={`rounded border py-1 text-[11px] transition-colors cursor-pointer ${
                    settings.fontSize === preset.size
                      ? 'border-[#9A3412] bg-[#9A3412] text-[#FBF9F5]'
                      : `${borderLine} ${subLabel}`
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${subLabel}`}>Zeilenabstand</span>
            <div className={`flex items-center gap-1 rounded-lg p-1 ${segBg}`}>
              {[1.55, 1.75, 1.95].map((lh) => (
                <button
                  key={lh}
                  type="button"
                  onClick={() => onChange({ ...settings, lineHeight: lh })}
                  className={`font-mono-num rounded-md px-2.5 py-1 text-xs cursor-pointer ${
                    settings.lineHeight === lh ? segActive : subLabel
                  }`}
                >
                  {lh}
                </button>
              ))}
            </div>
          </div>

          {settings.layoutMode === 'fortlaufend' && (
            <div className="flex items-center justify-between">
              <span className={`text-xs font-medium ${subLabel}`}>Spaltenbreite</span>
              <div className={`flex items-center gap-1 rounded-lg p-1 ${segBg}`}>
                {MEASURES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChange({ ...settings, measure: m.id })}
                    className={`rounded-md px-2.5 py-1 text-xs cursor-pointer ${
                      settings.measure === m.id ? segActive : subLabel
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${subLabel}`}>Kapitel-Initialen</span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.dropCaps}
              onClick={() => onChange({ ...settings, dropCaps: !settings.dropCaps })}
              className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                settings.dropCaps
                  ? 'border-[#9A3412] bg-[#9A3412] text-[#FBF9F5]'
                  : `${borderLine} ${subLabel}`
              }`}
            >
              {settings.dropCaps ? 'Ein' : 'Aus'}
            </button>
          </div>
        </div>

        <div className={`mt-5 border-t pt-3 flex items-center justify-between text-[11px] ${borderLine} ${subLabel}`}>
          <span>{APP_NAME}</span>
          <span className="font-mono-num">Version {APP_VERSION}</span>
        </div>
      </div>
    </>
  );
}
