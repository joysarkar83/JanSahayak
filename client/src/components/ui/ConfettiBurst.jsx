import { motion } from 'framer-motion';

const COLORS = ['#6D4CFF', '#D946EF', '#FF7A2E', '#16A34A', '#FF5B2E'];

export default function ConfettiBurst({ active = false }) {
  if (!active) return null;

  const particles = Array.from({ length: 28 }, (_, i) => {
    const angle = (i / 28) * Math.PI * 2;
    const distance = 90 + (i % 5) * 32;
    return {
      id: i,
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance - 40,
      rotate: (i % 2 === 0 ? 1 : -1) * (120 + i * 18),
      color: COLORS[i % COLORS.length]
    };
  });

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
    >
      {particles.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0.4, opacity: 1, rotate: 0 }}
          animate={{ x: p.x, y: p.y, scale: 1, opacity: 0, rotate: p.rotate }}
          transition={{ duration: 1.15, ease: 'easeOut' }}
          style={{ backgroundColor: p.color }}
          className="absolute w-2.5 h-2.5 rounded-sm"
        />
      ))}
    </div>
  );
}
