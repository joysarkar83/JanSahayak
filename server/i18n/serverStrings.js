import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { cleanTextForSpeech } from '../routes/tts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_I18N_DIR = path.resolve(__dirname, '../../client/src/i18n');

const bundleCache = new Map();

export function loadServerBundle(lang = 'hinglish') {
  const code = lang === 'other' ? 'hne' : String(lang || 'hinglish');
  if (bundleCache.has(code)) return bundleCache.get(code);

  const tryRead = (c) => {
    try {
      const p = path.join(CLIENT_I18N_DIR, `${c}.json`);
      if (!fs.existsSync(p)) return null;
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch {
      return null;
    }
  };

  const bundle = tryRead(code) || tryRead('en') || {};
  bundleCache.set(code, bundle);
  return bundle;
}

function lookupPath(obj, dotKey) {
  const parts = String(dotKey || '').split('.');
  let cur = obj;
  for (const part of parts) {
    if (cur && typeof cur === 'object' && part in cur) {
      cur = cur[part];
    } else {
      return null;
    }
  }
  return typeof cur === 'string' ? cur : null;
}

function formatTemplate(template, params = {}) {
  return String(template || '').replace(/\{(\w+)\}/g, (_, k) =>
    params[k] !== undefined && params[k] !== null ? String(params[k]) : ''
  );
}

/**
 * Resolve fallback display and speech strings for a dialogue turn messageKey + params.
 */
export function resolveFallbackStrings(lang, messageKey, params = {}) {
  const normalized = lang === 'other' ? 'hne' : String(lang || 'hinglish');
  const bundle = loadServerBundle(normalized);
  const enBundle = loadServerBundle('en');
  const hiBundle = loadServerBundle('hi');

  // If params.nextPromptKey is provided, localize nextPrompt for nested QA/meta messages
  const resolvedParams = { ...params };
  if (params.nextPromptKey && !resolvedParams.nextPrompt) {
    const nested = lookupPath(bundle, params.nextPromptKey) ?? lookupPath(enBundle, params.nextPromptKey) ?? '';
    resolvedParams.nextPrompt = formatTemplate(nested, params.nextPromptParams || {});
  }

  const displayTpl = lookupPath(bundle, messageKey) ?? lookupPath(enBundle, messageKey) ?? messageKey;
  const display = formatTemplate(displayTpl, resolvedParams);

  // For Hinglish fallback speech, prefer Devanagari equivalent from hi/hinglish Speech keys
  let speech = display;
  if (normalized === 'hinglish') {
    const hiNextPrompt = params.nextPromptKey
      ? formatTemplate(lookupPath(hiBundle, params.nextPromptKey) ?? '', params.nextPromptParams || {})
      : '';
    const speechKey = `${messageKey}Speech`;
    const explicitSpeech = lookupPath(bundle, speechKey);
    if (explicitSpeech) {
      speech = formatTemplate(explicitSpeech, { ...resolvedParams, nextPrompt: hiNextPrompt || resolvedParams.nextPrompt });
    } else {
      const hiTpl = lookupPath(hiBundle, messageKey);
      if (hiTpl) {
        speech = formatTemplate(hiTpl, { ...resolvedParams, nextPrompt: hiNextPrompt || resolvedParams.nextPrompt });
      }
    }
  }

  return {
    display,
    speech: cleanTextForSpeech(speech)
  };
}
