import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import LanguagePicker from '../components/LanguagePicker.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { Button, Card, Input } from '../components/ui/index.js';
import { useLanguageRuntime } from '../i18n/index.js';
import { apiRequest, setAuthToken, setGlobalLanguage, setSavedUser } from '../utils/api.js';

export default function SignupPage({
  language = 'hinglish',
  isDark = false,
  onToggleTheme,
  onLanguageChange,
  onAuthSuccess
}) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get('next') || '/chat';

  const [name, setName] = useState('');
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
      const data = await apiRequest('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ name, phone, password, language })
      });
      setAuthToken(data.token);
      setSavedUser(data.user);
      setGlobalLanguage(language);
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
      <Card className="w-full max-w-lg p-6 sm:p-8">
        <div className="flex justify-between items-center gap-2 mb-5">
          <Link to="/" className="flex items-center gap-2.5 min-h-[48px]">
            <span className="w-8 h-8 rounded-full orb-gradient inline-flex items-center justify-center text-bg font-display text-sm uppercase">
              JS
            </span>
            <span className="font-display uppercase text-lg tracking-wide text-ink">{s.appName}</span>
          </Link>
          {onToggleTheme && <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />}
        </div>

        <h1 className="text-2xl font-bold text-ink mb-6 text-start">{s.auth.signupTitle}</h1>

        {error && (
          <div className="mb-4 p-3.5 rounded-[14px] bg-danger/10 border border-danger/30 text-danger text-sm font-medium text-start">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-ink mb-1.5 text-start">{s.auth.name}</label>
            <Input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ramesh Kumar"
            />
          </div>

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
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1.5 text-start">{s.auth.language}</label>
            <LanguagePicker
              value={language}
              onChange={(next) => onLanguageChange?.(next)}
              uiLang={language}
            />
          </div>

          <Button type="submit" variant="primary" disabled={loading} className="w-full">
            {loading ? '...' : s.auth.signupBtn}
          </Button>
        </form>

        <div className="mt-6 text-center">
          <Link
            to={nextPath !== '/chat' ? `/login?next=${encodeURIComponent(nextPath)}` : '/login'}
            className="text-sm font-medium text-ink underline underline-offset-4"
          >
            {s.auth.toLogin}
          </Link>
        </div>
      </Card>
    </div>
  );
}
