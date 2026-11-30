import { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import Orb3D from './Orb3D.jsx';

/**
 * Single full-width Canvas on the landing page.
 * Pauses rendering when tab is hidden or offscreen; uses demand frameloop when idle.
 */
export default function LandingCanvas({ scrollProgressRef, className = '' }) {
  const containerRef = useRef(null);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(() =>
    typeof document !== 'undefined' ? !document.hidden : true
  );
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        setInView(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.02 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Gentle periodic breathing tick when visible and idle
  const active = tabVisible && inView;

  return (
    <div
      ref={containerRef}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      className={`w-full h-full ${className}`}
      aria-hidden="true"
    >
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 0, 4.2], fov: 42 }}
        frameloop={active && hovered ? 'always' : active ? 'always' : 'demand'}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      >
        <ambientLight intensity={0.7} />
        <Orb3D state="idle" level={hovered ? 0.25 : 0.08} scrollProgressRef={scrollProgressRef} pointerParallax />
      </Canvas>
    </div>
  );
}
