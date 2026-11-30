/**
 * Subtle Dynamic Moving Background rendered behind the main dashboard frame.
 * Adapts automatically to Ivory (#F3F0E9) light mode and Obsidian (#101010) dark mode.
 */
export default function DynamicBackground({ isDark = false }) {
  const dotColor = isDark ? 'rgba(243, 240, 233, 0.08)' : 'rgba(16, 16, 16, 0.075)';
  const ringStroke = isDark ? 'rgba(243, 240, 233, 0.06)' : 'rgba(16, 16, 16, 0.055)';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] z-0"
    >
      {/* Drifting dot-matrix field */}
      <div
        className="absolute inset-0 animate-bg-grid opacity-75"
        style={{
          backgroundImage: `radial-gradient(${dotColor} 1.25px, transparent 1.25px)`,
          backgroundSize: '48px 48px'
        }}
      />

      {/* Organic kinetic aura blobs */}
      <div
        className="absolute -top-28 -start-24 w-[460px] h-[460px] rounded-full blur-3xl animate-bg-drift-a"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(243, 240, 233, 0.08) 0%, rgba(255, 107, 61, 0.06) 45%, transparent 72%)'
            : 'radial-gradient(circle, rgba(16, 16, 16, 0.07) 0%, rgba(255, 91, 46, 0.07) 45%, transparent 72%)'
        }}
      />
      <div
        className="absolute top-[36%] -end-28 w-[500px] h-[500px] rounded-full blur-3xl animate-bg-drift-b"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(255, 107, 61, 0.07) 0%, rgba(243, 240, 233, 0.05) 48%, transparent 74%)'
            : 'radial-gradient(circle, rgba(255, 91, 46, 0.06) 0%, rgba(16, 16, 16, 0.06) 48%, transparent 74%)'
        }}
      />
      <div
        className="absolute -bottom-28 start-[18%] w-[440px] h-[440px] rounded-full blur-3xl animate-bg-drift-a"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(243, 240, 233, 0.06) 0%, transparent 70%)'
            : 'radial-gradient(circle, rgba(16, 16, 16, 0.055) 0%, transparent 70%)'
        }}
      />

      {/* Subtle architectural orbital rings */}
      <svg
        viewBox="0 0 1200 1200"
        fill="none"
        className="absolute inset-x-0 top-0 w-full h-[900px] opacity-80"
        preserveAspectRatio="xMidYMin slice"
      >
        <circle cx="600" cy="310" r="240" stroke={ringStroke} strokeWidth="1" strokeDasharray="6 8" />
        <circle cx="600" cy="310" r="390" stroke={ringStroke} strokeWidth="1" />
        <circle cx="600" cy="310" r="540" stroke={ringStroke} strokeWidth="1" strokeDasharray="3 12" />
      </svg>
    </div>
  );
}
