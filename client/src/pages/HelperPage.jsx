import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest, getDraftLocal } from '../utils/api.js';
import { getFieldLabel, getStrings } from '../i18n/index.js';

export default function HelperPage({ user }) {
  const { draftId } = useParams();
  const language = user?.language || 'hinglish';
  const s = getStrings(language);

  const [draft, setDraft] = useState(null);
  const [scheme, setScheme] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      if (draftId === 'local') {
        const local = getDraftLocal();
        if (active && local) {
          setDraft(local.draft);
          setScheme(local.scheme);
        }
        setLoading(false);
        return;
      }
      try {
        const data = await apiRequest(`/api/drafts/${draftId}`, {}, { retryOnce: true });
        if (active) {
          setDraft(data.draft);
          setScheme(data.scheme);
        }
      } catch {
        const local = getDraftLocal();
        if (active && local) {
          setDraft(local.draft);
          setScheme(local.scheme);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [draftId]);

  function handleCopy(key, val) {
    if (val === null || val === undefined || val === '') return;
    navigator.clipboard?.writeText(String(val));
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  }

  function handleReadAloud(key, val) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const label = getFieldLabel(language, key);
    const spokenVal =
      val !== null && val !== undefined && val !== '' ? String(val) : s.helper.emptyValue;
    const utt = new SpeechSynthesisUtterance(`${label}: ${spokenVal}`);
    utt.lang = language === 'en' ? 'en-IN' : 'hi-IN';
    window.speechSynthesis.speak(utt);
  }

  if (loading) {
    return <div className="max-w-3xl mx-auto p-6 text-xl font-bold">Loading...</div>;
  }

  if (!draft || !scheme) {
    return (
      <div className="max-w-3xl mx-auto p-6 space-y-4">
        <p className="text-xl font-bold text-rose-800">{s.helper.notFound}</p>
        <Link to="/" className="inline-block px-4 py-2.5 rounded-xl bg-slate-900 text-white font-bold">
          {s.helper.backToChat}
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-950">{s.helper.title}</h1>
          <p className="text-base font-bold text-indigo-800 mt-0.5">{scheme.name}</p>
          <p className="text-sm text-slate-700 mt-1">{s.helper.subtitle}</p>
        </div>
        <div className="flex gap-2">
          <a
            href={scheme.portalUrl}
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm border-2 border-slate-950"
          >
            {s.helper.openPortal} ↗
          </a>
          <Link
            to="/"
            className="px-4 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800"
          >
            {s.helper.backToChat}
          </Link>
        </div>
      </div>

      <div className="space-y-3">
        {scheme.requiredFields.map((key, idx) => {
          const val = draft.fields?.[key];
          const hasVal = val !== undefined && val !== null && val !== '';
          return (
            <div
              key={key}
              className="bg-white border-2 border-slate-900 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  #{idx + 1} · {key}
                </div>
                <div className="text-base font-bold text-slate-900">{getFieldLabel(language, key)}</div>
                <div
                  className={`text-xl font-extrabold mt-1 break-all ${
                    hasVal ? 'text-slate-950' : 'text-amber-700 italic'
                  }`}
                >
                  {hasVal ? String(val) : s.helper.emptyValue}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={!hasVal}
                  onClick={() => handleCopy(key, val)}
                  className="px-4 py-2.5 rounded-lg bg-slate-950 text-white font-bold text-sm disabled:opacity-40 hover:bg-slate-800"
                >
                  {copiedKey === key ? s.helper.copied : s.helper.copy}
                </button>
                <button
                  type="button"
                  onClick={() => handleReadAloud(key, val)}
                  className="px-4 py-2.5 rounded-lg bg-indigo-100 text-indigo-950 border-2 border-indigo-400 font-bold text-sm hover:bg-indigo-200"
                >
                  🔊 {s.helper.readAloud}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {scheme.requiredDocs?.length > 0 && (
        <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4">
          <h2 className="text-lg font-extrabold text-slate-950 mb-2">{s.helper.requiredDocsTitle}</h2>
          <ul className="list-disc list-inside space-y-1 text-base font-medium text-slate-900">
            {scheme.requiredDocs.map((doc) => (
              <li key={doc}>{doc}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
