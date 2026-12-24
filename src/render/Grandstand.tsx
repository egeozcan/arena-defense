import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Color,
  type Group,
  InstancedBufferAttribute,
  type InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
} from 'three';
import { Random, type Arena } from '../sim/data';
import { LOW } from './dressing';
import { wind } from './Foliage';
import { useQuality } from './motion';
import { PropKit } from './prop-kit';
import { propPaint } from './surface-paint';

// The public: rubber ducks on wooden steps behind the fence. They watch every pop and hop for it.

/** Middle of the front edge, turn, number of seats in a row, and how far it is raised. */
type Stand = [x: number, z: number, turn: number, seats: number, lift: number];
const ROWS = 3,
  SEAT = 0.98,
  RISE = 0.62,
  DEEP = 0.82;

function standsOf({ width: w, depth: d, kind }: Arena): Stand[] {
  const south = Math.PI;
  return kind === 'barn'
    ? [
        [w * 0.24, d + 0.85, south, 9, 0],
        [w * 0.68, d + 0.85, south, 9, 0],
        [-0.9, d * 0.86, Math.PI / 2, 7, 1.3],
        [w + 0.9, d * 0.14, -Math.PI / 2, 7, 1.3],
      ]
    : [
        [w * 0.16, d + 0.9, south, 9, 0],
        [w * 0.5, d + 0.9, south, 11, 0],
        [w * 0.82, d + 0.9, south, 9, 0],
        [-0.95, d * 0.85, Math.PI / 2, 9, 1.3],
        [w + 0.95, d * 0.14, -Math.PI / 2, 9, 1.3],
      ];
}

function steps(k: PropKit, [x, z, turn, seats, lift]: Stand, barn: boolean) {
  const long = seats * SEAT + 0.5,
    post = barn ? '#8a5d3b' : '#5d6b74',
    made = barn ? ('wood' as const) : ('metal' as const);
  k.group(x, LOW, z, turn, () => {
    for (let row = 0; row < ROWS; row++) {
      const [h, back] = [1 + lift + row * RISE, -0.4 - row * DEEP];
      k.box(0, h, back, long, 0.12, 0.62, { color: barn ? '#c39a68' : '#b9bdb6', vary: 0.1, made });
      k.box(0, h - 0.34, back + 0.3, long, 0.4, 0.07, {
        color: ['#c9482f', '#efe4c8', '#2f8597'][row],
        made: 'painted',
      });
      for (let i = 0; i <= 4; i++)
        k.box((i / 4 - 0.5) * (long - 0.2), h / 2, back, 0.14, h, 0.14, { color: post, made });
    }
    // An awning in broad stripes on four poles.
    const top = 1 + lift + ROWS * RISE + 1.62,
      back = -0.4 - (ROWS - 1) * DEEP - 0.5;
    for (const s of [-1, 1]) {
      k.box((s * long) / 2, top / 2, back, 0.15, top, 0.15, { color: post, made });
      k.box((s * long) / 2, (top - 0.5) / 2, 0.1, 0.13, top - 0.5, 0.13, { color: post, made });
    }
    const count = Math.round(long / 0.74),
      wide = long / count,
      run = Math.hypot(0.4 - back, 0.5);
    k.group(
      0,
      top - 0.25,
      (back + 0.4) / 2,
      0,
      () => {
        for (let i = 0; i < count; i++) {
          const color = i % 2 ? '#f6ecd4' : barn ? '#d9482f' : '#2f8fa0',
            u = -long / 2 + (i + 0.5) * wide;
          k.box(u, 0, 0, wide, 0.06, run + 0.3, { color, made: 'plain' });
          // A scalloped rim that hangs down in front.
          k.box(u, -0.13, run / 2 + 0.15, wide, 0.26, 0.05, { color, made: 'plain' });
          k.tube(u, -0.24, run / 2 + 0.15, wide * 0.42, wide * 0.42, 0.045, {
            color,
            rx: Math.PI / 2,
            sides: 16,
            made: 'plain',
          });
        }
      },
      Math.atan2(0.5, 0.4 - back),
    );
  });
}

/** Two shapes: the duck itself, and what it wears in the colour of its favourite. */
function duckShapes() {
  const k = new PropKit(8),
    wear = new PropKit(9);
  const plain = { made: 'plain' as const, smooth: true };
  k.ball(0, 0.2, 0, 0.27, { color: '#ffffff', flat: 0.8, detail: 2, ...plain });
  k.ball(0, 0.27, -0.22, 0.12, { color: '#ffffff', detail: 1, ...plain });
  k.ball(0, 0.52, 0.08, 0.2, { color: '#ffffff', detail: 2, ...plain });
  for (const s of [-1, 1]) {
    k.ball(s * 0.25, 0.22, -0.02, 0.13, { color: '#f4f4f4', detail: 1, flat: 0.8, ...plain });
    k.ball(s * 0.09, 0.57, 0.24, 0.036, { color: '#1a2026', detail: 1, ...plain });
  }
  k.ball(0, 0.49, 0.29, 0.085, { color: '#ff7a1a', flat: 0.42, detail: 1, ...plain });
  wear.tube(0, 0.66, 0.06, 0.15, 0.205, 0.12, { color: '#ffffff', sides: 14, made: 'plain' });
  wear.ball(0, 0.71, 0.06, 0.15, { color: '#ffffff', flat: 0.7, detail: 1, ...plain });
  wear.box(0, 0.62, 0.24, 0.26, 0.025, 0.16, { color: '#ffffff', bevel: 0.01, made: 'plain' });
  wear.ring(0, 0.4, 0.05, 0.15, 0.045, { color: '#ffffff', rx: Math.PI / 2, made: 'plain' });
  return [k.build(), wear.build()];
}

/** Every duck hops in its own time; now and then a wave runs along the rows. */
function hopping() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aSeat; uniform float uWind;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float own = pow(max(0.0, sin(uWind * (2.6 + fract(aSeat * 7.7)) + aSeat * 41.0)), 6.0);
        float wave = pow(max(0.0, sin(uWind * 1.1 - instanceMatrix[3][0] * 0.24 - instanceMatrix[3][2] * 0.24)), 22.0);
        transformed.y += own * 0.09 + wave * 0.3;
        float nod = sin(uWind * 1.7 + aSeat * 60.0) * 0.12 * smoothstep(0.3, 0.6, position.y);
        transformed.x += nod * 0.3;`,
      );
  };
  return material;
}

const DOWN = ['#ffd034', '#ffd034', '#ffc21f', '#fff3d2', '#ffb04a'],
  HATS = ['#e5432f', '#2f8fa0', '#6cbf4b', '#8e5bd0', '#f7f1e2', '#ff8a2a', '#26323c'];

/** One stand. From above it is only there while it stands behind the arena, like the walls. */
function Stand({ stand, arena, above }: { stand: Stand; arena: Arena; above: boolean }) {
  const all = useRef<Group>(null);
  useFrame(({ camera }) => {
    const turn = stand[2];
    if (all.current)
      all.current.visible =
        !above || camera.position.x * Math.sin(turn) + camera.position.z * Math.cos(turn) > 0;
  });
  const rich = useQuality() === 'high';
  const made = useMemo(() => {
    const k = new PropKit(5),
      rng = new Random(303),
      places: Matrix4[] = [],
      down: Color[] = [],
      hats: Color[] = [],
      object = new Object3D(),
      frame = new Matrix4();
    {
      steps(k, stand, arena.kind === 'barn');
      const [x, z, turn, seats, lift] = stand;
      for (let i = 0; i < x + z; i++) rng.next();
      frame.makeRotationY(turn).setPosition(x, LOW, z);
      for (let row = 0; row < ROWS; row++)
        for (let i = 0; i < seats; i++) {
          // A few came late.
          if (rng.next() < 0.1) continue;
          object.position.set(
            (i - (seats - 1) / 2 + (rng.next() - 0.5) * 0.2) * SEAT,
            1.06 + lift + row * RISE,
            -0.4 - row * DEEP,
          );
          object.rotation.set(0, (rng.next() - 0.5) * 0.9, 0);
          object.scale.setScalar(1.12 + rng.next() * 0.34);
          object.updateMatrix();
          places.push(object.matrix.clone().premultiply(frame));
          down.push(new Color(DOWN[Math.floor(rng.next() * DOWN.length)]));
          hats.push(new Color(HATS[Math.floor(rng.next() * HATS.length)]));
        }
    }
    const seat = Float32Array.from(places, () => rng.next());
    return { steps: k.build(), shapes: duckShapes(), places, down, hats, seat };
  }, [stand, arena.kind]);
  const material = useMemo(hopping, []);
  const bodies = useRef<InstancedMesh>(null),
    caps = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    for (const [mesh, tints] of [
      [bodies.current!, made.down],
      [caps.current!, made.hats],
    ] as const) {
      made.places.forEach((place, i) => {
        mesh.setMatrixAt(i, place);
        mesh.setColorAt(i, tints[i]);
      });
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [made]);
  useEffect(
    () => () => {
      for (const thing of [made.steps, ...made.shapes]) thing.dispose();
    },
    [made],
  );
  useEffect(() => () => material.dispose(), [material]);
  const seats = useMemo(() => {
    const at = made.seat;
    for (const shape of made.shapes)
      shape.setAttribute('aSeat', new InstancedBufferAttribute(at, 1));
    return made.places.length;
  }, [made]);
  return (
    <group ref={all}>
      <mesh geometry={made.steps} material={propPaint(rich)} castShadow receiveShadow />
      {made.shapes.map((shape, i) => (
        <instancedMesh
          key={`${i}${seats}`}
          ref={i ? caps : bodies}
          args={[shape, material, seats]}
          castShadow={rich}
          raycast={() => null}
        />
      ))}
    </group>
  );
}

export function Grandstands({ arena, above }: { arena: Arena; above: boolean }) {
  const stands = useMemo(() => standsOf(arena), [arena.width, arena.depth, arena.kind]);
  return stands.map((stand, i) => (
    <Stand key={`${arena.kind}${i}`} stand={stand} arena={arena} above={above} />
  ));
}
