import { MODES, type ArenaKind, type Mode } from '../../sim/data';
import { useGame } from '../game/useGame';
import { Dialog } from '../kit/Dialog';
import { Icon } from '../kit/Icon';
import { Key } from '../kit/Key';
import { MODE_NAMES } from '../hud/TopBar';
import { playUi } from '../sound';
import { thenRelease } from './menus/release';
import { placeOf, roundOf, savedRun } from './menus/run-line';

const ARENAS: Record<ArenaKind, { name: string; text: string }> = {
  barn: { name: 'The barn', text: 'Smaller floor, short chases' },
  yard: { name: 'The yard', text: 'Bigger floor, long chases' },
};
const FOR: Record<Mode, string> = {
  easy: 'Gentle wave twists · upside-only crew perks',
  medium: 'Themed waves · trade-off doctrines · contracts',
  hard: 'Dual field hazards · sharp doctrines · high-stakes contracts',
};

/** Pick an arena and a difficulty. */
export function NewRun() {
  const game = useGame();
  const { hasRun, newArena, newMode, setNewArena, setNewMode, startRun, closeDialog } = game;
  const old = savedRun(game);
  const pick = (action: () => void) =>
    thenRelease(() => {
      playUi('press');
      action();
    });
  function start() {
    startRun(newMode, newArena);
  }
  return (
    <Dialog title="New run" onClose={closeDialog} prop="keys" width="62rem">
      <h3 className="newrun-label" id="newrun-where">
        Where
      </h3>
      <div className="newrun-arenas" role="group" aria-labelledby="newrun-where">
        {(Object.keys(ARENAS) as ArenaKind[]).map((kind) => (
          <button
            key={kind}
            type="button"
            className="newrun-pick well"
            aria-pressed={kind === newArena}
            data-autofocus={(hasRun && kind === newArena) || undefined}
            onClick={pick(() => setNewArena(kind))}
          >
            <img
              src={`${import.meta.env?.BASE_URL ?? '/'}ui/arena-${kind}.webp`}
              width="984"
              height="421"
              alt=""
              draggable={false}
            />
            <b className="display">{ARENAS[kind].name}</b>
            <span>{ARENAS[kind].text}</span>
            <Icon name="check" className="newrun-tick" />
          </button>
        ))}
      </div>
      <h3 className="newrun-label" id="newrun-hard">
        How hard
      </h3>
      <div className="newrun-modes" role="group" aria-labelledby="newrun-hard">
        {(Object.keys(FOR) as Mode[]).map((mode) => (
          <button
            key={mode}
            type="button"
            className="newrun-pick well"
            aria-pressed={mode === newMode}
            onClick={pick(() => setNewMode(mode))}
          >
            <b className="display">{MODE_NAMES[mode]}</b>
            <span>{FOR[mode]}</span>
            <span className="newrun-facts num">
              <span>
                <Icon name="flag" />
                {MODES[mode].rounds} rounds
              </span>
              <span>
                <Icon name="heart" />
                {MODES[mode].lives} lives
              </span>
            </span>
            <Icon name="check" className="newrun-tick" />
          </button>
        ))}
      </div>
      <div className="newrun-go">
        {hasRun ? (
          <>
            <p className="newrun-warning">
              <Icon name="alert" size="1.25rem" />
              <span>
                <b>This replaces your saved run:</b> {roundOf(old)}, {placeOf(old)}.
              </span>
            </p>
            <Key tone="gold" spends onClick={start}>
              Replace and start
            </Key>
          </>
        ) : (
          <Key tone="gold" trail="play" hotkey="Enter" data-autofocus onClick={start}>
            Start
          </Key>
        )}
      </div>
    </Dialog>
  );
}
