import { BALLOONS, LAYER_COLORS, type BalloonKind } from '../sim/data';

/** The steel of armored balloons. Lighter than their colour in the simulation, which is dust. */
const PLATE = '#a9bbd6';

/**
 * Colours of a balloon, the same in the arena, from the cab and in the interface: the skin and,
 * for one with layers to go, the next layer that shows in its middle. The last layer has none
 * and is a plain round balloon.
 */
export function balloonHues(kind: BalloonKind, layer = 1): { outer: string; inner: string | null } {
  if (kind === 'armored') return { outer: PLATE, inner: null };
  if (kind !== 'layered') return { outer: BALLOONS[kind].color, inner: null };
  return {
    outer: LAYER_COLORS[layer - 1] ?? LAYER_COLORS[0],
    inner: layer > 1 ? LAYER_COLORS[layer - 2] : null,
  };
}
