import { VEHICLES, type VehicleKind } from '../../../sim/data';
import type { Summary } from '../../../sim/engine';
import { VehicleThumb } from '../../VehicleThumb';
import { useGame } from '../../game/useGame';
import { Icon } from '../../kit/Icon';
import { Key } from '../../kit/Key';
import { clock } from '../combat/moments';

const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;

/** What the last wave brought in, for a second look, with its replay. */
export function LastRound({
  summary,
  round,
  onClose,
}: {
  summary: Summary;
  round: number;
  onClose: () => void;
}) {
  const { exportReplay } = useGame();
  const best = (Object.keys(VEHICLES) as VehicleKind[]).find(
    (kind) => VEHICLES[kind].short === summary.topVehicle,
  );
  return (
    <section className="garage-recap plate" aria-label={`Round ${round}`}>
      <header>
        <h2>Round {round}</h2>
        <span className={summary.livesLost ? 'is-lost' : 'is-clean'}>
          <Icon name={summary.livesLost ? 'heart' : 'check'} size=".875rem" />
          {summary.livesLost
            ? `${summary.livesLost} ${summary.livesLost === 1 ? 'life' : 'lives'} lost`
            : 'No lives lost'}
        </span>
        <Key
          size="small"
          icon="close"
          hotkey="Escape"
          chip={false}
          aria-label="Close"
          sound="back"
          onClick={onClose}
        />
      </header>
      {best && (
        <div className="garage-recap-best">
          <span className="vehicle-tile" data-kind={best}>
            <VehicleThumb kind={best} />
          </span>
          <span>
            <span className="label">Best vehicle</span>
            <b className="display">{VEHICLES[best].short}</b>
          </span>
        </div>
      )}
      <dl>
        <dt>Earned</dt>
        <dd className="is-cash">{dollars(summary.earned)}</dd>
        <dt>Best chain</dt>
        <dd>{summary.bestStreak}</dd>
        <dt>Pops, layers included</dt>
        <dd>{summary.pops.toLocaleString('en-US')}</dd>
        <dt>Time</dt>
        <dd>{clock(summary.seconds)}</dd>
        {summary.contract && (
          <>
            <dt>{summary.contract.title}</dt>
            <dd className={summary.contract.met ? 'is-cash' : ''}>
              {summary.contract.met
                ? `+${dollars(summary.contract.cash)}${summary.contract.lives ? ` · +${summary.contract.lives}♥` : ''}`
                : 'Missed'}
            </dd>
          </>
        )}
      </dl>
      <Key icon="film" onClick={() => void exportReplay()}>
        Save replay
      </Key>
    </section>
  );
}
