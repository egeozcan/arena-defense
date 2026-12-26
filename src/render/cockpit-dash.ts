import {
  Color,
  CustomBlending,
  Group,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
} from 'three';
import type { VehicleKind } from '../sim/data';
import { CAB_DEPTH } from './cab-depth';
import {
  CHROME,
  CockpitKit,
  CREAM,
  type Finish,
  GLOSS,
  GOLD,
  GREY,
  INK,
  LAMP,
  LEATHER,
  cabinSun,
  type Decal,
  NIGHT,
  RUBBER,
  SATIN,
  seen,
  SILVER,
  STEEL,
} from './cockpit-kit';
import { buildSignature } from './cockpit-controls';
import { SURROUND, surroundUniforms } from './Surroundings';
import { buildHeader, buildPosts, workLamp } from './cockpit-trim';
import { UPGRADE_COLORS, type VehicleUpgrades } from './vehicle-appearance';
import type { Vec } from './vehicle-parts';

/** Turns what is built inside toward the driver's eye. */
export function facing(kit: CockpitKit, p: Vec, build: () => void) {
  const far = Math.hypot(...p);
  kit.at(p, [0, Math.atan2(p[0], p[2]), 0], () =>
    kit.at([0, 0, 0], [-Math.asin(p[1] / far), 0, 0], build),
  );
}

/** Printed faces are lit a little from behind, and have no grain. */
const PRINT: Finish = [0.6, 0, 0.14];
/** Every crew chose its own leather. */
const PADDING: Record<VehicleKind, string> = {
  harvester: '#4a3228',
  sprayer: '#22443d',
  baler: '#3a2f4f',
  blower: '#1f4358',
  excavator: '#33383f',
  crane: '#4b3a2c',
  bulldozer: '#3d3f38',
  mixer: '#234a52',
};

/** Dashboards come from four makers, and each has a way with instruments. */
type Maker = 'saddler' | 'foundry' | 'coachworks' | 'boilermaker';
const MAKERS: Record<VehicleKind, Maker> = {
  harvester: 'saddler',
  baler: 'saddler',
  excavator: 'foundry',
  crane: 'foundry',
  bulldozer: 'boilermaker',
  sprayer: 'coachworks',
  blower: 'coachworks',
  mixer: 'coachworks',
};

interface Dial {
  at: Vec;
  r: number;
}
interface Layout {
  speed: Dial;
  tool: Dial;
  /** The instrument that no other crew has. */
  own: Dial;
  vent: Vec;
  caution: Vec;
  label: Vec;
}
/**
 * Each maker has an idea of his own of where things belong. All of it stands clear of the padding,
 * so that nothing cuts into a rim.
 */
const LAYOUTS: Record<Maker, Layout> = {
  // Evenly to both sides, like the handles of a sideboard.
  saddler: {
    speed: { at: seen(0.226, 0.884, 0.58), r: 0.049 },
    tool: { at: seen(0.774, 0.884, 0.58), r: 0.049 },
    own: { at: seen(0.648, 0.885, 0.69), r: 1 },
    vent: seen(0.354, 0.885, 0.7),
    caution: seen(0.075, 0.905, 0.56),
    label: seen(0.925, 0.905, 0.56),
  },
  // Two boxes bolted side by side, as in a switch room, and a large device facing them.
  foundry: {
    speed: { at: seen(0.258, 0.888, 0.58), r: 0.0425 },
    tool: { at: seen(0.112, 0.893, 0.57), r: 0.0425 },
    own: { at: seen(0.748, 0.89, 0.6), r: 1.5 },
    vent: seen(0.656, 0.885, 0.72),
    caution: seen(0.905, 0.862, 0.57),
    label: seen(0.905, 0.955, 0.555),
  },
  // One huge gauge that shouts, and a small one that keeps it company.
  boilermaker: {
    speed: { at: seen(0.222, 0.872, 0.58), r: 0.062 },
    tool: { at: seen(0.806, 0.898, 0.575), r: 0.038 },
    own: { at: seen(0.7, 0.888, 0.62), r: 1.25 },
    vent: seen(0.354, 0.9, 0.74),
    caution: seen(0.06, 0.93, 0.56),
    label: seen(0.93, 0.905, 0.56),
  },
  // The large dial for the road, the small one for the rest.
  coachworks: {
    speed: { at: seen(0.232, 0.88, 0.58), r: 0.054 },
    tool: { at: seen(0.782, 0.89, 0.58), r: 0.043 },
    own: { at: seen(0.66, 0.885, 0.66), r: 1.15 },
    vent: seen(0.354, 0.885, 0.7),
    caution: seen(0.07, 0.905, 0.56),
    label: seen(0.925, 0.905, 0.56),
  },
};
/** The two dials with a needle: speed, and how hard the tool works. */
export const dials = (kind: VehicleKind) => {
  const { speed, tool } = LAYOUTS[MAKERS[kind]];
  return [speed, tool];
};

type Housing = (kit: CockpitKit, r: number, paint: string, kind: VehicleKind, side: number) => void;
const HOUSINGS: Record<Maker, Housing> = {
  /** A binnacle under a stuffed leather hood, with a small gauge let into its shoulder. */
  saddler(kit, r, paint, kind, side) {
    kit.turned(
      [
        [0, 0.12],
        [r * 1.1, 0.12],
        [r * 1.5, 0.05],
        [r * 1.56, -0.014],
        [r * 1.46, -0.036],
        [r * 1.13, -0.03],
        [r * 1.06, 0.004],
        [0, 0.01],
      ],
      [0, 0, 0],
      INK,
      { rot: [Math.PI / 2, 0, 0], finish: SATIN },
      40,
    );
    kit.ring(
      r * 1.62,
      0.0165,
      [0, 0.004, -0.026],
      PADDING[kind],
      { rot: [0, 0, -0.3], finish: LEATHER },
      Math.PI + 0.6,
    );
    kit.ring(r * 1.45, 0.0052, [0, 0, -0.037], paint, { rot: [0, 0, -0.2] }, Math.PI + 0.4);
    // Two seams run round the hood on either side of its crown.
    for (const [out, ahead] of [
      [1.55, -0.0418],
      [1.75, -0.0392],
    ])
      for (let i = 0; i < 26; i++) {
        const at = (n: number): Vec => {
          const a = -0.24 + (n / 26) * (Math.PI + 0.48);
          return [Math.cos(a) * r * out, Math.sin(a) * r * out + 0.004, ahead];
        };
        kit.bar(at(i), at(i + 0.58), 0.0015, CREAM, SATIN, 0.0015, 6);
      }
    kit.at([side * r * 1.72, -r * 1.08, -0.02], [0, 0, 0], () => {
      const small = r * 0.42;
      kit.turned(
        [
          [0, 0.06],
          [small * 1.3, 0.06],
          [small * 1.36, -0.004],
          [small * 1.1, -0.01],
          [small, 0.002],
          [0, 0.004],
        ],
        [0, 0, 0],
        INK,
        { rot: [Math.PI / 2, 0, 0], finish: SATIN },
        28,
      );
      kit.disc('gauge', small, [0, 0, 0], { finish: PRINT });
      kit.ring(small * 1.16, 0.0036, [0, 0, -0.008], SILVER, { finish: CHROME });
    });
  },
  /** A box cast in one piece and bolted down, with a lid that keeps falling stones off the glass. */
  foundry(kit, r, paint) {
    const [w, h] = [r * 3.3, r * 3.5];
    kit.block([w, h, 0.09], [0, -r * 0.2, 0.056], paint, {}, 0.022);
    kit.block([w * 0.86, h * 0.86, 0.03], [0, -r * 0.2, 0.0195], NIGHT, { finish: SATIN }, 0.012);
    kit.block(
      [w * 1.06, 0.017, 0.1],
      [0, h * 0.5 - r * 0.13, 0.012],
      INK,
      { rot: [-0.16, 0, 0], finish: RUBBER },
      0.007,
    );
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        kit.turned(
          [
            [0, 0.006],
            [0.0098, 0.006],
            [0.0092, -0.003],
            [0.006, -0.0055],
            [0, -0.0055],
          ],
          [x * w * 0.36, y * h * 0.36 - r * 0.2, -0.004],
          SILVER,
          { rot: [Math.PI / 2, 0.3 * x, 0], finish: STEEL },
          6,
        );
    kit.turned(
      [
        [0, 0.02],
        [r * 1.3, 0.02],
        [r * 1.3, -0.012],
        [r * 1.2, -0.02],
        [r * 1.06, 0.002],
        [0, 0.003],
      ],
      [0, 0, 0],
      INK,
      { rot: [Math.PI / 2, 0, 0], finish: SATIN },
      36,
    );
  },
  /** A pressure gauge: cast iron and brass on a pipe, with a collar of bolts all around it. */
  boilermaker(kit, r, paint) {
    kit.turned(
      [
        [0, 0.09],
        [r * 1.5, 0.09],
        [r * 1.62, 0.076],
        [r * 1.62, 0.012],
        [r * 1.55, -0.002],
        [r * 1.36, -0.006],
        [r * 1.3, -0.022],
        [r * 1.13, -0.03],
        [r * 1.06, 0.004],
        [0, 0.01],
      ],
      [0, 0, 0],
      '#39434b',
      { rot: [Math.PI / 2, 0, 0], finish: SATIN },
      44,
    );
    kit.ring(r * 1.3, 0.0085, [0, 0, -0.02], GOLD, { finish: STEEL });
    kit.ring(r * 1.63, 0.0062, [0, 0, 0.03], paint);
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) / 10) * Math.PI * 2;
      kit.turned(
        [
          [0, 0.006],
          [0.0072, 0.006],
          [0.0066, -0.004],
          [0, -0.006],
        ],
        [Math.cos(a) * r * 1.46, Math.sin(a) * r * 1.46, -0.006],
        GOLD,
        { rot: [Math.PI / 2, i, 0], finish: STEEL },
        6,
      );
    }
    // The pipe that brings the pressure, with a nut where it goes in.
    kit.bar([0, -r * 1.5, 0.04], [0, -r * 3.4, 0.05], 0.013, GOLD, STEEL);
    kit.bar([0, -r * 1.56, 0.04], [0, -r * 1.86, 0.04], 0.021, GOLD, STEEL, 0.021, 6);
  },
  /** A polished bullet on a stalk, as they were made for the first automobiles. */
  coachworks(kit, r, paint) {
    kit.turned(
      [
        [0, 0.21],
        [r * 0.42, 0.19],
        [r * 0.9, 0.13],
        [r * 1.24, 0.06],
        [r * 1.34, 0.004],
        [r * 1.3, -0.026],
        [r * 1.13, -0.032],
        [r * 1.06, 0.004],
        [0, 0.01],
      ],
      [0, 0, 0],
      paint,
      { rot: [Math.PI / 2, 0, 0] },
      44,
    );
    kit.ring(r * 1.35, 0.006, [0, 0, 0.004], SILVER, { finish: CHROME });
    kit.bar([0, -r * 1.1, 0.05], [0, -r * 2.6, 0.075], 0.02, SILVER, CHROME, 0.03);
    // A fin along its back, for speed.
    kit.block([0.007, 0.016, 0.1], [0, r * 1.3, 0.034], SILVER, { finish: CHROME }, 0.003);
  },
};

function pod(
  kit: CockpitKit,
  { at, r }: Dial,
  face: 'dial' | 'gauge',
  paint: string,
  kind: VehicleKind,
) {
  facing(kit, at, () => {
    HOUSINGS[MAKERS[kind]](kit, r, paint, kind, face === 'dial' ? -1 : 1);
    kit.ring(r * 1.12, 0.0072, [0, 0, -0.03], SILVER, { finish: CHROME });
    kit.disc(face, r * 1.055, [0, 0, 0.001], { finish: PRINT });
  });
}

type Roll = (points: [number, number][], hue: string, grow?: number) => Vec[][];
/** Two seams of thick thread along the padding. */
function stitches(kit: CockpitKit, roll: Roll) {
  for (const [ahead, y, hue] of [
    [0.798, -0.4655, CREAM],
    [0.735, -0.478, '#4d6a80'],
  ] as const) {
    const seam = roll([[ahead, y + 0.001]], hue).map((row) => row[0]);
    for (let i = 0; i < seam.length - 1; i++)
      for (const t of [0.08, 0.42, 0.75]) {
        const at = (u: number) =>
          seam[i].map((v, k) => v + (seam[i + 1][k] - v) * u) as unknown as Vec;
        kit.bar(at(t), at(t + 0.2), 0.0021, hue, SATIN, 0.0021, 6);
      }
  }
}
/** What holds the top down where nothing is sewn: ribs of rubber, or strips of chrome. */
function trims(kit: CockpitKit, roll: Roll, maker: Maker) {
  const chrome = maker === 'coachworks';
  for (const [ahead, y] of chrome
    ? ([
        [0.7, -0.4885],
        [0.672, -0.5045],
      ] as const)
    : ([
        [0.8, -0.4595],
        [0.765, -0.4595],
        [0.73, -0.4595],
        [0.695, -0.4635],
      ] as const)) {
    const strip = roll([[ahead, y]], INK).map((row) => row[0]);
    kit.pipe(
      strip.filter((_, i) => i % 2 === 0),
      chrome ? 0.0034 : 0.0062,
      chrome ? SILVER : NIGHT,
      chrome ? CHROME : RUBBER,
    );
  }
}
/** A pressed plate on a bed of rubber, a screw in every corner, none of them turned like another. */
function riveted(kit: CockpitKit, print: Decal, wide: number, high: number, lean: number) {
  kit.at([0, 0, 0], [0, 0, lean], () => {
    const [x, y] = [wide / 2 + 0.0065, high / 2 + 0.0065];
    kit.block(
      [x * 2 + 0.012, y * 2 + 0.012, 0.014],
      [0, 0, 0.0085],
      NIGHT,
      { finish: RUBBER },
      0.006,
    );
    kit.block([x * 2, y * 2, 0.009], [0, 0, 0.0005], SILVER, { finish: STEEL }, 0.004);
    kit.decal(print, wide, high, [0, 0, -0.0044]);
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      kit.at([u * (x - 0.0035), v * (y - 0.0035), -0.0045], [0, 0, u * 0.7 + v * 1.9], () => {
        kit.ball(0.0034, [0, 0, 0], SILVER, { finish: CHROME }, [1, 1, 0.5]);
        kit.block([0.0052, 0.0009, 0.001], [0, 0, -0.0015], NIGHT, { finish: RUBBER });
      });
  });
}
/** A round nozzle for cool air, its slats turned to the driver. */
function nozzle(kit: CockpitKit, p: Vec) {
  facing(kit, p, () => {
    const r = 0.036;
    kit.turned(
      [
        [0, 0.05],
        [r * 1.2, 0.05],
        [r * 1.3, 0.004],
        [r * 1.16, -0.006],
        [r, 0.002],
        [r * 0.96, 0.02],
        [0, 0.022],
      ],
      [0, 0, 0],
      INK,
      { rot: [Math.PI / 2, 0, 0], finish: SATIN },
      28,
    );
    kit.ring(r * 1.17, 0.0036, [0, 0, -0.005], SILVER, { finish: CHROME });
    for (let i = -2; i <= 2; i++) {
      const y = i * r * 0.37,
        half = Math.sqrt(r * r - y * y) * 0.95;
      kit.block([half * 2, 0.0032, 0.016], [0, y, 0.004], GREY, {
        rot: [0.5, 0, 0],
        finish: SATIN,
      });
    }
    kit.ball(0.006, [0, 0, -0.005], GOLD);
  });
}
/** The panel in the middle: number plate, warning lamps and a row of switches under guards. */
function console(kit: CockpitKit, paint: string) {
  // Behind the centre panel of the interface, but there for whoever looks down.
  facing(kit, seen(0.5, 0.955, 0.64), () => {
    kit.block([0.45, 0.138, 0.05], [0, 0, 0.036], paint, {}, 0.024);
    kit.block([0.43, 0.12, 0.05], [0, 0, 0.0325], NIGHT, { finish: SATIN }, 0.02);
    kit.block([0.158, 0.084, 0.016], [0, 0.004, 0.006], SILVER, { finish: STEEL }, 0.007);
    kit.decal('badge', 0.146, 0.073, [0, 0.004, -0.0025], { finish: PRINT });
    for (const s of [-1, 1]) {
      ['#f2553c', '#ffc53d', '#57dba0', '#4fc6ff'].forEach((hue, i) => {
        const x = s * (0.101 + i * 0.029);
        kit.turned(
          [
            [0, 0.006],
            [0.0105, 0.006],
            [0.0105, 0],
            [0.008, -0.004],
            [0, -0.0055],
          ],
          [x, 0.034, 0.0065],
          (i + (s > 0 ? 1 : 0)) % 3 ? hue : '#46596a',
          { rot: [Math.PI / 2, 0, 0], finish: (i + (s > 0 ? 1 : 0)) % 3 ? LAMP : SATIN },
          16,
        );
        kit.ring(0.0112, 0.0022, [x, 0.034, 0.004], SILVER, { finish: CHROME });
        // Bat switches, some up and some down.
        const tilt = (i * 2 + (s > 0 ? 1 : 0)) % 3 ? 0.5 : -0.5;
        kit.block([0.021, 0.034, 0.008], [x, -0.016, 0.006], GREY, { finish: STEEL }, 0.003);
        kit.bar(
          [x, -0.016, 0.004],
          [x, -0.016 + Math.sin(tilt) * 0.022, -0.017],
          0.0028,
          SILVER,
          CHROME,
          0.0046,
          10,
        );
      });
    }
    for (const x of [-0.206, 0.206])
      for (const y of [-0.048, 0.048])
        kit.turned(
          [
            [0, 0.004],
            [0.0058, 0.004],
            [0.005, -0.002],
            [0, -0.003],
          ],
          [x, y, 0.006],
          SILVER,
          { rot: [Math.PI / 2, 0, 0], finish: CHROME },
          6,
        );
  });
}

/** The top of the dash from the windscreen to the knees: distance ahead and height. */
const SECTIONS: Record<Maker, [number, number][]> = {
  saddler: [
    [0.875, -0.86],
    [0.872, -0.55],
    [0.86, -0.497],
    [0.828, -0.471],
    [0.785, -0.466],
    [0.72, -0.483],
    [0.63, -0.532],
    [0.54, -0.608],
    [0.47, -0.7],
    [0.43, -0.84],
  ],
  foundry: [
    [0.875, -0.86],
    [0.874, -0.5],
    [0.866, -0.474],
    [0.846, -0.464],
    [0.68, -0.465],
    [0.655, -0.474],
    [0.638, -0.494],
    [0.56, -0.64],
    [0.5, -0.76],
    [0.47, -0.86],
  ],
  boilermaker: [
    [0.875, -0.86],
    [0.874, -0.52],
    [0.868, -0.486],
    [0.85, -0.47],
    [0.79, -0.466],
    [0.74, -0.476],
    [0.71, -0.51],
    [0.68, -0.58],
    [0.62, -0.72],
    [0.58, -0.86],
  ],
  coachworks: [
    [0.875, -0.86],
    [0.872, -0.54],
    [0.862, -0.494],
    [0.834, -0.472],
    [0.77, -0.468],
    [0.7, -0.492],
    [0.64, -0.55],
    [0.6, -0.63],
    [0.575, -0.74],
    [0.56, -0.86],
  ],
};

/** Tells the light what stands on the dash. */
function standing(kind: VehicleKind) {
  const wide = MAKERS[kind] === 'foundry' ? 1.45 : 1.62,
    { speed, tool, own, vent, caution, label } = LAYOUTS[MAKERS[kind]],
    beside = ([x, y, z]: Vec, by: number): Vec => [x + by, y, z];
  const stands: [Vec, number][] = [
    [speed.at, speed.r * wide],
    [tool.at, tool.r * wide],
    [vent, 0.05],
    [own.at, 0.04 * own.r],
    [beside(caution, 0.024), 0.036],
    [beside(caution, -0.024), 0.036],
    [beside(label, 0.03), 0.028],
    [beside(label, -0.03), 0.028],
  ];
  stands.forEach(([p, r], i) => cabinSun.uStands.value[i].set(p[0], p[1], p[2] + r * 0.35, r));
}

/** Dash, gauges, posts and mirrors. Built in the view frame; the eye is the origin. */
export function buildDash(kind: VehicleKind, paint: string, tiers: VehicleUpgrades) {
  const kit = new CockpitKit(kind);
  // The padded top: one long roll, bowed away from the driver in the middle.
  const maker = MAKERS[kind],
    section = SECTIONS[maker],
    { speed, tool, own, vent, caution, label } = LAYOUTS[maker];
  const roll: Roll = (points, _hue, grow = 0) => {
    const rows: Vec[][] = [];
    for (let i = 0; i <= 32; i++) {
      const u = (i / 32) * 2 - 1;
      // Lower between the gauges, so the tool shows above the panels of the interface.
      const crest = 0.028 * Math.cos(u * Math.PI * 1.9) * (1 - Math.abs(u)) - 0.012;
      rows.push(points.map(([d, y]): Vec => [u * 1.36, y - crest + grow, d - 0.24 * u * u]));
    }
    return rows;
  };
  kit.shade = [-0.78, -0.47, 0.5];
  // A coachbuilder paints his dashboards, the others cover them.
  const painted = maker === 'coachworks';
  kit.skin(
    roll(section, INK),
    painted ? paint : PADDING[kind],
    painted ? undefined : LEATHER,
    true,
  );
  kit.shade = null;
  kit.skin(
    roll(
      [
        [0.884, -0.6],
        [0.892, -0.535],
        [0.884, -0.497],
        [0.862, -0.478],
        [0.842, -0.474],
        [0.832, -0.482],
      ],
      paint,
    ),
    paint,
    undefined,
    true,
  );
  const piping = roll([[0.829, -0.468]], CREAM).map((row) => row[0]);
  kit.pipe(
    piping.filter((_, i) => i % 2 === 0),
    0.0065,
    maker === 'saddler' ? CREAM : SILVER,
    maker === 'saddler' ? SATIN : CHROME,
  );
  pod(kit, speed, 'dial', paint, kind);
  pod(kit, tool, 'gauge', paint, kind);
  // A lamp per upgrade path under the gauge of the tool, in its colour: dark glass until the first tier.
  facing(kit, tool.at, () => {
    (['attack', 'speed', 'traction', 'unique'] as const).forEach((path, i) => {
      const a = -Math.PI / 2 + (i - 1.5) * 0.33,
        r = Math.max(tool.r * (maker === 'foundry' ? 1.55 : 1.9), 0.066);
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
      kit.turned(
        [
          [0, 0.03],
          [0.015, 0.03],
          [0.0165, -0.01],
          [0.0148, -0.0165],
          [0.0122, -0.0165],
          [0.0115, -0.01],
          [0, -0.01],
        ],
        [x, y, 0],
        SILVER,
        { rot: [Math.PI / 2, 0, 0], finish: CHROME },
        20,
      );
      kit.ball(
        0.0112,
        [x, y, -0.0135],
        tiers[path]
          ? UPGRADE_COLORS[path]
          : new Color(UPGRADE_COLORS[path]).lerp(new Color('#0c1822'), 0.62).getStyle(),
        { finish: tiers[path] ? LAMP : GLOSS },
        [1, 1, 0.75 + tiers[path] * 0.06],
      );
    });
  });
  if (maker === 'saddler') stitches(kit, roll);
  else trims(kit, roll, maker);
  console(kit, paint);
  nozzle(kit, vent);
  facing(kit, own.at, () =>
    kit.at([0, 0, 0], [0, 0, 0], () => buildSignature(kit, kind, paint), [own.r, own.r, own.r]),
  );
  // Plates riveted beside the dials.
  facing(kit, caution, () => riveted(kit, 'caution', 0.108, 0.052, 0.03));
  facing(kit, label, () => riveted(kit, 'label', 0.13, 0.032, -0.02));
  // Shoulders of the bodywork left and right, each with a lamp that points down the road.
  kit.shade = [-1.1, -0.45, 0.35];
  for (const s of [-1, 1]) {
    const [x, y, z] = seen(0.5 + s * 0.475, 0.915, 1.25);
    kit.block([0.62, 0.42, 0.86], [x, y, z], paint, { rot: [0.06, s * 0.1, 0] }, 0.13);
    kit.block(
      [0.36, 0.05, 0.66],
      [x, y + 0.215, z],
      INK,
      { rot: [0.06, s * 0.1, 0], finish: RUBBER },
      0.024,
    );
    for (let i = 0; i < 4; i++)
      kit.block(
        [0.3, 0.02, 0.05],
        [x, y + 0.246 - i * 0.009, z - 0.24 + i * 0.16],
        GREY,
        { rot: [0.06, s * 0.1, 0], finish: STEEL },
        0.009,
      );
    workLamp(kit, [x + s * 0.02, y + 0.27, z + 0.44], paint);
  }
  kit.shade = null;
  buildPosts(kit, paint, painted ? '#d8c39a' : PADDING[kind]);
  buildHeader(kit, paint, painted ? '#d8c39a' : PADDING[kind]);
  standing(kind);
  // A mirror low on each post.
  for (const s of [-1, 1]) {
    const foot = seen(0.5 + s * 0.494, 0.93, 0.98);
    if (kind === 'mixer' && s > 0) continue;
    const mirror = mirrorSpot(s);
    kit.pipe(
      [
        [foot[0], mirror[1] + 0.02, 0.98],
        [(foot[0] + mirror[0]) / 2, mirror[1] + 0.03, 1],
        [mirror[0], mirror[1], 0.985],
      ],
      0.014,
      INK,
    );
    // A second stay below the first keeps it from shaking.
    kit.pipe(
      [
        [foot[0], mirror[1] - 0.13, 0.98],
        [(foot[0] + mirror[0]) / 2, mirror[1] - 0.09, 0.995],
        [mirror[0], mirror[1] - 0.05, 0.985],
      ],
      0.009,
      GREY,
      STEEL,
    );
    facing(kit, mirror, () => {
      kit.at([0, 0, 0], [0, 0, s * 0.03], () => {
        kit.block([0.156, 0.216, 0.07], [0, 0, 0.036], paint, {}, 0.032);
        // The rubber lip stands proud of the glass and throws its shade on it.
        kit.pipe(lip(0.062, 0.092, 0.026, -0.006), 0.0115, INK, RUBBER, true);
        // The glass itself comes from `buildMirrors`.
        kit.ring(0.02, 0.004, [0, -0.099, 0.03], SILVER, { finish: CHROME });
      });
    });
  }
  return kit.build();
}

/** Round the edge of a pane with rounded corners, closed. */
function lip(x: number, y: number, r: number, z: number): Vec[] {
  return [0, 1, 2, 3].flatMap((quarter) => {
    const middle = (quarter + 0.5) * (Math.PI / 2);
    return [0, 1, 2, 3].map((i): Vec => {
      const a = (quarter + i / 3) * (Math.PI / 2);
      return [
        Math.sign(Math.cos(middle)) * (x - r) + Math.cos(a) * r,
        Math.sign(Math.sin(middle)) * (y - r) + Math.sin(a) * r,
        z,
      ];
    });
  });
}

const mirrorSpot = (s: number) => seen(0.5 + s * 0.448, 0.7, 0.93);
const mirrorVertex = /* glsl */ `
  varying vec2 vUv2;
  varying vec3 vAt;
  varying vec3 vOut;
  varying vec3 vRight;
  varying vec3 vUp;
  void main() {
    vUv2 = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vAt = world.xyz;
    vOut = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
    vRight = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
    vUp = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
    gl_Position = projectionMatrix * viewMatrix * world;
    ${CAB_DEPTH}
  }`;
const mirrorFragment = /* glsl */ `
  ${SURROUND}
  uniform vec3 uPaint;
  uniform float uSide;
  varying vec2 vUv2;
  varying vec3 vAt;
  varying vec3 vOut;
  varying vec3 vRight;
  varying vec3 vUp;
  void main() {
    vec2 p = vUv2 - 0.5;
    // Slightly domed glass, turned out from the vehicle to show the road behind it.
    vec3 n = normalize(vOut + vRight * (p.x * 0.42 + uSide * 0.1) + vUp * (p.y * 0.42 - 0.075));
    vec3 r = reflect(normalize(vAt - cameraPosition), n);
    vec3 plain = mix(vec3(0.72, 0.62, 0.44), vec3(0.62, 0.82, 0.95), smoothstep(-0.02, 0.06, r.y));
    // Small as it is, it shows a wide view, so it reads a picture as small as itself.
    vec3 c = around(r, plain, 1.35);
    // The vehicle's own flank along the inner edge, a dark wheel arch at its foot.
    float inward = uSide > 0.0 ? vUv2.x : 1.0 - vUv2.x;
    float edge = 0.1 + 0.2 * (1.0 - vUv2.y) + 0.012 * sin(vUv2.y * 40.0) * step(vUv2.y, 0.5);
    vec3 flank = uPaint * mix(0.42, 1.12, smoothstep(0.0, 0.8, vUv2.y)) + 0.25 * smoothstep(0.02, 0.0, abs(vUv2.y - 0.52 + inward * 0.4));
    flank = mix(flank, vec3(0.05, 0.07, 0.1), smoothstep(0.17, 0.15, length((vec2(inward, vUv2.y) - vec2(0.12, 0.14)) * vec2(0.75, 1.0))));
    c = mix(c, flank, smoothstep(edge + 0.012, edge - 0.012, inward) * step(vUv2.y, 0.74));
    // Glass: a cool cast, a streak of sun and shade under the frame.
    c = c * vec3(0.93, 0.97, 1.0) + 0.16 * smoothstep(0.07, 0.0, abs(p.x * 0.8 + p.y * 0.5 - 0.2)) * (0.4 + vUv2.y);
    vec2 at = abs(p) * vec2(0.124, 0.184), corner = max(at - vec2(0.036, 0.066), 0.0);
    float rim = 0.026 - length(corner);
    if (rim < 0.0) discard;
    // The lip shades the glass, most of all from above, and the ground edge catches the light.
    c *= mix(0.32, 1.0, smoothstep(0.008, 0.02 + 0.012 * step(0.0, p.y), rim));
    c += vec3(0.16, 0.2, 0.22) * smoothstep(0.004, 0.0, abs(rim - 0.022)) * step(0.0, -p.y);
    gl_FragColor = vec4(c, 1.0);
  }`;
/** The glass of both mirrors. They show the world that the driver has left behind. */
export function buildMirrors(kind: VehicleKind, paint: string) {
  const sides = kind === 'mixer' ? [-1] : [-1, 1];
  return sides.map((s) => {
    const glass = new Mesh(
      new PlaneGeometry(0.124, 0.184),
      new ShaderMaterial({
        vertexShader: mirrorVertex,
        fragmentShader: mirrorFragment,
        uniforms: {
          ...surroundUniforms,
          uPaint: { value: new Color(paint).convertLinearToSRGB() },
          uSide: { value: s },
        },
        toneMapped: false,
      }),
    );
    const p = mirrorSpot(s),
      far = Math.hypot(...p),
      turn = new Group(),
      nod = new Group();
    turn.position.set(...p);
    turn.rotation.y = Math.atan2(p[0], p[2]);
    nod.rotation.set(-Math.asin(p[1] / far), 0, s * 0.03);
    glass.position.z = -0.0075;
    glass.rotation.y = Math.PI;
    glass.raycast = () => {};
    glass.frustumCulled = false;
    nod.add(glass);
    turn.add(nod);
    return turn;
  });
}

const pane = {
  vertex: /* glsl */ `
    varying vec3 vAt;
    void main() {
      vAt = position;
      vec4 at = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * at;
      ${CAB_DEPTH}
    }`,
  fragment: /* glsl */ `
    varying vec3 vAt;
    void main() {
      float r = length(vAt.xy);
      // The windscreen, bent small in the dome, its middle post in front of it.
      vec2 p = vec2(vAt.x + vAt.y * 0.16, vAt.y - 0.5 + 0.34 * vAt.x * vAt.x);
      float window = smoothstep(0.045, 0.0, abs(p.y) - 0.13) * smoothstep(0.05, 0.0, abs(p.x) - 0.52);
      window *= 0.55 + 0.45 * smoothstep(-0.14, 0.16, p.y);
      window *= smoothstep(0.012, 0.03, abs(p.x - 0.1));
      float echo = smoothstep(0.1, 0.0, abs(r - 0.86)) * smoothstep(0.35, 1.0, -vAt.y / max(r, 0.01));
      float rim = smoothstep(0.8, 1.0, r);
      float light = window * 0.3 + echo * 0.2 + rim * 0.12;
      gl_FragColor = vec4(vec3(0.86, 0.95, 1.0) * light, light * 0.4 + rim * 0.12);
    }`,
};
/** Domed glass over a dial: the light of the window in it, and hardly anything else. */
export function buildGlass({ at: p, r: size }: Dial) {
  const r = size * 1.1,
    // A flat cap of a sphere, stretched to the size of the dial.
    dome = new SphereGeometry(1, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2),
    glass = new Mesh(
      dome,
      new ShaderMaterial({
        vertexShader: pane.vertex,
        fragmentShader: pane.fragment,
        transparent: true,
        premultipliedAlpha: true,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        depthWrite: false,
        toneMapped: false,
      }),
    ),
    frame = new Group(),
    far = Math.hypot(...p);
  frame.position.set(...p);
  frame.rotation.order = 'YXZ';
  frame.rotation.set(-Math.asin(p[1] / far), Math.atan2(p[0], p[2]), 0);
  glass.scale.set(r, r, r * 0.2);
  glass.position.z = -0.032;
  glass.renderOrder = 6;
  glass.raycast = () => {};
  glass.frustumCulled = false;
  frame.add(glass);
  return frame;
}

/** The crew mascot on the dash. It nods with the vehicle. */
export function buildDuck(kind: VehicleKind, paint: string) {
  const kit = new CockpitKit(kind);
  const yellow = '#ffd21f',
    finish: Finish = [0.34, 0, 0.16];
  kit.ball(0.036, [0, 0.03, 0], yellow, { finish }, [1, 0.86, 1.2]);
  kit.ball(0.012, [0, 0.047, -0.045], yellow, { rot: [-0.5, 0, 0], finish }, [0.8, 0.7, 1.5]);
  kit.ball(0.026, [0, 0.077, 0.014], yellow, { finish });
  for (const s of [-1, 1]) {
    kit.ball(0.02, [s * 0.031, 0.034, -0.004], '#ffbf12', { rot: [0.3, 0, 0] }, [0.45, 0.75, 1.3]);
    kit.ball(0.0055, [s * 0.0135, 0.083, 0.036], NIGHT);
  }
  kit.ball(0.0125, [0, 0.071, 0.041], '#ff7d1f', {}, [1.25, 0.45, 1]);
  // Hard hat.
  kit.turned(
    [
      [0.0, 0.026],
      [0.014, 0.0245],
      [0.024, 0.016],
      [0.0285, 0.003],
      [0.036, 0.0005],
      [0.036, -0.003],
      [0, -0.003],
    ],
    [0, 0.09, 0.012],
    paint,
    { rot: [0.1, 0, 0] },
  );
  kit.block([0.006, 0.006, 0.05], [0, 0.114, 0.014], CREAM);
  return kit.build();
}

/** Needle of a gauge, pointing up at rest. */
export function buildNeedle(kind: VehicleKind, r: number) {
  const kit = new CockpitKit(kind);
  kit.plate(
    [
      [-0.0062, -r * 0.18],
      [0.0062, -r * 0.18],
      [0.0018, r * 0.86],
      [-0.0018, r * 0.86],
    ],
    0.004,
    [0, 0, -0.014],
    '#ff5a3c',
    { finish: [0.4, 0, 0.35] },
    0.001,
  );
  kit.turned(
    [
      [0, -0.006],
      [0.013, -0.006],
      [0.015, 0],
      [0.012, 0.007],
      [0, 0.009],
    ],
    [0, 0, -0.018],
    CREAM,
    { rot: [-Math.PI / 2, 0, 0] },
  );
  return kit.build();
}
