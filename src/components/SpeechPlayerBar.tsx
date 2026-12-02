import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  Timer,
  Volume2,
  X,
} from 'lucide-react';
import type { Chapter, ReaderSettings } from '../types/ebook';

interface SpeechPlayerBarProps {
  chapter: Chapter;
  chapterIndex: number;
  totalChapters: number;
  bookLanguage: string;
  settings: ReaderSettings;
  onUpdateSettings: (next: ReaderSettings) => void;
  onSpeakingBlockChange: (blockIndex: number | null) => void;
  onRequestNextChapter: () => void;
  onClose: () => void;
}

const VOICE_PROFILES: { id: string; label: string; pitch: number; rateOffset: number }[] = [
  { id: 'neutral', label: 'Klar & Neutral', pitch: 1.0, rateOffset: 0 },
  { id: 'tief', label: 'Tief & Ruhig', pitch: 0.84, rateOffset: -0.05 },
  { id: 'hell', label: 'Hell & Lebhaft', pitch: 1.14, rateOffset: 0.04 },
  { id: 'warm', label: 'Warm & Getragen', pitch: 0.92, rateOffset: -0.08 },
];

const DURATION_PRESETS = [
  { label: 'Unbegrenzt', minutes: 0 },
  { label: '5 Min.', minutes: 5 },
  { label: '10 Min.', minutes: 10 },
  { label: '15 Min.', minutes: 15 },
  { label: '30 Min.', minutes: 30 },
  { label: '45 Min.', minutes: 45 },
  { label: '60 Min.', minutes: 60 },
];

const SPEED_PRESETS = [0.75, 0.9, 1.0, 1.15, 1.35, 1.6];

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function SpeechPlayerBar({
  chapter,
  chapterIndex,
  totalChapters,
  bookLanguage,
  settings,
  onUpdateSettings,
  onSpeakingBlockChange,
  onRequestNextChapter,
  onClose,
}: SpeechPlayerBarProps) {
  const isSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(
    settings.speechDurationMinutes > 0 ? settings.speechDurationMinutes * 60 : null
  );
  const [customMinutes, setCustomMinutes] = useState('');

  const playbackSessionRef = useRef(0);
  const isPlayingRef = useRef(false);
  isPlayingRef.current = isPlaying;

  // Extract speakable blocks in this chapter
  const speakableBlocks = useMemo(() => {
    const items: { blockIndex: number; text: string }[] = [];
    chapter.blocks.forEach((b, idx) => {
      if (b.type === 'image' || b.type === 'separator') return;
      const text = b.segments.map((s) => s.text).join('').trim();
      if (text) {
        items.push({ blockIndex: idx, text });
      }
    });
    return items;
  }, [chapter.blocks]);

  // Estimate speaking duration of the current chapter based on active speech rate
  const estimatedChapterSeconds = useMemo(() => {
    const wordsPerMin = 155 * settings.speechRate;
    return Math.max(10, Math.round((chapter.wordCount / wordsPerMin) * 60));
  }, [chapter.wordCount, settings.speechRate]);

  // Load available browser/OS voices
  useEffect(() => {
    if (!isSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      const sorted = [...list].sort((a, b) => {
        const aDe = a.lang.toLowerCase().startsWith('de') ? 0 : 1;
        const bDe = b.lang.toLowerCase().startsWith('de') ? 0 : 1;
        if (aDe !== bDe) return aDe - bDe;
        return a.name.localeCompare(b.name, 'de');
      });
      setVoices(sorted);
    };

    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, [isSupported]);

  // Pick default voice matching book language if none selected yet
  const selectedVoice = useMemo(() => {
    if (voices.length === 0) return null;
    if (settings.speechVoiceURI) {
      const match = voices.find((v) => v.voiceURI === settings.speechVoiceURI);
      if (match) return match;
    }
    const wantDe = bookLanguage.toLowerCase().includes('deutsch');
    const langPrefix = wantDe ? 'de' : 'en';
    return voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ?? voices[0];
  }, [voices, settings.speechVoiceURI, bookLanguage]);

  const stopSynthesis = useCallback(() => {
    playbackSessionRef.current += 1;
    if (isSupported) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    setIsPaused(false);
    onSpeakingBlockChange(null);
  }, [isSupported, onSpeakingBlockChange]);

  // Stop speech cleanly on unmount
  useEffect(() => {
    return () => {
      playbackSessionRef.current += 1;
      if (isSupported) {
        window.speechSynthesis.cancel();
      }
      onSpeakingBlockChange(null);
    };
  }, [isSupported, onSpeakingBlockChange]);

  // Countdown sleep timer while playing
  useEffect(() => {
    if (!isPlaying || isPaused) return;
    if (remainingSeconds === null) return;
    if (remainingSeconds <= 0) {
      stopSynthesis();
      return;
    }

    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          stopSynthesis();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isPlaying, isPaused, remainingSeconds, stopSynthesis]);

  const speakFromIndex = useCallback(
    (startIdx: number) => {
      if (!isSupported || speakableBlocks.length === 0) return;
      if (startIdx >= speakableBlocks.length) {
        if (chapterIndex < totalChapters - 1) {
          onRequestNextChapter();
        } else {
          stopSynthesis();
        }
        return;
      }

      const session = ++playbackSessionRef.current;
      window.speechSynthesis.cancel();

      const item = speakableBlocks[startIdx];
      setCurrentIndex(startIdx);
      setIsPlaying(true);
      setIsPaused(false);
      onSpeakingBlockChange(item.blockIndex);

      const utterance = new SpeechSynthesisUtterance(item.text);
      if (selectedVoice) {
        utterance.voice = selectedVoice;
        utterance.lang = selectedVoice.lang;
      } else {
        utterance.lang = 'de-DE';
      }
      utterance.rate = Math.min(2.0, Math.max(0.6, settings.speechRate));
      utterance.pitch = Math.min(1.5, Math.max(0.6, settings.speechPitch));

      utterance.onend = () => {
        if (playbackSessionRef.current !== session) return;
        speakFromIndex(startIdx + 1);
      };

      utterance.onerror = () => {
        if (playbackSessionRef.current !== session) return;
        setIsPlaying(false);
        setIsPaused(false);
      };

      window.speechSynthesis.speak(utterance);
    },
    [
      isSupported,
      speakableBlocks,
      chapterIndex,
      totalChapters,
      onRequestNextChapter,
      stopSynthesis,
      onSpeakingBlockChange,
      selectedVoice,
      settings.speechRate,
      settings.speechPitch,
    ]
  );

  // When chapter changes while already playing, continue reading from the start of the new chapter
  const prevChapterIdRef = useRef(chapter.id);
  useEffect(() => {
    if (prevChapterIdRef.current !== chapter.id) {
      prevChapterIdRef.current = chapter.id;
      setCurrentIndex(0);
      if (isPlayingRef.current) {
        speakFromIndex(0);
      }
    }
  }, [chapter.id, speakFromIndex]);

  const handlePlayPause = () => {
    if (!isSupported) return;
    if (!isPlaying) {
      if (remainingSeconds === 0 && settings.speechDurationMinutes > 0) {
        setRemainingSeconds(settings.speechDurationMinutes * 60);
      }
      speakFromIndex(currentIndex);
      return;
    }

    if (isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } else {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  };

  const handleSelectDuration = (minutes: number) => {
    onUpdateSettings({ ...settings, speechDurationMinutes: minutes });
    setRemainingSeconds(minutes > 0 ? minutes * 60 : null);
  };

  const handleVoiceChange = (voiceURI: string) => {
    onUpdateSettings({ ...settings, speechVoiceURI: voiceURI });
    if (isPlaying && !isPaused) {
      window.setTimeout(() => speakFromIndex(currentIndex), 40);
    }
  };

  const handleProfileClick = (pitch: number, rateOffset: number) => {
    const nextRate = Number(Math.min(1.75, Math.max(0.75, 1.0 + rateOffset)).toFixed(2));
    onUpdateSettings({ ...settings, speechPitch: pitch, speechRate: nextRate });
    if (isPlaying && !isPaused) {
      window.setTimeout(() => speakFromIndex(currentIndex), 40);
    }
  };

  const handleRateChange = (rate: number) => {
    onUpdateSettings({ ...settings, speechRate: rate });
    if (isPlaying && !isPaused) {
      window.setTimeout(() => speakFromIndex(currentIndex), 40);
    }
  };

  const isDark = settings.theme === 'nacht';
  const surfaceClass = isDark
    ? 'bg-[#1C1B19] border-[#2E2B27] text-[#E7E2D8]'
    : 'bg-[#F3EFE7] border-[#E5DEC9] text-[#1C1917]';
  const mutedClass = isDark ? 'text-[#A8A29E]' : 'text-[#57534E]';
  const controlBorder = isDark ? 'border-[#38342E]' : 'border-[#D6CEBE]';
  const inputBg = isDark ? 'bg-[#141413]' : 'bg-[#FBF9F5]';

  return (
    <section
      aria-label="Vorlesefunktion"
      className={`border-b px-4 sm:px-6 py-4 transition-colors ${surfaceClass}`}
    >
      <div className="mx-auto max-w-[1160px] space-y-4">
        {/* Top Row: Transport & Progress */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Volume2 className="h-4 w-4 text-[#9A3412] shrink-0" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold">Vorlesen</p>
              <p className={`font-mono-num text-[11px] ${mutedClass}`}>
                Absatz {Math.min(currentIndex + 1, Math.max(1, speakableBlocks.length))} /{' '}
                {Math.max(1, speakableBlocks.length)} · Kapiteldauer ca.{' '}
                {formatCountdown(estimatedChapterSeconds)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!isSupported || currentIndex <= 0}
              onClick={() => speakFromIndex(Math.max(0, currentIndex - 1))}
              aria-label="Vorheriger Absatz"
              className={`rounded-md border p-2 disabled:opacity-35 cursor-pointer ${controlBorder}`}
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              disabled={!isSupported || speakableBlocks.length === 0}
              onClick={handlePlayPause}
              className="inline-flex items-center gap-2 rounded-lg bg-[#9A3412] px-4 py-2 text-xs font-medium text-[#FBF9F5] transition-colors hover:bg-[#7C2D12] disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              {isPlaying && !isPaused ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>{isPaused ? 'Fortsetzen' : 'Vorlesen starten'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!isSupported || currentIndex >= speakableBlocks.length - 1}
              onClick={() => speakFromIndex(currentIndex + 1)}
              aria-label="Nächster Absatz"
              className={`rounded-md border p-2 disabled:opacity-35 cursor-pointer ${controlBorder}`}
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>

            {isPlaying && (
              <button
                type="button"
                onClick={stopSynthesis}
                aria-label="Vorlesen beenden"
                className={`rounded-md border p-2 cursor-pointer ${controlBorder}`}
              >
                <Square className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                stopSynthesis();
                onClose();
              }}
              aria-label="Vorleseleiste schließen"
              className={`ml-1 rounded-md p-2 ${mutedClass} hover:text-[#9A3412] cursor-pointer`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {!isSupported ? (
          <p className="text-xs text-[#9A3412]">
            Sprachausgabe wird in diesem Browser leider nicht unterstützt.
          </p>
        ) : (
          <div className={`grid grid-cols-1 gap-4 border-t pt-3.5 md:grid-cols-3 ${controlBorder}`}>
            {/* Voice Selection & Tone Profiles */}
            <div className="space-y-2">
              <label
                htmlFor="voice-select"
                className={`block text-[11px] font-medium tracking-wider uppercase ${mutedClass}`}
              >
                Stimme ({voices.length} verfügbar)
              </label>
              <select
                id="voice-select"
                value={selectedVoice?.voiceURI ?? ''}
                onChange={(e) => handleVoiceChange(e.target.value)}
                className={`w-full rounded-md border px-2.5 py-1.5 text-xs focus:border-[#9A3412] focus:outline-none cursor-pointer ${controlBorder} ${inputBg}`}
              >
                {voices.length === 0 ? (
                  <option value="">Systemstimme (Standard)</option>
                ) : (
                  voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))
                )}
              </select>

              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {VOICE_PROFILES.map((profile) => {
                  const active = Math.abs(settings.speechPitch - profile.pitch) < 0.03;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => handleProfileClick(profile.pitch, profile.rateOffset)}
                      className={`rounded border px-2 py-1 text-[11px] transition-colors cursor-pointer ${
                        active
                          ? 'border-[#9A3412] bg-[#9A3412] text-[#FBF9F5]'
                          : `${controlBorder} ${mutedClass}`
                      }`}
                    >
                      {profile.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Speaking Speed & Pitch */}
            <div className="space-y-2">
              <span className={`block text-[11px] font-medium tracking-wider uppercase ${mutedClass}`}>
                Sprechtempo (<span className="font-mono-num">{settings.speechRate.toFixed(2)}×</span>)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SPEED_PRESETS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => handleRateChange(rate)}
                    className={`font-mono-num rounded border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                      Math.abs(settings.speechRate - rate) < 0.02
                        ? 'border-[#9A3412] bg-[#9A3412] text-[#FBF9F5]'
                        : `${controlBorder} ${mutedClass}`
                    }`}
                  >
                    {rate}×
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3 pt-1">
                <span className={`text-[11px] ${mutedClass} whitespace-nowrap`}>Tonhöhe</span>
                <input
                  type="range"
                  min={0.7}
                  max={1.35}
                  step={0.05}
                  value={settings.speechPitch}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, speechPitch: Number(e.target.value) })
                  }
                  aria-label="Stimmhöhe anpassen"
                  className="w-full accent-[#9A3412] cursor-pointer"
                />
                <span className={`font-mono-num text-[11px] w-9 text-right ${mutedClass}`}>
                  {settings.speechPitch.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Adjustable Duration / Sleep Timer */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wider uppercase ${mutedClass}`}
                >
                  <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Vorlesedauer</span>
                </span>
                {remainingSeconds !== null && (
                  <span className="font-mono-num text-xs font-medium text-[#9A3412]">
                    Restzeit {formatCountdown(remainingSeconds)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {DURATION_PRESETS.map((preset) => {
                  const active = settings.speechDurationMinutes === preset.minutes;
                  return (
                    <button
                      key={preset.minutes}
                      type="button"
                      onClick={() => handleSelectDuration(preset.minutes)}
                      className={`rounded border px-2 py-1 text-[11px] transition-colors cursor-pointer ${
                        active
                          ? 'border-[#9A3412] bg-[#9A3412] text-[#FBF9F5]'
                          : `${controlBorder} ${mutedClass}`
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const mins = Number(customMinutes);
                  if (Number.isFinite(mins) && mins >= 1 && mins <= 180) {
                    handleSelectDuration(Math.round(mins));
                    setCustomMinutes('');
                  }
                }}
                className="flex items-center gap-2 pt-0.5"
              >
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  placeholder="Eigene Minuten (1–180)"
                  aria-label="Eigene Vorlesedauer in Minuten"
                  className={`w-40 rounded-md border px-2.5 py-1 text-xs focus:border-[#9A3412] focus:outline-none ${controlBorder} ${inputBg}`}
                />
                <button
                  type="submit"
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${controlBorder}`}
                >
                  Setzen
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
