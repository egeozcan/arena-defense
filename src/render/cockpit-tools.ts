import {
  type BufferGeometry,
  Group,
  Matrix4,
  type Mesh,
  Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { Random, type VehicleKind } from '../sim/data';
import { toolExtension } from '../sim/projectiles';
import {
  CHROME,
  CockpitKit,
  CREAM,
  GLOSS,
  GOLD,
  GREY,
  INK,
  LAMP,
  MATT,
  NIGHT,
  RED,
  RUBBER,
  SATIN,
  seen,
  SILVER,
  STEEL,
  STRAW,
  TEAL,
} from './cockpit-kit';
import { UPGRADE_COLORS, vehicleAppearance, type VehicleUpgrades } from './vehicle-appearance';
import type { Vec } from './vehicle-parts';
import { RoundedBoxGeometry } from 'three-stdlib';
import { facing } from './cockpit-dash';

// The tool as its driver sees it. Harvester and bulldozer push theirs, so it is fixed to the
// chassis in vehicle coordinates (y from the ground). The other six turn with the view and are
// built in the view frame: the eye is the origin, z runs along the line of aim, x to the left.

export interface ToolFrame {
  dt: number;
  /** Seconds of simulated time. */
  time: number;
  /** Ticks since the tool last worked. */
  age: number;
  /** 0 to 1: the trigger, or a contact tool at work. */
  power: number;
  speed: number;
  calm: boolean;
  /** Where the last attack went, in the tool's own frame. */
  target: Vector3 | null;
}
export interface CockpitTool {
  /** In vehicle coordinates or in the view frame. */
  mount: 'chassis' | 'view';
  root: Group;
  muzzle: Object3D;
  update(frame: ToolFrame): void;
}

const { attack: CORAL, unique: AQUA } = UPGRADE_COLORS;
const sides = [-1, 1];
const ease = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};
/** Rises over the first ticks, holds, and settles again. */
const stroke = (age: number, out: number, hold: number, back: number) =>
  age < 0 ? 0 : ease(age / out) * (1 - ease((age - out - hold) / back));
const tinted = (hue: string, tier: number, accent: string) => (tier >= 1 ? accent : hue);

function part(root: Group, kit: CockpitKit, at: Vec = [0, 0, 0], cast = false) {
  const mesh = kit.build({ cast, receive: cast });
  mesh.position.set(...at);
  root.add(mesh);
  return mesh;
}
function muzzleAt(root: Group, at: Vec) {
  const muzzle = new Object3D();
  muzzle.position.set(...at);
  root.add(muzzle);
  return muzzle;
}
/** An open trough along z: a rounded U with a rolled lip. Stations are [z, half width, floor, rim]. */
function trough(
  kit: CockpitKit,
  stations: [number, number, number, number][],
  outside: string,
  inside: string,
  lip: string,
  wall = 0.03,
) {
  const row = ([z, w, floor, rim]: (typeof stations)[number], inset: number) => {
    const points: Vec[] = [];
    const [half, bottom] = [w - inset, floor + inset];
    const round = Math.min(half, rim - bottom) * 0.62;
    points.push([half, rim, z]);
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * (Math.PI / 2);
      points.push([half - round + Math.cos(a) * round, bottom + round - Math.sin(a) * round, z]);
    }
    for (let i = 5; i >= 0; i--) {
      const a = (i / 5) * (Math.PI / 2);
      points.push([-half + round - Math.cos(a) * round, bottom + round - Math.sin(a) * round, z]);
    }
    points.push([-half, rim, z]);
    return points;
  };
  kit.skin(
    stations.map((s) => row(s, 0)),
    outside,
    GLOSS,
  );
  kit.skin(
    stations.map((s) => row(s, wall)),
    inside,
    SATIN,
    true,
  );
  for (const s of sides)
    kit.pipe(
      stations.map(([z, w, , rim]): Vec => [s * (w - wall / 2), rim, z]),
      wall * 0.82,
      lip,
      GLOSS,
    );
  for (const end of [stations[0], stations[stations.length - 1]])
    kit.pipe(row(end, wall / 2), wall * 0.72, lip, GLOSS);
}
function hydraulic(kit: CockpitKit, from: Vec, to: Vec, r: number, hue = INK) {
  const at = (t: number): Vec => [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * t) as Vec;
  kit.bar(from, at(0.58), r, hue, GLOSS);
  kit.bar(at(0.53), at(0.6), r * 1.18, GOLD, GLOSS);
  kit.bar(at(0.58), to, r * 0.56, SILVER, CHROME);
}

function harvester(paint: string, tiers: VehicleUpgrades): CockpitTool {
  const kind = 'harvester';
  const root = new Group(),
    lift = tiers.unique >= 2 ? 0.8 : 0.62;
  const head = new Group();
  head.position.set(0, lift, 1.45);
  head.scale.x = vehicleAppearance(kind, tiers).toolWidth;
  root.add(head);
  const body = new CockpitKit(kind);
  body.shade = [-0.3, 0.3, 0.4];
  body.block([3.2, 0.34, 0.24], [0, 0.04, -0.12], paint, {}, 0.07);
  body.block([3.0, 0.05, 0.1], [0, 0.225, -0.13], CREAM, {}, 0.022);
  body.skin(
    Array.from({ length: 2 }, (_, i) =>
      Array.from({ length: 12 }, (_, j): Vec => {
        const a = -0.2 + (j / 11) * 2.1;
        return [i ? 1.55 : -1.55, 0.13 - Math.sin(a) * 0.3, 0.28 - Math.cos(a) * 0.3];
      }),
    ),
    '#3a5262',
    STEEL,
  );
  body.block([3.1, 0.07, 0.42], [0, -0.17, 0.42], '#3a5262', { finish: STEEL });
  body.shade = null;
  for (const s of sides) {
    // End shields run forward into snouts that part the crowd.
    const z = (outline: [number, number][], thick: number, x: number, hue: string) =>
      body.plate(
        outline.map(([a, b]): [number, number] => [-a, b]),
        thick,
        [x, 0, 0],
        hue,
        {
          rot: [0, Math.PI / 2, 0],
        },
      );
    z(
      [
        [-0.2, -0.2],
        [-0.22, 0.2],
        [-0.12, 0.42],
        [0.1, 0.6],
        [0.34, 0.66],
        [0.56, 0.6],
        [0.72, 0.42],
        [0.86, 0.12],
        [1.16, -0.1],
        [1.2, -0.2],
      ],
      0.13,
      s * 1.62,
      paint,
    );
    body.turned(
      [
        [0, 0.075],
        [0.1, 0.075],
        [0.13, 0.05],
        [0.2, 0.04],
        [0.225, 0.01],
        [0.225, -0.02],
        [0, -0.02],
      ],
      [s * 1.545, 0.36, 0.4],
      CREAM,
      { rot: [0, 0, s * (Math.PI / 2)] },
    );
    body.turned(
      [
        [0, 0.06],
        [0.055, 0.06],
        [0.075, 0.03],
        [0.08, 0],
        [0, 0],
      ],
      [s * 1.69, 0.36, 0.4],
      GOLD,
      { rot: [0, 0, -s * (Math.PI / 2)] },
      6,
    );
    body.pipe(
      [
        [s * 1.62, 0.67, 0.32],
        [s * 1.62, 0.615, 0.57],
        [s * 1.62, 0.43, 0.745],
        [s * 1.62, 0.15, 0.87],
      ],
      0.022,
      CREAM,
      GLOSS,
    );
    body.turned(
      [
        [0.13, 0],
        [0.115, 0.14],
        [0.075, 0.3],
        [0.03, 0.4],
        [0, 0.41],
      ],
      [s * 1.62, -0.1, 0.92],
      tiers.unique >= 1 ? AQUA : CREAM,
      { rot: [Math.PI / 2, 0, 0] },
    );
    if (tiers.unique >= 4) {
      // Fan posts of the high header, kept slim so that they hide nothing.
      body.bar([s * 1.62, 0.6, 0.2], [s * 1.62, 0.98, 0.16], 0.028, AQUA);
      body.ball(0.055, [s * 1.62, 1.0, 0.16], '#c9fbff', { finish: LAMP });
    }
  }
  body.block([3.12, 0.06, 0.1], [0, -0.16, 0.66], tinted(GOLD, tiers.attack, CORAL));
  for (let i = 0; i < 13; i++)
    body.ball(0.016, [(i - 6) * 0.236, -0.125, 0.66], SILVER, { finish: CHROME });
  part(head, body, undefined, true);

  const auger = new CockpitKit(kind);
  auger.bar([-1.5, 0, 0], [1.5, 0, 0], 0.075, GREY, STEEL);
  for (const s of sides) {
    const helix: Vec[] = [];
    for (let i = 0; i <= 56; i++) {
      const a = (i / 56) * Math.PI * 9;
      helix.push([s * (1.48 - (i / 56) * 1.36), Math.cos(a) * 0.118, Math.sin(a) * 0.118]);
    }
    auger.pipe(helix, 0.02, SILVER, CHROME);
  }
  const screw = part(head, auger, [0, 0.03, 0.2]);

  const reelKit = new CockpitKit(kind);
  const R = 0.3,
    half = 1.47;
  reelKit.bar([-half, 0, 0], [half, 0, 0], 0.055, INK, GLOSS);
  const arms = 5,
    across: Vec = [0, Math.PI / 2, 0];
  for (const x of [-1.38, -0.46, 0.46, 1.38]) {
    // A hoop on flat spokes, clamped to the shaft.
    reelKit.ring(R * 0.98, 0.02, [x, 0, 0], GOLD, { rot: across });
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * Math.PI * 2;
      reelKit.at([x, 0, 0], [a, 0, 0], () => {
        reelKit.block([0.022, R - 0.09, 0.062], [0, (R + 0.07) / 2, 0], GOLD, {}, 0.008);
        reelKit.ball(0.011, [0, 0.13, 0], SILVER, { finish: CHROME }, [1.5, 1, 1]);
      });
    }
    reelKit.bar([x - 0.03, 0, 0], [x + 0.03, 0, 0], 0.105, GOLD, GLOSS);
    reelKit.bar([x - 0.044, 0, 0], [x + 0.044, 0, 0], 0.075, GREY, STEEL);
  }
  for (let i = 0; i < arms; i++)
    reelKit.at([0, 0, 0], [(i / arms) * Math.PI * 2, 0, 0], () => {
      reelKit.bar([-half, R, 0], [half, R, 0], 0.025, '#c3d0d6', STEEL);
      for (const s of sides) reelKit.ball(0.03, [s * half, R, 0], INK, { finish: SATIN });
      for (let n = 0; n < 13; n++) {
        const x = (n - 6) * 0.225;
        // Each finger of spring steel in its rubber collar, bent back at the tip.
        reelKit.bar([x - 0.019, R, 0], [x + 0.019, R, 0], 0.035, INK, SATIN, 0.035, 12);
        reelKit.pipe(
          [
            [x, R + 0.02, 0],
            [x, R + 0.085, 0.014],
            [x, R + 0.142, 0.046],
            [x, R + 0.172, 0.088],
          ],
          0.0095,
          tinted('#e3ebec', tiers.attack, CORAL),
          CHROME,
        );
      }
    });
  const reel = part(head, reelKit, [0, 0.36, 0.4], true);

  const teeth = new CockpitKit(kind);
  for (let i = 0; i < 13; i++)
    teeth.plate(
      [
        [-0.075, 0],
        [0.075, 0],
        [0.012, 0.2],
        [-0.012, 0.2],
      ],
      0.026,
      [(i - 6) * 0.236, -0.175, 0.69],
      SILVER,
      { rot: [Math.PI / 2, 0, 0], finish: CHROME },
      0.008,
    );
  const knife = part(head, teeth);
  const muzzle = muzzleAt(head, [0, 0.2, 0.7]);
  let turn = 0,
    spin = 3;
  return {
    mount: 'chassis',
    root,
    muzzle,
    update({ dt, power, speed, age, calm }) {
      spin += (4 + Math.abs(speed) * 0.8 + power * 5 - spin) * (1 - Math.exp(-dt * 6));
      turn += dt * spin;
      reel.rotation.x = turn;
      screw.rotation.x = turn * 1.9;
      knife.position.x = Math.sin(turn * 3) * 0.05;
      // The header shudders when it bites.
      const bite = calm ? 0 : stroke(age, 2, 0, 7);
      head.position.y = lift + bite * 0.022;
      head.rotation.x = bite * 0.02;
    },
  };
}

/** What years of pushing leave on the back of a blade, where the driver has it in view all day. */
function bladeWear(kit: CockpitKit, back: (y: number) => Vec, paint: string) {
  const rng = new Random(77);
  // The top edge is scraped to the metal, in stretches.
  for (const [from, to] of [
    [-1.3, -0.86],
    [-0.8, -0.22],
    [0.2, 0.52],
    [0.58, 1.02],
    [1.1, 1.31],
  ])
    kit.bar([from, 0.632, 0.077], [to, 0.632, 0.077], 0.0275, SILVER, STEEL, 0.0275, 10);
  // A patch over an old tear, welded all round.
  const [lean, y, z] = back(0.27);
  kit.at([1.2, y, z - 0.004], [lean, 0, 0.09], () => {
    kit.block([0.24, 0.26, 0.022], [0, 0, 0], '#8f7a2c', { finish: SATIN }, 0.008);
    kit.block([0.2, 0.22, 0.026], [0, 0, 0], paint, {}, 0.008);
    for (const x of [-0.08, 0.08])
      for (const h of [-0.085, 0.085]) kit.ball(0.014, [x, h, -0.012], SILVER, { finish: STEEL });
  });
  // Earth that never quite falls off: along the edge, in the corners and at the foot of the ribs.
  const mud = ['#6b4528', '#7d5433', '#573820'];
  const clod = (x: number, h: number, ahead: number, r: number) =>
    kit.clod(r, [x, h, ahead], mud[Math.floor(rng.next() * 3)], rng);
  // It has dried on in cakes, thick in the middle and crumbling at both ends.
  for (const [at, long, high] of [
    [-1.12, 0.17, 0.04],
    [-0.5, 0.34, 0.062],
    [0.34, 0.2, 0.046],
    [0.9, 0.3, 0.066],
  ]) {
    const heap = (t: number) => high * 1.25 * (1 - t * t) ** 0.6 * (0.7 + rng.next() * 0.5);
    kit.crust(
      Array.from({ length: 17 }, (_, i) => {
        const t = (i / 16) * 2 - 1,
          top = heap(t);
        // From the near edge up over the crest and down on the far side.
        return [
          [-0.05, 0],
          [-0.052, 0.45],
          [-0.02, 0.92],
          [0.02, 1],
          [0.07, 0.6],
          [0.1, 0],
        ].map(([z, h]): Vec => [
          at + t * long + (rng.next() - 0.5) * 0.012,
          0.615 + h * top + (h ? (rng.next() - 0.5) * 0.014 : 0),
          0.1 + z * (0.8 + rng.next() * 0.3),
        ]);
      }),
      mud[0],
    );
    for (let i = 0; i < 11; i++) {
      const t = rng.next() * 2 - 1;
      clod(
        at + t * long * 1.12,
        0.636 + heap(t) * 0.7 * rng.next(),
        0.045 + rng.next() * 0.05,
        0.009 + rng.next() ** 2 * 0.02,
      );
    }
  }
  for (const x of [-1.05, -0.42, 0.42, 1.05])
    for (let i = 0; i < 6; i++) {
      const h = 0.16 + rng.next() ** 2 * 0.16,
        [, , deep] = back(h);
      clod(
        x + (rng.next() < 0.5 ? -1 : 1) * (0.05 + rng.next() * 0.05),
        h,
        deep,
        0.02 + rng.next() * 0.025,
      );
    }
  // A length of chain with a hook at its end, hung into the left eye until somebody needs it.
  const LINKS = 5;
  for (let i = 0; i < LINKS; i++)
    kit.ring(
      0.027,
      0.0085,
      [0.735 + Math.sin(i * 1.3) * 0.004, 0.6 - i * 0.036, -0.03 - i * 0.004],
      SILVER,
      { rot: [0, i % 2 ? Math.PI / 2 : 0, 0], finish: STEEL },
    );
  const foot = 0.6 - LINKS * 0.036;
  kit.bar([0.735, foot + 0.012, -0.05], [0.735, foot - 0.022, -0.05], 0.017, GOLD, STEEL);
  kit.ring(
    0.032,
    0.0125,
    [0.735, foot - 0.052, -0.05],
    GOLD,
    { rot: [0, 0, -Math.PI * 0.95], finish: STEEL },
    Math.PI * 1.45,
  );
}

function bulldozer(paint: string, tiers: VehicleUpgrades): CockpitTool {
  const kind = 'bulldozer';
  const root = new Group(),
    height = tiers.unique >= 4 ? 0.7 : 0.64;
  const blade = new Group();
  blade.position.set(0, height, 1.5);
  blade.scale.x = vehicleAppearance(kind, tiers).toolWidth;
  root.add(blade);
  const kit = new CockpitKit(kind);
  // A curled sheet, thick enough to look cast: its back is what the driver sees.
  const curve = (off: number): [number, number][] =>
    Array.from({ length: 11 }, (_, i) => {
      const t = i / 10,
        a = -0.95 + t * 1.9,
        r = 0.74 + off;
      return [0.62 - Math.cos(a) * r, 0.02 + Math.sin(a) * r * 0.86];
    });
  const face = [...curve(0), ...curve(0.075).reverse()];
  kit.shade = [-0.4, 0.56, 0.58];
  kit.plate(
    face.map(([z, y]): [number, number] => [-z, y]),
    2.66,
    [0, 0, 0],
    paint,
    { rot: [0, Math.PI / 2, 0] },
    0.02,
  );
  // Ribs and a box beam stiffen the back.
  for (const x of [-1.05, -0.42, 0.42, 1.05])
    kit.plate(
      [
        [0.23, -0.42],
        [0.3, -0.1],
        [0.3, 0.12],
        [0.2, 0.42],
        [-0.02, 0.5],
        [0.0, -0.5],
      ],
      0.075,
      [x, 0, 0],
      INK,
      { rot: [0, Math.PI / 2, 0], finish: SATIN },
    );
  kit.shade = null;
  kit.block([2.5, 0.15, 0.13], [0, 0.03, -0.27], GREY, { finish: STEEL }, 0.045);
  // What shows of the back over the dash: a bolted seam, weld beads, a warning and lifting eyes.
  const back = (y: number): Vec => {
    const up = Math.asin((y - 0.02) / 0.7);
    return [up, y, 0.62 - Math.cos(up) * 0.815];
  };
  // Between the ribs the sheet is lined with steel plates, scraped bright along the lower edge.
  for (const [x, wide] of [
    [-0.735, 0.5],
    [0, 0.7],
    [0.735, 0.5],
  ]) {
    const [lean, y, z] = back(0.3);
    const flat = { rot: [lean, 0, 0] as Vec };
    kit.block([wide, 0.33, 0.026], [x, y, z + 0.006], INK, { ...flat, finish: SATIN }, 0.012);
    kit.block([wide - 0.05, 0.28, 0.03], [x, y, z], '#7f8c94', { ...flat, finish: STEEL }, 0.012);
    kit.block([wide - 0.05, 0.05, 0.034], [x, y + 0.075, z], paint, flat, 0.01);
  }
  for (let i = -6; i <= 6; i++) {
    if (i === 0) continue;
    const [lean, y, z] = back(0.415);
    kit.turned(
      [
        [0, 0.007],
        [0.047, 0.006],
        [0.05, 0],
        [0, 0],
      ],
      [i * 0.2 - Math.sign(i) * 0.02, y, z + 0.001],
      NIGHT,
      { rot: [-Math.PI / 2 + lean, 0, 0], finish: RUBBER },
      18,
    );
    kit.turned(
      [
        [0, 0.024],
        [0.019, 0.022],
        [0.023, 0.008],
        [0.034, 0.006],
        [0.034, 0],
        [0, 0],
      ],
      [i * 0.2 - Math.sign(i) * 0.02, y, z],
      SILVER,
      { rot: [-Math.PI / 2 + lean, 0, 0], finish: STEEL },
      12,
    );
  }
  for (const x of [-1.05, -0.42, 0.42, 1.05])
    for (const e of [-0.05, 0.05])
      kit.pipe(
        [0.44, 0.36, 0.28].map((y): Vec => {
          const [, h, z] = back(y);
          return [x + e, h, z - 0.004];
        }),
        0.014,
        SILVER,
        STEEL,
      );
  {
    const [lean, y, z] = back(0.33);
    kit.decal('caution', 0.32, 0.16, [0.735, y, z - 0.012], { rot: [lean, 0, 0] });
    kit.block([0.42, 0.17, 0.03], [-0.735, y, z], INK, { rot: [lean, 0, 0], finish: SATIN }, 0.012);
    kit.decal('grille', 0.38, 0.13, [-0.735, y + 0.008, z - 0.017], { rot: [lean, 0, 0] });
  }
  for (const x of [-0.735, 0.735]) kit.ring(0.06, 0.02, [x, 0.655, 0.12], CREAM);
  bladeWear(kit, back, paint);
  // Rolled top edge with warning tape on the driver's side.
  kit.bar([-1.36, 0.57, 0.12], [1.36, 0.57, 0.12], 0.085, paint);
  kit.block([2.4, 0.17, 0.05], [0, 0.53, 0.025], INK, { finish: SATIN }, 0.02);
  kit.decal('stripes', 1.02, 0.128, [-0.64, 0.53, -0.002]);
  kit.decal('stripes', 1.02, 0.128, [0.64, 0.53, -0.002]);
  kit.block([0.28, 0.2, 0.06], [0, 0.545, 0.015], CREAM, {}, 0.03);
  kit.decal('badge', 0.235, 0.118, [0, 0.545, -0.0165]);
  for (const s of sides) {
    kit.plate(
      [
        [0.24, -0.5],
        [0.26, 0.2],
        [0.12, 0.66],
        [-0.14, 0.68],
        [-0.36, 0.42],
        [-0.56, -0.38],
        [-0.42, -0.54],
      ],
      0.11,
      [s * 1.38, 0, 0],
      paint,
      { rot: [0, Math.PI / 2, 0] },
    );
    kit.ball(0.045, [s * 1.44, 0.28, 0.02], SILVER, { finish: CHROME });
    kit.ball(0.045, [s * 1.44, -0.12, 0.1], SILVER, { finish: CHROME });
    kit.pipe(
      [
        [s * 1.38, 0.69, 0.12],
        [s * 1.38, 0.44, 0.37],
        [s * 1.38, 0.05, 0.47],
      ],
      0.028,
      CREAM,
      GLOSS,
    );
    // Lift rams reach from the hood to the beam.
    hydraulic(kit, [s * 0.74, 0.36, -1.0], [s * 0.74, 0.28, -0.12], 0.088, paint);
    kit.bar([s * 0.6, 0.28, -0.13], [s * 0.88, 0.28, -0.13], 0.075, GOLD);
    kit.pipe(
      [
        [s * 0.62, 0.32, -0.95],
        [s * 0.45, 0.5, -0.7],
        [s * 0.42, 0.46, -0.4],
        [s * 0.55, 0.34, -0.2],
      ],
      0.026,
      INK,
    );
    if (tiers.unique >= 1)
      kit.block([0.16, 0.62, 0.3], [s * 1.5, 0.1, 0.18], AQUA, { rot: [0, s * 0.3, 0] }, 0.06);
    if (tiers.unique >= 4) kit.ball(0.06, [s * 1.38, 0.78, 0.08], '#c9fbff', { finish: LAMP });
  }
  kit.block([2.74, 0.13, 0.12], [0, -0.55, 0.24], tinted(GREY, tiers.attack, CORAL), {
    finish: GLOSS,
  });
  if (tiers.attack >= 3)
    for (let i = 0; i < 7; i++)
      kit.block([0.16, 0.1, 0.26], [(i - 3) * 0.4, -0.58, 0.4], SILVER, { finish: STEEL }, 0.03);
  if (tiers.attack >= 5) kit.block([2.6, 0.12, 0.12], [0, 0.3, -0.13], CORAL, {}, 0.045);
  part(blade, kit, undefined, true);
  const muzzle = muzzleAt(blade, [0, 0.35, 0.5]);
  return {
    mount: 'chassis',
    root,
    muzzle,
    update({ age, speed, calm, time }) {
      const shove = stroke(age, 3, 1, 10);
      blade.position.y =
        height +
        shove * 0.07 +
        (calm ? 0 : Math.sin(time * 34) * Math.min(0.005, Math.abs(speed) * 0.001));
      blade.position.z = 1.5 + shove * 0.1;
      blade.rotation.x = -shove * 0.09;
    },
  };
}

function sprayer(paint: string, tiers: VehicleUpgrades): CockpitTool {
  const kind = 'sprayer',
    root = new Group(),
    fluid = tiers.unique >= 4 ? '#b8f23c' : '#2fd8e6';
  const wide = toolExtension(tiers.unique);
  const boom = new CockpitKit(kind);
  const [, by, bz] = seen(0.5, 0.735, 1.62);
  const reach = 2.5 * wide;
  boom.bar([-reach, by, bz], [reach, by, bz], 0.042, paint);
  boom.bar([-reach, by - 0.21, bz + 0.05], [reach, by - 0.21, bz + 0.05], 0.032, CREAM);
  const cells = 16;
  for (let i = 0; i < cells; i++) {
    const [a, b] = [-reach + (i * 2 * reach) / cells, -reach + ((i + 1) * 2 * reach) / cells];
    boom.bar(
      [a, i % 2 ? by - 0.21 : by, bz + (i % 2 ? 0.05 : 0)],
      [b, i % 2 ? by : by - 0.21, bz + (i % 2 ? 0 : 0.05)],
      0.017,
      '#2f7d3c',
      GLOSS,
    );
  }
  const spacing = 0.62;
  for (let i = -4; i <= 4; i++) {
    if (!i || Math.abs(i * spacing) > reach) continue;
    const x = i * spacing;
    // Clamp, valve and brass nozzle; the hose loops on to the next one.
    boom.block([0.085, 0.12, 0.12], [x, by, bz], INK, { finish: SATIN }, 0.03);
    boom.bar([x, by + 0.04, bz], [x, by + 0.105, bz], 0.034, fluid, [0.25, 0, 0.25]);
    boom.bar([x, by + 0.1, bz], [x, by + 0.12, bz], 0.04, SILVER, CHROME);
    boom.at([x, by - 0.06, bz + 0.07], [1.2, 0, 0], () =>
      boom.turned(
        [
          [0, -0.02],
          [0.036, -0.02],
          [0.04, 0.05],
          [0.03, 0.07],
          [0.058, 0.13],
          [0.058, 0.148],
          [0.04, 0.142],
          [0, 0.12],
        ],
        [0, 0, 0],
        GOLD,
      ),
    );
    if (i > -4 && i !== 1 && Math.abs((i - 1) * spacing) <= reach)
      boom.pipe(
        [
          [x, by + 0.1, bz],
          [x - spacing * 0.25, by + 0.16, bz - 0.02],
          [x - spacing * 0.5, by + 0.085, bz - 0.05],
          [x - spacing * 0.75, by + 0.16, bz - 0.02],
          [x - spacing, by + 0.1, bz],
        ],
        0.0175,
        INK,
      );
  }
  for (const s of sides) {
    boom.block([0.09, 0.32, 0.14], [s * reach, by - 0.1, bz + 0.02], RED, {}, 0.04);
    boom.decal('caution', 0.26, 0.13, [s * 1.24, by - 0.1, bz - 0.035]);
  }
  part(root, boom, undefined, true);

  // The gun: a swivelling water cannon beside the middle, fed from the right.
  const gun = new CockpitKit(kind);
  const mouth = seen(0.562, 0.652, 1.5),
    breech = seen(0.594, 0.772, 0.98);
  const gunMount = new Group();
  gunMount.position.set(...breech);
  root.add(gunMount);
  const along = new Vector3(mouth[0] - breech[0], mouth[1] - breech[1], mouth[2] - breech[2]);
  const length = along.length();
  const aim = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), along.normalize());
  gun.turned(
    [
      [0, -0.12],
      [0.05, -0.115],
      [0.09, -0.07],
      [0.098, 0.0],
      [0.09, 0.07],
      [0.062, 0.12],
      [0.062, length * 0.44],
      [0.052, length * 0.46],
      [0.052, length * 0.72],
      [0.066, length * 0.76],
      [0.072, length * 0.9],
      [0.092, length],
      [0.092, length + 0.018],
      [0.07, length + 0.014],
      [0.045, length - 0.06],
      [0, length - 0.07],
    ],
    [0, 0, 0],
    GOLD,
    { rot: [Math.PI / 2, 0, 0], finish: [0.24, 0.35, 0] },
    36,
  );
  gun.ring(0.066, 0.018, [0, 0, length * 0.45], paint);
  gun.ring(0.101, 0.02, [0, 0, 0], INK, { finish: SATIN });
  gun.ring(0.086, 0.017, [0, 0, length * 0.965], tinted(RED, tiers.attack, CORAL));
  // Pressure bulb and valve wheel.
  gun.bar([0, 0.08, 0.02], [0, 0.135, 0.02], 0.026, SILVER, CHROME);
  gun.ring(0.05, 0.0125, [0, 0.142, 0.02], RED, { rot: [Math.PI / 2, 0, 0] });
  for (const a of [0, Math.PI / 2])
    gun.bar(
      [Math.cos(a) * 0.05, 0.142, 0.02 + Math.sin(a) * 0.05],
      [-Math.cos(a) * 0.05, 0.142, 0.02 - Math.sin(a) * 0.05],
      0.0085,
      RED,
    );
  gun.block([0.26, 0.1, 0.14], [0, -0.13, 0], INK, { finish: SATIN }, 0.04);
  gun.pipe(
    [
      [0, -0.02, -0.1],
      [-0.03, -0.06, -0.2],
      [-0.18, -0.1, -0.2],
      [-0.34, -0.14, -0.05],
      [-0.42, -0.3, 0.05],
    ],
    0.036,
    INK,
    [0.42, 0, 0],
  );
  for (const p of [
    [-0.01, -0.035, -0.135],
    [-0.31, -0.13, -0.09],
  ] as Vec[])
    gun.ball(0.047, p, SILVER, { finish: CHROME }, [1, 1, 0.7]);
  const cannon = part(gunMount, gun);
  cannon.quaternion.copy(aim);
  const muzzle = muzzleAt(cannon as unknown as Group, [0, 0, length + 0.02]);

  // A sight glass that shows what is left in the pressure tank.
  const glass = new CockpitKit(kind);
  const tank = seen(0.148, 0.715, 1.3);
  const tall = 0.32,
    r = 0.088;
  for (const s of sides) {
    glass.turned(
      [
        [0, -0.03],
        [r * 1.1, -0.03],
        [r * 1.24, -0.012],
        [r * 1.24, 0.026],
        [r * 1.1, 0.04],
        [0, 0.04],
      ],
      [0, (s * tall) / 2, 0],
      paint,
    );
    glass.ring(r * 1.22, 0.012, [0, (s * tall) / 2, 0], GOLD, { rot: [Math.PI / 2, 0, 0] });
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    glass.bar(
      [Math.cos(a) * r * 1.05, -tall / 2, Math.sin(a) * r * 1.05],
      [Math.cos(a) * r * 1.05, tall / 2, Math.sin(a) * r * 1.05],
      0.011,
      SILVER,
      CHROME,
    );
  }
  glass.ball(0.03, [0, tall / 2 + 0.055, 0], RED);
  glass.pipe(
    [
      [0, -tall / 2, 0],
      [-0.02, -tall / 2 - 0.12, 0.02],
      [-0.2, -tall / 2 - 0.2, 0.1],
    ],
    0.03,
    INK,
  );
  part(root, glass, tank);
  const juice = new CockpitKit(kind);
  juice.turned(
    [
      [0, 0],
      [r * 0.86, 0],
      [r * 0.9, 0.02],
      [r * 0.9, 0.97],
      [r * 0.82, 1],
      [0, 1],
    ],
    [0, 0, 0],
    fluid,
    { finish: [0.12, 0, 0.32] },
  );
  juice.block(
    [0.016, 0.8, 0.01],
    [0.03, 0.5, -r * 0.86],
    '#ffffff',
    { finish: [0.2, 0, 0.5] },
    0.004,
  );
  const level = part(root, juice, [tank[0], tank[1] - tall / 2 + 0.03, tank[2]]);
  let full = 0.86;
  return {
    mount: 'view',
    root,
    muzzle,
    update({ dt, time, power, calm }) {
      full +=
        ((power > 0.5 ? 0.24 : 0.88) - full) * (1 - Math.exp(-dt * (power > 0.5 ? 0.55 : 1.4)));
      level.scale.y = tall * 0.86 * (full + (calm ? 0 : Math.sin(time * 21) * 0.012 * power));
      const buzz = calm ? 0 : power;
      gunMount.position.z = breech[2] - power * 0.02 + Math.sin(time * 66) * 0.0035 * buzz;
      gunMount.rotation.x = -power * 0.018 + Math.sin(time * 47) * 0.004 * buzz;
    },
  };
}

function baler(paint: string, tiers: VehicleUpgrades): CockpitTool {
  const kind = 'baler',
    root = new Group();
  const press = new CockpitKit(kind);
  const exit = 1.78,
    floor = -0.8;
  press.shade = [-0.9, -0.5, 0.35];
  trough(
    press,
    [
      [0.98, 0.4, floor, -0.53],
      [1.35, 0.41, floor, -0.545],
      [exit, 0.44, floor - 0.01, -0.53],
    ],
    paint,
    '#5b3c74',
    CREAM,
    0.045,
  );
  press.shade = null;
  // A collar with bolts keeps the chute from spreading.
  for (const z of [1.28, exit]) {
    const frame: Vec[] = [
      [0.47, -0.47, z],
      [0.48, -0.72, z],
      [0.4, floor - 0.06, z],
      [-0.4, floor - 0.06, z],
      [-0.48, -0.72, z],
      [-0.47, -0.47, z],
    ];
    press.pipe(
      frame,
      z === exit ? 0.052 : 0.038,
      z === exit ? tinted(GOLD, tiers.attack, CORAL) : INK,
      GLOSS,
    );
    for (const s of sides) press.ball(0.034, [s * 0.47, -0.45, z], SILVER, { finish: CHROME });
  }
  for (const s of sides) {
    hydraulic(
      press,
      [s * 0.545, -0.62, 0.72],
      [s * 0.545, -0.6, 1.62],
      0.042,
      tinted(INK, tiers.unique, AQUA),
    );
    press.at([s * 0.462, -0.655, 1.05], [0, s * -Math.PI * 0.5, 0], () =>
      press.decal('stripes', 0.42, 0.07, [0, 0, 0]),
    );
  }
  // Twine spools feed the knotter, left and right of the chute.
  for (const s of sides) {
    const [x, y, z] = seen(0.5 + s * 0.262, 0.742, 1.2);
    press.at([x, y, z], [0.35, 0, s * 0.12], () => {
      press.turned(
        [
          [0, -0.13],
          [0.13, -0.13],
          [0.14, -0.115],
          [0.14, -0.1],
          [0.115, -0.09],
          [0.125, -0.05],
          [0.125, 0.05],
          [0.115, 0.09],
          [0.14, 0.1],
          [0.14, 0.115],
          [0.13, 0.13],
          [0, 0.13],
        ],
        [0, 0, 0],
        s < 0 ? '#ff8a3c' : '#f7e3b0',
      );
      for (let i = -2; i <= 2; i++)
        press.ring(0.125, 0.012, [0, i * 0.034, 0], s < 0 ? '#e56c22' : '#e3c67c', {
          rot: [Math.PI / 2, 0, 0],
          finish: MATT,
        });
      press.bar([0, 0.1, 0], [0, 0.18, 0], 0.028, SILVER, CHROME);
    });
    press.pipe(
      [
        [x, y + 0.05, z - 0.1],
        [x - Math.sign(x) * 0.14, y + 0.1, z + 0.05],
        [x - Math.sign(x) * 0.26, -0.5, 1.28],
      ],
      0.007,
      '#f7e3b0',
      MATT,
    );
  }
  part(root, press, undefined, true);

  const roller = new CockpitKit(kind);
  roller.bar([-0.36, 0, 0], [0.36, 0, 0], 0.045, GOLD);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    roller.bar(
      [-0.34, Math.cos(a) * 0.043, Math.sin(a) * 0.043],
      [0.34, Math.cos(a) * 0.043, Math.sin(a) * 0.043],
      0.008,
      '#c97e12',
    );
  }
  const rollers = [part(root, roller, [0, floor + 0.05, exit - 0.05])];

  const load = new CockpitKit(kind);
  load.add(baleGeometry(), new Matrix4().makeScale(0.68, 0.36, 0.56), STRAW, MATT, 'bale');
  baleTies(load, 0.68, 0.36, 0.56);
  const bale = part(root, load, undefined, true);
  const ram = new CockpitKit(kind);
  ram.block([0.7, 0.2, 0.08], [0, -0.06, 0], INK, { finish: SATIN }, 0.03);
  ram.decal('stripes', 0.6, 0.06, [0, -0.02, -0.042]);
  ram.bar([0, 0, -0.45], [0, 0, 0], 0.045, SILVER, CHROME);
  const plunger = part(root, ram, [0, floor + 0.23, 0.9]);
  const muzzle = muzzleAt(root, [0, floor + 0.25, exit + 0.15]);
  return {
    mount: 'view',
    root,
    muzzle,
    update({ age, dt, power }) {
      // The next bale rides up the rollers once the last one has cleared the mouth.
      const ready = age < 0 ? 1 : ease((age - 5) / 18);
      bale.visible = age < 0 || age > 5;
      const kick = stroke(age, 2.5, 1, 12);
      bale.position.set(0, floor + 0.27, 1.02 + ready * 0.36);
      bale.scale.setScalar(0.7 + 0.3 * ready);
      plunger.position.z = 0.72 + ready * 0.3 * (1 - kick) + kick * 0.62;
      rollers[0].rotation.x += dt * (age >= 0 && age < 24 ? 16 : 1.5 + power * 3);
      root.position.z = -kick * 0.055;
      root.rotation.x = -kick * 0.012;
    },
  };
}

/** A unit bale: pressed hard at the edges, slightly bulging between its ties. */
export function baleGeometry(): BufferGeometry {
  const kit = new RoundedBale();
  return kit.geometry;
}
class RoundedBale {
  readonly geometry: BufferGeometry;
  constructor() {
    this.geometry = new RoundedBoxGeometry(1, 1, 1, 5, 0.13);
    const at = this.geometry.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      // Pinched under the twine.
      const pinch = 1 - 0.05 * Math.exp(-(((Math.abs(x) - 0.26) * 14) ** 2));
      at.setXYZ(i, x, y * pinch, z * pinch);
    }
    this.geometry.computeVertexNormals();
  }
}
export function baleTies(kit: CockpitKit, w: number, h: number, d: number) {
  for (const s of sides) {
    const [y, z, r] = [h / 2, d / 2, Math.min(h, d) * 0.12];
    kit.pipe(
      [
        [s * w * 0.26, y, z - r],
        [s * w * 0.26, y - r, z],
        [s * w * 0.26, -y + r, z],
        [s * w * 0.26, -y, z - r],
        [s * w * 0.26, -y, -z + r],
        [s * w * 0.26, -y + r, -z],
        [s * w * 0.26, y - r, -z],
        [s * w * 0.26, y, -z + r],
      ],
      Math.min(w, h) * 0.042,
      RED,
      GLOSS,
      true,
    );
  }
  // Loose stalks at the corners break the outline.
  for (let i = 0; i < 26; i++) {
    const a = i * 2.399,
      u = ((i * 0.618) % 1) - 0.5;
    const p: Vec = [u * w * 0.95, Math.sin(a) * h * 0.49, Math.cos(a) * d * 0.49];
    kit.bar(
      p,
      [
        p[0] + Math.sin(i * 3) * 0.05 * w,
        p[1] + Math.sin(a) * h * 0.16,
        p[2] + Math.cos(a) * d * 0.12,
      ],
      0.0085 * w,
      i % 2 ? '#ffe08a' : '#d99a2e',
      MATT,
      0.004 * w,
      6,
    );
  }
}

function blower(paint: string, tiers: VehicleUpgrades): CockpitTool {
  const kind = 'blower',
    root = new Group();
  const swell = toolExtension(tiers.unique),
    R = 0.76 * (0.9 + 0.1 * swell),
    z = 1.36;
  const top = seen(0.5, 0.632, z)[1];
  const centre: Vec = [0, top - R, z];
  const shell = new CockpitKit(kind);
  shell.shade = [centre[1] - 0.1, top, 0.35];
  // Duct: painted outside, dark within, with a fat cream lip toward the driver.
  shell.turned(
    [
      [R * 0.93, -0.24],
      [R * 1.0, -0.2],
      [R * 1.02, 0.0],
      [R * 1.04, 0.26],
      [R * 1.0, 0.31],
      [R * 0.95, 0.28],
      [R * 0.92, 0.0],
      [R * 0.9, -0.22],
      [R * 0.93, -0.24],
    ],
    centre,
    paint,
    { rot: [Math.PI / 2, 0, 0] },
    56,
  );
  shell.shade = null;
  shell.ring(R * 0.975, 0.05, [centre[0], centre[1], z - 0.23], CREAM);
  shell.ring(R * 1.045, 0.035, [centre[0], centre[1], z + 0.02], INK, { finish: SATIN });
  shell.ring(R * 1.055, 0.03, [centre[0], centre[1], z + 0.24], tinted(GOLD, tiers.attack, CORAL));
  // The guard: thin rings and spokes in front of the blades.
  for (const r of [0.8, 0.6, 0.4])
    shell.ring(R * r, 0.0075, [0, centre[1], z - 0.215], SILVER, { finish: CHROME });
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    shell.bar(
      [Math.cos(a) * R * 0.2, centre[1] + Math.sin(a) * R * 0.2, z - 0.225],
      [Math.cos(a) * R * 0.96, centre[1] + Math.sin(a) * R * 0.96, z - 0.225],
      0.0075,
      SILVER,
      CHROME,
    );
  }
  for (const a of [0.72, 1.05, Math.PI - 1.05, Math.PI - 0.72])
    shell.ball(
      0.024,
      [Math.cos(a) * R * 0.975, centre[1] + Math.sin(a) * R * 0.975, z - 0.28],
      INK,
      { finish: SATIN },
    );
  for (const s of sides) {
    // The yoke it tilts in.
    const x = s * R * 1.08;
    shell.plate(
      [
        [-0.09, -0.75],
        [0.1, -0.75],
        [0.085, 0.42],
        [0.05, 0.52],
        [-0.05, 0.52],
        [-0.085, 0.42],
      ],
      0.13,
      [x, centre[1] + 0.06, z],
      tinted(INK, tiers.unique, AQUA),
      { rot: [0, Math.PI / 2, 0] },
      0.035,
    );
    shell.turned(
      [
        [0, 0],
        [0.12, 0],
        [0.13, 0.03],
        [0.1, 0.06],
        [0.05, 0.075],
        [0, 0.08],
      ],
      [x, centre[1] + 0.4, z - 0.08],
      GOLD,
      { rot: [-Math.PI / 2, 0, 0] },
    );
    shell.pipe(
      [
        [x + s * 0.04, centre[1] + 0.35, z - 0.05],
        [x + s * 0.2, centre[1] + 0.42, z - 0.12],
        [x + s * 0.3, centre[1] + 0.25, z - 0.2],
        [x + s * 0.34, centre[1] - 0.1, z - 0.25],
      ],
      0.032,
      INK,
    );
  }
  shell.at([0, top + 0.004, z + 0.02], [0, 0, 0], () => {
    shell.block([0.32, 0.05, 0.16], [0, 0, 0], INK, { finish: SATIN }, 0.02);
    shell.decal('stripes', 0.28, 0.036, [0, 0.004, -0.083]);
  });
  part(root, shell, undefined, true);
  const fan = new CockpitKit(kind);
  const count = tiers.unique >= 3 ? 7 : 5;
  for (let i = 0; i < count; i++) {
    fan.at([0, 0, 0], [0, 0, (i / count) * Math.PI * 2], () => {
      const rows: Vec[][] = [];
      for (let k = 0; k <= 8; k++) {
        const t = k / 8,
          r = R * (0.14 + t * 0.72),
          w = 0.09 + 0.15 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62),
          twist = 0.95 - t * 0.5,
          sweep = t * t * 0.16;
        rows.push(
          Array.from({ length: 7 }, (_, j): Vec => {
            const u = (j / 6) * 2 - 1;
            return [
              u * w * Math.cos(twist) + sweep,
              r - u * u * 0.035 * t,
              u * w * Math.sin(twist) + (1 - u * u) * 0.02,
            ];
          }),
        );
      }
      fan.skin(rows, GOLD, GLOSS);
      fan.skin(rows, GOLD, GLOSS, true);
      const tip = rows
        .slice(6)
        .map((row) => row.map(([x, y, d]): Vec => [x, y + 0.002, d - 0.004]));
      fan.skin(tip, RED, GLOSS);
      fan.skin(
        rows.slice(6).map((row) => row.map(([x, y, d]): Vec => [x, y + 0.002, d + 0.004])),
        RED,
        GLOSS,
        true,
      );
    });
  }
  fan.turned(
    [
      [0, -0.16],
      [0.05, -0.155],
      [0.115, -0.1],
      [0.14, 0],
      [0.14, 0.1],
      [0, 0.1],
    ],
    [0, 0, 0],
    GOLD,
    { rot: [Math.PI / 2, 0, 0] },
  );
  const rotor = part(root, fan, [0, centre[1], z + 0.04]);
  const muzzle = muzzleAt(root, [0, centre[1] + R * 0.55, z + 0.3]);
  let turn = 0,
    spin = 2;
  return {
    mount: 'view',
    root,
    muzzle,
    update({ dt, power, time, calm }) {
      spin += ((calm ? 3 : 5) + power * (calm ? 6 : 21) - spin) * (1 - Math.exp(-dt * 5));
      turn += dt * spin;
      rotor.rotation.z = turn;
      const shake = calm ? 0 : power * 0.003;
      root.position.set(Math.sin(time * 57) * shake, Math.sin(time * 71) * shake, -power * 0.03);
    },
  };
}

function mixer(paint: string, tiers: VehicleUpgrades): CockpitTool {
  const kind = 'mixer',
    root = new Group();
  // The drum lies along the right side of the cab and pours into a chute across the front.
  const drum = new CockpitKit(kind);
  const profile: [number, number][] = [
    [0, -0.62],
    [0.3, -0.62],
    [0.38, -0.56],
    [0.55, -0.24],
    [0.6, 0.02],
    [0.57, 0.26],
    [0.42, 0.56],
    [0.31, 0.7],
    [0.33, 0.74],
    [0.3, 0.78],
    [0.24, 0.74],
    [0.2, 0.5],
    [0, 0.42],
  ];
  drum.turned(profile, [0, 0, 0], CREAM, {}, 48);
  const radiusAt = (y: number) => {
    for (let i = 2; i < 8; i++)
      if (y <= profile[i][1]) {
        const t = (y - profile[i - 1][1]) / (profile[i][1] - profile[i - 1][1]);
        return profile[i - 1][0] + (profile[i][0] - profile[i - 1][0]) * t;
      }
    return 0.31;
  };
  for (let k = 0; k < 3; k++) {
    const rows: Vec[][] = [];
    for (let i = 0; i <= 44; i++) {
      const t = i / 44,
        y0 = -0.52 + t * 1.0,
        a = t * Math.PI * 1.5 + (k / 3) * Math.PI * 2;
      rows.push(
        [-1, -0.5, 0, 0.5, 1].map((u): Vec => {
          const y = y0 + u * 0.085,
            r = radiusAt(y) + 0.018 * (1 - u * u) + 0.003;
          return [Math.cos(a) * r, y, Math.sin(a) * r];
        }),
      );
    }
    drum.skin(rows, k ? paint : tinted(paint, tiers.unique, AQUA), GLOSS);
    drum.skin(rows, paint, GLOSS, true);
  }
  drum.ring(0.335, 0.035, [0, 0.735, 0], INK, { rot: [Math.PI / 2, 0, 0], finish: SATIN });
  const tilt = new Group();
  tilt.position.set(...seen(0.955, 0.84, 1.34));
  tilt.rotation.set(0.35, 0, -1.02);
  root.add(tilt);
  const barrel = part(tilt, drum, undefined, true);

  const kit = new CockpitKit(kind);
  const pour = seen(0.835, 0.735, 1.12),
    mouth = seen(0.545, 0.7, 1.62);
  const flow = new Vector3(mouth[0] - pour[0], mouth[1] - pour[1], mouth[2] - pour[2]);
  const run = flow.length();
  const slide = new Group();
  slide.position.set(...pour);
  slide.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), flow.clone().normalize());
  root.add(slide);
  kit.shade = [-0.22, 0.12, 0.4];
  trough(
    kit,
    [
      [-0.12, 0.19, -0.14, 0.14],
      [run * 0.4, 0.17, -0.14, 0.07],
      [run * 0.8, 0.16, -0.14, 0.05],
      [run, 0.155, -0.15, 0.03],
    ],
    paint,
    '#8b9aa3',
    CREAM,
    0.026,
  );
  kit.shade = null;
  for (const at of [0.3, 0.72])
    kit.pipe(
      [
        [0.19, 0.06, run * at],
        [0.185, -0.1, run * at],
        [0.1, -0.175, run * at],
        [-0.1, -0.175, run * at],
        [-0.185, -0.1, run * at],
        [-0.19, 0.06, run * at],
      ],
      0.022,
      tinted(GOLD, tiers.attack, CORAL),
      GLOSS,
    );
  hydraulic(kit, [0.05, -0.55, run * 0.1], [0, -0.18, run * 0.62], 0.04);
  part(slide, kit, undefined, true);
  // Wet concrete sliding down: lumps that ride the chute and start over.
  const wet = new CockpitKit(kind);
  const concrete = '#aeb8b6';
  for (let i = 0; i < 5; i++) {
    const zc = -0.1 + (i / 5) * run;
    wet.ball(0.125, [0, -0.052, zc], concrete, { finish: [0.26, 0, 0] }, [1.02, 0.52, 1.35]);
    wet.ball(
      0.05,
      [0.05 * (i % 2 ? 1 : -1), 0.0, zc + 0.05],
      '#c5cdc9',
      { finish: [0.26, 0, 0] },
      [1.2, 0.6, 1.3],
    );
  }
  const slurry = part(slide, wet);
  const gob = new CockpitKit(kind);
  gob.ball(0.13, [0, 0, 0], concrete, { finish: [0.24, 0, 0] }, [1, 0.8, 1.1]);
  gob.ball(0.07, [0.07, 0.04, 0.03], '#c5cdc9', { finish: [0.24, 0, 0] });
  gob.ball(0.06, [-0.07, 0.02, 0.06], concrete, { finish: [0.24, 0, 0] });
  const next = part(slide, gob, [0, -0.05, run * 0.93]);
  // Deck, water tank and rinse hose fill the left side.
  const deck = new CockpitKit(kind);
  const [tx, ty, tz] = seen(0.155, 0.77, 1.2);
  deck.turned(
    [
      [0, -0.25],
      [0.09, -0.24],
      [0.13, -0.19],
      [0.135, 0.12],
      [0.1, 0.18],
      [0.04, 0.2],
      [0.04, 0.235],
      [0, 0.24],
    ],
    [tx, ty, tz],
    TEAL,
  );
  for (const y of [-0.14, 0.09])
    deck.ring(0.137, 0.013, [tx, ty + y, tz], SILVER, { rot: [Math.PI / 2, 0, 0], finish: CHROME });
  facing(deck, [tx, ty, tz], () => deck.disc('sticker', 0.075, [0, -0.012, -0.142]));
  deck.pipe(
    [
      [tx, ty + 0.2, tz],
      [tx - 0.08, ty + 0.28, tz + 0.03],
      [tx - 0.26, ty + 0.14, tz + 0.08],
      [tx - 0.34, ty - 0.12, tz + 0.12],
    ],
    0.018,
    INK,
  );
  part(root, deck);
  const muzzle = muzzleAt(slide, [0, -0.02, run + 0.12]);
  let turn = 0,
    slip = 0;
  return {
    mount: 'view',
    root,
    muzzle,
    update({ dt, power, age, time, calm }) {
      turn += dt * (0.9 + power * 2.6);
      barrel.rotation.y = turn;
      const kick = stroke(age, 3, 1, 14);
      slip = (slip + dt * (0.25 + power * 0.9 + kick * 1.6)) % (run / 5);
      slurry.position.z = slip;
      const ready = age < 0 ? 1 : ease((age - 6) / 20);
      next.visible = ready > 0.02;
      next.position.z = run * (0.72 + 0.2 * ready);
      next.scale.setScalar(0.35 + ready * (0.75 + (calm ? 0 : Math.sin(time * 5) * 0.04)));
      slide.rotation.z = kick * 0.05;
      slide.position.y = pour[1] + kick * 0.035;
    },
  };
}

const AXIS_Y = new Vector3(0, 1, 0);

function crane(paint: string, tiers: VehicleUpgrades): CockpitTool {
  const kind = 'crane',
    root = new Group();
  const jib = new CockpitKit(kind);
  const butt = new Vector3(...seen(1.2, 0.36, 2.3)),
    tip = new Vector3(...seen(0.385, 0.05, 3.3));
  // Lattice jib across the top right corner: chords with bracing between them.
  const along = tip.clone().sub(butt),
    n = along.clone().normalize(),
    side = new Vector3().crossVectors(n, new Vector3(0, 0, 1)).normalize(),
    out = new Vector3().crossVectors(n, side).normalize();
  const node = (t: number, a: number, b: number, w = 0.13): Vec => {
    const taper = w * (1 - 0.45 * t);
    return butt
      .clone()
      .addScaledVector(along, t)
      .addScaledVector(side, a * taper)
      .addScaledVector(out, b * taper)
      .toArray() as Vec;
  };
  for (const a of sides)
    for (const b of sides) jib.bar(node(0, a, b), node(0.97, a, b), 0.026, paint, GLOSS, 0.02);
  const bays = 11;
  for (let i = 0; i < bays; i++) {
    const [t0, t1] = [i / bays, (i + 1) / bays];
    for (const a of sides) {
      const f = i % 2 ? 1 : -1;
      jib.bar(node(t0, a, f), node(t1, a, -f), 0.012, '#ffd27a');
      jib.bar(node(t0, f, a), node(t1, -f, a), 0.012, '#ffd27a');
    }
    if (i % 3 === 0) for (const a of sides) jib.bar(node(t0, a, -1), node(t0, a, 1), 0.014, INK);
  }
  const sheave = tip.toArray() as Vec;
  for (const s of sides) {
    jib.turned(
      [
        [0, -0.03],
        [0.15, -0.03],
        [0.16, -0.022],
        [0.125, 0],
        [0.16, 0.022],
        [0.15, 0.03],
        [0, 0.03],
      ],
      [sheave[0] + s * 0.07, sheave[1], sheave[2]],
      GOLD,
      { rot: [0, 0, Math.PI / 2] },
    );
  }
  jib.bar(
    [sheave[0] - 0.15, sheave[1], sheave[2]],
    [sheave[0] + 0.15, sheave[1], sheave[2]],
    0.035,
    SILVER,
    CHROME,
  );
  jib.ball(0.055, [sheave[0], sheave[1] + 0.2, sheave[2]], '#ff5a3c', { finish: LAMP });
  part(root, jib, undefined, true);

  // The winch stands right of the seat and pays out the rope.
  const deck = new CockpitKit(kind);
  const winchAt = seen(0.862, 0.745, 1.18);
  for (const s of sides) {
    const x = winchAt[0] + s * 0.17;
    deck.plate(
      [
        [-0.13, -0.42],
        [0.13, -0.42],
        [0.11, 0.05],
        [0.05, 0.13],
        [-0.05, 0.13],
        [-0.11, 0.05],
      ],
      0.04,
      [x, winchAt[1], winchAt[2]],
      paint,
      { rot: [0, Math.PI / 2, 0] },
      0.012,
    );
    deck.ball(0.036, [x + s * 0.02, winchAt[1], winchAt[2]], SILVER, { finish: CHROME });
  }
  // Load chart and lever on the other side.
  const chart = seen(0.15, 0.735, 1.1);
  facing(deck, chart, () => {
    deck.block([0.25, 0.25, 0.03], [0, 0, 0.02], INK, { finish: SATIN }, 0.012);
    deck.decal('load', 0.215, 0.215, [0, -0.004, 0.003]);
    deck.block([0.1, 0.035, 0.03], [0, 0.118, 0.002], SILVER, { finish: CHROME }, 0.01);
  });
  part(root, deck);
  const drumKit = new CockpitKit(kind);
  drumKit.bar([-0.15, 0, 0], [0.15, 0, 0], 0.075, INK, SATIN);
  for (let i = 0; i < 9; i++)
    drumKit.ring(0.085, 0.0155, [(i - 4) * 0.0315, 0, 0], i % 2 ? '#c4d0d4' : '#e6eef0', {
      rot: [0, Math.PI / 2, 0],
      finish: STEEL,
    });
  for (const s of sides)
    drumKit.bar([s * 0.142, 0, 0], [s * 0.155, 0, 0], 0.125, GOLD, GLOSS, 0.125, 28);
  const winch = part(root, drumKit, winchAt);

  const load = new CockpitKit(kind);
  // Block and hook, origin at the top of the block.
  load.block([0.5, 0.36, 0.26], [0, -0.2, 0], GOLD, {}, 0.09);
  load.decal('stripes', 0.4, 0.13, [0, -0.215, -0.1315]);
  for (const s of sides) {
    load.turned(
      [
        [0, 0],
        [0.13, 0],
        [0.145, 0.025],
        [0.12, 0.055],
        [0.05, 0.07],
        [0, 0.072],
      ],
      [s * 0.24, -0.2, 0],
      INK,
      { rot: [0, 0, -s * (Math.PI / 2)], finish: SATIN },
    );
    load.ball(0.042, [s * 0.315, -0.2, 0], SILVER, { finish: CHROME });
    load.bar([s * 0.09, -0.02, 0], [s * 0.09, 0.07, 0], 0.036, SILVER, CHROME);
  }
  load.bar([0, -0.36, 0], [0, -0.48, 0], 0.062, SILVER, CHROME);
  load.turned(
    [
      [0, -0.03],
      [0.09, -0.03],
      [0.105, 0],
      [0.09, 0.03],
      [0, 0.03],
    ],
    [0, -0.44, 0],
    tinted(RED, tiers.attack, CORAL),
  );
  // The hook itself: a thick bent bar that thins to its point, seen from its flat side.
  const bend = 26,
    rows: Vec[][] = [];
  for (let i = 0; i <= bend; i++) {
    const t = i / bend,
      a = Math.PI * 0.5 - t * Math.PI * 1.42;
    const centre: Vec = [Math.cos(a) * 0.17, -0.67 + Math.sin(a) * 0.17, 0];
    const thick = 0.062 * (1 - 0.6 * Math.max(0, t - 0.55) * 2.2) + 0.016 * Math.sin(t * Math.PI);
    rows.push(
      Array.from({ length: 15 }, (_, j): Vec => {
        const b = (j / 14) * Math.PI * 2,
          r = Math.cos(b) * thick;
        return [
          centre[0] + Math.cos(a) * r,
          centre[1] + Math.sin(a) * r,
          Math.sin(b) * thick * 0.82,
        ];
      }),
    );
  }
  const steel = tiers.unique >= 1 ? AQUA : '#5e7888';
  load.skin(rows, steel, [0.28, 0.35, 0], true);
  const end = rows[bend].reduce(
    (sum, p) => [sum[0] + p[0] / 15, sum[1] + p[1] / 15, 0],
    [0, 0, 0],
  ) as Vec;
  load.ball(0.036, end, steel, { finish: [0.28, 0.35, 0] });
  load.bar([0.02, -0.5, 0], end, 0.014, GOLD);
  if (tiers.unique >= 4)
    load.turned(
      [
        [0, -0.05],
        [0.24, -0.05],
        [0.26, 0],
        [0.24, 0.05],
        [0, 0.05],
      ],
      [0, -0.92, 0],
      RED,
    );
  const hook = part(root, load, undefined, true);
  const rope = new CockpitKit(kind);
  for (const s of sides)
    rope.bar([s * 0.085, 0, 0], [s * 0.085, 1, 0], 0.0135, INK, STEEL, 0.0135, 8);
  const ropes = part(root, rope);
  const rest = new Vector3(...seen(0.36, 0.632, 3.05));
  const muzzle = muzzleAt(hook as unknown as Group, [0, -0.7, 0]);
  const at = rest.clone(),
    before = rest.clone(),
    line = new Vector3(),
    upright = new Quaternion(),
    goal = new Vector3();
  return {
    mount: 'view',
    root,
    muzzle,
    update({ age, target, time, dt, calm, speed }) {
      const idle = calm ? 0 : 1;
      goal.copy(rest);
      goal.x += Math.sin(time * 1.7) * 0.035 * idle;
      goal.z += Math.sin(time * 1.3 + 1) * 0.05 * idle - speed * 0.02 * idle;
      let work = 0;
      if (target && age >= 0 && age < 34) {
        // Out like a wrecking ball, a beat on the target, and back past the rest position.
        work = age < 9 ? ease(0.25 + (age / 4) * 0.75) : 1 - ease((age - 9) / 15);
        const back = age > 24 ? Math.sin((age - 24) * 0.6) * Math.exp(-(age - 24) * 0.2) * 0.12 : 0;
        goal.lerp(target, work - back * idle);
        // The block hangs above what the hook strikes, and the swing dips on its way.
        goal.y += work * 0.62 - Math.sin(work * Math.PI) * 0.3;
      }
      at.lerp(goal, calm ? 1 : 1 - Math.exp(-dt * (work ? 40 : 9)));
      hook.position.copy(at);
      line.copy(tip).sub(at);
      const length = line.length();
      upright.setFromUnitVectors(AXIS_Y, line.multiplyScalar(1 / length));
      ropes.position.copy(at);
      ropes.quaternion.copy(upright);
      ropes.scale.set(1, length, 1);
      hook.quaternion.slerpQuaternions(upright.identity(), ropes.quaternion, 0.75);
      hook.rotateY(Math.sin(time * 1.1) * 0.22 * idle * (1 - work) - 0.25);
      winch.rotation.x += at.distanceTo(before) * Math.sign(at.z - before.z) * 5;
      before.copy(at);
    },
  };
}

function excavator(paint: string, tiers: VehicleUpgrades): CockpitTool {
  const kind = 'excavator',
    root = new Group();
  const L1 = 1.06,
    L2 = 0.78;
  const shoulder = new Vector3(...seen(0.185, 0.93, 1.02)),
    rest = new Vector3(...seen(0.385, 0.62, 2.05));
  // Boom and stick are built along z from their lower joint.
  const girder = (
    kit: CockpitKit,
    length: number,
    hue: string,
    big: number,
    small: number,
    hump: number,
  ) => {
    const rows: Vec[][] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14,
        h = big + (small - big) * t + hump * Math.sin(t * Math.PI),
        w = h * 0.62,
        lift = hump * 1.3 * Math.sin(t * Math.PI);
      rows.push(
        Array.from({ length: 21 }, (_, j): Vec => {
          // A rounded square, by raising the circle to a power.
          const a = (j / 20) * Math.PI * 2,
            c = Math.cos(a),
            s = Math.sin(a);
          return [
            Math.sign(c) * Math.abs(c) ** 0.26 * w,
            Math.sign(s) * Math.abs(s) ** 0.26 * h + lift,
            t * length,
          ];
        }),
      );
    }
    kit.skin(rows, hue, GLOSS);
    // Four plates make a box: along each corner runs the weld that holds two of them together.
    const edge = (i: number, sx: number, sy: number): Vec => {
      const t = i / 14,
        h = big + (small - big) * t + hump * Math.sin(t * Math.PI);
      return [sx * h * 0.6, sy * h * 0.97 + hump * 1.3 * Math.sin(t * Math.PI), t * length];
    };
    for (const sx of sides)
      for (const sy of sides)
        kit.pipe(
          Array.from({ length: 8 }, (_, i) => edge(i * 2, sx, sy)),
          big * 0.075,
          hue,
          GLOSS,
        );
  };
  /** A boss where a pin goes through: a plate, a cap and the head of the pin. */
  const boss = (kit: CockpitKit, x: number, y: number, z: number, r: number) => {
    for (const s of sides) {
      const at = (d: number): Vec => [s * (x + d), y, z];
      kit.bar(at(-0.02), at(0.012), r * 1.35, INK, SATIN);
      kit.bar(at(0), at(0.026), r, GOLD, GLOSS);
      kit.bar(at(0.01), at(0.036), r * 0.52, SILVER, CHROME, r * 0.52, 6);
    }
  };
  const boomKit = new CockpitKit(kind);
  girder(boomKit, L1, paint, 0.12, 0.085, 0.045);
  boomKit.bar([-0.1, 0, 0], [0.1, 0, 0], 0.13, paint, GLOSS);
  // Where the lifting rams take hold, and a plate bolted over the joint of two sheets.
  boss(boomKit, 0.1, 0.055, L1 * 0.44, 0.042);
  // Collars where the sheets of the box are doubled.
  for (const [t, w, h, lift] of [
    [0.34, 0.2, 0.312, 0.052],
    [0.89, 0.15, 0.226, 0.02],
  ])
    boomKit.block([w, h, 0.034], [0, lift, L1 * t], INK, { finish: SATIN }, 0.022);
  for (const s of sides) {
    boomKit.block([0.012, 0.15, 0.13], [s * 0.093, 0.045, L1 * 0.23], paint, {}, 0.005);
    for (const [y, z] of [
      [-0.05, -0.045],
      [0.05, -0.045],
      [-0.05, 0.045],
      [0.05, 0.045],
    ])
      boomKit.ball(0.0085, [s * 0.1, 0.045 + y, L1 * 0.23 + z], SILVER, { finish: CHROME });
  }
  for (const s of sides) {
    boomKit.at([s * 0.1, 0.045, L1 * 0.7], [0, -s * Math.PI * 0.5, 0], () =>
      boomKit.decal('stripes', 0.26, 0.075, [0, 0, 0]),
    );
    boomKit.pipe(
      [
        [s * 0.06, 0.13, 0.1],
        [s * 0.07, 0.25, L1 * 0.45],
        [s * 0.06, 0.19, L1 * 0.8],
        [s * 0.05, 0.08, L1],
      ],
      0.017,
      INK,
    );
  }
  hydraulic(
    boomKit,
    [0, 0.14, L1 * 0.18],
    [0, 0.21, L1 * 0.95],
    0.05,
    tinted(INK, tiers.unique, AQUA),
  );
  const boom = part(root, boomKit, undefined, true);
  // It turns between two cheeks that stand on the deck, and two rams below push it up.
  const seatKit = new CockpitKit(kind);
  for (const s of sides) {
    seatKit.plate(
      [
        [-0.3, -0.42],
        [-0.17, 0.02],
        [-0.1, 0.12],
        [0.02, 0.15],
        [0.13, 0.09],
        [0.2, -0.06],
        [0.36, -0.42],
      ],
      0.036,
      [s * 0.15, 0, 0],
      INK,
      { rot: [0, -Math.PI / 2, 0], finish: SATIN },
      0.01,
    );
    seatKit.bar([s * 0.15, 0, 0], [s * 0.19, 0, 0], 0.075, GOLD);
    seatKit.bar([s * 0.17, 0, 0], [s * 0.205, 0, 0], 0.04, SILVER, CHROME, 0.04, 6);
  }
  const seat = part(root, seatKit, shoulder.toArray(), true);
  const RAM = 0.46;
  const stand = new Vector3(0, -0.24, 0.3),
    grip = new Vector3();
  const rams = sides.map((s) => {
    const kit = new CockpitKit(kind);
    hydraulic(kit, [0, 0, 0], [0, 0, RAM], 0.036, tinted(INK, tiers.unique, AQUA));
    kit.bar([-0.03, 0, RAM], [0.03, 0, RAM], 0.036, SILVER, CHROME);
    return { mesh: part(root, kit, undefined, true), side: s * 0.128 };
  });
  const stickKit = new CockpitKit(kind);
  girder(stickKit, L2, paint, 0.09, 0.058, 0.014);
  stickKit.bar([-0.125, 0, 0], [0.125, 0, 0], 0.115, INK, SATIN);
  stickKit.bar([-0.14, 0, 0], [0.14, 0, 0], 0.062, GOLD);
  stickKit.bar([-0.15, 0, 0], [0.15, 0, 0], 0.03, SILVER, CHROME);
  hydraulic(stickKit, [0, 0.125, 0.08], [0, 0.12, L2 * 0.9], 0.036, INK);
  stickKit.bar([-0.08, 0, L2], [0.08, 0, L2], 0.075, GOLD);
  const stick = part(root, stickKit, undefined, true);
  // The bucket hangs from its pin, mouth toward the driver.
  const scoop = new CockpitKit(kind);
  const w = 0.29 * vehicleAppearance(kind, tiers).toolWidth;
  const shell: [number, number][] = [
    [0.1, 0.03],
    [0.2, -0.04],
    [0.26, -0.15],
    [0.25, -0.28],
    [0.16, -0.38],
    [0.02, -0.42],
    [-0.16, -0.4],
    [-0.28, -0.36],
    [-0.28, -0.325],
    [-0.14, -0.355],
    [0.0, -0.365],
    [0.12, -0.33],
    [0.195, -0.26],
    [0.2, -0.15],
    [0.15, -0.065],
    [0.06, -0.01],
  ];
  const turnPlate: Vec = [0, -Math.PI / 2, 0];
  scoop.plate(
    shell,
    w * 2,
    [0, 0, 0],
    '#55707f',
    { rot: turnPlate, finish: [0.34, 0.25, 0] },
    0.012,
  );
  for (const s of sides)
    scoop.plate(
      [
        [0.1, 0.05],
        [0.21, -0.03],
        [0.275, -0.15],
        [0.265, -0.29],
        [0.17, -0.4],
        [0.02, -0.435],
        [-0.18, -0.41],
        [-0.1, -0.18],
        [-0.06, 0.02],
      ],
      0.036,
      [s * w, 0, 0],
      INK,
      { rot: turnPlate, finish: SATIN },
    );
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * w * 0.62;
    scoop.block(
      [0.085, 0.06, 0.17],
      [x, -0.375, -0.34],
      tinted(CREAM, tiers.attack, CORAL),
      { rot: [-0.12, 0, 0] },
      0.026,
    );
    scoop.ball(0.014, [x, -0.342, -0.31], SILVER, { finish: CHROME });
  }
  scoop.block([w * 2.06, 0.05, 0.07], [0, -0.365, -0.265], GOLD);
  scoop.bar([-w * 0.62, 0, 0], [w * 0.62, 0, 0], 0.07, GOLD);
  scoop.bar([-w * 0.7, 0, 0], [w * 0.7, 0, 0], 0.034, SILVER, CHROME);
  const bucket = part(root, scoop, undefined, true);
  bucket.scale.setScalar(1.3);
  const muzzle = muzzleAt(bucket as unknown as Group, [0, -0.35, -0.3]);

  const pin = rest.clone(),
    goal = new Vector3(),
    elbow = new Vector3(),
    reach = new Vector3(),
    bow = new Vector3(),
    x = new Vector3(),
    y = new Vector3(),
    z = new Vector3(),
    basis = new Matrix4(),
    base = new Vector3();
  const span = (mesh: Mesh, from: Vector3, to: Vector3, built: number) => {
    z.copy(to).sub(from);
    const length = z.length();
    z.multiplyScalar(1 / length);
    x.crossVectors(AXIS_Y, z).normalize();
    y.crossVectors(z, x);
    mesh.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
    mesh.position.copy(from);
    mesh.scale.z = length / built;
  };
  return {
    mount: 'view',
    root,
    muzzle,
    update({ age, target, time, calm }) {
      goal.copy(rest);
      if (!calm) goal.y += Math.sin(time * 1.9) * 0.012;
      let curl = 0.15,
        side = 0;
      if (target && age >= 0 && age < 28) {
        // Down onto the target from above, through it, and home.
        const work = age < 11 ? ease(0.3 + (age / 4) * 0.7) : 1 - ease((age - 11) / 15);
        const cut = ease((age - 1) / 9);
        goal.lerp(target, work);
        goal.y += work * (0.62 - cut * 0.5) + Math.sin(work * Math.PI) * 0.22;
        goal.x += work * (0.55 - cut * 1.1);
        curl += work * (-0.9 + cut * 1.7);
        side = work * (0.5 - cut);
      }
      pin.copy(goal);
      reach.copy(pin).sub(shoulder);
      const far = reach.length(),
        stretch = Math.max(1, (far * 1.03) / (L1 + L2)),
        [a, b] = [L1 * stretch, L2 * stretch];
      // Law of cosines for the elbow, always bent upward.
      const near = Math.min(far, a + b - 1e-3),
        foot = (a * a - b * b + near * near) / (2 * near),
        high = Math.sqrt(Math.max(0, a * a - foot * foot));
      reach.normalize();
      bow.copy(AXIS_Y).addScaledVector(reach, -reach.y).normalize();
      elbow.copy(shoulder).addScaledVector(reach, foot).addScaledVector(bow, high);
      span(boom, shoulder, elbow, L1);
      seat.rotation.y = Math.atan2(reach.x, reach.z);
      for (const { mesh, side } of rams) {
        grip.set(side, 0.055, L1 * 0.44).multiply(boom.scale);
        grip.applyQuaternion(boom.quaternion).add(boom.position);
        base.set(side, stand.y, stand.z).applyQuaternion(seat.quaternion).add(shoulder);
        span(mesh, base, grip, RAM);
      }
      span(stick, elbow, pin, L2);
      bucket.position.copy(pin);
      bucket.rotation.set(curl, Math.atan2(reach.x, reach.z) * 0.6 + side * 0.9, side * 0.5, 'YXZ');
    },
  };
}

const builders: Record<VehicleKind, (paint: string, tiers: VehicleUpgrades) => CockpitTool> = {
  harvester,
  sprayer,
  excavator,
  crane,
  baler,
  blower,
  bulldozer,
  mixer,
};
export function buildTool(kind: VehicleKind, paint: string, tiers: VehicleUpgrades) {
  return builders[kind](paint, tiers);
}
