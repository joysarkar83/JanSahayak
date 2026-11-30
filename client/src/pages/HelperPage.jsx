import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Check, Copy, Volume2 } from 'lucide-react';
import ChatTopBar from '../components/ChatTopBar.jsx';
import { Button, Card, Chip, DotNumber } from '../components/ui/index.js';
import { useSpeech } from '../hooks/useSpeech.js';
import { getFieldLabel, getStrings } from '../i18n/index.js';
import { apiRequest, getDraftLocal } from '../utils/api.js';

export default function HelperPage({
  user,
  language: propLanguage,
  isDark = false,
  onToggleTheme,
  onLanguageChange,
  onLogout
}) {
  const { draftId } = useParams();
  const language = propLanguage || (user?.language === 'other' ? 'hne' : user?.language) || 'hinglish';
  const s = getStrings(language);
  const speech = useSpeech({ language });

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
    const label = getFieldLabel(language, key);
    const spokenVal =
      val !== null && val !== undefined && val !== '' ? String(val) : s.helper.emptyValue;
    speech.speak(`${label}: ${spokenVal}`, language);
  }

  return (
    <div className="min-h-screen bg-bg text-ink">
      <ChatTopBar
        user={{ ...user, language }}
        isDark={isDark}
        onToggleTheme={onToggleTheme}
        onLanguageChange={onLanguageChange}
        onLogout={onLogout}
      />

      <div className="max-w-2xl mx-auto p-4 sm:p-6">
        {loading ? (
          <Card className="p-8 text-center text-base text-muted">Loading...</Card>
        ) : !draft || !scheme ? (
          <Card className="p-8 space-y-4">
            <p className="text-lg text-danger font-medium">{s.helper.notFound}</p>
            <Link to="/chat">
              <Button variant="primary">
                <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
                {s.helper.backToChat}
              </Button>
            </Link>
          </Card>
        ) : (
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-border">
              <div>
                <h1 className="font-display uppercase text-2xl text-ink">{s.helper.title}</h1>
                <p className="text-base font-medium text-ink mt-1">{scheme.name}</p>
                <p className="text-sm text-muted mt-1">{s.helper.subtitle}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={scheme.portalUrl} target="_blank" rel="noreferrer">
                  <Button variant="cta">
                    {s.helper.openPortal}
                    <ArrowUpRight className="w-4 h-4" />
                  </Button>
                </a>
                <Link to="/chat">
                  <Button variant="secondary">
                    <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
                    {s.helper.backToChat}
                  </Button>
                </Link>
              </div>
            </div>

            <div className="divide-y divide-border">
              {scheme.requiredFields.map((key, idx) => {
                const val = draft.fields?.[key];
                const hasVal = val !== undefined && val !== null && val !== '';
                return (
                  <div
                    key={key}
                    className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <DotNumber value={String(idx + 1).padStart(2, '0')} className="text-xs text-muted" />
                        <span className="text-sm text-muted">{getFieldLabel(language, key)}</span>
                      </div>
                      <div className="mt-1">
                        {hasVal ? (
                          <span className="text-lg font-medium text-ink break-all">
                            {String(val)}
                          </span>
                        ) : (
                          <Chip tone="accent">{s.helper.emptyValue}</Chip>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="primary"
                        disabled={!hasVal}
                        onClick={() => handleCopy(key, val)}
                        className="px-4 text-sm"
                      >
                        {copiedKey === key ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        {copiedKey === key ? s.helper.copied : s.helper.copy}
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => handleReadAloud(key, val)}
                        className="px-4 text-sm"
                      >
                        <Volume2 className="w-4 h-4" />
                        {s.helper.readAloud}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {scheme.requiredDocs?.length > 0 && (
              <div className="pt-5 border-t border-border">
                <h2 className="font-display uppercase text-lg text-ink mb-3">
                  {s.helper.requiredDocsTitle}
                </h2>
                <ul className="list-disc list-inside space-y-1.5 text-base text-ink/85">
                  {scheme.requiredDocs.map((doc) => (
                    <li key={doc}>{doc}</li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
