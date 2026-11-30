import { useRef, useState } from 'react';
import { motion } from 'framer-motion';

/**
 * Subtle magnetic pull toward pointer for primary CTA wrappers.
 */
export default function MagneticButton({ children, className = '' }) {
  const ref = useRef(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handleMove = (e) => {
    if (!ref.current) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const rect = ref.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = Math.max(-8, Math.min(8, (e.clientX - cx) * 0.16));
    const dy = Math.max(-6, Math.min(6, (e.clientY - cy) * 0.16));
    setOffset({ x: dx, y: dy });
  };

  return (
    <motion.div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={() => setOffset({ x: 0, y: 0 })}
      animate={{ x: offset.x, y: offset.y }}
      transition={{ type: 'spring', stiffness: 320, damping: 22 }}
      className={`inline-block ${className}`}
    >
      {children}
    </motion.div>
  );
}
