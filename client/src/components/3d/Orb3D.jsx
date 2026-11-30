import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uAmplitude;
  uniform float uFrequency;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying float vDisplacement;

  // Compact 3D Simplex Noise (Ashima Arts / Stefan Gustavson)
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  void main() {
    float n = snoise(position * uFrequency + vec3(uTime * 0.45, uTime * 0.3, -uTime * 0.35));
    float breath = sin(uTime * 1.4) * 0.025;
    float disp = n * uAmplitude + breath;
    vec3 displaced = position + normal * disp;
    vDisplacement = n;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPosition = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uLevel;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying float vDisplacement;

  void main() {
    vec3 viewDir = normalize(vViewPosition);
    vec3 norm = normalize(vNormal);
    float fresnel = pow(1.0 - max(0.0, dot(viewDir, norm)), 2.2);

    vec3 cViolet = vec3(0.427, 0.298, 1.000); // #6D4CFF
    vec3 cMagenta = vec3(0.851, 0.275, 0.937); // #D946EF
    vec3 cOrange = vec3(1.000, 0.478, 0.180);  // #FF7A2E

    float gradT = clamp(0.5 + 0.5 * sin(vNormal.y * 2.1 + vDisplacement * 1.8 + uTime * 0.35), 0.0, 1.0);
    vec3 midMix = mix(cViolet, cMagenta, smoothstep(0.0, 0.55, gradT));
    vec3 baseColor = mix(midMix, cOrange, smoothstep(0.45, 1.0, gradT));

    // Soft rim glow intensified by speech/mic level
    vec3 rimColor = mix(cMagenta, vec3(1.0, 0.92, 0.88), 0.35 + uLevel * 0.35);
    vec3 finalColor = mix(baseColor, rimColor, fresnel * (0.72 + uLevel * 0.28));
    finalColor += rimColor * fresnel * (0.28 + uLevel * 0.35);

    gl_FragColor = vec4(finalColor, 0.96);
  }
`;

/**
 * Reusable 3D audio-reactive orb + ~400 dot-matrix orbital ring particles.
 */
export default function Orb3D({
  state = 'idle',
  level = 0,
  scrollProgressRef = null,
  pointerParallax = true,
  scale = 1
}) {
  const groupRef = useRef(null);
  const ringRef = useRef(null);
  const { invalidate, pointer, camera } = useThree();

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uAmplitude: { value: 0.06 },
      uFrequency: { value: 1.45 },
      uLevel: { value: 0 }
    }),
    []
  );

  // ~400 dot-matrix particles arranged in a ring around the orb
  const ringPositions = useMemo(() => {
    const count = 400;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      const radialJitter = ((i % 7) - 3) * 0.022;
      const r = 1.52 + radialJitter;
      const y = (((i * 13) % 11) - 5) * 0.015;
      arr[i * 3] = Math.cos(t) * r;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = Math.sin(t) * r;
    }
    return arr;
  }, []);

  const smoothedLevelRef = useRef(0);

  // Request re-render when discrete state/level props update (helps demand frameloop)
  useEffect(() => {
    invalidate();
  }, [state, level, invalidate]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    uniforms.uTime.value += dt * (state === 'processing' ? 2.1 : 1.0);

    const targetLevel = Math.max(0, Math.min(1, level));
    smoothedLevelRef.current += (targetLevel - smoothedLevelRef.current) * 0.18;
    uniforms.uLevel.value = smoothedLevelRef.current;

    let targetAmp = 0.055;
    let targetFreq = 1.35;
    if (state === 'listening') {
      targetAmp = 0.075 + smoothedLevelRef.current * 0.24;
      targetFreq = 1.6 + smoothedLevelRef.current * 0.7;
    } else if (state === 'speaking') {
      targetAmp = 0.08 + smoothedLevelRef.current * 0.28;
      targetFreq = 1.7 + smoothedLevelRef.current * 0.8;
    } else if (state === 'processing') {
      targetAmp = 0.11;
      targetFreq = 2.2;
    }

    uniforms.uAmplitude.value += (targetAmp - uniforms.uAmplitude.value) * 0.14;
    uniforms.uFrequency.value += (targetFreq - uniforms.uFrequency.value) * 0.12;

    const scrollP = scrollProgressRef?.current ?? 0;

    if (groupRef.current) {
      const spinSpeed = state === 'processing' ? 1.45 : 0.22;
      groupRef.current.rotation.y += dt * spinSpeed;

      if (pointerParallax) {
        const px = pointer.x * 0.18;
        const py = pointer.y * 0.14;
        groupRef.current.rotation.x += (py + scrollP * 0.65 - groupRef.current.rotation.x) * 0.08;
        groupRef.current.rotation.z += (-px - groupRef.current.rotation.z) * 0.08;
      }
    }

    if (ringRef.current) {
      const ringSpeed = state === 'processing' ? 1.85 : 0.3;
      ringRef.current.rotation.y -= dt * ringSpeed;
      ringRef.current.rotation.x = 0.42 + scrollP * 0.45;
      ringRef.current.rotation.z = -0.22 + Math.sin(uniforms.uTime.value * 0.4) * 0.06;
    }

    if (scrollProgressRef) {
      const targetZ = 4.2 - scrollP * 0.85;
      const targetX = Math.sin(scrollP * Math.PI) * 0.45;
      camera.position.z += (targetZ - camera.position.z) * 0.08;
      camera.position.x += (targetX - camera.position.x) * 0.08;
      camera.lookAt(0, 0, 0);
    }
  });

  return (
    <group ref={groupRef} scale={scale}>
      <mesh>
        <icosahedronGeometry args={[1, 64]} />
        <shaderMaterial
          vertexShader={VERTEX_SHADER}
          fragmentShader={FRAGMENT_SHADER}
          uniforms={uniforms}
          transparent
        />
      </mesh>

      <points ref={ringRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={ringPositions.length / 3}
            array={ringPositions}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          color={state === 'processing' ? '#FF5B2E' : '#8B5CF6'}
          size={0.032}
          sizeAttenuation
          transparent
          opacity={0.75}
        />
      </points>
    </group>
  );
}
