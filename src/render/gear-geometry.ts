import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  LatheGeometry,
  TorusGeometry,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SPROCKET_TEETH, wheelDetailMatrices } from './running-gear';
import { UPGRADE_COLORS } from './vehicle-appearance';

// Bake the finish into each piece before welding the stationary parts of an assembly.
// Every profile runs along the Y axle, from the inboard edge up to the face of the hub.
function tint(part: BufferGeometry, ...shades: string[]) {
  const palette = shades.map((shade) => new Color(shade));
  const count = part.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) palette[i % palette.length].toArray(colors, i * 3);
  part.setAttribute('color', new BufferAttribute(colors, 3));
  return part;
}

function turned(steps: number, rings: [number, number, string][]) {
  const profile = rings.map(([radius, y]) => new Vector2(radius, y));
  return tint(new LatheGeometry(profile, steps), ...rings.map((p) => p[2]));
}

// Keep the outside of each tread slightly narrower and bevel the top shoulders.
// The dark root gives the chevrons depth even when scene shadows are disabled.
function lug(radius: number, side: number) {
  const part = new BoxGeometry(radius * 0.13, 0.236, radius * 0.17, 2, 5);
  const position = part.getAttribute('position');
  const uv = part.getAttribute('uv');
  tint(part, '#4b4846');
  const color = part.getAttribute('color');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const top = x > 0;
    // Outward it bends down over the shoulder and runs out into the side wall.
    const out = Math.max(0, (position.getY(i) * side) / 0.118);
    const bow = radius * 0.13 * out ** 2.2;
    position.setX(i, (top ? radius * 0.04 : x) - bow * (top ? 1 : 1.25));
    position.setY(i, position.getY(i) * (top && out < 0.9 ? 0.92 : 1));
    position.setZ(i, position.getZ(i) * (top ? 0.7 - out * 0.12 : 1.08));
    // The unprinted center of the sidewall map holds the stippled tread compound.
    uv.setXY(i, 0.33 + uv.getX(i) * 0.34, 0.33 + uv.getY(i) * 0.34);
    const shade = top ? 1 : x < 0 ? 0.09 : 0.51;
    color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
  }
  part.computeVertexNormals();
  return part;
}

/** Corners of the round body of a tyre, which come before those of its lugs. */
export const TIRE_BODY = 32 * 6 * 6 * 2;
export function tireGeometry(radius: number) {
  const profile = [
    [0.51, 0.173],
    [0.59, 0.201],
    [0.73, 0.217],
    [0.84, 0.206],
    [0.91, 0.168],
    [0.92, 0.128],
    [0.92, 0],
  ];
  const shoulder = tint(
    new LatheGeometry(profile.map(([r, y]) => new Vector2(r * radius, y)).reverse(), 32),
    '#ffffff',
  );
  const position = shoulder.getAttribute('position');
  const uv = shoulder.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    // Planar projection, mirrored across the axle so both shoulders read left-to-right.
    const u = position.getZ(i) / (2 * radius);
    uv.setXY(i, 0.5 + u, 0.5 + position.getX(i) / (2 * radius));
  }
  const blocks = [-1, 1].map((side) => lug(radius, side));
  const { treads } = wheelDetailMatrices(radius * 0.956 + 0.015, 1);
  return mergeGeometries([
    shoulder,
    shoulder.clone().rotateX(Math.PI),
    ...treads.map((m, i) => blocks[i % 2].clone().applyMatrix4(m)),
  ]);
}

/** Every wheeled machine rolls on rims of its own. */
export type RimStyle = 'spoke' | 'dish' | 'star' | 'swept' | 'truck';

/** Lays copies of a part around the axle; it is built pointing outwards along +X. */
function around(count: number, part: BufferGeometry, turn = 0) {
  return Array.from({ length: count }, (_, i) =>
    part.clone().rotateY(turn + (i / count) * Math.PI * 2),
  );
}

/** A flat bar in the face of the wheel, from one radius to another, narrower towards its end. */
function bar(from: number, to: number, wide: number, tip: number, y: number, shade: string) {
  const part = new BoxGeometry(to - from, 0.047, wide, 3, 1, 1).translate((from + to) / 2, y, 0);
  const at = part.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const t = (at.getX(i) - from) / (to - from);
    at.setZ(i, at.getZ(i) * (1 + (tip / wide - 1) * t));
  }
  part.computeVertexNormals();
  return tint(part, shade);
}

function nuts(count: number, out: number, y: number, size = 0.021) {
  return around(
    count,
    tint(
      new CylinderGeometry(size * 0.85, size, 0.034, 6).translate(out, y, 0),
      '#e7e6db',
      '#c9ccc6',
    ),
    Math.PI / count,
  );
}

function rimFace(style: RimStyle, r: number): BufferGeometry[] {
  const cream = '#f2e7cb';
  switch (style) {
    case 'dish':
      // The painted dish is part of the hub: here are only the clamps that hold it to the rim.
      return [
        ...around(
          8,
          tint(new BoxGeometry(r * 0.09, 0.05, r * 0.15).translate(r * 0.485, 0.205, 0), '#cfd3cd'),
        ),
        ...nuts(8, r * 0.485, 0.24, 0.024).map((nut) => nut.rotateY(-Math.PI / 8)),
      ];
    case 'star':
      // Five forked arms.
      return [
        ...around(5, bar(r * 0.1, r * 0.34, r * 0.2, r * 0.16, 0.194, cream)),
        ...[-1, 1].flatMap((side) =>
          around(
            5,
            bar(0, r * 0.22, r * 0.085, r * 0.1, 0.194, cream)
              .rotateY(side * 0.5)
              .translate(r * 0.29, 0, side * -r * 0.035),
          ),
        ),
        ...nuts(5, r * 0.36, 0.226),
      ];
    case 'swept':
      // Blades that lean into the turn, like those of the fan on its back.
      return [
        ...around(
          9,
          bar(r * 0.12, r * 0.47, r * 0.06, r * 0.13, 0.192, cream)
            .rotateY(0.34)
            .translate(0, 0, r * 0.1),
        ),
        ...nuts(9, r * 0.2, 0.236, 0.013),
      ];
    case 'truck':
      // A pressed steel disc that bulges out, with hand holes and a full ring of nuts.
      return [
        turned(32, [
          [r * 0.46, 0.17, '#8d8f88'],
          [r * 0.4, 0.186, cream],
          [r * 0.3, 0.222, '#fff6de'],
          [r * 0.22, 0.226, cream],
          [0, 0.226, cream],
        ]),
        ...around(
          8,
          tint(
            new CylinderGeometry(r * 0.052, r * 0.052, 0.02, 12)
              .scale(0.8, 1, 1.35)
              .rotateZ(-0.34)
              .translate(r * 0.358, 0.203, 0),
            '#10181d',
          ),
        ),
        ...nuts(10, r * 0.255, 0.238, 0.018),
      ];
    default:
      return wheelDetailMatrices(r, 1).spokes.flatMap((matrix) => [
        tint(new BoxGeometry(r * 0.42, 0.047, r * 0.14), cream)
          .translate(r * 0.015, -0.056, 0)
          .applyMatrix4(matrix),
        tint(new CylinderGeometry(0.019, 0.023, 0.031, 6), '#e7e6db')
          .translate(-r * 0.045, -0.009, 0)
          .applyMatrix4(matrix),
      ]);
  }
}

/**
 * A run of chain over the tread and down both shoulders of a wheel that lies with its axle along
 * y. With a twist it crosses at a slant.
 */
function chainRun(r: number, twist = 0) {
  const over: [number, number][] = [
    [-0.236, -r * 0.17],
    [-0.224, -0.045],
    [-0.15, 0.012],
    [-0.05, 0.022],
    [0.05, 0.022],
    [0.15, 0.012],
    [0.224, -0.045],
    [0.236, -r * 0.17],
  ];
  return mergeGeometries(
    over.slice(1).map(([y, x], i) => {
      const [y0, x0] = over[i],
        long = Math.hypot(y - y0, x - x0);
      // Every other link stands on its edge, as they do in any chain, and those that lie flat
      // are the ones that bite.
      return tint(
        new TorusGeometry(0.034, 0.0165, 6, 12)
          .scale(1, (long + 0.05) / 0.105, 1)
          .rotateY(i % 2 ? Math.PI / 2 : 0.35)
          .rotateZ(Math.atan2(y - y0, x - x0) - Math.PI / 2)
          .rotateX((-twist * r) / 0.47)
          .translate(r + (x + x0) / 2, (y + y0) / 2, 0)
          .rotateY((twist * (y + y0)) / 0.944),
        i % 2 ? '#aab5ba' : '#8996a0',
      );
    }),
  );
}

export function wheelGeometry(radius: number, chains: boolean, style: RimStyle = 'spoke') {
  const r = radius;
  const { chains: straps } = wheelDetailMatrices(r, 1);
  const disk = turned(32, [
    [r * 0.57, -0.17, '#12191d'],
    [r * 0.57, 0.201, '#585e61'],
    [r * 0.55, 0.219, '#fcf2da'],
    [r * 0.48, 0.219, '#eee8d7'],
    [r * 0.45, 0.207, '#a2a496'],
    [r * 0.43, 0.169, '#4d5350'],
    [r * 0.39, 0.16, '#17232c'],
    [0, 0.16, '#0f171c'],
  ]);
  const back = tint(
    new CylinderGeometry(r * 0.55, r * 0.55, 0.025, 12).translate(0, -0.17, 0),
    // The lamps behind reach it through the body, where in truth it is dark.
    '#080c10',
  );
  // A six-sided nut on a washer, with the end of the axle in it. Anything dark in the middle of
  // something round and bright would look back at you.
  const axle = mergeGeometries([
    turned(20, [
      [r * 0.17, 0.23, '#3a464d'],
      [r * 0.165, 0.247, '#8d999d'],
      [r * 0.14, 0.253, '#a4afb1'],
      [0, 0.253, '#a4afb1'],
    ]),
    turned(6, [
      [r * 0.125, 0.25, '#6f7b81'],
      [r * 0.125, 0.284, '#c9d1d0'],
      [r * 0.108, 0.293, '#eef1ec'],
      [r * 0.07, 0.293, '#d5dbd8'],
      [0, 0.293, '#d5dbd8'],
    ]),
    turned(12, [
      [r * 0.058, 0.29, '#7e898d'],
      [r * 0.055, 0.312, '#c3cbca'],
      [0, 0.315, '#b1babb'],
    ]),
  ]);
  const parts = [disk, back, axle, ...rimFace(style, r)];
  if (chains) {
    // Runs of chain cross the tread like the rungs of a ladder, each shackled to a hoop on
    // either side.
    for (let i = 0; i < 8; i++) parts.push(chainRun(r).rotateY((i * Math.PI) / 4));
    const plate = tint(new CylinderGeometry(0.034, 0.038, 0.03, 12).scale(1, 1, 1.3), '#7d8a91');
    // Every other one is a tensioner, with an eccentric that is turned until the ladder sits tight.
    const cam = tint(
      new CylinderGeometry(0.032, 0.036, 0.026, 12).scale(1, 1, 1.5),
      UPGRADE_COLORS.traction,
    );
    const bolt = tint(new CylinderGeometry(0.018, 0.02, 0.03, 6), '#e4e9ea');
    for (const [i, matrix] of straps.entries())
      for (const side of [-1, 1])
        parts.push(
          (i % 2 ? cam : plate)
            .clone()
            .translate(-r * 0.15, side * 0.226, 0)
            .applyMatrix4(matrix),
          bolt
            .clone()
            .translate(-r * 0.15, side * 0.244, 0)
            .applyMatrix4(matrix),
        );
    for (const side of [-1, 1])
      // A chain of its own lies on the shoulder of the tyre and holds the ladder together.
      for (let i = 0, links = Math.round((r * 0.845 * Math.PI * 2) / 0.078); i < links; i++)
        parts.push(
          tint(
            new TorusGeometry(0.026, 0.0125, 5, 10)
              .scale(1, 1.85, 1)
              .rotateY(i % 2 ? Math.PI / 2 : 0)
              .rotateX(Math.PI / 2)
              .translate(r * 0.845, side * 0.216, 0)
              .rotateY((i / links) * Math.PI * 2),
            i % 2 ? '#aab5ba' : '#7f8c95',
          ),
        );
  }
  return mergeGeometries(parts);
}

/** What of a wheel takes the vehicle's paint, for a wheel of radius one. */
export function hubGeometry(style: RimStyle = 'spoke') {
  if (style === 'dish')
    return mergeGeometries([
      turned(32, [
        [0.45, 0.17, '#4e575e'],
        [0.45, 0.2, '#e4e4e4'],
        [0.41, 0.2, '#ffffff'],
        [0.24, 0.166, '#c4c4c4'],
        [0.215, 0.17, '#ffffff'],
        [0.2, 0.236, '#ffffff'],
        [0, 0.236, '#8d8d8d'],
      ]),
      ...around(
        6,
        tint(
          new CylinderGeometry(0.062, 0.062, 0.012, 14).rotateZ(0.2).translate(0.33, 0.186, 0),
          '#1a1f22',
        ),
      ),
    ]);
  if (style === 'swept' || style === 'star')
    return turned(24, [
      [0.21, 0.17, '#4e575e'],
      [0.21, 0.221, '#c6c6c6'],
      [0.185, 0.24, '#ffffff'],
      [0.12, 0.247, '#ffffff'],
      [0, 0.247, '#6d6d6d'],
    ]);
  if (style === 'truck')
    return turned(24, [
      [0.2, 0.2, '#4e575e'],
      [0.2, 0.245, '#d8d8d8'],
      [0.17, 0.275, '#ffffff'],
      [0.1, 0.29, '#ffffff'],
      [0, 0.292, '#ffffff'],
    ]);
  return turned(24, [
    [0.3, 0.17, '#4e575e'],
    [0.3, 0.219, '#c6c6c6'],
    [0.272, 0.235, '#ffffff'],
    [0.16, 0.235, '#ffffff'],
    [0, 0.235, '#6d6d6d'],
  ]);
}

export function trackShoeGeometry(wide: boolean, clawed = false) {
  /** A cast bar that narrows from its foot to its top, standing at height `y`. */
  const cast = (
    width: number,
    high: number,
    [foot, top]: [number, number],
    y: number,
    hue: string,
  ) => {
    const part = new BoxGeometry(width, high, foot),
      at = part.getAttribute('position');
    for (let i = 0; i < at.count; i++)
      if (at.getY(i) > 0) at.setXYZ(i, at.getX(i) * 0.96, at.getY(i), (at.getZ(i) * top) / foot);
    part.computeVertexNormals();
    return tint(part.translate(0, y + high / 2, 0), hue);
  };
  /** The pin that joins a shoe to the next one, with its worn head at both ends. */
  const joint = (half: number) => [
    tint(
      new CylinderGeometry(0.036, 0.036, half * 2, 10)
        .rotateZ(Math.PI / 2)
        .translate(0, -0.016, 0.106),
      '#24282b',
    ),
    ...[-1, 1].map((side) =>
      tint(
        new CylinderGeometry(0.021, 0.027, 0.018, 8)
          .rotateZ((-side * Math.PI) / 2)
          .translate(side * (half + 0.006), -0.016, 0.106),
        '#b9beb6',
      ),
    ),
  ];
  /** The chain that the shoes are bolted to: a link plate at either end, with a boss round each pin. */
  const chain = (half: number) =>
    [-1, 1].flatMap((side) => [
      tint(new BoxGeometry(0.04, 0.058, 0.2).translate(side * half, -0.05, 0), '#4b5459'),
      ...[-0.106, 0.106].map((z) =>
        tint(
          new CylinderGeometry(0.044, 0.044, z < 0 ? 0.034 : 0.05, 12)
            .rotateZ(Math.PI / 2)
            .translate(side * half, -0.034, z),
          '#6d777b',
        ),
      ),
    ]);
  const spike = ([foot, middle]: number[], high: number, hue: string, side: number) =>
    tint(
      new CylinderGeometry(middle * (high > 0.1 ? 0.3 : 0.92), foot, high, 8)
        .translate(0, high / 2, 0)
        .rotateZ(side * -0.34)
        .translate(side * 0.34, 0.03, 0),
      hue,
    );
  if (!wide)
    return mergeGeometries([
      cast(0.56, 0.06, [0.18, 0.15], -0.035, '#33383c'),
      // One cleat along the leading edge, and behind it the four bolts that hold the shoe. Only the
      // crest that meets the ground is rubbed bright.
      cast(0.54, 0.062, [0.058, 0.026], 0.022, '#565c5f').translate(0, 0, 0.046),
      tint(new BoxGeometry(0.5, 0.008, 0.022).translate(0, 0.085, 0.046), '#b4b8b3'),
      ...[-0.2, -0.13, 0.13, 0.2].map((x) =>
        tint(new CylinderGeometry(0.014, 0.017, 0.016, 6).translate(x, 0.031, -0.036), '#a4aaa8'),
      ),
      ...joint(0.278),
      ...chain(0.25),
    ]);
  // Cast shoes twice as thick, each with one tall cleat across it and a claw at both ends.
  return mergeGeometries([
    cast(0.64, 0.096, [0.2, 0.176], -0.044, '#2e3133'),
    cast(0.66, 0.1, [0.09, 0.038], 0.045, '#565b5c'),
    tint(new BoxGeometry(0.62, 0.014, 0.036).translate(0, 0.148, 0), '#d3d4cc'),
    ...joint(0.318),
    ...chain(0.3),
    ...[-1, 1].flatMap((side) => [
      tint(new BoxGeometry(0.07, 0.066, 0.13).translate(side * 0.262, 0.068, 0), '#4e5253'),
      // The last word in grip: a forged spike in a socket at either end, leaning out over the edge.
      // Only the collar that locks it has the colour of the kit.
      ...(clawed
        ? [
            tint(new BoxGeometry(0.12, 0.09, 0.15).translate(side * 0.335, 0.012, 0), '#5b6466'),
            spike([0.07, 0.066], 0.05, '#80898b', side),
            spike([0.06, 0.058], 0.072, UPGRADE_COLORS.traction, side),
            spike([0.05, 0.036], 0.18, '#c3cbca', side),
          ]
        : []),
    ]),
  ]);
}

/** How a crawler stands on its belt: on road wheels, on a deep girder, or on a plated beam. */
export type TrackStyle = 'wheels' | 'girder' | 'plated';

/** Bolt heads on the outer face of a track frame. */
const heads = (at: [number, number][], x: number) =>
  at.map(([y, z]) =>
    tint(
      new CylinderGeometry(0.02, 0.024, 0.02, 6).rotateZ(-Math.PI / 2).translate(x, y, z),
      '#e1ddc6',
    ),
  );

/** The small roller on the frame that keeps the middle of the upper run from hanging down. */
const carried = (y: number) => [
  tint(
    new CylinderGeometry(0.088, 0.088, 0.16, 20).rotateZ(-Math.PI / 2).translate(0.2, y, 0),
    '#4a565d',
  ),
  tint(
    new CylinderGeometry(0.068, 0.068, 0.02, 20).rotateZ(-Math.PI / 2).translate(0.285, y, 0),
    '#aab4b6',
  ),
  tint(
    new CylinderGeometry(0.03, 0.034, 0.03, 6).rotateZ(-Math.PI / 2).translate(0.3, y, 0),
    '#e1ddc6',
  ),
];

export function carrierGeometry(paint: string, style: TrackStyle = 'wheels') {
  const core = tint(new BoxGeometry(0.4, 0.55, 1.8).translate(0, 0.39, 0), '#3b4b56');
  if (style === 'girder') {
    // A crane's: two flanges and the web between them, pierced to save weight.
    const parts = [
      core,
      tint(new BoxGeometry(0.07, 0.2, 1.16).translate(0.225, 0.46, 0), paint),
      tint(new BoxGeometry(0.12, 0.036, 1.2).translate(0.232, 0.575, 0), paint),
      tint(new BoxGeometry(0.12, 0.036, 1.2).translate(0.232, 0.35, 0), paint),
    ];
    for (const z of [-0.4, -0.135, 0.135, 0.4])
      parts.push(
        tint(
          new CylinderGeometry(0.066, 0.066, 0.012, 20)
            .rotateZ(-Math.PI / 2)
            .translate(0.258, 0.463, z),
          '#17242b',
        ),
        tint(
          new TorusGeometry(0.068, 0.011, 6, 20).rotateY(Math.PI / 2).translate(0.261, 0.463, z),
          paint,
        ),
      );
    for (const z of [-0.27, 0, 0.27])
      parts.push(tint(new BoxGeometry(0.05, 0.19, 0.026).translate(0.262, 0.463, z), paint));
    return mergeGeometries([
      ...parts,
      ...heads(
        [-0.53, 0.53].map((z) => [0.463, z]),
        0.268,
      ),
    ]);
  }
  if (style === 'plated') {
    // A bulldozer's: a deep beam with a shelf along it, plated over the rollers it runs on, and
    // two small rollers on posts that carry the upper run of the belt.
    const parts = [
      tint(new BoxGeometry(0.3, 0.55, 1.8).translate(-0.05, 0.39, 0), '#2c3942'),
      // A web of plate fills the frame up to the belt, with pressed windows and ribs between them.
      tint(new BoxGeometry(0.05, 0.2, 1.02).translate(0.125, 0.51, 0), '#4d5c65'),
      tint(new BoxGeometry(0.075, 0.03, 1.06).translate(0.135, 0.612, 0), '#75838a'),
      ...[-0.33, 0.33].map((z) =>
        tint(new BoxGeometry(0.02, 0.1, 0.26).translate(0.148, 0.52, z), '#26323b'),
      ),
      ...[-0.5, -0.17, 0.17, 0.5].map((z) =>
        tint(new BoxGeometry(0.05, 0.17, 0.035).translate(0.15, 0.51, z), '#75838a'),
      ),
      tint(new BoxGeometry(0.14, 0.2, 1.06).translate(0.212, 0.31, 0), paint),
      tint(new BoxGeometry(0.17, 0.03, 1.1).translate(0.212, 0.42, 0), paint),
      tint(new BoxGeometry(0.02, 0.05, 1.0).translate(0.284, 0.236, 0), '#26323b'),
      ...[-0.42, 0.42].map((z) =>
        tint(
          new BoxGeometry(0.12, 0.12, 0.2)
            .rotateX(Math.sign(z) * 0.5)
            .translate(0.2, 0.36, z * 1.33),
          paint,
        ),
      ),
      tint(new BoxGeometry(0.06, 0.16, 0.12).translate(0.2, 0.48, 0), '#62727c'),
      ...carried(0.602),
      // The rod that keeps the belt taut, in its guide.
      tint(
        new CylinderGeometry(0.03, 0.03, 0.34, 14).rotateX(Math.PI / 2).translate(0.25, 0.475, 0.5),
        '#c4ced1',
      ),
      tint(new BoxGeometry(0.1, 0.1, 0.12).translate(0.25, 0.475, 0.4), '#354452'),
    ];
    return mergeGeometries([
      ...parts,
      ...heads(
        [-0.42, -0.21, 0, 0.21, 0.42].map((z) => [0.33, z]),
        0.286,
      ),
    ]);
  }
  const carrier = [
    core,
    tint(new BoxGeometry(0.104, 0.1, 1.06).translate(0.21, 0.572, 0), paint),
    tint(new BoxGeometry(0.044, 0.06, 1.08).translate(0.21, 0.534, 0), '#354452'),
    ...carried(0.572),
  ];
  for (const z of [-0.46, 0.46]) {
    carrier.push(
      tint(
        new CylinderGeometry(0.025, 0.03, 0.02, 6).rotateZ(-Math.PI / 2).translate(0.27, 0.572, z),
        '#e1ddc6',
      ),
    );
  }
  for (const z of [-0.27, -0.2, 0.2, 0.27]) {
    carrier.push(
      tint(new BoxGeometry(0.01, 0.1, 0.036).rotateX(-0.49).translate(0.264, 0.572, z), '#26323b'),
    );
  }
  return mergeGeometries(carrier);
}

/** The wheels in front of the sprocket, the last one being the idler: where and how big. */
export const TRACK_WHEELS: Record<TrackStyle, { z: number; r: number }[]> = {
  wheels: [-0.36, 0.3, 1].map((z) => ({ z, r: Math.abs(z) === 1 ? 0.292 : 0.249 })),
  girder: [-0.6, -0.3, 0, 0.3, 0.6, 1].map((z) => ({
    z,
    r: Math.abs(z) === 1 ? 0.292 : 0.115,
  })),
  plated: [-0.42, 0, 0.42, 1].map((z) => ({ z, r: Math.abs(z) === 1 ? 0.292 : 0.135 })),
};

/** A cast disc with round holes, or one with a ring of bolts. */
function castRoller(style: 'girder' | 'plated') {
  const bolted = style === 'plated';
  const parts = [
    turned(28, [
      [1, -0.224, '#28363b'],
      [1, 0.2, '#273740'],
      [0.94, 0.236, '#a2afa9'],
      [0.78, 0.236, '#8f9b98'],
      [0.74, 0.216, '#4c5a60'],
      [0.44, 0.216, '#5a686d'],
      [0.4, 0.25, '#98a4a4'],
      [0.27, 0.25, '#b4bfbf'],
      [0.25, 0.272, bolted ? '#ffc23c' : '#f7d494'],
      [0, 0.272, bolted ? '#f0a22a' : '#d58a28'],
    ]),
  ];
  for (let i = 0; i < 8; i++)
    parts.push(
      (bolted
        ? tint(new CylinderGeometry(0.052, 0.06, 0.03, 6).translate(0.59, 0.226, 0), '#dfe5e2')
        : tint(new CylinderGeometry(0.115, 0.115, 0.012, 14).translate(0.59, 0.215, 0), '#131d22')
      ).rotateY((Math.PI * i) / 4),
    );
  return mergeGeometries(parts).rotateZ(-Math.PI / 2);
}

/** What drives a belt: a ring of teeth that reach between the links, bolted to a painted drum. */
export function sprocketGeometry(paint: string) {
  const parts = [
    turned(30, [
      [0.262, -0.224, '#28363b'],
      [0.262, 0.17, '#273740'],
      [0.255, 0.222, '#8b9699'],
      [0.2, 0.226, '#a9b2b2'],
      [0.194, 0.206, '#2b3942'],
      [0.186, 0.206, '#2b3942'],
      [0.18, 0.246, paint],
      [0.105, 0.27, paint],
      [0.098, 0.262, '#354452'],
      [0.062, 0.262, '#354452'],
      [0.056, 0.3, '#e4e1d0'],
      [0, 0.304, '#cfcdbd'],
    ]),
  ];
  for (let i = 0; i < SPROCKET_TEETH; i++) {
    const turn = (i * Math.PI * 2) / SPROCKET_TEETH;
    // A tooth is broad where it leaves the ring, and rubbed bright where it meets the links.
    parts.push(
      tint(new CylinderGeometry(0.03, 0.085, 0.088, 4), '#aeb6b5')
        .rotateY(Math.PI / 4)
        .scale(0.62, 1, 1)
        .rotateZ(-Math.PI / 2)
        .translate(0.292, 0.19, 0)
        .rotateY(turn),
      tint(new CylinderGeometry(0.0125, 0.0145, 0.018, 6), '#e4e1d0')
        .translate(0.142, 0.262, 0)
        .rotateY(turn),
    );
  }
  return mergeGeometries(parts).rotateZ(-Math.PI / 2);
}

export function rollerGeometry(style: TrackStyle = 'wheels') {
  if (style !== 'wheels') return castRoller(style);
  const drum = turned(16, [
    [1, -0.224, '#28363b'],
    [1, 0.224, '#273740'],
    [0.95, 0.247, '#a2afa9'],
    [0.8, 0.247, '#89938a'],
    [0.72, 0.233, '#273338'],
    [0.52, 0.233, '#3e4748'],
    [0.43, 0.233, '#273338'],
    [0.42, 0.253, '#888e86'],
    [0.399, 0.257, '#c99444'],
    [0.32, 0.261, '#f7d494'],
    [0, 0.261, '#d58a28'],
  ]);
  const parts = [
    drum,
    tint(new CylinderGeometry(1, 1, 0.015, 12).translate(0, -0.223, 0), '#303c40'),
    tint(new CylinderGeometry(0.185, 0.195, 0.025, 6).translate(0, 0.262, 0), '#374349'),
  ];
  for (let i = 0; i < 6; i++) {
    parts.push(
      tint(new BoxGeometry(0.36, 0.025, 0.15), '#98a69d')
        .translate(0.59, 0.234, 0)
        .rotateY((Math.PI * i) / 3),
    );
  }
  return mergeGeometries(parts).rotateZ(-Math.PI / 2);
}
