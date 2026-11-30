import { useMemo, useRef, useState } from 'react';
import { ChevronDown, Globe, Search } from 'lucide-react';
import { getStrings, LANGUAGES } from '../i18n/index.js';

const SCRIPT_ORDER = [
  'Latin',
  'Devanagari',
  'Bengali-Assamese',
  'Gujarati',
  'Gurmukhi',
  'Kannada',
  'Malayalam',
  'Meitei',
  'Odia',
  'Ol Chiki',
  'Perso-Arabic',
  'Telugu',
  'Tamil'
];

const SCRIPT_GLYPH = {
  Latin: 'Aa',
  Devanagari: 'अ',
  'Bengali-Assamese': 'অ',
  Gujarati: 'અ',
  Gurmukhi: 'ਅ',
  Kannada: 'ಅ',
  Malayalam: 'അ',
  Meitei: 'ꯃ',
  Odia: 'ଅ',
  'Ol Chiki': 'ᱚ',
  'Perso-Arabic': 'ا',
  Telugu: 'అ',
  Tamil: 'அ'
};

function groupByScript(langs) {
  const groups = {};
  for (const lang of langs) {
    if (!groups[lang.script]) groups[lang.script] = [];
    groups[lang.script].push(lang);
  }
  return SCRIPT_ORDER.filter((s) => groups[s]).map((s) => ({ script: s, langs: groups[s] }));
}

export default function LanguagePicker({ value, onChange, uiLang = 'en', compact = false }) {
  const s = getStrings(uiLang);
  const pk = s.languagePicker || {};

  const normalizedValue = value === 'other' ? 'hne' : value || 'hinglish';
  const [open, setOpen] = useState(!compact);
  const [query, setQuery] = useState('');
  const searchRef = useRef(null);

  const filtered = useMemo(() => {
    if (!query.trim()) return LANGUAGES;
    const q = query.toLowerCase();
    return LANGUAGES.filter(
      (l) =>
        l.code.includes(q) ||
        l.englishName.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.script.toLowerCase().includes(q)
    );
  }, [query]);

  const groups = useMemo(() => groupByScript(filtered), [filtered]);
  const current = LANGUAGES.find((l) => l.code === normalizedValue) || LANGUAGES[1];

  const handleSelect = (code) => {
    onChange?.(code);
    if (compact) setOpen(false);
    setQuery('');
  };

  const gridBody = (
    <div
      className={
        compact
          ? 'absolute z-50 top-full end-0 mt-2 w-80 sm:w-96 bg-surface border border-border rounded-card shadow-card overflow-hidden'
          : 'w-full bg-surface border border-border rounded-card overflow-hidden'
      }
    >
      <div className="p-3 border-b border-border flex items-center gap-2">
        <Search className="w-4 h-4 text-muted shrink-0" />
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={pk.search || 'Search languages...'}
          className="w-full px-2 py-1.5 bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none text-start"
          autoComplete="off"
        />
      </div>

      <div
        className={
          compact
            ? 'max-h-80 overflow-y-auto'
            : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 p-3'
        }
      >
        {groups.length === 0 && (
          <p className={`p-4 text-sm text-muted text-center ${compact ? '' : 'col-span-full'}`}>
            {pk.noResults || 'No languages found'}
          </p>
        )}
        {groups.map(({ script, langs: groupLangs }) => (
          <div
            key={script}
            className={
              compact
                ? 'p-3 border-b border-border last:border-0'
                : 'p-2.5 rounded-[16px] border border-border/80 bg-bg/35'
            }
          >
            <p className="text-[11px] font-semibold text-muted uppercase tracking-wider mb-2 ps-1 text-start">
              {script}
            </p>
            <div className={compact ? 'grid grid-cols-2 sm:grid-cols-3 gap-2' : 'grid grid-cols-1 gap-1.5'}>
              {groupLangs.map((lang) => {
                const isActive = lang.code === normalizedValue;
                const glyph = SCRIPT_GLYPH[lang.script] || lang.nativeName.charAt(0);
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => handleSelect(lang.code)}
                    dir={lang.dir}
                    className={`min-h-[48px] flex items-center gap-2.5 px-2.5 py-1.5 rounded-[12px] border text-start transition-colors ${
                      isActive
                        ? 'border-ink bg-ink text-bg'
                        : 'border-border bg-surface/70 text-ink hover:border-ink/40 hover:bg-bg'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-[9px] flex items-center justify-center text-sm font-bold shrink-0 ${
                        isActive ? 'bg-bg/15 text-bg' : 'bg-surface border border-border text-ink'
                      }`}
                      aria-hidden="true"
                    >
                      {glyph}
                    </span>
                    <span className="min-w-0 flex flex-col">
                      <span className="text-xs sm:text-sm font-semibold leading-tight truncate">
                        {lang.nativeName}
                      </span>
                      <span className={`text-[10px] truncate ${isActive ? 'text-bg/75' : 'text-muted'}`}>
                        {lang.englishName}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  if (!compact) return gridBody;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) setTimeout(() => searchRef.current?.focus(), 50);
          else setQuery('');
        }}
        className={`min-h-[40px] px-3.5 py-1.5 rounded-full border text-sm font-medium inline-flex items-center gap-2 transition-colors ${
          open
            ? 'border-ink bg-ink text-bg'
            : 'border-border bg-bg/70 text-ink hover:border-ink/40'
        }`}
        aria-expanded={open}
        aria-label={pk.title || 'Choose your language'}
      >
        <Globe className="w-4 h-4 opacity-75" />
        <span>{current.nativeName}</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => {
              setOpen(false);
              setQuery('');
            }}
          />
          {gridBody}
        </>
      )}
    </div>
  );
}
