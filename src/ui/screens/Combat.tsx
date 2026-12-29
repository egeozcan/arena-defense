import { useEffect, useState } from 'react';
import {
  conditionBadge,
  contractCap,
  contractLabel,
  hasDirective,
  overclockPhase,
  speedClearDeadline,
} from '../../sim/strategy';
import { prepareGarage, releaseGarage } from '../../render/showroom-prepare';
import { isConstrainedMemory } from '../logic/hardware';
import { useGame } from '../game/useGame';
import { Resources, RoundPlate, SystemBar, TypesLeft } from '../hud/TopBar';
import { WaveBar } from '../hud/WaveBar';
import { RushFrame } from '../kit/ChainMeter';
import { Icon } from '../kit/Icon';
import { Screen } from '../kit/Screen';
import { AbilityBelt } from './combat/AbilityBelt';
import { Announcer } from './combat/Announcer';
import { useChain } from './combat/Chain';
import { LiveFleet } from './combat/LiveFleet';
import { clock, plural } from './combat/moments';
import { OutOfReach, useStranded } from './combat/OutOfReach';
import { EndWave, SpeedBar } from './combat/Pace';
import { useCoinPops } from './combat/useCoinPops';

/** A running wave seen from above, including its countdown. */
export function Combat() {
  const { run, sim, active, progress, rescue, armed, settings } = useGame();
  const [rushTitle, setRushTitle] = useState(false);
  const chain = useChain();
  const stranded = useStranded();
  useCoinPops();
  useEffect(() => {
    if (settings.graphics === 'high' && !isConstrainedMemory()) void prepareGarage();
    else void releaseGarage();
  }, [settings.graphics]);
  const rush = !!sim && active && sim.rhythm.active(sim.tick);
  const seconds = sim?.secondsLeft ?? 180;
  const late = seconds <= 10 ? 'is-last' : seconds <= 30 ? 'is-late' : '';
  const ending = active && !!sim?.canFinishEarly;

  const plan = sim?.plan;
  const conds = plan?.conditions ?? [];
  const contractId = sim?.run.contract ?? run.contract;
  const contractInfo = contractId ? contractLabel(contractId, sim?.run ?? run) : null;
  const elapsedSec = sim ? sim.tick / 60 : 0;
  const deadline =
    contractId === 'speed_clear'
      ? speedClearDeadline(
          (sim?.run ?? run).mode,
          (sim?.run ?? run).arena,
          (sim?.run ?? run).round,
          conds.includes('ambush'),
        )
      : 0;
  const activeRun = sim?.run ?? run;
  const contractFailed =
    (contractId === 'speed_clear' && elapsedSec > deadline) ||
    (contractId === 'iron_discipline' && (sim?.abilitiesUsed ?? 0) > 0) ||
    (contractId === 'compact_crew' &&
      (sim?.vehicles.length ?? 0) > contractCap(activeRun.mode, activeRun.round));
  const surgePhase =
    sim && hasDirective(sim.run, 'overclock_burst')
      ? overclockPhase({ ...sim.run, tick: sim.tick })
      : 0;
  const showStrip = active && (conds.length > 0 || !!contractInfo || surgePhase !== 0);

  return (
    <Screen
      key="combat"
      className={`combat ${rush ? 'is-rush' : ''} ${rushTitle ? 'is-announcing' : ''} ${ending ? 'is-ending' : ''}`}
    >
      {rush && <RushFrame />}
      <Resources />
      {active && (
        <div className="combat-left-stack">
          <TypesLeft />
          {showStrip && (
            <div className="combat-badges" aria-label="Active conditions and contract">
              {conds.map((c) => (
                <span key={c} className={`combat-badge plate is-${c}`}>
                  <Icon
                    name={c === 'crosswind' ? 'wind' : c === 'updraft' ? 'height' : 'alert'}
                    size=".8125rem"
                  />
                  {conditionBadge(c, plan?.windDir ?? 1)}
                </span>
              ))}
              {contractInfo && (
                <span
                  className={`combat-badge plate is-contract ${contractFailed ? 'is-missed' : ''}`}
                  title={`${contractInfo.name}: ${contractInfo.rule}`}
                >
                  <Icon name={contractFailed ? 'close' : 'star'} size=".8125rem" />
                  {contractId === 'speed_clear'
                    ? contractFailed
                      ? 'Timed missed'
                      : `Timed ${clock(Math.max(0, deadline - elapsedSec))}`
                    : contractId === 'iron_discipline'
                      ? contractFailed
                        ? 'No Abil. broken'
                        : 'No Abil. clean'
                      : contractId === 'compact_crew' && contractFailed
                        ? 'Crew over cap'
                        : contractInfo.pill}
                </span>
              )}
              {surgePhase !== 0 && (
                <span
                  className={`combat-badge plate ${surgePhase > 0 ? 'is-surge' : 'is-fatigue'}`}
                >
                  <Icon name="boost" size=".8125rem" />
                  {surgePhase > 0
                    ? `Surge ${Math.max(1, Math.ceil((1320 - (sim?.tick ?? 0)) / 60))}s`
                    : 'Surge fatigue'}
                </span>
              )}
            </div>
          )}
        </div>
      )}
      <RoundPlate
        title={<span className={`combat-clock ${late}`}>{clock(seconds)}</span>}
        aside={`${plural(progress.left, 'balloon')} left`}
        extra={chain}
      >
        <WaveBar />
      </RoundPlate>
      {stranded && !armed && <OutOfReach rescue={rescue} />}
      <SystemBar />
      <LiveFleet />
      {ending && <EndWave hopeless={!rescue} />}
      <SpeedBar />
      <AbilityBelt called={stranded && rescue ? rescue.ability : null} />
      <Announcer onRushTitle={setRushTitle} />
    </Screen>
  );
}
