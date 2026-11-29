import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, setSavedUser } from '../utils/api.js';
import { getFieldLabel, getStrings } from '../i18n/index.js';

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

export default function SettingsPage({ user, onUserUpdate }) {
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
          profile: {
            ...profile,
            extra
          }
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
    <div className="max-w-3xl mx-auto p-4 sm:p-6">
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-950">{s.settings.title}</h1>
          <p className="text-base text-slate-700 mt-1">{s.settings.subtitle}</p>
        </div>
        <Link
          to="/"
          className="px-4 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 shrink-0"
        >
          {s.settings.backToChat}
        </Link>
      </div>

      {status && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-100 border-2 border-emerald-600 text-emerald-950 font-bold text-base">
          {status}
        </div>
      )}
      {error && (
        <div className="mb-4 p-3 rounded-xl bg-rose-100 border-2 border-rose-600 text-rose-950 font-bold text-base">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white border-2 border-slate-900 rounded-2xl p-5 space-y-5">
        <div>
          <label className="block text-base font-bold text-slate-950 mb-1">{s.auth.language}</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="w-full border-2 border-slate-400 rounded-xl px-4 py-3 text-lg font-semibold bg-white text-slate-950"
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
              <label className="block text-base font-bold text-slate-950 mb-1">
                {getFieldLabel(language, f.key)}
              </label>
              {f.type === 'select' ? (
                <select
                  value={profile[f.key]}
                  onChange={(e) => setProfile((prev) => ({ ...prev, [f.key]: e.target.value }))}
                  className="w-full border-2 border-slate-400 rounded-xl px-4 py-3 text-lg bg-white text-slate-950"
                >
                  {f.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt || '—'}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={f.type}
                  step={f.step}
                  value={profile[f.key]}
                  onChange={(e) => setProfile((prev) => ({ ...prev, [f.key]: e.target.value }))}
                  className="w-full border-2 border-slate-400 rounded-xl px-4 py-3 text-lg bg-white text-slate-950"
                />
              )}
            </div>
          ))}
        </div>

        <div className="pt-4 border-t-2 border-slate-200">
          <h2 className="text-lg font-bold text-slate-950 mb-3">{s.settings.extraTitle}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {EXTRA_FIELDS.map((key) => (
              <div key={key}>
                <label className="block text-base font-bold text-slate-950 mb-1">
                  {getFieldLabel(language, key)}
                </label>
                <input
                  type="text"
                  value={extra[key]}
                  onChange={(e) => setExtra((prev) => ({ ...prev, [key]: e.target.value }))}
                  className="w-full border-2 border-slate-400 rounded-xl px-4 py-3 text-lg bg-white text-slate-950"
                />
              </div>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-bold text-lg transition disabled:opacity-60"
        >
          {saving ? '...' : s.settings.saveBtn}
        </button>
      </form>
    </div>
  );
}
