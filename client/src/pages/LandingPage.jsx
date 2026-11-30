import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  FileText,
  History,
  LogOut,
  Mic,
  ShieldCheck,
  Sparkles,
  UserCheck
} from 'lucide-react';
import { animate, motion, useInView, useMotionValueEvent, useScroll } from 'framer-motion';
import LanguagePicker from '../components/LanguagePicker.jsx';
import { Button, Card, Chip, DotNumber, MagneticButton, Orb } from '../components/ui/index.js';
import { use3DCapable } from '../hooks/use3DCapable.js';
import { getFieldLabel, getStrings, LANGUAGES, loadLanguageBundle, useLanguageRuntime } from '../i18n/index.js';
import { apiRequest } from '../utils/api.js';

const DashboardCanvasPort = lazy(() => import('../components/3d/Dashboard3DScenes.jsx'));
const HeroOrbView = lazy(() =>
  import('../components/3d/Dashboard3DScenes.jsx').then((m) => ({ default: m.HeroOrbView }))
);
const SchemesCrystalView = lazy(() =>
  import('../components/3d/Dashboard3DScenes.jsx').then((m) => ({ default: m.SchemesCrystalView }))
);
const StepsTorusView = lazy(() =>
  import('../components/3d/Dashboard3DScenes.jsx').then((m) => ({ default: m.StepsTorusView }))
);
const GlobePolyView = lazy(() =>
  import('../components/3d/Dashboard3DScenes.jsx').then((m) => ({ default: m.GlobePolyView }))
);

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

const FALLBACK_SCHEMES_OVERVIEW = [
  { id: 'pm-kisan', name: 'PM-KISAN', category: 'farmers', minAge: 18, maxIncome: null, portalUrl: 'https://pmkisan.gov.in', requiredDocs: ['Aadhaar Card', 'Land Record', 'Bank Passbook'] },
  { id: 'pmay-g', name: 'PMAY-G (Awaas Yojana)', category: 'housing', minAge: 18, maxIncome: 180000, portalUrl: 'https://pmayg.nic.in', requiredDocs: ['Aadhaar Card', 'MGNREGA Job Card', 'Bank Passbook'] },
  { id: 'pm-jay', name: 'Ayushman Bharat PM-JAY', category: 'housing', minAge: null, maxIncome: 250000, portalUrl: 'https://beneficiary.nha.gov.in', requiredDocs: ['Aadhaar Card', 'Ration Card', 'Income Certificate'] },
  { id: 'sukanya-samriddhi', name: 'Sukanya Samriddhi Yojana', category: 'women', maxAge: 10, gender: 'female', portalUrl: 'https://www.nsiindia.gov.in', requiredDocs: ['Birth Certificate', 'Guardian Aadhaar'] },
  { id: 'mahtari-vandan', name: 'Mahtari Vandan Yojana (CG)', category: 'women', minAge: 21, maxAge: 60, gender: 'female', states: ['Chhattisgarh'], portalUrl: 'https://mahtarivandan.cgstate.gov.in', requiredDocs: ['Aadhaar Card', 'CG Domicile', 'Marriage Certificate'] },
  { id: 'pm-mudra', name: 'PM Mudra Yojana', category: 'workers', minAge: 18, maxAge: 65, portalUrl: 'https://www.mudra.org.in', requiredDocs: ['Aadhaar Card', 'PAN Card', 'Business Proof'] },
  { id: 'post-matric-scholarship', name: 'Post-Matric Scholarship', category: 'students', minAge: 15, maxAge: 35, maxIncome: 250000, portalUrl: 'https://scholarships.gov.in', requiredDocs: ['Caste Certificate', 'Income Certificate', 'Fee Receipt'] },
  { id: 'pm-ujjwala', name: 'PM Ujjwala Yojana', category: 'women', minAge: 18, maxIncome: 200000, gender: 'female', portalUrl: 'https://www.pmuy.gov.in', requiredDocs: ['Aadhaar Card', 'Ration Card', 'Bank Account'] },
  { id: 'atal-pension', name: 'Atal Pension Yojana', category: 'workers', minAge: 18, maxAge: 40, portalUrl: 'https://www.npscra.nsdl.co.in', requiredDocs: ['Aadhaar Card', 'Savings Bank Account'] },
  { id: 'pm-vishwakarma', name: 'PM Vishwakarma Yojana', category: 'workers', minAge: 18, portalUrl: 'https://pmvishwakarma.gov.in', requiredDocs: ['Aadhaar Card', 'Ration Card', 'Skill Certificate'] }
];

function classifyScheme(scheme) {
  const id = scheme.id || '';
  if (id === 'pm-kisan') return 'farmers';
  if (id === 'sukanya-samriddhi' || id === 'mahtari-vandan' || id === 'pm-ujjwala') return 'women';
  if (id === 'post-matric-scholarship') return 'students';
  if (id === 'pmay-g' || id === 'pm-jay') return 'housing';
  return 'workers';
}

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

export default function LandingPage({ user, language: propLanguage, onLanguageChange, onLogout }) {
  const navigate = useNavigate();
  const rootRef = useRef(null);
  const lang = propLanguage || (user?.language === 'other' ? 'hne' : user?.language) || 'hinglish';

  const [tickerIndex, setTickerIndex] = useState(0);
  const [speakWords, setSpeakWords] = useState(FALLBACK_SPEAK_WORDS);
  const [activeStep, setActiveStep] = useState(0);
  const [heroHovered, setHeroHovered] = useState(false);

  const [schemes, setSchemes] = useState(FALLBACK_SCHEMES_OVERVIEW);
  const [schemeCategory, setSchemeCategory] = useState('all');
  const [recentConversations, setRecentConversations] = useState([]);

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

  useEffect(() => {
    apiRequest('/api/schemes')
      .then((data) => {
        if (Array.isArray(data?.schemes) && data.schemes.length > 0) {
          setSchemes(data.schemes);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) {
      setRecentConversations([]);
      return;
    }
    apiRequest('/api/conversations')
      .then((data) => {
        if (Array.isArray(data?.conversations)) {
          setRecentConversations(data.conversations.slice(0, 4));
        }
      })
      .catch(() => {});
  }, [user]);

  const filteredSchemes = useMemo(() => {
    if (schemeCategory === 'all') return schemes;
    return schemes.filter((sc) => (sc.category || classifyScheme(sc)) === schemeCategory);
  }, [schemeCategory, schemes]);

  const profileRows = useMemo(() => {
    if (!user?.profile) return [];
    const keys = [
      'name', 'age', 'gender', 'state', 'district',
      'occupation', 'annual_income', 'land_acres', 'category'
    ];
    const rows = keys
      .map((k) => [k, user.profile?.[k]])
      .filter(([, v]) => v !== undefined && v !== null && v !== '');
    for (const [k, v] of Object.entries(user.profile?.extra || {})) {
      if (v !== undefined && v !== null && v !== '') rows.push([k, v]);
    }
    return rows;
  }, [user]);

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
    <div ref={rootRef} className="min-h-screen bg-bg text-ink relative">
      {/* Single shared WebGL Canvas driving all <View> 3D scenes across sections */}
      {is3DCapable && (
        <Suspense fallback={null}>
          <DashboardCanvasPort eventSourceRef={rootRef} />
        </Suspense>
      )}

      {/* Top Navigation with Stylish Language Dropdown + Login / Signup */}
      <header className="sticky top-0 z-30 bg-bg/92 backdrop-blur border-b border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-20 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5 min-h-[48px] shrink-0">
            <span className="w-8 h-8 rounded-full orb-gradient inline-flex items-center justify-center text-surface font-display text-sm uppercase">
              JS
            </span>
            <span className="font-display uppercase text-lg tracking-wide text-ink">
              {s.appName}
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-muted">
            <a href="#schemes" className="hover:text-ink transition-colors">
              Schemes (10)
            </a>
            <a href="#how-it-works" className="hover:text-ink transition-colors">
              {s.nav.howItWorks}
            </a>
            <a href="#languages" className="hover:text-ink transition-colors">
              {s.nav.languages}
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Stylish Searchable Script Dropdown */}
            <LanguagePicker
              compact
              value={lang}
              onChange={(next) => onLanguageChange?.(next)}
              uiLang={lang}
            />

            {!user ? (
              <>
                <Link
                  to="/login"
                  className="min-h-[44px] inline-flex items-center px-3 sm:px-4 rounded-full border border-border bg-surface text-sm font-medium text-ink hover:border-ink/40 transition-colors"
                >
                  {s.nav.login}
                </Link>
                <MagneticButton>
                  <Link to="/signup">
                    <Button variant="primary" className="min-h-[44px] px-4 text-sm">
                      {s.auth.signupBtn}
                    </Button>
                  </Link>
                </MagneticButton>
              </>
            ) : (
              <>
                <Link
                  to="/settings"
                  className="hidden sm:inline-flex min-h-[44px] items-center px-3 rounded-full border border-border bg-surface text-sm font-medium text-ink hover:border-ink/40"
                >
                  {s.nav.settings}
                </Link>
                <MagneticButton>
                  <Link to="/chat">
                    <Button variant="primary" className="min-h-[44px] px-4 text-sm">
                      {s.nav.chat}
                    </Button>
                  </Link>
                </MagneticButton>
                <button
                  type="button"
                  onClick={onLogout}
                  title={s.nav.logout}
                  aria-label={s.nav.logout}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-border bg-surface text-danger hover:border-danger/50 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 sm:px-8 pt-8 pb-20 space-y-20 relative z-10">
        {/* Scroll-linked Hero + Interactive First 3D Element */}
        <div ref={scrollRegionRef} className="space-y-20">
          <section className="relative text-center flex flex-col items-center pt-2">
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

            <p className="mt-5 max-w-xl text-base sm:text-lg text-ink/80 leading-relaxed">
              {s.landing.subline}
            </p>

            {/* First 3D Element on Dashboard: Tapping launches Chat */}
            <button
              type="button"
              onClick={() => navigate('/chat')}
              onPointerEnter={() => setHeroHovered(true)}
              onPointerLeave={() => setHeroHovered(false)}
              aria-label="Launch voice chat assistant"
              className="group mt-6 mb-2 w-full max-w-lg h-[260px] sm:h-[310px] rounded-card relative flex flex-col items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              <div className="w-full h-full">
                {is3DCapable ? (
                  <Suspense fallback={<Orb variant="hero" />}>
                    <HeroOrbView scrollProgressRef={scrollProgressRef} hovered={heroHovered} />
                  </Suspense>
                ) : (
                  <Orb variant="hero" />
                )}
              </div>
              <span className="mt-1 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-surface border border-border text-xs font-semibold text-ink shadow-sm group-hover:border-ink group-hover:bg-ink group-hover:text-surface transition-colors">
                <Mic className="w-3.5 h-3.5 text-accent group-hover:text-surface" />
                {s.landing.ctaBtn}
              </span>
            </button>

            {/* Connector nodes */}
            <div className="w-full max-w-xl pt-3">
              <div className="h-5 w-px bg-border mx-auto" />
              <div className="h-px bg-border w-3/4 mx-auto" />
              <div className="grid grid-cols-4 gap-2">
                {nodeLabels.map((label) => (
                  <div key={label} className="flex flex-col items-center">
                    <div className="h-4 w-px bg-border" />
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

          {/* Authenticated User Master Profile & Past Conversations Dashboard OR Citizen Guide */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {user ? (
              <>
                <Card className="p-6 space-y-4 text-start">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <UserCheck className="w-5 h-5 text-accent" />
                      <h2 className="text-xl font-bold text-ink">Master Profile Card</h2>
                    </div>
                    <Chip tone="muted">English only</Chip>
                  </div>
                  <p className="text-sm text-muted">
                    Aggregates the latest confirmed details across all your conversations. Only fields needed for a chosen scheme are confirmed.
                  </p>
                  {profileRows.length === 0 ? (
                    <p className="text-sm text-muted py-2">
                      No saved profile fields yet. Start a voice chat to populate your reusable profile!
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      {profileRows.slice(0, 8).map(([k, v]) => (
                        <div key={k} className="rounded-[12px] border border-border bg-bg/50 px-3 py-2">
                          <div className="text-[11px] text-muted">{getFieldLabel(lang, k)}</div>
                          <div className="text-sm font-medium text-ink truncate">{String(v)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  <Link to="/settings" className="inline-block">
                    <Button variant="secondary" className="text-sm">
                      {s.nav.settings}
                    </Button>
                  </Link>
                </Card>

                <Card className="p-6 space-y-4 text-start">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <History className="w-5 h-5 text-accent" />
                      <h2 className="text-xl font-bold text-ink">Recent Chats & Drafts</h2>
                    </div>
                    <Link to="/chat" className="text-sm font-medium text-ink hover:text-accent">
                      Open Chat
                    </Link>
                  </div>
                  {recentConversations.length === 0 ? (
                    <p className="text-sm text-muted py-2">
                      Tap the 3D Orb above or click Launch to begin your first scheme application.
                    </p>
                  ) : (
                    <ul className="space-y-2.5">
                      {recentConversations.map((c) => (
                        <li
                          key={c._id}
                          className="rounded-[14px] border border-border px-3.5 py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink truncate">
                              {c.schemeName || c.title}
                            </p>
                            <p className="text-xs text-muted">
                              {c.messageCount} messages · {c.stage}
                            </p>
                          </div>
                          {c.draftId ? (
                            <Link to={`/helper/${c.draftId}`}>
                              <Button variant="secondary" className="px-3 text-xs min-h-[36px]">
                                Helper <ArrowUpRight className="w-3.5 h-3.5" />
                              </Button>
                            </Link>
                          ) : (
                            <Link to="/chat">
                              <Button variant="secondary" className="px-3 text-xs min-h-[36px]">
                                Resume
                              </Button>
                            </Link>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </>
            ) : (
              <>
                <Card className="p-6 space-y-3 text-start">
                  <div className="flex items-center gap-2 text-accent text-xs font-semibold uppercase tracking-wider">
                    <Sparkles className="w-4 h-4" />
                    <span>Built for Citizens & CSC Operators</span>
                  </div>
                  <h2 className="text-xl font-bold text-ink">Free Indian-Language Voice AI</h2>
                  <p className="text-sm text-ink/80 leading-relaxed">
                    Speak naturally in Hindi, Hinglish, Chhattisgarhi, Marathi, Tamil, Telugu, Bengali, Urdu, or any of 17 languages. Every conversation builds a reusable English-only profile card and saves scheme drafts automatically.
                  </p>
                </Card>
                <Card className="p-6 space-y-3 text-start">
                  <div className="flex items-center gap-2 text-success text-xs font-semibold uppercase tracking-wider">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Safe & Deterministic Eligibility</span>
                  </div>
                  <h2 className="text-xl font-bold text-ink">Zero-Guessing Verification</h2>
                  <p className="text-sm text-ink/80 leading-relaxed">
                    Eligibility scoring uses deterministic rules (unknown fields never exclude you). Our Chrome Manifest V3 extension autofills official portals while strictly skipping CAPTCHA, OTP, passwords, and final submit buttons.
                  </p>
                </Card>
              </>
            )}
          </section>

          {/* Sticky How It Works + Section 3D Torus Knot */}
          <section id="how-it-works" className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-8 text-start space-y-2">
                <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight max-w-2xl">
                  <span className="text-ink">{s.landing.howTitleFirst} </span>
                  <span className="text-muted">{s.landing.howTitleMuted}</span>
                </h2>
              </div>
              <div className="lg:col-span-4 h-44 flex items-center justify-center">
                {is3DCapable ? (
                  <Suspense fallback={<div className="w-28 h-28 rounded-full orb-gradient opacity-60 animate-orb-slow" />}>
                    <StepsTorusView scrollProgressRef={scrollProgressRef} />
                  </Suspense>
                ) : (
                  <div className="w-28 h-28 rounded-full orb-gradient opacity-60 animate-orb-slow" />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {s.landing.steps.map((step, i) => (
                <TiltStepCard key={step.title} step={step} index={i} active={activeStep === i} />
              ))}
            </div>
          </section>
        </div>

        {/* Seeded 10 Schemes Dashboard Directory + Section 3D Crystal */}
        <section id="schemes" className="space-y-6 border-t border-border pt-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-3 text-start">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
                <FileText className="w-4 h-4" />
                <span>Seeded Government Schemes</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-ink">
                10 Real Central & State Schemes Ready to Fill
              </h2>
              <p className="text-sm text-muted">
                Browse criteria, income caps, required documents, and official portals before launching a voice session.
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {[
                  { id: 'all', label: 'All (10)' },
                  { id: 'farmers', label: 'Farmers' },
                  { id: 'women', label: 'Women & Girls' },
                  { id: 'students', label: 'Students' },
                  { id: 'housing', label: 'Housing & Health' },
                  { id: 'workers', label: 'Workers & Loans' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSchemeCategory(tab.id)}
                    className={`min-h-[38px] px-3.5 rounded-full text-xs font-medium border transition-colors ${
                      schemeCategory === tab.id
                        ? 'bg-ink text-surface border-ink'
                        : 'bg-surface text-ink border-border hover:border-ink/40'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-4 h-48 flex items-center justify-center">
              {is3DCapable ? (
                <Suspense fallback={<div className="w-32 h-32 rounded-2xl orb-gradient opacity-70 rotate-12" />}>
                  <SchemesCrystalView />
                </Suspense>
              ) : (
                <div className="w-28 h-28 rounded-2xl orb-gradient opacity-75 rotate-12" />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSchemes.map((sc) => (
              <Card key={sc.id} className="p-5 flex flex-col justify-between text-start space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-ink leading-snug">{sc.name}</h3>
                    {sc.gender && <Chip tone="muted">{sc.gender}</Chip>}
                  </div>
                  <p className="text-xs text-muted">
                    {sc.minAge || sc.maxAge ? `Age ${sc.minAge ?? 'any'}–${sc.maxAge ?? 'any'}` : 'All ages'}
                    {sc.maxIncome ? ` · Max income ₹${sc.maxIncome.toLocaleString('en-IN')}` : ''}
                    {sc.states?.length ? ` · ${sc.states.join(', ')}` : ' · Pan-India'}
                  </p>
                  {sc.requiredDocs?.length > 0 && (
                    <p className="text-xs text-ink/80">
                      Docs: {sc.requiredDocs.slice(0, 3).join(', ')}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
                  <a
                    href={sc.portalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-muted hover:text-ink truncate inline-flex items-center gap-1"
                  >
                    {sc.portalUrl?.replace(/^https?:\/\//, '')}
                    <ArrowUpRight className="w-3 h-3 shrink-0" />
                  </a>
                  <Link
                    to="/chat"
                    className="text-xs font-semibold text-accent hover:underline shrink-0"
                  >
                    Apply by Voice →
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* Languages & 14-Script Globe Section + Section 3D Polyhedron */}
        <section id="languages" className="space-y-6 border-t border-border pt-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-2 text-start">
              <div className="flex items-center gap-3">
                <h2 className="text-2xl sm:text-3xl font-bold text-ink">{s.nav.languages}</h2>
                <Chip tone="muted">{LANGUAGES.length} languages · 14 scripts</Chip>
              </div>
              <p className="text-sm text-muted">
                Switching language updates the entire website, UI fonts, RTL layout (Urdu), and voice chat replies, while keeping saved profile and form cards cleanly stored in English.
              </p>
            </div>
            <div className="lg:col-span-4 h-44 flex items-center justify-center">
              {is3DCapable ? (
                <Suspense fallback={<div className="w-28 h-28 rounded-full border-2 border-accent/50" />}>
                  <GlobePolyView />
                </Suspense>
              ) : (
                <div className="w-28 h-28 rounded-full border-2 border-accent/50" />
              )}
            </div>
          </div>

          <LanguagePicker value={lang} onChange={(next) => onLanguageChange?.(next)} uiLang={lang} />
        </section>

        {/* Footer CTA Banner */}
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
