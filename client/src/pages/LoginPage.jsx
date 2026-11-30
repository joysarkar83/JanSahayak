import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import LanguagePicker from '../components/LanguagePicker.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { Button, Card, Input } from '../components/ui/index.js';
import { useLanguageRuntime } from '../i18n/index.js';
import { apiRequest, setAuthToken, setGlobalLanguage, setSavedUser } from '../utils/api.js';

export default function LoginPage({
  language = 'hinglish',
  isDark = false,
  onToggleTheme,
  onLanguageChange,
  onAuthSuccess
}) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get('next') || '/chat';

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const s = useLanguageRuntime(language);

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
      if (data.user?.language) setGlobalLanguage(data.user.language);
      onAuthSuccess(data.user);
      navigate(nextPath);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg text-ink flex flex-col items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 sm:p-8">
        <div className="flex justify-between items-center gap-2 mb-6">
          <Link to="/" className="flex items-center gap-2.5 min-h-[48px]">
            <span className="w-8 h-8 rounded-full orb-gradient inline-flex items-center justify-center text-bg font-display text-sm uppercase">
              JS
            </span>
            <span className="font-display uppercase text-lg tracking-wide text-ink">{s.appName}</span>
          </Link>

          <div className="flex items-center gap-1.5">
            {onToggleTheme && <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />}
            <LanguagePicker
              compact
              value={language}
              onChange={(next) => onLanguageChange?.(next)}
              uiLang={language}
            />
          </div>
        </div>

        <h1 className="text-2xl font-bold text-ink mb-6 text-start">{s.auth.loginTitle}</h1>

        {error && (
          <div className="mb-4 p-3.5 rounded-[14px] bg-danger/10 border border-danger/30 text-danger text-sm font-medium text-start">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-ink mb-1.5 text-start">{s.auth.phone}</label>
            <Input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876543210"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1.5 text-start">{s.auth.password}</label>
            <Input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <Button type="submit" variant="primary" disabled={loading} className="w-full">
            {loading ? '...' : s.auth.loginBtn}
          </Button>
        </form>

        <div className="mt-6 text-center">
          <Link
            to={nextPath !== '/chat' ? `/signup?next=${encodeURIComponent(nextPath)}` : '/signup'}
            className="text-sm font-medium text-ink underline underline-offset-4"
          >
            {s.auth.toSignup}
          </Link>
        </div>
      </Card>
    </div>
  );
}
