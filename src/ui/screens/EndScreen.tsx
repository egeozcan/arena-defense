import { useMemo, type ReactNode } from 'react';
import { MODES, VEHICLES } from '../../sim/data';
import { contractLabel } from '../../sim/strategy';
import { useGame } from '../game/useGame';
import { useGarageDoor } from '../game/useGarageDoor';
import { MODE_NAMES } from '../hud/TopBar';
import { BalloonIcon } from '../kit/BalloonIcon';
import { Confetti } from '../kit/Confetti';
import { Foreman } from '../kit/Foreman';
import { Headline } from '../kit/Headline';
import { Icon } from '../kit/Icon';
import { Key } from '../kit/Key';
import { Screen } from '../kit/Screen';
import { Sign } from '../kit/Sign';
import { bestVehicle } from '../logic/run-stats';
import { VehicleThumb } from '../VehicleThumb';
import { comebackFor } from './combat/comeback';
import { plural } from './combat/moments';
import { useSettled } from './combat/useSettled';

/** Victory and defeat. */
export function EndScreen() {
  return useGame().phase === 'victory' ? <Victory /> : <Defeat />;
}

function Victory() {
  const { run, stats, openDialog, setNewArena } = useGame();
  const { leaving, through } = useGarageDoor();
  const best = bestVehicle(stats);
  const place = run.arena === 'barn' ? 'Barn' : 'Yard';
  const { rounds, lives } = MODES[run.mode];
  return (
    <Screen key="victory" className="end end-victory" leave={!leaving}>
      <div className="end-shade" />
      <Confetti delay={500} pieces={170} />
      <div className="end-title">
        <Headline text={place} tilt={-3} />
        <Headline text="saved!" tilt={-3} sweep />
      </div>
      <p className="end-lead from-left num">
        All {rounds} rounds on {MODE_NAMES[run.mode]}, {run.lives} of {lives} lives left.
      </p>
      <Totals />
      {best && (
        <p className="end-best from-left">
          <span className="label">Best vehicle</span>
          <b className="display num">
            {VEHICLES[best.kind].short}, {plural(best.pops, 'pop')}
          </b>
        </p>
      )}
      <Actions
        forward={(ready) => (
          <Key
            tone="gold"
            size="large"
            hotkey="Enter"
            trail="arrow"
            sub={`Round ${run.round + 1}, freeplay`}
            aria-disabled={!ready || undefined}
            onClick={() => ready && void through((g) => g.continueFreeplay())}
          >
            Keep playing
          </Key>
        )}
      >
        <Key
          className="end-key"
          onClick={() => {
            if (run.arena === 'barn') setNewArena('yard');
            openDialog('new');
          }}
        >
          {run.arena === 'barn' ? 'Next: the yard' : 'New run'}
        </Key>
      </Actions>
    </Screen>
  );
}

function Defeat() {
  const { run, briefing, loss, summary, comeback, retry, openDialog } = useGame();
  const shown = loss.slice(0, 2);
  const rest = loss.slice(2);
  // The run the player goes back to: this one without what the wave paid and took.
  const fix = useMemo(
    () =>
      comeback &&
      comebackFor({ ...run, cash: run.cash - (summary?.earned ?? 0) }, comeback, loss.slice(0, 2)),
    [run, summary, comeback, loss],
  );
  const of = run.freeplay ? 'in freeplay' : `of ${MODES[run.mode].rounds}`;
  const activeContract = run.contract ? contractLabel(run.contract, run) : null;
  return (
    <Screen key="defeat" className="end end-defeat">
      <div className="end-shade" />
      <div className="end-title">
        <Headline text="They got through" tone="cream" tilt={-2} />
      </div>
      <div className="end-story">
        <p className="end-lead from-left num">
          Round {run.round} {of} in the {run.arena}, on {MODE_NAMES[run.mode]}. Your run is safe
          from before this wave.
          {activeContract &&
            ` You can also switch off the ${activeContract.name} contract back to Standard on retry.`}
        </p>
        <section
          className="end-loss panel from-left"
          style={{ '--stagger': '60ms' } as React.CSSProperties}
        >
          <Sign place={run.arena}>What got past you</Sign>
          <ul>
            {shown.map((l, i) => (
              <li key={`${l.kind}-${l.armored}-${l.cause}`}>
                <BalloonIcon
                  kind={l.kind}
                  layer={briefing.layers}
                  armored={l.armored}
                  size={i ? '2.5rem' : '3.25rem'}
                />
                <div>
                  <b className="display num">{l.title}</b>
                  <span className="end-lives num">
                    <Icon name="heart" /> {plural(l.lives, 'life', 'lives')}
                  </span>
                  <p className="num">{l.body}</p>
                </div>
              </li>
            ))}
          </ul>
          {rest.length > 0 && (
            <p className="end-rest num">
              And{' '}
              {plural(
                rest.reduce((n, l) => n + l.count, 0),
                'more balloon',
              )}
              ,{' '}
              {plural(
                rest.reduce((n, l) => n + l.lives, 0),
                'life',
                'lives',
              )}
              .
            </p>
          )}
          {fix && (
            <div className="end-fix num">
              <div>
                <b>{fix.title}</b>
                <p>{fix.body}</p>
              </div>
              {fix.vehicle && <VehicleThumb kind={fix.vehicle} />}
            </div>
          )}
        </section>
        <Totals />
      </div>
      <Foreman mood="worry" className="end-foreman from-bottom" />
      <Actions
        forward={(ready) => (
          <Key
            tone="gold"
            size="large"
            hotkey="Enter"
            trail="retry"
            aria-disabled={!ready || undefined}
            onClick={() => ready && retry()}
          >
            Retry round {run.round}
          </Key>
        )}
      >
        <Key className="end-key" onClick={() => openDialog('new')}>
          New run
        </Key>
      </Actions>
    </Screen>
  );
}

/** Pops, chain and Rushes of the whole run. */
function Totals() {
  const { stats } = useGame();
  if (!stats.pops) return null;
  return (
    <dl className="end-totals from-left" style={{ '--stagger': '100ms' } as React.CSSProperties}>
      <div>
        <dt className="label">{stats.pops === 1 ? 'Pop' : 'Pops'}</dt>
        <dd className="display num">{stats.pops.toLocaleString('en-US')}</dd>
      </div>
      <div className="tone-chain">
        <dt className="label">Best chain</dt>
        <dd className="display num">{stats.bestStreak.toLocaleString('en-US')}</dd>
      </div>
      <div className="tone-rush">
        <dt className="label">{stats.rushes === 1 ? 'Pop Rush' : 'Pop Rushes'}</dt>
        <dd className="display num">{stats.rushes.toLocaleString('en-US')}</dd>
      </div>
    </dl>
  );
}

/** The way forward first, then what else there is. A key held from the fight does not count. */
function Actions({
  forward,
  children,
}: {
  forward: (ready: boolean) => ReactNode;
  children: ReactNode;
}) {
  const { quit, exportReplay } = useGame();
  const ready = useSettled(600);
  return (
    <div
      className="end-actions from-bottom"
      style={{ '--stagger': '140ms' } as React.CSSProperties}
    >
      {forward(ready)}
      {children}
      <Key className="end-key" onClick={quit}>
        Title
      </Key>
      <Key className="end-replay" icon="film" onClick={() => void exportReplay()}>
        Save replay
      </Key>
    </div>
  );
}
