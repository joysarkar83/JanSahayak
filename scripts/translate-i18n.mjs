#!/usr/bin/env node
/**
 * scripts/translate-i18n.mjs
 *
 * Reads client/src/i18n/en.json and translates every string into each missing
 * language in its native script using the backend LLM (server/services/llm.js).
 *
 * Usage: node scripts/translate-i18n.mjs [--force]
 *
 * NOTE: Generated files are machine-translated and require native speaker review.
 */

import { existsSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { LANGUAGES } from '../client/src/i18n/languages.js';
import { callLLMJson } from '../server/services/llm.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const I18N_DIR = path.join(ROOT, 'client', 'src', 'i18n');

const FORCE = process.argv.includes('--force');
const HAND_WRITTEN = new Set(['en', 'hi', 'hinglish']);

const UNTRANSLATABLE_TERMS = [
  'JanSahayak',
  'PM-KISAN',
  'PMAY-G',
  'Ayushman Bharat',
  'PM-JAY',
  'Sukanya Samriddhi',
  'Mahtari Vandan',
  'PM Mudra',
  'Post-Matric Scholarship',
  'PM Ujjwala',
  'Atal Pension',
  'PM Vishwakarma',
  'CSC',
  'IFSC',
  'Aadhaar'
];

function loadEnvFile(envPath) {
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function extractPlaceholders(str) {
  return new Set(String(str).match(/\{(\w+)\}/g) || []);
}

function validateParity(source, translated, prefix = '') {
  const errors = [];
  if (typeof source !== typeof translated) {
    errors.push(`Type mismatch at "${prefix || 'root'}": expected ${typeof source}, got ${typeof translated}`);
    return errors;
  }
  if (typeof source === 'string') {
    const srcPH = extractPlaceholders(source);
    const trPH = extractPlaceholders(translated);
    for (const ph of srcPH) {
      if (!trPH.has(ph)) errors.push(`Missing placeholder ${ph} at "${prefix}"`);
    }
    for (const ph of trPH) {
      if (!srcPH.has(ph)) errors.push(`Unexpected placeholder ${ph} at "${prefix}"`);
    }
    return errors;
  }
  if (Array.isArray(source)) {
    if (!Array.isArray(translated) || translated.length !== source.length) {
      errors.push(`Array length mismatch at "${prefix}": expected ${source.length}, got ${translated?.length}`);
      return errors;
    }
    for (let i = 0; i < source.length; i++) {
      errors.push(...validateParity(source[i], translated[i], `${prefix}[${i}]`));
    }
    return errors;
  }
  if (source && typeof source === 'object') {
    const srcKeys = Object.keys(source);
    const trKeys = Object.keys(translated || {}).filter((k) => k !== '_note');
    for (const k of srcKeys) {
      if (!(k in (translated || {}))) {
        errors.push(`Missing key "${prefix ? `${prefix}.` : ''}${k}"`);
      } else {
        errors.push(...validateParity(source[k], translated[k], prefix ? `${prefix}.${k}` : k));
      }
    }
    for (const k of trKeys) {
      if (!(k in source)) {
        errors.push(`Extra unknown key "${prefix ? `${prefix}.` : ''}${k}"`);
      }
    }
  }
  return errors;
}

function repairParity(source, translated) {
  if (typeof source === 'string') {
    return typeof translated === 'string' && translated.trim() ? translated : source;
  }
  if (Array.isArray(source)) {
    return source.map((item, i) => repairParity(item, Array.isArray(translated) ? translated[i] : undefined));
  }
  if (source && typeof source === 'object') {
    const out = {};
    for (const k of Object.keys(source)) {
      out[k] = repairParity(source[k], translated && typeof translated === 'object' ? translated[k] : undefined);
    }
    return out;
  }
  return source;
}

async function callWithRetry(fn, label, maxRetries = 4) {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      attempt += 1;
      const msg = String(err?.message || '');
      const isRetryable =
        msg.includes('429') ||
        msg.includes('503') ||
        msg.includes('502') ||
        msg.includes('JSON') ||
        msg.includes('Unterminated') ||
        msg.includes('fetch');
      if (!isRetryable || attempt > maxRetries) {
        throw err;
      }
      const retryMatch = msg.match(/retry in (\d+(?:\.\d+)?)s/i);
      const waitMs = retryMatch
        ? Math.ceil(Number(retryMatch[1]) * 1000) + 1500
        : Math.min(60000, 12000 * attempt);
      console.log(`  ⏳ Retry ${attempt}/${maxRetries} for ${label} after ${Math.round(waitMs / 1000)}s...`);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
}

async function translateBundle(enBundle, lang) {
  const systemPrompt = `You are a professional localization translator for JanSahayak, an Indian citizen government scheme assistant.
Translate ALL string values in the provided JSON into ${lang.englishName} (${lang.nativeName}) written strictly in the ${lang.script} script.

STRICT RULES:
1. Preserve EVERY JSON key and nesting structure identically.
2. Preserve EVERY {placeholder} token unchanged (e.g., {filled}, {total}, {value}).
3. Keep these terms UNTRANSLATED (in English/Latin exactly as written): ${UNTRANSLATABLE_TERMS.join(', ')}.
4. Keep "JanSahayak" untranslated everywhere.
5. Keep "landing.headline" impactful and concise, and translate "landing.speakWord" as the single imperative word for "Speak" in ${lang.englishName} (${lang.script} script).
6. For any Hinglish phrases in the source (such as "Aap kis yojana..." or "Awaaz saaf nahi aayi..."), translate their full meaning naturally into polite ${lang.englishName} in ${lang.script} script.
7. Return ONLY a single valid JSON object matching the input schema. Do not wrap in markdown or add extra commentary.`;

  const userPrompt = JSON.stringify(enBundle);
  const raw = await callWithRetry(() => callLLMJson({ systemPrompt, userPrompt }), lang.code);
  return repairParity(enBundle, raw);
}

async function main() {
  loadEnvFile(path.join(ROOT, '.env'));

  if (!process.env.LLM_API_KEY) {
    console.error('Error: LLM_API_KEY is not configured in environment or .env');
    process.exit(1);
  }

  const enPath = path.join(I18N_DIR, 'en.json');
  const enBundle = JSON.parse(readFileSync(enPath, 'utf8'));

  const targets = LANGUAGES.filter((l) => !HAND_WRITTEN.has(l.code));

  let failed = 0;
  for (let idx = 0; idx < targets.length; idx++) {
    const lang = targets[idx];
    const outPath = path.join(I18N_DIR, `${lang.code}.json`);
    if (existsSync(outPath) && !FORCE) {
      console.log(`SKIP ${lang.code} (${lang.englishName}) - already exists`);
      continue;
    }

    console.log(`Translating -> ${lang.code} (${lang.englishName} / ${lang.script})...`);
    try {
      const translated = await translateBundle(enBundle, lang);
      const parityErrors = validateParity(enBundle, translated);
      if (parityErrors.length > 0) {
        console.warn(`Parity warnings for ${lang.code}:`);
        for (const err of parityErrors) console.warn(`  - ${err}`);
      }
      const output = {
        _note: `Machine-translated into ${lang.englishName} (${lang.script} script). Needs native speaker review.`,
        ...translated
      };
      writeFileSync(outPath, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
      console.log(`OK   ${lang.code}.json (${parityErrors.length} parity issues)`);
    } catch (err) {
      failed += 1;
      console.error(`FAIL ${lang.code}: ${err.message}`);
    }

    if (idx < targets.length - 1) {
      // Polite spacing between requests; 429 retryDelay handles stricter tiers automatically
      await new Promise((r) => setTimeout(r, 4000));
    }
  }

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main();
