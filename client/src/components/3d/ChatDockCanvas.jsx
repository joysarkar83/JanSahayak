import { useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Mic } from 'lucide-react';
import Orb3D from './Orb3D.jsx';

/**
 * 96px Three.js orb button in the chat bottom dock (max one Canvas on ChatPage).
 */
export default function ChatDockCanvas({
  state = 'idle',
  level = 0,
  isDark = false,
  onClick,
  ariaLabel = 'Toggle voice'
}) {
  const [tabVisible, setTabVisible] = useState(() =>
    typeof document !== 'undefined' ? !document.hidden : true
  );

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const isActive = tabVisible && state !== 'idle';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="relative w-24 h-24 shrink-0 rounded-full flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 transition-transform duration-150 active:scale-95"
    >
      <div className="w-24 h-24 pointer-events-none">
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0, 4.7], fov: 38 }}
          frameloop={isActive ? 'always' : 'demand'}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        >
          <Orb3D state={state} level={level} isDark={isDark} pointerParallax={false} scale={0.78} />
        </Canvas>
      </div>

      {state === 'idle' && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Mic className="w-6 h-6 text-bg drop-shadow" strokeWidth={2.2} />
        </span>
      )}
    </button>
  );
}
