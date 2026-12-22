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
  MeshLambertMaterial,
  Object3D,
  Vector3,
} from 'three';
import { Random, type Arena, type ArenaKind } from '../sim/data';
import { LOW } from './dressing';
import { noise } from './finale-kit';
import { APRON, groundTextures, LAND } from './ground-paint';
import { useCalm, useQuality } from './motion';
import { PropKit } from './prop-kit';
import { bushCrown, leafyCrown, woodsTree } from './tree-shapes';

const shadeGeometry = new CircleGeometry(1, 20).rotateX(-Math.PI / 2);
const painted = new MeshLambertMaterial({ vertexColors: true });

/** All the land in one draw call: detail beside the arena melting into quiet fields. */
function Land({ kind, width, depth }: { kind: ArenaKind; width: number; depth: number }) {
  const fine = useQuality() === 'high';
  const material = useMemo(() => {
    const { near, far } = groundTextures(kind, width, depth, fine);
    const m = new MeshLambertMaterial({ map: far });
    const [w, d] = [width + APRON * 2, depth + APRON * 2];
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uNear = { value: near };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uNear;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec2 near = (vMapUv - 0.5) * vec2(${(LAND / w).toFixed(4)}, ${(LAND / d).toFixed(4)}) + 0.5;
          vec2 rim = min(near, 1.0 - near) * vec2(${w.toFixed(1)}, ${d.toFixed(1)});
          float detail = smoothstep(0.5, 9.0, min(rim.x, rim.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uNear, near).rgb, detail);`,
        );
    };
    m.customProgramCacheKey = () => `land${w}x${d}`;
    return m;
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
  { from: 90, to: 128, rise: 5.2, seed: 0, haze: 0.08, high: '#8fc65a', low: '#5d9c50' },
  { from: 132, to: 160, rise: 13, seed: 3.1, haze: 0.42, high: '#7fb565', low: '#4c8a5c' },
  { from: 168, to: 205, rise: 26, seed: 7.4, haze: 0.74, high: '#7ea78c', low: '#5d8c8e' },
];
const FIELDS = ['#e9cf63', '#b9d65c', '#7cba4d', '#d8b456', '#a2cc5e'];

/**
 * Rolling country that closes the horizon, only seen from near the ground: a patchwork of
 * fields, a wooded ridge and blue mountains. Distance is painted in, so it costs one draw call.
 */
export function Hills({ width, depth }: { width: number; depth: number }) {
  const geometry = useMemo(() => {
    const at: number[] = [],
      paint: number[] = [];
    const haze = new Color('#d7e6dc'),
      sun = new Vector3(-0.5, 0.75, 0.4).normalize(),
      color = new Color(),
      tint = new Color();
    const around = 168;
    RIDGES.forEach((ridge, layer) => {
      const rows = layer ? 6 : 9;
      const point = (i: number, k: number) => {
        const a = ((i % around) / around) * Math.PI * 2,
          t = k / rows,
          s = ridge.seed;
        const swell =
          0.62 +
          0.24 * Math.sin(a * 3 + 1 + s) +
          0.17 * Math.sin(a * 7 + 2.4 + s * 2) +
          (0.07 + layer * 0.035) * Math.sin(a * 17 + s * 5) +
          layer * 0.03 * Math.sin(a * 41 + s);
        const body = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) - Math.max(0, t - 0.8) * 1.2;
        const roll = layer ? 1 : 1 + 0.2 * Math.sin(a * 9 + t * 6);
        const r = ridge.from + (ridge.to - ridge.from) * t;
        return new Vector3(
          Math.cos(a) * r,
          Math.max(0, ridge.rise * swell * body * roll) - 0.4,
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
          if (!layer) {
            // Fields follow the slope in broad strips between hedges.
            const strip = noise(i * 0.21 + 40, k * 0.55);
            if (strip > 0.52 && k > 0)
              color.lerp(tint.set(FIELDS[Math.floor(strip * 97) % FIELDS.length]), 0.62);
          }
          // Haze gathers at the foot of every ridge behind the first.
          const foot = layer ? Math.max(0, 1 - (p.y / ridge.rise) * 1.5) * 0.3 : 0;
          return color.clone().lerp(haze, Math.min(0.94, ridge.haze + foot));
        }),
      );
      const corner = (i: number, k: number) => {
        const j = i % around;
        at.push(...grid[j][k].toArray());
        paint.push(...shade[j][k].toArray());
      };
      for (let i = 0; i < around; i++)
        for (let k = 0; k < rows; k++) {
          corner(i, k);
          corner(i, k + 1);
          corner(i + 1, k);
          corner(i + 1, k);
          corner(i, k + 1);
          corner(i + 1, k + 1);
        }
      if (layer === 2) return;
      // Woods along the slopes, small enough to give the hills their size.
      const wood = layer ? bushCrown() : leafyCrown(1);
      const deep = new Color(layer ? '#2f7355' : '#377a45'),
        lit = new Color(layer ? '#5da06a' : '#86bf52');
      const rng = new Random(layer ? 77 : 41);
      for (let n = 0; n < (layer ? 90 : 110); n++) {
        const i = Math.floor(rng.next() * around);
        if (noise(i * 0.13 + layer * 9, 4) < 0.42) continue;
        const k = 1 + Math.floor(rng.next() * (rows * 0.7)),
          foot = grid[i][k],
          s = (layer ? 3 : 1.7) * (0.7 + rng.next() * 0.7),
          [ox, oz] = [(rng.next() - 0.5) * 5, (rng.next() - 0.5) * 5];
        for (let c = 0; c < wood.light.length; c++) {
          at.push(
            foot.x + ox + wood.at[c * 3] * s,
            foot.y - s * (layer ? 0.1 : 0.7) + wood.at[c * 3 + 1] * s,
            foot.z + oz + wood.at[c * 3 + 2] * s,
          );
          paint.push(
            ...color
              .lerpColors(deep, lit, wood.light[c])
              .lerp(haze, ridge.haze + 0.06)
              .toArray(),
          );
        }
      }
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(at, 3));
    g.setAttribute('color', new Float32BufferAttribute(paint, 3));
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} position={[width / 2, LOW, depth / 2]} raycast={() => null}>
      <meshBasicMaterial vertexColors side={2} fog={false} toneMapped={false} />
    </mesh>
  );
}

function Crops({ beds }: { beds: [number, number, number][] }) {
  const plants = useRef<InstancedMesh>(null);
  const rows = 13;
  const total = beds.reduce((sum, [, , columns]) => sum + columns * rows, 0);
  const soil = useMemo(() => {
    const k = new PropKit(9);
    for (const [x, z, columns] of beds)
      for (let i = 0; i < columns; i++)
        k.box(x + i * 0.72, LOW + 0.03, z + (rows - 1) * 0.31, 0.44, 0.2, rows * 0.62 + 0.4, {
          color: '#84623f',
          bevel: 0.08,
          vary: 0.14,
        });
    return k.build();
  }, [beds]);
  useEffect(() => () => soil.dispose(), [soil]);
  useLayoutEffect(() => {
    const obj = new Object3D(),
      rng = new Random(841),
      color = new Color();
    let n = 0;
    beds.forEach(([x, z, columns], bed) => {
      for (let column = 0; column < columns; column++)
        for (let row = 0; row < rows; row++) {
          obj.position.set(x + column * 0.72, LOW + 0.34, z + row * 0.62);
          obj.rotation.set(0, rng.next() * Math.PI, 0);
          const s = 0.75 + rng.next() * 0.4;
          obj.scale.set(s, (bed ? 0.6 : 1) * s, s);
          obj.updateMatrix();
          plants.current!.setMatrixAt(n, obj.matrix);
          color.set((bed ? ['#5f9a4e', '#77ad57'] : ['#7f9f3f', '#a9b04a'])[(row + column) % 2]);
          plants.current!.setColorAt(n++, color);
        }
    });
    plants.current!.instanceMatrix.needsUpdate = true;
    plants.current!.instanceColor!.needsUpdate = true;
    plants.current!.computeBoundingSphere();
  }, [beds]);
  return (
    <>
      <mesh geometry={soil} material={painted} receiveShadow />
      <instancedMesh ref={plants} args={[undefined, undefined, total]}>
        <coneGeometry args={[0.32, 0.9, 5]} />
        <meshLambertMaterial />
      </instancedMesh>
    </>
  );
}

function Windmill({ x, z }: { x: number; z: number }) {
  const blades = useRef<Group>(null);
  const calm = useCalm();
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

function Pond({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, LOW, z]}>
      {(
        [
          [3.5, 0.015, '#c9b98c'],
          [3.1, 0.025, '#5f94a0'],
          [2.4, 0.035, '#75adb6'],
        ] as const
      ).map(([r, y, color]) => (
        <mesh key={r} position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 0.74, 1]}>
          <circleGeometry args={[r, 28]} />
          <meshLambertMaterial color={color} />
        </mesh>
      ))}
    </group>
  );
}

/** Woods further out: soft clumps that thin away and pale with distance. */
function Woods({
  width,
  depth,
  barn,
  close,
}: {
  width: number;
  depth: number;
  barn: boolean;
  close: boolean;
}) {
  const trees = useRef<InstancedMesh>(null),
    shades = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => woodsTree(close ? 2 : 1), [close]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const count = barn ? 150 : 80;
  useLayoutEffect(() => {
    const rng = new Random(811),
      object = new Object3D(),
      color = new Color(),
      haze = new Color(barn ? '#8cbb62' : '#a3ab80');
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / 5);
      const angle = row * 2.399,
        out = 0.5 + (row % 6) * 0.17;
      const x =
        width / 2 + Math.cos(angle) * (width * 0.5 + 15 + out * 24) + (rng.next() - 0.5) * 8;
      const z =
        depth / 2 + Math.sin(angle) * (depth * 0.5 + 15 + out * 24) + (rng.next() - 0.5) * 8;
      const scale = MathUtils.lerp(1.1, 2.1, rng.next());
      object.rotation.set(0, rng.next() * 6.28, 0);
      object.position.set(x, LOW - scale * 0.04, z);
      object.scale.setScalar(scale * 0.98);
      object.updateMatrix();
      trees.current!.setMatrixAt(i, object.matrix);
      color.set(['#57a851', '#6cb84c', '#88c452', '#d3ab4c'][i % 17 === 0 ? 3 : i % 3]);
      color.lerp(haze, 0.12 + (row % 6) * 0.06);
      trees.current!.setColorAt(i, color);
      // Painted shadows: these trees stand outside the area the shadow map covers.
      object.position.set(x + scale * 1.05, LOW + 0.28 - i * 0.0015, z - scale * 0.82);
      object.rotation.set(0, 0.67, 0);
      object.scale.set(scale * 1.3, 1, scale * 0.98);
      object.updateMatrix();
      shades.current!.setMatrixAt(i, object.matrix);
    }
    for (const mesh of [trees.current!, shades.current!]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [width, depth, barn, count, geometry]);
  return (
    <>
      <instancedMesh key={`trees${count}${close}`} ref={trees} args={[geometry, undefined, count]}>
        <meshLambertMaterial vertexColors />
      </instancedMesh>
      <instancedMesh
        key={`shades${count}`}
        ref={shades}
        args={[shadeGeometry, undefined, count]}
        renderOrder={-1}
      >
        {/* Each lies a hair below the one before and tests depth, so overlaps stay one tone. */}
        <meshBasicMaterial color="#1c4a35" transparent opacity={0.3} />
      </instancedMesh>
    </>
  );
}

export const Countryside = memo(function Countryside({
  arena,
  close = false,
}: {
  arena: Arena;
  /** Seen from the ground, where the trees need rounder outlines. */
  close?: boolean;
}) {
  const { width, depth, kind } = arena;
  const barn = kind === 'barn';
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
      <Woods width={width} depth={depth} barn={barn} close={close} />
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
