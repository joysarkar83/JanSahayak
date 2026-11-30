import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { PerspectiveCamera, View } from '@react-three/drei';
import Orb3D from './Orb3D.jsx';

/**
 * 3D Element #1 (Section 1): Interactive 5x5 Acoustic Monolith Matrix
 * - Responds to pointer tilt & hover proximity
 * - Click emits a radial harmonic wave pulse across all 25 pillars
 */
function VoiceMatrixScene({ interactionRef, isDark }) {
  const groupRef = useRef(null);
  const barRefs = useRef([]);
  const waveAgeRef = useRef(10);
  const prevPulseRef = useRef(0);

  const coords = useMemo(() => {
    const items = [];
    for (let gx = -2; gx <= 2; gx++) {
      for (let gz = -2; gz <= 2; gz++) {
        items.push({ gx, gz, dist: Math.hypot(gx, gz) });
      }
    }
    return items;
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const inter = interactionRef?.current || { x: 0, y: 0, hovered: false, pulse: 0 };

    if (inter.pulse !== prevPulseRef.current) {
      prevPulseRef.current = inter.pulse;
      waveAgeRef.current = 0;
    } else {
      waveAgeRef.current = Math.min(10, waveAgeRef.current + dt * 2.2);
    }

    if (groupRef.current) {
      const targetRotX = 0.58 - inter.y * 0.28;
      const targetRotY = t * 0.22 + inter.x * 0.45;
      groupRef.current.rotation.x += (targetRotX - groupRef.current.rotation.x) * 0.08;
      groupRef.current.rotation.y += (targetRotY - groupRef.current.rotation.y) * 0.08;
    }

    const px = inter.x * 2.2;
    const pz = -inter.y * 2.2;

    barRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const { gx, gz, dist } = coords[idx];
      const baseWave = 0.55 + 0.35 * Math.sin(t * 2.2 - dist * 0.95);
      const pointerDist = Math.hypot(gx * 0.48 - px * 0.45, gz * 0.48 - pz * 0.45);
      const hoverBoost = inter.hovered ? Math.max(0, 1.0 - pointerDist * 0.75) * 0.9 : 0;
      const ripple =
        waveAgeRef.current < 4
          ? Math.exp(-Math.pow(dist - waveAgeRef.current * 1.45, 2) * 1.6) *
            Math.max(0, 1 - waveAgeRef.current * 0.25) *
            1.15
          : 0;

      const scaleY = Math.max(0.28, baseWave + hoverBoost + ripple);
      mesh.scale.y += (scaleY - mesh.scale.y) * 0.18;
      mesh.position.y = (mesh.scale.y - 1) * 0.28;
    });
  });

  const obsidian = '#141413';
  const ivory = '#F3F0E9';

  return (
    <group ref={groupRef} rotation={[0.58, 0.55, 0]}>
      {coords.map((item, idx) => {
        const isCenter = item.gx === 0 && item.gz === 0;
        const checker = (item.gx + item.gz) % 2 === 0;
        const fill = isCenter
          ? '#FF5B2E'
          : isDark
            ? checker
              ? ivory
              : '#2E2D2A'
            : checker
              ? obsidian
              : '#DDD6C7';

        return (
          <mesh
            key={`${item.gx}-${item.gz}`}
            ref={(el) => {
              barRefs.current[idx] = el;
            }}
            position={[item.gx * 0.46, 0, item.gz * 0.46]}
          >
            <boxGeometry args={[0.31, 0.85, 0.31]} />
            <meshStandardMaterial
              color={fill}
              roughness={isCenter ? 0.22 : 0.35}
              metalness={isCenter ? 0.45 : 0.25}
              emissive={isCenter ? '#FF5B2E' : '#000000'}
              emissiveIntensity={isCenter ? 0.25 : 0}
            />
          </mesh>
        );
      })}
    </group>
  );
}

/**
 * 3D Element #2 (Section 2): Interactive Scheme Prism Vault & Orbital Satellites
 * - Pointer position steers tilt; click triggers spin surge and polarity swap
 */
function SchemeVaultScene({ interactionRef, isDark }) {
  const outerRef = useRef(null);
  const ring1Ref = useRef(null);
  const ring2Ref = useRef(null);
  const ring3Ref = useRef(null);
  const surgeRef = useRef(0);
  const prevPulseRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const inter = interactionRef?.current || { x: 0, y: 0, hovered: false, pulse: 0 };

    if (inter.pulse !== prevPulseRef.current) {
      prevPulseRef.current = inter.pulse;
      surgeRef.current = 4.5;
    } else {
      surgeRef.current = Math.max(0, surgeRef.current - dt * 4.0);
    }

    const boost = 1 + surgeRef.current + (inter.hovered ? 0.6 : 0);

    if (outerRef.current) {
      outerRef.current.rotation.y += dt * 0.48 * boost;
      outerRef.current.rotation.x += (-inter.y * 0.45 - outerRef.current.rotation.x) * 0.08;
      outerRef.current.rotation.z += (inter.x * 0.35 - outerRef.current.rotation.z) * 0.08;
    }
    if (ring1Ref.current) ring1Ref.current.rotation.z += dt * 0.65 * boost;
    if (ring2Ref.current) ring2Ref.current.rotation.y -= dt * 0.55 * boost;
    if (ring3Ref.current) ring3Ref.current.rotation.x += dt * 0.5 * boost;
  });

  const primaryMatColor = isDark ? '#F3F0E9' : '#101010';
  const secondaryMatColor = isDark ? '#2B2A27' : '#DFD9CA';

  return (
    <group ref={outerRef}>
      {/* Faceted obsidian/ivory prism core */}
      <mesh>
        <octahedronGeometry args={[0.92, 0]} />
        <meshStandardMaterial
          color={primaryMatColor}
          roughness={0.22}
          metalness={0.62}
        />
      </mesh>
      <mesh>
        <octahedronGeometry args={[1.02, 0]} />
        <meshBasicMaterial color="#FF5B2E" wireframe transparent opacity={0.55} />
      </mesh>

      {/* Orbital Ring 1 with satellite node */}
      <group ref={ring1Ref} rotation={[0.7, 0.2, 0]}>
        <mesh>
          <torusGeometry args={[1.38, 0.025, 16, 72]} />
          <meshStandardMaterial color={primaryMatColor} roughness={0.3} metalness={0.5} />
        </mesh>
        <mesh position={[1.38, 0, 0]}>
          <icosahedronGeometry args={[0.12, 0]} />
          <meshStandardMaterial color="#FF5B2E" emissive="#FF5B2E" emissiveIntensity={0.35} />
        </mesh>
      </group>

      {/* Orbital Ring 2 */}
      <group ref={ring2Ref} rotation={[-0.65, 0.4, 0.8]}>
        <mesh>
          <torusGeometry args={[1.56, 0.02, 16, 72]} />
          <meshStandardMaterial color={secondaryMatColor} roughness={0.35} metalness={0.4} />
        </mesh>
        <mesh position={[-1.56, 0, 0]}>
          <boxGeometry args={[0.16, 0.16, 0.16]} />
          <meshStandardMaterial color={primaryMatColor} roughness={0.25} metalness={0.55} />
        </mesh>
      </group>

      {/* Orbital Ring 3 */}
      <group ref={ring3Ref} rotation={[0.15, -0.9, -0.5]}>
        <mesh>
          <torusGeometry args={[1.22, 0.018, 16, 64]} />
          <meshBasicMaterial color="#FF5B2E" transparent opacity={0.75} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * 3D Element #3 (Section 3): Interactive Triple-Gimbal 14-Script Gyroscope
 * - Pointer controls gimbal tilt angles; click flips axis torque direction
 */
function ScriptGyroScene({ interactionRef, isDark }) {
  const rootRef = useRef(null);
  const gimbalARef = useRef(null);
  const gimbalBRef = useRef(null);
  const gimbalCRef = useRef(null);
  const coreRef = useRef(null);
  const dirRef = useRef(1);
  const impulseRef = useRef(0);
  const prevPulseRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const inter = interactionRef?.current || { x: 0, y: 0, hovered: false, pulse: 0 };

    if (inter.pulse !== prevPulseRef.current) {
      prevPulseRef.current = inter.pulse;
      dirRef.current *= -1;
      impulseRef.current = 3.2;
    } else {
      impulseRef.current = Math.max(0, impulseRef.current - dt * 3.0);
    }

    const mult = dirRef.current * (1 + impulseRef.current + (inter.hovered ? 0.55 : 0));

    if (rootRef.current) {
      rootRef.current.rotation.x += (-inter.y * 0.45 - rootRef.current.rotation.x) * 0.08;
      rootRef.current.rotation.y += (inter.x * 0.55 - rootRef.current.rotation.y) * 0.08;
    }

    if (gimbalARef.current) gimbalARef.current.rotation.y += dt * 0.55 * mult;
    if (gimbalBRef.current) gimbalBRef.current.rotation.x -= dt * 0.72 * mult;
    if (gimbalCRef.current) gimbalCRef.current.rotation.z += dt * 0.88 * mult;
    if (coreRef.current) {
      coreRef.current.rotation.y -= dt * 0.45 * mult;
      coreRef.current.rotation.x += dt * 0.3;
    }
  });

  const ringDark = isDark ? '#F3F0E9' : '#101010';
  const ringMid = isDark ? '#54514B' : '#9C968A';

  return (
    <group ref={rootRef}>
      <group ref={gimbalARef}>
        <mesh>
          <torusGeometry args={[1.45, 0.036, 16, 72]} />
          <meshStandardMaterial color={ringDark} roughness={0.25} metalness={0.6} />
        </mesh>
      </group>

      <group ref={gimbalBRef} rotation={[Math.PI / 3, 0, 0]}>
        <mesh>
          <torusGeometry args={[1.22, 0.032, 16, 72]} />
          <meshStandardMaterial color={ringMid} roughness={0.3} metalness={0.5} />
        </mesh>
      </group>

      <group ref={gimbalCRef} rotation={[0, Math.PI / 4, Math.PI / 3]}>
        <mesh>
          <torusGeometry args={[0.98, 0.028, 16, 64]} />
          <meshStandardMaterial color="#FF5B2E" emissive="#FF5B2E" emissiveIntensity={0.25} roughness={0.25} />
        </mesh>
      </group>

      <group ref={coreRef}>
        <mesh>
          <dodecahedronGeometry args={[0.66, 0]} />
          <meshStandardMaterial color={ringDark} roughness={0.2} metalness={0.68} />
        </mesh>
        <mesh>
          <dodecahedronGeometry args={[0.74, 0]} />
          <meshBasicMaterial color={isDark ? '#FF6B3D' : '#FF5B2E'} wireframe transparent opacity={0.5} />
        </mesh>
      </group>
    </group>
  );
}

export function HeroMicOrbView({ scrollProgressRef, hovered = false, pointerRef = null, isDark = false }) {
  return (
    <View className="w-full h-full">
      <PerspectiveCamera makeDefault position={[0, 0, 5.2]} fov={38} />
      <ambientLight intensity={0.85} />
      <Orb3D
        state="idle"
        level={hovered ? 0.55 : 0.14}
        isDark={isDark}
        scrollProgressRef={scrollProgressRef}
        pointerParallax
        pointerRef={pointerRef}
        scale={0.77}
      />
    </View>
  );
}

export function VoiceMatrix3DView({ interactionRef, isDark = false }) {
  return (
    <View className="w-full h-full">
      <PerspectiveCamera makeDefault position={[0, 0.35, 6.4]} fov={38} />
      <ambientLight intensity={0.9} />
      <directionalLight position={[4, 6, 4]} intensity={1.7} color="#FFFFFF" />
      <pointLight position={[-3, -2, 3]} intensity={1.1} color="#FF5B2E" />
      <group scale={0.67}>
        <VoiceMatrixScene interactionRef={interactionRef} isDark={isDark} />
      </group>
    </View>
  );
}

export function SchemeVault3DView({ interactionRef, isDark = false }) {
  return (
    <View className="w-full h-full">
      <PerspectiveCamera makeDefault position={[0, 0, 5.8]} fov={38} />
      <ambientLight intensity={0.85} />
      <directionalLight position={[3, 4, 4]} intensity={1.65} color="#FFFFFF" />
      <pointLight position={[-3, -2, 2]} intensity={1.25} color="#FF5B2E" />
      <group scale={0.68}>
        <SchemeVaultScene interactionRef={interactionRef} isDark={isDark} />
      </group>
    </View>
  );
}

export function ScriptGyro3DView({ interactionRef, isDark = false }) {
  return (
    <View className="w-full h-full">
      <PerspectiveCamera makeDefault position={[0, 0, 5.6]} fov={38} />
      <ambientLight intensity={0.85} />
      <directionalLight position={[3, 3, 4]} intensity={1.65} color="#FFFFFF" />
      <pointLight position={[-3, 2, 2]} intensity={1.0} color="#FF5B2E" />
      <group scale={0.68}>
        <ScriptGyroScene interactionRef={interactionRef} isDark={isDark} />
      </group>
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
        zIndex: 15
      }}
    >
      <View.Port />
    </Canvas>
  );
}
