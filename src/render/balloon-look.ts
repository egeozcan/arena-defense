import type { Group, OrthographicCamera } from 'three';
import { BALLOONS, type BalloonKind } from '../sim/data';
import { balloonHues } from './balloon-paint';
import { rgb } from './sprites';

// Width and height of each kind relative to its physical radius.
export const BUILD: Record<BalloonKind, [number, number]> = {
  basic: [1, 1.12],
  layered: [1.02, 1.08],
  armored: [1, 1],
  high: [0.98, 1.36],
  carrier: [1.04, 1.1],
};
// The overview enlarges small balloons most: they are the ones that vanish.
const OVERVIEW: Record<BalloonKind, number> = {
  basic: 1.5,
  layered: 1.35,
  armored: 1.2,
  high: 1.6,
  carrier: 1.5,
};
export interface BalloonLook {
  kind: BalloonKind;
  layer: number;
  armor: boolean;
  fleeing: boolean;
  heading: number;
  /** Tie-break the front row within the batch without moving it through solid scenery. */
  sortLift?: number;
}

/** What draws balloons, all in a few draw calls: solid ones for the cab, pictures from above. */
export interface BalloonDrawer {
  readonly group: Group;
  begin(): void;
  /** `width` and `height` are half extents; the other numbers run from 0 to 1. */
  add(
    b: BalloonLook,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    tilt: number,
    flash?: number,
    dim?: number,
    outline?: number,
    regen?: number,
    seed?: number,
    /** How crowded it is here, how deep in the pile, and how glassy it is close to the seat. */
    tight?: number,
    shade?: number,
    veil?: number,
    /** Size of the fittings: glass balloons lose theirs. */
    fittings?: number,
  ): void;
  commit(time: number, width: number, height: number, camera: OrthographicCamera): void;
  dispose(): void;
}

/** Display colours of the skin and of what waits inside. The last layer is a plain balloon. */
export function balloonPaint(b: Pick<BalloonLook, 'kind' | 'layer'>) {
  const { outer, inner } = balloonHues(b.kind, b.layer);
  return {
    body: rgb(outer),
    inner: rgb(inner ?? outer),
    plain: b.kind === 'layered' && !inner,
  };
}

/** Drawn half width and half height. `boost` runs from 0 (true size) to 1 (overview size). */
export function balloonSize(kind: BalloonKind, boost: number): [number, number] {
  const r = BALLOONS[kind].radius * (1 + (OVERVIEW[kind] - 1) * boost);
  return [r * BUILD[kind][0], r * BUILD[kind][1]];
}
/** Height at which to draw the centre: enlarged balloons grow upward, clear of the floor. */
export function balloonLift(kind: BalloonKind, y: number, boost: number) {
  const [, tall] = balloonSize(kind, boost);
  const [, actual] = balloonSize(kind, 0);
  const lifted = y + (tall - actual) * 0.6;
  return lifted + (Math.max(lifted, tall * 1.05 + 0.1) - lifted) * boost;
}
