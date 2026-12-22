import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Random } from '../sim/data';
import { LAY, rgb, SHAPE, SpriteBatch } from './sprites';
import { paint, PropBatch } from './toon-props';
import { useCalm } from './motion';
import type { Vec } from './vehicle-parts';

// Everything light and festive in the title and victory pictures. The whole of it is a
// function of time, so calm mode is one fixed moment and nothing needs to be simulated.

export const PARTY = ['#ff4b3e', '#ffc629', '#22a8f5', '#46c65a', '#9a5cff', '#ff8a2a'];
/** The moment calm mode shows. */
const STILL = 6.4;

// ---------------------------------------------------------------------------- balloons

export interface Floater {
  at: Vec;
  radius: number;
  hue: string;
  /** Out of focus: 0 is crisp, 1 is a soft disc close to the lens. */
  soft?: number;
  /** Seconds for one climb of `climb` metres, repeated for ever. Leave out to hover. */
  rise?: number;
  climb?: number;
  /** Share of the climb after which it bursts. */
  burst?: number;
  /** Hangs still, as a tied bunch does. */
  tied?: boolean;
}

function balloonGeometry() {
  const outline: Vector2[] = [];
  for (let i = 0; i <= 28; i++) {
    const y = -Math.cos((i / 28) * Math.PI);
    const r = Math.sqrt(Math.max(0, 1 - y * y)) * (y < 0 ? 1 - 0.2 * y * y : 1);
    outline.push(new Vector2(Math.max(0.0001, r), y * 1.2));
  }
  const knot = [
    [0.0001, -1.38],
    [0.13, -1.42],
    [0.15, -1.38],
    [0.06, -1.25],
    [0.05, -1.16],
  ].map(([x, y]) => new Vector2(x, y));
  const string = new CatmullRomCurve3([
    new Vector3(0, -1.38, 0),
    new Vector3(0.09, -2.1, 0.04),
    new Vector3(-0.1, -2.9, -0.04),
    new Vector3(0.05, -3.7, 0),
    new Vector3(-0.02, -4.3, 0),
  ]);
  const parts = [
    new LatheGeometry(outline, 40),
    new LatheGeometry(knot, 12),
    new TubeGeometry(string, 18, 0.018, 4),
  ].map((source, part) => {
    source.deleteAttribute('uv');
    const n = source.attributes.position.count;
    source.setAttribute('aPart', new BufferAttribute(new Float32Array(n).fill(part), 1));
    return source as BufferGeometry;
  });
  const geometry = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return geometry;
}

const balloonVertex = /* glsl */ `
  attribute float aPart;
  attribute vec4 aHue;
  varying vec4 vHue;
  varying vec3 vN;
  varying vec3 vEye;
  varying float vPart;
  void main() {
    mat3 basis = mat3(instanceMatrix);
    vN = normalize(mat3(viewMatrix) * basis * (normal / vec3(dot(basis[0], basis[0]), dot(basis[1], basis[1]), dot(basis[2], basis[2]))));
    vec4 view = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vEye = -view.xyz;
    vHue = aHue;
    vPart = aPart;
    gl_Position = projectionMatrix * view;
  }`;
/** Thin rubber with the sun behind it: it glows from inside and thickens toward the rim. */
const balloonFragment = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uWarm;
  varying vec4 vHue;
  varying vec3 vN;
  varying vec3 vEye;
  varying float vPart;
  float inside(float d, float blur) { return smoothstep(blur + fwidth(d), -blur - fwidth(d), d); }
  void main() {
    vec3 base = vHue.rgb;
    float soft = vHue.a;
    vec3 n = normalize(vN), eye = normalize(vEye);
    if (vPart > 1.5) {
      gl_FragColor = vec4(mix(vec3(0.98, 0.95, 0.88), uWarm, 0.25), 1.0 - soft * 0.65);
      return;
    }
    float facing = clamp(dot(n, eye), 0.0, 1.0);
    vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), eye));
    vec2 p = vec2(dot(n, across), dot(n, cross(eye, across)));
    vec3 sun = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
    vec2 toSun = vec2(dot(sun, across), dot(sun, cross(eye, across)));
    float behind = clamp(0.55 - 0.45 * dot(sun, eye), 0.0, 1.0);
    vec3 deep = pow(base, vec3(1.7)) * vec3(0.78, 0.7, 0.82);
    // Light through both skins: strongest on the side of the sun, but never dull elsewhere.
    float side = dot(p, normalize(toSun + 1e-4));
    float through = smoothstep(-0.95, 0.85, side) * behind;
    vec3 glow = min(base * 1.18 + vec3(0.13, 0.1, 0.05), vec3(1.0));
    vec3 color = mix(mix(deep, base, 0.62), glow, through);
    color = mix(color, mix(glow, uWarm, 0.45), smoothstep(0.62, 0.0, length(p - normalize(toSun + 1e-4) * 0.52)) * behind * 0.62);
    // The far skin gathers a pool of light opposite the sun.
    color = mix(color, glow, smoothstep(0.42, 0.0, length(p + normalize(toSun + 1e-4) * 0.62)) * 0.35);
    // Grazing rubber is thicker, so the colour saturates before the rim lights up.
    float edge = 1.0 - facing;
    color = mix(color, pow(base, vec3(1.5)) * 0.86, smoothstep(0.42, 0.86, edge) * (0.62 - 0.4 * through));
    color = mix(color, mix(base, uWarm, 0.82), smoothstep(0.7, 1.0, edge) * smoothstep(-0.25, 0.75, side) * 0.95);
    color = mix(color, mix(base, vec3(0.75, 0.9, 1.0), 0.6), smoothstep(0.72, 1.0, edge) * smoothstep(0.2, 0.9, -side) * 0.4);
    // One crisp window highlight and its echo.
    vec2 h = p - vec2(-0.42, 0.5);
    h = mat2(0.78, -0.62, 0.62, 0.78) * h;
    float pane = inside(length(h / vec2(0.21, 0.12)) - 1.0, soft * 0.9);
    float echo = inside(length((p - vec2(-0.68, 0.12)) / vec2(0.05, 0.075)) - 1.0, soft * 0.9);
    color = mix(color, vec3(1.0), max(pane * 0.95, echo * 0.75));
    if (vPart > 0.5) color = mix(base, deep, 0.35);
    float alpha = soft > 0.0 && vPart < 0.5 ? smoothstep(0.0, 0.16 + soft * 0.62, facing) : 1.0;
    gl_FragColor = vec4(color, alpha);
  }`;

const wrap = (x: number) => x - Math.floor(x);
const SHREDS = 14;
const BURST = 1.5;

export function Balloons({
  floaters,
  sun,
  shadows = true,
}: {
  floaters: Floater[];
  sun: Vec;
  shadows?: boolean;
}) {
  const calm = useCalm();
  const parts = useMemo(() => {
    const geometry = balloonGeometry();
    const sets = [false, true].map((soft) => {
      const own = floaters.filter((f) => !!f.soft === soft);
      const shape = geometry.clone();
      const hue = new Float32Array(own.length * 4);
      own.forEach((f, i) => hue.set([...rgb(f.hue), f.soft ?? 0], i * 4));
      shape.setAttribute('aHue', new InstancedBufferAttribute(hue, 4));
      const material = new ShaderMaterial({
        vertexShader: balloonVertex,
        fragmentShader: balloonFragment,
        uniforms: {
          uSun: { value: new Vector3(...sun).normalize() },
          uWarm: { value: new Vector3(1, 0.93, 0.72) },
        },
        transparent: soft,
        depthWrite: !soft,
        toneMapped: false,
      });
      const mesh = new InstancedMesh(shape, material, Math.max(1, own.length));
      mesh.count = own.length;
      mesh.visible = own.length > 0;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.castShadow = shadows && !soft;
      mesh.frustumCulled = false;
      mesh.renderOrder = soft ? 6 : 0;
      return { own, mesh };
    });
    geometry.dispose();
    // Torn rubber: a curled scrap.
    const scrap = new PlaneGeometry(1, 0.6, 4, 1);
    const at = scrap.attributes.position;
    for (let i = 0; i < at.count; i++) at.setZ(i, 0.5 * at.getX(i) ** 2);
    scrap.computeVertexNormals();
    const shreds = new PropBatch(paint(scrap, '#ffffff'), 64, { shine: 1, twoSided: true });
    const flash = new SpriteBatch(16, 7);
    return { sets, shreds, flash, object: new Object3D() };
  }, [floaters, sun[0], sun[1], sun[2]]);
  useEffect(
    () => () => {
      for (const { mesh } of parts.sets) {
        mesh.geometry.dispose();
        (mesh.material as ShaderMaterial).dispose();
        mesh.dispose();
      }
      parts.shreds.dispose();
      parts.flash.dispose();
    },
    [parts],
  );
  useFrame(({ clock }) => {
    const t = calm ? STILL : clock.elapsedTime;
    const { object, shreds, flash } = parts;
    shreds.begin();
    flash.begin();
    for (const { own, mesh } of parts.sets) {
      own.forEach((f, i) => {
        const [x, y, z] = f.at;
        const sway = f.tied ? 0.25 : 1;
        let up = Math.sin(t * 0.55 + i * 1.9) * 0.14 * f.radius * sway,
          size = f.radius,
          share = 0;
        if (f.rise) {
          share = wrap(t / f.rise + i * 0.381966);
          up = share * f.climb!;
          size *= Math.min(1, share * 14);
        }
        const dx = Math.sin(t * 0.37 + i * 2.3) * 0.3 * f.radius * sway;
        if (f.burst && share > f.burst) {
          const age = (share - f.burst) * f.rise!;
          up = f.burst * f.climb!;
          if (!calm && age < BURST) burst(shreds, flash, object, f, x + dx, y + up, z, age, i);
          size = 0;
        }
        object.position.set(x + dx, y + up, z);
        object.rotation.set(
          Math.sin(t * 0.43 + i * 1.1) * 0.05 * sway,
          0,
          Math.cos(t * 0.37 + i * 2.3) * 0.09 * sway,
        );
        object.scale.setScalar(Math.max(size, 1e-4));
        object.updateMatrix();
        mesh.setMatrixAt(i, object.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    shreds.commit();
    flash.commit();
  });
  return (
    <>
      <primitive object={parts.sets[0].mesh} />
      <primitive object={parts.sets[1].mesh} />
      <primitive object={parts.shreds.mesh} />
      <primitive object={parts.flash.mesh} />
    </>
  );
}

function burst(
  shreds: PropBatch,
  flash: SpriteBatch,
  object: Object3D,
  { radius: r, hue }: Floater,
  x: number,
  y: number,
  z: number,
  age: number,
  seed: number,
) {
  const pop = Math.min(1, age / 0.22);
  if (pop < 1) {
    const wide = r * (1.2 + pop * 1.6);
    flash.add(SHAPE.burst, LAY.face, x, y, z, wide, wide, '#fff6da', (1 - pop) * 0.95, seed);
    flash.add(SHAPE.ring, LAY.face, x, y, z, wide * 1.5, wide * 1.5, hue, (1 - pop) * 0.8, 0.09);
  }
  const fade = 1 - Math.max(0, age - BURST * 0.6) / (BURST * 0.4);
  for (let i = 0; i < SHREDS; i++) {
    const turn = i * 2.399 + seed,
      rise = 1 - (2 * (i + 0.5)) / SHREDS;
    const flat = Math.sqrt(1 - rise * rise);
    // Fast out, then dragged down by the air.
    const out = r * (0.7 + 2.3 * (1 - Math.exp(-age * 5)));
    object.position.set(
      x + Math.cos(turn) * flat * out,
      y + rise * out - age * age * 1.5,
      z + Math.sin(turn) * flat * out,
    );
    object.rotation.set(turn + age * 7, turn * 2 + age * 5, i + age * 4);
    object.scale.setScalar(r * (0.5 + (i % 3) * 0.16) * fade);
    shreds.add(object, hue);
  }
}

// ---------------------------------------------------------------------------- confetti

export interface Volume {
  min: Vec;
  size: Vec;
}

/** Paper falling through a box, animated on the graphics card. A share of it already landed. */
export function Confetti({ count, volume, sun }: { count: number; volume: Volume; sun: Vec }) {
  const calm = useCalm();
  const mesh = useMemo(() => {
    const rng = new Random(5150);
    const seeds = new Float32Array(count * 4),
      hues = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      seeds.set([rng.next(), rng.next(), rng.next(), rng.next()], i * 4);
      hues.set([...rgb(PARTY[i % PARTY.length]), i % 3 ? 0 : 1], i * 4);
    }
    const geometry = new PlaneGeometry(1, 1);
    geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));
    geometry.setAttribute('aHue', new InstancedBufferAttribute(hues, 4));
    const material = new ShaderMaterial({
      side: DoubleSide,
      toneMapped: false,
      uniforms: {
        uTime: { value: STILL },
        uMin: { value: new Vector3() },
        uSize: { value: new Vector3() },
        uSun: { value: new Vector3() },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        attribute vec4 aHue;
        uniform float uTime;
        uniform vec3 uMin;
        uniform vec3 uSize;
        uniform vec3 uSun;
        varying vec3 vHue;
        mat3 turnX(float a) { float s = sin(a), c = cos(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
        mat3 turnY(float a) { float s = sin(a), c = cos(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
        void main() {
          float landed = step(aSeed.w, 0.42);
          float fall = 0.75 + fract(aSeed.w * 7.3) * 0.7;
          float t = uTime + aSeed.z * 60.0;
          vec3 at = uMin + uSize * vec3(aSeed.x, 0.0, aSeed.y);
          float drop = fract(aSeed.z * 13.7 - uTime * fall / uSize.y);
          at.y += drop * uSize.y;
          at.x += sin(t * 1.1 + aSeed.x * 9.0) * 0.35;
          at.z += cos(t * 0.8 + aSeed.y * 9.0) * 0.25;
          mat3 turn = turnY(t * (0.6 + aSeed.x)) * turnX(t * (1.6 + aSeed.y * 2.4)) * turnY(aSeed.z * 40.0);
          if (landed > 0.5) {
            at = vec3(uMin.x + uSize.x * aSeed.x, 0.02 + aSeed.y * 0.006, uMin.z + uSize.z * aSeed.y);
            turn = turnY(aSeed.z * 50.0) * turnX(1.5708 + (aSeed.x - 0.5) * 0.3);
          }
          // Streamers curl, squares stay flat.
          vec3 corner = vec3(position.xy * mix(vec2(0.115, 0.15), vec2(0.06, 0.3), aHue.a), 0.0);
          corner.z = aHue.a * position.y * position.y * 0.18;
          vec3 n = turn * vec3(0.0, 0.0, 1.0);
          vec4 world = modelMatrix * vec4(at + turn * corner, 1.0);
          float lit = abs(dot(n, normalize(vec3(uSun.x, uSun.y + 0.5, 0.5))));
          vHue = mix(pow(aHue.rgb, vec3(1.5)) * 0.8, min(aHue.rgb * 1.12 + 0.06, vec3(1.0)), smoothstep(0.1, 0.6, lit));
          // A flutter catches the sun for a moment.
          vHue += pow(lit, 24.0) * 0.5 * (1.0 - landed);
          gl_Position = projectionMatrix * viewMatrix * world;
          // Nothing flies into the lens.
          if (gl_Position.w < 5.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vHue;
        void main() { gl_FragColor = vec4(vHue, 1.0); }`,
    });
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    return mesh;
  }, [count]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as ShaderMaterial).dispose();
      mesh.dispose();
    },
    [mesh],
  );
  useFrame(({ clock }) => {
    const { uTime, uMin, uSize, uSun } = (mesh.material as ShaderMaterial).uniforms;
    uTime.value = calm ? STILL : clock.elapsedTime;
    uMin.value.fromArray(volume.min);
    uSize.value.fromArray(volume.size);
    uSun.value.fromArray(sun).normalize();
  });
  return <primitive object={mesh} />;
}

// ----------------------------------------------------------------------------- bunting

export interface Line {
  from: Vec;
  to: Vec;
  sag: number;
}

/** Strings of pennants that let the sun through and stir in the wind. */
export function Bunting({ lines, sun }: { lines: Line[]; sun: Vec }) {
  const calm = useCalm();
  const parts = useMemo(() => {
    const at: number[] = [],
      hue: number[] = [],
      swing: number[] = [];
    let n = 0;
    lines.forEach(({ from, to, sag }) => {
      const a = new Vector3(...from),
        b = new Vector3(...to);
      const point = (s: number) => {
        const p = a.clone().lerp(b, s);
        p.y -= sag * 4 * s * (1 - s);
        return p;
      };
      const flags = Math.max(3, Math.round(a.distanceTo(b) / 0.62));
      const along = b.clone().sub(a).setY(0).normalize().multiplyScalar(0.23);
      for (let i = 0; i < flags; i++) {
        const top = point((i + 0.5) / flags);
        const color = rgb(PARTY[n++ % PARTY.length]);
        for (const [dx, dy] of [
          [-1, 0],
          [0, -0.62],
          [1, 0],
        ]) {
          at.push(top.x + along.x * dx, top.y + dy, top.z + along.z * dx);
          hue.push(...color);
          swing.push(-dy, n * 0.7, dx, 0);
        }
      }
      // The cord: two crossed ribbons, one unit of `swing.w` marks them.
      const steps = 24;
      for (let i = 0; i < steps; i++) {
        const p = point(i / steps),
          q = point((i + 1) / steps);
        for (const [x, dy] of [
          [p, 0.025],
          [p, -0.025],
          [q, 0.025],
          [q, 0.025],
          [p, -0.025],
          [q, -0.025],
        ] as const) {
          at.push(x.x, x.y + dy, x.z);
          hue.push(1, 0.97, 0.88);
          swing.push(0, 0, 0, 1);
        }
      }
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    geometry.setAttribute('aHue', new BufferAttribute(new Float32Array(hue), 3));
    geometry.setAttribute('aSwing', new BufferAttribute(new Float32Array(swing), 4));
    const material = new ShaderMaterial({
      side: DoubleSide,
      toneMapped: false,
      uniforms: { uTime: { value: STILL } },
      vertexShader: /* glsl */ `
        attribute vec3 aHue;
        attribute vec4 aSwing;
        uniform float uTime;
        varying vec3 vHue;
        varying vec3 vAt;
        void main() {
          vec3 at = position;
          float wave = sin(uTime * 2.1 + aSwing.y) * 0.5 + sin(uTime * 3.4 + aSwing.y * 1.7) * 0.3;
          at.z += aSwing.x * (0.22 + wave * 0.45);
          at.x += aSwing.x * wave * 0.12;
          vHue = aSwing.w > 0.5 ? aHue : mix(aHue, min(aHue * 1.12 + vec3(0.16, 0.13, 0.08), vec3(1.0)), 0.5 + wave * 0.5);
          vAt = vec3(aSwing.z, aSwing.x, aSwing.w);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vHue;
        varying vec3 vAt;
        void main() {
          vec3 color = vHue;
          // A sewn hem along the top and a brighter tip.
          if (vAt.z < 0.5) color = mix(color, color * 0.8, step(vAt.y, 0.07)) + smoothstep(0.2, 0.62, vAt.y) * 0.08;
          gl_FragColor = vec4(color, 1.0);
        }`,
    });
    return { geometry, material };
  }, [lines, sun[0]]);
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  useFrame(({ clock }) => {
    parts.material.uniforms.uTime.value = calm ? STILL : clock.elapsedTime;
  });
  return <mesh {...parts} frustumCulled={false} />;
}

// -------------------------------------------------------------------------------- light

/** Low sun made visible: a few long blades of lit dust, one draw call. */
export function Shafts({
  beams,
  hue,
  strength,
}: {
  beams: [Vec, Vec, number][];
  hue: string;
  strength: number;
}) {
  const parts = useMemo(() => {
    const at: number[] = [],
      uv: number[] = [];
    for (const [top, foot, width] of beams) {
      // The blade widens on its way down and faces the camera.
      const corners: [number, number, number, number, number][] = [
        [top[0] - width * 0.25, top[1], top[2], 0, 1],
        [top[0] + width * 0.25, top[1], top[2], 1, 1],
        [foot[0] + width, foot[1], foot[2], 1, 0],
        [foot[0] - width, foot[1], foot[2], 0, 0],
      ];
      for (const i of [3, 2, 1, 3, 1, 0]) {
        const [x, y, z, u, v] = corners[i];
        at.push(x, y, z);
        uv.push(u, v);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    const material = new ShaderMaterial({
      uniforms: { hue: { value: new Color(hue) }, strength: { value: strength } },
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 hue; uniform float strength; varying vec2 vUv;
        void main() {
          float a = sin(vUv.x * 3.1416);
          a *= a;
          a *= smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
          gl_FragColor = vec4(hue * a * strength, 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      toneMapped: false,
    });
    return { geometry, material };
  }, [beams, hue, strength]);
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  return <mesh {...parts} frustumCulled={false} renderOrder={4} />;
}

/** Dust that drifts through the light. */
export function Motes({ volume, count, hue }: { volume: Volume; count: number; hue: string }) {
  const calm = useCalm();
  const parts = useMemo(() => {
    const rng = new Random(88);
    const at = new Float32Array(count * 3),
      seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) at[i * 3 + k] = volume.min[k] + rng.next() * volume.size[k];
      seed[i] = rng.next() * 40;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(at, 3));
    geometry.setAttribute('aSeed', new BufferAttribute(seed, 1));
    const material = new ShaderMaterial({
      uniforms: {
        uTime: { value: STILL },
        uHeight: { value: 900 },
        hue: { value: new Color(hue) },
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime; uniform float uHeight;
        varying float vLight;
        void main() {
          float t = uTime * 0.13 + aSeed;
          vec3 at = position + vec3(sin(t * 1.3), sin(t * 0.8 + aSeed) * 0.7, cos(t)) * 0.5;
          vLight = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(t * 4.0 + aSeed * 5.0), 2.0);
          vec4 view = modelViewMatrix * vec4(at, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = uHeight * (0.028 + 0.05 * fract(aSeed)) / -view.z;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 hue; varying float vLight;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.1, r);
          gl_FragColor = vec4(hue * a * a * vLight * 0.6, 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
    });
    return { geometry, material };
  }, [volume, count, hue]);
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  useFrame(({ clock, size, viewport }) => {
    parts.material.uniforms.uHeight.value = size.height * viewport.dpr;
    parts.material.uniforms.uTime.value = calm ? STILL : clock.elapsedTime;
  });
  return <points {...parts} frustumCulled={false} renderOrder={5} />;
}

const PUFFS = 7;
/** Slow grey puffs from an exhaust stack. Place it at the mouth of the pipe. */
export function Exhaust({ position }: { position: Vec }) {
  const calm = useCalm();
  const batch = useMemo(() => new SpriteBatch(PUFFS, 3), []);
  useEffect(() => () => batch.dispose(), [batch]);
  useFrame(({ clock }) => {
    batch.begin();
    const t = calm ? STILL : clock.elapsedTime;
    for (let i = 0; i < PUFFS; i++) {
      const age = wrap(t * 0.42 + i / PUFFS);
      const wide = 0.09 + age * 0.34;
      batch.add(
        SHAPE.glow,
        LAY.face,
        -age * age * 0.55 + Math.sin(i * 4 + t) * 0.04,
        age * 1.05,
        -age * 0.2,
        wide,
        wide,
        '#f4efe6',
        0.42 * Math.min(1, age * 8) * (1 - age),
      );
    }
    batch.commit();
  });
  return <primitive object={batch.mesh} position={position} />;
}

/** Tall poles with a ball on top, for the bunting. */
export function poleGeometry(poles: Vec[]) {
  const parts: BufferGeometry[] = [];
  for (const [x, h, z] of poles) {
    const stripes = Math.round(h / 0.5);
    for (let i = 0; i < stripes; i++) {
      const part = new CylinderGeometry(0.075, 0.075, h / stripes, 10);
      part.translate(x, (i + 0.5) * (h / stripes), z);
      parts.push(tinted(part, i % 2 ? '#ffffff' : '#e8412f'));
    }
    const ball = new LatheGeometry(
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 8) * Math.PI;
        return new Vector2(Math.max(0.0001, Math.sin(a) * 0.17), -Math.cos(a) * 0.17);
      }),
      14,
    );
    parts.push(tinted(ball.translate(x, h + 0.12, z), '#ffc629'));
  }
  const geometry = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return geometry;
}
function tinted(part: BufferGeometry, hue: string) {
  const c = new Color(hue),
    n = part.attributes.position.count,
    color = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(color, i * 3);
  part.deleteAttribute('uv');
  part.setAttribute('color', new BufferAttribute(color, 3));
  return part;
}
