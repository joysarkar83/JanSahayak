import { Moon, Sun } from 'lucide-react';

export default function ThemeToggle({ isDark, onToggle, className = '' }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      onClick={onToggle}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`relative h-[36px] w-[68px] p-1 rounded-full border border-border bg-bg/80 hover:border-ink/40 inline-flex items-center justify-between transition-colors shrink-0 ${className}`}
    >
      <span
        aria-hidden="true"
        className={`w-[26px] h-[26px] rounded-full flex items-center justify-center transition-colors ${
          !isDark ? 'bg-ink text-bg shadow-sm' : 'text-muted'
        }`}
      >
        <Sun className="w-3.5 h-3.5" />
      </span>
      <span
        aria-hidden="true"
        className={`w-[26px] h-[26px] rounded-full flex items-center justify-center transition-colors ${
          isDark ? 'bg-ink text-bg shadow-sm' : 'text-muted'
        }`}
      >
        <Moon className="w-3.5 h-3.5" />
      </span>
    </button>
  );
}
