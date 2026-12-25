import { Color } from 'three';

/**
 * What a lamp makes of the boards round it, in a room the sun never reaches: brightest right
 * beside it and falling off with the distance. Gives the colour of a board by where it is.
 */
export function lamplight(
  [lx, ly, lz]: [number, number, number],
  { dim, warm, reach = 2.4 }: { dim: string; warm: string; reach?: number },
) {
  const [dark, bright, tone] = [new Color(dim), new Color(warm), new Color()];
  return (x: number, y: number, z: number, chance: number) => {
    const far = Math.hypot(x - lx, y - ly, z - lz) / reach;
    const light = Math.min(1, 1.1 / (far * far + 0.25)) * (0.8 + 0.2 * chance);
    return `#${tone.copy(dark).lerp(bright, light).getHexString()}`;
  };
}
