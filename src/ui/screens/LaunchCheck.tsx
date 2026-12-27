import { useMemo } from 'react';
import { VEHICLES } from '../../sim/data';
import { useGame } from '../game/useGame';
import { Dialog } from '../kit/Dialog';
import { FirepowerMeter } from '../kit/FirepowerMeter';
import { Key } from '../kit/Key';
import { ReachChart } from '../kit/ReachChart';
import { livesAtStake } from '../logic/advice';
import { waveColumns } from '../logic/reach';
import { VehicleThumb } from '../VehicleThumb';
import { POWER_NAMES } from './deploy/NextWave';
import { useGarageDoor } from '../game/useGarageDoor';
import { cutAtLabel, launchWords, mergeLanes } from './deploy/words';

/** Opens when a wave starts with something left to fix. */
export function LaunchCheck() {
  const game = useGame();
  const {
    run,
    briefing,
    deployed,
    unwanted,
    overCap,
    directiveDue,
    advice,
    power,
    tooWeak,
    coach,
  } = game;
  const { through } = useGarageDoor();
  const columns = useMemo(() => waveColumns(run, deployed), [run, deployed]);
  const { title, body } = useMemo(
    () =>
      launchWords({
        briefing,
        deployed,
        parked: unwanted,
        lives: livesAtStake(run, deployed),
        pendingDirective: directiveDue,
        compactOverCap: overCap,
        ctx: run,
      }),
    [run, briefing, deployed, unwanted, directiveDue, overCap],
  );
  const fix = !directiveDue && overCap === 0 && advice.fix && advice.label ? advice : null;
  const helper =
    fix?.kind === 'buy'
      ? fix.vehicle
      : fix && 'vehicleId' in fix
        ? run.fleet.find((v) => v.id === fix.vehicleId)?.kind
        : undefined;
  const step =
    fix?.power && fix.power.to !== 'light'
      ? `${POWER_NAMES[fix.power.from]} becomes ${POWER_NAMES[fix.power.to].toLowerCase()}. `
      : '';
  function follow() {
    if (fix?.kind === 'upgrade')
      // The dialog stays until the door covers it.
      return void through((g) => {
        g.closeDialog();
        g.followAdvice();
      });
    game.closeDialog();
    game.followAdvice();
  }
  function startAnyway() {
    coach.finish('start');
    game.start(true);
  }
  const hasPrimaryFix = directiveDue || overCap > 0 || (!!fix && !!helper);
  return (
    <Dialog
      title={title}
      className="launch"
      prop="lantern"
      foreman="worry"
      place={run.arena}
      width="42rem"
    >
      <p className="launch-lead">
        {body}
        {!hasPrimaryFix && ` ${advice.body}`}
      </p>
      <ReachChart
        className={`launch-chart ${columns.length > 2 && cutAtLabel(columns) ? 'is-bare' : ''}`}
        columns={mergeLanes(columns)}
        fleet={deployed}
        ctx={run}
        layers={briefing.layers || undefined}
        height={tooWeak ? 8.5 : 10}
      />
      {tooWeak && <FirepowerMeter level={power.level} gap={briefing.gaps.length > 0} />}
      {directiveDue ? (
        <Key
          tone="gold"
          className="launch-fix is-start"
          trail="arrow"
          hotkey="Enter"
          data-autofocus
          onClick={() => {
            game.closeDialog();
            game.openDialog('directive');
          }}
        >
          {run.mode === 'easy' ? 'Pick crew perk' : 'Pick directive'}
        </Key>
      ) : overCap > 0 ? (
        <Key
          tone="gold"
          className="launch-fix is-start"
          trail="arrow"
          hotkey="Enter"
          data-autofocus
          onClick={() => {
            game.setContract(undefined);
            game.closeDialog();
          }}
        >
          Switch to Standard
        </Key>
      ) : fix && helper ? (
        <Key
          tone="gold"
          className="launch-fix"
          hotkey="Enter"
          data-autofocus
          onClick={follow}
          sub={
            fix.kind === 'upgrade'
              ? `${step}${fix.path === 'unique' ? VEHICLES[helper].unique : fix.path[0].toUpperCase() + fix.path.slice(1)} tier ${fix.tier}, in the garage.`
              : `${step}You choose the spot${fix.kind === 'buy' ? ' and pay when it lands' : ''}.`
          }
        >
          <VehicleThumb kind={helper} />
          {fix.label}
        </Key>
      ) : (
        <Key
          tone="gold"
          className="launch-fix is-start"
          trail="play"
          hotkey="Enter"
          data-autofocus
          onClick={startAnyway}
        >
          Start anyway
        </Key>
      )}
      <div className="launch-ways">
        <Key hotkey="Escape" sound="back" onClick={game.closeDialog}>
          Back
        </Key>
        {hasPrimaryFix && <Key onClick={startAnyway}>Start anyway</Key>}
      </div>
    </Dialog>
  );
}
