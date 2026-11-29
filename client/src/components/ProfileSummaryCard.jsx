import { Link } from 'react-router-dom';
import { ArrowUpRight, Check } from 'lucide-react';
import { getFieldLabel, getStrings } from '../i18n/index.js';
import { Button, Card } from './ui/index.js';

export default function ProfileSummaryCard({
  profileCard,
  flashedField,
  language = 'hinglish',
  showConfirm = false,
  draftId = 'local',
  onConfirmYes
}) {
  const s = getStrings(language);
  if (!profileCard) return null;

  return (
    <Card className="mt-4 p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
        <h3 className="font-display uppercase text-lg text-ink">{profileCard.schemeName}</h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {profileCard.fields.map((f) => {
          const isFlashed = flashedField === f.key;
          return (
            <div
              key={f.key}
              className={`rounded-[14px] border border-border px-3.5 py-2.5 transition-colors duration-300 ${
                isFlashed ? 'bg-[#FFF1EB] border-accent/40' : 'bg-bg/50'
              }`}
            >
              <div className="text-xs text-muted">{getFieldLabel(language, f.key)}</div>
              <div className="text-base font-medium text-ink mt-0.5 break-all">
                {f.value !== null && f.value !== undefined && f.value !== ''
                  ? String(f.value)
                  : s.helper.emptyValue}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        {showConfirm && (
          <Button variant="cta" onClick={onConfirmYes}>
            <Check className="w-4 h-4" />
            {s.chat.confirmYes}
          </Button>
        )}
        <Link to={`/helper/${draftId || 'local'}`}>
          <Button variant="primary">
            {s.chat.openHelper}
            <ArrowUpRight className="w-4 h-4" />
          </Button>
        </Link>
      </div>
    </Card>
  );
}
