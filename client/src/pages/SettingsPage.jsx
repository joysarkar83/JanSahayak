import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import ChatTopBar from '../components/ChatTopBar.jsx';
import { Button, Card, Input } from '../components/ui/index.js';
import { getFieldLabel, getStrings } from '../i18n/index.js';
import { apiRequest, setSavedUser } from '../utils/api.js';

const CORE_FIELDS = [
  { key: 'name', type: 'text' },
  { key: 'age', type: 'number' },
  { key: 'gender', type: 'select', options: ['', 'female', 'male', 'other'] },
  { key: 'state', type: 'text' },
  { key: 'district', type: 'text' },
  { key: 'occupation', type: 'text' },
  { key: 'annual_income', type: 'number' },
  { key: 'land_acres', type: 'number', step: '0.01' },
  { key: 'category', type: 'select', options: ['', 'General', 'OBC', 'SC', 'ST', 'EWS'] }
];

const EXTRA_FIELDS = ['aadhaar_last4', 'bank_account', 'ifsc', 'ration_card_number'];

export default function SettingsPage({ user, onUserUpdate, onLogout }) {
  const [language, setLanguage] = useState(user?.language || 'hinglish');
  const [profile, setProfile] = useState({
    name: user?.profile?.name ?? '',
    age: user?.profile?.age ?? '',
    gender: user?.profile?.gender ?? '',
    state: user?.profile?.state ?? '',
    district: user?.profile?.district ?? '',
    occupation: user?.profile?.occupation ?? '',
    annual_income: user?.profile?.annual_income ?? '',
    land_acres: user?.profile?.land_acres ?? '',
    category: user?.profile?.category ?? ''
  });
  const [extra, setExtra] = useState({
    aadhaar_last4: user?.profile?.extra?.aadhaar_last4 ?? '',
    bank_account: user?.profile?.extra?.bank_account ?? '',
    ifsc: user?.profile?.extra?.ifsc ?? '',
    ration_card_number: user?.profile?.extra?.ration_card_number ?? ''
  });
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const s = getStrings(language);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setStatus('');
    setError('');
    try {
      const data = await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          language,
          profile: { ...profile, extra }
        })
      });
      setSavedUser(data.user);
      onUserUpdate(data.user);
      setStatus(s.settings.savedMsg);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg text-ink">
      <ChatTopBar user={{ ...user, language }} onLanguageChange={setLanguage} onLogout={onLogout} />

      <div className="max-w-2xl mx-auto p-4 sm:p-6">
        <Card className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-display uppercase text-2xl text-ink">{s.settings.title}</h1>
              <p className="text-base text-muted mt-1">{s.settings.subtitle}</p>
            </div>
            <Link to="/chat">
              <Button variant="secondary">
                <ArrowLeft className="w-4 h-4" />
                {s.settings.backToChat}
              </Button>
            </Link>
          </div>

          {status && (
            <div className="p-3.5 rounded-[14px] bg-success/10 border border-success/30 text-success text-sm font-medium flex items-center gap-2">
              <Check className="w-4 h-4" />
              {status}
            </div>
          )}
          {error && (
            <div className="p-3.5 rounded-[14px] bg-danger/10 border border-danger/30 text-danger text-sm font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-ink mb-1.5">{s.auth.language}</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full min-h-[48px] border border-border rounded-[14px] px-4 py-2.5 text-base bg-surface text-ink focus:border-ink focus:outline-none"
              >
                <option value="hi">{s.auth.languages.hi}</option>
                <option value="hinglish">{s.auth.languages.hinglish}</option>
                <option value="en">{s.auth.languages.en}</option>
                <option value="other">{s.auth.languages.other}</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {CORE_FIELDS.map((f) => (
                <div key={f.key}>
                  <label className="block text-sm font-medium text-ink mb-1.5">
                    {getFieldLabel(language, f.key)}
                  </label>
                  {f.type === 'select' ? (
                    <select
                      value={profile[f.key]}
                      onChange={(e) => setProfile((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      className="w-full min-h-[48px] border border-border rounded-[14px] px-4 py-2.5 text-base bg-surface text-ink focus:border-ink focus:outline-none"
                    >
                      {f.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt || '—'}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      type={f.type}
                      step={f.step}
                      value={profile[f.key]}
                      onChange={(e) => setProfile((prev) => ({ ...prev, [f.key]: e.target.value }))}
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="pt-5 border-t border-border">
              <h2 className="font-display uppercase text-lg text-ink mb-4">
                {s.settings.extraTitle}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {EXTRA_FIELDS.map((key) => (
                  <div key={key}>
                    <label className="block text-sm font-medium text-ink mb-1.5">
                      {getFieldLabel(language, key)}
                    </label>
                    <Input
                      type="text"
                      value={extra[key]}
                      onChange={(e) => setExtra((prev) => ({ ...prev, [key]: e.target.value }))}
                    />
                  </div>
                ))}
              </div>
            </div>

            <Button type="submit" variant="primary" disabled={saving} className="w-full">
              {saving ? '...' : s.settings.saveBtn}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
