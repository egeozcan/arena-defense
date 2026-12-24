import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BackSide,
  BufferGeometry,
  Color,
  type Group,
  IcosahedronGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Random } from '../sim/data';
import { useCalm } from './motion';

export interface SkyMood {
  zenith: string;
  middle: string;
  horizon: string;
  /** Light around the sun and, in `rays`, the strength of its beams. */
  glow: string;
  sun: [number, number, number];
  halo: number;
  rays: number;
  cloud: string;
  shade: string;
  /** How far up the warm horizon reaches. */
  warmth: number;
  /** Which clouds stand in the sky. */
  clouds?: number;
}

export const DAY: SkyMood = {
  zenith: '#1f7bdc',
  middle: '#66bdf2',
  horizon: '#ffe0a6',
  glow: '#fff1c8',
  sun: [-0.52, 0.34, 0.79],
  halo: 0.62,
  rays: 0,
  cloud: '#ffffff',
  shade: '#9fc0ea',
  warmth: 0.2,
};

/** Late afternoon over the building site: deeper blue, gold along the roofs. */
export const LATE: SkyMood = {
  zenith: '#2b74d0',
  middle: '#7fbdec',
  horizon: '#ffd08a',
  glow: '#ffecb8',
  sun: [-0.54, 0.31, 0.78],
  halo: 0.72,
  rays: 0,
  cloud: '#fff6e4',
  shade: '#a9b6e0',
  warmth: 0.26,
  clouds: 0.55,
};

/** Heaped summer clouds with flat bases, merged into one mesh. */
function cloudGeometry(turn: number) {
  const rng = new Random(1207 + Math.round(turn * 100)),
    parts: BufferGeometry[] = [];
  // Bearing from straight ahead (-z), height, distance and size of each cloud.
  const sky: [number, number, number, number][] = [
    [-0.62, 20, 126, 1],
    [-0.27, 35, 124, 0.5],
    [0.06, 23, 128, 1.1],
    [0.36, 38, 122, 0.7],
    [0.62, 21, 126, 1.1],
    [1.25, 32, 124, 1.1],
    [2.0, 25, 124, 1.2],
    [2.7, 36, 124, 1],
    [3.5, 26, 124, 1.3],
    [4.3, 33, 124, 1.1],
    [5.0, 24, 124, 1.2],
  ];
  for (const [from, height, distance, size] of sky) {
    const bearing = from + turn + (rng.next() - 0.5) * 0.5 * turn;
    const puffs = 9;
    // The tallest heap sits off centre, and small puffs tuck in between large ones.
    const peak = (rng.next() - 0.5) * 0.9;
    for (let i = 0; i < puffs; i++) {
      const along = (i / (puffs - 1)) * 2 - 1 + (rng.next() - 0.5) * 0.14;
      const bulk = Math.max(0.42, 1 - Math.abs(along - peak) * 0.66);
      const r = 5.6 * size * bulk * (i % 2 ? 0.66 : 1) * (0.88 + rng.next() * 0.24);
      const puff = new IcosahedronGeometry(r, 3);
      const p = puff.attributes.position;
      const lift = r * (i % 2 ? 0.15 : 0.42);
      for (let k = 0; k < p.count; k++) p.setY(k, Math.max(p.getY(k) + lift, p.getY(k) * 0.12));
      puff.deleteAttribute('uv');
      puff.translate(along * 9.6 * size, height, -distance + (i % 2 ? 2.4 : 0) * size);
      parts.push(puff.rotateY(-bearing));
    }
  }
  // Far behind the mountains stand whole ranges of cloud, one toward each of the long fences.
  for (const [bearing, height, size] of BANKS) heap(parts, rng, bearing, height, size);
  const geometry = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return geometry;
}

/** Bearing, height of the flat foot and size of the great heaps, beyond everything on the ground. */
const BANKS: [number, number, number][] = [
  [Math.PI - 0.5, 24, 1.25],
  [Math.PI - 0.12, 20, 0.7],
  [Math.PI + 0.3, 22, 0.86],
  [Math.PI + 0.78, 24, 1.15],
  [-0.42, 24, 1.1],
  [0.24, 22, 0.8],
  [1.35, 22, 0.9],
  [-1.5, 22, 0.95],
];
/** A thunderhead in fine weather: towers on a broad foot, each a crowd of smaller domes. */
function heap(parts: BufferGeometry[], rng: Random, bearing: number, height: number, size: number) {
  const towers = [
    [-46, 18, 15],
    [-22, 34, 20],
    [4, 52, 25],
    [30, 30, 19],
    [52, 15, 13],
  ];
  for (const [x, high, r] of towers)
    for (let i = 0; i < 11; i++) {
      const up = i / 10,
        // Narrower toward the top, and lumpier the further out it bulges.
        wide = r * (1 - up * 0.62),
        a = i * 2.4 + rng.next(),
        out = i ? wide * 0.62 : 0;
      const puff = new IcosahedronGeometry(
        size * wide * (0.62 + rng.next() * 0.3) * (i ? 0.8 : 1.25),
        4,
      );
      puff.deleteAttribute('uv');
      const [px, py] = [size * (x + Math.cos(a) * out), size * high * up];
      const p = puff.attributes.position;
      // The foot of a cloud is level.
      for (let k = 0; k < p.count; k++) p.setY(k, Math.max(p.getY(k) + py, p.getY(k) * 0.06));
      puff.translate(px, height, -270 + Math.sin(a) * out * size * 0.6);
      parts.push(puff.rotateY(-bearing));
    }
}

const cloudVertex = /* glsl */ `
  varying vec3 vN;
  varying vec3 vP;
  void main() {
    vN = normal;
    vec4 world = modelMatrix * vec4(position, 1.0);
    // The sky goes with the camera, or a drive across the arena runs into its far plane.
    world.xz += cameraPosition.xz;
    vP = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const cloudFragment = /* glsl */ `
  uniform vec3 lit;
  uniform vec3 shade;
  uniform vec3 horizon;
  uniform vec3 glow;
  uniform vec3 sun;
  varying vec3 vN;
  varying vec3 vP;
  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vP);
    float light = dot(n, normalize(vec3(sun.x, max(sun.y, 0.45), sun.z * 0.35))) * 0.5 + 0.5;
    vec3 color = mix(shade, lit, smoothstep(0.34, 0.66, light + n.y * 0.12));
    // Thin edges let the light through, most of all near the sun.
    float near = pow(max(dot(-v, sun), 0.0), 6.0);
    float edge = 1.0 - max(dot(n, v), 0.0);
    color = mix(color, glow, smoothstep(0.35, 0.95, edge) * (0.25 + 0.2 * near));
    // In front of the sun the whole of it glows, not only its outline.
    color = mix(color, glow, near * 0.6);
    color = mix(horizon, color, smoothstep(0.02, 0.22, normalize(vP - cameraPosition).y) * 0.8 + 0.1);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }`;

/** Painted toy-box sky for the views that show a horizon: title, victory and driving. */
export function SkyDome({ mood = DAY }: { mood?: SkyMood }) {
  const clouds = useRef<Group>(null);
  const calm = useCalm();
  const parts = useMemo(() => {
    const uniform = (hex: string) => ({ value: new Color(hex) });
    const sun = { value: new Vector3(...mood.sun).normalize() };
    const horizon = uniform(mood.horizon),
      glow = uniform(mood.glow);
    return {
      cloudShape: cloudGeometry(mood.clouds ?? 0),
      clouds: new ShaderMaterial({
        fog: false,
        uniforms: { lit: uniform(mood.cloud), shade: uniform(mood.shade), horizon, glow, sun },
        vertexShader: cloudVertex,
        fragmentShader: cloudFragment,
      }),
      dome: new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          zenith: uniform(mood.zenith),
          middle: uniform(mood.middle),
          horizon,
          glow,
          sun,
          halo: { value: mood.halo },
          rays: { value: mood.rays },
          warmth: { value: mood.warmth },
        },
        vertexShader: /* glsl */ `varying vec3 vDir;
          void main() {
            vDir = position;
            // Centred on the camera and pinned just inside the far plane.
            gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
            gl_Position.z = gl_Position.w * 0.99999;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 zenith; uniform vec3 middle; uniform vec3 horizon; uniform vec3 glow;
          uniform vec3 sun; uniform float halo; uniform float rays; uniform float warmth;
          varying vec3 vDir;
          void main() {
            vec3 dir = normalize(vDir);
            vec3 sky = mix(horizon, middle, smoothstep(0.0, warmth, dir.y));
            sky = mix(sky, zenith, smoothstep(warmth * 0.75, 0.7, dir.y));
            float d = max(dot(dir, sun), 0.0);
            float light = 0.55 * pow(d, 5.0) + 0.6 * pow(d, 42.0) + 0.9 * smoothstep(0.9975, 0.9986, d);
            if (rays > 0.0) {
              // Beams fan out from the sun behind everything on the set.
              vec3 side = normalize(cross(sun, vec3(0.0, 1.0, 0.0)));
              vec3 off = dir - sun * d;
              float turn = atan(dot(off, cross(side, sun)), dot(off, side));
              float beam = sin(turn * 9.0 + 0.6) * 0.5 + sin(turn * 17.0 + 2.1) * 0.32 + sin(turn * 5.0) * 0.3;
              light += rays * smoothstep(0.0, 0.9, beam) * pow(d, 9.0);
            }
            sky = mix(sky, glow, min(light * halo, 1.0));
            // Dither, or the long gradient shows bands.
            sky += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 160.0;
            gl_FragColor = vec4(sky, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    };
  }, [mood]);
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  useFrame(({ clock }) => {
    if (clouds.current) clouds.current.rotation.y = calm ? 0 : -clock.elapsedTime * 0.0012;
  });
  return (
    <>
      <mesh renderOrder={-2} frustumCulled={false} material={parts.dome}>
        <sphereGeometry args={[140, 32, 20]} />
      </mesh>
      <group ref={clouds}>
        <mesh geometry={parts.cloudShape} material={parts.clouds} frustumCulled={false} />
      </group>
    </>
  );
}
