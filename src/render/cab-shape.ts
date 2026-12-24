import { MathUtils } from 'three';
import type { VehicleKind } from '../sim/data';
import type { Bend } from './bend';
import { cabLayout } from './vehicle-appearance';

interface CabShape {
  /** How much wider the cab is at its roof than at its floor. */
  flare: number;
  /** Metres that the top of the windscreen lies behind its foot; negative hangs out over it. */
  rake: number;
  /** Metres that the top of the rear window leans forward. */
  tail: number;
  /** How much the sides and the windscreen swell at half height. */
  belly: number;
}
/** Every cab is built from the same frames, but no two workshops have set them up alike. */
const SHAPES: Record<VehicleKind, CabShape> = {
  // A glasshouse that hangs out over the header.
  harvester: { flare: 0.13, rake: -0.17, tail: 0.02, belly: 0 },
  // A bubble.
  sprayer: { flare: -0.12, rake: 0.13, tail: 0.1, belly: 0.13 },
  // Chopped low like a hot rod.
  baler: { flare: -0.2, rake: 0.2, tail: 0.02, belly: 0.03 },
  // Drawn out by the wind.
  blower: { flare: -0.17, rake: 0.32, tail: -0.05, belly: 0.05 },
  excavator: { flare: 0.1, rake: 0.13, tail: 0, belly: 0 },
  // Looks up along its boom.
  crane: { flare: 0.06, rake: -0.17, tail: 0.1, belly: 0 },
  // A tent of heavy plate.
  bulldozer: { flare: -0.2, rake: 0.13, tail: 0.13, belly: 0 },
  // A blunt nose that pushes the road ahead of it.
  mixer: { flare: -0.09, rake: 0.05, tail: 0, belly: 0.09 },
};

/** The bend for whatever is mounted at `cabLayout`. `tall` is the scale of its heights. */
export function cabBend(kind: VehicleKind, tall = 1, strong = 1): Bend {
  const [flare, rake, tail, belly] = [
      SHAPES[kind].flare * strong,
      SHAPES[kind].rake * strong,
      SHAPES[kind].tail * strong,
      SHAPES[kind].belly * strong,
    ],
    { narrow } = cabLayout(kind);
  return (p) => {
    const t = MathUtils.clamp((p.y / tall - 0.24) / 0.72, 0, 1),
      swell = belly * Math.sin(t * Math.PI),
      front = MathUtils.clamp((p.z + 0.42) / 0.84, 0, 1),
      wide = 1 + flare * t + swell;
    // On the crawlers the boom moves along the inner side, so that one stays upright.
    p.x *= narrow && p.x > 0 ? Math.min(1, wide) : wide;
    p.z += -rake * t * front + tail * t * (1 - front) + swell * (front * 2 - 1);
  };
}
