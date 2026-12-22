import { useEffect, useState } from 'react';
import { prepareGarage } from '../../render/showroom-prepare';
import { useGame } from '../game/useGame';
import { Resources, RoundPlate, SystemBar, TypesLeft } from '../hud/TopBar';
import { WaveBar } from '../hud/WaveBar';
import { RushFrame } from '../kit/ChainMeter';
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
  const { sim, active, progress, rescue } = useGame();
  const [rushTitle, setRushTitle] = useState(false);
  const chain = useChain();
  const stranded = useStranded();
  useCoinPops();
  useEffect(() => void prepareGarage(), []);
  const rush = !!sim && active && sim.rhythm.active(sim.tick);
  const seconds = sim?.secondsLeft ?? 180;
  const late = seconds <= 10 ? 'is-last' : seconds <= 30 ? 'is-late' : '';
  const ending = active && !!sim?.canFinishEarly;
  return (
    <Screen
      key="combat"
      className={`combat ${rush ? 'is-rush' : ''} ${rushTitle ? 'is-announcing' : ''} ${ending ? 'is-ending' : ''}`}
    >
      {rush && <RushFrame />}
      <Resources />
      {active && <TypesLeft />}
      <RoundPlate
        title={<span className={`combat-clock ${late}`}>{clock(seconds)}</span>}
        aside={`${plural(progress.left, 'balloon')} left`}
        extra={chain}
      >
        <WaveBar />
      </RoundPlate>
      {stranded && <OutOfReach rescue={rescue} />}
      <SystemBar />
      <LiveFleet />
      {ending && <EndWave hopeless={!rescue} />}
      <SpeedBar />
      <AbilityBelt called={stranded && rescue ? rescue.ability : null} />
      <Announcer onRushTitle={setRushTitle} />
    </Screen>
  );
}
