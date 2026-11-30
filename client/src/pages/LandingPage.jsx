import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  FileText,
  History,
  LogIn,
  LogOut,
  Mic,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  UserCheck,
  UserPlus
} from 'lucide-react';
import { animate, motion, useInView, useMotionValueEvent, useScroll } from 'framer-motion';
import DynamicBackground from '../components/DynamicBackground.jsx';
import LanguagePicker from '../components/LanguagePicker.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { Button, Chip, DotNumber, MagneticButton, Orb } from '../components/ui/index.js';
import { use3DCapable } from '../hooks/use3DCapable.js';
import { getFieldLabel, getStrings, LANGUAGES, loadLanguageBundle, useLanguageRuntime } from '../i18n/index.js';
import { apiRequest } from '../utils/api.js';

const DashboardCanvasPort = lazy(() => import('../components/3d/Dashboard3DScenes.jsx'));
const HeroMicOrbView = lazy(() =>
  import('../components/3d/Dashboard3DScenes.jsx').then((m) => ({ default: m.HeroMicOrbView }))
);
const VoiceMatrix3DView = lazy(() =>
  import('../components/3d/Dashboard3DScenes.jsx').then((m) => ({ default: m.VoiceMatrix3DView }))
);
const SchemeVault3DView = lazy(() =>
  import('../components/3d/Dashboard3DScenes.jsx').then((m) => ({ default: m.SchemeVault3DView }))
);
const ScriptGyro3DView = lazy(() =>
  import('../components/3d/Dashboard3DScenes.jsx').then((m) => ({ default: m.ScriptGyro3DView }))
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
      duration: 0.85,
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

/**
 * Wrapper for each section's distinct 3D interactive canvas card.
 * Tracks local pointer coordinates, hover, and click pulses without re-renders.
 */
function Interactive3DCard({ badge, hint, children, fallback, className = '' }) {
  const interactionRef = useRef({ x: 0, y: 0, hovered: false, pulse: 0 });
  const [pulseCount, setPulseCount] = useState(0);

  const updatePointer = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    interactionRef.current.x = Math.max(-1, Math.min(1, nx));
    interactionRef.current.y = Math.max(-1, Math.min(1, ny));
  };

  const triggerPulse = () => {
    interactionRef.current.pulse += 1;
    setPulseCount((c) => c + 1);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={hint}
      onPointerMove={updatePointer}
      onPointerEnter={() => {
        interactionRef.current.hovered = true;
      }}
      onPointerLeave={() => {
        interactionRef.current.hovered = false;
        interactionRef.current.x = 0;
        interactionRef.current.y = 0;
      }}
      onClick={triggerPulse}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerPulse();
        }
      }}
      className={`group rounded-[28px] bg-panel/85 border border-border hover:border-ink/40 transition-colors p-5 flex flex-col justify-between cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 z-20">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-muted">
          {badge}
        </span>
        <span className="text-[11px] px-2.5 py-0.5 rounded-full border border-border bg-surface/80 text-muted group-hover:text-ink transition-colors">
          {pulseCount > 0 ? `Pulse ×${pulseCount}` : 'Interactive 3D'}
        </span>
      </div>

      <div className="w-full flex-1 min-h-[240px] sm:min-h-[280px] relative my-1">
        {children ? children(interactionRef) : fallback}
      </div>

      <p className="text-xs text-muted text-center z-20">{hint}</p>
    </div>
  );
}

export default function LandingPage({
  user,
  language: propLanguage,
  isDark = false,
  onToggleTheme,
  onLanguageChange,
  onLogout
}) {
  const navigate = useNavigate();
  const rootRef = useRef(null);
  const lang = propLanguage || (user?.language === 'other' ? 'hne' : user?.language) || 'hinglish';

  const [tickerIndex, setTickerIndex] = useState(0);
  const [speakWords, setSpeakWords] = useState(FALLBACK_SPEAK_WORDS);
  const [activeStep, setActiveStep] = useState(0);
  const [heroHovered, setHeroHovered] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const heroPointerRef = useRef({ x: 0, y: 0 });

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
          setRecentConversations(data.conversations.slice(0, 3));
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

  const userInitials = useMemo(() => {
    if (!user?.name) return 'JS';
    return user.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');
  }, [user]);

  const handleHeroPointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    heroPointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    heroPointerRef.current.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
  };

  return (
    <div ref={rootRef} className="min-h-screen bg-bg text-ink relative transition-colors duration-300">
      {/* Single shared WebGL Canvas driving all <View> 3D scenes across sections */}
      {is3DCapable && (
        <Suspense fallback={null}>
          <DashboardCanvasPort eventSourceRef={rootRef} />
        </Suspense>
      )}

      {/* WIREFRAME TOP BAR: [Logo/Name pill] + [Navigation | Theme | Languages pill] + [Profile circle/pill] */}
      <header className="sticky top-0 z-40 pt-3 px-4 sm:px-6 pointer-events-none">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2.5 sm:gap-4 pointer-events-auto">
          {/* Left Pill: Logo / Name */}
          <Link
            to="/"
            className="min-h-[48px] px-4 rounded-full bg-surface/95 backdrop-blur-md border border-border shadow-card inline-flex items-center gap-2.5 shrink-0 hover:border-ink/40 transition-colors"
          >
            <span className="w-7 h-7 rounded-full orb-gradient inline-flex items-center justify-center text-bg font-display text-xs uppercase">
              JS
            </span>
            <span className="font-display uppercase text-base sm:text-lg tracking-wide text-ink">
              {s.appName}
            </span>
          </Link>

          {/* Center Wide Pill: Navigation Links + Dark/Light Toggle + Languages Dropdown */}
          <div className="flex-1 max-w-2xl min-h-[48px] px-3 sm:px-5 rounded-full bg-surface/95 backdrop-blur-md border border-border shadow-card flex items-center justify-between gap-2">
            <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-muted">
              <a href="#how-it-works" className="hover:text-ink transition-colors">
                {s.nav.howItWorks}
              </a>
              <a href="#schemes" className="hover:text-ink transition-colors">
                Schemes (10)
              </a>
              <a href="#languages" className="hover:text-ink transition-colors">
                {s.nav.languages}
              </a>
              {user && (
                <Link to="/chat" className="text-ink font-semibold hover:text-accent transition-colors">
                  {s.nav.chat}
                </Link>
              )}
            </nav>

            <div className="flex items-center gap-2 ms-auto">
              <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />
              <LanguagePicker
                compact
                value={lang}
                onChange={(next) => onLanguageChange?.(next)}
                uiLang={lang}
              />
            </div>
          </div>

          {/* Right Pill / Circular Profile Node */}
          <div className="relative shrink-0">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  aria-label="Profile menu"
                  className="min-h-[48px] px-3 sm:px-3.5 rounded-full bg-surface/95 backdrop-blur-md border border-border shadow-card inline-flex items-center gap-2 text-sm font-semibold text-ink hover:border-ink/40 transition-colors"
                >
                  <span className="w-7 h-7 rounded-full bg-ink text-bg inline-flex items-center justify-center text-xs font-bold">
                    {userInitials}
                  </span>
                  <span className="hidden sm:inline max-w-[90px] truncate">{user.name?.split(' ')[0]}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-muted" />
                </button>

                {profileMenuOpen && (
                  <div
                    className="absolute end-0 mt-2 w-52 bg-surface border border-border rounded-[18px] shadow-card py-1.5 z-50"
                    onMouseLeave={() => setProfileMenuOpen(false)}
                  >
                    <Link
                      to="/chat"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-ink hover:bg-panel/60 text-start"
                    >
                      <Mic className="w-4 h-4 text-accent" />
                      {s.nav.chat}
                    </Link>
                    <Link
                      to="/settings"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-ink hover:bg-panel/60 text-start"
                    >
                      <Settings className="w-4 h-4 text-muted" />
                      {s.nav.settings}
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onLogout?.();
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-danger hover:bg-panel/60 text-start"
                    >
                      <LogOut className="w-4 h-4" />
                      {s.nav.logout}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/login"
                  className="hidden sm:inline-flex min-h-[48px] items-center gap-1.5 px-3.5 rounded-full bg-surface/95 backdrop-blur-md border border-border shadow-card text-sm font-medium text-ink hover:border-ink/45 transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5 text-muted" />
                  <span>{s.nav.login}</span>
                </Link>
                <Link
                  to="/signup"
                  aria-label={s.auth.signupBtn}
                  className="min-h-[48px] px-3.5 rounded-full bg-ink text-bg shadow-card inline-flex items-center gap-1.5 text-sm font-semibold hover:bg-ink/90 transition-colors"
                >
                  <UserPlus className="w-4 h-4 sm:hidden" />
                  <User className="hidden sm:block w-4 h-4" />
                  <span className="hidden sm:inline">{s.auth.signupBtn}</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* MAIN WIREFRAME FRAME: Outer Rounded Surface with Dynamic Moving Background */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-10 space-y-6">
        <main
          ref={scrollRegionRef}
          className="relative rounded-[32px] bg-surface border border-border shadow-card overflow-hidden px-5 sm:px-10 lg:px-12 pt-10 sm:pt-14 pb-12 space-y-14 sm:space-y-16"
        >
          {/* Dynamic Moving Background inside the Dashboard Frame */}
          <DynamicBackground isDark={isDark} />

          {/* HERO SECTION: Main Tagline Card + Circular Interactive Mic Icon */}
          <section className="relative z-10 flex flex-col items-center text-center">
            <div className="w-full max-w-3xl rounded-[28px] bg-panel/90 backdrop-blur-md border border-border px-6 sm:px-12 py-9 sm:py-12 shadow-card">
              {/* 14-script Speak word ticker */}
              <div className="mb-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-surface border border-border text-xs sm:text-sm">
                <span className="text-[11px] text-muted uppercase tracking-wider">
                  {currentTickerLang.englishName}
                </span>
                <span className="text-border">·</span>
                <span
                  key={currentTickerLang.code}
                  dir={currentTickerLang.dir}
                  className="font-semibold text-accent min-w-[68px] text-center"
                >
                  {currentSpeakWord}
                </span>
              </div>

              <h1 className="font-display uppercase text-4xl sm:text-6xl md:text-[64px] tracking-tight text-ink leading-[1.05]">
                <motion.span
                  key={currentTickerLang.code}
                  dir={currentTickerLang.dir}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className="text-accent me-3 inline-block"
                >
                  {currentSpeakWord}.
                </motion.span>
                <span>FILL. DONE.</span>
              </h1>

              <p className="mt-4 max-w-xl mx-auto text-base sm:text-lg text-ink/80 leading-relaxed">
                {s.landing.subline}
              </p>

              {/* Inline stat summary */}
              <div className="mt-7 pt-5 border-t border-border/80 grid grid-cols-3 gap-4 max-w-lg mx-auto">
                <div>
                  <CountUpStat value={10} className="text-2xl sm:text-3xl text-ink block" />
                  <span className="text-[11px] sm:text-xs text-muted">{s.landing.stats.schemesLabel}</span>
                </div>
                <div>
                  <CountUpStat value={LANGUAGES.length} className="text-2xl sm:text-3xl text-ink block" />
                  <span className="text-[11px] sm:text-xs text-muted">{s.landing.stats.languagesLabel}</span>
                </div>
                <div>
                  <CountUpStat value={0} className="text-2xl sm:text-3xl text-ink block" />
                  <span className="text-[11px] sm:text-xs text-muted">{s.landing.stats.typingLabel}</span>
                </div>
              </div>
            </div>

            {/* Centered Circular Mic Icon + 1st Interactive 3D Element (tapping launches /chat) */}
            <button
              type="button"
              onClick={() => navigate('/chat')}
              onPointerMove={handleHeroPointerMove}
              onPointerEnter={() => setHeroHovered(true)}
              onPointerLeave={() => {
                setHeroHovered(false);
                heroPointerRef.current = { x: 0, y: 0 };
              }}
              aria-label="Launch voice chat assistant"
              className="group mt-7 relative flex flex-col items-center focus:outline-none"
            >
              <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-full bg-panel/95 border border-border shadow-card group-hover:border-ink/50 transition-all relative flex items-center justify-center overflow-hidden">
                {is3DCapable ? (
                  <Suspense fallback={<Orb variant="hero" />}>
                    <HeroMicOrbView
                      scrollProgressRef={scrollProgressRef}
                      hovered={heroHovered}
                      pointerRef={heroPointerRef}
                      isDark={isDark}
                    />
                  </Suspense>
                ) : (
                  <Orb variant="hero" />
                )}

                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center z-20"
                >
                  <span className="w-11 h-11 rounded-full bg-surface/85 backdrop-blur-sm border border-border flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform">
                    <Mic className="w-5 h-5 text-accent" strokeWidth={2.2} />
                  </span>
                </span>
              </div>

              <span className="mt-3 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-ink text-bg text-xs font-semibold shadow-sm group-hover:bg-accent group-hover:text-[#FAF8F3] transition-colors">
                <Mic className="w-3.5 h-3.5" />
                {s.landing.ctaBtn}
              </span>
            </button>

            {/* 4-node flow strip */}
            <div className="w-full max-w-xl pt-5">
              <div className="h-4 w-px bg-border mx-auto" />
              <div className="h-px bg-border w-3/4 mx-auto" />
              <div className="grid grid-cols-4 gap-2">
                {nodeLabels.map((label) => (
                  <div key={label} className="flex flex-col items-center">
                    <div className="h-3 w-px bg-border" />
                    <span className="w-2 h-2 rounded-full bg-ink border border-surface" />
                    <span className="mt-1.5 text-xs font-medium text-muted">{label}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* FEATURE SECTION 1 (Wireframe Row 1): Left = 3D Acoustic Matrix | Right = Workflow & Master Profile */}
          <section id="how-it-works" className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <Interactive3DCard
              badge="01 · Voice Matrix"
              hint="Move pointer to bend frequencies · Click to send radial pulse"
              className="lg:col-span-5 min-h-[360px]"
            >
              {(interactionRef) =>
                is3DCapable ? (
                  <Suspense fallback={<div className="w-full h-full flex items-center justify-center"><div className="w-24 h-24 rounded-2xl orb-gradient opacity-75" /></div>}>
                    <VoiceMatrix3DView interactionRef={interactionRef} isDark={isDark} />
                  </Suspense>
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <div className="w-24 h-24 rounded-2xl orb-gradient opacity-75" />
                  </div>
                )
              }
            </Interactive3DCard>

            <div className="lg:col-span-7 rounded-[28px] bg-panel/80 border border-border p-6 sm:p-8 flex flex-col justify-between gap-6 text-start">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
                  <Sparkles className="w-4 h-4" />
                  <span>{s.nav.howItWorks}</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-ink leading-tight">
                  {s.landing.howTitleFirst}{' '}
                  <span className="text-muted font-normal">{s.landing.howTitleMuted}</span>
                </h2>
                <p className="text-sm text-ink/80 leading-relaxed">
                  Hands-free voice intake listens in Hindi, Hinglish, Chhattisgarhi, or any of 17 languages, confirms risky details aloud, and builds a reusable English-only Master Profile Card across chats.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {s.landing.steps.map((step, i) => (
                  <div
                    key={step.title}
                    className={`rounded-[18px] border p-4 transition-colors ${
                      activeStep === i
                        ? 'bg-surface border-ink/50'
                        : 'bg-surface/70 border-border'
                    }`}
                  >
                    <DotNumber value={`0${i + 1}`} className="text-lg text-muted block mb-1" />
                    <h3 className="text-sm font-bold text-ink">{step.title}</h3>
                    <p className="text-xs text-muted mt-1 leading-relaxed">{step.desc}</p>
                  </div>
                ))}
              </div>

              {user && (
                <div className="rounded-[18px] bg-surface border border-border p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-accent" />
                      <span className="text-sm font-bold text-ink">Master Profile Card</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Chip tone="muted">English only</Chip>
                      <Link to="/settings" className="text-xs font-semibold text-ink hover:text-accent">
                        Edit →
                      </Link>
                    </div>
                  </div>
                  {profileRows.length === 0 ? (
                    <p className="text-xs text-muted">
                      No saved fields yet — start a voice chat to populate your reusable profile.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {profileRows.slice(0, 4).map(([k, v]) => (
                        <div key={k} className="rounded-[10px] border border-border bg-bg/60 px-2.5 py-1.5">
                          <div className="text-[10px] text-muted truncate">{getFieldLabel(lang, k)}</div>
                          <div className="text-xs font-semibold text-ink truncate">{String(v)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* FEATURE SECTION 2 (Wireframe Row 2): Left = 10 Schemes & Drafts | Right = 3D Scheme Vault */}
          <section id="schemes" className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 order-2 lg:order-1 rounded-[28px] bg-panel/80 border border-border p-6 sm:p-8 flex flex-col justify-between gap-5 text-start">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
                  <FileText className="w-4 h-4" />
                  <span>Deterministic Scheme Matcher</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-ink">
                  10 Central & State Schemes Ready to Fill
                </h2>
                <p className="text-sm text-ink/80 leading-relaxed">
                  Filter eligible welfare schemes by category, inspect required documents, or jump straight back into your saved application drafts.
                </p>

                <div className="flex flex-wrap gap-1.5 pt-2">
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
                      className={`min-h-[34px] px-3 rounded-full text-xs font-medium border transition-colors ${
                        schemeCategory === tab.id
                          ? 'bg-ink text-bg border-ink'
                          : 'bg-surface text-ink border-border hover:border-ink/40'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[280px] overflow-y-auto pe-1">
                {filteredSchemes.map((sc) => (
                  <div
                    key={sc.id}
                    className="rounded-[18px] bg-surface border border-border p-3.5 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-ink leading-snug">{sc.name}</h3>
                        {sc.gender && <Chip tone="muted">{sc.gender}</Chip>}
                      </div>
                      <p className="text-[11px] text-muted mt-1">
                        {sc.minAge || sc.maxAge ? `Age ${sc.minAge ?? 'any'}–${sc.maxAge ?? 'any'}` : 'All ages'}
                        {sc.maxIncome ? ` · ≤₹${sc.maxIncome.toLocaleString('en-IN')}` : ''}
                        {sc.states?.length ? ` · ${sc.states.join(', ')}` : ' · Pan-India'}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-border/70 flex items-center justify-between gap-2">
                      <a
                        href={sc.portalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-muted hover:text-ink truncate inline-flex items-center gap-1"
                      >
                        {sc.portalUrl?.replace(/^https?:\/\//, '')}
                        <ArrowUpRight className="w-3 h-3 shrink-0" />
                      </a>
                      <Link to="/chat" className="text-[11px] font-semibold text-accent hover:underline shrink-0">
                        Apply →
                      </Link>
                    </div>
                  </div>
                ))}
              </div>

              {user && recentConversations.length > 0 && (
                <div className="rounded-[18px] bg-surface border border-border p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-ink">
                    <span className="inline-flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-accent" />
                      Recent Chats & Drafts
                    </span>
                    <Link to="/chat" className="text-accent hover:underline">
                      Open All
                    </Link>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {recentConversations.map((c) => (
                      <Link
                        key={c._id}
                        to={c.draftId ? `/helper/${c.draftId}` : '/chat'}
                        className="rounded-[12px] border border-border bg-bg/60 px-3 py-2 hover:border-ink/40 transition-colors"
                      >
                        <p className="text-xs font-semibold text-ink truncate">{c.schemeName || c.title}</p>
                        <p className="text-[10px] text-muted">{c.messageCount} msgs · {c.stage}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <Interactive3DCard
              badge="02 · Scheme Vault"
              hint="Hover to inspect orbital rings · Click to boost spin"
              className="lg:col-span-5 order-1 lg:order-2 min-h-[360px]"
            >
              {(interactionRef) =>
                is3DCapable ? (
                  <Suspense fallback={<div className="w-full h-full flex items-center justify-center"><div className="w-28 h-28 rounded-2xl orb-gradient rotate-12 opacity-75" /></div>}>
                    <SchemeVault3DView interactionRef={interactionRef} isDark={isDark} />
                  </Suspense>
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <div className="w-28 h-28 rounded-2xl orb-gradient rotate-12 opacity-75" />
                  </div>
                )
              }
            </Interactive3DCard>
          </section>

          {/* FEATURE SECTION 3 (Wireframe Row 3): Left = 3D Script Gyroscope | Right = 14 Scripts & Portal Safety */}
          <section id="languages" className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <Interactive3DCard
              badge="03 · Script Gyroscope"
              hint="Move pointer to tilt gimbals · Click to reverse axis torque"
              className="lg:col-span-5 min-h-[360px]"
            >
              {(interactionRef) =>
                is3DCapable ? (
                  <Suspense fallback={<div className="w-full h-full flex items-center justify-center"><div className="w-28 h-28 rounded-full border-2 border-ink/40" /></div>}>
                    <ScriptGyro3DView interactionRef={interactionRef} isDark={isDark} />
                  </Suspense>
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <div className="w-28 h-28 rounded-full border-2 border-ink/40" />
                  </div>
                )
              }
            </Interactive3DCard>

            <div className="lg:col-span-7 rounded-[28px] bg-panel/80 border border-border p-6 sm:p-8 flex flex-col justify-between gap-5 text-start">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-success">
                    <ShieldCheck className="w-4 h-4" />
                    <span>14 Scripts & Safe Autofill</span>
                  </div>
                  <Chip tone="muted">{LANGUAGES.length} languages · RTL ready</Chip>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-ink">
                  Switch Scripts Anywhere. Store Forms in English.
                </h2>
                <p className="text-sm text-ink/80 leading-relaxed">
                  Choosing any language updates every label, native font, Urdu RTL layout, and Sarvam voice reply—while keeping saved drafts and Chrome MV3 portal autofill cleanly in English and skipping OTP/CAPTCHA/submit controls.
                </p>
              </div>

              <div className="max-h-[260px] overflow-y-auto rounded-[20px]">
                <LanguagePicker value={lang} onChange={(next) => onLanguageChange?.(next)} uiLang={lang} />
              </div>
            </div>
          </section>
        </main>

        {/* WIREFRAME FOOTER BAR: Full-width rounded card at bottom */}
        <footer className="rounded-[28px] bg-surface border border-border shadow-card px-6 sm:px-10 py-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1.5 text-start">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-full orb-gradient inline-flex items-center justify-center text-bg font-display text-xs uppercase">
                JS
              </span>
              <span className="font-display uppercase text-base tracking-wide text-ink">
                {s.appName}
              </span>
              <span className="text-xs text-muted">· Ivory & Obsidian Edition</span>
            </div>
            <p className="text-xs text-muted max-w-xl">
              {s.landing.ctaText} Machine-translated regional language packs welcome native review; saved profile & draft cards remain in English for official portals.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a href="#schemes" className="text-xs font-medium text-muted hover:text-ink transition-colors">
              Schemes
            </a>
            <a href="#languages" className="text-xs font-medium text-muted hover:text-ink transition-colors">
              14 Scripts
            </a>
            <MagneticButton>
              <Link to={startTo}>
                <Button variant="primary" className="min-h-[44px] px-5 text-sm">
                  {s.landing.ctaBtn}
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </Button>
              </Link>
            </MagneticButton>
          </div>
        </footer>
      </div>
    </div>
  );
}
