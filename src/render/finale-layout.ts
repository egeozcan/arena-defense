import {
  Box3,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  Vector3,
} from 'three';
import type { OwnedVehicle } from '../sim/data';

// Pure staging: who stands where, and how far back the camera has to go.

/** Shares of the screen, from the top left, that the subject has to fill. */
export interface Frame {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export interface Lens {
  /** Camera position. It looks straight along -z, so upright things stay upright. */
  x: number;
  y: number;
  z: number;
  /** Height of the view at distance 1. */
  tall: number;
  aspect: number;
  /** The picture slides by these shares of the screen instead of turning the camera. */
  shiftX: number;
  shiftY: number;
}
export interface Spot {
  x: number;
  y: number;
  z: number;
  turn: number;
}

export function lensFor(points: Vector3[], frame: Frame, fov: number, aspect: number, eye: number) {
  const tall = 2 * Math.tan((fov * Math.PI) / 360),
    wide = tall * aspect;
  let front = -Infinity,
    x0 = Infinity,
    x1 = -Infinity;
  for (const p of points) {
    front = Math.max(front, p.z);
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
  }
  const x = (x0 + x1) / 2;
  const bounds = { u0: 0, u1: 0, v0: 0, v1: 0 };
  const project = (z: number) => {
    bounds.u0 = bounds.v0 = Infinity;
    bounds.u1 = bounds.v1 = -Infinity;
    for (const p of points) {
      const u = (p.x - x) / (z - p.z) / wide,
        v = (p.y - eye) / (z - p.z) / tall;
      bounds.u0 = Math.min(bounds.u0, u);
      bounds.u1 = Math.max(bounds.u1, u);
      bounds.v0 = Math.min(bounds.v0, v);
      bounds.v1 = Math.max(bounds.v1, v);
    }
    return bounds;
  };
  let near = front + 1,
    far = front + 120;
  for (let i = 0; i < 30; i++) {
    const z = (near + far) / 2,
      b = project(z);
    if (b.u1 - b.u0 <= frame.right - frame.left && b.v1 - b.v0 <= frame.bottom - frame.top) far = z;
    else near = z;
  }
  const b = project(far);
  const lens: Lens = {
    x,
    y: eye,
    z: far,
    tall,
    aspect,
    shiftX: (frame.left + frame.right) / 2 - 0.5 - (b.u0 + b.u1) / 2,
    // Wheels stand on the lower line of the frame; spare room stays above.
    shiftY: frame.bottom - 0.5 + b.v0,
  };
  return lens;
}

/** The world point seen at a place on the screen, at a distance in front of the camera. */
export function onScreen(lens: Lens, sx: number, sy: number, distance: number) {
  return new Vector3(
    lens.x + (sx - 0.5 - lens.shiftX) * lens.tall * lens.aspect * distance,
    lens.y + (0.5 + lens.shiftY - sy) * lens.tall * distance,
    lens.z - distance,
  );
}

/** Room a parked model takes in its own space, without its painted ground shadow. */
export interface Extent {
  box: Box3;
  /** Outermost points, for fitting the picture tightly around it. */
  hull: Vector3[];
}
const DIRECTIONS = [-1, 0, 1].flatMap((up) =>
  Array.from({ length: 12 }, (_, i) =>
    new Vector3(Math.sin((i * Math.PI) / 6), up, Math.cos((i * Math.PI) / 6)).normalize(),
  ),
);
const SAMPLES = 2500;

export function measure(model: Object3D): Extent {
  const box = new Box3(),
    toLocal = new Matrix4(),
    toModel = new Matrix4(),
    p = new Vector3();
  const hull = DIRECTIONS.map(() => new Vector3());
  const reach = DIRECTIONS.map(() => -Infinity);
  const meshes: Mesh[] = [];
  let total = 0;
  model.updateWorldMatrix(true, true);
  toLocal.copy(model.matrixWorld).invert();
  model.traverseVisible((object) => {
    if (!(object instanceof Mesh) || object.material instanceof MeshBasicMaterial) return;
    if (object instanceof InstancedMesh) return;
    meshes.push(object);
    total += object.geometry.attributes.position.count;
  });
  // Models hold up to 40,000 vertices; an even sample finds the outline just as well.
  const stride = Math.max(1, Math.floor(total / SAMPLES)) | 1;
  for (const mesh of meshes) {
    const at = mesh.geometry.attributes.position;
    toModel.multiplyMatrices(toLocal, mesh.matrixWorld);
    for (let i = 0; i < at.count; i += stride) {
      p.fromBufferAttribute(at, i).applyMatrix4(toModel);
      box.expandByPoint(p);
      DIRECTIONS.forEach((direction, k) => {
        const d = p.dot(direction);
        if (d <= reach[k]) return;
        reach[k] = d;
        hull[k].copy(p);
      });
    }
  }
  if (box.isEmpty()) box.set(new Vector3(-1.2, 0, -1.5), new Vector3(1.2, 2.6, 1.5));
  return { box, hull };
}

/**
 * The outline of a vehicle standing at a spot. Whatever reaches out further than `arm` to
 * the sides, such as a spray boom, may leave the picture.
 */
export function outline({ hull }: Extent, { x, y, z, turn }: Spot, arm = Infinity) {
  const c = Math.cos(turn),
    s = Math.sin(turn);
  return hull.map((p) => {
    const side = Math.max(-arm, Math.min(arm, p.x));
    return new Vector3(x + side * c + p.z * s, y + p.y, z - side * s + p.z * c);
  });
}

/** The named vehicle first, or failing that the one the player put most work into. */
export function paradeOrder(fleet: OwnedVehicle[], heroId?: number) {
  const work = (v: OwnedVehicle) =>
    v.id === heroId ? Infinity : v.spent + Object.values(v.upgrades).reduce((a, b) => a + b, 0);
  return [...fleet].sort((a, b) => work(b) - work(a));
}

export const PODIUM = 0.42;

/** From this height on a machine is all boom, and belongs on the right of the picture. */
const TALL = 5;
const HERO_TURN = -0.5;

/**
 * A team photograph that rises from left to right: the hero out in front on the podium, the
 * others shoulder to shoulder in rows behind, each by size, so that the tall booms close the
 * picture on the right and its left stays free for the title.
 */
export function paradeSpots(extents: Extent[]): Spot[] {
  const crowd = extents.length - 1;
  const width = (i: number) => extents[i].box.max.x - extents[i].box.min.x;
  const height = (i: number) => extents[i].box.max.y;
  const towering = height(0) > TALL;
  // A boom that led to the left would point into the title.
  const spots: Spot[] = [{ x: 0, y: PODIUM, z: 0, turn: towering ? -HERO_TURN : HERO_TURN }];
  const others = extents.map((_, i) => i).slice(1);
  if (!crowd) return spots;
  others.sort((a, b) => height(a) - height(b));
  const rows = crowd <= 4 ? 1 : crowd <= 9 ? 2 : 3;
  let start = 0,
    back = crowd === 1 ? -1.6 : -3.7;
  for (let row = 0; row < rows; row++) {
    // Rows grow toward the back, where the view is wider.
    const share = [[1], [0.45, 1], [0.28, 0.6, 1]][rows - 1][row];
    const end = Math.round(others.length * share);
    const line = others.slice(start, end);
    start = end;
    const room = line.map((i) => Math.min(3.5, Math.max(2.5, width(i) * 0.8)));
    // The front row opens in the middle, so the hero hides nobody.
    const gap = row === 0 && line.length > 1 && !towering ? Math.min(3.4, width(0) * 0.75) : 0;
    const total = room.reduce((a, b) => a + b, gap);
    // Beside a hero that towers over them all, everybody stands on its low side.
    let x = crowd === 1 ? (towering ? -4.6 : 1.9) : towering ? -total + 0.6 : -total / 2;
    line.forEach((i, k) => {
      if (k === Math.ceil(line.length / 2)) x += gap;
      const at = x + room[k] / 2;
      x += room[k];
      spots[i] = {
        x: at,
        y: 0,
        // The right end comes forward, and neighbours stand half a step apart. Long arms
        // stay behind, where they cover nobody.
        z:
          back +
          Math.min(2.6, (Math.max(0, at) / 9) ** 2 * 2.4) -
          (width(i) > 5 ? 1.8 : (k % 2) * 0.8),
        turn: height(i) > TALL ? -0.04 : -0.14 - at * 0.05,
      };
    });
    back -= 4.5;
  }
  // Three rows need the depth of the floor: everybody takes a step forward.
  if (rows > 2) for (const spot of spots) spot.z += 2.6;
  return spots;
}

/**
 * The lens on its way to the final picture: `along` is 1 close to the ground and near the hero,
 * 0 at the end. The leftmost vehicle keeps its place on the screen all the while, so the side
 * of the title stays free, and the tall machines come into the picture from the right.
 */
export function arriving(lens: Lens, points: Vector3[], along: number): Lens {
  const edge = (y: number, z: number) => {
    let left = Infinity,
      low = Infinity;
    for (const p of points) {
      left = Math.min(left, (p.x - lens.x) / (z - p.z) / lens.tall / lens.aspect);
      low = Math.min(low, (p.y - y) / (z - p.z) / lens.tall);
    }
    return { left, low };
  };
  const y = lens.y - along * (lens.y - 1.1),
    z = lens.z * (1 - along * 0.42);
  const [goal, now] = [edge(lens.y, lens.z), edge(y, z)];
  return {
    ...lens,
    y,
    z,
    shiftX: lens.shiftX + goal.left - now.left,
    shiftY: lens.shiftY - goal.low + now.low,
  };
}
