import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import LanguagePicker from '../components/LanguagePicker.jsx';
import { Button, Card, DotNumber, Orb } from '../components/ui/index.js';
import { getStrings, LANGUAGES, loadLanguageBundle, useLanguageRuntime } from '../i18n/index.js';

const FALLBACK_SPEAK_WORDS = {
  en: 'Speak',
  hinglish: 'Bolein',
  hi: 'बोलें',
  mr: 'बोला',
  hne: 'बोलव',
  bn: 'বলুন',
  as: 'কওক',
  gu: 'બોલો',
  pa: 'ਬੋਲੋ',
  kn: 'ಮಾತನಾಡಿ',
  ml: 'സംസാരിക്കൂ',
  mni: 'ꯍꯥꯌꯌꯨ',
  or: 'କୁହନ୍ତୁ',
  sat: 'ᱨᱚᱲ ᱢᱮ',
  ur: 'بولیں',
  te: 'మాట్లాడండి',
  ta: 'பேசுங்கள்'
};

export default function LandingPage({ user }) {
  const [lang, setLang] = useState(
    user?.language === 'other' ? 'hne' : user?.language || 'hinglish'
  );
  const [tickerIndex, setTickerIndex] = useState(0);
  const [speakWords, setSpeakWords] = useState(FALLBACK_SPEAK_WORDS);

  const s = useLanguageRuntime(lang);
  const startTo = user ? '/chat' : '/signup';

  // Preload lightweight JSON bundles to populate hero ticker words from i18n landing.speakWord
  useEffect(() => {
    let active = true;
    Promise.all(
      LANGUAGES.map(async (item) => {
        const bundle = await loadLanguageBundle(item.code);
        return [item.code, bundle?.landing?.speakWord || FALLBACK_SPEAK_WORDS[item.code]];
      })
    ).then((entries) => {
      if (!active) return;
      setSpeakWords((prev) => ({ ...prev, ...Object.fromEntries(entries) }));
    });
    return () => {
      active = false;
    };
  }, []);

  // Cycle the "Speak" word across all languages every 2s
  useEffect(() => {
    const timer = setInterval(() => {
      setTickerIndex((i) => (i + 1) % LANGUAGES.length);
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  const currentTickerLang = LANGUAGES[tickerIndex];
  const currentSpeakWord =
    speakWords[currentTickerLang.code] ||
    getStrings(currentTickerLang.code)?.landing?.speakWord ||
    'Speak';

  const nodeLabels = [
    s.landing.nodes.scheme,
    s.landing.nodes.profile,
    s.landing.nodes.draft,
    s.landing.nodes.portal
  ];

  return (
    <div className="min-h-screen bg-bg text-ink">
      {/* Top Nav */}
      <header className="max-w-6xl mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 min-h-[48px]">
          <span className="w-8 h-8 rounded-full orb-gradient inline-flex items-center justify-center text-surface font-display text-sm uppercase">
            JS
          </span>
          <span className="font-display uppercase text-lg tracking-wide text-ink">
            {s.appName}
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-8 text-base font-medium text-muted">
          <a href="#how-it-works" className="hover:text-ink transition-colors">
            {s.nav.howItWorks}
          </a>
          <a href="#languages" className="hover:text-ink transition-colors">
            {s.nav.languages}
          </a>
        </nav>

        <div className="flex items-center gap-3">
          {!user && (
            <Link
              to="/login"
              className="min-h-[48px] inline-flex items-center px-2 text-base font-medium text-ink hover:text-muted transition-colors"
            >
              {s.nav.login}
            </Link>
          )}
          <Link to={startTo}>
            <Button variant="primary">{s.nav.start}</Button>
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 sm:px-8 pt-10 pb-20 space-y-20">
        {/* Hero */}
        <section className="text-center flex flex-col items-center">
          {/* 14-script Speak word ticker */}
          <div className="mb-3 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-surface border border-border text-sm">
            <span className="text-xs text-muted uppercase tracking-wider">
              {currentTickerLang.englishName}
            </span>
            <span className="text-border">·</span>
            <span
              key={currentTickerLang.code}
              dir={currentTickerLang.dir}
              className="font-semibold text-accent min-w-[72px] text-center"
            >
              {currentSpeakWord}
            </span>
          </div>

          <h1 className="font-display uppercase text-4xl sm:text-6xl md:text-7xl tracking-tight text-ink leading-[1.05]">
            <span key={currentTickerLang.code} dir={currentTickerLang.dir} className="block text-accent">
              {currentSpeakWord}.
            </span>
            <span className="block">FILL. DONE.</span>
          </h1>

          <p className="mt-5 max-w-xl text-base sm:text-lg text-ink/80 leading-relaxed">
            {s.landing.subline}
          </p>

          <div className="mt-14 mb-6">
            <Orb variant="hero" />
          </div>

          {/* Thin 1px connector lines with node dots */}
          <div className="w-full max-w-xl pt-4">
            <div className="h-6 w-px bg-border mx-auto" />
            <div className="h-px bg-border w-3/4 mx-auto" />
            <div className="grid grid-cols-4 gap-2">
              {nodeLabels.map((label) => (
                <div key={label} className="flex flex-col items-center">
                  <div className="h-5 w-px bg-border" />
                  <span className="w-2 h-2 rounded-full bg-ink border border-surface" />
                  <span className="mt-2 text-xs sm:text-sm font-medium text-ink">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Stat strip */}
        <section>
          <Card className="p-6 sm:p-8">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 divide-y sm:divide-y-0 sm:divide-x divide-border text-center">
              <div className="pt-2 sm:pt-0">
                <DotNumber value="10" className="text-4xl sm:text-5xl text-ink block" />
                <p className="mt-2 text-sm text-muted">{s.landing.stats.schemesLabel}</p>
              </div>
              <div className="pt-6 sm:pt-0">
                <DotNumber
                  value={String(LANGUAGES.length)}
                  className="text-4xl sm:text-5xl text-ink block"
                />
                <p className="mt-2 text-sm text-muted">{s.landing.stats.languagesLabel}</p>
              </div>
              <div className="pt-6 sm:pt-0">
                <DotNumber value="0" className="text-4xl sm:text-5xl text-ink block" />
                <p className="mt-2 text-sm text-muted">{s.landing.stats.typingLabel}</p>
              </div>
            </div>
          </Card>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="space-y-10">
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight max-w-2xl text-start">
            <span className="text-ink">{s.landing.howTitleFirst} </span>
            <span className="text-muted">{s.landing.howTitleMuted}</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {s.landing.steps.map((step, i) => (
              <Card key={step.title} className="p-6 flex flex-col justify-between text-start">
                <div>
                  <DotNumber value={`0${i + 1}`} className="text-2xl text-muted block mb-4" />
                  <h3 className="text-xl font-bold text-ink mb-2">{step.title}</h3>
                  <p className="text-base text-ink/75 leading-relaxed">{step.desc}</p>
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* Languages selector */}
        <section id="languages" className="space-y-4 border-t border-border pt-8">
          <div className="flex items-center justify-between gap-4">
            <span className="text-lg font-bold text-ink">{s.nav.languages}</span>
            <span className="text-sm text-muted">{LANGUAGES.length} languages · 14 scripts</span>
          </div>
          <LanguagePicker value={lang} onChange={setLang} uiLang={lang} />
        </section>

        {/* Footer CTA Banner with orb gradient */}
        <section>
          <div className="rounded-card orb-gradient p-8 sm:p-12 flex flex-col sm:flex-row items-center justify-between gap-6 text-surface shadow-card">
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-start">
              {s.landing.ctaText}
            </h2>
            <Link to={startTo}>
              <button
                type="button"
                className="min-h-[48px] px-6 py-3 rounded-full bg-surface text-ink font-medium text-base inline-flex items-center gap-2 hover:bg-bg transition-colors"
              >
                {s.landing.ctaBtn}
                <ArrowRight className="w-4 h-4 rtl:rotate-180" />
              </button>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
