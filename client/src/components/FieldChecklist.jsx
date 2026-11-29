import { getFieldLabel, getStrings } from '../i18n/index.js';

export default function FieldChecklist({ scheme, draftFields = {}, pendingFields = [], language = 'hinglish' }) {
  const s = getStrings(language);

  if (!scheme) {
    return (
      <div className="p-4 text-slate-700">
        <h2 className="text-lg font-bold text-slate-950 mb-2">{s.chat.requiredFieldsTitle}</h2>
        <p className="text-base text-slate-600">{s.chat.noSchemeYet}</p>
      </div>
    );
  }

  return (
    <div className="p-4">
      <div className="mb-3 pb-3 border-b border-slate-300">
        <h2 className="text-lg font-bold text-slate-950">{s.chat.requiredFieldsTitle}</h2>
        <p className="text-sm font-semibold text-indigo-800 mt-1">{scheme.name}</p>
      </div>

      <ul className="space-y-2">
        {scheme.requiredFields.map((fieldKey) => {
          const val = draftFields?.[fieldKey];
          const isFilled = val !== undefined && val !== null && val !== '';
          const isPending = !isFilled && pendingFields.includes(fieldKey);

          return (
            <li
              key={fieldKey}
              className={`p-3 rounded-lg border-2 ${
                isFilled
                  ? 'bg-emerald-50 border-emerald-300'
                  : isPending
                    ? 'bg-amber-50 border-amber-300'
                    : 'bg-white border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-base font-semibold ${
                    isFilled ? 'line-through text-emerald-900' : 'text-slate-950'
                  }`}
                >
                  {getFieldLabel(language, fieldKey)}
                </span>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    isFilled
                      ? 'bg-emerald-200 text-emerald-950'
                      : isPending
                        ? 'bg-amber-200 text-amber-950'
                        : 'bg-slate-200 text-slate-800'
                  }`}
                >
                  {isFilled ? s.chat.filled : isPending ? s.chat.pending : s.chat.missing}
                </span>
              </div>
              {isFilled && (
                <div className="text-sm font-medium text-emerald-900 mt-1 break-all">
                  {String(val)}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
