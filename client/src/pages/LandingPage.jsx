import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Button, Card, DotNumber, Orb } from '../components/ui/index.js';
import { getStrings } from '../i18n/index.js';

export default function LandingPage({ user }) {
  const [lang, setLang] = useState(user?.language || 'hinglish');
  const s = getStrings(lang);
  const startTo = user ? '/chat' : '/signup';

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

        <div className="flex items-center gap-4">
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
          <h1 className="font-display uppercase text-4xl sm:text-6xl md:text-7xl tracking-tight text-ink leading-[1.05]">
            {s.landing.headline.split(' ').map((word, idx) => (
              <span key={idx} className="block">
                {word}
              </span>
            ))}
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
                <DotNumber value="4" className="text-4xl sm:text-5xl text-ink block" />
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
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight max-w-2xl">
            <span className="text-ink">{s.landing.howTitleFirst} </span>
            <span className="text-muted">{s.landing.howTitleMuted}</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {s.landing.steps.map((step, i) => (
              <Card key={step.title} className="p-6 flex flex-col justify-between">
                <div>
                  <DotNumber value={`0${i + 1}`} className="text-2xl text-muted block mb-4" />
                  <h3 className="font-display uppercase text-xl text-ink mb-2">{step.title}</h3>
                  <p className="text-base text-ink/75 leading-relaxed">{step.desc}</p>
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* Languages selector preview */}
        <section id="languages" className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-8">
          <span className="font-display uppercase text-lg text-ink">{s.nav.languages}</span>
          <div className="inline-flex flex-wrap items-center gap-2">
            {[
              { id: 'hinglish', label: 'Hinglish' },
              { id: 'hi', label: 'हिन्दी' },
              { id: 'en', label: 'English' },
              { id: 'other', label: 'छत्तीसगढ़ी' }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLang(item.id)}
                className={`min-h-[48px] px-4 rounded-full text-sm font-medium border transition-colors ${
                  lang === item.id
                    ? 'bg-ink text-surface border-ink'
                    : 'bg-surface text-ink border-border hover:border-ink/40'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>

        {/* Footer CTA Banner with orb gradient */}
        <section>
          <div className="rounded-card orb-gradient p-8 sm:p-12 flex flex-col sm:flex-row items-center justify-between gap-6 text-surface shadow-card">
            <h2 className="font-display uppercase text-2xl sm:text-4xl tracking-tight">
              {s.landing.ctaText}
            </h2>
            <Link to={startTo}>
              <button
                type="button"
                className="min-h-[48px] px-6 py-3 rounded-full bg-surface text-ink font-medium text-base inline-flex items-center gap-2 hover:bg-bg transition-colors"
              >
                {s.landing.ctaBtn}
                <ArrowRight className="w-4 h-4" />
              </button>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
