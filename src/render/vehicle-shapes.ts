import { BufferAttribute, BufferGeometry, CatmullRomCurve3, TubeGeometry, Vector3 } from 'three';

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
    const at: number[] = [],
      normal: number[] = [],
      uv: number[] = [];
    const rungs = 6;
    const ring = (k: number) => {
      const t = k / rungs,
        r = root + (tip - root) * t,
        twist = 0.95 - t * 0.5,
        wide = chord * (0.55 + 0.45 * Math.sin(Math.PI * (0.2 + t * 0.6)));
      const [c, s] = [Math.cos(twist), Math.sin(twist)];
      const spot = (x: number, z: number) => new Vector3(x * c - z * s, r, x * s + z * c);
      return [spot(-wide / 2, 0), spot(0, chord * 0.07), spot(wide / 2, 0), spot(0, -chord * 0.03)];
    };
    for (let k = 0; k < rungs; k++) {
      const [a, b] = [ring(k), ring(k + 1)];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const n = b[i].clone().sub(a[i]).cross(a[j].clone().sub(a[i])).normalize();
        for (const p of [a[i], b[i], b[j], a[i], b[j], a[j]]) {
          at.push(p.x, p.y, p.z);
          normal.push(n.x, n.y, n.z);
          uv.push(0, 0);
        }
      }
    }
    return build(at, normal, uv);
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
