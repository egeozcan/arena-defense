import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BackSide,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  type Group,
  ShaderMaterial,
  Vector3,
} from 'three';
import { CLOUD_GRID, cloudAtlas } from './cloud-paint';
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
  shade: '#86afe8',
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

/** One cloud: bearing from straight ahead (-z), height of its foot, distance, width, picture. */
type Cloud = [number, number, number, number, number];
/** Great heaps beyond everything on the ground, and lighter company closer by. */
const SKY: Cloud[] = [
  // Toward the southern fence, where most drives look.
  [Math.PI - 0.62, 17, 290, 210, 0],
  [Math.PI - 0.2, 14, 290, 190, 2],
  [Math.PI + 0.27, 16, 290, 200, 3],
  [Math.PI + 0.74, 17, 290, 220, 1],
  [Math.PI - 0.36, 78, 280, 66, 6],
  [Math.PI + 0.12, 92, 280, 84, 4],
  [Math.PI + 0.52, 84, 280, 58, 7],
  [Math.PI - 0.92, 74, 280, 92, 5],
  // Behind the barn and the building site.
  [-0.5, 17, 290, 210, 1],
  [-0.05, 14, 290, 200, 3],
  [0.42, 17, 290, 200, 0],
  [-0.24, 82, 280, 80, 5],
  [0.2, 96, 280, 64, 6],
  [0.66, 78, 280, 88, 4],
  // Along the short sides.
  [1.02, 14, 290, 200, 2],
  [1.5, 17, 290, 210, 1],
  [2.0, 14, 290, 190, 3],
  [1.24, 80, 280, 76, 7],
  [1.78, 90, 280, 84, 4],
  [-1.0, 14, 290, 190, 2],
  [-1.5, 17, 290, 210, 0],
  [-2.02, 14, 290, 200, 3],
  [-1.26, 88, 280, 84, 5],
  [-1.8, 78, 280, 70, 6],
];

/** Every cloud stands upright and faces the middle of the arena, the far ones first. */
function cloudGeometry(turn: number) {
  const at: number[] = [],
    uv: number[] = [],
    side: number[] = [],
    index: number[] = [];
  const [across, down] = CLOUD_GRID;
  for (const [n, [from, foot, distance, wide, picture]] of SKY.entries()) {
    const bearing = from + turn * 0.35,
      [sin, cos] = [Math.sin(bearing), Math.cos(bearing)],
      flip = n % 3 === 1 ? -1 : 1,
      high = wide / 2;
    // The foot of the picture is a little above its lower edge.
    const low = foot - high * 0.13;
    for (const [x, y] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      at.push(
        sin * distance + (cos * x * wide) / 2,
        low + y * high,
        -cos * distance + (sin * x * wide) / 2,
      );
      uv.push(
        ((picture % across) + 0.5 + x * flip * 0.498) / across,
        (Math.floor(picture / across) + 0.004 + y * 0.992) / down,
      );
      side.push(cos * flip, 0, sin * flip);
    }
    const k = n * 4;
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('aSide', new Float32BufferAttribute(side, 3));
  g.setIndex(index);
  return g;
}

const cloudVertex = /* glsl */ `
  attribute vec3 aSide;
  varying vec3 vSide;
  varying vec3 vP;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vSide = mat3(modelMatrix) * aSide;
    vec4 world = modelMatrix * vec4(position, 1.0);
    // The sky goes with the camera, or a drive across the arena runs into its far plane.
    world.xz += cameraPosition.xz;
    vP = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const cloudFragment = /* glsl */ `
  uniform sampler2D relief;
  uniform vec3 lit;
  uniform vec3 shade;
  uniform vec3 horizon;
  uniform vec3 glow;
  uniform vec3 sun;
  varying vec3 vSide;
  varying vec3 vP;
  varying vec2 vUv;
  void main() {
    vec4 cloud = texture2D(relief, vUv);
    if (cloud.a < 0.01) discard;
    vec3 v = normalize(vP - cameraPosition);
    vec2 lean = (cloud.rg * 255.0 - 128.0) / 127.0;
    vec3 n = vec3(lean, sqrt(max(0.0, 1.0 - dot(lean, lean))));
    // Even a cloud before the sun is painted with a light and a dark side.
    float across = dot(sun, normalize(vSide));
    vec3 to = normalize(vec3(sign(across) * max(abs(across), 0.5), 0.72, 0.34));
    float light = dot(n, to);
    vec3 color;
    float day = light * 0.55 + (cloud.b - 0.5) * 0.95 + 0.22;
    color = mix(shade, lit, 0.55);
    color = mix(shade, color, smoothstep(0.0, 0.34, day));
    color = mix(color, lit, smoothstep(0.38, 0.84, day));
    // The warm land shines up into its hollows.
    color = mix(color, horizon, 0.3 * smoothstep(0.35, -0.3, day));
    // Thin parts let the light through, most of all near the sun.
    float near = pow(max(dot(v, sun), 0.0), 8.0);
    color = mix(color, glow, (1.0 - smoothstep(0.1, 0.6, n.z)) * (0.12 + 0.6 * near) + near * 0.35);
    float height = v.y;
    color = mix(horizon, color, smoothstep(0.02, 0.2, height) * 0.72 + 0.2);
    gl_FragColor = vec4(color, cloud.a * smoothstep(0.0, 0.05, height));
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
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: {
          relief: { value: cloudAtlas() },
          lit: uniform(mood.cloud),
          shade: uniform(mood.shade),
          horizon,
          glow,
          sun,
        },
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
            // A glare without an edge: white in the middle, and gone before anyone could say where.
            float light = 0.5 * pow(d, 5.0) + 0.42 * pow(d, 40.0) + 0.55 * pow(d, 420.0) + 0.9 * pow(d, 2600.0);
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
        <mesh
          geometry={parts.cloudShape}
          material={parts.clouds}
          frustumCulled={false}
          renderOrder={-2}
          raycast={() => null}
        />
      </group>
    </>
  );
}
