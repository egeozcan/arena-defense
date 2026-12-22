import { type BufferGeometry, Vector3 } from 'three';

const CELL = 0.3; // Metres.
const SIDE = 384; // Cells wrap round, further away than anything the camera shows.
const SPACING = 0.28;
/** How often two vehicles have to meet in a cell before their outlines count as overlapping. */
const SHARED = 8;

const dots = new WeakMap<BufferGeometry, Float32Array>();

/** Points all over the surface of a solid, close enough together to leave no hole. */
export function surfaceDots(geometry: BufferGeometry) {
  let list = dots.get(geometry);
  if (list) return list;
  const at = geometry.attributes.position,
    order = geometry.index,
    count = order ? order.count : at.count;
  const seen = new Map<string, number[]>();
  const [a, b, c, p] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i + 2 < count; i += 3) {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(at, order ? order.getX(i + k) : i + k));
    const steps = Math.ceil(
      Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / SPACING || 1,
    );
    for (let u = 0; u <= steps; u++)
      for (let v = 0; u + v <= steps; v++) {
        p.copy(a)
          .multiplyScalar((steps - u - v) / steps)
          .addScaledVector(b, u / steps)
          .addScaledVector(c, v / steps);
        const key = [p.x, p.y, p.z].map((n) => Math.round(n / SPACING)).join();
        if (!seen.has(key)) seen.set(key, p.toArray());
      }
  }
  dots.set(geometry, (list = new Float32Array([...seen.values()].flat())));
  return list;
}

/** What one vehicle takes up on the screen, in metres to the right of and above the origin. */
export interface Patch {
  id: number;
  left: number;
  right: number;
  bottom: number;
  top: number;
}

/**
 * A coarse picture of the fleet as the overview sees it: which vehicles overlap, what is hidden
 * behind one, and where there is room for a name.
 */
export class FleetMap {
  readonly patches: Patch[] = [];
  private readonly owner = new Uint8Array(SIDE * SIDE);
  private readonly shared = new Map<number, number>();

  begin() {
    this.patches.length = 0;
    this.owner.fill(0);
    this.shared.clear();
  }

  /** Starts the next vehicle; the points that follow belong to it. */
  vehicle(id: number) {
    this.patches.push({
      id,
      left: Infinity,
      right: -Infinity,
      bottom: Infinity,
      top: -Infinity,
    });
  }

  private cell(u: number, v: number) {
    return (Math.floor(u / CELL) & (SIDE - 1)) + (Math.floor(v / CELL) & (SIDE - 1)) * SIDE;
  }

  dot(u: number, v: number) {
    const mine = this.patches.length,
      patch = this.patches[mine - 1];
    patch.left = Math.min(patch.left, u);
    patch.right = Math.max(patch.right, u);
    patch.bottom = Math.min(patch.bottom, v);
    patch.top = Math.max(patch.top, v);
    // A dot reaches half a cell each way, so that thin booms leave no gaps.
    for (const du of [-CELL / 2, CELL / 2])
      for (const dv of [-CELL / 2, CELL / 2]) {
        const cell = this.cell(u + du, v + dv),
          other = this.owner[cell];
        if (!other) this.owner[cell] = mine;
        else if (other !== mine) {
          const pair = other * 256 + mine;
          this.shared.set(pair, (this.shared.get(pair) ?? 0) + 1);
        }
      }
  }

  /** The vehicle seen at a point, as an index into `patches`, or -1. */
  at(u: number, v: number) {
    return this.owner[this.cell(u, v)] - 1;
  }

  /** Ids of all vehicles whose outline runs into that of another, leaving `but` out of it. */
  crossed(out = new Set<number>(), but = NaN) {
    out.clear();
    for (const [pair, times] of this.shared)
      if (times >= SHARED) {
        const [a, b] = [this.patches[(pair >> 8) - 1].id, this.patches[(pair & 255) - 1].id];
        if (a !== but && b !== but) out.add(a).add(b);
      }
    return out;
  }

  /** How much of a box lies over the vehicle itself and over others, from 0 to 1 each. */
  cover(id: number, left: number, right: number, bottom: number, top: number) {
    let own = 0,
      others = 0,
      all = 0;
    for (let u = left + CELL / 2; u < right; u += CELL)
      for (let v = bottom + CELL / 2; v < top; v += CELL) {
        const seen = this.at(u, v);
        all++;
        if (seen < 0) continue;
        if (this.patches[seen].id === id) own++;
        else others++;
      }
    return all ? { own: own / all, others: others / all } : { own: 0, others: 0 };
  }
}
