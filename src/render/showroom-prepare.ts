import { runBetweenFrames } from './slicer';

let running: Promise<void> | null = null;
let released = 0;

/**
 * Builds the garage ahead of time: its code, geometry, textures and shaders, in slices of a few ms
 * between frames. Call it as early as you like and as often as you like, also during combat; it
 * does nothing while it is under way or when the garage is ready. Opening the garage before that is
 * safe: `Showroom` then does the rest in one go.
 *
 * Never rejects. If something goes wrong the garage is built when it is opened.
 */
export function prepareGarage(): Promise<void> {
  if (running) return running;
  const mine = prepare().finally(() => {
    if (running === mine) running = null;
  });
  return (running = mine);
}

async function prepare() {
  const wanted = released;
  try {
    const [{ openStudio }] = await Promise.all([import('./showroom-studio'), import('./Showroom')]);
    if (wanted === released) await runBetweenFrames(openStudio().work);
  } catch (error) {
    console.warn('The garage could not be prepared', error);
    await releaseGarage();
  }
}

/**
 * Stops a preparation and frees everything the garage holds, about 80 MB on the graphics card.
 * Ignored while the garage is on screen.
 */
export async function releaseGarage() {
  released++;
  running = null;
  try {
    (await import('./showroom-studio')).closeStudio();
  } catch {
    // Without its code there is nothing to free.
  }
}
