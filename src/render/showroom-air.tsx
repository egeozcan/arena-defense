import { useEffect, useMemo, useRef, type Ref, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  InstancedMesh,
  Object3D,
  ShaderMaterial,
  SpriteMaterial,
  type Texture,
  Vector2,
} from 'three';
import { Random } from '../sim/data';
import type { FreeArea } from './showroom-camera';
import { CEILING_LAMPS, WALL_LAMPS } from './showroom-light';
import type { Vec } from './vehicle-parts';

// Light you can see: shafts, lamp halos, drifting dust and the vignette. All of
// it is a handful of blended surfaces, with no post-processing passes.

const VERTEX = `
  varying vec2 vUv;
  varying float vEdge;
  void main() {
    vUv = uv;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vEdge = abs(dot(normalize(normalMatrix * normal), normalize(view.xyz)));
    gl_Position = projectionMatrix * view;
  }`;

function shaft(color: string, strength: number, cone: boolean) {
  return new ShaderMaterial({
    uniforms: { color: { value: new Color(color) }, strength: { value: strength } },
    vertexShader: VERTEX,
    fragmentShader: `
      uniform vec3 color;
      uniform float strength;
      varying vec2 vUv;
      varying float vEdge;
      void main() {
        // Thickest under the shade, gone long before the floor, and no edge anywhere.
        float fall = pow(vUv.y, 2.6) * smoothstep(1.0, 0.78, vUv.y);
        float side = ${
          cone
            ? 'pow(smoothstep(0.25, 1.0, vEdge), 3.4)'
            : 'smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x)'
        };
        gl_FragColor = vec4(color * strength * fall * side, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
}

/** Sun through the four door windows, down to the patches on the floor. */
function sunbeams() {
  const position: number[] = [],
    uv: number[] = [],
    normal: number[] = [];
  for (let i = 0; i < 4; i++) {
    const x = -5.4 - 1.77 + i * 1.18;
    const corners: [Vec, Vec, number, number][] = [
      [[x - 0.42, 2.84, -5.9], [x + 0.55, 0.02, -2.5], 0, 0],
      [[x + 0.42, 2.84, -5.9], [x + 1.5, 0.02, -2.5], 1, 0],
    ];
    const [[a, c], [b, d]] = corners;
    const quad: [Vec, number, number][] = [
      [c, 0, 0],
      [d, 1, 0],
      [b, 1, 1],
      [c, 0, 0],
      [b, 1, 1],
      [a, 0, 1],
    ];
    for (const [p, u, v] of quad) {
      position.push(...p);
      uv.push(u, v);
      normal.push(0, 0.6, 0.8);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  return geometry;
}

export function LightShafts({ glow }: { glow: Texture }) {
  const parts = useMemo(
    () => ({
      lamp: shaft('#ffca8c', 0.13, true),
      sun: shaft('#ffb96a', 0.035, false),
      beams: sunbeams(),
    }),
    [],
  );
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  return (
    <>
      <mesh geometry={parts.beams} material={parts.sun} />
      {CEILING_LAMPS.map((x) => (
        <mesh key={x} position={[x, 3.6, -1.6]} material={parts.lamp}>
          <cylinderGeometry args={[0.62, 2.1, 3.9, 32, 1, true]} />
        </mesh>
      ))}
      {WALL_LAMPS.map((x) => (
        <mesh key={x} position={[x, 3.42, -5.36]} material={parts.lamp}>
          <cylinderGeometry args={[0.3, 0.95, 1.7, 24, 1, true]} />
        </mesh>
      ))}
      {[
        ...CEILING_LAMPS.map((x) => [x, 5.6, -1.5, 2.3]),
        ...WALL_LAMPS.map((x) => [x, 4.38, -5.2, 1.25]),
        [9.4, 5.1, -4.1, 1.5],
      ].map(([x, y, z, size]) => (
        <Glow key={x} map={glow} position={[x, y, z]} size={size} color="#ffa950" opacity={0.36} />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <Glow
          key={i}
          map={glow}
          position={[-7.17 + i * 1.18, 2.58, -5.8]}
          size={1.7}
          color="#ffc071"
          opacity={0.2}
        />
      ))}
    </>
  );
}

function Glow({
  map,
  position,
  size,
  color,
  opacity,
}: {
  map: Texture;
  position: Vec;
  size: number;
  color: string;
  opacity: number;
}) {
  return (
    <sprite position={position} scale={size}>
      <spriteMaterial
        map={map}
        color={color}
        opacity={opacity}
        blending={AdditiveBlending}
        depthWrite={false}
        transparent
      />
    </sprite>
  );
}

/** Specks of dust that drift through the lamp light. */
export function Motes({ glow, still }: { glow: Texture; still: boolean }) {
  const geometry = useMemo(() => {
    const rng = new Random(64);
    // Only where a lamp shines through the air can dust be seen.
    const count = 26;
    const position = new Float32Array(count * 3),
      seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const lamp = CEILING_LAMPS[i % CEILING_LAMPS.length],
        down = rng.next(),
        around = rng.next() * 6.28,
        out = Math.sqrt(rng.next()) * (0.4 + down * 1.3);
      position[i * 3] = lamp + Math.cos(around) * out;
      position[i * 3 + 1] = 5.2 - down * 3.4;
      position[i * 3 + 2] = -1.6 + Math.sin(around) * out;
      seed[i] = rng.next() * 40;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('seed', new BufferAttribute(seed, 1));
    return g;
  }, []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { map: { value: glow }, time: { value: 0 }, height: { value: 900 } },
        vertexShader: `
          attribute float seed;
          uniform float time;
          uniform float height;
          varying float vLight;
          void main() {
            vec3 p = position;
            float t = time * 0.12 + seed;
            p += vec3(sin(t * 1.3), sin(t * 0.7 + seed), cos(t)) * 0.45;
            vLight = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(t * 3.0 + seed * 5.0), 2.0);
            vec4 view = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * view;
            gl_PointSize = height * (0.07 + 0.09 * fract(seed)) / -view.z;
          }`,
        fragmentShader: `
          uniform sampler2D map;
          varying float vLight;
          void main() {
            float a = texture2D(map, gl_PointCoord).a;
            gl_FragColor = vec4(vec3(1.0, 0.78, 0.48) * a * vLight * 0.2, 1.0);
            #include <colorspace_fragment>
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [glow],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useFrame(({ clock, size, viewport }) => {
    material.uniforms.height.value = size.height * viewport.dpr;
    if (!still) material.uniforms.time.value = clock.elapsedTime;
  });
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

/** Navy closes in from the edges and leaves the free area clear. */
export function Vignette({ free }: { free: FreeArea }) {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { centre: { value: new Vector2(0.5, 0.5) }, aspect: { value: 1.6 } },
        vertexShader:
          'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `
          uniform vec2 centre;
          uniform float aspect;
          varying vec2 vUv;
          void main() {
            vec2 d = (vUv - centre) * vec2(aspect, 1.12);
            float edge = smoothstep(0.38, 1.35, length(d));
            float frame = smoothstep(0.3, 0.78, length((vUv - 0.5) * vec2(1.05, 1.0)));
            gl_FragColor = vec4(0.012, 0.018, 0.05, 1.0 - (1.0 - edge * 0.3) * (1.0 - frame * 0.22));
          }`,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ size }) => {
    material.uniforms.aspect.value = Math.min(1.7, size.width / size.height);
    material.uniforms.centre.value.set(
      (free.left + size.width - free.right) / 2 / size.width,
      (free.bottom + size.height - free.top) / 2 / size.height,
    );
  });
  return (
    <mesh material={material} renderOrder={1000} frustumCulled={false} raycast={() => null}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
}

const PUFFS = 22;
const PUFF_TIME = 0.75;

/** A ring of dust thrown out where the wheels land. `age` is in seconds. */
export function DustPuff({ glow, age }: { glow: Texture; age: RefObject<number> }) {
  const mesh = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const seeds = useMemo(() => {
    const rng = new Random(8);
    return Array.from({ length: PUFFS }, () => [rng.next(), rng.next(), rng.next()]);
  }, []);
  useFrame(({ camera }) => {
    const puffs = mesh.current;
    if (!puffs) return;
    const t = age.current / PUFF_TIME;
    puffs.visible = t >= 0 && t < 1;
    if (!puffs.visible) return;
    const spread = 1 - (1 - t) ** 3;
    seeds.forEach(([a, b, c], i) => {
      const angle = ((i + a * 0.8) / PUFFS) * Math.PI * 2;
      const radius = 1.25 + spread * (1.1 + b * 0.9);
      dummy.position.set(
        Math.cos(angle) * radius,
        0.12 + spread * (0.15 + c * 0.45),
        Math.sin(angle) * radius,
      );
      dummy.quaternion.copy(camera.quaternion);
      dummy.scale.setScalar(0.45 + spread * (0.8 + a * 0.6));
      dummy.updateMatrix();
      puffs.setMatrixAt(i, dummy.matrix);
    });
    puffs.instanceMatrix.needsUpdate = true;
    const material = puffs.material as unknown as SpriteMaterial;
    material.opacity = 0.5 * (1 - t) ** 1.5;
  });
  return <Puffs ref={mesh} glow={glow} visible={false} />;
}

export function Puffs({
  glow,
  ...mesh
}: {
  glow: Texture;
  ref?: Ref<InstancedMesh>;
  visible?: boolean;
}) {
  return (
    <instancedMesh args={[undefined, undefined, PUFFS]} frustumCulled={false} {...mesh}>
      <planeGeometry />
      <meshBasicMaterial map={glow} color="#e9dcc6" transparent depthWrite={false} />
    </instancedMesh>
  );
}
