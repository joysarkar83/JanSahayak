import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getLanguageConfig } from '../i18n/languages.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DISK_CACHE_DIR = path.resolve(__dirname, '../.cache/tts');

try {
  fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
} catch {}

// In-memory LRU cache (max 100 entries): value is { buffer, mimeType }
const MAX_MEMORY_CACHE = 100;
const memoryCache = new Map();

function getFromMemoryCache(key) {
  if (!memoryCache.has(key)) return null;
  const val = memoryCache.get(key);
  memoryCache.delete(key);
  memoryCache.set(key, val);
  return val;
}

function setInMemoryCache(key, entry) {
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  } else if (memoryCache.size >= MAX_MEMORY_CACHE) {
    const oldestKey = memoryCache.keys().next().value;
    memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, entry);
}

// Rate limiter: 60 requests / minute / user
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 60;
const userRequestsMap = new Map();

function checkRateLimit(userId) {
  const now = Date.now();
  const key = String(userId || 'anon');
  const timestamps = (userRequestsMap.get(key) || []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (timestamps.length >= RATE_LIMIT_MAX) {
    userRequestsMap.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  userRequestsMap.set(key, timestamps);
  return true;
}

const SARVAM_LANG_MAP = {
  en: 'en-IN',
  hinglish: 'hi-IN',
  hi: 'hi-IN',
  hne: 'hi-IN',
  mr: 'mr-IN',
  bn: 'bn-IN',
  gu: 'gu-IN',
  pa: 'pa-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  or: 'od-IN'
};

export function cleanTextForSpeech(raw) {
  return String(raw || '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/www\.\S+/gi, ' ')
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, ' ')
    .replace(/[*_`~#>\[\]]+/g, ' ')
    .replace(/^[\s•◦▪▫·\-–—*]+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function wrapPcmAsWav(pcmBuffer, sampleRate = 24000) {
  const header = Buffer.alloc(44);
  const dataSize = pcmBuffer.length;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // Mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcmBuffer]);
}

async function synthesizeWithSarvam(cleanText, targetLangCode, model, speaker) {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) return null;

  const sarvamRes = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: {
      'api-subscription-key': apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      text: cleanText,
      target_language_code: targetLangCode,
      model,
      speaker,
      output_audio_codec: 'mp3'
    })
  });

  if (!sarvamRes.ok) {
    const errBody = await sarvamRes.text();
    throw new Error(`Sarvam TTS ${sarvamRes.status}: ${errBody}`);
  }

  const payload = await sarvamRes.json();
  const base64Audio = payload?.audios?.[0];
  if (!base64Audio) {
    throw new Error('Sarvam TTS returned no audio data');
  }

  return {
    buffer: Buffer.from(base64Audio, 'base64'),
    mimeType: 'audio/mpeg',
    ext: 'mp3'
  };
}

function hasGeminiTtsSupport() {
  const key = process.env.LLM_API_KEY?.trim();
  if (!key || process.env.LLM_BASE_URL) return false;
  return (process.env.LLM_MODEL || '').toLowerCase().startsWith('gemini') || key.startsWith('AIza');
}

async function synthesizeWithGemini(cleanText, langConfig) {
  const apiKey = process.env.LLM_API_KEY?.trim();
  if (!hasGeminiTtsSupport()) return null;

  const models = [
    process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts',
    'gemini-2.5-flash-preview-tts'
  ];
  const voiceName = process.env.GEMINI_TTS_VOICE || 'Kore';
  const langName =
    langConfig.code === 'hinglish'
      ? 'Hindi (Devanagari with English nouns)'
      : `${langConfig.englishName} (${langConfig.script})`;

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Read the following ${langName} text aloud verbatim in a warm, respectful Indian voice, without adding extra words:\n\n${cleanText}`
                }
              ]
            }
          ],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName }
              }
            }
          }
        })
      });

      if (!res.ok) continue;

      const data = await res.json();
      const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inline?.data) continue;

      const rawBuf = Buffer.from(inline.data, 'base64');
      const mime = String(inline.mimeType || 'audio/wav').toLowerCase();

      if (mime.includes('pcm') || mime.includes('l16')) {
        const rateMatch = mime.match(/rate=(\d+)/);
        const rate = rateMatch ? Number(rateMatch[1]) : 24000;
        return { buffer: wrapPcmAsWav(rawBuf, rate), mimeType: 'audio/wav', ext: 'wav' };
      }

      return { buffer: rawBuf, mimeType: mime.includes('mpeg') ? 'audio/mpeg' : 'audio/wav', ext: 'wav' };
    } catch {
      // try next Gemini TTS model
    }
  }

  return null;
}

router.post('/', requireAuth, async (req, res) => {
  try {
    if (!checkRateLimit(req.userId)) {
      return res.status(429).json({ error: 'TTS rate limit exceeded (60 requests/min). Please wait.' });
    }

    const { text = '', lang = 'hi' } = req.body || {};
    const normalizedLang = lang === 'other' ? 'hne' : String(lang || 'hi');
    const langConfig = getLanguageConfig(normalizedLang);

    if (!langConfig || langConfig.ttsProvider !== 'sarvam') {
      return res.status(422).json({
        error: `Neural TTS is not available for language "${normalizedLang}"`,
        useBrowser: true
      });
    }

    const cleanText = cleanTextForSpeech(text).slice(0, 2500);
    if (!cleanText) {
      return res.status(400).json({ error: 'Text is empty after speech sanitization' });
    }

    const hasSarvam = Boolean(process.env.SARVAM_API_KEY?.trim());
    const hasGemini = hasGeminiTtsSupport();
    if (!hasSarvam && !hasGemini) {
      return res.status(503).json({ error: 'No server TTS key configured', useBrowser: true });
    }

    const model = process.env.SARVAM_TTS_MODEL || 'bulbul:v3';
    const speaker = (process.env.SARVAM_SPEAKER || 'priya').toLowerCase();
    const targetLangCode = SARVAM_LANG_MAP[normalizedLang] || 'hi-IN';
    const providerKey = hasSarvam ? `${model}|${speaker}` : `gemini|${process.env.GEMINI_TTS_VOICE || 'Kore'}`;

    const cacheHash = crypto
      .createHash('sha256')
      .update(`${cleanText}|${targetLangCode}|${providerKey}`)
      .digest('hex');

    // 1. Check memory LRU cache
    const memHit = getFromMemoryCache(cacheHash);
    if (memHit) {
      res.set('Content-Type', memHit.mimeType);
      res.set('X-TTS-Cache', 'memory');
      return res.send(memHit.buffer);
    }

    // 2. Check disk cache (.mp3 or .wav)
    for (const [ext, mimeType] of [
      ['mp3', 'audio/mpeg'],
      ['wav', 'audio/wav']
    ]) {
      const diskPath = path.join(DISK_CACHE_DIR, `${cacheHash}.${ext}`);
      if (fs.existsSync(diskPath)) {
        const diskBuf = fs.readFileSync(diskPath);
        setInMemoryCache(cacheHash, { buffer: diskBuf, mimeType });
        res.set('Content-Type', mimeType);
        res.set('X-TTS-Cache', 'disk');
        return res.send(diskBuf);
      }
    }

    // 3. Call Sarvam Bulbul v3 first (if key present), else Gemini Neural TTS fallback
    let synth = null;
    if (hasSarvam) {
      try {
        synth = await synthesizeWithSarvam(cleanText, targetLangCode, model, speaker);
      } catch (sarvamErr) {
        console.warn('Sarvam TTS failed, checking Gemini TTS fallback:', sarvamErr.message);
      }
    }

    if (!synth && hasGemini) {
      synth = await synthesizeWithGemini(cleanText, langConfig);
    }

    if (!synth) {
      return res.status(502).json({ error: 'TTS generation failed', useBrowser: true });
    }

    setInMemoryCache(cacheHash, { buffer: synth.buffer, mimeType: synth.mimeType });
    try {
      fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
      fs.writeFileSync(path.join(DISK_CACHE_DIR, `${cacheHash}.${synth.ext}`), synth.buffer);
    } catch (writeErr) {
      console.warn('TTS disk cache write warning:', writeErr.message);
    }

    res.set('Content-Type', synth.mimeType);
    res.set('X-TTS-Cache', 'miss');
    return res.send(synth.buffer);
  } catch (err) {
    console.error('TTS route error:', err);
    return res.status(500).json({ error: err.message || 'TTS generation failed' });
  }
});

export default router;
