import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
} from 'three';
import { Random } from '../sim/data';

const SIZE = 512,
  /** Cushions along one edge. */
  CELLS = 20;

/** How high the skin stands at each point: cushions of uneven size with creases between them. */
function relief() {
  const rng = new Random(83),
    spots = Array.from({ length: CELLS * CELLS }, () => [
      rng.next() * 0.9,
      rng.next() * 0.9,
      0.75 + rng.next() * 0.5,
    ]),
    high = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const [u, v] = [(x / SIZE) * CELLS, (y / SIZE) * CELLS],
        [i, j] = [Math.floor(u), Math.floor(v)];
      let first = 9,
        second = 9;
      for (let b = -2; b <= 2; b++)
        for (let a = -2; a <= 2; a++) {
          const [sx, sy, size] =
            spots[((j + b + CELLS) % CELLS) * CELLS + ((i + a + CELLS) % CELLS)];
          const d = Math.hypot(i + a + sx - u, j + b + sy - v) / size;
          if (d < first) [second, first] = [first, d];
          else if (d < second) second = d;
        }
      const edge = Math.min(1, (second - first) / 0.42);
      high[y * SIZE + x] = (1 - (1 - edge) ** 2) * (0.86 + 0.14 * (1 - first));
    }
  return high;
}

let made: DataTexture | undefined;
/**
 * The hide of padded things: its slope along u and v, and its height. It is a picture and not
 * worked out in the shader, so that it turns into an even tone by itself where it gets small.
 */
export function leatherTexture() {
  if (made) return made;
  const high = relief(),
    pixels = new Uint8Array(SIZE * SIZE * 4),
    at = (x: number, y: number) => high[(y & (SIZE - 1)) * SIZE + (x & (SIZE - 1))];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const slope = (d: number) => Math.min(255, Math.max(0, 128 + d * 420));
      pixels.set(
        [
          slope(at(x + 1, y) - at(x - 1, y)),
          slope(at(x, y + 1) - at(x, y - 1)),
          at(x, y) * 255,
          255,
        ],
        (y * SIZE + x) * 4,
      );
    }
  made = new DataTexture(pixels, SIZE, SIZE, RGBAFormat);
  made.wrapS = made.wrapT = RepeatWrapping;
  made.minFilter = LinearMipmapLinearFilter;
  made.magFilter = LinearFilter;
  made.generateMipmaps = true;
  made.anisotropy = 8;
  made.needsUpdate = true;
  return made;
}
