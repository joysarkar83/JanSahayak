export default function Button({
  variant = 'primary',
  className = '',
  children,
  type = 'button',
  ...props
}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-full min-h-[48px] px-5 py-2.5 text-base font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 disabled:opacity-45 disabled:pointer-events-none';

  const variants = {
    primary: 'bg-ink text-bg hover:bg-ink/90',
    cta: 'bg-accent text-[#FAF8F3] hover:bg-accent/90',
    secondary: 'bg-surface text-ink border border-border hover:border-ink/45 hover:bg-panel/60'
  };

  return (
    <button
      type={type}
      className={`${base} ${variants[variant] || variants.primary} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
