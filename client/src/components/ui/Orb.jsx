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
        <span className="pointer-events-none absolute w-[220px] h-[220px] rounded-full border border-border/80" />
        <span className="pointer-events-none absolute w-[184px] h-[184px] rounded-full border border-border" />
        <span className="pointer-events-none absolute w-[156px] h-[156px] rounded-full border border-ink/15" />

        <div className="relative w-[132px] h-[132px] rounded-full orb-gradient orb-glow animate-orb-slow flex items-center justify-center">
          <Mic className="w-9 h-9 text-bg" strokeWidth={1.85} />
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
                  className="w-1 rounded-full bg-bg transition-all duration-75"
                />
              );
            })}
          </span>
        ) : (
          <Mic className="w-7 h-7 text-bg" strokeWidth={2} />
        )}
      </span>
    </button>
  );
}
