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
