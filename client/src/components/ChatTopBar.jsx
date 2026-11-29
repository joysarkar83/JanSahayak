import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, LogOut, Settings, User } from 'lucide-react';
import { getStrings } from '../i18n/index.js';

const LANG_OPTIONS = [
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'en', label: 'EN' },
  { id: 'other', label: 'CG' }
];

export default function ChatTopBar({ user, onLanguageChange, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const language = user?.language || 'hinglish';
  const s = getStrings(language);

  return (
    <header className="sticky top-0 z-30 bg-bg/95 backdrop-blur border-b border-border px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
      <Link to="/" className="flex items-center gap-2.5 min-h-[48px]">
        <span className="w-8 h-8 rounded-full orb-gradient inline-flex items-center justify-center text-surface font-display text-sm uppercase">
          JS
        </span>
        <span className="font-display uppercase text-lg tracking-wide text-ink hidden sm:inline">
          {s.appName}
        </span>
      </Link>

      {/* Segmented Language Pill */}
      <div
        role="group"
        aria-label={s.auth.language}
        className="inline-flex items-center bg-surface border border-border rounded-full p-1 shadow-card"
      >
        {LANG_OPTIONS.map((opt) => {
          const active = language === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onLanguageChange?.(opt.id)}
              className={`min-h-[36px] px-3 rounded-full text-xs sm:text-sm font-medium transition-colors ${
                active ? 'bg-ink text-surface' : 'text-muted hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Profile Menu */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="min-h-[48px] px-3.5 rounded-full bg-surface border border-border inline-flex items-center gap-2 text-sm font-medium text-ink hover:border-ink/40 transition-colors"
        >
          <User className="w-4 h-4 text-muted" />
          <span className="hidden sm:inline max-w-[120px] truncate">{user?.name}</span>
          <ChevronDown className="w-4 h-4 text-muted" />
        </button>

        {menuOpen && (
          <div
            className="absolute right-0 mt-2 w-48 bg-surface border border-border rounded-[16px] shadow-card py-1.5 z-40"
            onMouseLeave={() => setMenuOpen(false)}
          >
            <Link
              to="/settings"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-4 py-3 text-sm font-medium text-ink hover:bg-bg transition-colors"
            >
              <Settings className="w-4 h-4 text-muted" />
              {s.nav.settings}
            </Link>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onLogout();
              }}
              className="w-full flex items-center gap-2.5 px-4 py-3 text-sm font-medium text-danger hover:bg-bg transition-colors text-left"
            >
              <LogOut className="w-4 h-4" />
              {s.nav.logout}
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
