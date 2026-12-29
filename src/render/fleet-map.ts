import { type BufferGeometry, Vector3 } from 'three';
import type { SafeArea } from './ArenaScene';

/** Camera, poses and aiming settle at priority 0. Picture draws at 1 on both quality settings. */
export const FRAME = {
  clearance: 0.05,
  size: 0.075,
  survey: 0.1,
  balloons: 0.2,
  names: 0.3,
  words: 0.4,
} as const;

const CELL = 0.3; // Metres.
const SIDE = 512; // Bit masking requires a power of two. 153.6 m spans the whole scene.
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
  private readonly ownerStamp = new Uint16Array(SIDE * SIDE);
  private readonly last = new Uint8Array(SIDE * SIDE);
  private readonly depth = new Float32Array(SIDE * SIDE);
  private readonly reservedStamp = new Uint16Array(SIDE * SIDE);
  private stamp = 0;
  private viewport?: {
    x: number;
    y: number;
    zoom: number;
    width: number;
    height: number;
    hud?: SafeArea;
  };
  private readonly shared = new Map<number, number>();

  begin() {
    this.viewport = undefined;
    this.patches.length = 0;
    this.shared.clear();
    if (++this.stamp === 0xffff) {
      this.ownerStamp.fill(0);
      this.reservedStamp.fill(0);
      this.stamp = 1;
    }
  }

  /** Pixel position of the arena origin, with pan, zoom and view offset already applied. */
  view(x: number, y: number, zoom: number, width: number, height: number, hud?: SafeArea) {
    this.viewport = { x, y, zoom, width, height, hud };
  }

  private outside(left: number, right: number, bottom: number, top: number) {
    if (!this.viewport) return false;
    const { x, y, zoom, width, height, hud } = this.viewport;
    const x0 = x + left * zoom,
      x1 = x + right * zoom;
    const y0 = y - top * zoom,
      y1 = y - bottom * zoom;
    if (x0 < 0 || y0 < 0 || x1 > width || y1 > height) return true;
    if (!hud) return false;
    if (!hud.zones)
      return x0 < hud.left || x1 > width - hud.right || y0 < hud.top || y1 > height - hud.bottom;
    for (const zone of hud.zones) {
      const start =
        zone.align === 'left' ? 0 : (width - zone.width) * (zone.align === 'center' ? 0.5 : 1);
      if (x0 >= start + zone.width || x1 <= start) continue;
      if (zone.edge === 'top' ? y0 < zone.depth : y1 > height - zone.depth) return true;
    }
    return false;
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

  dot(u: number, v: number, depth = 0) {
    const mine = this.patches.length,
      patch = this.patches[mine - 1],
      stamp = this.stamp;
    patch.left = Math.min(patch.left, u);
    patch.right = Math.max(patch.right, u);
    patch.bottom = Math.min(patch.bottom, v);
    patch.top = Math.max(patch.top, v);
    // A dot reaches half a cell each way, so that thin booms leave no gaps.
    const x = Math.floor(u / CELL - 0.5),
      y = Math.floor(v / CELL - 0.5);
    const { owner, ownerStamp, last, depth: depths } = this;
    for (let j = y; j <= y + 1; j++) {
      const row = (j & (SIDE - 1)) * SIDE;
      for (let i = x; i <= x + 1; i++) {
        const cell = (i & (SIDE - 1)) + row;
        const fresh = ownerStamp[cell] === stamp;
        const other = fresh ? owner[cell] : 0;
        // Count each shared cell once per vehicle, independent of how finely the
        // two meshes were tessellated. Keep the nearest owner for name pointers.
        if (other && last[cell] !== mine) {
          const pair = other * 256 + mine;
          this.shared.set(pair, (this.shared.get(pair) ?? 0) + 1);
        }
        last[cell] = mine;
        if (!other || depth > depths[cell]) {
          depths[cell] = depth;
          owner[cell] = mine;
          ownerStamp[cell] = stamp;
        }
      }
    }
  }

  /** Reserve a balloon or a name without making it count as part of a vehicle. */
  reserve(left: number, right: number, bottom: number, top: number) {
    const end = Math.floor(right / CELL),
      last = Math.floor(top / CELL),
      stamp = this.stamp,
      reserved = this.reservedStamp;
    for (let y = Math.floor(bottom / CELL); y <= last; y++) {
      const row = (y & (SIDE - 1)) * SIDE;
      for (let x = Math.floor(left / CELL); x <= end; x++) reserved[(x & (SIDE - 1)) + row] = stamp;
    }
  }

  /** Include the partial cells on every edge, even for a box smaller than one cell. */
  occupied(left: number, right: number, bottom: number, top: number) {
    if (this.outside(left, right, bottom, top)) return true;
    const end = Math.floor(right / CELL),
      last = Math.floor(top / CELL),
      stamp = this.stamp,
      { ownerStamp, reservedStamp } = this;
    for (let y = Math.floor(bottom / CELL); y <= last; y++) {
      const row = (y & (SIDE - 1)) * SIDE;
      for (let x = Math.floor(left / CELL); x <= end; x++) {
        const cell = (x & (SIDE - 1)) + row;
        if (ownerStamp[cell] === stamp || reservedStamp[cell] === stamp) return true;
      }
    }
    return false;
  }

  /** The vehicle seen at a point, as an index into `patches`, or -1. */
  at(u: number, v: number) {
    const cell = this.cell(u, v);
    return this.ownerStamp[cell] === this.stamp ? this.owner[cell] - 1 : -1;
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

  /** Fraction of a sprite that would hide the fleet. Only count actual foreground
   * overlap. The GPU still resolves the precise edges of every solid. */
  inFront(u: number, v: number, depth: number, wide: number, tall: number) {
    let count = 0;
    const stamp = this.stamp,
      { ownerStamp, depth: depths } = this;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const cell = this.cell(u + dx * wide * 0.65, v + dy * tall * 0.65);
        if (ownerStamp[cell] === stamp && depth > depths[cell]) count++;
      }
    return count / 9;
  }
}
