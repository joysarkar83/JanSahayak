export default function Chip({ tone = 'default', className = '', children }) {
  const tones = {
    default: 'bg-bg text-ink border border-border',
    muted: 'bg-bg text-muted border border-border',
    success: 'bg-success/10 text-success border border-success/25',
    danger: 'bg-danger/10 text-danger border border-danger/25',
    accent: 'bg-accent/10 text-accent border border-accent/25'
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${
        tones[tone] || tones.default
      } ${className}`}
    >
      {children}
    </span>
  );
}
