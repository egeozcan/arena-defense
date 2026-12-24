import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Shapes depend on their measures alone, so every vehicle shares them and nobody frees them. */
const kept = new Map<string, BufferGeometry>();
function keep(key: string, make: () => BufferGeometry) {
  let shape = kept.get(key);
  if (!shape) kept.set(key, (shape = make()));
  return shape;
}

function build(at: number[], normal: number[], uv: number[]) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  return g;
}

/**
 * A block with cut corners. The cuts blend from the normal of one face to that of the next, so they
 * shine like a round edge at 44 triangles, and the faces stay flat.
 */
export function bevelBox(w: number, h: number, d: number, cut: number) {
  return keep(`box${w},${h},${d},${cut}`, () => {
    const half = [w / 2, h / 2, d / 2];
    const at: number[] = [],
      normal: number[] = [],
      uv: number[] = [];
    type Corner = { p: number[]; n: number };
    /** The corner of the face across axis `n` that lies toward the signs `s`. */
    const corner = (n: number, s: number[]): Corner => ({
      p: s.map((sign, i) => sign * (half[i] - (i === n ? 0 : cut))),
      n,
    });
    const put = (tri: Corner[], s: number[][]) => {
      tri.forEach(({ p, n }, i) => {
        at.push(...p);
        const out = [0, 0, 0];
        out[n] = s[i][n];
        normal.push(...out);
        const [a, b] = [(n + 1) % 3, (n + 2) % 3];
        uv.push(p[a] / (2 * half[a]) + 0.5, p[b] / (2 * half[b]) + 0.5);
      });
    };
    const face = (corners: [number, number[]][]) => {
      const c = corners.map(([n, s]) => corner(n, s));
      // Turned outward, whatever order the corners came in.
      const [a, b, e] = c.map(({ p }) => new Vector3(...(p as [number, number, number])));
      const out = b.clone().sub(a).cross(e.clone().sub(a));
      const middle = c.reduce(
        (sum, { p }) => sum.add(new Vector3(...(p as [number, number, number]))),
        new Vector3(),
      );
      const list = corners.map((entry, i) => ({ c: c[i], s: entry[1] }));
      if (out.dot(middle) < 0) list.reverse();
      for (let i = 1; i + 1 < list.length; i++) {
        const tri = [list[0], list[i], list[i + 1]];
        put(
          tri.map((t) => t.c),
          tri.map((t) => t.s),
        );
      }
    };
    const signs = [-1, 1];
    const make = (n: number, sn: number, u: number, su: number, v: number, sv: number) => {
      const s = [0, 0, 0];
      s[n] = sn;
      s[u] = su;
      s[v] = sv;
      return s;
    };
    for (let n = 0; n < 3; n++) {
      const [u, v] = [(n + 1) % 3, (n + 2) % 3];
      for (const sn of signs)
        face([
          [n, make(n, sn, u, -1, v, -1)],
          [n, make(n, sn, u, 1, v, -1)],
          [n, make(n, sn, u, 1, v, 1)],
          [n, make(n, sn, u, -1, v, 1)],
        ]);
      if (cut <= 0) continue;
      for (const sn of signs)
        for (const su of signs)
          face([
            [n, make(n, sn, u, su, v, -1)],
            [n, make(n, sn, u, su, v, 1)],
            [u, make(n, sn, u, su, v, 1)],
            [u, make(n, sn, u, su, v, -1)],
          ]);
    }
    if (cut > 0)
      for (const x of signs)
        for (const y of signs)
          for (const z of signs)
            face([
              [0, [x, y, z]],
              [1, [x, y, z]],
              [2, [x, y, z]],
            ]);
    return build(at, normal, uv);
  });
}

/** A round part turned on a lathe, its rims broken by `cut`. Runs along y around its centre. */
export function turned(top: number, foot: number, length: number, sides: number, cut: number) {
  return keep(`rod${top},${foot},${length},${sides},${cut}`, () => {
    const c = Math.min(cut, top * 0.6, foot * 0.6, length * 0.4),
      y = length / 2;
    const lean = Math.atan2(foot - top, length);
    const side: [number, number] = [Math.cos(lean), Math.sin(lean)];
    // Radius, height and the normal there: out and up.
    const rings: [number, number, [number, number]][] = [
      [0, y, [0, 1]],
      [Math.max(0, top - c), y, [0, 1]],
      [top, y - c, side],
      [foot, -y + c, side],
      [Math.max(0, foot - c), -y, [0, -1]],
      [0, -y, [0, -1]],
    ];
    const at: number[] = [],
      normal: number[] = [],
      uv: number[] = [];
    const put = ([r, h, [out, up]]: (typeof rings)[0], i: number) => {
      const a = (i / sides) * Math.PI * 2;
      at.push(Math.sin(a) * r, h, Math.cos(a) * r);
      normal.push(Math.sin(a) * out, up, Math.cos(a) * out);
      uv.push(i / sides, h / length + 0.5);
    };
    for (let k = 0; k + 1 < rings.length; k++) {
      const [a, b] = [rings[k], rings[k + 1]];
      if (a[0] === b[0] && a[1] === b[1]) continue;
      for (let i = 0; i < sides; i++) {
        if (a[0] > 0) {
          put(a, i);
          put(b, i);
          put(a, i + 1);
        }
        if (b[0] > 0) {
          put(a, i + 1);
          put(b, i);
          put(b, i + 1);
        }
      }
    }
    return build(at, normal, uv);
  });
}

/** A forged bar along a curve, as thick at every point as `radii` says, with round ends. */
export function forged(points: [number, number, number][], radii: number[]) {
  return keep(`forged${points.flat().join()},${radii.join()}`, () => {
    const path = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    const [steps, around] = [points.length * 5, 14];
    const tube = new TubeGeometry(path, steps, 1, around, false);
    const at = tube.attributes.position,
      middle = new Vector3(),
      v = new Vector3();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        k = path.getUtoTmapping(t, 0) * (radii.length - 1),
        j = Math.min(radii.length - 2, Math.floor(k));
      const round = Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - Math.min(t, 1 - t) * 14) ** 2));
      const r = (radii[j] + (radii[j + 1] - radii[j]) * (k - j)) * Math.max(0.02, round);
      path.getPointAt(t, middle);
      for (let a = 0; a <= around; a++) {
        const n = i * (around + 1) + a;
        v.fromBufferAttribute(at, n).sub(middle).multiplyScalar(r).add(middle);
        at.setXYZ(n, v.x, v.y, v.z);
      }
    }
    tube.computeVertexNormals();
    return tube;
  });
}

/** Enough corners that the outline looks round in the garage, and no more. */
export const roundness = (r: number) =>
  r < 0.03 ? 8 : r < 0.06 ? 12 : r < 0.12 ? 18 : r < 0.25 ? 24 : 36;

export function tubeAlong(points: [number, number, number][], radius: number) {
  return keep(`tube${points.flat().join()},${radius}`, () => {
    const path = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    return new TubeGeometry(path, points.length * 6, radius, radius < 0.03 ? 7 : 9, false);
  });
}

/**
 * A round part from its outline, given foot first as radius and height with the outside on the
 * right. Gentle bends are shaded round, sharp ones stay sharp.
 */
export function spun(outline: [number, number][], sides: number) {
  return keep(`spun${outline.flat().join()},${sides}`, () => {
    const out = outline.slice(1).map(([r, y], i) => {
      const [dr, dy] = [r - outline[i][0], y - outline[i][1]],
        l = Math.hypot(dr, dy) || 1;
      return [dy / l, -dr / l];
    });
    const blend = (k: number, other: number) => {
      const [n, m] = [out[k], out[other]];
      if (!m || n[0] * m[0] + n[1] * m[1] < 0.74) return n;
      const l = Math.hypot(n[0] + m[0], n[1] + m[1]);
      return [(n[0] + m[0]) / l, (n[1] + m[1]) / l];
    };
    const at: number[] = [],
      normal: number[] = [],
      uv: number[] = [];
    const put = ([r, y]: number[], n: number[], i: number) => {
      const a = (i / sides) * Math.PI * 2;
      at.push(Math.sin(a) * r, y, Math.cos(a) * r);
      normal.push(Math.sin(a) * n[0], n[1], Math.cos(a) * n[0]);
      uv.push(i / sides, y);
    };
    for (let k = 0; k < out.length; k++) {
      const [a, b] = [outline[k], outline[k + 1]],
        [na, nb] = [blend(k, k - 1), blend(k, k + 1)];
      for (let i = 0; i < sides; i++) {
        if (b[0] > 0) {
          put(a, na, i);
          put(b, nb, i + 1);
          put(b, nb, i);
        }
        if (a[0] > 0) {
          put(a, na, i);
          put(a, na, i + 1);
          put(b, nb, i + 1);
        }
      }
    }
    return build(at, normal, uv);
  });
}

/** A fan blade along y: broad, twisted from root to tip, thin at both edges. */
export function fanBlade(root: number, tip: number, chord: number) {
  return keep(`blade${root},${tip},${chord}`, () => {
    // Cambered like a scoop, with a fat leading edge and a thin one behind, and round at the tip.
    const section = [
      [-0.5, 0.0],
      [-0.42, 0.055],
      [-0.15, 0.1],
      [0.2, 0.075],
      [0.5, 0.0],
      [0.2, 0.035],
      [-0.15, 0.04],
      [-0.42, -0.02],
    ];
    const rungs = 12,
      at: number[] = [],
      index: number[] = [],
      n = section.length;
    for (let k = 0; k <= rungs; k++) {
      const t = k / rungs,
        end = Math.max(0, (t - 0.82) / 0.18),
        r = root + (tip - root) * t,
        twist = 0.95 - t * 0.5,
        wide =
          chord *
          (0.5 + 0.55 * Math.sin(Math.PI * (0.16 + t * 0.56))) *
          Math.sqrt(1 - end * end * 0.72);
      const [c, s] = [Math.cos(twist), Math.sin(twist)];
      for (const [u, v] of section) {
        const [x, z] = [u * wide + chord * 0.16 * t * t, v * chord * 1.5];
        at.push(x * c - z * s, r, x * s + z * c);
      }
      if (k === rungs) break;
      for (let i = 0; i < n; i++) {
        const [a, b] = [k * n + i, k * n + ((i + 1) % n)];
        index.push(a, a + n, b + n, a, b + n, b);
      }
    }
    for (let i = 1; i < n - 1; i++) index.push(rungs * n, rungs * n + i + 1, rungs * n + i);
    const sheet = new BufferGeometry();
    sheet.setAttribute('position', new Float32BufferAttribute(at, 3));
    sheet.setIndex(index);
    sheet.computeVertexNormals();
    const blade = sheet.toNonIndexed();
    sheet.dispose();
    blade.setAttribute(
      'uv',
      new Float32BufferAttribute(new Float32Array(blade.attributes.position.count * 2), 2),
    );
    return blade;
  });
}

/** A flat round saw around z, with raked teeth. */
export function sawBlade(r: number, teeth: number, thick: number) {
  return keep(`saw${r},${teeth},${thick}`, () => {
    const rim: [number, number][] = [];
    for (let i = 0; i < teeth; i++)
      for (const [turn, reach] of [
        [0, 0.86],
        [0.16, 1],
        [0.38, 0.97],
        [0.9, 0.84],
      ]) {
        const a = ((i + turn) / teeth) * Math.PI * 2;
        rim.push([Math.cos(a) * r * reach, Math.sin(a) * r * reach]);
      }
    const at: number[] = [],
      normal: number[] = [],
      uv: number[] = [];
    const put = (x: number, y: number, z: number, n: number[]) => {
      at.push(x, y, z);
      normal.push(...n);
      uv.push(0, 0);
    };
    const h = thick / 2;
    rim.forEach(([x, y], i) => {
      const [p, q] = rim[(i + 1) % rim.length];
      put(0, 0, h, [0, 0, 1]);
      put(x, y, h, [0, 0, 1]);
      put(p, q, h, [0, 0, 1]);
      put(0, 0, -h, [0, 0, -1]);
      put(p, q, -h, [0, 0, -1]);
      put(x, y, -h, [0, 0, -1]);
      const l = Math.hypot(p - x, q - y),
        n = [(q - y) / l, (x - p) / l, 0];
      put(x, y, -h, n);
      put(p, q, -h, n);
      put(p, q, h, n);
      put(x, y, -h, n);
      put(p, q, h, n);
      put(x, y, h, n);
    });
    return build(at, normal, uv);
  });
}

/** The wound wire of a spring, standing on its foot. */
export function spring(r: number, wire: number, height: number, turns: number) {
  const points: [number, number, number][] = [];
  const steps = Math.round(turns * 8);
  for (let i = 0; i <= steps; i++) {
    const a = (i / 8) * Math.PI * 2;
    points.push([Math.cos(a) * r, (i / steps) * height, Math.sin(a) * r]);
  }
  return keep(`spring${r},${wire},${height},${turns}`, () => {
    const path = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    return new TubeGeometry(path, steps * 2, wire, 7, false);
  });
}

/** The housing of a turbo: a pipe that winds round a wheel facing +z and leaves it upward. */
export function snail(r: number, foot: number, end: number) {
  return keep(`snail${r},${foot},${end}`, () => {
    const steps = 30,
      sides = 12;
    const at: number[] = [],
      normal: number[] = [],
      uv: number[] = [];
    const ring = (k: number) => {
      const t = Math.min(1, k / (steps - 5)),
        thick = foot + (end - foot) * t,
        past = Math.max(0, k - (steps - 5)) / 5;
      const a = -Math.PI * 0.5 - t * Math.PI * 1.5;
      const middle = new Vector3(
        Math.cos(a) * (r + thick * 0.4),
        Math.sin(a) * (r + thick * 0.4),
        0,
      );
      const out = new Vector3(Math.cos(a), Math.sin(a), 0);
      middle.x += -Math.sin(-a) * past * r * 1.3;
      middle.y += -Math.cos(a) * past * r * 1.3;
      return Array.from({ length: sides }, (_, i) => {
        const b = (i / sides) * Math.PI * 2;
        const n = out
          .clone()
          .multiplyScalar(Math.cos(b))
          .add(new Vector3(0, 0, Math.sin(b)));
        return { n, p: middle.clone().addScaledVector(n, thick) };
      });
    };
    const rings = Array.from({ length: steps + 1 }, (_, k) => ring(k));
    for (let k = 0; k < steps; k++)
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        const [a, b, c, d] = [rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]];
        for (const { n, p } of [a, b, c, a, c, d]) {
          at.push(p.x, p.y, p.z);
          normal.push(n.x, n.y, n.z);
          uv.push(0, 0);
        }
      }
    return build(at, normal, uv);
  });
}

type Spot = [number, number, number];

/**
 * A skin over rings of equally many corners, closed at both ends. A corner leans toward the larger
 * of the faces around it, so broad panels stay flat and only their edges shine.
 */
function loft(rings: Spot[][]) {
  const n = rings[0].length;
  const at = rings.flat(2),
    index: number[] = [];
  for (let k = 0; k + 1 < rings.length; k++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [a, b, c, d] = [k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i];
      index.push(a, b, c, a, c, d);
    }
  // The ends have corners of their own, or they would round the rim twice.
  for (const [k, turn] of [
    [0, true],
    [rings.length - 1, false],
  ] as const) {
    const first = at.length / 3;
    const middle = [0, 1, 2].map((i) => rings[k].reduce((sum, p) => sum + p[i], 0) / n);
    at.push(...middle, ...rings[k].flat());
    for (let i = 0; i < n; i++) {
      const [a, b] = [first + 1 + i, first + 1 + ((i + 1) % n)];
      index.push(first, ...(turn ? [b, a] : [a, b]));
    }
  }
  const skin = new BufferGeometry();
  skin.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  skin.setAttribute('uv', new BufferAttribute(new Float32Array((at.length / 3) * 2), 2));
  let volume = 0;
  const corner = (i: number) => new Vector3().fromArray(at, index[i] * 3);
  for (let i = 0; i < index.length; i += 3)
    volume += corner(i).dot(corner(i + 1).cross(corner(i + 2)));
  if (volume < 0) index.reverse();
  skin.setIndex(index);
  skin.computeVertexNormals();
  return skin;
}

/** A rectangle with round corners, `inset` smaller all round. */
function outline(w: number, h: number, round: number, { inset = 0, crown = 0, top = 1 } = {}) {
  const [a, b] = [Math.max(0.004, w / 2 - inset), Math.max(0.004, h / 2 - inset)];
  const r = Math.min(Math.max(0.003, round - inset * 0.5), a, b);
  const ring: [number, number][] = [];
  const steps = 5;
  for (let q = 0; q < 4; q++) {
    const [sx, sy] = [q === 0 || q === 3 ? 1 : -1, q < 2 ? 1 : -1];
    for (let i = 0; i <= steps; i++) {
      const t = ((q + i / steps) * Math.PI) / 2;
      ring.push([sx * (a - r) + r * Math.cos(t), sy * (b - r) + r * Math.sin(t)]);
    }
    // A few more along top and foot, for the crown to bend.
    if (q % 2 === 0) for (const u of [0.6, 0.2, -0.2, -0.6]) ring.push([sx * u * (a - r), sy * b]);
  }
  return ring.map(([x, y]): [number, number] => [
    x * (1 + (top - 1) * (y / h + 0.5)),
    y + (y > 0 ? crown * (1 - (x / a) ** 2) * (y / b) : 0),
  ]);
}

/** One cut through a body: where it is, its size, and how round its corners are. */
export interface Cut {
  z: number;
  y?: number;
  w: number;
  h: number;
  r: number;
  /** How far the top bulges. */
  crown?: number;
  /** How wide the top is, compared with the foot. */
  top?: number;
}

/** A pressed body panel, drawn over its cuts from back to front, with ends rounded by `end`. */
export function hull(cuts: Cut[], end = 0.06) {
  return keep(`hull${JSON.stringify(cuts)},${end}`, () => {
    const rings: Spot[][] = [];
    const ring = ({ z, y = 0, w, h, r, crown, top }: Cut, inset: number, shift: number) =>
      rings.push(
        outline(w, h, r, { inset, crown, top }).map(([x, v]): Spot => [x, y + v, z + shift]),
      );
    const turns = [0, 0.32, 0.62, 0.86, 1].map((t) => (t * Math.PI) / 2);
    const [first, last] = [cuts[0], cuts[cuts.length - 1]];
    for (const t of turns) ring(first, end * (1 - Math.sin(t)), end * (1 - Math.cos(t)));
    for (const cut of cuts.slice(1, -1)) ring(cut, 0, 0);
    for (const t of [...turns].reverse())
      ring(last, end * (1 - Math.sin(t)), -end * (1 - Math.cos(t)));
    return loft(rings);
  });
}

/** A mudguard: a crowned plate bent round the axle along x, between two angles from the front. */
export function arch(r: number, thick: number, wide: number, from: number, to: number, crown = 0) {
  return keep(`arch${[r, thick, wide, from, to, crown]}`, () => {
    const steps = Math.max(6, Math.round((to - from) * 9));
    const rings: Spot[][] = [];
    for (let i = -1; i <= steps + 1; i++) {
      const last = i < 0 || i > steps;
      const a = from + ((to - from) * Math.min(steps, Math.max(0, i))) / steps;
      // Both ends are rounded, so that the lip catches the light.
      const reach = (last ? 0 : i === 0 || i === steps ? -0.02 : 0) * (i > steps / 2 ? 1 : -1);
      rings.push(
        outline(wide, thick, thick * 0.45, { inset: last ? thick * 0.3 : 0, crown }).map(
          ([x, v]): Spot => {
            const rho = r + thick / 2 + v,
              b = a - reach / r;
            return [x, Math.sin(b) * rho, Math.cos(b) * rho];
          },
        ),
      );
    }
    return loft(rings);
  });
}

/** A plate cut to an outline. Bends shine round where they are gentle, as in rolled steel. */
export function plate(outline: [number, number][], width: number, bevel: number) {
  return keep(`plate${outline.flat().join()},${width},${bevel}`, () => {
    const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
    const flat = new ExtrudeGeometry(shape, {
      depth: width,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
    });
    return toCreasedNormals(flat, 0.66);
  });
}

/** A unit ball, to be stretched. */
export const ball = () => keep('ball', () => new SphereGeometry(1, 28, 18));

/** A unit lens that bulges along +z. A picture lies flat on it, as if seen from the front. */
export const lensDome = (square = false) =>
  keep('lens' + square, () => {
    const dome = new SphereGeometry(1, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
    const [at, uv] = [dome.getAttribute('position'), dome.getAttribute('uv')];
    for (let i = 0; i < at.count; i++) {
      const [x, y] = [at.getX(i), at.getY(i)],
        r = Math.hypot(x, y);
      uv.setXY(i, x / 2 + 0.5, y / 2 + 0.5);
      if (!square || !r) continue;
      // Pull the rim out toward the corners of a square with round ones.
      const out = ((Math.abs(x) / r) ** 7 + (Math.abs(y) / r) ** 7) ** (-1 / 7);
      at.setXY(i, x * out, y * out);
    }
    if (square) dome.computeVertexNormals();
    return dome;
  });

/** Triangles with their own flat normals, so that every ground edge catches the light. */
function faceted(triangles: Vector3[][], pair = false) {
  const at: number[] = [],
    normal: number[] = [],
    uv: number[] = [];
  const across = ([a, b, c]: Vector3[]) => b.clone().sub(a).cross(c.clone().sub(a)).normalize();
  triangles.forEach((triangle, i) => {
    const n = across(triangle);
    // Two that make up one bent quad share their light.
    if (pair) n.add(across(triangles[i ^ 1])).normalize();
    for (const p of triangle) {
      at.push(p.x, p.y, p.z);
      normal.push(n.x, n.y, n.z);
      uv.push(p.x, p.z);
    }
  });
  return build(at, normal, uv);
}

/** One section of a mower's knife, riveted at z = 0 and pointing along +z: a plate ground to an edge. */
export function knifeSection(wide: number, long: number, thick: number) {
  return keep(`knife${wide},${long},${thick}`, () => {
    const h = wide / 2;
    const rim: [number, number][] = [
      [-h, -0.12 * long],
      [-h, 0.12 * long],
      [-h * 0.16, long],
      [h * 0.16, long],
      [h, 0.12 * long],
      [h, -0.12 * long],
    ];
    const flat: [number, number][] = [
      [-h * 0.78, -0.12 * long],
      [-h * 0.66, 0.1 * long],
      [-h * 0.05, long * 0.76],
      [h * 0.05, long * 0.76],
      [h * 0.66, 0.1 * long],
      [h * 0.78, -0.12 * long],
    ];
    const low = rim.map(([x, z]) => new Vector3(x, 0, z)),
      high = flat.map(([x, z]) => new Vector3(x, thick, z));
    const triangles: Vector3[][] = [];
    for (let i = 0; i < rim.length; i++) {
      const j = (i + 1) % rim.length;
      triangles.push([low[i], high[j], low[j]].reverse(), [low[i], high[i], high[j]].reverse());
      if (i > 0 && j > 0) {
        triangles.push([high[0], high[i], high[j]]);
        triangles.push([low[0], low[j], low[i]]);
      }
    }
    return faceted(
      triangles.map(([a, b, c]) => facingOut([a, b, c], new Vector3(0, thick / 2, long * 0.3))),
    );
  });
}

/** Turns a triangle of a convex body so that it looks away from the middle. */
function facingOut([a, b, c]: Vector3[], middle: Vector3) {
  const n = b.clone().sub(a).cross(c.clone().sub(a));
  return n.dot(a.clone().sub(middle)) < 0 ? [a, c, b] : [a, b, c];
}

/** A finger of spring steel around x = 0: it leaves its bar upward and bends back, as rakes do. */
export function bentTine(wire: number, long: number, bend: number) {
  return keep(`tine${wire},${long},${bend}`, () => {
    const path = new CatmullRomCurve3([
      new Vector3(0, 0, 0),
      new Vector3(0, long * 0.42, bend * 0.1),
      new Vector3(0, long * 0.78, -bend * 0.3),
      new Vector3(0, long, -bend),
    ]);
    return new TubeGeometry(path, 6, wire, 6, false);
  });
}

/**
 * Vanes that overlap like the leaves of a shutter and together make a funnel along z, from one
 * radius to another. Seen from the front.
 */
export function shutter(count: number, from: [number, number], to: [number, number], lift: number) {
  return keep(`shutter${count},${from},${to},${lift}`, () => {
    const steps = 10,
      span = ((Math.PI * 2) / count) * 1.24,
      [dr, dz] = [to[0] - from[0], to[1] - from[1]],
      slope = Math.hypot(dr, dz);
    const angle = (i: number, u: number, out: number) =>
      (i / count) * Math.PI * 2 + (u + out * 0.22) * span;
    const at: number[] = [],
      normal: number[] = [],
      uv: number[] = [];
    const put = (i: number, u: number, out: number, drop = 0, edge = false) => {
      const a = angle(i, u, out),
        rho = from[0] + dr * out - lift * (1 - u) - drop;
      at.push(Math.sin(a) * rho, Math.cos(a) * rho, from[1] + dz * out + lift * (1 - u));
      // Each leaf is rolled a little tighter than the funnel, so that it catches a light of its own.
      const n = edge ? [0, -1, 0] : [-dz / slope, (u - 0.5) * 0.7, dr / slope],
        l = Math.hypot(...n);
      normal.push(
        (Math.sin(a) * n[0] + Math.cos(a) * n[1]) / l,
        (Math.cos(a) * n[0] - Math.sin(a) * n[1]) / l,
        n[2] / l,
      );
      uv.push(u, out);
    };
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < steps; k++) {
        const [u, v] = [k / steps, (k + 1) / steps];
        put(i, u, 0);
        put(i, v, 0);
        put(i, v, 1);
        put(i, u, 0);
        put(i, v, 1);
        put(i, u, 1);
      }
      // The edge that lies on top of the neighbour.
      put(i, 0, 0, -lift, true);
      put(i, 0, 0, 0, true);
      put(i, 0, 1, 0, true);
      put(i, 0, 0, -lift, true);
      put(i, 0, 1, 0, true);
      put(i, 0, 1, -lift, true);
    }
    return build(at, normal, uv);
  });
}

/** An outline moved inward by `d` along the normals of its edges. */
function inset(outline: [number, number][], d: number) {
  const n = outline.length;
  const area = outline.reduce((sum, [x, y], i) => {
    const [p, q] = outline[(i + 1) % n];
    return sum + x * q - p * y;
  }, 0);
  const lines = outline.map(([x, y], i) => {
    const [p, q] = outline[(i + 1) % n],
      l = Math.hypot(p - x, q - y),
      turn = Math.sign(area);
    const [nx, ny] = [(-(q - y) / l) * turn, ((p - x) / l) * turn];
    return [nx, ny, nx * x + ny * y + d];
  });
  return outline.map((_, i): [number, number] => {
    const [a, b, c] = lines[(i + n - 1) % n],
      [p, q, r] = lines[i];
    const det = a * q - b * p;
    return [(c * q - b * r) / det, (a * r - c * p) / det];
  });
}

/** The raised rim of a plate, open in the middle. */
export function flange(outline: [number, number][], rim: number, proud: number) {
  return keep(`flange${outline.flat().join()},${rim},${proud}`, () => {
    const path = (list: [number, number][]) => list.map(([x, y]) => new Vector2(x, y));
    const shape = new Shape(path(inset(outline, 0.012)));
    shape.holes.push(new Shape(path(inset(outline, rim))));
    const bevel = proud * 0.35;
    return toCreasedNormals(
      new ExtrudeGeometry(shape, {
        depth: proud - bevel,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 1,
      }),
      0.4,
    );
  });
}
