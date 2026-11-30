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

// In-memory LRU cache (max 100 entries)
const MAX_MEMORY_CACHE = 100;
const memoryCache = new Map();

function getFromMemoryCache(key) {
  if (!memoryCache.has(key)) return null;
  const val = memoryCache.get(key);
  memoryCache.delete(key);
  memoryCache.set(key, val);
  return val;
}

function setInMemoryCache(key, buffer) {
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  } else if (memoryCache.size >= MAX_MEMORY_CACHE) {
    const oldestKey = memoryCache.keys().next().value;
    memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, buffer);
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

// Sarvam Bulbul v3 BCP-47 language code mapping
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
  or: 'od-IN' // Sarvam docs specify 'od-IN' for Odia
};

/**
 * Strip emojis, URLs, markdown symbols, and bullet prefixes so TTS never reads punctuation/artifacts.
 */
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
        error: `Sarvam TTS is not available for language "${normalizedLang}"`,
        useBrowser: true
      });
    }

    const cleanText = cleanTextForSpeech(text).slice(0, 2500);
    if (!cleanText) {
      return res.status(400).json({ error: 'Text is empty after speech sanitization' });
    }

    const apiKey = process.env.SARVAM_API_KEY;
    if (!apiKey) {
      return res.status(503).json({ error: 'SARVAM_API_KEY is not configured on the server' });
    }

    const model = process.env.SARVAM_TTS_MODEL || 'bulbul:v3';
    const speaker = (process.env.SARVAM_SPEAKER || 'priya').toLowerCase();
    const targetLangCode = SARVAM_LANG_MAP[normalizedLang] || 'hi-IN';

    const cacheHash = crypto
      .createHash('sha256')
      .update(`${cleanText}|${targetLangCode}|${speaker}|${model}`)
      .digest('hex');

    // 1. Check memory LRU cache
    const memHit = getFromMemoryCache(cacheHash);
    if (memHit) {
      res.set('Content-Type', 'audio/mpeg');
      res.set('X-TTS-Cache', 'memory');
      return res.send(memHit);
    }

    // 2. Check disk cache
    const diskPath = path.join(DISK_CACHE_DIR, `${cacheHash}.mp3`);
    if (fs.existsSync(diskPath)) {
      const diskBuf = fs.readFileSync(diskPath);
      setInMemoryCache(cacheHash, diskBuf);
      res.set('Content-Type', 'audio/mpeg');
      res.set('X-TTS-Cache', 'disk');
      return res.send(diskBuf);
    }

    // 3. Call Sarvam AI REST API (POST https://api.sarvam.ai/text-to-speech)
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
      console.error(`Sarvam TTS error ${sarvamRes.status}:`, errBody);
      return res.status(502).json({ error: `Sarvam TTS error (${sarvamRes.status})` });
    }

    const payload = await sarvamRes.json();
    const base64Audio = payload?.audios?.[0];
    if (!base64Audio) {
      return res.status(502).json({ error: 'Sarvam TTS returned no audio data' });
    }

    const audioBuffer = Buffer.from(base64Audio, 'base64');

    // Store in memory LRU and disk cache
    setInMemoryCache(cacheHash, audioBuffer);
    try {
      fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
      fs.writeFileSync(diskPath, audioBuffer);
    } catch (writeErr) {
      console.warn('TTS disk cache write warning:', writeErr.message);
    }

    res.set('Content-Type', 'audio/mpeg');
    res.set('X-TTS-Cache', 'miss');
    return res.send(audioBuffer);
  } catch (err) {
    console.error('TTS route error:', err);
    return res.status(500).json({ error: err.message || 'TTS generation failed' });
  }
});

export default router;
