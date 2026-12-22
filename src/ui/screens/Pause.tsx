import { useGame } from '../game/useGame';
import { Dialog } from '../kit/Dialog';
import { Key } from '../kit/Key';
import { KEYS_NOW, KeyList } from './menus/keys';
import { thenRelease } from './menus/release';
import { capital, placeOf, roundOf } from './menus/run-line';

/** Pause menu, during a wave and between waves. */
export function Pause() {
  const { run, phase, active, driverId, resume, openDialog, quit } = useGame();
  const inWave = active || phase === 'countdown';
  const keys = inWave
    ? KEYS_NOW[driverId === null ? 'wave' : 'wheel']
    : phase === 'garage' || phase === 'setup'
      ? KEYS_NOW[phase]
      : null;
  return (
    <Dialog
      title={inWave ? 'Paused' : 'Menu'}
      onClose={resume}
      closeLabel={inWave ? 'Resume' : 'Close'}
      prop="clock"
      width="24rem"
      className="pause"
      beside={
        keys && (
          <>
            <h2 className="display">{keys.title}</h2>
            <KeyList rows={keys.rows} />
          </>
        )
      }
    >
      <p className="pause-run">{`${capital(roundOf(run))}, ${placeOf(run)}`}</p>
      <div className="pause-menu">
        <Key tone="gold" trail="play" hotkey="Enter" data-autofocus onClick={resume}>
          {inWave ? 'Resume' : 'Back'}
        </Key>
        <Key icon="gear" onClick={thenRelease(() => openDialog('settings'))}>
          Settings
        </Key>
        <Key icon="help" onClick={thenRelease(() => openDialog('help'))}>
          How to play
        </Key>
        <Key icon="home" onClick={thenRelease(() => (inWave ? openDialog('quit') : quit()))}>
          Quit to title
        </Key>
      </div>
      <p className="pause-note">
        {inWave || phase === 'over'
          ? `Quit now and you come back to round ${run.round}, from before the wave.`
          : 'Your run is saved. You can quit any time.'}
      </p>
    </Dialog>
  );
}
