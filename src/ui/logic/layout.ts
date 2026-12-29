import type { SafeArea } from '../../render/ArenaScene';
import type { ClearZone } from '../../render/follow-camera';

/** Which parts of the screen the interface covers, in rem, per kind of view. */
const INSETS = {
  title: { left: 0, right: 0, top: 0, bottom: 0 },
  deploy: { left: 24.75, right: 20, top: 8, bottom: 12.5 },
  // The whole arena at rest. In a fight the camera goes closer and minds the zones below.
  combat: { left: 2, right: 20, top: 10.5, bottom: 9.25 },
  abilities: { left: 4, right: 38, top: 14.5, bottom: 4 },
  over: { left: 47, right: 2.5, top: 4, bottom: 4 },
} satisfies Record<string, SafeArea>;
export type View = keyof typeof INSETS;

const ADVICE_DEPTH = 12.5;

/** Search area for the first Pop Rush title, in screen pixels. */
export function rushBounds(width: number, height: number, rem: number) {
  // Advice or aiming instructions can appear while the title is already on screen.
  const top = (ADVICE_DEPTH + 1) * rem;
  return {
    left: 3 * rem,
    top,
    width: width - 24 * rem,
    height: height - top - 10.5 * rem,
  };
}

/**
 * The panels of the combat screen, in rem. The arena runs on beneath them, but no balloon, no
 * vehicle and no gate that balloons still come through may end up under one.
 */
const COMBAT_ZONES: ClearZone[] = [
  // Lives and cash, and under them what is left by type plus condition/contract badges.
  { edge: 'top', align: 'left', width: 25.75, depth: 12.5 },
  // Round, time and chain.
  { edge: 'top', align: 'center', width: 38, depth: 7.5 },
  // The line of advice under it, which may turn up at any moment.
  { edge: 'top', align: 'center', width: 43.25, depth: ADVICE_DEPTH },
  // The ability keys and their names.
  { edge: 'bottom', align: 'center', width: 20.25, depth: 9.1 },
  // View buttons, fleet rail, early finish and speed fill this side from top to bottom.
  { edge: 'top', align: 'right', width: 19.25, depth: Infinity },
];

export function safeAreaFor(view: View, rem: number): SafeArea {
  const inset = INSETS[view];
  return {
    left: inset.left * rem,
    right: inset.right * rem,
    top: inset.top * rem,
    bottom: inset.bottom * rem,
    zones:
      view === 'combat'
        ? COMBAT_ZONES.map((z) => ({ ...z, width: z.width * rem, depth: z.depth * rem }))
        : undefined,
  };
}
