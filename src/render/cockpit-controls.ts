import { Euler, Group, Matrix4, Quaternion, Vector3 } from 'three';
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
  NIGHT,
  RED,
  RUBBER,
  SATIN,
  seen,
  SILVER,
  STEEL,
} from './cockpit-kit';
import type { Vec } from './vehicle-parts';

// What the driver holds. Wheels steer with a wheel, tracks with two levers, and either way it
// is a duck that does it. Built in the view frame: x to the left, y up, z ahead.

const DOWN = '#f2a200',
  FEATHER = '#ffb400',
  TIP = '#ff9300',
  SHINGLES = ['#ffd034', '#ffb90a', '#ffa200'],
  /** Feathers are neither lacquer nor padding, and the roof keeps the sun off them. */
  PLUMAGE: Finish = [0.7, 0, 0.09],
  CLOTH: Finish = [0.92, 0, 0.03];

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
  move: (hold: Hold) => void;
}

/**
 * A wing around a grip at the origin: the grip runs along x, the arm comes from `elbow` and the
 * feathers close over the far side. The thumb, if it has one, lies along the grip on that side.
 */
function wing(kit: CockpitKit, elbow: Vec, [cloth, cuff, band]: Sleeve, thumb = 0) {
  const wrist = new Vector3(0, -0.014, -0.034),
    arm = new Vector3(...elbow).sub(wrist),
    along = arm.clone().normalize();
  kit.bar(wrist.toArray(), elbow, 0.03, DOWN, PLUMAGE, 0.05, 20);
  kit.ball(0.037, [0, 0.0, -0.026], DOWN, { finish: PLUMAGE }, [1.14, 0.86, 0.72]);
  // Coverts lie over the arm like shingles, the lower ones tucked under the upper.
  const facing = new Vector3(0, 0, -1).addScaledVector(along, along.z).normalize(),
    across = new Vector3().crossVectors(along, facing);
  for (let row = 0; row < 3; row++)
    for (let i = -2; i <= 2; i++) {
      const t = 0.04 + (row + (i % 2 ? 0.5 : 0)) * 0.085,
        thick = 0.031 + 0.022 * t,
        a = i * 0.62;
      const out = facing.clone().multiplyScalar(Math.cos(a)).addScaledVector(across, Math.sin(a));
      const at = wrist
        .clone()
        .addScaledVector(arm, t)
        .addScaledVector(out, thick * 0.93);
      const turn = new Euler().setFromRotationMatrix(
        new Matrix4().makeBasis(
          new Vector3().crossVectors(along, out),
          along.clone().addScaledVector(out, 0.42).normalize(),
          out,
        ),
      );
      kit.ball(
        0.027,
        at.toArray(),
        SHINGLES[(row * 2 + Math.abs(i)) % 3],
        { rot: [turn.x, turn.y, turn.z], finish: PLUMAGE },
        [0.72, 1.3, 0.24],
      );
    }
  if (thumb) {
    // It comes round the near side of the grip and shuts the hand.
    kit.ball(
      0.0175,
      [thumb * 0.043, -0.006, -0.024],
      FEATHER,
      { rot: [0, thumb * 0.34, thumb * 0.42], finish: PLUMAGE },
      [1.75, 0.86, 0.86],
    );
    kit.ball(
      0.0145,
      [thumb * 0.066, 0.007, -0.021],
      TIP,
      { rot: [0, thumb * -0.3, thumb * 0.5], finish: PLUMAGE },
      [1.35, 0.84, 0.84],
    );
  }
  // The sleeve is rolled up to the elbow and falls into folds behind the cuff.
  const long = arm.length(),
    upright = new Euler().setFromQuaternion(
      new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along),
    );
  const worn = { rot: [upright.x, upright.y, upright.z] as Vec, finish: CLOTH };
  const start = wrist.clone().addScaledVector(arm, 0.16).toArray();
  const folds: [number, number][] = [[0.036, 0.004]];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    folds.push([0.05 + 0.022 * t + 0.0026 * Math.sin(i * 1.9), 0.004 + t * long * 0.84]);
  }
  kit.turned(folds, start, cloth, worn);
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
      start,
      hue,
      worn,
    );
  turned(-0.004, 0.0585, 0.034, cuff);
  turned(0.054, 0.0575, 0.017, band);
  for (const [i, long] of [
    [-1, 0.9],
    [0, 1.1],
    [1, 1],
  ] as const) {
    const x = i * 0.027;
    // Two joints: along the back of the grip, then down behind it.
    kit.ball(
      0.0165,
      [x, 0.021, -0.012],
      i ? FEATHER : TIP,
      { rot: [0.75, i * 0.12, 0], finish: PLUMAGE },
      [0.88, 0.74, 1.8 * long],
    );
    kit.ball(
      0.0145,
      [x * 1.06, 0.023, 0.017],
      i ? FEATHER : TIP,
      { rot: [-0.62, i * 0.12, 0], finish: PLUMAGE },
      [0.86, 0.72, 1.5 * long],
    );
  }
}
/** The wing at a grip that is turned by `lean` around z; its elbow is given in the outer frame. */
function hold(kit: CockpitKit, at: Vec, lean: number, elbow: Vec, sleeve: Sleeve, thumb = 0) {
  const local = new Vector3(...elbow)
    .sub(new Vector3(...at))
    .applyAxisAngle(new Vector3(0, 0, 1), -lean);
  kit.at(at, [0, 0, lean], () => wing(kit, local.toArray(), sleeve, thumb));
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
    const from = Math.PI / 2 + s * 0.8 - 0.42;
    kit.ring(RIM, 0.0182, [0, 0, 0], '#4b3426', { rot: [0, 0, from], finish: SATIN }, 0.84);
    for (const a of [from, from + 0.84])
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
  for (const s of [-1, 1])
    hold(
      kit,
      [-s * Math.sin(0.86) * RIM, Math.cos(0.86) * RIM, 0],
      s * 0.86,
      [-s * 0.34, -0.16, -0.2],
      SLEEVES[kind],
      s,
    );
  const wheel = new Group(),
    turn = new Group();
  wheel.position.set(...HUB);
  wheel.rotation.x = LEAN;
  turn.add(kit.build());
  wheel.add(turn);
  root.add(wheel);
  return { root, move: ({ steer }) => void (turn.rotation.z = steer * 0.62) };
}

/** Two levers in rubber boots, one for each track, with a thumb button on top. */
function trackLevers(kind: VehicleKind, paint: string): Controls {
  const root = new Group();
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
    kit.turned(
      [
        [0.0125, 0.244],
        [0.0125, 0.2535],
        [0.009, 0.257],
        [0, 0.2575],
      ],
      [0, 0, 0],
      s < 0 ? RED : '#57dba0',
      { finish: LAMP },
    );
    // The grip stands up, so the wing lies on its side around it.
    hold(kit, [0, 0.168, -0.002], s * 1.2, [s * 0.13, -0.13, -0.17], SLEEVES[kind]);
    lever.position.set(...seen(0.5 - s * 0.128, 1.06, 0.6));
    lever.rotation.order = 'YXZ';
    lever.add(kit.build());
    root.add(lever);
    return { lever, s };
  });
  return {
    root,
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
