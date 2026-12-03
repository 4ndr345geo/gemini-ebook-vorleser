import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pause,
  Play,
  RefreshCw,
  SkipBack,
  SkipForward,
  Square,
  Timer,
  Volume2,
  X,
} from 'lucide-react';
import type { Chapter, ReaderSettings } from '../types/ebook';
import {
  isNativeSpeechPlatform,
  isSpeechSupported,
  loadAvailableVoices,
  openDeviceTtsSettings,
  speakTextChunk,
  splitIntoSpeechChunks,
  stopSpeech,
  type SpeechVoiceOption,
} from '../utils/speechEngine';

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
  const supported = isSpeechSupported();
  const isNative = isNativeSpeechPlatform();

  const [voices, setVoices] = useState<SpeechVoiceOption[]>([]);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isTestingVoice, setIsTestingVoice] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(
    settings.speechDurationMinutes > 0 ? settings.speechDurationMinutes * 60 : null
  );
  const [customMinutes, setCustomMinutes] = useState('');

  const playbackSessionRef = useRef(0);
  const isPlayingRef = useRef(false);
  const isPausedRef = useRef(false);
  const blockCursorRef = useRef(0);
  const chunkCursorRef = useRef(0);

  isPlayingRef.current = isPlaying;
  isPausedRef.current = isPaused;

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

  const fallbackLang = useMemo(
    () => (bookLanguage.toLowerCase().includes('engl') ? 'en-US' : 'de-DE'),
    [bookLanguage]
  );

  // Load voices from Capacitor native TTS or Web Speech API (with retry polling for async init)
  const refreshVoices = useCallback(async () => {
    if (!supported) return;
    const list = await loadAvailableVoices();
    setVoices(list);
    setVoicesLoaded(true);
    return list;
  }, [supported]);

  useEffect(() => {
    if (!supported) return;
    let active = true;

    const runLoad = async () => {
      const list = await loadAvailableVoices();
      if (active) {
        setVoices(list);
        setVoicesLoaded(true);
      }
      return list.length;
    };

    runLoad();

    // Retry briefly for Android TTS OnInitListener or browsers populating voices asynchronously
    const retryTimers = [350, 900, 1800, 3000].map((delay) =>
      window.setTimeout(() => {
        if (active) {
          runLoad();
        }
      }, delay)
    );

    const handleVoicesChanged = () => {
      if (active) runLoad();
    };

    if (!isNative && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener('voiceschanged', handleVoicesChanged);
    }

    return () => {
      active = false;
      retryTimers.forEach((t) => window.clearTimeout(t));
      if (!isNative && 'speechSynthesis' in window) {
        window.speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged);
      }
    };
  }, [supported, isNative]);

  // Pick selected voice or best matching language voice
  const selectedVoice = useMemo<SpeechVoiceOption | null>(() => {
    if (voices.length === 0) return null;
    if (settings.speechVoiceURI) {
      const match = voices.find((v) => v.id === settings.speechVoiceURI);
      if (match) return match;
    }
    const wantDe = !bookLanguage.toLowerCase().includes('engl');
    const langPrefix = wantDe ? 'de' : 'en';
    return voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ?? voices[0];
  }, [voices, settings.speechVoiceURI, bookLanguage]);

  const stopSynthesis = useCallback(() => {
    playbackSessionRef.current += 1;
    stopSpeech().catch(() => {});
    setIsPlaying(false);
    setIsPaused(false);
    setIsTestingVoice(false);
    onSpeakingBlockChange(null);
  }, [onSpeakingBlockChange]);

  // Stop speech cleanly on unmount
  useEffect(() => {
    return () => {
      playbackSessionRef.current += 1;
      stopSpeech().catch(() => {});
      onSpeakingBlockChange(null);
    };
  }, [onSpeakingBlockChange]);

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

  const speakFromPosition = useCallback(
    async (
      startBlockIdx: number,
      startChunkIdx = 0,
      overrideParams?: {
        voice?: SpeechVoiceOption | null;
        rate?: number;
        pitch?: number;
      }
    ) => {
      if (!supported || speakableBlocks.length === 0) return;

      const session = ++playbackSessionRef.current;
      setSpeechError(null);
      setIsTestingVoice(false);
      setIsPlaying(true);
      setIsPaused(false);
      isPlayingRef.current = true;
      isPausedRef.current = false;

      const activeVoice = overrideParams?.voice !== undefined ? overrideParams.voice : selectedVoice;
      const activeRate = overrideParams?.rate ?? settings.speechRate;
      const activePitch = overrideParams?.pitch ?? settings.speechPitch;

      await stopSpeech().catch(() => {});
      if (playbackSessionRef.current !== session) return;

      for (let bIdx = startBlockIdx; bIdx < speakableBlocks.length; bIdx++) {
        if (playbackSessionRef.current !== session) return;

        const item = speakableBlocks[bIdx];
        blockCursorRef.current = bIdx;
        setCurrentIndex(bIdx);
        onSpeakingBlockChange(item.blockIndex);

        const chunks = splitIntoSpeechChunks(item.text);
        const firstChunk = bIdx === startBlockIdx ? Math.min(startChunkIdx, Math.max(0, chunks.length - 1)) : 0;

        for (let cIdx = firstChunk; cIdx < chunks.length; cIdx++) {
          if (playbackSessionRef.current !== session) return;
          chunkCursorRef.current = cIdx;

          try {
            await speakTextChunk({
              text: chunks[cIdx],
              voice: activeVoice,
              fallbackLang,
              rate: activeRate,
              pitch: activePitch,
            });
          } catch (err) {
            if (playbackSessionRef.current !== session) return;
            const msg =
              err instanceof Error
                ? err.message
                : 'Die Sprachausgabe konnte nicht gestartet werden.';
            setSpeechError(msg);
            setIsPlaying(false);
            setIsPaused(false);
            onSpeakingBlockChange(null);
            return;
          }

          if (playbackSessionRef.current !== session) return;
        }

        chunkCursorRef.current = 0;
      }

      if (playbackSessionRef.current !== session) return;

      if (chapterIndex < totalChapters - 1) {
        blockCursorRef.current = 0;
        chunkCursorRef.current = 0;
        onRequestNextChapter();
      } else {
        blockCursorRef.current = 0;
        chunkCursorRef.current = 0;
        setIsPlaying(false);
        setIsPaused(false);
        onSpeakingBlockChange(null);
      }
    },
    [
      supported,
      speakableBlocks,
      selectedVoice,
      settings.speechRate,
      settings.speechPitch,
      fallbackLang,
      onSpeakingBlockChange,
      chapterIndex,
      totalChapters,
      onRequestNextChapter,
    ]
  );

  // When chapter changes while already playing, continue reading from the start of the new chapter
  const prevChapterIdRef = useRef(chapter.id);
  useEffect(() => {
    if (prevChapterIdRef.current !== chapter.id) {
      prevChapterIdRef.current = chapter.id;
      blockCursorRef.current = 0;
      chunkCursorRef.current = 0;
      setCurrentIndex(0);
      if (isPlayingRef.current && !isPausedRef.current) {
        speakFromPosition(0, 0);
      }
    }
  }, [chapter.id, speakFromPosition]);

  const handlePlayPause = async () => {
    if (!supported) return;

    if (!isPlaying) {
      if (remainingSeconds === 0 && settings.speechDurationMinutes > 0) {
        setRemainingSeconds(settings.speechDurationMinutes * 60);
      }
      await speakFromPosition(blockCursorRef.current, chunkCursorRef.current);
      return;
    }

    if (isPaused) {
      await speakFromPosition(blockCursorRef.current, chunkCursorRef.current);
    } else {
      playbackSessionRef.current += 1;
      isPausedRef.current = true;
      setIsPaused(true);
      await stopSpeech().catch(() => {});
    }
  };

  const handleTestVoice = async () => {
    if (!supported) return;
    const session = ++playbackSessionRef.current;
    setSpeechError(null);
    setIsPlaying(false);
    setIsPaused(false);
    setIsTestingVoice(true);
    onSpeakingBlockChange(null);

    await stopSpeech().catch(() => {});
    if (playbackSessionRef.current !== session) return;

    const langToUse = selectedVoice?.lang || fallbackLang;
    const sampleText = langToUse.toLowerCase().startsWith('en')
      ? 'Hello, this is a voice sample from Folio.'
      : 'Hallo, dies ist eine Leseprobe aus Folio.';

    try {
      await speakTextChunk({
        text: sampleText,
        voice: selectedVoice,
        fallbackLang,
        rate: settings.speechRate,
        pitch: settings.speechPitch,
      });
    } catch (err) {
      if (playbackSessionRef.current === session) {
        setSpeechError(
          err instanceof Error
            ? err.message
            : 'Die ausgewählte Stimme konnte nicht abgespielt werden.'
        );
      }
    } finally {
      if (playbackSessionRef.current === session) {
        setIsTestingVoice(false);
      }
    }
  };

  const handleSelectDuration = (minutes: number) => {
    onUpdateSettings({ ...settings, speechDurationMinutes: minutes });
    setRemainingSeconds(minutes > 0 ? minutes * 60 : null);
  };

  const handleVoiceChange = (voiceId: string) => {
    onUpdateSettings({ ...settings, speechVoiceURI: voiceId });
    const nextVoice = voices.find((v) => v.id === voiceId) ?? selectedVoice;
    if (isPlaying && !isPaused) {
      window.setTimeout(
        () => speakFromPosition(blockCursorRef.current, chunkCursorRef.current, { voice: nextVoice }),
        40
      );
    }
  };

  const handleProfileClick = (pitch: number, rateOffset: number) => {
    const nextRate = Number(Math.min(1.75, Math.max(0.75, 1.0 + rateOffset)).toFixed(2));
    onUpdateSettings({ ...settings, speechPitch: pitch, speechRate: nextRate });
    if (isPlaying && !isPaused) {
      window.setTimeout(
        () =>
          speakFromPosition(blockCursorRef.current, chunkCursorRef.current, {
            pitch,
            rate: nextRate,
          }),
        40
      );
    }
  };

  const handleRateChange = (rate: number) => {
    onUpdateSettings({ ...settings, speechRate: rate });
    if (isPlaying && !isPaused) {
      window.setTimeout(
        () => speakFromPosition(blockCursorRef.current, chunkCursorRef.current, { rate }),
        40
      );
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
              <p className="text-xs font-semibold">
                Vorlesen
                {isPlaying && !isPaused ? ' · Aktiv' : isPaused ? ' · Pausiert' : ''}
              </p>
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
              disabled={!supported || currentIndex <= 0}
              onClick={() => speakFromPosition(Math.max(0, currentIndex - 1), 0)}
              aria-label="Vorheriger Absatz"
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md border p-2 disabled:opacity-35 cursor-pointer ${controlBorder}`}
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              disabled={!supported || speakableBlocks.length === 0}
              onClick={handlePlayPause}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-[#9A3412] px-4 py-2 text-xs font-medium text-[#FBF9F5] transition-colors hover:bg-[#7C2D12] disabled:opacity-40 whitespace-nowrap cursor-pointer"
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
              disabled={!supported || currentIndex >= speakableBlocks.length - 1}
              onClick={() => speakFromPosition(currentIndex + 1, 0)}
              aria-label="Nächster Absatz"
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md border p-2 disabled:opacity-35 cursor-pointer ${controlBorder}`}
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>

            {(isPlaying || isTestingVoice) && (
              <button
                type="button"
                onClick={stopSynthesis}
                aria-label="Vorlesen beenden"
                className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md border p-2 cursor-pointer ${controlBorder}`}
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
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center ml-1 rounded-md p-2 ${mutedClass} hover:text-[#9A3412] cursor-pointer`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Status or error feedback */}
        {speechError && (
          <div
            role="alert"
            className={`flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#9A3412]/40 px-3 py-2 text-xs text-[#9A3412] ${inputBg}`}
          >
            <span>{speechError}</span>
            {isNative && (
              <button
                type="button"
                onClick={() => openDeviceTtsSettings()}
                className="underline font-medium cursor-pointer"
              >
                Android-Stimmen prüfen
              </button>
            )}
          </div>
        )}

        {!supported ? (
          <p className="text-xs text-[#9A3412]">
            Sprachausgabe wird auf diesem Gerät bzw. in diesem Browser leider nicht unterstützt.
          </p>
        ) : (
          <div className={`grid grid-cols-1 gap-4 border-t pt-3.5 md:grid-cols-3 ${controlBorder}`}>
            {/* Voice Selection & Tone Profiles */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="voice-select"
                  className={`block text-[11px] font-medium tracking-wider uppercase ${mutedClass}`}
                >
                  Stimme ({voices.length} verfügbar)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => refreshVoices()}
                    aria-label="Stimmenliste neu laden"
                    title="Stimmen neu laden"
                    className={`inline-flex items-center gap-1 text-[11px] ${mutedClass} hover:text-[#9A3412] cursor-pointer`}
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Aktualisieren</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTestVoice}
                    className="text-[11px] font-medium text-[#9A3412] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {isTestingVoice ? 'Spielt Probe…' : 'Stimme testen'}
                  </button>
                </div>
              </div>

              <select
                id="voice-select"
                value={selectedVoice?.id ?? ''}
                onChange={(e) => handleVoiceChange(e.target.value)}
                className={`w-full min-h-[38px] rounded-md border px-2.5 py-1.5 text-xs focus:border-[#9A3412] focus:outline-none cursor-pointer ${controlBorder} ${inputBg}`}
              >
                {voices.length === 0 ? (
                  <option value="">Systemstimme ({fallbackLang})</option>
                ) : (
                  voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))
                )}
              </select>

              {voicesLoaded && voices.length === 0 && (
                <p className={`text-[11px] leading-snug ${mutedClass}`}>
                  {isNative ? (
                    <>
                      Keine Stimmenliste gemeldet. Falls kein Ton kommt, aktivieren Sie in den
                      Android-Einstellungen „Text-in-Sprache“ (Google Sprachdienste).{' '}
                      <button
                        type="button"
                        onClick={() => openDeviceTtsSettings()}
                        className="text-[#9A3412] underline cursor-pointer"
                      >
                        Jetzt prüfen
                      </button>
                    </>
                  ) : (
                    'Ihr Browser meldet aktuell keine eigenen Stimmen; Folio versucht beim Start die Standard-Systemstimme zu nutzen.'
                  )}
                </p>
              )}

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
