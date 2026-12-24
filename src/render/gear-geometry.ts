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
import { wheelDetailMatrices } from './running-gear';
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
  tint(part, '#475057');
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

export function wheelGeometry(radius: number, chains: boolean) {
  const r = radius;
  const { spokes, chains: straps } = wheelDetailMatrices(r, 1);
  const disk = turned(32, [
    [r * 0.57, -0.17, '#2b393e'],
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
    '#33434c',
  );
  const spoke = tint(new BoxGeometry(r * 0.42, 0.047, r * 0.14), '#f2e7cb');
  const stud = tint(new CylinderGeometry(0.019, 0.023, 0.031, 6), '#e7e6db');
  const axle = turned(12, [
    [r * 0.16, 0.23, '#1a262d'],
    [r * 0.145, 0.261, '#e1e3d6'],
    [r * 0.125, 0.274, '#f2ebd1'],
    [r * 0.096, 0.274, '#a5b1ad'],
    [r * 0.086, 0.271, '#27343d'],
    [0, 0.271, '#414e55'],
  ]);
  const parts = [disk, back, axle];
  for (const matrix of spokes) {
    parts.push(
      spoke
        .clone()
        .translate(r * 0.015, -0.056, 0)
        .applyMatrix4(matrix),
      stud
        .clone()
        .translate(-r * 0.045, -0.009, 0)
        .applyMatrix4(matrix),
    );
  }
  if (chains) {
    // One chain runs in a zigzag right round the tread, hooked into a ring on either side.
    const link = tint(new TorusGeometry(0.041, 0.0135, 5, 9), '#c9d2d4');
    const hook = tint(new BoxGeometry(0.06, 0.034, 0.075), UPGRADE_COLORS.traction);
    const step = (Math.PI * 2) / straps.length,
      slope = Math.atan2(r * step, 0.42);
    straps.forEach((matrix, i) => {
      const way = i % 2 ? 1 : -1;
      for (let n = 0; n < 9; n++) {
        const t = n / 8,
          across = t * 2 - 1;
        parts.push(
          link
            .clone()
            .scale(1, 1.3, 1)
            .rotateY(n % 2 ? 0.35 : Math.PI / 2 - 0.35)
            .rotateX(-way * slope)
            // Tight over the shoulders of the tyre, proud of the lugs between them.
            .translate(r + 0.022 - across ** 4 * r * 0.1, way * across * 0.21, 0)
            .rotateY(t * step)
            .translate(-r, 0, 0)
            .applyMatrix4(matrix),
        );
      }
      for (const side of [-1, 1])
        parts.push(
          hook
            .clone()
            .translate(-r * 0.115, side * 0.216, 0)
            .applyMatrix4(matrix),
        );
    });
    for (const side of [-1, 1])
      parts.push(
        tint(
          // The ring lies on the shoulder of the tyre, not beside it.
          new TorusGeometry(r * 0.845, 0.015, 6, 48)
            .rotateX(Math.PI / 2)
            .translate(0, side * 0.216, 0),
          '#aab6ba',
        ),
      );
  }
  return mergeGeometries(parts);
}

export function hubGeometry() {
  return turned(24, [
    [0.3, 0.17, '#4e575e'],
    [0.3, 0.219, '#c6c6c6'],
    [0.272, 0.235, '#ffffff'],
    [0.16, 0.235, '#ffffff'],
    [0, 0.235, '#6d6d6d'],
  ]);
}

export function trackShoeGeometry(wide: boolean) {
  const plate = tint(new BoxGeometry(0.54, 0.062, 0.152), '#3a484e');
  const band = tint(
    new BoxGeometry(wide ? 0.62 : 0.56, wide ? 0.055 : 0.035, 0.052).translate(0, 0.043, 0),
    wide ? '#a9b4b4' : '#89958f',
  );
  const pin = tint(
    new CylinderGeometry(0.029, 0.031, 0.022, 6).rotateZ(-Math.PI / 2).translate(0.277, 0, 0),
    '#bec3b3',
  );
  if (!wide) return mergeGeometries([plate, band, pin]);
  // A bar with a slanting crown grips across the shoe. Steel does the work, and the colour of
  // the upgrade runs along both edges of the belt as a neat line of pads.
  const spur = tint(
    new CylinderGeometry(0.02, 0.05, 0.58, 4)
      .rotateY(Math.PI / 4)
      .rotateZ(Math.PI / 2)
      .scale(1, 1.1, 1)
      .translate(0, 0.075, 0),
    '#c3cbca',
  );
  const caps = [-1, 1].flatMap((side) => [
    tint(new BoxGeometry(0.05, 0.075, 0.147).translate(side * 0.29, 0.006, 0), '#2f3c44'),
    tint(
      new BoxGeometry(0.02, 0.05, 0.112).translate(side * 0.32, 0.008, 0),
      UPGRADE_COLORS.traction,
    ),
    tint(
      new BoxGeometry(0.085, 0.024, 0.112).translate(side * 0.268, 0.052, 0),
      UPGRADE_COLORS.traction,
    ),
  ]);
  return mergeGeometries([plate, band, pin, spur, ...caps]);
}

export function carrierGeometry(paint: string) {
  const carrier = [
    tint(new BoxGeometry(0.4, 0.55, 1.8).translate(0, 0.39, 0), '#1c2a2e'),
    tint(new BoxGeometry(0.104, 0.103, 1.06).translate(0.21, 0.614, 0), paint),
    tint(new BoxGeometry(0.044, 0.072, 1.08).translate(0.21, 0.576, 0), '#354452'),
  ];
  for (const z of [-0.46, 0.46]) {
    carrier.push(
      tint(
        new CylinderGeometry(0.025, 0.03, 0.02, 6).rotateZ(-Math.PI / 2).translate(0.27, 0.614, z),
        '#e1ddc6',
      ),
    );
  }
  for (const z of [-0.09, 0, 0.09]) {
    carrier.push(
      tint(
        new BoxGeometry(0.01, 0.115, 0.043).rotateX(-0.49).translate(0.264, 0.614, z),
        '#26323b',
      ),
    );
  }
  return mergeGeometries(carrier);
}

export function rollerGeometry() {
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
