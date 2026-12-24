import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Color,
  CustomBlending,
  DstColorFactor,
  Vector2,
  ZeroFactor,
  type BufferGeometry,
  type DirectionalLight,
  type HemisphereLight,
  type Mesh,
  type ShaderMaterial,
} from 'three';
import type { ArenaKind } from '../sim/data';
import type { SimView } from '../ui/sim-client';
import { useCalm, useQuality } from './motion';
import { turnSun } from './sunlight';

interface Mood {
  key: string;
  sky: string;
  /** Light thrown back by the ground. */
  bounce: string;
  power: number;
  sun: [number, number, number];
}
/** Late morning on the farm, a golden afternoon on the building site. */
const MOODS: Record<ArenaKind, Mood> = {
  barn: { key: '#ffe2b4', sky: '#bccff2', bounce: '#7d7050', power: 5.1, sun: [-24, 25, 15] },
  yard: { key: '#ffd296', sky: '#bac9f2', bounce: '#94724e', power: 5.3, sun: [-25, 23, 17] },
};
/**
 * From the seat of a machine the sun stands low over the southern fence, where most drives begin:
 * long shadows run toward the player, and everything ahead has a rim of light.
 */
export const DRIVEN: Record<ArenaKind, Partial<Mood>> = {
  barn: { key: '#ffd796', sky: '#b9d3ff', bounce: '#b98a56', power: 5.4, sun: [-18, 15.5, 25] },
  yard: { key: '#ffcf8e', sky: '#b6ccff', bounce: '#b38a60', power: 5.4, sun: [-19, 15, 25] },
};
const RUSH = { key: '#ffd593', sky: '#f3dcc4' };

/**
 * Dusk on the ground during a Pop Rush, seen from above: the floor steps back, while
 * vehicles, balloons and the light trails stand on it at full strength.
 */
export function RushDusk({ sim, width, depth }: { sim: SimView; width: number; depth: number }) {
  const ref = useRef<Mesh<BufferGeometry, ShaderMaterial>>(null);
  const uniforms = useMemo(
    () => ({ extent: { value: new Vector2() }, strength: { value: 0 } }),
    [],
  );
  uniforms.extent.value.set(width / 2, depth / 2);
  useFrame((_, delta) => {
    if (!ref.current) return;
    const goal = sim.rhythm.active(sim.tick) ? 1 : 0,
      now = ref.current.material.uniforms.strength;
    now.value += (goal - now.value) * (1 - Math.exp(-Math.min(delta, 0.1) * 5));
    ref.current.visible = now.value > 0.01;
  });
  const reach = 40;
  return (
    <mesh
      ref={ref}
      position={[width / 2, 0.058, depth / 2]}
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={0.5}
      visible={false}
      raycast={() => null}
    >
      <planeGeometry args={[width + reach * 2, depth + reach * 2]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        toneMapped={false}
        // Multiplied, so that the painting of the floor keeps its contrast.
        blending={CustomBlending}
        blendSrc={DstColorFactor}
        blendDst={ZeroFactor}
        uniforms={uniforms}
        vertexShader={`varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`}
        fragmentShader={`uniform vec2 extent; uniform float strength; varying vec2 at;
          void main() {
            float d = length(max(abs(at) - extent, 0.0));
            vec3 tint = mix(vec3(0.74, 0.7, 0.83), vec3(0.83, 0.83, 0.9), smoothstep(0.0, 5.0, d));
            float a = smoothstep(${reach}.0, 8.0, d) * strength;
            gl_FragColor = vec4(mix(vec3(1.0), tint, a), 1.0);
          }`}
      />
    </mesh>
  );
}

/** Warm sun, cool sky. Pop Rush pushes the whole arena toward gold. */
export function Lighting({
  sim,
  kind,
  width,
  depth,
  driven,
}: {
  sim: SimView | null;
  kind: ArenaKind;
  driven: boolean;
  width: number;
  depth: number;
}) {
  const key = useRef<DirectionalLight>(null),
    fill = useRef<HemisphereLight>(null);
  const warmth = useRef(0);
  const calm = useCalm();
  const quality = useQuality();
  const mood = useMemo(() => ({ ...MOODS[kind], ...(driven && DRIVEN[kind]) }), [kind, driven]);
  const colors = useMemo(
    () => ({
      key: [new Color(mood.key), new Color(RUSH.key)],
      sky: [new Color(mood.sky), new Color(RUSH.sky)],
    }),
    [mood],
  );
  useFrame((_, delta) => {
    if (!key.current || !fill.current) return;
    const goal = sim?.rhythm.active(sim.tick) ? 1 : 0;
    warmth.current += (goal - warmth.current) * (1 - Math.exp(-Math.min(delta, 0.1) * 6));
    const t = warmth.current;
    key.current.color.lerpColors(colors.key[0], colors.key[1], t);
    key.current.intensity = mood.power + t * (calm ? 0.15 : 0.35);
    fill.current.color.lerpColors(colors.sky[0], colors.sky[1], t);
  });
  useLayoutEffect(() => turnSun(mood.sun), [mood]);
  // Shadow texels are spent on the arena and the trees right beside it.
  const reach = Math.hypot(width, depth) / 2 + 3;
  return (
    <>
      <ambientLight intensity={driven ? 0.26 : 0.36} color={driven ? '#b9c8ff' : '#e2d2ea'} />
      <hemisphereLight
        key={`${kind}${driven}`}
        ref={fill}
        args={[mood.sky, mood.bounce, driven ? 0.95 : 0.86]}
      />
      <directionalLight
        key={`${kind}${reach}${driven}`}
        ref={key}
        position={mood.sun}
        intensity={mood.power}
        color={mood.key}
        castShadow={quality === 'high'}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-reach}
        shadow-camera-right={reach}
        shadow-camera-top={reach}
        shadow-camera-bottom={-reach}
        shadow-camera-near={-40}
        shadow-camera-far={110}
        shadow-normalBias={0.04}
        shadow-bias={-0.0002}
        shadow-radius={2}
      />
      <directionalLight
        position={[22, 14, -20]}
        intensity={0.55}
        color={driven ? '#9fd0ff' : '#cfcdee'}
      />
      {/* Bright ground and sky opposite the sun give form to the sides that it does not reach. */}
      {driven && <directionalLight position={[9, 9, -16]} intensity={0.72} color="#e6e2ea" />}
    </>
  );
}
