import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../utils/api.js';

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
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate (sampleRate * channels * bits/8)
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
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

export function useVoice({ language = 'hinglish', onAutoSend, onQuietTranscript }) {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [manualEditMode, setManualEditMode] = useState(false);
  const [waveform, setWaveform] = useState(() => new Array(24).fill(4));
  const [voiceError, setVoiceError] = useState('');

  const wsRef = useRef(null);
  const audioCtxRef = useRef(null);
  const streamRef = useRef(null);
  const workletRef = useRef(null);
  const analyserRef = useRef(null);
  const rafRef = useRef(null);
  const packetIndexRef = useRef(0);
  const maxRmsRef = useRef(0);
  const lastActivityRef = useRef(Date.now());
  const silenceTimerRef = useRef(null);
  const liveTranscriptRef = useRef('');
  const manualEditRef = useRef(false);
  const isListeningRef = useRef(false);
  const commitResolverRef = useRef(null);
  const flushResolverRef = useRef(null);
  const committingRef = useRef(false);

  useEffect(() => {
    liveTranscriptRef.current = liveTranscript;
  }, [liveTranscript]);

  useEffect(() => {
    manualEditRef.current = manualEditMode;
  }, [manualEditMode]);

  const stopMediaAndSocket = useCallback(() => {
    if (silenceTimerRef.current) {
      clearInterval(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (workletRef.current) {
      try {
        workletRef.current.disconnect();
      } catch {}
      workletRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {}
      wsRef.current = null;
    }
    analyserRef.current = null;
    isListeningRef.current = false;
    setIsListening(false);
    setWaveform(new Array(24).fill(4));
  }, []);

  const commitAndGetTranscript = useCallback(async () => {
    if (committingRef.current) return liveTranscriptRef.current.trim();
    committingRef.current = true;

    try {
      // Flush remaining samples in AudioWorklet as a final 1-sec packet
      if (workletRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
        await new Promise((resolve) => {
          flushResolverRef.current = resolve;
          workletRef.current.port.postMessage({ type: 'flush' });
          setTimeout(resolve, 350);
        });
      }

      let finalText = liveTranscriptRef.current.trim();

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        const waitForFinal = new Promise((resolve) => {
          commitResolverRef.current = resolve;
          setTimeout(() => resolve(liveTranscriptRef.current.trim()), 3500);
        });

        wsRef.current.send(
          JSON.stringify({
            type: 'commit',
            total_packets: packetIndexRef.current
          })
        );

        finalText = await waitForFinal;
      }

      const peakRms = maxRmsRef.current;
      stopMediaAndSocket();

      if (!finalText || (peakRms > 0 && peakRms < 0.004 && finalText.length < 2)) {
        return '';
      }
      return finalText;
    } finally {
      committingRef.current = false;
      commitResolverRef.current = null;
      flushResolverRef.current = null;
    }
  }, [stopMediaAndSocket]);

  const startListening = useCallback(async () => {
    if (isListeningRef.current) return;
    setVoiceError('');
    setManualEditMode(false);
    manualEditRef.current = false;
    packetIndexRef.current = 0;
    maxRmsRef.current = 0;
    lastActivityRef.current = Date.now();

    try {
      const tokenData = await apiRequest('/api/voice/token', { method: 'POST' });
      const { access_token, ws_url } = tokenData;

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

      const ws = new WebSocket(
        `${ws_url}?client_key=${encodeURIComponent(`Bearer ${access_token}`)}`
      );
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            languages: language === 'en' ? ['en', 'hi'] : ['hi', 'en'],
            context: { app: { type: 'other' } }
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.status === 'text' && msg.body) {
            const text = String(msg.body.text || '').trim();
            if (text) {
              setLiveTranscript(text);
              liveTranscriptRef.current = text;
              lastActivityRef.current = Date.now();
            }
            if (msg.final === true && commitResolverRef.current) {
              commitResolverRef.current(text || liveTranscriptRef.current.trim());
              commitResolverRef.current = null;
            }
          }
        } catch {
          // ignore non-JSON frames
        }
      };

      ws.onerror = () => {
        setVoiceError('Voice connection error. You can type below.');
      };

      worklet.port.onmessage = (event) => {
        const data = event.data;
        if (!data) return;

        if (data.type === 'level') {
          if (data.rms > maxRmsRef.current) maxRmsRef.current = data.rms;
          if (data.rms > 0.015) {
            lastActivityRef.current = Date.now();
          }
        } else if (data.type === 'flushed') {
          if (flushResolverRef.current) {
            flushResolverRef.current();
            flushResolverRef.current = null;
          }
        } else if (data.type === 'chunk') {
          if (data.rms > maxRmsRef.current) maxRmsRef.current = data.rms;
          if (ws.readyState === WebSocket.OPEN) {
            const base64Wav = encodeWavFromInt16(data.pcm, 16000);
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
          }
        }
      };

      isListeningRef.current = true;
      setIsListening(true);

      // Live waveform animation loop
      const dataArr = new Uint8Array(analyser.frequencyBinCount);
      const drawWaveform = () => {
        if (!analyserRef.current || !isListeningRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArr);
        const bars = [];
        const step = Math.max(1, Math.floor(dataArr.length / 24));
        for (let i = 0; i < 24; i++) {
          const val = dataArr[i * step] || 0;
          bars.push(Math.max(4, Math.round((val / 255) * 32)));
        }
        setWaveform(bars);
        rafRef.current = requestAnimationFrame(drawWaveform);
      };
      rafRef.current = requestAnimationFrame(drawWaveform);

      // 3-second silence auto-send timer (disabled if user taps text field)
      silenceTimerRef.current = setInterval(async () => {
        if (!isListeningRef.current || manualEditRef.current || committingRef.current) {
          return;
        }
        const elapsed = Date.now() - lastActivityRef.current;
        if (elapsed >= 3000) {
          const currentText = liveTranscriptRef.current.trim();
          if (currentText) {
            const committed = await commitAndGetTranscript();
            if (committed) {
              setLiveTranscript('');
              liveTranscriptRef.current = '';
              onAutoSend?.(committed);
            } else {
              onQuietTranscript?.();
            }
          } else if (packetIndexRef.current >= 3 && maxRmsRef.current < 0.01) {
            await commitAndGetTranscript();
            onQuietTranscript?.();
          }
        }
      }, 300);
    } catch (err) {
      console.error('Start voice error:', err);
      setVoiceError(err.message || 'Could not start microphone / Wispr Flow');
      stopMediaAndSocket();
    }
  }, [commitAndGetTranscript, language, onAutoSend, onQuietTranscript, stopMediaAndSocket]);

  const stopListening = useCallback(() => {
    stopMediaAndSocket();
  }, [stopMediaAndSocket]);

  const speak = useCallback(
    (text, overrideLang) => {
      return new Promise((resolve) => {
        if (!text || typeof window === 'undefined' || !window.speechSynthesis) {
          resolve();
          return;
        }
        // Pause active mic while TTS speaks so assistant voice is not captured
        if (isListeningRef.current) {
          stopMediaAndSocket();
        }
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const targetLang = (overrideLang || language) === 'en' ? 'en-IN' : 'hi-IN';
        utterance.lang = targetLang;
        utterance.rate = 0.96;

        const voices = window.speechSynthesis.getVoices();
        const matchedVoice =
          voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2)));
        if (matchedVoice) {
          utterance.voice = matchedVoice;
        }

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => {
          setIsSpeaking(false);
          resolve();
        };
        utterance.onerror = () => {
          setIsSpeaking(false);
          resolve();
        };

        window.speechSynthesis.speak(utterance);
      });
    },
    [language, stopMediaAndSocket]
  );

  useEffect(() => {
    return () => {
      stopMediaAndSocket();
      window.speechSynthesis?.cancel();
    };
  }, [stopMediaAndSocket]);

  return {
    isListening,
    isSpeaking,
    liveTranscript,
    setLiveTranscript,
    manualEditMode,
    setManualEditMode,
    waveform,
    voiceError,
    startListening,
    stopListening,
    commitAndGetTranscript,
    speak
  };
}
