import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, Input } from '../components/ui/index.js';
import { getStrings } from '../i18n/index.js';
import { apiRequest, setAuthToken, setSavedUser } from '../utils/api.js';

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
      navigate('/chat');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg text-ink flex flex-col items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 sm:p-8">
        <div className="flex justify-between items-center gap-3 mb-6">
          <Link to="/" className="flex items-center gap-2.5 min-h-[48px]">
            <span className="w-8 h-8 rounded-full orb-gradient inline-flex items-center justify-center text-surface font-display text-sm uppercase">
              JS
            </span>
            <span className="font-display uppercase text-lg tracking-wide text-ink">{s.appName}</span>
          </Link>

          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            aria-label={s.auth.language}
            className="min-h-[48px] border border-border rounded-full px-3 text-sm font-medium bg-surface text-ink focus:border-ink focus:outline-none"
          >
            <option value="hinglish">{s.auth.languages.hinglish}</option>
            <option value="hi">{s.auth.languages.hi}</option>
            <option value="en">{s.auth.languages.en}</option>
            <option value="other">{s.auth.languages.other}</option>
          </select>
        </div>

        <h1 className="font-display uppercase text-2xl text-ink mb-6">{s.auth.loginTitle}</h1>

        {error && (
          <div className="mb-4 p-3.5 rounded-[14px] bg-danger/10 border border-danger/30 text-danger text-sm font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-ink mb-1.5">{s.auth.phone}</label>
            <Input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876543210"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1.5">{s.auth.password}</label>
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
          <Link to="/signup" className="text-sm font-medium text-ink underline underline-offset-4">
            {s.auth.toSignup}
          </Link>
        </div>
      </Card>
    </div>
  );
}
