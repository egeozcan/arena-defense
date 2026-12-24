import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferGeometry,
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  type InstancedMesh,
  MathUtils,
  Matrix4,
  MeshLambertMaterial,
  Object3D,
  Vector3,
} from 'three';
import { Random, type Arena, type ArenaKind } from '../sim/data';
import { LOW } from './dressing';
import { noise } from './finale-kit';
import { Grass, plantAt, Plants, useWind, wind, type Plant } from './Foliage';
import type { PlantKind } from './foliage-shapes';
import { groundMaterial } from './ground-material';
import { APRON, groundTextures, LAND } from './ground-paint';
import { useCalm, useQuality } from './motion';
import { PropKit } from './prop-kit';
import { propPaint } from './surface-paint';
import { bushCrown, hedgeLump, leafyCrown, type LeafShape } from './tree-shapes';

/** The shade under a tree, dark at the trunk and gone at the rim. */
const shadeGeometry = new CircleGeometry(1.25, 20).rotateX(-Math.PI / 2);
shadeGeometry.setAttribute(
  'color',
  new Float32BufferAttribute(
    Array.from({ length: shadeGeometry.attributes.position.count }, (_, i) => [
      1,
      1,
      1,
      i ? 0 : 1,
    ]).flat(),
    4,
  ),
);

/** All the land in one draw call: detail beside the arena melting into quiet fields. */
function Land({ kind, width, depth }: { kind: ArenaKind; width: number; depth: number }) {
  const fine = useQuality() === 'high';
  const material = useMemo(() => {
    const { near, far } = groundTextures(kind, width, depth, fine);
    const [w, d] = [width + APRON * 2, depth + APRON * 2];
    return groundMaterial({
      map: far.texture,
      bed: 'land',
      rich: fine,
      lookup: {
        key: `${w}x${d}`,
        uniforms: { uNear: { value: near.texture } },
        head: 'uniform sampler2D uNear;',
        body: `
          vec2 near = (vMapUv - 0.5) * vec2(${(LAND / w).toFixed(4)}, ${(LAND / d).toFixed(4)}) + 0.5;
          vec2 rim = min(near, 1.0 - near) * vec2(${w.toFixed(1)}, ${d.toFixed(1)});
          float detail = smoothstep(0.5, 9.0, min(rim.x, rim.y));
          vec3 drawn = texture2D(uNear, near).rgb;
          if (isOrthographic) drawn = mix(drawn, texture2D(uNear, near, 3.6).rgb, 0.18);
          diffuseColor.rgb = mix(diffuseColor.rgb, drawn, detail);`,
      },
    });
  }, [kind, width, depth, fine]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[width / 2, LOW, depth / 2]}
      material={material}
      receiveShadow
    >
      <planeGeometry args={[LAND, LAND]} />
    </mesh>
  );
}

/** The bands of land behind the arena: distance, height, and how far the haze has taken it. */
const RIDGES = [
  { from: 90, to: 128, rise: 7.6, seed: 0, haze: 0.06, high: '#8fc65a', low: '#5d9c50' },
  { from: 132, to: 160, rise: 23, seed: 3.1, haze: 0.2, high: '#86c060', low: '#3f7f55' },
  { from: 168, to: 205, rise: 62, seed: 7.4, haze: 0.14, high: '#c9c0b4', low: '#4f7fb4' },
];
/** Beyond the town the hills lie lower, dry and hazy. */
const PLAINS = [
  { from: 116, to: 134, rise: 3.4, seed: 5.2, haze: 0.34, high: '#a9bf6a', low: '#7d9a5c' },
  { from: 138, to: 166, rise: 9, seed: 1.7, haze: 0.4, high: '#aeb978', low: '#6b8a72' },
  { from: 172, to: 205, rise: 46, seed: 11.3, haze: 0.24, high: '#d3bda6', low: '#6f8fbc' },
];
/** Snow on the peaks, in the sun and out of it. */
const SNOW = ['#fff3dc', '#a9c6ec'];
const FIELDS = ['#e9cf63', '#b9d65c', '#7cba4d', '#d8b456', '#a2cc5e'];

/**
 * Rolling country that closes the horizon, only seen from near the ground: a patchwork of
 * fields, a wooded ridge and blue mountains. Distance is painted in, so it costs one draw call.
 */
export function Hills({ arena: { width, depth, kind } }: { arena: Arena }) {
  const geometry = useMemo(() => {
    const at: number[] = [],
      paint: number[] = [];
    const haze = new Color(kind === 'barn' ? '#d2e4ea' : '#e4dfd4'),
      sun = new Vector3(-0.5, 0.75, 0.4).normalize(),
      // The mountains are lit from the side, or they would have no form.
      slant = new Vector3(-0.78, 0.36, -0.1).normalize(),
      color = new Color(),
      tint = new Color();
    (kind === 'barn' ? RIDGES : PLAINS).forEach((ridge, layer) => {
      // Mountains are cut in broad facets, hills are round.
      const [around, rows] = [[336, 336, 210][layer], [14, 18, 11][layer]];
      const fine = around / 168;
      const point = (i: number, k: number) => {
        const a = ((i % around) / around) * Math.PI * 2,
          t = k / rows,
          s = ridge.seed;
        const crest = (rate: number, at: number) => 1 - Math.abs(Math.sin(a * rate + at));
        const swell =
          layer === 2
            ? 0.3 + 0.56 * crest(5.5, s) ** 1.4 + 0.3 * crest(12.5, s * 2) + 0.08 * crest(31, s)
            : 0.62 +
              0.24 * Math.sin(a * 3 + 1 + s) +
              0.17 * Math.sin(a * 7 + 2.4 + s * 2) +
              (0.07 + layer * 0.035) * Math.sin(a * 17 + s * 5) +
              layer * 0.03 * Math.sin(a * 41 + s);
        // Water has cut the mountains into spurs and gullies, deepest half way up.
        const spur =
          layer === 2
            ? (crest(15, t * 2.2 + s) - 0.5) * 0.3 + (crest(38, s - t * 3) - 0.5) * 0.1
            : 0;
        const body = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) - Math.max(0, t - 0.8) * 1.2;
        const roll = layer ? 1 : 1 + 0.2 * Math.sin(a * 9 + t * 6);
        const r = ridge.from + (ridge.to - ridge.from) * t;
        return new Vector3(
          Math.cos(a) * r,
          Math.max(
            0,
            ridge.rise * (swell + spur * Math.sin(Math.min(1, t * 1.1) * Math.PI)) * body * roll,
          ) - 0.4,
          Math.sin(a) * r,
        );
      };
      const grid = Array.from({ length: around }, (_, i) =>
        Array.from({ length: rows + 1 }, (_, k) => point(i, k)),
      );
      const shade = grid.map((column, i) =>
        column.map((p, k) => {
          const along = grid[(i + 1) % around][k].clone().sub(grid[(i + around - 1) % around][k]);
          const out = column[Math.min(rows, k + 1)].clone().sub(column[Math.max(0, k - 1)]);
          const n = out.cross(along).normalize();
          if (n.y < 0) n.negate();
          const light = MathUtils.clamp(n.dot(sun) * 0.9 + 0.22, 0, 1);
          color.set(ridge.low).lerp(tint.set(ridge.high), light);
          // Haze gathers at the foot of every ridge behind the first.
          const foot = layer ? Math.max(0, 1 - (p.y / ridge.rise) * 1.5) * 0.3 : 0;
          return color.clone().lerp(haze, Math.min(0.94, ridge.haze + foot));
        }),
      );
      /** The field a patch of slope belongs to: rows of them up the hill, none in line with the next. */
      const field = (i: number, k: number) => {
        const tier = Math.floor((k + 1.2 * Math.sin(i * 0.11)) / 4),
          along = i + tier * 5 + 1.5 * Math.sin(k * 0.7 + tier),
          plot = Math.floor(along / 9);
        const sown = noise(plot * 3.7 + 40, tier * 5.3 + 2);
        return { key: plot * 31 + tier, sown, furrow: Math.floor(along * (tier % 2 ? 1 : 0.5)) };
      };
      let crop: Color | null = null;
      const corner = (i: number, k: number) => {
        const j = i % around;
        at.push(...grid[j][k].toArray());
        color.copy(shade[j][k]);
        // The slope keeps its light and shade whatever is sown on it.
        if (crop) color.lerp(crop, 0.66).multiplyScalar(0.72 + shade[j][k].g * 0.36);
        paint.push(...color.toArray());
      };
      const plough = new Color(),
        hedges: [number, number][] = [];
      const [e, f] = [new Vector3(), new Vector3()];
      /** One flat facet of rock, or of snow where it is high and not too steep. */
      const facet = (a: Vector3, b: Vector3, c: Vector3) => {
        e.subVectors(b, a).cross(f.subVectors(c, a)).normalize();
        if (e.y < 0) e.negate();
        const high = (a.y + b.y + c.y) / 3 / ridge.rise,
          light = MathUtils.smoothstep(e.dot(slant), 0.12, 0.62),
          white = high + e.y * 0.22 > 0.78 + 0.07 * Math.sin(a.x * 0.31) * Math.sin(a.z * 0.27);
        color.set(white ? SNOW[1] : ridge.low).lerp(tint.set(white ? SNOW[0] : ridge.high), light);
        for (const p of [a, b, c]) {
          const foot = Math.max(0, 1 - (p.y / ridge.rise) * 2.2) * 0.5;
          at.push(p.x, p.y, p.z);
          paint.push(
            ...tint
              .copy(color)
              .lerp(haze, Math.min(0.94, ridge.haze + foot))
              .toArray(),
          );
        }
      };
      for (let i = 0; i < around; i++)
        for (let k = 0; k < rows; k++) {
          if (layer === 2) {
            const [p, q] = [grid[i], grid[(i + 1) % around]];
            facet(p[k], p[k + 1], q[k]);
            facet(q[k], p[k + 1], q[k + 1]);
            continue;
          }
          crop = null;
          if (layer < 2 && k > 0) {
            const { key, sown, furrow } = field(i, k);
            if (sown > 0.36)
              crop = plough
                .set(FIELDS[Math.floor(sown * 97) % FIELDS.length])
                .multiplyScalar(furrow % 2 ? 1 : 0.9)
                .lerp(haze, ridge.haze);
            if (k < rows * 0.72 && (field(i + 1, k).key !== key || field(i, k + 1).key !== key))
              hedges.push([i, k]);
          }
          corner(i, k);
          corner(i, k + 1);
          corner(i + 1, k);
          corner(i + 1, k);
          corner(i, k + 1);
          corner(i + 1, k + 1);
        }
      if (layer === 2) return;
      // Woods along the slopes, small enough to give the hills their size.
      const wood = layer ? bushCrown() : leafyCrown(1),
        lump = hedgeLump();
      const deep = new Color(layer ? '#2f7355' : '#377a45'),
        lit = new Color(layer ? '#5da06a' : '#86bf52');
      const rng = new Random(layer ? 77 : 41);
      const grow = (
        leaves: LeafShape,
        i: number,
        k: number,
        s: number,
        stray: number,
        sunk: number,
      ) => {
        const foot = grid[i][k],
          [ox, oz] = [(rng.next() - 0.5) * stray, (rng.next() - 0.5) * stray];
        for (let c = 0; c < leaves.light.length; c++) {
          at.push(
            foot.x + ox + leaves.at[c * 3] * s,
            foot.y - s * sunk + leaves.at[c * 3 + 1] * s,
            foot.z + oz + leaves.at[c * 3 + 2] * s,
          );
          paint.push(
            ...color
              .lerpColors(deep, lit, leaves.light[c])
              .lerp(haze, ridge.haze + 0.06)
              .toArray(),
          );
        }
      };
      for (let n = 0; n < (layer ? 150 : 110); n++) {
        const i = Math.floor(rng.next() * around);
        if (noise((i / fine) * 0.13 + layer * 9, 4) < 0.42) continue;
        const k = 1 + Math.floor(rng.next() * (rows * 0.7));
        grow(wood, i, k, (layer ? 2.6 : 1.7) * (0.6 + rng.next() * 0.8), 5, layer ? 0.1 : 0.7);
      }
      // Hedges part the fields, with a gap here and there to drive through.
      for (const [i, k] of hedges)
        if (rng.next() < 0.7)
          grow(lump, i, k, (layer ? 1.05 : 0.7) + rng.next() ** 3 * 0.9, 0.9, 0);
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(at, 3));
    g.setAttribute('color', new Float32BufferAttribute(paint, 3));
    return g;
  }, [kind]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} position={[width / 2, LOW, depth / 2]} raycast={() => null}>
      <meshBasicMaterial vertexColors side={2} fog={false} toneMapped={false} />
    </mesh>
  );
}

const ROWS = 13;
const FURROW = 0.72;
/** What grows in each bed: shape, size, sunlit greens. */
const SOWN: { kind: PlantKind; size: number; greens: string[] }[] = [
  { kind: 'corn', size: 0.98, greens: ['#8fae3e', '#a9b843'] },
  { kind: 'cabbage', size: 0.86, greens: ['#7fb866', '#9ac873'] },
  { kind: 'sunflower', size: 0.94, greens: ['#6f9f3c', '#7fae45'] },
];
function Crops({ beds }: { beds: [number, number, number][] }) {
  const rich = useQuality() === 'high';
  const [soil, plants] = useMemo(() => {
    const k = new PropKit(9),
      rng = new Random(841);
    beds.forEach(([x, z, columns], bed) => {
      const { kind, size, greens } = SOWN[bed % SOWN.length];
      for (let i = 0; i < columns; i++) {
        k.box(x + i * FURROW, LOW + 0.03, z + (ROWS - 1) * 0.31, 0.44, 0.2, ROWS * 0.62 + 0.4, {
          color: '#84623f',
          bevel: 0.08,
          vary: 0.14,
          made: 'stone',
        });
        for (let row = 0; row < ROWS; row++)
          k.plant(
            x + i * FURROW + (rng.next() - 0.5) * 0.08,
            LOW + 0.1,
            z + row * 0.62 + (rng.next() - 0.5) * 0.12,
            size * (0.84 + rng.next() * 0.3),
            kind,
            { color: greens[(row + i) % 2], ry: rng.next() * 6.28 },
          );
      }
    });
    return [k.build(), k.plants];
  }, [beds]);
  useEffect(() => () => soil.dispose(), [soil]);
  return (
    <>
      <mesh geometry={soil} material={propPaint(rich)} receiveShadow />
      <Plants plants={plants} rich={rich} />
    </>
  );
}

function Windmill({ x, z }: { x: number; z: number }) {
  const blades = useRef<Group>(null);
  const calm = useCalm();
  const painted = propPaint(useQuality() === 'high');
  const [tower, vanes] = useMemo(() => {
    const t = new PropKit(3);
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      t.beam([a * 0.75, 0, b * 0.75], [a * 0.2, 5, b * 0.2], 0.13, { color: '#d8ccaa' });
    for (let i = 0; i < 5; i++) {
      const s = 1.4 - i * 0.22;
      t.box(0, 0.6 + i * 0.95, 0, s, 0.09, s, { color: '#b99b6e' });
    }
    t.box(0, 5.05, 0, 0.6, 0.3, 0.9, { color: '#9c5a3e', bevel: 0.05 });
    t.box(0, 5.1, -1.1, 0.06, 0.8, 1.1, { color: '#a8452f' });
    const v = new PropKit(4);
    for (let i = 0; i < 10; i++)
      v.group(
        0,
        0,
        0,
        0,
        () => {
          v.box(0, 0.9, 0, 0.06, 1.8, 0.05, { color: '#8b9a96' });
          v.box(0.1, 1.2, 0, 0.42, 1.1, 0.05, { color: '#e9dfc4', ry: 0.3 });
        },
        0,
        (i * Math.PI) / 5,
      );
    v.tube(0, 0, 0, 0.24, 0.24, 0.2, { color: '#b9603c', rx: Math.PI / 2, sides: 12 });
    return [t.build(), v.build()];
  }, []);
  useFrame((_, dt) => {
    if (blades.current && !calm) blades.current.rotation.z += Math.min(dt, 0.1) * 0.4;
  });
  return (
    <group position={[x, LOW, z]} rotation={[0, 0.7, 0]}>
      <mesh geometry={tower} material={painted} castShadow />
      <group ref={blades} position={[0, 5.1, 0.6]}>
        <mesh geometry={vanes} material={painted} />
      </group>
    </group>
  );
}

/** Water over a shelving bed: clear at the rim, deep in the middle, with the sky on its ripples. */
function waterMaterial() {
  const material = new MeshLambertMaterial({ transparent: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vAt; varying float vOut;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvAt = position.xz; vOut = uv.x;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWind; varying vec2 vAt; varying float vOut;
        float ripple(vec2 p) {
          return sin(p.x * 3.1 + uWind * 1.1 + sin(p.y * 2.3 - uWind * 0.6) * 1.4)
            * sin(p.y * 3.7 - uWind * 0.8 + sin(p.x * 1.9) * 1.7);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `float wave = ripple(vAt * 0.42) * 0.78 + ripple(vAt * 1.1 + 4.0) * 0.22;
        float deep = smoothstep(1.0, 0.45, vOut);
        diffuseColor.rgb = mix(vec3(0.24, 0.46, 0.4), vec3(0.035, 0.19, 0.27), deep);
        // Bands of sky between the ripples, a bright lip where the water meets the sand.
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.66, 0.76), smoothstep(-0.1, 0.7, wave) * 0.4);
        diffuseColor.rgb += vec3(0.2) * smoothstep(0.62, 0.78, wave);
        float lip = smoothstep(0.035, 0.0, abs(vOut - 0.955 + wave * 0.022));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.95, 0.9), lip * 0.75);
        diffuseColor.a = mix(0.55, 0.97, deep) * smoothstep(1.0, 0.965, vOut);`,
      );
  };
  return material;
}
/** An uneven round patch, `uv.x` growing from its middle to its rim. */
function patch(radius: number, squash: number) {
  const at: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const RINGS = 6,
    ROUND = 48;
  for (let ring = 0; ring <= RINGS; ring++)
    for (let i = 0; i <= ROUND; i++) {
      const a = (i / ROUND) * Math.PI * 2,
        r = (radius * ring) / RINGS;
      const out = r * (1 + 0.07 * Math.sin(a * 3 + 1) + 0.045 * Math.sin(a * 5 + 2.6));
      at.push(Math.cos(a) * out, 0, Math.sin(a) * out * squash);
      uv.push(ring / RINGS, i / ROUND);
      if (!ring || !i) continue;
      const n = ROUND + 1,
        c = ring * n + i;
      index.push(c, c - 1, c - n - 1, c, c - n - 1, c - n);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function Pond({ x, z }: { x: number; z: number }) {
  const rich = useQuality() === 'high';
  const made = useMemo(() => {
    const k = new PropKit(21),
      rng = new Random(21);
    // Stones along the bank, reeds in two corners, lily pads on the quiet side.
    for (let i = 0; i < 17; i++) {
      const a = i * 0.37 + rng.next() * 0.2,
        s = 0.16 + rng.next() * 0.26;
      if (i % 6 === 2) continue;
      k.ball(Math.cos(a) * 3.42, LOW + s * 0.3, Math.sin(a) * 2.56, s, {
        color: ['#a3a294', '#8e928a', '#b5ae9a'][i % 3],
        flat: 0.7,
        ry: rng.next() * 6,
      });
    }
    for (const [cx, cz, count] of [
      [-2.75, -1.35, 9],
      [0.4, -2.45, 5],
    ])
      for (let i = 0; i < count; i++)
        k.plant(
          cx + (rng.next() - 0.5) * 1.1,
          LOW,
          cz + (rng.next() - 0.5) * 0.6,
          0.7 + rng.next() * 0.35,
          'reed',
          {
            color: '#7d9f48',
            ry: rng.next() * 6,
          },
        );
    for (const [px, pz, r] of [
      [1.2, -0.9, 0.3],
      [1.75, -0.6, 0.22],
      [0.75, -1.25, 0.2],
      [-1.4, 0.9, 0.26],
      [-0.95, 1.2, 0.18],
    ])
      k.tube(px, LOW + 0.075, pz, r, r, 0.02, { color: '#5c9f4d', sides: 11, made: 'leaf' });
    k.ball(1.2, LOW + 0.13, -0.9, 0.085, { color: '#f3b6c8', flat: 0.7, made: 'plain' });
    return {
      bank: patch(3.75, 0.76),
      water: patch(3.25, 0.76),
      props: k.build(),
      plants: k.plants,
    };
  }, []);
  const water = useMemo(waterMaterial, []);
  useEffect(
    () => () => {
      for (const thing of [made.bank, made.water, made.props, water]) thing.dispose();
    },
    [made, water],
  );
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={made.bank} position={[0, LOW + 0.015, 0]} receiveShadow>
        <meshLambertMaterial color="#c4b083" />
      </mesh>
      <mesh geometry={made.water} position={[0, LOW + 0.05, 0]} material={water} receiveShadow />
      <mesh geometry={made.props} material={propPaint(rich)} castShadow receiveShadow />
      <Plants plants={made.plants} rich={rich} />
    </group>
  );
}

/** Woods further out: soft clumps that thin away and pale with distance. */
function Woods({
  width,
  depth,
  barn,
  rich,
}: {
  width: number;
  depth: number;
  barn: boolean;
  rich: boolean;
}) {
  const shades = useRef<InstancedMesh>(null);
  const count = barn ? 150 : 80;
  const { plants, spots } = useMemo(() => {
    const rng = new Random(811),
      haze = new Color(barn ? '#8cbb62' : '#97ad5a');
    const plants: Plant[] = [],
      spots: Matrix4[] = [];
    const object = new Object3D();
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / 5);
      const angle = row * 2.399,
        out = 0.5 + (row % 6) * 0.17;
      const x =
        width / 2 + Math.cos(angle) * (width * 0.5 + 15 + out * 24) + (rng.next() - 0.5) * 8;
      const z =
        depth / 2 + Math.sin(angle) * (depth * 0.5 + 15 + out * 24) + (rng.next() - 0.5) * 8;
      const scale = MathUtils.lerp(1.1, 2.1, rng.next());
      const golden = i % 17 === 0,
        fir = !golden && (barn ? row % 7 === 3 : row % 3 === 1);
      object.rotation.set(0, rng.next() * 6.28, 0);
      object.position.set(x, LOW - scale * 0.04, z);
      object.scale.setScalar(1);
      object.updateMatrix();
      const color = fir ? '#4d9460' : golden ? '#d3a13c' : ['#5aa64a', '#6cb84c', '#8cc04e'][i % 3];
      const plant = plantAt(
        fir ? 'pine' : i % 2 ? 'round' : 'broad',
        color,
        object.matrix,
        scale * (fir ? 1.1 : 0.98),
        rng,
      );
      plant.color.lerp(haze, 0.1 + (row % 6) * 0.05);
      plants.push(plant);
      // Painted shadows: these trees stand outside the area the shadow map covers.
      object.position.set(x + scale * 1.05, LOW + 0.28 - i * 0.0015, z - scale * 0.82);
      object.rotation.set(0, 0.67, 0);
      object.scale.set(scale * 1.3, 1, scale * (fir ? 0.7 : 0.98));
      object.updateMatrix();
      spots.push(object.matrix.clone());
    }
    return { plants, spots };
  }, [width, depth, barn, count]);
  useLayoutEffect(() => {
    const mesh = shades.current!;
    spots.forEach((spot, i) => mesh.setMatrixAt(i, spot));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [spots]);
  return (
    <>
      <Plants plants={plants} rich={rich} shadows={false} />
      <instancedMesh
        key={count}
        ref={shades}
        args={[shadeGeometry, undefined, count]}
        renderOrder={-1}
      >
        {/* Each lies a hair below the one before and tests depth, so overlaps stay one tone. */}
        <meshBasicMaterial color="#12352c" vertexColors transparent opacity={0.62} />
      </instancedMesh>
    </>
  );
}

export const Countryside = memo(function Countryside({
  arena,
  close = false,
}: {
  arena: Arena;
  /** Seen from the ground, where blades of grass need to bend. */
  close?: boolean;
}) {
  const { width, depth, kind } = arena;
  const barn = kind === 'barn',
    rich = useQuality() === 'high';
  const lawn = useMemo(
    () => (rich ? groundTextures(kind, width, depth, true).near : null),
    [rich, kind, width, depth],
  );
  useWind();
  const beds = useMemo<[number, number, number][]>(
    () => [
      [width + 4.4, -0.6, 8],
      [2, -11, 13],
      [width + 5.4, depth - 9.4, 6],
    ],
    [width, depth],
  );
  return (
    <group>
      <Land kind={kind} width={width} depth={depth} />
      <Woods width={width} depth={depth} barn={barn} rich={rich} />
      {lawn && (
        <Grass
          ground={lawn}
          area={[-APRON + 1, -APRON + 1, width + APRON - 1, depth + APRON - 1]}
          count={barn ? 9000 : 6500}
          y={LOW}
          close={close}
        />
      )}
      {barn && (
        <>
          <Crops beds={beds} />
          <Pond x={-7.6} z={4.4} />
          <Windmill x={-6.4} z={depth - 5} />
        </>
      )}
    </group>
  );
});
