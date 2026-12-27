import { VEHICLES, waveFor, type VehicleKind } from '../../../sim/data';
import type { Summary } from '../../../sim/engine';
import { useGame } from '../../game/useGame';
import { Icon } from '../../kit/Icon';
import { CountUp, plateLanded, ResultPlate } from '../../kit/ResultPlate';
import { Stamp } from '../../kit/Stamp';
import { VehicleThumb } from '../../VehicleThumb';
import { clock, plural } from './moments';

export interface BestVehicle {
  kind: VehicleKind;
  pops: number;
}
export function bestOf(vehicles: BestVehicle[]): BestVehicle | null {
  const [best] = [...vehicles].sort((a, b) => b.pops - a.pops);
  return best?.pops ? { kind: best.kind, pops: best.pops } : null;
}

const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;

/** What a round came to, in four plates. The results show them, and "Last round" in the garage. */
export function RoundPlates({
  summary: s,
  best,
  round,
}: {
  summary: Summary;
  best: BestVehicle | null;
  round: number;
}) {
  const { run, stats } = useGame();
  const balloons = waveFor(round, run.seed, run.mode, s.contract?.id).length;
  // The totals already hold this round, so equal means that nothing before it was longer.
  const record = round > 1 && s.bestStreak >= Math.max(3, stats.bestStreak);
  const parts = [`Pops ${dollars(s.popCash)}`, `income ${dollars(s.baseIncome)}`];
  if (s.bonus > 0) parts.push(`early finish ${dollars(s.bonus)}`);
  if (s.contract?.met && s.contract.cash > 0) parts.push(`contract ${dollars(s.contract.cash)}`);
  return (
    <div className="results-plates">
      <ResultPlate index={0} className="results-best">
        {best ? <VehicleThumb kind={best.kind} /> : <Icon name="wheel" size="4rem" />}
        <div>
          <span className="label">Best vehicle</span>
          <b className="display">{best ? VEHICLES[best.kind].short : 'None'}</b>
          <span className="num">{best ? plural(best.pops, 'pop') : 'No pops this round'}</span>
        </div>
      </ResultPlate>
      <ResultPlate index={1} className="results-earned">
        <span className="label">Earned</span>
        <div>
          <Icon name="cash" />
          <b className="display">
            <CountUp value={s.earned} prefix="$" delay={plateLanded(1)} />
          </b>
        </div>
        <span className="num">{parts.join(', ')}</span>
      </ResultPlate>
      <ResultPlate index={2} className="results-chain">
        <div className="results-head">
          <span className="label">Best chain</span>
          {record && (
            <Stamp delay={plateLanded(2) + 560} tilt={-4}>
              <b className="results-record">Your best</b>
            </Stamp>
          )}
        </div>
        <b className="display">
          <CountUp value={s.bestStreak} delay={plateLanded(2)} ms={500} />
        </b>
        <span className="num">
          {s.rushes ? plural(s.rushes, 'Pop Rush', 'Pop Rushes') : 'No Pop Rush'}
        </span>
      </ResultPlate>
      <ResultPlate index={3} className="results-pops">
        <span className="label">Pops, layers included</span>
        <b className="display">
          <CountUp value={s.pops} delay={plateLanded(3)} ms={500} />
        </b>
        <span className="num">
          {s.cleared
            ? `${plural(balloons, 'balloon')} in ${clock(s.seconds)}`
            : `In ${clock(s.seconds)}`}
        </span>
      </ResultPlate>
    </div>
  );
}
