import { Euler, Group, MathUtils, Object3D, Quaternion, Vector3 } from 'three';
import type { VehicleKind } from '../sim/data';
import {
  CHROME,
  CockpitKit,
  CREAM,
  type Finish,
  GOLD,
  GREY,
  INK,
  LAMP,
  LEATHER,
  NIGHT,
  RED,
  RUBBER,
  SATIN,
  seen,
  SILVER,
  STEEL,
} from './cockpit-kit';
import { PLUMAGE, type Plumage } from './plumage';
import type { Vec } from './vehicle-parts';

// What the driver holds. Wheels steer with a wheel, tracks with two levers, and either way it
// is a duck that does it. Built in the view frame: x to the left, y up, z ahead.

const /** Feathers are neither lacquer nor padding, and the roof keeps the sun off them. */
  DOWNY: Finish = [0.77, 0, 0.09],
  CLOTH: Finish = [0.92, 0, 0.03],
  /** The pale buckskin of a glove, and the thread that holds it together. */
  BUCKSKIN = '#dba662',
  SEAM = '#fff4d6',
  /** The second layer round its finger tips, and the welt between leather and canvas. */
  TIP = '#8a5530',
  PIPING = '#6e4222',
  HIDE: Finish = [0.8, 0, 0.05];

/** The canvas on the back of the gloves: always a colour that stands out from the machine. */
const CANVAS: Record<VehicleKind, string> = {
  harvester: '#b8372f',
  sprayer: '#3c7f45',
  excavator: '#2d5877',
  crane: '#1f6d78',
  baler: '#6b45ad',
  blower: '#1f8490',
  bulldozer: '#2d5877',
  mixer: '#2c5fa8',
};

/** What the driver wears: the cloth, its turned up cuff and a band sewn round it. */
type Sleeve = [cloth: string, cuff: string, band: string];
const SLEEVES: Record<VehicleKind, Sleeve> = {
  harvester: ['#3f6da6', '#86aed8', '#e8bb62'],
  sprayer: ['#f0ead8', '#4fae4a', '#4fae4a'],
  excavator: ['#ff6a1f', '#ff8a45', '#e4ecec'],
  crane: ['#2f8f9a', '#e9f3ee', '#ffc53d'],
  baler: ['#c23a33', '#e8d9bd', '#5b1f24'],
  blower: ['#6d4a34', '#e9dcc4', '#4c3226'],
  bulldozer: ['#35588c', '#5f8cc4', '#ff7a2a'],
  mixer: ['#dfe6ea', '#f07a2c', '#f07a2c'],
};

/** Where the hands are and what they do, from full left or back (-1) to full right or ahead (1). */
export interface Hold {
  steer: number;
  throttle: number;
}
export interface Controls {
  root: Group;
  /** Marks that move with the hands: the knuckles and the elbow of either arm. */
  arms: Object3D[];
  move: (hold: Hold) => void;
}

/** A hand in the frame of the grip it holds: the grip runs along x, the arm comes from `elbow`. */
interface Hand {
  elbow: Vec;
  /** Radius of what it holds. */
  grip: number;
  /** The side the thumb is on, along the grip. */
  thumb: number;
  /** How fast the grip falls away to both sides, if it is the rim of a wheel. */
  bend?: number;
  /** The thumb goes round the grip from below. Otherwise it is pressed against the near side. */
  hooked?: boolean;
  sleeve: Sleeve;
  canvas: string;
  feathers: Plumage;
  /** Colour of the trim round its cuff. */
  guard: string;
}

/** A sleeve, a ruff of feathers that sticks out of it, and a glove that holds on to something. */
function winged(kit: CockpitKit, hand: Hand) {
  const { elbow, grip, sleeve, feathers, guard } = hand,
    // The knuckles stand level with the grip: one sees them, and the fingers bend away behind it.
    wrist = new Vector3(0, -0.008, -grip - 0.029),
    arm = new Vector3(...elbow).sub(wrist),
    along = arm.clone().normalize(),
    facing = new Vector3(0, 0, -1).addScaledVector(along, along.z).normalize(),
    across = new Vector3().crossVectors(along, facing);
  /** A point down the arm, to the side and out of its back. */
  const spot = (down: number, side: number, out: number) =>
    wrist
      .clone()
      .addScaledVector(along, down)
      .addScaledVector(across, side)
      .addScaledVector(facing, out)
      .toArray() as Vec;
  glove(kit, spot, hand);
  const upright = new Euler().setFromQuaternion(
    new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along),
  );
  cuffs(kit, wrist, along, arm.length(), upright, sleeve, feathers, guard);
}

type Spot = (down: number, side: number, out: number) => Vec;

/** How far apart two fingers lie on the grip, and how thick they are. */
const FINGER = 0.0385,
  THICK = 0.0208;
/** So far down from the knuckles reaches the leather. */
const YOKE = 0.031;
/** The back of the glove from the knuckles to the wrist: how far down, how wide and how thick. */
const BACK = [
  [-0.018, 0.03, 0.006],
  [-0.014, 0.046, 0.017],
  [-0.004, 0.0555, 0.0265],
  [0.012, 0.0585, 0.0325],
  [0.03, 0.0555, 0.0355],
  [0.048, 0.049, 0.035],
  [0.064, 0.0405, 0.0315],
  [0.084, 0.038, 0.031],
];

/**
 * A stuffed glove, as anybody wears in a cartoon who has work to do: three fat fingers go over the
 * grip and close on its far side, and the thumb lies along the near one.
 */
function glove(
  kit: CockpitKit,
  spot: Spot,
  { grip, thumb, bend = 0, hooked = false, canvas }: Hand,
) {
  const round = (v: number) => Math.sign(v) * Math.abs(v) ** 0.9,
    steps = 32;
  /** How wide and how thick the hand is so far down. */
  const girth = (down: number) => {
    const n = Math.max(
        1,
        BACK.findIndex(([d]) => d >= down),
      ),
      [low, high] = [BACK[n - 1], BACK[n]],
      t = (down - low[0]) / (high[0] - low[0]);
    return [low[1] + (high[1] - low[1]) * t, low[2] + (high[2] - low[2]) * t];
  };
  const ring = (down: number, more = 0) => {
    const [wide, thick] = girth(down);
    return Array.from({ length: steps + 1 }, (_, i) => {
      const a = (i / steps) * Math.PI * 2;
      return spot(down, round(Math.cos(a)) * (wide + more), round(Math.sin(a)) * (thick + more));
    });
  };
  // Leather down to the yoke, canvas from there to the cuff, and piping over the seam.
  const rows = BACK.map(([down]) => down);
  kit.skin(
    [...rows.filter((d) => d < YOKE), YOKE].map((d) => ring(d)),
    BUCKSKIN,
    HIDE,
    true,
  );
  kit.skin(
    [YOKE - 0.002, ...rows.filter((d) => d > YOKE)].map((d) => ring(d, -0.0012)),
    canvas,
    CLOTH,
    true,
  );
  kit.pipe(ring(YOKE, 0.0002), 0.0026, PIPING, HIDE);
  /** A point on the back of it, or a little above. */
  const upon = (down: number, side: number, over: number) => {
    const [wide, thick] = girth(down),
      cos = Math.min(1, Math.abs(side) / wide) ** (1 / 0.9);
    return spot(down, side, Math.sqrt(Math.max(0, 1 - cos * cos)) ** 0.9 * thick + over);
  };
  // Around the grip, by angle: from behind it over the top and down on the far side.
  const curl = (x: number, degrees: number, off: number): Vec => {
    const a = (degrees * Math.PI) / 180,
      r = grip + off;
    return [x, Math.sin(a) * r - bend * x * x, -Math.cos(a) * r];
  };
  const [o, q] = [new Vector3(...spot(0, 0, 0)), new Vector3(...spot(0, 1, 0))],
    across = q.sub(o).normalize().toArray() as Vec;
  for (const i of [-1, 0, 1]) {
    const x = i * FINGER,
      // The middle one is the longest and stands up a little.
      up = i ? 0 : 0.0035;
    kit.limb(
      [
        spot(0.03, i * 0.029, 0.004),
        spot(0.006, i * 0.033, 0.0125 + up),
        curl(x, 40, THICK + 0.011 + up),
        curl(x, 84, THICK + 0.0075 + up),
        curl(x, 132, THICK + 0.0015),
        curl(x, 178, THICK),
        curl(x, 222, THICK),
      ],
      // A round knuckle, a drawn-in joint behind it, and stuffing up to the tip.
      (t) =>
        THICK *
        (1 +
          0.1 * Math.exp(-(((t - 0.3) / 0.09) ** 2)) -
          0.07 * Math.exp(-(((t - 0.47) / 0.06) ** 2))),
      BUCKSKIN,
      HIDE,
      across,
    );
  }
  // The tips are where a glove wears through, so a second layer is sewn round each of them.
  for (const i of [-1, 0, 1]) {
    const x = i * FINGER;
    kit.limb(
      [118, 146, 174, 202, 224].map((a) => curl(x, a, THICK + 0.0002)),
      (t) => THICK * (1.075 - 0.09 * t * t),
      TIP,
      HIDE,
      across,
    );
  }
  // Over every knuckle a padded cap, and one on the next joint of the finger, both quilted in the
  // canvas of the back. Between them the leather is creased from closing around things.
  for (const i of [-1, 0, 1]) {
    const x = i * FINGER,
      up = i ? 0 : 0.0035;
    const cap = (path: Vec[]) => {
      kit.limb(
        path,
        (t) => THICK * 0.86 * Math.sqrt(Math.max(0.02, 1 - (2 * t - 1) ** 2)),
        canvas,
        CLOTH,
        across,
      );
    };
    cap([
      spot(0.024, i * 0.031, 0.017),
      spot(0.014, i * 0.032, 0.0225),
      spot(0.003, i * 0.033, 0.0245 + up),
      curl(x, 30, THICK + 0.0215 + up),
      curl(x, 40, THICK + 0.0185 + up),
    ]);
    cap([68, 78, 88, 98, 108].map((a) => curl(x, a, THICK + 0.0115 + up * 0.6)));
    for (const [angle, off] of [
      [55, 0.0118],
      [63, 0.0108],
      [118, 0.0035],
    ]) {
      const [, y, z] = curl(x, angle, THICK + off + up * 0.8),
        [, y0, z0] = curl(x, angle, 0),
        far = Math.hypot(y - y0, z - z0),
        [ny, nz] = [(y - y0) / far, (z - z0) / far];
      kit.pipe(
        [-68, -34, 0, 34, 68].map((d): Vec => {
          const a = (d * Math.PI) / 180;
          return [
            x + Math.sin(a) * (THICK + 0.0004),
            y + ny * Math.cos(a) * (THICK + 0.0004),
            z + nz * Math.cos(a) * (THICK + 0.0004),
          ];
        }),
        0.0013,
        '#7a4a25',
        HIDE,
      );
    }
  }
  // Hardly any light falls between two fingers.
  for (const e of [-0.5, 0.5]) {
    const x = e * FINGER;
    kit.pipe(
      [
        spot(0.012, e * 0.032, 0.0265),
        spot(0.002, e * 0.034, 0.0235),
        curl(x, 44, THICK + 0.0165),
        curl(x, 86, THICK + 0.0115),
        curl(x, 132, THICK + 0.0065),
      ],
      0.0046,
      '#4a3324',
      CLOTH,
    );
  }
  for (const i of [-1, 0, 1])
    for (let n = 0; n < 4; n++) {
      const [from, to] = [0.038 + n * 0.0082, 0.0432 + n * 0.0082];
      kit.pipe(
        [from, (from + to) / 2, to].map((down) =>
          upon(down, i * (0.026 - (down - 0.026) * 0.16), 0.0008),
        ),
        0.0016,
        SEAM,
        CLOTH,
      );
    }
  // The thumb leaves the wrist on its side and is pressed along the grip.
  const along = (x: number, y: number, z: number): Vec => [thumb * x, y - bend * x * x, -grip - z];
  const reach: Vec[] = hooked
    ? [
        along(0.02, -0.05, 0.02),
        along(0.045, -0.043, 0.026),
        along(0.066, -0.032, 0.016),
        along(0.077, -0.026, -0.006),
        along(0.079, -0.021, -0.026),
      ]
    : [
        along(0.02, -0.05, 0.02),
        along(0.043, -0.036, 0.0285),
        along(0.058, -0.016, 0.0275),
        along(0.0665, 0.004, 0.0215),
        along(0.07, 0.019, 0.012),
      ];
  kit.limb(
    reach,
    (t) => 0.0208 * (1.02 + 0.09 * Math.sin(t * Math.PI * 2.4) - 0.1 * t),
    BUCKSKIN,
    HIDE,
  );
  const last = reach[reach.length - 1],
    before = reach[reach.length - 2],
    half = last.map((v, i) => (v + before[i]) / 2) as Vec;
  kit.limb([before, half, last], (t) => 0.0208 * (1.09 - 0.02 * t), TIP, HIDE);
}

function cuffs(
  kit: CockpitKit,
  wrist: Vector3,
  along: Vector3,
  length: number,
  upright: Euler,
  [cloth, cuff, band]: Sleeve,
  { body, wing, breast }: Plumage,
  trim: string,
) {
  const at = (down: number) => wrist.clone().addScaledVector(along, down).toArray() as Vec,
    rot: Vec = [upright.x, upright.y, upright.z];
  // A band in the colour of the machine, with a buckle, holds sleeve and feathers together.
  kit.turned(
    [
      [0.034, 0.058],
      [0.046, 0.0585],
      [0.0525, 0.063],
      [0.0545, 0.07],
      [0.056, 0.08],
      [0.0605, 0.087],
      [0.0605, 0.093],
      [0.0545, 0.096],
      [0.044, 0.093],
    ],
    at(0),
    trim,
    { rot, finish: SATIN },
  );
  // Feathers stick out between the glove and the sleeve, one ring over the other.
  kit.bar(at(0.05), at(length), 0.032, body, DOWNY, 0.05, 20);
  kit.at(at(0), rot, () => {
    for (let ring = 0; ring < 3; ring++)
      for (let i = 0; i < 13; i++) {
        const a = ((i + ring * 0.5) / 13) * Math.PI * 2,
          r = 0.047 + (ring % 2) * 0.004;
        kit.ball(
          0.013,
          [Math.cos(a) * r, 0.099 + ring * 0.012, Math.sin(a) * r],
          [breast, body, wing][(ring + i) % 3],
          { rot: [Math.sin(a) * -0.5, 0, Math.cos(a) * 0.5], finish: DOWNY },
          [0.78, 1.5, 0.78],
        );
      }
  });
  const start = 0.122,
    long = length - start;
  if (long < 0.03) return;
  // The sleeve is rolled up to the elbow and falls into folds behind its cuff.
  const worn = { rot, finish: CLOTH };
  const folds: [number, number][] = [[0.044, 0.004]];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    folds.push([0.058 + 0.02 * t + 0.0026 * Math.sin(i * 1.9), 0.004 + t * long * 0.9]);
  }
  kit.turned(folds, at(start), cloth, worn);
  const turned = (y: number, r: number, wide: number, hue: string) =>
    kit.turned(
      [
        [r - 0.012, y],
        [r - 0.002, y + 0.001],
        [r, y + wide * 0.25],
        [r, y + wide * 0.75],
        [r - 0.002, y + wide - 0.001],
        [r - 0.012, y + wide],
      ],
      at(start),
      hue,
      worn,
    );
  turned(-0.004, 0.0655, 0.034, cuff);
  turned(0.054, 0.0645, 0.017, band);
}

/** Two marks for the shade that an arm casts, in the frame of what the hand holds. */
function marks(hand: Vec, elbow: Vec) {
  return [hand, elbow].map((at) => {
    const mark = new Object3D();
    mark.position.set(...at);
    return mark;
  });
}

/** The hand at a grip that is turned by `lean` around z; its elbow is given in the outer frame. */
function hold(kit: CockpitKit, at: Vec, lean: number, hand: Hand) {
  const elbow = new Vector3(...hand.elbow)
    .sub(new Vector3(...at))
    .applyAxisAngle(new Vector3(0, 0, 1), -lean)
    .toArray();
  kit.at(at, [0, 0, lean], () => winged(kit, { ...hand, elbow }));
}

const HUB = seen(0.5, 1.085, 0.57),
  LEAN = 0.52,
  RIM = 0.222;

function steeringWheel(kind: VehicleKind, paint: string): Controls {
  const root = new Group(),
    kit = new CockpitKit(kind);
  kit.ring(RIM, 0.0155, [0, 0, 0], INK, { finish: SATIN });
  // Leather sewn round the rim where it is held, between two painted bands.
  for (const s of [-1, 1]) {
    const from = Math.PI / 2 + s * (s < 0 ? 0.62 : 0.8) - 0.47;
    kit.ring(RIM, 0.0182, [0, 0, 0], '#4b3426', { rot: [0, 0, from], finish: LEATHER }, 0.94);
    for (const a of [from, from + 0.94])
      kit.at([0, 0, 0], [0, 0, a], () =>
        kit.at([RIM, 0, 0], [0, 0, 0], () =>
          kit.turned(
            [
              [0.0165, -0.006],
              [0.0208, -0.005],
              [0.0208, 0.005],
              [0.0165, 0.006],
            ],
            [0, 0, 0],
            paint,
          ),
        ),
      );
  }
  // Pressed spokes with holes in them, and the crew's mark on the horn.
  for (const a of [0.12, Math.PI - 0.12, -Math.PI / 2])
    kit.at([0, 0, 0], [0, 0, a], () => {
      kit.block(
        [RIM - 0.05, 0.034, 0.012],
        [RIM * 0.6, 0, 0.012],
        SILVER,
        { finish: STEEL },
        0.005,
      );
      for (let i = 0; i < 3; i++)
        kit.ring(0.0085 - i * 0.001, 0.0024, [0.098 + i * 0.034, 0, 0.0055], GREY, {
          finish: CHROME,
        });
    });
  kit.turned(
    [
      [0, -0.03],
      [0.05, -0.024],
      [0.064, -0.008],
      [0.066, 0.02],
      [0, 0.03],
    ],
    [0, 0, 0],
    INK,
    { rot: [Math.PI / 2, 0, 0], finish: SATIN },
    36,
  );
  kit.disc('sticker', 0.043, [0, 0, -0.0315]);
  kit.ring(0.046, 0.004, [0, 0, -0.027], SILVER, { finish: CHROME });
  kit.bar([0, 0, 0.02], [0, -0.02, 0.3], 0.03, INK, SATIN);
  const wheel = new Group(),
    turn = new Group(),
    arms: Object3D[] = [];
  // Nobody holds a wheel with both hands alike: one sits higher and has its thumb hooked in, the
  // other lies lower with the thumb stretched out along the rim.
  for (const s of [-1, 1]) {
    const angle = s < 0 ? 0.62 : 0.8,
      at: Vec = [-s * Math.sin(angle) * RIM, Math.cos(angle) * RIM, 0],
      elbow: Vec = [-s * (s < 0 ? 0.2 : 0.25), s < 0 ? -0.16 : -0.18, -0.2];
    hold(kit, at, s * angle, {
      elbow,
      grip: 0.0182,
      thumb: s,
      bend: 0.5 / RIM,
      hooked: s < 0,
      sleeve: SLEEVES[kind],
      canvas: CANVAS[kind],
      feathers: PLUMAGE[kind],
      guard: paint,
    });
    arms.push(...marks([at[0], at[1], -0.03], elbow));
  }
  turn.add(...arms);
  wheel.position.set(...HUB);
  wheel.rotation.x = LEAN;
  turn.add(kit.build());
  wheel.add(turn);
  root.add(wheel);
  return { root, arms, move: ({ steer }) => void (turn.rotation.z = steer * 0.62) };
}

/** How high the wooden bar lies on a lever that has one. */
const BAR = 0.262;

/** What sits on top of a lever, under the thumb: every machine has something else there. */
function crown(kit: CockpitKit, kind: VehicleKind, s: number) {
  if (kind === 'excavator') kit.ball(0.034, [0, 0.271, 0], s < 0 ? RED : '#27a572');
  else if (kind === 'crane') {
    // A red button in a cage, so that nobody lets go of the load by accident.
    kit.turned(
      [
        [0, 0.25],
        [0.026, 0.25],
        [0.0285, 0.255],
        [0.0285, 0.266],
        [0.025, 0.271],
        [0, 0.271],
      ],
      [0, 0, 0],
      GOLD,
      { finish: STEEL },
    );
    kit.ball(0.0185, [0, 0.272, 0], s < 0 ? RED : '#27a572', {}, [1, 0.75, 1]);
    for (const a of [0, Math.PI / 2])
      kit.ring(0.0262, 0.0024, [0, 0.268, 0], SILVER, { rot: [0, a, 0], finish: CHROME }, Math.PI);
  } else {
    // A handle of turned wood across the top, held by brass, as on an old steam roller.
    kit.at([0, BAR, 0], [0, 0, Math.PI / 2], () => {
      kit.turned(
        [
          [0, -0.102],
          [0.013, -0.101],
          [0.0235, -0.092],
          [0.0245, -0.078],
          [0.0185, -0.06],
          [0.0185, 0.06],
          [0.0245, 0.078],
          [0.0235, 0.092],
          [0.013, 0.101],
          [0, 0.102],
        ],
        [0, 0, 0],
        '#a4592a',
        { finish: SATIN },
        40,
      );
      for (const y of [-0.079, 0.079])
        kit.ring(0.0243, 0.003, [0, y, 0], CREAM, { rot: [Math.PI / 2, 0, 0] });
    });
    kit.turned(
      [
        [0.012, 0.236],
        [0.0225, 0.24],
        [0.0235, 0.262],
        [0.0225, 0.279],
        [0, 0.283],
      ],
      [0, 0, 0],
      GOLD,
      { finish: STEEL },
    );
  }
}

/** Two levers in rubber boots, one for each track, with something to push on top. */
function trackLevers(kind: VehicleKind, paint: string): Controls {
  const root = new Group(),
    arms: Object3D[] = [];
  const levers = [-1, 1].map((s) => {
    const kit = new CockpitKit(kind),
      lever = new Group();
    const boot: [number, number][] = [[0, -0.05]];
    for (let i = 0; i < 5; i++)
      boot.push([0.062 - i * 0.0085, -0.05 + i * 0.022], [0.05 - i * 0.0075, -0.04 + i * 0.022]);
    boot.push([0, 0.06]);
    kit.turned(boot, [0, 0, 0], NIGHT, { finish: RUBBER });
    kit.bar([0, 0, 0], [0, 0.15, 0], 0.0115, SILVER, CHROME);
    // A moulded grip with a painted cap.
    kit.turned(
      [
        [0, 0.112],
        [0.019, 0.114],
        [0.024, 0.128],
        [0.0205, 0.15],
        [0.0225, 0.176],
        [0.028, 0.206],
        [0.03, 0.228],
        [0, 0.23],
      ],
      [0, 0, 0],
      INK,
      { finish: SATIN },
    );
    kit.turned(
      [
        [0.0305, 0.224],
        [0.032, 0.23],
        [0.0285, 0.241],
        [0.013, 0.247],
        [0, 0.248],
      ],
      [0, 0, 0],
      paint,
    );
    // A ball crowns it, where the thumb can lie against it.
    kit.turned(
      [
        [0.0135, 0.24],
        [0.0185, 0.243],
        [0.0185, 0.25],
        [0.0135, 0.254],
      ],
      [0, 0, 0],
      SILVER,
      { finish: CHROME },
    );
    crown(kit, kind, s);
    // Most grips stand up, and the hand lies round them on its side with the knob in its crook.
    // The wooden bar is held from above.
    const across = kind === 'bulldozer',
      elbow: Vec = across
        ? [-s * (s < 0 ? 0.1 : 0.07), s < 0 ? -0.06 : -0.1, -0.2]
        : [s * (s < 0 ? 0.15 : 0.12), s < 0 ? -0.06 : -0.1, -0.17],
      grasp: Vec = across ? [0, BAR, 0] : [0, s < 0 ? 0.204 : 0.194, -0.002];
    hold(kit, grasp, across ? s * -0.08 : s * (s < 0 ? 1.1 : 1.28), {
      elbow,
      grip: across ? 0.0185 : 0.022,
      thumb: across ? -s : s,
      hooked: s > 0,
      sleeve: SLEEVES[kind],
      canvas: CANVAS[kind],
      feathers: PLUMAGE[kind],
      guard: INK,
    });
    lever.position.set(...seen(0.5 - s * 0.128, 1.06, 0.6));
    lever.rotation.order = 'YXZ';
    const own = marks([0, grasp[1] - 0.008, -0.03], elbow);
    lever.add(kit.build(), ...own);
    arms.push(...own);
    root.add(lever);
    return { lever, s };
  });
  return {
    root,
    arms,
    move: ({ steer, throttle }) => {
      for (const { lever, s } of levers) {
        // A turn pushes one ahead and pulls the other back.
        const push = Math.max(-1, Math.min(1, throttle * 0.7 + steer * s * 0.75));
        lever.rotation.set(0.16 + push * 0.24, 0, s * 0.1);
      }
    },
  };
}

export const buildControls = (kind: VehicleKind, paint: string): Controls =>
  kind === 'excavator' || kind === 'crane' || kind === 'bulldozer'
    ? trackLevers(kind, paint)
    : steeringWheel(kind, paint);

/** A slot plate with a lever in it, its knob pushed most of the way up. */
function quadrant(kit: CockpitKit, knob: string, marks: string[]) {
  kit.block([0.062, 0.098, 0.014], [0, 0, 0.006], SILVER, { finish: STEEL }, 0.006);
  kit.block([0.011, 0.078, 0.012], [-0.008, 0, 0.0005], NIGHT, { finish: RUBBER }, 0.005);
  marks.forEach((hue, i) =>
    kit.block(
      [0.015, 0.0075, 0.004],
      [0.0145, 0.03 - (i * 0.06) / (marks.length - 1), -0.001],
      hue,
      {
        finish: LAMP,
      },
    ),
  );
  kit.bar([-0.008, -0.004, 0.004], [-0.008, 0.026, -0.05], 0.0048, SILVER, CHROME);
  kit.ball(0.0165, [-0.008, 0.03, -0.056], knob);
}

/** Water, milk or air in a glass tube, between two brass caps. */
function tube(kit: CockpitKit, x: number, hue: string, full: number) {
  kit.block([0.03, 0.108, 0.01], [x, 0, 0.012], INK, { finish: SATIN }, 0.004);
  kit.bar([x, -0.044, -0.002], [x, -0.044 + 0.088 * full, -0.002], 0.0082, hue, LAMP);
  kit.bar([x, -0.044, -0.001], [x, 0.044, -0.001], 0.0074, '#dff2f4', CHROME);
  for (const y of [-0.047, 0.047])
    kit.bar([x, y - 0.007, -0.002], [x, y + 0.007, -0.002], 0.0125, GOLD, STEEL);
  for (let i = 0; i < 5; i++)
    kit.block([0.007, 0.0022, 0.003], [x - 0.013, -0.03 + i * 0.015, 0.0065], CREAM);
}

/** The one instrument that no other crew has. It faces the driver and is a hand wide. */
export function buildSignature(kit: CockpitKit, kind: VehicleKind, paint: string) {
  if (kind === 'harvester') quadrant(kit, RED, ['#57dba0', '#ffc53d', '#f2553c']);
  else if (kind === 'baler') {
    // A counter for bales, wheel by wheel, under a spool of twine.
    kit.block([0.092, 0.044, 0.02], [0, -0.024, 0.008], INK, { finish: SATIN }, 0.007);
    for (let i = 0; i < 3; i++) {
      kit.bar(
        [-0.038 + i * 0.026, -0.024, 0.006],
        [-0.014 + i * 0.026, -0.024, 0.006],
        0.0175,
        CREAM,
      );
      kit.block([0.004, 0.017, 0.002], [-0.026 + i * 0.026, -0.024, -0.0125], NIGHT);
      if (i) kit.block([0.012, 0.0036, 0.002], [-0.026 + i * 0.026, -0.0165, -0.0122], NIGHT);
    }
    kit.bar([-0.036, 0.026, 0.004], [0.036, 0.026, 0.004], 0.02, '#e9a54a', RUBBER);
    for (let i = 0; i < 7; i++)
      kit.at([-0.024 + i * 0.008, 0.026, 0.004], [0, Math.PI / 2, 0], () =>
        kit.ring(0.0202, 0.0032, [0, 0, 0], i % 2 ? '#f4bd63' : '#d98f36', { finish: RUBBER }),
      );
    for (const s of [-1, 1])
      kit.bar([s * 0.034, 0.026, 0.004], [s * 0.041, 0.026, 0.004], 0.027, paint);
  } else if (kind === 'sprayer') {
    tube(kit, 0.026, '#58d66a', 0.72);
    // The valve beside the tube: a small red handwheel.
    kit.bar([-0.022, 0, 0.02], [-0.022, 0, -0.024], 0.0055, SILVER, CHROME);
    kit.ring(0.026, 0.0058, [-0.022, 0, -0.024], RED);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.4;
      kit.bar(
        [-0.022, 0, -0.024],
        [-0.022 + Math.cos(a) * 0.025, Math.sin(a) * 0.025, -0.024],
        0.0034,
        RED,
        undefined,
        0.0034,
        8,
      );
    }
    kit.ball(0.0075, [-0.022, 0, -0.027], SILVER, { finish: CHROME });
  } else if (kind === 'blower') {
    // The throttle of something that flew once: a slotted brass arc and two T handles.
    kit.block([0.094, 0.096, 0.012], [0, 0, 0.01], INK, { finish: SATIN }, 0.005);
    for (const [s, y] of [
      [-1, 0.028],
      [1, 0.012],
    ]) {
      const x = s * 0.021;
      kit.block([0.0095, 0.08, 0.006], [x, 0, 0.003], NIGHT, { finish: RUBBER }, 0.002);
      kit.block([0.0145, 0.086, 0.004], [x, 0, 0.0045], GOLD, { finish: STEEL }, 0.002);
      kit.bar([x, y - 0.02, 0.004], [x, y, -0.044], 0.0042, SILVER, CHROME);
      kit.bar([x - 0.019, y, -0.047], [x + 0.019, y, -0.047], 0.0098, s < 0 ? CREAM : RED);
    }
  } else if (kind === 'excavator') {
    // A ball in a bent glass tells whether it stands level.
    kit.block([0.104, 0.05, 0.016], [0, 0.012, 0.009], paint, {}, 0.007);
    kit.block([0.09, 0.03, 0.008], [0, 0.012, 0.0005], NIGHT, { finish: SATIN }, 0.003);
    kit.pipe(
      [
        [-0.038, 0.019, -0.004],
        [0, 0.007, -0.004],
        [0.038, 0.019, -0.004],
      ],
      0.0082,
      '#cfe6c2',
      CHROME,
    );
    kit.ball(0.0092, [0.006, 0.0078, -0.007], NIGHT, { finish: CHROME });
    for (const x of [-0.013, 0.013]) kit.block([0.0024, 0.024, 0.004], [x, 0.011, -0.0115], RED);
    for (let i = 0; i < 3; i++)
      kit.ball(0.009, [-0.03 + i * 0.03, -0.034, 0.002], ['#57dba0', '#ffc53d', '#f2553c'][i], {
        finish: LAMP,
      });
  } else if (kind === 'crane') {
    // How much of its strength the load takes, lamp by lamp.
    kit.block([0.108, 0.084, 0.016], [0, 0, 0.01], INK, { finish: SATIN }, 0.007);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.93 - i * 0.1433);
      kit.at([-Math.cos(a) * 0.041, Math.sin(a) * 0.041 - 0.018, 0.0005], [0, 0, a - 1.571], () =>
        kit.block(
          [0.012, 0.0165, 0.006],
          [0, 0, 0],
          i > 5 ? '#6d3a34' : i > 3 ? '#ffc53d' : '#57dba0',
          { finish: i > 5 ? SATIN : LAMP },
          0.002,
        ),
      );
    }
    kit.bar([0, -0.02, -0.003], [-0.012, 0.008, -0.003], 0.0026, CREAM, SATIN, 0.0014, 8);
    kit.ball(0.0085, [0, -0.02, -0.002], SILVER, { finish: CHROME });
  } else if (kind === 'bulldozer') quadrant(kit, '#ffd23f', [CREAM, CREAM, CREAM, CREAM]);
  else {
    tube(kit, 0.028, '#5fc6ea', 0.6);
    // The drum's speed: a fat knob with a pointer.
    kit.turned(
      [
        [0, 0.02],
        [0.034, 0.02],
        [0.034, 0.012],
        [0.025, 0.008],
        [0.0225, -0.018],
        [0.018, -0.022],
        [0, -0.022],
      ],
      [-0.02, 0, 0],
      INK,
      { rot: [Math.PI / 2, 0, 0], finish: SATIN },
      12,
    );
    kit.block([0.006, 0.026, 0.004], [-0.02, 0.006, -0.022], CREAM, { rot: [0, 0, 0] });
  }
}
