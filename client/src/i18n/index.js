import hi from './hi.json';
import hinglish from './hinglish.json';
import en from './en.json';
import other from './other.json';

const BUNDLES = { hi, hinglish, en, other };

export function getStrings(lang) {
  return BUNDLES[lang] || BUNDLES.hinglish;
}

export function getFieldLabel(lang, fieldKey) {
  const s = getStrings(lang);
  return s.fields?.[fieldKey] || fieldKey.replace(/_/g, ' ');
}

export function getFieldQuestion(lang, fieldKey) {
  const s = getStrings(lang);
  return s.questions?.[fieldKey] || `Kripya apna ${getFieldLabel(lang, fieldKey)} batayein.`;
}

export function translateMessage(lang, messageKey, params = {}) {
  const bundle = getStrings(lang);
  const parts = String(messageKey || '').split('.');
  let cur = bundle;
  for (const part of parts) {
    if (cur && typeof cur === 'object' && part in cur) {
      cur = cur[part];
    } else {
      cur = null;
      break;
    }
  }
  if (typeof cur !== 'string') {
    return messageKey;
  }
  return cur.replace(/\{(\w+)\}/g, (_, k) =>
    params[k] !== undefined && params[k] !== null ? String(params[k]) : ''
  );
}
