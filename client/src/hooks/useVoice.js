import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../utils/api.js';

const TOKEN_REFRESH_MS = 8 * 60 * 1000; // Refresh before 10-minute expiry
const CALIBRATION_MS = 500;
const SILENCE_AUTO_SEND_MS = 3000;
const COMMIT_TIMEOUT_MS = 6000;
const MIN_VAD_THRESHOLD = 0.012;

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

export function useVoice({ language = 'hinglish', onTranscriptReady, onQuietTranscript }) {
  // Explicit voice states: 'idle' | 'listening' | 'processing' | 'speaking'
  const [voiceState, setVoiceState] = useState('idle');
  const [handsFree, setHandsFree] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [manualEditMode, setManualEditMode] = useState(false);
  const [waveform, setWaveform] = useState(() => new Array(24).fill(4));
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

  // Wispr token cache + 8-min refresh timer
  const tokenCacheRef = useRef(null); // { access_token, ws_url, fetchedAt }
  const tokenPromiseRef = useRef(null);
  const tokenRefreshTimerRef = useRef(null);

  // Per-utterance Wispr WebSocket + buffer queue
  const wsRef = useRef(null);
  const wsReadyRef = useRef(false);
  const bufferedChunksRef = useRef([]);
  const packetIndexRef = useRef(0);
  const commitResolverRef = useRef(null);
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

  // Backup SpeechRecognition refs
  const srRef = useRef(null);
  const srTextRef = useRef('');

  // Callback refs to break circular dependencies safely
  const onTranscriptReadyRef = useRef(onTranscriptReady);
  const onQuietTranscriptRef = useRef(onQuietTranscript);
  onTranscriptReadyRef.current = onTranscriptReady;
  onQuietTranscriptRef.current = onQuietTranscript;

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

  // Fetch / refresh Wispr Flow token
  const fetchWisprToken = useCallback(async (force = false) => {
    const cached = tokenCacheRef.current;
    if (!force && cached && Date.now() - cached.fetchedAt < TOKEN_REFRESH_MS) {
      return cached;
    }
    if (tokenPromiseRef.current) {
      return tokenPromiseRef.current;
    }
    tokenPromiseRef.current = apiRequest('/api/voice/token', { method: 'POST' })
      .then((data) => {
        const entry = {
          access_token: data.access_token,
          ws_url: data.ws_url,
          fetchedAt: Date.now()
        };
        tokenCacheRef.current = entry;
        return entry;
      })
      .finally(() => {
        tokenPromiseRef.current = null;
      });
    return tokenPromiseRef.current;
  }, []);

  const scheduleTokenRefresh = useCallback(() => {
    if (tokenRefreshTimerRef.current) {
      clearInterval(tokenRefreshTimerRef.current);
    }
    tokenRefreshTimerRef.current = setInterval(() => {
      if (!usingBackupRef.current && streamRef.current) {
        fetchWisprToken(true).catch(() => {
          // Will fall back to SpeechRecognition on next utterance if refresh fails
        });
      }
    }, TOKEN_REFRESH_MS);
  }, [fetchWisprToken]);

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

  const startSpeechRecognition = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return false;

    stopSpeechRecognition();
    srTextRef.current = '';

    const sr = new Ctor();
    sr.lang = languageRef.current === 'en' ? 'en-IN' : 'hi-IN';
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
        liveTranscriptRef.current = clean;
        setLiveTranscript(clean);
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
  }, [stopSpeechRecognition]);

  const switchToBackupVoice = useCallback(() => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {}
      wsRef.current = null;
    }
    wsReadyRef.current = false;
    bufferedChunksRef.current = [];
    usingBackupRef.current = true;
    setUsingBackupVoice(true);
    if (voiceStateRef.current === 'listening' && !pausedForTtsRef.current) {
      startSpeechRecognition();
    }
  }, [startSpeechRecognition]);

  const sendAppendChunk = useCallback((ws, pcmBuffer) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const base64Wav = encodeWavFromInt16(pcmBuffer, 16000);
    ws.send(
      JSON.stringify({
        type: 'append',
        audio: base64Wav,
        position: packetIndexRef.current,
        packet_duration: 1.0,
        audio_encoding: 'wav',
        byte_encoding: 'base64'
      })
    );
    packetIndexRef.current += 1;
  }, []);

  const flushBufferedChunks = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !wsReadyRef.current) return;
    while (bufferedChunksRef.current.length > 0) {
      const pcm = bufferedChunksRef.current.shift();
      sendAppendChunk(ws, pcm);
    }
  }, [sendAppendChunk]);

  const openWisprUtteranceSocket = useCallback(async () => {
    if (usingBackupRef.current) {
      startSpeechRecognition();
      return;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {}
      wsRef.current = null;
    }

    wsReadyRef.current = false;
    packetIndexRef.current = 0;

    try {
      const { access_token, ws_url } = await fetchWisprToken(false);
      if (voiceStateRef.current !== 'listening' || pausedForTtsRef.current) {
        return;
      }

      const ws = new WebSocket(
        `${ws_url}?client_key=${encodeURIComponent(`Bearer ${access_token}`)}`
      );
      wsRef.current = ws;

      let readyTimeout = null;
      const openTimeout = setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          switchToBackupVoice();
        }
      }, 4500);

      ws.onopen = () => {
        clearTimeout(openTimeout);
        ws.send(
          JSON.stringify({
            type: 'start',
            languages: languageRef.current === 'en' ? ['en', 'hi'] : ['hi', 'en'],
            context: { app: { type: 'other' } }
          })
        );
        // Wait briefly for server auth/info ack; if none arrives within 300ms, mark ready and flush
        readyTimeout = setTimeout(() => {
          if (!wsReadyRef.current && ws.readyState === WebSocket.OPEN) {
            wsReadyRef.current = true;
            flushBufferedChunks();
          }
        }, 300);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.status === 'auth' || msg.status === 'info') {
            clearTimeout(readyTimeout);
            if (!wsReadyRef.current) {
              wsReadyRef.current = true;
              flushBufferedChunks();
            }
          } else if (msg.status === 'text' && msg.body) {
            const text = String(msg.body.text || '').trim();
            if (text) {
              liveTranscriptRef.current = text;
              setLiveTranscript(text);
            }
            if (msg.final === true && commitResolverRef.current) {
              commitResolverRef.current(text || liveTranscriptRef.current.trim());
              commitResolverRef.current = null;
            }
          } else if (msg.status === 'error') {
            switchToBackupVoice();
          }
        } catch {
          // ignore non-JSON frames
        }
      };

      ws.onerror = () => {
        clearTimeout(openTimeout);
        clearTimeout(readyTimeout);
        if (commitResolverRef.current) {
          // Fall back silently if error occurred mid-utterance
          commitResolverRef.current('');
          commitResolverRef.current = null;
        }
        switchToBackupVoice();
      };

      ws.onclose = () => {
        clearTimeout(openTimeout);
        clearTimeout(readyTimeout);
        wsReadyRef.current = false;
      };
    } catch {
      switchToBackupVoice();
    }
  }, [fetchWisprToken, flushBufferedChunks, startSpeechRecognition, switchToBackupVoice]);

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
        if (usingBackupRef.current) return;

        const ws = wsRef.current;
        if (ws && ws.readyState === WebSocket.OPEN && wsReadyRef.current) {
          sendAppendChunk(ws, data.pcm);
        } else {
          // Buffer in memory until Wispr WebSocket is OPEN & ready
          bufferedChunksRef.current.push(data.pcm);
        }
      }
    };

    // Live RMS/frequency waveform loop (runs while session is active)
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
        setWaveform(new Array(24).fill(4));
      }
      rafRef.current = requestAnimationFrame(drawWaveform);
    };
    rafRef.current = requestAnimationFrame(drawWaveform);
  }, [sendAppendChunk]);

  const commitCurrentUtterance = useCallback(async () => {
    if (committingRef.current) return liveTranscriptRef.current.trim();
    committingRef.current = true;
    updateVoiceState('processing');

    if (vadTimerRef.current) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }

    try {
      if (usingBackupRef.current) {
        stopSpeechRecognition();
        const text = (srTextRef.current || liveTranscriptRef.current).trim();
        srTextRef.current = '';
        return text;
      }

      // Flush remaining samples in AudioWorklet as a final 1-sec packet
      if (workletRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
        await new Promise((resolve) => {
          flushResolverRef.current = resolve;
          workletRef.current.port.postMessage({ type: 'flush' });
          setTimeout(resolve, 400);
        });
      }

      const ws = wsRef.current;
      let finalText = liveTranscriptRef.current.trim();

      if (ws && ws.readyState === WebSocket.OPEN) {
        if (!wsReadyRef.current) {
          wsReadyRef.current = true;
          flushBufferedChunks();
        }
        let timedOut = false;
        const waitForFinal = new Promise((resolve) => {
          commitResolverRef.current = resolve;
          setTimeout(() => {
            timedOut = true;
            resolve(liveTranscriptRef.current.trim());
          }, COMMIT_TIMEOUT_MS);
        });

        ws.send(
          JSON.stringify({
            type: 'commit',
            total_packets: packetIndexRef.current
          })
        );

        finalText = await waitForFinal;
        if (timedOut && !finalText) {
          // Timeout with no transcript -> silent fallback to SpeechRecognition for next turns
          switchToBackupVoice();
        }
      }

      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {}
        wsRef.current = null;
      }
      wsReadyRef.current = false;
      bufferedChunksRef.current = [];

      const peakRms = maxRmsRef.current;
      if (!finalText || (peakRms > 0 && peakRms < 0.004 && finalText.length < 2)) {
        return '';
      }
      return finalText;
    } finally {
      committingRef.current = false;
      commitResolverRef.current = null;
      flushResolverRef.current = null;
    }
  }, [flushBufferedChunks, stopSpeechRecognition, switchToBackupVoice, updateVoiceState]);

  const startUtteranceListening = useCallback(async () => {
    if (pausedForTtsRef.current || manualEditRef.current) return;

    setVoiceError('');
    calibrationStartRef.current = Date.now();
    calibrationSamplesRef.current = [];
    vadThresholdRef.current = MIN_VAD_THRESHOLD;
    speechStartedRef.current = false;
    lastSpeechTimeRef.current = 0;
    maxRmsRef.current = 0;
    bufferedChunksRef.current = [];

    if (workletRef.current) {
      workletRef.current.port.postMessage({ type: 'pause', paused: false });
      workletRef.current.port.postMessage({ type: 'reset' });
    }

    updateVoiceState('listening');

    // Start Wispr token + WebSocket IN PARALLEL with audio pipeline initialization
    const wsPromise = openWisprUtteranceSocket();
    try {
      await ensureAudioPipeline();
    } catch (err) {
      setVoiceError(err.message || 'Microphone access failed. Please type below.');
      updateVoiceState('idle');
      return;
    }
    await wsPromise;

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

      // Only auto-send once speech was actually detected above calibrated threshold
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
  }, [commitCurrentUtterance, ensureAudioPipeline, openWisprUtteranceSocket, updateVoiceState]);

  const startListening = useCallback(async () => {
    setManualEditMode(false);
    manualEditRef.current = false;
    updateHandsFree(true);
    scheduleTokenRefresh();
    await startUtteranceListening();
  }, [scheduleTokenRefresh, startUtteranceListening, updateHandsFree]);

  const stopListening = useCallback(() => {
    if (vadTimerRef.current) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    stopSpeechRecognition();
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {}
      wsRef.current = null;
    }
    wsReadyRef.current = false;
    bufferedChunksRef.current = [];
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

  const speak = useCallback(
    (text, overrideLang) => {
      return new Promise((resolve) => {
        if (!text || typeof window === 'undefined' || !window.speechSynthesis) {
          resolve();
          return;
        }

        // Pause audio sending while TTS speaks (never tear down MediaStream/AudioContext)
        pausedForTtsRef.current = true;
        if (workletRef.current) {
          workletRef.current.port.postMessage({ type: 'pause', paused: true });
        }
        stopSpeechRecognition();
        if (vadTimerRef.current) {
          clearInterval(vadTimerRef.current);
          vadTimerRef.current = null;
        }

        updateVoiceState('speaking');
        window.speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        const targetLang = (overrideLang || languageRef.current) === 'en' ? 'en-IN' : 'hi-IN';
        utterance.lang = targetLang;
        utterance.rate = 0.96;

        const voices = window.speechSynthesis.getVoices();
        const matchedVoice =
          voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2)));
        if (matchedVoice) {
          utterance.voice = matchedVoice;
        }

        let finished = false;
        const finishSpeak = () => {
          if (finished) return;
          finished = true;
          // Short echo-tail guard before resuming audio
          setTimeout(() => {
            pausedForTtsRef.current = false;
            if (handsFreeRef.current && !manualEditRef.current) {
              startUtteranceListening();
            } else {
              updateVoiceState('idle');
            }
            resolve();
          }, 180);
        };

        utterance.onend = finishSpeak;
        utterance.onerror = finishSpeak;
        window.speechSynthesis.speak(utterance);
      });
    },
    [startUtteranceListening, stopSpeechRecognition, updateVoiceState]
  );

  // Tear down persistent audio only on unmount
  useEffect(() => {
    return () => {
      if (tokenRefreshTimerRef.current) clearInterval(tokenRefreshTimerRef.current);
      if (vadTimerRef.current) clearInterval(vadTimerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      stopSpeechRecognition();
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {}
      }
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
      window.speechSynthesis?.cancel();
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
    usingBackupVoice,
    voiceError,
    startListening,
    stopListening,
    submitManualOrCurrent,
    speak
  };
}
