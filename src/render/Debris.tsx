import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Euler,
  Vector2,
  Vector3,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Random, type Arena, type ArenaKind } from '../sim/data';

// What lies about on the floor, for a near eye only: there is one square of it that goes with the
// driver, and whatever falls out at one side comes in again at the other. So it is always there
// and never more than a few hundred pieces.

/** Side of the square, in metres. */
const SQUARE = 24;

interface Kind {
  shape: () => BufferGeometry;
  count: number;
  hues: string[];
  /** Smallest and largest size. */
  size: [number, number];
  /** How far a piece may lean over. */
  tumble: number;
  /** Pieces in one heap, and how far these spread along the way of the wheels and across it. */
  heap: number;
  spread: [number, number];
}

/** A stalk that has been driven over: bowed one way, kinked the other, open at both ends. */
export function stalk() {
  const g = new CylinderGeometry(0.02, 0.031, 1, 3, 4, true).rotateZ(Math.PI / 2);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i);
    at.setZ(i, at.getZ(i) + x * x * 0.62 - 0.05);
    at.setY(i, at.getY(i) + 0.035 + Math.max(0, x - 0.1) * 0.2);
  }
  g.computeVertexNormals();
  return g;
}
/** A lump of soil or a stone, flat below, with no two corners alike. */
export function lump(fine: number) {
  const ball = new IcosahedronGeometry(1, fine);
  ball.deleteAttribute('uv');
  ball.deleteAttribute('normal');
  const g = mergeVertices(ball);
  ball.dispose();
  const at = g.attributes.position,
    rng = new Random(5);
  for (let i = 0; i < at.count; i++) {
    const r = 0.78 + rng.next() * 0.42;
    at.setXYZ(i, at.getX(i) * r, Math.max(-0.12, at.getY(i) * r * 0.62), at.getZ(i) * r);
  }
  const broken = g.toNonIndexed();
  g.dispose();
  broken.computeVertexNormals();
  return broken;
}

const LYING: Record<ArenaKind, Kind[]> = {
  barn: [
    {
      shape: stalk,
      count: 1500,
      hues: ['#ecca76', '#dcb15a', '#f7dd9a', '#c0913f'],
      size: [0.14, 0.42],
      tumble: 0.2,
      heap: 34,
      spread: [0.62, 0.3],
    },
    {
      shape: () => lump(1),
      count: 210,
      hues: ['#9a7048', '#86603c', '#b48a5c', '#a89a86'],
      size: [0.035, 0.115],
      tumble: 0.5,
      heap: 6,
      spread: [0.42, 0.16],
    },
    {
      shape: () => lump(0),
      count: 900,
      hues: ['#a57a4e', '#8d6540', '#bb9164'],
      size: [0.012, 0.04],
      tumble: 0.8,
      heap: 26,
      spread: [0.75, 0.24],
    },
  ],
  yard: [
    {
      shape: () => lump(1),
      count: 170,
      hues: ['#a7a197', '#83807c', '#c4b99f', '#6f6d6c'],
      size: [0.03, 0.09],
      tumble: 0.6,
      heap: 5,
      spread: [0.5, 0.2],
    },
    {
      shape: () => lump(0),
      count: 1100,
      hues: ['#a7a197', '#83807c', '#c4b99f', '#6f6d6c', '#b89a72'],
      size: [0.012, 0.036],
      tumble: 0.8,
      heap: 30,
      spread: [0.85, 0.22],
    },
    {
      shape: stalk,
      count: 90,
      hues: ['#8c7a5c', '#c2a878', '#5d5a56'],
      size: [0.12, 0.34],
      tumble: 0.2,
      heap: 5,
      spread: [0.4, 0.3],
    },
  ],
};

/** The piece that lies nearest of all its copies, shrinking to nothing where the square ends. */
const placed = /* glsl */ `
  vec2 home = uEye + mod(aSpot - uEye + ${(SQUARE / 2).toFixed(1)}, ${SQUARE.toFixed(1)}) - ${(SQUARE / 2).toFixed(1)};
  float lies = 1.0 - smoothstep(${(SQUARE * 0.3).toFixed(1)}, ${(SQUARE * 0.48).toFixed(1)}, distance(home, uEye));
  vec2 inner = min(home, uFloor - home);
  lies *= step(0.25, min(inner.x, inner.y));
  vec4 put = instanceMatrix * vec4(transformed * lies, 1.0) + vec4(home.x, 0.0, home.y, 0.0);`;

function material(eye: Vector2, floor: Vector2) {
  const m = new MeshLambertMaterial();
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uEye: { value: eye }, uFloor: { value: floor } });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 aSpot; uniform vec2 uEye; uniform vec2 uFloor;',
      )
      .replace(
        '#include <project_vertex>',
        `${placed}
        vec4 mvPosition = modelViewMatrix * put;
        gl_Position = projectionMatrix * mvPosition;`,
      )
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = modelMatrix * put;');
  };
  m.customProgramCacheKey = () => 'debris';
  return m;
}

function strew(kind: Kind, seed: number, eye: Vector2, floor: Vector2) {
  const rng = new Random(seed),
    spots = new Float32Array(kind.count * 2),
    geometry = kind.shape(),
    mesh = new InstancedMesh(geometry, material(eye, floor), kind.count);
  const [matrix, turn, color] = [new Matrix4(), new Quaternion(), new Color()];
  const bell = () => rng.next() + rng.next() + rng.next() - 1.5;
  // Wheels and brooms have swept it together: heaps that thin out at both ends, floor between them,
  // and hardly a piece that lies alone.
  let [x, z, way, left, big] = [0, 0, 0, 0, 1];
  for (let i = 0; i < kind.count; i++) {
    if (left-- <= 0) {
      [x, z] = [rng.next() * SQUARE, rng.next() * SQUARE];
      way = 0.35 + bell() * 0.5;
      big = 0.55 + rng.next() * 0.9;
      left = rng.next() < 0.25 ? 1 : kind.heap * big * big;
    }
    const [along, across] = [bell() * 2 * big * kind.spread[0], bell() * 2 * big * kind.spread[1]];
    spots.set(
      [
        x + Math.cos(way) * along - Math.sin(way) * across,
        z + Math.sin(way) * along + Math.cos(way) * across,
      ],
      i * 2,
    );
    // The largest lie in the middle.
    const [least, most] = kind.size,
      middle = Math.max(0, 1 - Math.hypot(along / kind.spread[0], across / kind.spread[1]) / 1.6),
      size = least + (most - least) * rng.next() ** 1.6 * (0.35 + 0.65 * middle);
    turn.setFromEuler(
      new Euler(
        (rng.next() - 0.5) * kind.tumble,
        rng.next() * Math.PI * 2,
        (rng.next() - 0.5) * kind.tumble,
      ),
    );
    matrix.compose(new Vector3(0, 0.012, 0), turn, new Vector3(size, size, size));
    mesh.setMatrixAt(i, matrix);
    const hue = kind.hues[Math.floor(rng.next() * kind.hues.length)];
    mesh.setColorAt(i, color.set(hue).multiplyScalar(0.8 + rng.next() * 0.35));
  }
  geometry.setAttribute('aSpot', new InstancedBufferAttribute(spots, 2));
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  return mesh;
}

/** Straw and clods on the farm, gravel in the yard. Stands in the frame of the arena. */
export function Debris({ arena }: { arena: Arena }) {
  const { width, depth, kind } = arena;
  const eye = useRef(new Vector2());
  const meshes = useMemo(() => {
    const floor = new Vector2(width, depth);
    return LYING[kind].map((one, i) => strew(one, 71 + i, eye.current, floor));
  }, [width, depth, kind]);
  useEffect(
    () => () => {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        (mesh.material as MeshLambertMaterial).dispose();
        mesh.dispose();
      }
    },
    [meshes],
  );
  useFrame(({ camera }) => {
    eye.current.set(camera.position.x + width / 2, camera.position.z + depth / 2);
  });
  return meshes.map((mesh, i) => <primitive key={`${kind}${i}`} object={mesh} />);
}
