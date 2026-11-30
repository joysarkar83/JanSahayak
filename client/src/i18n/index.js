import { useEffect, useState } from 'react';
import { applyLanguage } from './fontLoader.js';
import { getLanguageConfig, LANGUAGES } from './languages.js';

// Statically bundled languages (always available synchronously)
import en from './en.json';
import hi from './hi.json';
import hinglish from './hinglish.json';

const dynamicBundleCache = { en, hi, hinglish };
const listeners = new Set();

function notifyListeners() {
  for (const fn of listeners) {
    fn((v) => v + 1);
  }
}

const DYNAMIC_IMPORTERS = {
  hne: () => import('./hne.json'),
  mr: () => import('./mr.json'),
  bn: () => import('./bn.json'),
  as: () => import('./as.json'),
  gu: () => import('./gu.json'),
  pa: () => import('./pa.json'),
  kn: () => import('./kn.json'),
  ml: () => import('./ml.json'),
  mni: () => import('./mni.json'),
  or: () => import('./or.json'),
  sat: () => import('./sat.json'),
  ur: () => import('./ur.json'),
  te: () => import('./te.json'),
  ta: () => import('./ta.json')
};

/** Pre-load a language bundle asynchronously; resolves to the bundle. */
export async function loadLanguageBundle(code) {
  const normalized = code === 'other' ? 'hne' : code;
  if (dynamicBundleCache[normalized]) return dynamicBundleCache[normalized];
  const importer = DYNAMIC_IMPORTERS[normalized];
  if (!importer) return dynamicBundleCache.en;
  try {
    const mod = await importer();
    const bundle = mod.default || mod;
    dynamicBundleCache[normalized] = bundle;
    notifyListeners();
    return bundle;
  } catch {
    return dynamicBundleCache.en;
  }
}

/** React hook to load bundle + font CSS and update <html lang dir> when lang changes. */
export function useLanguageRuntime(lang) {
  const [, setTick] = useState(0);

  useEffect(() => {
    listeners.add(setTick);
    return () => listeners.delete(setTick);
  }, []);

  useEffect(() => {
    const code = lang === 'other' ? 'hne' : lang || 'hinglish';
    loadLanguageBundle(code);
    applyLanguage(code);
  }, [lang]);

  return getStrings(lang);
}

/** Synchronous getter – falls back to en if bundle not yet loaded. */
export function getStrings(code) {
  const normalized = code === 'other' ? 'hne' : code;
  return dynamicBundleCache[normalized] || dynamicBundleCache.en;
}

export function getFieldLabel(lang, fieldKey) {
  const s = getStrings(lang);
  return s.fields?.[fieldKey] || en.fields?.[fieldKey] || fieldKey.replace(/_/g, ' ');
}

export function getFieldQuestion(lang, fieldKey) {
  const s = getStrings(lang);
  return (
    s.questions?.[fieldKey] ||
    en.questions?.[fieldKey] ||
    `Kripya apna ${getFieldLabel(lang, fieldKey)} batayein.`
  );
}

export function translateMessage(lang, messageKey, params = {}) {
  const bundle = getStrings(lang);
  const parts = String(messageKey || '').split('.');

  const lookup = (obj) => {
    let cur = obj;
    for (const part of parts) {
      if (cur && typeof cur === 'object' && part in cur) {
        cur = cur[part];
      } else {
        return null;
      }
    }
    return typeof cur === 'string' ? cur : null;
  };

  const template = lookup(bundle) ?? lookup(en);
  if (typeof template !== 'string') return messageKey;

  return template.replace(/\{(\w+)\}/g, (_, k) =>
    params[k] !== undefined && params[k] !== null ? String(params[k]) : ''
  );
}

export { getLanguageConfig, LANGUAGES };
