import { Mic } from 'lucide-react';

export default function Orb({
  variant = 'dock', // 'hero' | 'dock'
  state = 'idle', // 'idle' | 'listening' | 'processing' | 'speaking'
  waveform = [],
  onClick,
  ariaLabel
}) {
  if (variant === 'hero') {
    return (
      <div className="relative inline-flex items-center justify-center">
        <span className="pointer-events-none absolute w-[260px] h-[260px] rounded-full border border-border/80" />
        <span className="pointer-events-none absolute w-[220px] h-[220px] rounded-full border border-border" />
        <span className="pointer-events-none absolute w-[188px] h-[188px] rounded-full border border-ink/10" />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute w-[280px] h-16 flex items-center justify-center gap-1.5 opacity-30"
        >
          {[14, 28, 42, 24, 52, 34, 48, 60, 44, 58, 36, 50, 26, 40, 20, 14].map((h, i) => (
            <span
              key={i}
              style={{ height: `${h}px` }}
              className="w-1.5 rounded-full orb-gradient"
            />
          ))}
        </div>

        <div className="relative w-[160px] h-[160px] rounded-full orb-gradient orb-glow animate-orb-slow flex items-center justify-center">
          <Mic className="w-10 h-10 text-surface" strokeWidth={1.75} />
        </div>
      </div>
    );
  }

  const activeBars = waveform.length ? waveform.slice(0, 7) : [8, 14, 22, 18, 22, 14, 8];

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel || 'Toggle voice'}
      className="relative w-[72px] h-[72px] shrink-0 rounded-full flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 transition-transform duration-150 active:scale-95"
    >
      {state === 'listening' && (
        <span className="pointer-events-none absolute inset-0 rounded-full orb-gradient animate-orb-ripple" />
      )}

      {state === 'processing' && (
        <span className="pointer-events-none absolute -inset-1 rounded-full border border-transparent border-t-ink border-r-accent animate-orb-spin" />
      )}

      <span className="relative w-[72px] h-[72px] rounded-full orb-gradient orb-glow flex items-center justify-center">
        {state === 'listening' || state === 'speaking' ? (
          <span className="flex items-center justify-center gap-1 h-8" aria-hidden="true">
            {activeBars.map((bar, i) => {
              const height = Math.max(6, Math.min(28, Math.round(bar * 0.85)));
              return (
                <span
                  key={i}
                  style={{ height: `${height}px` }}
                  className="w-1 rounded-full bg-surface transition-all duration-75"
                />
              );
            })}
          </span>
        ) : (
          <Mic className="w-7 h-7 text-surface" strokeWidth={2} />
        )}
      </span>
    </button>
  );
}
