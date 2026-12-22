import { Icon } from '../../kit/Icon';
import { Kbd } from '../../kit/Key';

interface KeyRow {
  keys?: string[];
  /** Shown instead of keys: what the mouse does. */
  mouse?: string;
  /** It is the left button. The picture shows the right one. */
  left?: boolean;
  /** The keys are the ends of a range. */
  range?: boolean;
  text: string;
}
const VIEW: KeyRow[] = [
  { keys: ['V'], text: 'Turn the view' },
  { keys: ['+', '−'], text: 'Zoom, or use the wheel' },
  { mouse: 'Right drag', text: 'Move the view' },
];
const DEPLOY: KeyRow[] = [
  { keys: ['1', '8'], range: true, text: 'Place a vehicle' },
  { keys: ['M', 'R'], text: 'Move or rotate the selected one' },
  { keys: ['U'], text: 'Upgrade it' },
  { keys: ['Del'], text: 'Recall it' },
  { keys: ['G'], text: 'Garage' },
  { keys: ['Enter'], text: 'Start the wave' },
];
const WAVE: KeyRow[] = [
  { keys: ['Q', 'W', 'E'], text: 'Gust, Boost, Pitchfork' },
  { keys: ['1', '2', '3'], text: 'Speed' },
  { keys: ['F'], text: 'Drive the selected vehicle' },
  { keys: ['X'], text: 'Its own ability, from tier 3' },
];
const PAUSE: KeyRow[] = [
  { keys: ['Space'], text: 'Pause' },
  { keys: ['Esc'], text: 'Step back, then pause' },
];
const WHEEL: KeyRow[] = [
  { keys: ['W', 'A', 'S', 'D'], text: 'Drive, or arrow keys' },
  { keys: ['Space'], text: 'Brake' },
  { mouse: 'Move', text: 'Look around' },
  { mouse: 'Hold left', left: true, text: 'Use an aimed tool' },
  { keys: ['Shift'], text: 'Focus your aim' },
  { keys: ['R'], text: 'Center the view' },
  { keys: ['C'], text: 'Look back (rear header)' },
  { keys: ['X'], text: 'Its own ability, from tier 3' },
  { keys: ['Q'], text: 'Boost' },
  { keys: ['1', '2', '3'], text: 'Speed' },
  { keys: ['Tab'], text: 'Next vehicle' },
  { keys: ['F'], text: 'Back to the fleet' },
  { keys: ['Esc'], text: 'Pause' },
];
const GARAGE: KeyRow[] = [
  { keys: ['T'], text: 'Run the tool' },
  { mouse: 'Drag', left: true, text: 'Turn the vehicle' },
  { mouse: 'Wheel', text: 'Zoom' },
];

/** The keys that work right now, for the pause menu. */
export const KEYS_NOW = {
  setup: {
    title: 'Keys before a wave',
    rows: [...DEPLOY, ...VIEW, { keys: ['Esc'], text: 'Step back, then this menu' }],
  },
  garage: {
    title: 'Keys in the garage',
    rows: [...GARAGE, { keys: ['Enter', 'Esc'], text: 'To the arena' }],
  },
  wave: { title: 'Keys in a wave', rows: [...WAVE, ...VIEW, ...PAUSE] },
  wheel: { title: 'Keys at the wheel', rows: WHEEL },
} satisfies Record<string, { title: string; rows: KeyRow[] }>;

/** Every key of the game, in three columns. */
export const ALL_KEYS: { title: string; rows: KeyRow[] }[][] = [
  [
    { title: 'Before a wave', rows: DEPLOY },
    { title: 'In the garage', rows: GARAGE },
  ],
  [
    { title: 'In a wave', rows: [...WAVE, ...PAUSE] },
    { title: 'The arena from above', rows: VIEW },
  ],
  [{ title: 'At the wheel', rows: WHEEL }],
];

export function KeyList({ rows }: { rows: KeyRow[] }) {
  return (
    <dl className="help-keys">
      {rows.map(({ keys, mouse, left, range, text }) => (
        <div key={(keys?.join() ?? mouse) + text}>
          <dt>
            {mouse && (
              <>
                <Icon name="mouse" style={left ? { scale: '-1 1' } : undefined} />
                <b>{mouse}</b>
              </>
            )}
            {keys?.map((k, i) => (
              <span key={k}>
                {range && i > 0 && <i>to</i>}
                <Kbd>{k}</Kbd>
              </span>
            ))}
          </dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}
