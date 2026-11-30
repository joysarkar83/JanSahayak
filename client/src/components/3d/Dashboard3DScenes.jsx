import { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { PerspectiveCamera, View } from '@react-three/drei';
import Orb3D from './Orb3D.jsx';

function SpinningCrystal() {
  const meshRef = useRef(null);
  const ringRef = useRef(null);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (meshRef.current) {
      meshRef.current.rotation.y += dt * 0.55;
      meshRef.current.rotation.x += dt * 0.25;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z -= dt * 0.4;
      ringRef.current.rotation.x = 0.65;
    }
  });

  return (
    <group>
      <mesh ref={meshRef}>
        <octahedronGeometry args={[1.05, 0]} />
        <meshStandardMaterial
          color="#6D4CFF"
          emissive="#D946EF"
          emissiveIntensity={0.38}
          roughness={0.22}
          metalness={0.65}
          wireframe={false}
        />
      </mesh>
      <mesh ref={ringRef}>
        <torusGeometry args={[1.45, 0.035, 16, 64]} />
        <meshBasicMaterial color="#FF7A2E" transparent opacity={0.85} />
      </mesh>
    </group>
  );
}

function ScrollTorusKnot({ scrollProgressRef }) {
  const knotRef = useRef(null);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const p = scrollProgressRef?.current ?? 0;
    if (knotRef.current) {
      knotRef.current.rotation.y += dt * 0.45;
      knotRef.current.rotation.x = p * Math.PI * 1.2;
      knotRef.current.rotation.z = Math.sin(p * Math.PI) * 0.4;
    }
  });

  return (
    <mesh ref={knotRef}>
      <torusKnotGeometry args={[0.78, 0.22, 96, 16]} />
      <meshStandardMaterial
        color="#D946EF"
        emissive="#FF5B2E"
        emissiveIntensity={0.3}
        roughness={0.28}
        metalness={0.55}
        wireframe
      />
    </mesh>
  );
}

function PolyGlobe() {
  const globeRef = useRef(null);
  const innerRef = useRef(null);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (globeRef.current) {
      globeRef.current.rotation.y += dt * 0.35;
      globeRef.current.rotation.z = 0.18;
    }
    if (innerRef.current) {
      innerRef.current.rotation.y -= dt * 0.5;
    }
  });

  return (
    <group>
      <mesh ref={globeRef}>
        <icosahedronGeometry args={[1.1, 2]} />
        <meshBasicMaterial color="#6D4CFF" wireframe transparent opacity={0.7} />
      </mesh>
      <mesh ref={innerRef}>
        <icosahedronGeometry args={[0.68, 1]} />
        <meshStandardMaterial
          color="#FF7A2E"
          emissive="#FF5B2E"
          emissiveIntensity={0.45}
          roughness={0.25}
          metalness={0.6}
        />
      </mesh>
    </group>
  );
}

export function HeroOrbView({ scrollProgressRef, hovered = false }) {
  return (
    <View className="w-full h-full">
      <PerspectiveCamera makeDefault position={[0, 0, 4.1]} fov={42} />
      <ambientLight intensity={0.8} />
      <Orb3D
        state="idle"
        level={hovered ? 0.45 : 0.12}
        scrollProgressRef={scrollProgressRef}
        pointerParallax
        scale={1.06}
      />
    </View>
  );
}

export function SchemesCrystalView() {
  return (
    <View className="w-full h-full">
      <PerspectiveCamera makeDefault position={[0, 0, 4.0]} fov={40} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[3, 4, 3]} intensity={1.6} color="#FFFFFF" />
      <pointLight position={[-3, -2, 2]} intensity={1.2} color="#FF7A2E" />
      <SpinningCrystal />
    </View>
  );
}

export function StepsTorusView({ scrollProgressRef }) {
  return (
    <View className="w-full h-full">
      <PerspectiveCamera makeDefault position={[0, 0, 3.8]} fov={40} />
      <ambientLight intensity={0.8} />
      <directionalLight position={[2, 3, 4]} intensity={1.5} />
      <ScrollTorusKnot scrollProgressRef={scrollProgressRef} />
    </View>
  );
}

export function GlobePolyView() {
  return (
    <View className="w-full h-full">
      <PerspectiveCamera makeDefault position={[0, 0, 3.8]} fov={40} />
      <ambientLight intensity={0.8} />
      <directionalLight position={[3, 2, 3]} intensity={1.5} color="#FFFFFF" />
      <PolyGlobe />
    </View>
  );
}

/**
 * Single shared WebGL Canvas for all Dashboard <View> sections.
 */
export default function DashboardCanvasPort({ eventSourceRef }) {
  const [tabVisible, setTabVisible] = useState(() =>
    typeof document !== 'undefined' ? !document.hidden : true
  );

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  return (
    <Canvas
      eventSource={eventSourceRef}
      dpr={[1, 1.5]}
      frameloop={tabVisible ? 'always' : 'demand'}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        pointerEvents: 'none',
        zIndex: 5
      }}
    >
      <View.Port />
    </Canvas>
  );
}
