import type { VehicleKind } from '../sim/data';
import {
  CHROME,
  CockpitKit,
  CREAM,
  GOLD,
  GREY,
  INK,
  LAMP,
  NIGHT,
  RUBBER,
  SATIN,
  seen,
  SILVER,
  STEEL,
} from './cockpit-kit';
import { UPGRADE_COLORS, type VehicleUpgrades } from './vehicle-appearance';
import type { Vec } from './vehicle-parts';

/** Turns what is built inside toward the driver's eye. */
export function facing(kit: CockpitKit, p: Vec, build: () => void) {
  const far = Math.hypot(...p);
  kit.at(p, [0, Math.atan2(p[0], p[2]), 0], () =>
    kit.at([0, 0, 0], [-Math.asin(p[1] / far), 0, 0], build),
  );
}

export const LEFT_DIAL = seen(0.232, 0.888, 0.66),
  RIGHT_DIAL = seen(0.768, 0.888, 0.66);
export const DIAL_RADIUS = 0.079;

function pod(kit: CockpitKit, p: Vec, face: 'dial' | 'gauge', paint: string) {
  facing(kit, p, () => {
    const r = DIAL_RADIUS;
    kit.turned(
      [
        [0, 0.12],
        [r * 0.9, 0.12],
        [r * 1.28, 0.05],
        [r * 1.34, -0.01],
        [r * 1.26, -0.03],
        [r * 1.12, -0.028],
        [r * 1.06, 0.0],
        [0, 0.004],
      ],
      [0, 0, 0],
      INK,
      { rot: [Math.PI / 2, 0, 0], finish: SATIN },
      40,
    );
    // A bright bezel, and a painted hood against the sun.
    kit.ring(r * 1.1, 0.0085, [0, 0, -0.026], SILVER, { finish: CHROME });
    kit.ring(r * 1.33, 0.017, [0, 0.004, -0.018], paint, { rot: [0, 0, 0.12] }, Math.PI - 0.24);
    kit.disc(face, r * 1.05, [0, 0, -0.008]);
    for (const a of [-0.72, Math.PI + 0.72])
      kit.ball(0.011, [Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3, -0.02], SILVER, {
        finish: CHROME,
      });
  });
}

/** Dash, gauges, posts and mirrors. Built in the view frame; the eye is the origin. */
export function buildDash(kind: VehicleKind, paint: string, tiers: VehicleUpgrades) {
  const kit = new CockpitKit(kind);
  // The padded top: one long roll, bowed away from the driver in the middle.
  const section: [number, number][] = [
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
  ];
  const roll = (points: [number, number][], hue: string, grow = 0) => {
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
  kit.skin(roll(section, INK), INK, SATIN, true);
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
    CREAM,
    SATIN,
  );
  pod(kit, LEFT_DIAL, 'dial', paint);
  pod(kit, RIGHT_DIAL, 'gauge', paint);
  // One jewel per upgrade path under the right gauge; it lights up with the first tier.
  facing(kit, RIGHT_DIAL, () => {
    (['attack', 'speed', 'traction', 'unique'] as const).forEach((path, i) => {
      const a = -Math.PI / 2 + (i - 1.5) * 0.33,
        r = DIAL_RADIUS * 1.62;
      kit.ball(
        0.0115 + tiers[path] * 0.0012,
        [Math.cos(a) * r, Math.sin(a) * r, -0.016],
        tiers[path] ? UPGRADE_COLORS[path] : '#3b5265',
        { finish: tiers[path] ? LAMP : SATIN },
      );
    });
  });
  // Behind the centre panel of the interface, but there for whoever looks down.
  facing(kit, seen(0.5, 0.955, 0.64), () => {
    kit.block([0.42, 0.13, 0.05], [0, 0, 0.035], NIGHT, { finish: SATIN }, 0.02);
    kit.decal('badge', 0.15, 0.075, [0, 0.006, 0.0085]);
    for (const s of [-1, 1]) kit.decal('buttons', 0.12, 0.06, [s * 0.142, 0.006, 0.0085]);
  });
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
    const lamp: Vec = [x + s * 0.02, y + 0.25, z + 0.44];
    kit.turned(
      [
        [0, -0.1],
        [0.05, -0.09],
        [0.088, -0.02],
        [0.094, 0.05],
        [0.082, 0.062],
        [0, 0.066],
      ],
      lamp,
      SILVER,
      { rot: [Math.PI / 2, 0, 0], finish: CHROME },
    );
    kit.block([0.05, 0.09, 0.05], [lamp[0], lamp[1] - 0.1, lamp[2]], INK, { finish: SATIN });
  }
  kit.shade = null;
  // Thin posts at the edges of the view, with a mirror low on each.
  for (const s of [-1, 1]) {
    const foot = seen(0.5 + s * 0.497, 0.93, 0.98),
      head = seen(0.5 + s * 0.488, -0.1, 1.02),
      // Tall enough to stay in the picture when the driver looks up.
      top = head.map((v, i) => foot[i] + (v - foot[i]) * 2.6) as Vec;
    kit.bar(foot, top, 0.021, INK, SATIN);
    kit.pipe(
      [
        [
          foot[0] + (head[0] - foot[0]) * 0.52 + s * 0.02,
          foot[1] + (head[1] - foot[1]) * 0.42,
          0.955,
        ],
        [
          foot[0] + (head[0] - foot[0]) * 0.52 + s * 0.04,
          foot[1] + (head[1] - foot[1]) * 0.47,
          0.94,
        ],
        [
          foot[0] + (head[0] - foot[0]) * 0.66 + s * 0.04,
          foot[1] + (head[1] - foot[1]) * 0.6,
          0.945,
        ],
        [
          foot[0] + (head[0] - foot[0]) * 0.66 + s * 0.02,
          foot[1] + (head[1] - foot[1]) * 0.65,
          0.96,
        ],
      ],
      0.011,
      GOLD,
    );
    if (kind === 'mixer' && s > 0) continue;
    const mirror = seen(0.5 + s * 0.448, 0.7, 0.93);
    kit.pipe(
      [
        [foot[0], mirror[1] + 0.02, 0.98],
        [(foot[0] + mirror[0]) / 2, mirror[1] + 0.03, 1],
        [mirror[0], mirror[1], 0.985],
      ],
      0.011,
      INK,
    );
    facing(kit, mirror, () => {
      kit.at([0, 0, 0], [0, 0, s * 0.03], () => {
        kit.block([0.15, 0.21, 0.055], [0, 0, 0.03], paint, {}, 0.026);
        kit.block([0.132, 0.192, 0.02], [0, 0, 0.004], INK, { finish: SATIN }, 0.009);
        kit.decal('mirror', 0.114, 0.173, [0, 0, -0.0065], { finish: [0.18, 0.05, 0.25] });
      });
    });
  }
  // A parked wiper.
  const w0 = seen(0.905, 0.818, 0.9),
    w1 = seen(0.795, 0.776, 0.93),
    w2 = seen(0.665, 0.792, 0.935);
  kit.bar(w0, w1, 0.0085, NIGHT, SATIN, 0.006);
  kit.bar(seen(0.86, 0.79, 0.932), w2, 0.0055, NIGHT, RUBBER);
  kit.ball(0.017, w0, GREY, { finish: STEEL });
  return kit.build();
}

/** The crew mascot on the dash. It nods with the vehicle. */
export function buildDuck(kind: VehicleKind, paint: string) {
  const kit = new CockpitKit(kind);
  const yellow = '#ffd21f';
  kit.ball(0.036, [0, 0.03, 0], yellow, {}, [1, 0.86, 1.2]);
  kit.ball(0.012, [0, 0.047, -0.045], yellow, { rot: [-0.5, 0, 0] }, [0.8, 0.7, 1.5]);
  kit.ball(0.026, [0, 0.077, 0.014], yellow);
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
export function buildNeedle(kind: VehicleKind) {
  const kit = new CockpitKit(kind);
  const r = DIAL_RADIUS;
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
