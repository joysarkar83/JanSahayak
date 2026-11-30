import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { animate, motion, useInView, useMotionValueEvent, useScroll } from 'framer-motion';
import LanguagePicker from '../components/LanguagePicker.jsx';
import { Button, Card, DotNumber, MagneticButton, Orb } from '../components/ui/index.js';
import { use3DCapable } from '../hooks/use3DCapable.js';
import { getStrings, LANGUAGES, loadLanguageBundle, useLanguageRuntime } from '../i18n/index.js';

const LandingCanvas = lazy(() => import('../components/3d/LandingCanvas.jsx'));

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

function CountUpStat({ value, className = '' }) {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, amount: 0.4 });
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    if (!isInView || target === 0) {
      setDisplay(target);
      return;
    }
    const controls = animate(0, target, {
      duration: 0.9,
      ease: 'easeOut',
      onUpdate: (latest) => setDisplay(Math.round(latest))
    });
    return () => controls.stop();
  }, [isInView, target]);

  return (
    <span ref={ref}>
      <DotNumber value={String(display)} className={className} />
    </span>
  );
}

function TiltStepCard({ step, index, active }) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMove = (e) => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Math.max(-8, Math.min(8, -py * 16)),
      ry: Math.max(-8, Math.min(8, px * 16))
    });
  };

  return (
    <div style={{ perspective: '1000px' }}>
      <motion.div
        onPointerMove={handleMove}
        onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
        animate={{ rotateX: tilt.rx, rotateY: tilt.ry, y: active ? -4 : 0 }}
        transition={{ type: 'spring', stiffness: 280, damping: 24 }}
        style={{ transformStyle: 'preserve-3d' }}
      >
        <Card
          className={`p-6 flex flex-col justify-between text-start transition-colors ${
            active ? 'border-ink shadow-lg' : ''
          }`}
        >
          <div>
            <DotNumber value={`0${index + 1}`} className="text-2xl text-muted block mb-4" />
            <h3 className="text-xl font-bold text-ink mb-2">{step.title}</h3>
            <p className="text-base text-ink/75 leading-relaxed">{step.desc}</p>
          </div>
        </Card>
      </motion.div>
    </div>
  );
}

export default function LandingPage({ user }) {
  const [lang, setLang] = useState(
    user?.language === 'other' ? 'hne' : user?.language || 'hinglish'
  );
  const [tickerIndex, setTickerIndex] = useState(0);
  const [speakWords, setSpeakWords] = useState(FALLBACK_SPEAK_WORDS);
  const [activeStep, setActiveStep] = useState(0);

  const s = useLanguageRuntime(lang);
  const { is3DCapable } = use3DCapable();
  const startTo = user ? '/chat' : '/signup';

  const scrollRegionRef = useRef(null);
  const scrollProgressRef = useRef(0);
  const { scrollYProgress } = useScroll({
    target: scrollRegionRef,
    offset: ['start start', 'end end']
  });

  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    scrollProgressRef.current = v;
    const stepIdx = Math.min(3, Math.max(0, Math.floor(v * 4)));
    setActiveStep(stepIdx);
  });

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

  const headlineTrailingWords = ['FILL.', 'DONE.'];

  return (
    <div className="min-h-screen bg-bg text-ink">
      {/* Top Nav */}
      <header className="max-w-6xl mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-4 relative z-20">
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
          <MagneticButton>
            <Link to={startTo}>
              <Button variant="primary">{s.nav.start}</Button>
            </Link>
          </MagneticButton>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 sm:px-8 pt-6 pb-20 space-y-20">
        {/* Scroll-linked Hero + How it Works container sharing ONE Canvas */}
        <div ref={scrollRegionRef} className="space-y-20">
          {/* Hero */}
          <section className="relative text-center flex flex-col items-center pt-4">
            {/* 14-script Speak word ticker */}
            <div className="mb-3 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-surface border border-border text-sm relative z-10">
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

            <h1 className="font-display uppercase text-4xl sm:text-6xl md:text-7xl tracking-tight text-ink leading-[1.05] relative z-10">
              <motion.span
                key={currentTickerLang.code}
                dir={currentTickerLang.dir}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="block text-accent"
              >
                {currentSpeakWord}.
              </motion.span>
              {headlineTrailingWords.map((word, idx) => (
                <motion.span
                  key={word}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.08 * (idx + 1), ease: 'easeOut' }}
                  className="block"
                >
                  {word}
                </motion.span>
              ))}
            </h1>

            <p className="mt-5 max-w-xl text-base sm:text-lg text-ink/80 leading-relaxed relative z-10">
              {s.landing.subline}
            </p>

            {/* Full-width 3D Orb Canvas (or 2D fallback on low-spec/reduced-motion) */}
            <div className="mt-8 mb-4 w-full max-w-2xl h-[260px] sm:h-[320px] flex items-center justify-center relative">
              {is3DCapable ? (
                <Suspense fallback={<Orb variant="hero" />}>
                  <LandingCanvas scrollProgressRef={scrollProgressRef} />
                </Suspense>
              ) : (
                <Orb variant="hero" />
              )}
            </div>

            {/* Thin 1px connector lines with node dots */}
            <div className="w-full max-w-xl pt-2">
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

          {/* Stat strip with count-up */}
          <section>
            <Card className="p-6 sm:p-8">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 divide-y sm:divide-y-0 sm:divide-x divide-border text-center">
                <div className="pt-2 sm:pt-0">
                  <CountUpStat value={10} className="text-4xl sm:text-5xl text-ink block" />
                  <p className="mt-2 text-sm text-muted">{s.landing.stats.schemesLabel}</p>
                </div>
                <div className="pt-6 sm:pt-0">
                  <CountUpStat
                    value={LANGUAGES.length}
                    className="text-4xl sm:text-5xl text-ink block"
                  />
                  <p className="mt-2 text-sm text-muted">{s.landing.stats.languagesLabel}</p>
                </div>
                <div className="pt-6 sm:pt-0">
                  <CountUpStat value={0} className="text-4xl sm:text-5xl text-ink block" />
                  <p className="mt-2 text-sm text-muted">{s.landing.stats.typingLabel}</p>
                </div>
              </div>
            </Card>
          </section>

          {/* Sticky How it works driven by useScroll + 3D tilt cards */}
          <section id="how-it-works" className="space-y-10 sticky top-6">
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight max-w-2xl text-start">
              <span className="text-ink">{s.landing.howTitleFirst} </span>
              <span className="text-muted">{s.landing.howTitleMuted}</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {s.landing.steps.map((step, i) => (
                <TiltStepCard key={step.title} step={step} index={i} active={activeStep === i} />
              ))}
            </div>
          </section>
        </div>

        {/* Languages selector */}
        <section id="languages" className="space-y-4 border-t border-border pt-8">
          <div className="flex items-center justify-between gap-4">
            <span className="text-lg font-bold text-ink">{s.nav.languages}</span>
            <span className="text-sm text-muted">{LANGUAGES.length} languages · 14 scripts</span>
          </div>
          <LanguagePicker value={lang} onChange={setLang} uiLang={lang} />
        </section>

        {/* Footer CTA Banner with orb gradient & magnetic button */}
        <section>
          <div className="rounded-card orb-gradient p-8 sm:p-12 flex flex-col sm:flex-row items-center justify-between gap-6 text-surface shadow-card">
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-start">
              {s.landing.ctaText}
            </h2>
            <MagneticButton>
              <Link to={startTo}>
                <button
                  type="button"
                  className="min-h-[48px] px-6 py-3 rounded-full bg-surface text-ink font-medium text-base inline-flex items-center gap-2 hover:bg-bg transition-colors"
                >
                  {s.landing.ctaBtn}
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </button>
              </Link>
            </MagneticButton>
          </div>
        </section>
      </main>
    </div>
  );
}
