import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, LogOut, Settings, User } from 'lucide-react';
import { getStrings } from '../i18n/index.js';
import LanguagePicker from './LanguagePicker.jsx';
import ThemeToggle from './ThemeToggle.jsx';

export default function ChatTopBar({ user, isDark = false, onToggleTheme, onLanguageChange, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const language = user?.language || 'hinglish';
  const s = getStrings(language);

  return (
    <header className="sticky top-0 z-30 bg-bg/90 backdrop-blur-md border-b border-border px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
      <Link to="/" className="flex items-center gap-2.5 min-h-[44px]">
        <span className="w-8 h-8 rounded-full orb-gradient inline-flex items-center justify-center text-bg font-display text-sm uppercase">
          JS
        </span>
        <span className="font-display uppercase text-lg tracking-wide text-ink hidden sm:inline">
          {s.appName}
        </span>
      </Link>

      <div className="flex items-center gap-2">
        {onToggleTheme && <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />}

        {/* Searchable Language Picker Popover */}
        <LanguagePicker
          compact
          value={language}
          onChange={onLanguageChange}
          uiLang={language}
        />

        {/* Profile Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="min-h-[40px] px-3.5 rounded-full bg-surface border border-border inline-flex items-center gap-2 text-sm font-medium text-ink hover:border-ink/40 transition-colors"
          >
            <User className="w-4 h-4 text-muted" />
            <span className="hidden sm:inline max-w-[120px] truncate">{user?.name}</span>
            <ChevronDown className="w-4 h-4 text-muted" />
          </button>

          {menuOpen && (
            <div
              className="absolute end-0 mt-2 w-48 bg-surface border border-border rounded-[16px] shadow-card py-1.5 z-40"
              onMouseLeave={() => setMenuOpen(false)}
            >
              <Link
                to="/settings"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-4 py-3 text-sm font-medium text-ink hover:bg-bg transition-colors text-start"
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
                className="w-full flex items-center gap-2.5 px-4 py-3 text-sm font-medium text-danger hover:bg-bg transition-colors text-start"
              >
                <LogOut className="w-4 h-4" />
                {s.nav.logout}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
