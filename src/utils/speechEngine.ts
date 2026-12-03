import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

export interface SpeechVoiceOption {
  id: string;
  label: string;
  lang: string;
  nativeIndex?: number;
  webVoice?: SpeechSynthesisVoice;
  localService: boolean;
}

const activeWebUtterances = new Set<SpeechSynthesisUtterance>();

export function isNativeSpeechPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isSpeechSupported(): boolean {
  if (isNativeSpeechPlatform()) return true;
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function formatNativeVoiceLabel(
  name: string,
  lang: string,
  voiceURI: string,
  hasDuplicateName: boolean
): string {
  const base = name.trim() || lang || 'Systemstimme';
  if (!hasDuplicateName) {
    return `${base} (${lang})`;
  }
  const suffix = voiceURI
    .replace(/^.*?-x-/i, '')
    .replace(/-(local|network)$/i, '')
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 8);
  const mode = /network/i.test(voiceURI) ? 'Online' : 'Lokal';
  return suffix ? `${base} · ${suffix} · ${mode} (${lang})` : `${base} · ${mode} (${lang})`;
}

function sortVoicesGermanFirst(list: SpeechVoiceOption[]): SpeechVoiceOption[] {
  return [...list].sort((a, b) => {
    const aDe = a.lang.toLowerCase().startsWith('de') ? 0 : 1;
    const bDe = b.lang.toLowerCase().startsWith('de') ? 0 : 1;
    if (aDe !== bDe) return aDe - bDe;
    return a.label.localeCompare(b.label, 'de');
  });
}

export async function loadAvailableVoices(): Promise<SpeechVoiceOption[]> {
  if (isNativeSpeechPlatform()) {
    try {
      const result = await TextToSpeech.getSupportedVoices();
      const rawVoices = Array.isArray(result?.voices) ? result.voices : [];
      if (rawVoices.length > 0) {
        const nameCounts = new Map<string, number>();
        for (const v of rawVoices) {
          const key = `${v.name}|${v.lang}`;
          nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
        }
        const mapped: SpeechVoiceOption[] = rawVoices.map((v, idx) => {
          const key = `${v.name}|${v.lang}`;
          const dup = (nameCounts.get(key) ?? 0) > 1;
          return {
            id: v.voiceURI || `native-${idx}`,
            label: formatNativeVoiceLabel(v.name, v.lang, v.voiceURI || '', dup),
            lang: v.lang || 'de-DE',
            nativeIndex: idx,
            localService: Boolean(v.localService),
          };
        });
        return sortVoicesGermanFirst(mapped);
      }

      // Fallback to supported languages if voices list is empty on some Android ROMs
      const langRes = await TextToSpeech.getSupportedLanguages().catch(() => ({ languages: [] }));
      const langs = Array.isArray(langRes?.languages) ? langRes.languages : [];
      if (langs.length > 0) {
        const mapped: SpeechVoiceOption[] = langs.map((langTag, idx) => ({
          id: `lang-${langTag}-${idx}`,
          label: `Systemstimme (${langTag})`,
          lang: langTag,
          localService: true,
        }));
        return sortVoicesGermanFirst(mapped);
      }
    } catch {
      return [];
    }
    return [];
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }

  const webVoices = window.speechSynthesis.getVoices();
  const mapped: SpeechVoiceOption[] = webVoices.map((v, idx) => ({
    id: v.voiceURI || `${v.name}-${v.lang}-${idx}`,
    label: `${v.name} (${v.lang})`,
    lang: v.lang || 'de-DE',
    webVoice: v,
    localService: v.localService,
  }));
  return sortVoicesGermanFirst(mapped);
}

export function splitIntoSpeechChunks(text: string, maxLength = 210): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLength) return [normalized];

  const sentences = normalized.match(/[^.!?;:]+[.!?;:]*\s*/g) ?? [normalized];
  const chunks: string[] = [];
  let buffer = '';

  for (const rawPart of sentences) {
    const part = rawPart.trim();
    if (!part) continue;

    if (part.length > maxLength) {
      if (buffer) {
        chunks.push(buffer);
        buffer = '';
      }
      const words = part.split(' ');
      let wordBuf = '';
      for (const word of words) {
        if (wordBuf.length + word.length + 1 > maxLength && wordBuf) {
          chunks.push(wordBuf);
          wordBuf = word;
        } else {
          wordBuf = wordBuf ? `${wordBuf} ${word}` : word;
        }
      }
      if (wordBuf) chunks.push(wordBuf);
      continue;
    }

    if (buffer.length + part.length + 1 > maxLength && buffer) {
      chunks.push(buffer);
      buffer = part;
    } else {
      buffer = buffer ? `${buffer} ${part}` : part;
    }
  }

  if (buffer) {
    chunks.push(buffer);
  }
  return chunks;
}

function mapWebSpeechError(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
      return 'Der Browser hat die Sprachausgabe blockiert. Bitte tippen Sie erneut auf „Vorlesen starten“.';
    case 'audio-busy':
      return 'Die Audioausgabe ist momentan belegt. Bitte kurz warten und erneut starten.';
    case 'language-unavailable':
    case 'voice-unavailable':
      return 'Die gewählte Sprache oder Stimme ist auf diesem Gerät nicht installiert.';
    case 'synthesis-unavailable':
    case 'synthesis-failed':
      return 'Auf diesem Gerät oder in diesem Browser ist aktuell keine Sprachausgabe-Stimme eingerichtet.';
    case 'network':
      return 'Diese Online-Stimme benötigt eine Internetverbindung.';
    default:
      return 'Die Sprachausgabe konnte nicht gestartet werden. Bitte wählen Sie eine andere Stimme oder prüfen Sie die Geräteeinstellungen.';
  }
}

async function resolveNativeLang(preferredLang: string): Promise<string> {
  try {
    const check = await TextToSpeech.isLanguageSupported({ lang: preferredLang });
    if (check?.supported) return preferredLang;
    const shortLang = preferredLang.split('-')[0];
    if (shortLang && shortLang !== preferredLang) {
      const shortCheck = await TextToSpeech.isLanguageSupported({ lang: shortLang });
      if (shortCheck?.supported) return shortLang;
    }
    const langsRes = await TextToSpeech.getSupportedLanguages();
    const langs = Array.isArray(langsRes?.languages) ? langsRes.languages : [];
    const deLang = langs.find((l) => l.toLowerCase().startsWith('de'));
    if (deLang) return deLang;
    if (langs.length > 0) return langs[0];
  } catch {
    // Fallback to preferredLang
  }
  return preferredLang;
}

export async function speakTextChunk(options: {
  text: string;
  voice: SpeechVoiceOption | null;
  fallbackLang: string;
  rate: number;
  pitch: number;
}): Promise<void> {
  const { text, voice, fallbackLang, rate, pitch } = options;
  const safeRate = Math.min(2.0, Math.max(0.6, rate));
  const safePitch = Math.min(1.5, Math.max(0.6, pitch));

  if (isNativeSpeechPlatform()) {
    const targetLang = await resolveNativeLang(voice?.lang || fallbackLang);
    const attemptSpeak = () =>
      TextToSpeech.speak({
        text,
        lang: targetLang,
        rate: safeRate,
        pitch: safePitch,
        volume: 1.0,
        voice: typeof voice?.nativeIndex === 'number' ? voice.nativeIndex : undefined,
        category: 'playback',
        queueStrategy: 0,
      });

    try {
      await attemptSpeak();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err ?? '');
      if (/not yet initialized/i.test(message)) {
        await new Promise((r) => window.setTimeout(r, 550));
        await attemptSpeak();
      } else {
        throw new Error(
          message ||
            'Die Android-Sprachausgabe ist nicht verfügbar. Bitte prüfen Sie unter Android-Einstellungen die Text-in-Sprache-Ausgabe.'
        );
      }
    }
    return;
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    throw new Error('Sprachausgabe wird in diesem Browser nicht unterstützt.');
  }

  const synth = window.speechSynthesis;
  if (synth.paused) {
    synth.resume();
  }
  if (synth.speaking || synth.pending) {
    synth.cancel();
    // Brief pause avoids Chromium's race condition where synchronous cancel() drops the next speak()
    await new Promise((r) => window.setTimeout(r, 60));
  }

  await new Promise<void>((resolve, reject) => {
    const utterance = new SpeechSynthesisUtterance(text);
    activeWebUtterances.add(utterance);

    if (voice?.webVoice) {
      utterance.voice = voice.webVoice;
      utterance.lang = voice.webVoice.lang;
    } else {
      utterance.lang = voice?.lang || fallbackLang;
    }
    utterance.rate = safeRate;
    utterance.pitch = safePitch;
    utterance.volume = 1.0;

    let settled = false;
    const cleanup = () => {
      activeWebUtterances.delete(utterance);
    };

    utterance.onend = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    utterance.onerror = (event) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (event.error === 'canceled' || event.error === 'interrupted') {
        resolve();
        return;
      }
      reject(new Error(mapWebSpeechError(event.error)));
    };

    synth.speak(utterance);
  });
}

export async function stopSpeech(): Promise<void> {
  if (isNativeSpeechPlatform()) {
    try {
      await TextToSpeech.stop();
    } catch {
      // Ignore if not initialized
    }
    return;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    activeWebUtterances.clear();
  }
}

export async function openDeviceTtsSettings(): Promise<boolean> {
  if (!isNativeSpeechPlatform()) return false;
  try {
    await TextToSpeech.openInstall();
    return true;
  } catch {
    return false;
  }
}
