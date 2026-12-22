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
  const { run, briefing, deployed, parked, advice, power, tooWeak, coach } = game;
  const { through } = useGarageDoor();
  const columns = useMemo(() => waveColumns(run, deployed), [run, deployed]);
  const { title, body } = useMemo(
    () => launchWords({ briefing, deployed, parked, lives: livesAtStake(run, deployed) }),
    [run, briefing, deployed, parked],
  );
  const fix = advice.fix && advice.label ? advice : null;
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
        {!fix && ` ${advice.body}`}
      </p>
      <ReachChart
        className={`launch-chart ${columns.length > 2 && cutAtLabel(columns) ? 'is-bare' : ''}`}
        columns={mergeLanes(columns)}
        fleet={deployed}
        layers={briefing.layers || undefined}
        height={tooWeak ? 8.5 : 10}
      />
      {tooWeak && <FirepowerMeter level={power.level} gap={briefing.gaps.length > 0} />}
      {fix && helper ? (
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
        {fix && <Key onClick={startAnyway}>Start anyway</Key>}
      </div>
    </Dialog>
  );
}
