import { useEffect, useState } from 'react';

function detectWebGL() {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function evaluate3DCapability() {
  if (typeof window === 'undefined') {
    return { is3DCapable: false, prefersReducedMotion: true };
  }
  const prefersReducedMotion = Boolean(
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 8;
  const mem = typeof navigator.deviceMemory === 'number' ? navigator.deviceMemory : 4;
  const webgl = detectWebGL();

  const is3DCapable = !prefersReducedMotion && cores > 4 && mem > 2 && webgl;
  return { is3DCapable, prefersReducedMotion };
}

export function use3DCapable() {
  const [state, setState] = useState(() => evaluate3DCapability());

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = () => setState(evaluate3DCapability());
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return state;
}
