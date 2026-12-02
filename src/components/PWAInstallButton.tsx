import { useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-lg border border-[#9A3412] bg-[#9A3412]/8 px-3.5 py-2 text-xs font-medium text-[#9A3412] transition-colors hover:bg-[#9A3412] hover:text-[#FBF9F5] whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Als Android-App installieren</span>
      </button>
    );
  }

  if (isIOS || isAndroid) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-[#D6CEBE] px-3.5 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE7] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isAndroid ? 'Auf Android installieren' : 'Auf iPhone installieren'}</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="w-full max-w-sm border border-[#E5DEC9] bg-[#FBF9F5] p-6 text-[#1C1917] shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl font-semibold">
                  {isAndroid ? 'Als Android-App installieren' : 'Auf iPhone / iPad installieren'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Schließen"
                  className="p-1 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {isAndroid ? (
                <p className="mt-3 text-sm leading-relaxed text-[#57534E]">
                  1. Öffnen Sie das Chrome-Menü (<strong>⋮</strong> oben rechts).
                  <br />
                  2. Tippen Sie auf <strong>App installieren</strong> oder{' '}
                  <strong>Zum Startbildschirm hinzufügen</strong>.
                </p>
              ) : (
                <p className="mt-3 text-sm leading-relaxed text-[#57534E]">
                  1. Tippen Sie in Safari auf das <strong>Teilen</strong>-Symbol.
                  <br />
                  2. Wählen Sie <strong>Zum Home-Bildschirm</strong>.
                </p>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#1C1917] py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#9A3412] cursor-pointer"
              >
                Verstanden
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center gap-2 rounded-lg border border-[#D6CEBE] px-3.5 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE7] whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Android-App einrichten</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md border border-[#E5DEC9] bg-[#FBF9F5] p-6 text-[#1C1917] shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold">Folio auf Android installieren</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Schließen"
                className="p-1 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#57534E]">
              Folio ist eine offlinefähige Progressive Web App (PWA). Öffnen Sie diese App in
              Google Chrome auf Ihrem Android-Gerät und wählen Sie im Menü{' '}
              <strong>„App installieren“</strong>, um Folio wie eine native App ohne Browserleiste
              und komplett offline zu nutzen.
            </p>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-[#1C1917] py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#9A3412] cursor-pointer"
            >
              Schließen
            </button>
          </div>
        </div>
      )}
    </>
  );
}
