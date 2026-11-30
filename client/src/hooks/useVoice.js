import { useCallback, useEffect, useRef, useState } from 'react';
import { getLanguageConfig } from '../i18n/languages.js';
import { apiRequest } from '../utils/api.js';

const CALIBRATION_MS = 500;
const SILENCE_AUTO_SEND_MS = 3000;
const MIN_VAD_THRESHOLD = 0.012;

function concatInt16Chunks(chunks) {
  let totalBytes = 0;
  for (const c of chunks) {
    totalBytes += c.byteLength;
  }
  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const c of chunks) {
    combined.set(new Uint8Array(c), offset);
    offset += c.byteLength;
  }
  return combined.buffer;
}

function encodeWavFromInt16(int16Buffer, sampleRate = 16000) {
  const pcmBytes = new Uint8Array(int16Buffer);
  const wavBuffer = new ArrayBuffer(44 + pcmBytes.length);
  const view = new DataView(wavBuffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmBytes.length, true);

  new Uint8Array(wavBuffer, 44).set(pcmBytes);

  let binary = '';
  const bytes = new Uint8Array(wavBuffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function useVoice({
  language = 'hinglish',
  onTranscriptReady,
  onQuietTranscript,
  onInterruptSpeech
}) {
  // Explicit voice states: 'idle' | 'listening' | 'processing' | 'speaking'
  const [voiceState, setVoiceState] = useState('idle');
  const [handsFree, setHandsFree] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [manualEditMode, setManualEditMode] = useState(false);
  const [waveform, setWaveform] = useState(() => new Array(24).fill(4));
  const [rmsLevel, setRmsLevel] = useState(0);
  const [usingBackupVoice, setUsingBackupVoice] = useState(false);
  const [voiceError, setVoiceError] = useState('');

  const voiceStateRef = useRef('idle');
  const handsFreeRef = useRef(false);
  const languageRef = useRef(language);
  const liveTranscriptRef = useRef('');
  const manualEditRef = useRef(false);
  const usingBackupRef = useRef(false);
  const pausedForTtsRef = useRef(false);

  // Persistent audio session refs (kept alive across whole chat session)
  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const workletRef = useRef(null);
  const rafRef = useRef(null);

  // Captured PCM 16kHz mono chunks for current utterance
  const utteranceChunksRef = useRef([]);
  const flushResolverRef = useRef(null);
  const committingRef = useRef(false);

  // VAD state refs
  const calibrationStartRef = useRef(0);
  const calibrationSamplesRef = useRef([]);
  const vadThresholdRef = useRef(MIN_VAD_THRESHOLD);
  const speechStartedRef = useRef(false);
  const lastSpeechTimeRef = useRef(0);
  const maxRmsRef = useRef(0);
  const vadTimerRef = useRef(null);

  // Free Browser SpeechRecognition fallback refs
  const srRef = useRef(null);
  const srTextRef = useRef('');

  const onTranscriptReadyRef = useRef(onTranscriptReady);
  const onQuietTranscriptRef = useRef(onQuietTranscript);
  const onInterruptSpeechRef = useRef(onInterruptSpeech);
  onTranscriptReadyRef.current = onTranscriptReady;
  onQuietTranscriptRef.current = onQuietTranscript;
  onInterruptSpeechRef.current = onInterruptSpeech;

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const updateVoiceState = useCallback((next) => {
    voiceStateRef.current = next;
    setVoiceState(next);
  }, []);

  const updateHandsFree = useCallback((val) => {
    handsFreeRef.current = val;
    setHandsFree(val);
  }, []);

  const stopSpeechRecognition = useCallback(() => {
    if (srRef.current) {
      try {
        srRef.current.onresult = null;
        srRef.current.onerror = null;
        srRef.current.onend = null;
        srRef.current.stop();
      } catch {}
      srRef.current = null;
    }
  }, []);

  const startSpeechRecognition = useCallback(
    ({ updateBackupChip = true } = {}) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) return false;

      stopSpeechRecognition();
      srTextRef.current = '';

      const sr = new Ctor();
      const langCfg = getLanguageConfig(languageRef.current);
      sr.lang = langCfg?.ttsCode || 'hi-IN';
      sr.interimResults = true;
      sr.continuous = true;

      sr.onresult = (event) => {
        if (pausedForTtsRef.current || manualEditRef.current) return;
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i][0]?.transcript || '';
        }
        const clean = combined.trim();
        if (clean) {
          srTextRef.current = clean;
          speechStartedRef.current = true;
          lastSpeechTimeRef.current = Date.now();
          if (updateBackupChip || !liveTranscriptRef.current) {
            liveTranscriptRef.current = clean;
            setLiveTranscript(clean);
          }
        }
      };

      sr.onerror = (e) => {
        if (e.error === 'not-allowed') {
          setVoiceError('Microphone permission denied. Please type below.');
        }
      };

      sr.onend = () => {
        if (
          usingBackupRef.current &&
          voiceStateRef.current === 'listening' &&
          !pausedForTtsRef.current &&
          !committingRef.current
        ) {
          try {
            sr.start();
          } catch {}
        }
      };

      try {
        sr.start();
        srRef.current = sr;
        return true;
      } catch {
        return false;
      }
    },
    [stopSpeechRecognition]
  );

  const switchToBackupVoice = useCallback(() => {
    usingBackupRef.current = true;
    setUsingBackupVoice(true);
    if (voiceStateRef.current === 'listening' && !pausedForTtsRef.current) {
      startSpeechRecognition({ updateBackupChip: true });
    }
  }, [startSpeechRecognition]);

  const ensureAudioPipeline = useCallback(async () => {
    if (streamRef.current && audioCtxRef.current && workletRef.current) {
      if (audioCtxRef.current.state === 'suspended') {
        await audioCtxRef.current.resume();
      }
      return;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });
    streamRef.current = stream;

    const audioCtx = new AudioContext();
    audioCtxRef.current = audioCtx;
    await audioCtx.audioWorklet.addModule('/pcm-worklet.js');

    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64;
    analyserRef.current = analyser;

    const worklet = new AudioWorkletNode(audioCtx, 'pcm-16k-processor');
    workletRef.current = worklet;

    source.connect(analyser);
    source.connect(worklet);

    worklet.port.onmessage = (event) => {
      const data = event.data;
      if (!data) return;

      if (data.type === 'flushed') {
        if (flushResolverRef.current) {
          flushResolverRef.current();
          flushResolverRef.current = null;
        }
        return;
      }

      if (pausedForTtsRef.current || voiceStateRef.current !== 'listening') {
        return;
      }

      if (data.type === 'level') {
        const rms = data.rms;
        setRmsLevel(Math.min(1, rms * 6));
        if (rms > maxRmsRef.current) maxRmsRef.current = rms;

        const now = Date.now();
        const elapsedCal = now - calibrationStartRef.current;
        if (elapsedCal < CALIBRATION_MS) {
          calibrationSamplesRef.current.push(rms);
          const avgFloor =
            calibrationSamplesRef.current.reduce((a, b) => a + b, 0) /
            calibrationSamplesRef.current.length;
          vadThresholdRef.current = Math.max(MIN_VAD_THRESHOLD, avgFloor * 3);
        } else if (rms > vadThresholdRef.current) {
          if (!speechStartedRef.current) {
            speechStartedRef.current = true;
          }
          lastSpeechTimeRef.current = now;
        }
      } else if (data.type === 'chunk') {
        if (data.rms > maxRmsRef.current) maxRmsRef.current = data.rms;
        if (!usingBackupRef.current && data.pcm) {
          utteranceChunksRef.current.push(data.pcm);
        }
      }
    };

    // Live RMS/frequency waveform loop
    const freqArr = new Uint8Array(analyser.frequencyBinCount);
    const drawWaveform = () => {
      if (!analyserRef.current) return;
      if (voiceStateRef.current === 'listening' && !pausedForTtsRef.current) {
        analyserRef.current.getByteFrequencyData(freqArr);
        const bars = [];
        const step = Math.max(1, Math.floor(freqArr.length / 24));
        for (let i = 0; i < 24; i++) {
          const val = freqArr[i * step] || 0;
          bars.push(Math.max(4, Math.round((val / 255) * 32)));
        }
        setWaveform(bars);
      } else if (voiceStateRef.current === 'speaking') {
        setWaveform((prev) =>
          prev.map((_, idx) => 8 + Math.round(Math.abs(Math.sin(Date.now() / 160 + idx * 0.5)) * 18))
        );
      } else {
        setRmsLevel(0);
        setWaveform(new Array(24).fill(4));
      }
      rafRef.current = requestAnimationFrame(drawWaveform);
    };
    rafRef.current = requestAnimationFrame(drawWaveform);
  }, []);

  const commitCurrentUtterance = useCallback(async () => {
    if (committingRef.current) return liveTranscriptRef.current.trim();
    committingRef.current = true;
    updateVoiceState('processing');

    if (vadTimerRef.current) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }

    try {
      stopSpeechRecognition();

      if (usingBackupRef.current) {
        const text = (srTextRef.current || liveTranscriptRef.current).trim();
        srTextRef.current = '';
        return text;
      }

      // Flush remaining samples in AudioWorklet
      if (workletRef.current) {
        await new Promise((resolve) => {
          flushResolverRef.current = resolve;
          workletRef.current.port.postMessage({ type: 'flush' });
          setTimeout(resolve, 350);
        });
      }

      const chunks = utteranceChunksRef.current;
      utteranceChunksRef.current = [];

      const peakRms = maxRmsRef.current;
      if (chunks.length === 0 || (peakRms > 0 && peakRms < 0.004)) {
        return srTextRef.current.trim();
      }

      const mergedPcm = concatInt16Chunks(chunks);
      const wavBase64 = encodeWavFromInt16(mergedPcm, 16000);

      try {
        const res = await apiRequest('/api/voice/transcribe', {
          method: 'POST',
          body: JSON.stringify({
            audioBase64: wavBase64,
            lang: languageRef.current
          })
        });
        const serverText = String(res?.transcript || '').trim();
        if (serverText) {
          srTextRef.current = '';
          return serverText;
        }
      } catch {
        // Silent fallback to browser SpeechRecognition result or switch to backup mode
        if (!srTextRef.current.trim()) {
          switchToBackupVoice();
        }
      }

      const fallbackText = (srTextRef.current || liveTranscriptRef.current).trim();
      srTextRef.current = '';
      return fallbackText;
    } finally {
      committingRef.current = false;
      flushResolverRef.current = null;
    }
  }, [stopSpeechRecognition, switchToBackupVoice, updateVoiceState]);

  const startUtteranceListening = useCallback(async () => {
    if (pausedForTtsRef.current || manualEditRef.current) return;

    setVoiceError('');
    calibrationStartRef.current = Date.now();
    calibrationSamplesRef.current = [];
    vadThresholdRef.current = MIN_VAD_THRESHOLD;
    speechStartedRef.current = false;
    lastSpeechTimeRef.current = 0;
    maxRmsRef.current = 0;
    utteranceChunksRef.current = [];
    srTextRef.current = '';

    if (workletRef.current) {
      workletRef.current.port.postMessage({ type: 'pause', paused: false });
      workletRef.current.port.postMessage({ type: 'reset' });
    }

    updateVoiceState('listening');

    // Run free Web Speech API live preview alongside WAV recording when available
    if (usingBackupRef.current) {
      startSpeechRecognition({ updateBackupChip: true });
    } else {
      startSpeechRecognition({ updateBackupChip: false });
    }

    try {
      await ensureAudioPipeline();
    } catch (err) {
      // Fallback gracefully if worklet fails but SpeechRecognition works
      if (!startSpeechRecognition({ updateBackupChip: true })) {
        setVoiceError(err.message || 'Microphone access failed. Please type below.');
        updateVoiceState('idle');
        return;
      }
      usingBackupRef.current = true;
      setUsingBackupVoice(true);
    }

    if (vadTimerRef.current) {
      clearInterval(vadTimerRef.current);
    }

    vadTimerRef.current = setInterval(async () => {
      if (
        voiceStateRef.current !== 'listening' ||
        manualEditRef.current ||
        pausedForTtsRef.current ||
        committingRef.current
      ) {
        return;
      }

      if (speechStartedRef.current && lastSpeechTimeRef.current > 0) {
        const silenceMs = Date.now() - lastSpeechTimeRef.current;
        if (silenceMs >= SILENCE_AUTO_SEND_MS) {
          const committed = await commitCurrentUtterance();
          if (committed) {
            liveTranscriptRef.current = '';
            setLiveTranscript('');
            await onTranscriptReadyRef.current?.(committed);
          } else {
            updateVoiceState('idle');
            onQuietTranscriptRef.current?.();
          }
        }
      }
    }, 200);
  }, [commitCurrentUtterance, ensureAudioPipeline, startSpeechRecognition, updateVoiceState]);

  const startListening = useCallback(async () => {
    if (voiceStateRef.current === 'speaking') {
      onInterruptSpeechRef.current?.();
    }
    pausedForTtsRef.current = false;
    setManualEditMode(false);
    manualEditRef.current = false;
    updateHandsFree(true);
    await startUtteranceListening();
  }, [startUtteranceListening, updateHandsFree]);

  const stopListening = useCallback(() => {
    if (vadTimerRef.current) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    stopSpeechRecognition();
    utteranceChunksRef.current = [];
    if (workletRef.current) {
      workletRef.current.port.postMessage({ type: 'pause', paused: true });
    }
    updateHandsFree(false);
    updateVoiceState('idle');
  }, [stopSpeechRecognition, updateHandsFree, updateVoiceState]);

  const toggleHandsFree = useCallback(() => {
    const next = !handsFreeRef.current;
    updateHandsFree(next);
    if (!next && voiceStateRef.current === 'listening') {
      stopListening();
    } else if (next && voiceStateRef.current === 'idle') {
      startListening();
    }
  }, [startListening, stopListening, updateHandsFree]);

  const pauseAutoSendForInput = useCallback(() => {
    manualEditRef.current = true;
    setManualEditMode(true);
    if (vadTimerRef.current) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
  }, []);

  const submitManualOrCurrent = useCallback(async () => {
    let textToSend = liveTranscriptRef.current.trim();
    if (voiceStateRef.current === 'listening') {
      const committed = await commitCurrentUtterance();
      if (committed) {
        textToSend = committed;
      }
    }
    manualEditRef.current = false;
    setManualEditMode(false);
    liveTranscriptRef.current = '';
    setLiveTranscript('');

    if (!textToSend) {
      updateVoiceState('idle');
      onQuietTranscriptRef.current?.();
      return;
    }

    updateVoiceState('processing');
    await onTranscriptReadyRef.current?.(textToSend);
  }, [commitCurrentUtterance, updateVoiceState]);

  const pauseForSpeech = useCallback(() => {
    pausedForTtsRef.current = true;
    setRmsLevel(0);
    if (workletRef.current) {
      workletRef.current.port.postMessage({ type: 'pause', paused: true });
    }
    stopSpeechRecognition();
    if (vadTimerRef.current) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    updateVoiceState('speaking');
  }, [stopSpeechRecognition, updateVoiceState]);

  const resumeAfterSpeech = useCallback(() => {
    setTimeout(() => {
      pausedForTtsRef.current = false;
      if (handsFreeRef.current && !manualEditRef.current && voiceStateRef.current !== 'listening') {
        startUtteranceListening();
      } else if (voiceStateRef.current === 'speaking') {
        updateVoiceState('idle');
      }
    }, 180);
  }, [startUtteranceListening, updateVoiceState]);

  useEffect(() => {
    return () => {
      if (vadTimerRef.current) clearInterval(vadTimerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      stopSpeechRecognition();
      if (workletRef.current) {
        try {
          workletRef.current.disconnect();
        } catch {}
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopSpeechRecognition]);

  return {
    voiceState,
    isListening: voiceState === 'listening',
    isSpeaking: voiceState === 'speaking',
    isProcessing: voiceState === 'processing',
    handsFree,
    toggleHandsFree,
    liveTranscript,
    setLiveTranscript: (val) => {
      liveTranscriptRef.current = val;
      setLiveTranscript(val);
    },
    manualEditMode,
    setManualEditMode: (val) => {
      manualEditRef.current = Boolean(val);
      setManualEditMode(Boolean(val));
    },
    pauseAutoSendForInput,
    waveform,
    rmsLevel,
    usingBackupVoice,
    voiceError,
    startListening,
    stopListening,
    submitManualOrCurrent,
    pauseForSpeech,
    resumeAfterSpeech
  };
}
