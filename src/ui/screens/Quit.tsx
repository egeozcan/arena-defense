import { useGame } from '../game/useGame';
import { Dialog } from '../kit/Dialog';
import { Key } from '../kit/Key';

/** Asks before a wave in progress is dropped. */
export function Quit() {
  const { run, closeDialog, resume, quit } = useGame();
  return (
    <Dialog title="Quit this wave?" onClose={closeDialog} back prop="lantern" width="34rem">
      <p className="quit-lead">
        The wave is lost, your run is not. Continue brings you back to round {run.round}, from
        before the wave.
      </p>
      <div className="quit-choice">
        <Key icon="home" spends onClick={quit}>
          Quit to title
        </Key>
        <Key tone="gold" trail="play" hotkey="Enter" data-autofocus onClick={resume}>
          Keep playing
        </Key>
      </div>
    </Dialog>
  );
}
