import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import FieldChecklist from '../components/FieldChecklist.jsx';
import { useChatSession } from '../hooks/useChatSession.js';
import { getFieldLabel, getStrings } from '../i18n/index.js';

export default function ChatPage({ user, onUserUpdate }) {
  const language = user?.language || 'hinglish';
  const s = getStrings(language);
  const inputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { dialogueState, messages, busy, networkNotice, flashedField, voice, sendTurn, selectSchemeCard } =
    useChatSession({ user, onUserUpdate, inputRef });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!busy) voice.submitManualOrCurrent();
  };

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-66px)] bg-slate-100">
      <div className="flex-1 lg:w-[70%] flex flex-col min-h-0">
        <div className="bg-white border-b border-slate-300 px-4 py-2.5 flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-700 truncate">
            {dialogueState.selectedScheme ? dialogueState.selectedScheme.name : s.tagline}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden px-3 py-2 rounded-lg bg-slate-200 text-slate-900 font-semibold text-sm"
            >
              {s.chat.showFieldsDrawer}
            </button>
            <button
              type="button"
              onClick={() => sendTurn(s.chat.draftBanao)}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white font-semibold text-sm"
            >
              {s.chat.draftBanao}
            </button>
          </div>
        </div>

        {networkNotice && (
          <div className="bg-amber-100 px-4 py-2 text-sm font-semibold text-amber-950">
            {networkNotice}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-4" aria-live="polite">
          {messages.map((m, idx) => {
            const isLatest = idx === messages.length - 1;
            return (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-lg ${
                    m.role === 'user'
                      ? 'bg-white border border-slate-300 text-slate-900'
                      : 'text-slate-900'
                  }`}
                >
                  <p>{m.text}</p>

                  {isLatest && m.ui?.quickReplies && dialogueState.stage === 'greeting' && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {m.ui.quickReplies.map((qr) => (
                        <button
                          key={qr.key}
                          type="button"
                          onClick={() => sendTurn(qr.value)}
                          className="px-4 py-2 rounded-full bg-slate-900 text-white text-sm font-semibold"
                        >
                          {qr.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {isLatest && m.ui?.confirm && dialogueState.stage === 'confirm_risky' && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => sendTurn(s.chat.confirmYes)}
                        className="px-4 py-2 rounded-full bg-emerald-600 text-white text-sm font-semibold"
                      >
                        {s.chat.confirmYes}
                      </button>
                      <button
                        type="button"
                        onClick={() => sendTurn(s.chat.confirmNo)}
                        className="px-4 py-2 rounded-full bg-rose-600 text-white text-sm font-semibold"
                      >
                        {s.chat.confirmNo}
                      </button>
                    </div>
                  )}

                  {m.ui?.cards && (
                    <div className="mt-3 space-y-2">
                      {m.ui.cards.map((card, cIdx) => (
                        <button
                          key={card.scheme.id}
                          type="button"
                          onClick={() => selectSchemeCard(cIdx)}
                          className="w-full text-left p-3 rounded-xl bg-white border border-slate-300 hover:border-slate-900 transition"
                        >
                          <div className="font-bold text-base">
                            {cIdx + 1}. {card.scheme.name}
                          </div>
                          <p className="text-sm text-slate-600 mt-1">{card.reason}</p>
                        </button>
                      ))}
                    </div>
                  )}

                  {m.ui?.profileCard && (
                    <div className="mt-3 bg-white border border-slate-300 rounded-xl p-3 space-y-2">
                      <div className="font-bold text-base">{m.ui.profileCard.schemeName}</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm">
                        {m.ui.profileCard.fields.map((f) => (
                          <div
                            key={f.key}
                            className={`p-2 rounded transition-colors ${
                              flashedField === f.key ? 'bg-orange-100' : 'bg-slate-50'
                            }`}
                          >
                            <span className="text-slate-600">{getFieldLabel(language, f.key)}: </span>
                            <span className="font-semibold">
                              {f.value !== null && f.value !== undefined && f.value !== ''
                                ? String(f.value)
                                : '—'}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-2 pt-2">
                        {dialogueState.stage === 'read_back' && (
                          <button
                            type="button"
                            onClick={() => sendTurn(s.chat.confirmYes)}
                            className="px-4 py-2 rounded-full bg-emerald-600 text-white text-sm font-semibold"
                          >
                            {s.chat.confirmYes}
                          </button>
                        )}
                        <Link
                          to={`/helper/${m.draftId || dialogueState.draftId || 'local'}`}
                          className="px-4 py-2 rounded-full bg-slate-900 text-white text-sm font-semibold"
                        >
                          {s.chat.openHelper}
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        <form onSubmit={handleFormSubmit} className="bg-white border-t border-slate-300 p-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => (voice.isListening ? voice.stopListening() : voice.startListening())}
            className="px-4 py-2.5 rounded-full bg-slate-900 text-white text-sm font-semibold shrink-0"
          >
            {voice.isListening ? s.chat.micStop : s.chat.micStart}
          </button>
          <button
            type="button"
            onClick={voice.toggleHandsFree}
            className="px-3 py-2 rounded-full border border-slate-300 text-xs font-semibold shrink-0"
          >
            {s.chat.handsFree}: {voice.handsFree ? 'ON' : 'OFF'}
          </button>
          {voice.usingBackupVoice && (
            <span className="px-2 py-1 rounded-full bg-slate-200 text-xs font-semibold shrink-0">
              {s.chat.backupVoice}
            </span>
          )}
          <input
            ref={inputRef}
            type="text"
            value={voice.liveTranscript}
            onFocus={voice.pauseAutoSendForInput}
            onClick={voice.pauseAutoSendForInput}
            onChange={(e) => {
              voice.pauseAutoSendForInput();
              voice.setLiveTranscript(e.target.value);
            }}
            placeholder={s.chat.inputPlaceholder}
            className="flex-1 border border-slate-300 rounded-full px-4 py-2.5 text-base outline-none"
          />
          {voice.manualEditMode && (
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2.5 rounded-full bg-slate-900 text-white text-sm font-semibold shrink-0"
            >
              {busy ? '...' : s.chat.send}
            </button>
          )}
        </form>
      </div>

      <aside className="hidden lg:block lg:w-[30%] bg-white border-l border-slate-200 overflow-y-auto">
        <FieldChecklist
          scheme={dialogueState.selectedScheme}
          draftFields={dialogueState.draftFields}
          pendingFields={dialogueState.pendingFields}
          language={language}
        />
      </aside>

      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/40 flex justify-end">
          <div className="w-80 max-w-full bg-white h-full overflow-y-auto p-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="mb-2 px-3 py-1 rounded bg-slate-200 text-sm font-semibold"
            >
              {s.chat.hideFieldsDrawer}
            </button>
            <FieldChecklist
              scheme={dialogueState.selectedScheme}
              draftFields={dialogueState.draftFields}
              pendingFields={dialogueState.pendingFields}
              language={language}
            />
          </div>
        </div>
      )}
    </div>
  );
}
