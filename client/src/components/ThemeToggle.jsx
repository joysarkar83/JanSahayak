import { Moon, Sun } from 'lucide-react';

export default function ThemeToggle({ isDark, onToggle, className = '' }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? 'Switch to Ivory light mode' : 'Switch to Obsidian dark mode'}
      title={isDark ? 'Ivory Light Mode' : 'Obsidian Dark Mode'}
      className={`min-h-[40px] px-3 rounded-full border border-border bg-bg/70 hover:bg-panel text-ink inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${className}`}
    >
      {isDark ? (
        <>
          <Sun className="w-3.5 h-3.5 text-accent" />
          <span className="hidden sm:inline">Ivory</span>
        </>
      ) : (
        <>
          <Moon className="w-3.5 h-3.5 text-ink" />
          <span className="hidden sm:inline">Obsidian</span>
        </>
      )}
    </button>
  );
}
