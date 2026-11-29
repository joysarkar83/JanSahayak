import { Link, useLocation } from 'react-router-dom';
import { getStrings } from '../i18n/index.js';

export default function Navbar({ user, onLogout }) {
  const location = useLocation();
  const s = getStrings(user?.language || 'hinglish');

  return (
    <header className="bg-slate-900 text-white border-b-2 border-slate-800 px-4 py-3 flex items-center justify-between">
      <Link to="/" className="flex items-center gap-2">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-amber-400 text-slate-950 font-black text-lg">
          JS
        </span>
        <div>
          <div className="font-bold text-lg leading-tight">{s.appName}</div>
          <div className="text-xs text-slate-300 hidden sm:block">{s.tagline}</div>
        </div>
      </Link>

      <nav className="flex items-center gap-2 sm:gap-3">
        <Link
          to="/"
          className={`px-3 py-2 rounded-lg text-sm font-semibold transition ${
            location.pathname === '/'
              ? 'bg-amber-400 text-slate-950'
              : 'bg-slate-800 text-white hover:bg-slate-700'
          }`}
        >
          {s.nav.chat}
        </Link>
        <Link
          to="/settings"
          className={`px-3 py-2 rounded-lg text-sm font-semibold transition ${
            location.pathname === '/settings'
              ? 'bg-amber-400 text-slate-950'
              : 'bg-slate-800 text-white hover:bg-slate-700'
          }`}
        >
          {s.nav.settings}
        </Link>
        <button
          type="button"
          onClick={onLogout}
          className="px-3 py-2 rounded-lg text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white transition"
        >
          {s.nav.logout}
        </button>
      </nav>
    </header>
  );
}
