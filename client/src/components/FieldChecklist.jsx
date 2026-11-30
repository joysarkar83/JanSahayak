import { Check, Clock } from 'lucide-react';
import { motion } from 'framer-motion';
import { getFieldLabel, getStrings, translateMessage } from '../i18n/index.js';
import { Card, Chip } from './ui/index.js';

export default function FieldChecklist({ scheme, draftFields = {}, pendingFields = [], language = 'hinglish' }) {
  const s = getStrings(language);

  if (!scheme) {
    return (
      <Card className="p-6">
        <h2 className="font-display text-lg uppercase tracking-wide text-ink mb-2">
          {s.chat.yourForm}
        </h2>
        <p className="text-base text-muted">{s.chat.noSchemeYet}</p>
      </Card>
    );
  }

  const total = scheme.requiredFields.length;
  const filledCount = scheme.requiredFields.filter((key) => {
    const val = draftFields?.[key];
    return val !== undefined && val !== null && val !== '';
  }).length;
  const pct = total > 0 ? Math.round((filledCount / total) * 100) : 0;

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="font-display text-lg uppercase tracking-wide text-ink">
          {s.chat.yourForm}
        </h2>
        <span className="text-sm font-medium text-muted tabular-nums">
          {translateMessage(language, 'chat.progressOf', { filled: filledCount, total })}
        </span>
      </div>

      <p className="text-sm text-muted mb-3 truncate text-start">{scheme.name}</p>

      {/* Thin progress bar */}
      <div className="w-full h-1.5 bg-bg rounded-full overflow-hidden mb-5">
        <motion.div
          className="h-full bg-ink rounded-full"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
        />
      </div>

      <ul className="divide-y divide-border">
        {scheme.requiredFields.map((fieldKey) => {
          const val = draftFields?.[fieldKey];
          const isFilled = val !== undefined && val !== null && val !== '';
          const isPending = !isFilled && pendingFields.includes(fieldKey);

          return (
            <li key={fieldKey} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <motion.span
                    initial={false}
                    animate={isFilled ? { scale: [0.8, 1.15, 1] } : { scale: 1 }}
                    transition={{ duration: 0.25 }}
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                      isFilled
                        ? 'bg-success/10 border-success/30 text-success'
                        : isPending
                          ? 'bg-accent/10 border-accent/30 text-accent'
                          : 'bg-bg border-border text-muted'
                    }`}
                  >
                    {isFilled ? (
                      <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                    ) : isPending ? (
                      <Clock className="w-3 h-3" />
                    ) : null}
                  </motion.span>

                  <span className="relative text-base truncate inline-block">
                    <span className={isFilled ? 'text-muted' : 'text-ink font-medium'}>
                      {getFieldLabel(language, fieldKey)}
                    </span>
                    {isFilled && (
                      <motion.span
                        aria-hidden="true"
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.3, ease: 'easeOut' }}
                        style={{ originX: 0 }}
                        className="absolute inset-x-0 top-1/2 h-px bg-muted/80"
                      />
                    )}
                  </span>
                </div>

                {isPending && <Chip tone="accent">{s.chat.pending}</Chip>}
              </div>

              {isFilled && (
                <div className="ps-7 mt-0.5 text-sm text-ink/80 break-all text-start">{String(val)}</div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
