import { useCallback, useEffect, useRef, useState } from 'react';
import { getLanguageConfig } from '../i18n/languages.js';
import { fetchTtsAudio } from '../utils/api.js';

const MAX_SENTENCE_CHARS = 220;

/**
 * Remove emojis, URLs, markdown punctuation, and bullet symbols before TTS.
 */
export function cleanSpeechText(raw) {
  return String(raw || '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/www\.\S+/gi, ' ')
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, ' ')
    .replace(/[*_`~#>\[\]]+/g, ' ')
    .replace(/^[\s•◦▪▫·\-–—*]+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Split cleaned speech text into sentences <= maxLen chars.
 */
export function splitIntoSentences(text, maxLen = MAX_SENTENCE_CHARS) {
  const clean = cleanSpeechText(text);
  if (!clean) return [];

  const rawSentences = clean
    .split(/(?<=[।.!?؟\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks = [];
  for (const sentence of rawSentences) {
    if (sentence.length <= maxLen) {
      chunks.push(sentence);
      continue;
    }
    const clauses = sentence.split(/(?<=[,;،])\s+/);
    let current = '';
    for (const clause of clauses) {
      if (clause.length > maxLen) {
        if (current) {
          chunks.push(current.trim());
          current = '';
        }
        const words = clause.split(/\s+/);
        let part = '';
        for (const w of words) {
          if ((part ? `${part} ${w}` : w).length > maxLen) {
            if (part) chunks.push(part);
            part = w.slice(0, maxLen);
          } else {
            part = part ? `${part} ${w}` : w;
          }
        }
        if (part) chunks.push(part);
      } else if ((current ? `${current} ${clause}` : clause).length > maxLen) {
        if (current) chunks.push(current.trim());
        current = clause;
      } else {
        current = current ? `${current} ${clause}` : clause;
      }
    }
    if (current.trim()) chunks.push(current.trim());
  }

  return chunks;
}

function findExactBrowserVoice(langCode) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const cfg = getLanguageConfig(langCode);
  const rawShort = (langCode === 'other' ? 'hne' : langCode).toLowerCase();
  const short = rawShort === 'hinglish' || rawShort === 'hne' ? 'hi' : rawShort;
  const bcp = (cfg?.ttsCode || '').toLowerCase();

  return (
    voices.find((v) => v.lang?.toLowerCase() === bcp) ||
    voices.find((v) => v.lang?.toLowerCase().split(/[-_]/)[0] === short) ||
    null
  );
}

export function useSpeech({ language = 'hinglish', onSpeechStart, onSpeechEnd } = {}) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [outputLevel, setOutputLevel] = useState(0);
  const [voiceUnavailable, setVoiceUnavailable] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const languageRef = useRef(language);
  languageRef.current = language;

  const onSpeechStartRef = useRef(onSpeechStart);
  const onSpeechEndRef = useRef(onSpeechEnd);
  onSpeechStartRef.current = onSpeechStart;
  onSpeechEndRef.current = onSpeechEnd;

  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const activeSourceRef = useRef(null);
  const activeUtteranceRef = useRef(null);
  const abortControllerRef = useRef(null);
  const rafRef = useRef(null);
  const sessionNonceRef = useRef(0);
  const browserWaveTimerRef = useRef(null);
  const pendingAutoplayRef = useRef(null);

  const refreshVoiceAvailability = useCallback(() => {
    const cfg = getLanguageConfig(languageRef.current);
    if (cfg.ttsProvider === 'sarvam') {
      setVoiceUnavailable(false);
    } else if (cfg.ttsProvider === 'browser') {
      const matched = findExactBrowserVoice(cfg.code);
      setVoiceUnavailable(!matched);
    } else {
      setVoiceUnavailable(true);
    }
  }, []);

  useEffect(() => {
    refreshVoiceAvailability();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoiceAvailability);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoiceAvailability);
      };
    }
  }, [language, refreshVoiceAvailability]);

  // Unlock AudioContext on first user interaction anywhere in the window
  useEffect(() => {
    const unlock = () => {
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().then(() => {
          setAutoplayBlocked(false);
        }).catch(() => {});
      } else if (autoplayBlocked) {
        setAutoplayBlocked(false);
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [autoplayBlocked]);

  const stopMeter = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (browserWaveTimerRef.current) {
      clearInterval(browserWaveTimerRef.current);
      browserWaveTimerRef.current = null;
    }
    setOutputLevel(0);
  }, []);

  const ensureAudioNodes = useCallback(async () => {
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
    }
    if (audioCtxRef.current.state === 'suspended') {
      await Promise.race([
        audioCtxRef.current.resume().catch(() => {}),
        new Promise((r) => setTimeout(r, 250))
      ]);
    }
    return {
      ctx: audioCtxRef.current,
      analyser: analyserRef.current,
      unlocked: audioCtxRef.current.state === 'running'
    };
  }, []);

  const startAnalyserMeter = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.fftSize);
    const tick = () => {
      if (!analyserRef.current) return;
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const norm = (data[i] - 128) / 128;
        sum += norm * norm;
      }
      const rms = Math.sqrt(sum / data.length);
      setOutputLevel(Math.min(1, rms * 3.5));
      rafRef.current = requestAnimationFrame(tick);
    };
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const stop = useCallback(
    ({ notifyEnd = true } = {}) => {
      sessionNonceRef.current += 1;
      if (abortControllerRef.current) {
        try {
          abortControllerRef.current.abort();
        } catch {}
        abortControllerRef.current = null;
      }
      if (activeSourceRef.current) {
        try {
          activeSourceRef.current.onended = null;
          activeSourceRef.current.stop();
          activeSourceRef.current.disconnect();
        } catch {}
        activeSourceRef.current = null;
      }
      activeUtteranceRef.current = null;
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
      stopMeter();
      setIsSpeaking(false);
      if (notifyEnd) {
        onSpeechEndRef.current?.();
      }
    },
    [stopMeter]
  );

  const speakViaBrowser = useCallback(
    (sentences, langCode, nonce) =>
      new Promise((resolve) => {
        const matchedVoice = findExactBrowserVoice(langCode);
        if (!matchedVoice) {
          resolve(false);
          return;
        }
        window.speechSynthesis.cancel();

        let idx = 0;
        browserWaveTimerRef.current = setInterval(() => {
          setOutputLevel(0.25 + Math.abs(Math.sin(Date.now() / 140)) * 0.45);
        }, 60);

        const next = () => {
          if (nonce !== sessionNonceRef.current || idx >= sentences.length) {
            activeUtteranceRef.current = null;
            stopMeter();
            resolve(true);
            return;
          }
          const sentence = sentences[idx];
          const utt = new SpeechSynthesisUtterance(sentence);
          utt.voice = matchedVoice;
          utt.lang = matchedVoice.lang;
          utt.rate = 0.96;
          activeUtteranceRef.current = utt;

          let settled = false;
          const finishSentence = () => {
            if (settled) return;
            settled = true;
            clearTimeout(safetyTimer);
            idx += 1;
            next();
          };

          const safetyTimer = setTimeout(
            finishSentence,
            Math.max(4500, sentence.length * 145)
          );
          utt.onend = finishSentence;
          utt.onerror = finishSentence;

          setTimeout(() => {
            if (nonce === sessionNonceRef.current) {
              window.speechSynthesis.speak(utt);
            } else {
              clearTimeout(safetyTimer);
              resolve(true);
            }
          }, 35);
        };
        next();
      }),
    [stopMeter]
  );

  const speak = useCallback(
    async (rawText, overrideLang) => {
      const targetLang = overrideLang || languageRef.current || 'hinglish';
      const normalizedLang = targetLang === 'other' ? 'hne' : targetLang;
      const cfg = getLanguageConfig(normalizedLang);

      stop({ notifyEnd: false });
      const nonce = sessionNonceRef.current;

      const sentences = splitIntoSentences(rawText, MAX_SENTENCE_CHARS);
      if (sentences.length === 0) {
        onSpeechEndRef.current?.();
        return;
      }

      if (cfg.ttsProvider === 'browser' || cfg.ttsProvider === 'none') {
        const matchedVoice = cfg.ttsProvider === 'browser' ? findExactBrowserVoice(cfg.code) : null;
        if (!matchedVoice) {
          setVoiceUnavailable(true);
          setIsSpeaking(false);
          onSpeechEndRef.current?.();
          return;
        }
        setVoiceUnavailable(false);
        setIsSpeaking(true);
        onSpeechStartRef.current?.();
        await speakViaBrowser(sentences, cfg.code, nonce);
        if (nonce === sessionNonceRef.current) {
          setIsSpeaking(false);
          onSpeechEndRef.current?.();
        }
        return;
      }

      // Check WebAudio unlock first so a suspended AudioContext never deadlocks
      const { ctx, analyser, unlocked } = await ensureAudioNodes();
      if (!unlocked) {
        pendingAutoplayRef.current = { text: rawText, lang: normalizedLang };
        setAutoplayBlocked(true);
        setIsSpeaking(false);
        onSpeechEndRef.current?.();
        return;
      }

      setAutoplayBlocked(false);
      pendingAutoplayRef.current = null;
      setVoiceUnavailable(false);
      setIsSpeaking(true);
      onSpeechStartRef.current?.();

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const fetchDecoded = async (sentence) => {
          const buf = await fetchTtsAudio(sentence, normalizedLang, controller.signal);
          if (nonce !== sessionNonceRef.current) return null;
          return ctx.decodeAudioData(buf);
        };

        let nextPromise = fetchDecoded(sentences[0]);
        startAnalyserMeter();

        for (let i = 0; i < sentences.length; i++) {
          if (nonce !== sessionNonceRef.current) break;

          const audioBuffer = await nextPromise;
          if (nonce !== sessionNonceRef.current) break;

          nextPromise = i + 1 < sentences.length ? fetchDecoded(sentences[i + 1]) : null;

          if (!audioBuffer) continue;

          await new Promise((resolve) => {
            if (nonce !== sessionNonceRef.current) {
              resolve();
              return;
            }
            const source = ctx.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(analyser);
            activeSourceRef.current = source;

            let finished = false;
            const done = () => {
              if (finished) return;
              finished = true;
              clearTimeout(guardTimer);
              if (activeSourceRef.current === source) {
                activeSourceRef.current = null;
              }
              resolve();
            };

            const guardTimer = setTimeout(
              done,
              Math.max(1500, Math.ceil((audioBuffer.duration || 3) * 1000) + 1500)
            );
            source.onended = done;
            source.start(0);
          });
        }
      } catch (err) {
        if (err?.name !== 'AbortError' && nonce === sessionNonceRef.current) {
          console.warn('Server TTS failed, trying exact-language browser fallback:', err?.message || err);
          const spokeViaBrowser = await speakViaBrowser(sentences, normalizedLang, nonce);
          if (!spokeViaBrowser && !findExactBrowserVoice(normalizedLang)) {
            setVoiceUnavailable(true);
          }
        }
      } finally {
        if (nonce === sessionNonceRef.current) {
          stopMeter();
          setIsSpeaking(false);
          onSpeechEndRef.current?.();
        }
      }
    },
    [ensureAudioNodes, speakViaBrowser, startAnalyserMeter, stop, stopMeter]
  );

  const unlockAndPlayPending = useCallback(async () => {
    try {
      await ensureAudioNodes();
      setAutoplayBlocked(false);
      if (pendingAutoplayRef.current) {
        const { text, lang } = pendingAutoplayRef.current;
        pendingAutoplayRef.current = null;
        await speak(text, lang);
      }
    } catch {}
  }, [ensureAudioNodes, speak]);

  useEffect(() => {
    return () => {
      stop({ notifyEnd: false });
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
        analyserRef.current = null;
      }
    };
  }, [stop]);

  return {
    isSpeaking,
    outputLevel,
    voiceUnavailable,
    autoplayBlocked,
    unlockAndPlayPending,
    speak,
    stop
  };
}
