import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest, setAuthToken, setSavedUser } from '../utils/api.js';
import { getStrings } from '../i18n/index.js';

export default function LoginPage({ onAuthSuccess }) {
  const navigate = useNavigate();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [lang, setLang] = useState('hinglish');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const s = getStrings(lang);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ phone, password })
      });
      setAuthToken(data.token);
      setSavedUser(data.user);
      onAuthSuccess(data.user);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border-2 border-slate-900 rounded-2xl p-6 shadow-lg">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <span className="h-10 w-10 rounded-lg bg-amber-400 text-slate-950 font-black text-xl flex items-center justify-center">
              JS
            </span>
            <h1 className="text-2xl font-extrabold text-slate-950">{s.appName}</h1>
          </div>
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            aria-label={s.auth.language}
            className="border-2 border-slate-400 rounded-lg px-2 py-1 text-sm font-semibold bg-white text-slate-950"
          >
            <option value="hinglish">{s.auth.languages.hinglish}</option>
            <option value="hi">{s.auth.languages.hi}</option>
            <option value="en">{s.auth.languages.en}</option>
            <option value="other">{s.auth.languages.other}</option>
          </select>
        </div>

        <h2 className="text-xl font-bold text-slate-900 mb-4">{s.auth.loginTitle}</h2>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-100 border-2 border-rose-500 text-rose-950 font-semibold text-base">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-base font-bold text-slate-900 mb-1">{s.auth.phone}</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876543210"
              className="w-full border-2 border-slate-400 focus:border-slate-950 rounded-xl px-4 py-3 text-lg font-medium bg-white text-slate-950 outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-bold text-slate-900 mb-1">{s.auth.password}</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border-2 border-slate-400 focus:border-slate-950 rounded-xl px-4 py-3 text-lg font-medium bg-white text-slate-950 outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-bold text-lg transition disabled:opacity-60"
          >
            {loading ? '...' : s.auth.loginBtn}
          </button>
        </form>

        <div className="mt-5 text-center">
          <Link to="/signup" className="text-base font-bold text-indigo-800 underline">
            {s.auth.toSignup}
          </Link>
        </div>
      </div>
    </div>
  );
}
