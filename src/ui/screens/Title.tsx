import { useGame } from '../game/useGame';
import { Key } from '../kit/Key';
import { Screen } from '../kit/Screen';
import { thenRelease } from './menus/release';
import { capital, placeOf, roundOf } from './menus/run-line';

/** The first thing a player sees: hero shot, logo, menu. */
export function Title() {
  const { run, hasRun, interrupted, ready, engineError, lastRound, play, startRun, openDialog } =
    useGame();
  // After a defeat the run is back at the round that was just lost.
  const again = interrupted || lastRound === run.round;
  const where = again
    ? `Round ${run.round}, from before the wave`
    : run.freeplay
      ? capital(roundOf(run))
      : `${capital(roundOf(run))}, ${placeOf(run)}`;
  function forward() {
    if (engineError) return location.reload();
    if (hasRun) play();
    else startRun('easy', 'barn');
  }
  const loading = !ready && !engineError;
  return (
    <Screen className="title">
      <div className="title-scrim" />
      <h1 className="title-logo from-left" aria-label="Balloon Arena Defense">
        <span className="title-name" aria-hidden="true">
          <b>Balloon</b>
          <b>Arena</b>
        </span>
        <span className="title-defense hazard" aria-hidden="true">
          <b>Defense</b>
        </span>
      </h1>
      <nav className="title-menu" aria-label="Menu">
        <Key
          tone="gold"
          size="large"
          className="title-main from-left"
          hotkey="Enter"
          chip={!loading}
          trail={loading ? undefined : engineError ? 'retry' : 'play'}
          disabled={loading}
          sub={hasRun ? where : 'Barn, Easy'}
          onClick={forward}
        >
          {loading ? 'Loading' : engineError ? 'Reload' : hasRun ? 'Continue' : 'Play'}
          {loading && <span className="title-loading fx" aria-hidden="true" />}
        </Key>
        {(
          [
            ['new', 'New run'],
            ['help', 'How to play'],
            ['settings', 'Settings'],
          ] as const
        ).map(([name, label]) => (
          <Key
            key={name}
            className="title-item from-left"
            onClick={thenRelease(() => openDialog(name))}
          >
            {label}
          </Key>
        ))}
      </nav>
    </Screen>
  );
}
