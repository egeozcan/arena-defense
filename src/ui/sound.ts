import { airOut } from './ambience';
import { ENGINES, IMPACTS, POPS, TAKES, TOOLS, UI, popRecipe } from './foley';
import { getSettings } from './logic/settings';
import { output, syncVolume } from './mixer';
import { rehearse } from './music';
import { sample, strike, warm } from './sampler';

let context: AudioContext | null = null;

/** The one AudioContext of the page. Browsers only let it start after a click or key press. */
export function audioContext() {
  if (getSettings().muted) return null;
  try {
    if (!context) {
      if (navigator.userActivation?.hasBeenActive === false) return null;
      context = new AudioContext({ latencyHint: 'interactive' });
      document.addEventListener('visibilitychange', syncSound);
      prepare(context);
    }
    if (context.state === 'suspended' && !document.hidden) void context.resume();
  } catch {
    return null;
  }
  return context;
}
export function currentContext() {
  return context;
}

/** What is heard first is worked out first. */
function prepare(ctx: AudioContext) {
  // The limiter swallows the first milliseconds after it is built, so it is built before the cue.
  output(ctx);
  warm(
    ctx,
    Object.entries(UI).map(([name, recipe]) => [`ui:${name}`, recipe]),
  );
  rehearse(ctx);
  airOut(ctx);
  for (const [type, { loop }] of Object.entries(ENGINES)) warm(ctx, [[`engine:${type}`, loop]]);
  for (let i = 0; i < POPS; i++) warm(ctx, [[`pop:${i}`, popRecipe(i)]]);
  for (const [kind, render] of [...Object.entries(TOOLS), ...Object.entries(IMPACTS)])
    for (let take = 0; take < TAKES; take++)
      warm(ctx, [[`hit:${kind}:${take}`, (sr) => render(sr, take)]]);
}

let sleep: ReturnType<typeof setTimeout> | undefined;
/** Follows the settings and the tab: fades out and sleeps when nothing should be heard. */
export function syncSound() {
  if (!getSettings().muted) audioContext();
  const ctx = context;
  if (!ctx) return;
  const quiet = getSettings().muted || document.hidden;
  syncVolume(ctx, quiet);
  clearTimeout(sleep);
  if (quiet) sleep = setTimeout(() => void ctx.suspend(), 200);
  else void ctx.resume();
}

export type UiSound = keyof typeof UI;
let hovered = 0;
export function playUi(name: UiSound) {
  const ctx = audioContext();
  if (!ctx) return;
  if (name === 'hover') {
    if (ctx.currentTime - hovered < 0.07) return;
    hovered = ctx.currentTime;
  }
  strike(ctx, sample(ctx, `ui:${name}`, UI[name]), { to: output(ctx), gain: 1 });
}
