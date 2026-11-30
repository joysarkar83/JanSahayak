import express from 'express';
import { getLanguageConfig } from '../i18n/languages.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

const SARVAM_STT_LANG_MAP = {
  en: 'en-IN',
  hinglish: 'hi-IN',
  hi: 'hi-IN',
  hne: 'hi-IN',
  mr: 'mr-IN',
  bn: 'bn-IN',
  as: 'as-IN',
  gu: 'gu-IN',
  pa: 'pa-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  or: 'od-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  ur: 'ur-IN'
};

function stripDataUrlPrefix(b64) {
  const s = String(b64 || '').trim();
  const idx = s.indexOf('base64,');
  return idx !== -1 ? s.slice(idx + 7) : s;
}

async function transcribeWithSarvam(audioBuffer, lang) {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) return null;

  const model = process.env.SARVAM_STT_MODEL || 'saaras:v3';
  const languageCode = SARVAM_STT_LANG_MAP[lang] || 'unknown';

  const form = new FormData();
  form.append('file', new Blob([audioBuffer], { type: 'audio/wav' }), 'speech.wav');
  form.append('model', model);
  form.append('language_code', languageCode);
  form.append('mode', 'transcribe');

  const res = await fetch('https://api.sarvam.ai/speech-to-text', {
    method: 'POST',
    headers: {
      'api-subscription-key': apiKey
    },
    body: form
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Sarvam STT ${res.status}: ${errText}`);
  }

  const data = await res.json();
  const transcript = String(data?.transcript || '').trim();
  return transcript ? { transcript, provider: 'sarvam-stt' } : null;
}

async function transcribeWithGroqWhisper(audioBuffer, lang) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return null;

  const shortLang = lang === 'hinglish' || lang === 'hne' ? 'hi' : getLanguageConfig(lang)?.code;
  const form = new FormData();
  form.append('file', new Blob([audioBuffer], { type: 'audio/wav' }), 'speech.wav');
  form.append('model', process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo');
  if (shortLang && shortLang.length === 2) {
    form.append('language', shortLang);
  }

  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`
    },
    body: form
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq STT ${res.status}: ${errText}`);
  }

  const data = await res.json();
  const transcript = String(data?.text || '').trim();
  return transcript ? { transcript, provider: 'groq-whisper' } : null;
}

async function transcribeWithGemini(cleanBase64, lang) {
  const apiKey = process.env.LLM_API_KEY;
  const configuredModel = process.env.LLM_MODEL || 'gemini-flash-lite-latest';
  if (!apiKey || (!configuredModel.toLowerCase().startsWith('gemini') && !apiKey.startsWith('AIza'))) {
    return null;
  }

  const cfg = getLanguageConfig(lang);
  const langHint =
    lang === 'hinglish'
      ? 'Hindi/Hinglish with English nouns'
      : `${cfg.englishName} (${cfg.script} script)`;

  const callModel = async (modelName) => {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: 'audio/wav',
                  data: cleanBase64
                }
              },
              {
                text: `Transcribe ONLY actual spoken human speech from this audio verbatim in ${langHint}. Keep numbers, names, and government scheme names clear. If audio is silent, noise-only, or has no clear words, return empty string "". Never ask questions or answer the speaker. Return STRICT JSON only: {"transcript": "..."}.`
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json'
        }
      })
    });
    return res;
  };

  let res = await callModel(configuredModel);
  if (!res.ok && (res.status === 503 || res.status === 404) && configuredModel !== 'gemini-flash-lite-latest') {
    res = await callModel('gemini-flash-lite-latest');
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini STT ${res.status}: ${errText}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const cleaned = rawText.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const parsed = JSON.parse(cleaned);
  const transcript = String(parsed?.transcript || '').trim();
  return { transcript, provider: 'gemini-audio' };
}

/**
 * POST /api/voice/transcribe
 * Free multi-provider Indian-language STT (Sarvam Saaras -> Groq Whisper -> Gemini Multimodal Audio).
 */
router.post('/transcribe', requireAuth, async (req, res) => {
  try {
    const { audioBase64 = '', lang = 'hinglish' } = req.body || {};
    const cleanBase64 = stripDataUrlPrefix(audioBase64);
    if (!cleanBase64) {
      return res.status(400).json({ error: 'audioBase64 is required' });
    }

    const audioBuffer = Buffer.from(cleanBase64, 'base64');
    if (audioBuffer.length < 100) {
      return res.json({ transcript: '', provider: 'empty' });
    }

    const normLang = lang === 'other' ? 'hne' : String(lang || 'hinglish');
    const errors = [];

    if (process.env.SARVAM_API_KEY) {
      try {
        const sarvamRes = await transcribeWithSarvam(audioBuffer, normLang);
        if (sarvamRes?.transcript) {
          return res.json(sarvamRes);
        }
      } catch (err) {
        errors.push(err.message);
      }
    }

    if (process.env.GROQ_API_KEY) {
      try {
        const groqRes = await transcribeWithGroqWhisper(audioBuffer, normLang);
        if (groqRes?.transcript) {
          return res.json(groqRes);
        }
      } catch (err) {
        errors.push(err.message);
      }
    }

    if (process.env.LLM_API_KEY) {
      try {
        const geminiRes = await transcribeWithGemini(cleanBase64, normLang);
        if (geminiRes !== null) {
          return res.json(geminiRes);
        }
      } catch (err) {
        errors.push(err.message);
      }
    }

    if (errors.length > 0) {
      console.warn('STT providers failed:', errors.join(' | '));
      return res.status(502).json({ error: 'Speech transcription failed across configured providers' });
    }

    return res.status(503).json({
      error: 'No server STT key configured; use browser SpeechRecognition fallback',
      useBrowser: true
    });
  } catch (err) {
    console.error('Voice transcribe error:', err);
    return res.status(500).json({ error: err.message || 'Transcription failed' });
  }
});

/**
 * Backward-compatible /api/voice/token metadata endpoint (replaces Wispr Flow).
 */
router.post('/token', requireAuth, (req, res) => {
  const hasServerStt = Boolean(
    process.env.SARVAM_API_KEY || process.env.GROQ_API_KEY || process.env.LLM_API_KEY
  );
  return res.json({
    provider: hasServerStt ? 'free-indian-stt' : 'browser-speech-recognition',
    sttEndpoint: '/api/voice/transcribe',
    fallback: 'web-speech-api'
  });
});

export default router;
