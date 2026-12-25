import { Vector2, Vector3 } from 'three';

/** Where the sun stands, for materials that cast light or shade of their own making. */
export const sunlight = {
  /** Toward the sun. */
  uSun: { value: new Vector3(-0.49, 0.78, 0.39).normalize() },
  /** The same way on the floor, as it runs on a painting of it: right, and up the canvas. */
  uSunFlat: { value: new Vector2(-0.86, -0.5) },
};

export function turnSun([x, y, z]: [number, number, number]) {
  sunlight.uSun.value.set(x, y, z).normalize();
  sunlight.uSunFlat.value.set(x, -z).normalize();
}
