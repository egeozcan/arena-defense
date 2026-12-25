import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  type BufferGeometry,
  Color,
  type Group,
  InstancedBufferAttribute,
  type InstancedMesh,
  type Material,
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

// The public: rubber ducks, their young and a few geese on wooden steps behind the fence. They
// watch every pop and hop for it.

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

const plain = { made: 'plain' as const, smooth: true },
  WHITE = { color: '#ffffff', ...plain };
/** How much higher a goose carries its head than a duck. */
const NECK = 0.34;
/** Whoever sits there; `neck` is 0 for a duck. */
function bird(neck: number) {
  const k = new PropKit(8);
  k.ball(0, 0.2, 0, 0.27, { ...WHITE, flat: 0.8, detail: 2 });
  k.ball(0, 0.27, -0.22, 0.12, { ...WHITE, detail: 1 });
  if (neck)
    k.tube(0, 0.42, 0.09, 0.085, 0.14, neck + 0.22, { color: '#ffffff', sides: 14, ...plain });
  k.ball(0, 0.52 + neck, 0.08, neck ? 0.165 : 0.2, { ...WHITE, detail: 2 });
  for (const s of [-1, 1]) {
    k.ball(s * 0.25, 0.22, -0.02, 0.13, { color: '#f4f4f4', detail: 1, flat: 0.8, ...plain });
    k.ball(s * 0.085, 0.57 + neck, neck ? 0.205 : 0.24, 0.036, {
      color: '#1a2026',
      detail: 1,
      ...plain,
    });
  }
  k.ball(0, 0.49 + neck, neck ? 0.27 : 0.29, 0.085, {
    color: '#ff7a1a',
    flat: 0.42,
    detail: 1,
    ...plain,
  });
  return k.build();
}

/** What they came in, each in the colour of a favourite. */
const WEAR: ((k: PropKit) => void)[] = [
  // A cap and a scarf.
  (k) => {
    k.tube(0, 0.66, 0.06, 0.15, 0.205, 0.12, { color: '#ffffff', sides: 14, made: 'plain' });
    k.ball(0, 0.71, 0.06, 0.15, { ...WHITE, flat: 0.7, detail: 1 });
    k.box(0, 0.62, 0.24, 0.26, 0.025, 0.16, { color: '#ffffff', bevel: 0.01, made: 'plain' });
    k.ring(0, 0.4, 0.05, 0.15, 0.045, { color: '#ffffff', rx: Math.PI / 2, made: 'plain' });
  },
  // A straw hat with a ribbon.
  (k) => {
    k.tube(0, 0.665, 0.06, 0.34, 0.36, 0.03, { color: '#f0cf7e', sides: 18, made: 'plain' });
    k.tube(0, 0.7, 0.06, 0.185, 0.195, 0.07, { color: '#ffffff', sides: 14, made: 'plain' });
    k.tube(0, 0.78, 0.06, 0.13, 0.18, 0.1, { color: '#f7dc94', sides: 14, made: 'plain' });
  },
  // A knitted hat with a bobble, and a long scarf.
  (k) => {
    k.ball(0, 0.64, 0.05, 0.205, { ...WHITE, flat: 0.95, detail: 2 });
    k.ring(0, 0.62, 0.06, 0.185, 0.045, { color: '#f7f1e2', rx: Math.PI / 2, made: 'plain' });
    k.ball(0, 0.87, 0.05, 0.075, { color: '#f7f1e2', detail: 1, ...plain });
    k.ring(0, 0.4, 0.05, 0.16, 0.055, { color: '#ffffff', rx: Math.PI / 2, made: 'plain' });
    k.box(0.1, 0.27, 0.27, 0.1, 0.26, 0.03, { color: '#ffffff', rx: -0.2, made: 'plain' });
  },
  // A party hat.
  (k) => {
    k.tube(0, 0.83, 0.04, 0.008, 0.135, 0.34, { color: '#ffffff', sides: 14, made: 'plain' });
    k.ball(0, 1.02, 0.04, 0.05, { color: '#ffe27a', detail: 1, ...plain });
  },
  // Ear defenders: it is loud here.
  (k) => {
    k.ring(0, 0.55, 0.06, 0.215, 0.025, { color: '#26323c', arc: Math.PI, made: 'plain' });
    for (const s of [-1, 1])
      k.tube(s * 0.205, 0.54, 0.06, 0.085, 0.085, 0.07, {
        color: '#ffffff',
        rz: Math.PI / 2,
        sides: 14,
        made: 'plain',
      });
  },
];

/** What they wave: a pennant or a big foam hand. */
const WAVED: ((k: PropKit) => void)[] = [
  (k) => {
    k.beam([0.3, 0.2, 0.08], [0.4, 1.02, 0.12], 0.025, { color: '#b98a54', made: 'plain' });
    k.group(0.4, 0.88, 0.12, 0, () =>
      k.prism(
        [
          [0, -0.13],
          [0.46, 0.02],
          [0, 0.15],
        ],
        -0.012,
        0.012,
        { color: '#ffffff', made: 'plain' },
      ),
    );
  },
  (k) => {
    k.box(-0.36, 0.66, 0.1, 0.2, 0.24, 0.08, { color: '#ffffff', bevel: 0.035, made: 'plain' });
    k.box(-0.36, 0.9, 0.1, 0.075, 0.3, 0.075, { color: '#ffffff', bevel: 0.03, made: 'plain' });
    k.box(-0.25, 0.68, 0.1, 0.1, 0.07, 0.07, { color: '#ffffff', bevel: 0.03, made: 'plain' });
    k.beam([-0.27, 0.26, 0.04], [-0.36, 0.56, 0.1], 0.08, { color: '#ffd034', made: 'plain' });
  },
];

/** One shape, and everyone in the stand who has it. */
interface Troupe {
  shape: BufferGeometry;
  places: Matrix4[];
  tints: Color[];
}
class Audience {
  private readonly troupes = new Map<string, Troupe & { seat: number[] }>();
  add(key: string, build: () => BufferGeometry, place: Matrix4, tint: string, seat: number) {
    let troupe = this.troupes.get(key);
    if (!troupe)
      this.troupes.set(key, (troupe = { shape: build(), places: [], tints: [], seat: [] }));
    troupe.places.push(place);
    troupe.tints.push(new Color(tint));
    troupe.seat.push(seat);
  }
  seated(): Troupe[] {
    return [...this.troupes.values()].map(({ seat, ...troupe }) => {
      troupe.shape.setAttribute('aSeat', new InstancedBufferAttribute(Float32Array.from(seat), 1));
      return troupe;
    });
  }
}
const shaped = (seed: number, draw: (k: PropKit) => void) => () => {
  const k = new PropKit(seed);
  draw(k);
  return k.build();
};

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

const DOWN = ['#ffd034', '#ffd034', '#ffc21f', '#fff3d2', '#ffb04a', '#c98f52'],
  GOOSE = ['#fbf6ea', '#d9d3c6', '#b7a58c'],
  HATS = ['#e5432f', '#2f8fa0', '#6cbf4b', '#8e5bd0', '#f7f1e2', '#ff8a2a', '#26323c'];

function audience([x, z, turn, seats, lift]: Stand) {
  const rng = new Random(303),
    crowd = new Audience(),
    object = new Object3D(),
    frame = new Matrix4().makeRotationY(turn).setPosition(x, LOW, z);
  const one = <T,>(list: readonly T[]) => list[Math.floor(rng.next() * list.length)];
  for (let i = 0; i < x + z; i++) rng.next();
  for (let row = 0; row < ROWS; row++)
    for (let i = 0; i < seats; i++) {
      // A few came late.
      if (rng.next() < 0.1) continue;
      const goose = rng.next() < 0.16,
        chick = !goose && rng.next() < 0.2,
        // Some cannot stay in their seats.
        up = !chick && rng.next() < 0.18 ? 0.24 : 0;
      object.position.set(
        (i - (seats - 1) / 2 + (rng.next() - 0.5) * 0.24) * SEAT,
        1.06 + lift + row * RISE + up,
        -0.4 - row * DEEP,
      );
      object.rotation.set(0, (rng.next() - 0.5) * 1.1, (rng.next() - 0.5) * 0.12);
      object.scale.setScalar(chick ? 0.74 + rng.next() * 0.16 : 1.14 + rng.next() * 0.4);
      object.updateMatrix();
      const place = object.matrix.clone().premultiply(frame),
        seat = rng.next(),
        hue = one(HATS);
      crowd.add(
        goose ? 'goose' : 'duck',
        () => bird(goose ? NECK : 0),
        place,
        one(goose ? GOOSE : DOWN),
        seat,
      );
      if (rng.next() < 0.86) {
        const n = Math.floor(rng.next() * WEAR.length),
          high = place.clone();
        if (goose) high.multiply(new Matrix4().makeTranslation(0, NECK, 0));
        crowd.add(`wear${n}`, shaped(9, WEAR[n]), high, hue, seat);
      }
      if (!chick && rng.next() < 0.3) {
        const n = Math.floor(rng.next() * WAVED.length);
        crowd.add(`waved${n}`, shaped(10, WAVED[n]), place, hue, seat);
      }
    }
  return crowd.seated();
}

function Ducks({ troupe, material, cast }: { troupe: Troupe; material: Material; cast: boolean }) {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const ducks = mesh.current!;
    troupe.places.forEach((place, i) => {
      ducks.setMatrixAt(i, place);
      ducks.setColorAt(i, troupe.tints[i]);
    });
    ducks.instanceMatrix.needsUpdate = ducks.instanceColor!.needsUpdate = true;
    ducks.computeBoundingSphere();
  }, [troupe]);
  return (
    <instancedMesh
      ref={mesh}
      args={[troupe.shape, material, troupe.places.length]}
      castShadow={cast}
      raycast={() => null}
    />
  );
}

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
    const k = new PropKit(5);
    steps(k, stand, arena.kind === 'barn');
    return { steps: k.build(), troupes: audience(stand) };
  }, [stand, arena.kind]);
  const material = useMemo(hopping, []);
  useEffect(
    () => () => {
      made.steps.dispose();
      for (const { shape } of made.troupes) shape.dispose();
    },
    [made],
  );
  useEffect(() => () => material.dispose(), [material]);
  return (
    <group ref={all}>
      <mesh geometry={made.steps} material={propPaint(rich)} castShadow receiveShadow />
      {made.troupes.map((troupe) => (
        <Ducks
          key={troupe.shape.uuid}
          troupe={troupe}
          material={material}
          // From the driver's seat they are far off, and in the shade of their roof.
          cast={rich && above}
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
