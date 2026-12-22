import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { OwnedVehicle } from '../../../sim/data';
import { targetHeightRange } from '../../../sim/capabilities';
import { useGame } from '../../game/useGame';
import { FirepowerMeter } from '../../kit/FirepowerMeter';
import { Icon } from '../../kit/Icon';
import { Key } from '../../kit/Key';
import { ReachChart } from '../../kit/ReachChart';
import { Sign } from '../../kit/Sign';
import type { Advice } from '../../logic/advice';
import { firepower, type Firepower } from '../../logic/firepower';
import { waveColumns } from '../../logic/reach';
import { cutAtLabel, mergeLanes, withThisLine } from './words';

export const POWER_NAMES: Record<Firepower, string> = {
  light: 'Too weak',
  fair: 'Close',
  strong: 'Strong',
};

/** "Too weak → Close": what the recommended step does for the firepower. */
export function PowerStep({ from, to }: { from: Firepower; to: Firepower }) {
  return (
    <p className="wave-step">
      <Icon name="hit" />
      <span className={`is-${from}`}>{POWER_NAMES[from]}</span>
      <Icon name="arrow" size=".75rem" />
      <span className="sr-only">becomes</span>
      <b className={`is-${to}`}>{POWER_NAMES[to]}</b>
    </p>
  );
}

function AdviceCard({ advice, onFollow }: { advice: Advice; onFollow: () => void }) {
  if (advice.kind === 'ready')
    return (
      <div className="wave-ready">
        <p>
          <Icon name="check" />
          {advice.title}
        </p>
        {/^Round/.test(advice.body) && <p className="wave-ahead">{advice.body}</p>}
      </div>
    );
  return (
    <div className="wave-advice">
      <h3>{advice.title}</h3>
      {/* The button says the same, so this line may go. */}
      <p className={advice.kind === 'buy' ? 'wave-why' : ''}>{advice.body}</p>
      {advice.power && advice.power.to !== 'light' && <PowerStep {...advice.power} />}
      {advice.label && (
        <Key tone={advice.fix ? 'gold' : 'blue'} trail="arrow" onClick={onFollow}>
          {advice.label}
        </Key>
      )}
      {advice.also && (
        <p className="wave-also">
          <Icon
            name={!advice.power ? 'hit' : /hurt/.test(advice.also) ? 'shield' : 'tap'}
            size="1rem"
          />
          {advice.also}
        </p>
      )}
    </div>
  );
}

const TALLEST = 11.5,
  LOWEST = 5;

/** The coming wave on the left: who can hit what, whether that is enough, and the one best step. */
export function NextWave({
  inHand,
  highlight,
  onAnswers,
  onFollow,
}: {
  /** The vehicle that is being placed. The chart counts it as deployed. */
  inHand?: OwnedVehicle;
  /** A vehicle whose reach is framed in the chart. */
  highlight?: OwnedVehicle;
  onAnswers: (vehicleIds: number[] | null) => void;
  onFollow: () => void;
}) {
  const { run, deployed, briefing, advice, power, tooWeak, openDialog } = useGame();
  const panel = useRef<HTMLElement>(null);
  const [height, setHeight] = useState(TALLEST);
  const others = useMemo(() => deployed.filter((v) => v.id !== inHand?.id), [deployed, inHand]);
  const fleet = useMemo(() => (inHand ? [...others, inHand] : others), [others, inHand]);
  const columns = useMemo(() => waveColumns(run, fleet), [run, fleet]);
  const after = useMemo(
    () => (inHand && tooWeak ? firepower(run, fleet) : null),
    [run, fleet, inHand, tooWeak],
  );
  // The chart takes the height that the words under it leave.
  const fit = useRef(() => {});
  fit.current = () => {
    const node = panel.current,
      plot = node?.querySelector<HTMLElement>('.reach-plot');
    if (!node || !plot) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const room = parseFloat(getComputedStyle(node).maxHeight);
    if (!Number.isFinite(room)) return;
    // Too little left: lines that repeat what the button or the chart says go first.
    let wanted = 0;
    // At its own height, because words that only cover the padding do not count as overflow.
    node.style.maxHeight = 'none';
    for (const [tight, enough] of [
      ['0', 6.5],
      ['1', LOWEST],
      ['2', LOWEST],
      ['3', LOWEST],
    ] as const) {
      node.dataset.tight = tight;
      wanted = (room - (node.offsetHeight - plot.offsetHeight)) / rem;
      if (wanted >= enough) break;
    }
    node.style.maxHeight = '';
    const next = Math.round(Math.max(LOWEST, Math.min(TALLEST, wanted)) * 16) / 16;
    setHeight((old) => (Math.abs(old - next) < 0.1 ? old : next));
  };
  useLayoutEffect(() => fit.current());
  useLayoutEffect(() => {
    const update = () => fit.current();
    window.addEventListener('resize', update);
    void document.fonts?.ready.then(update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return (
    <section ref={panel} className="panel wave-panel from-left" aria-label="Next wave">
      <Sign
        place={run.arena}
        aside={
          <Key
            tone="quiet"
            size="small"
            trail="arrow"
            className="wave-details"
            onClick={() => openDialog('details')}
          >
            Details
          </Key>
        }
      >
        Next wave
      </Sign>
      <p className="label num">{briefing.total} balloons. Who can hit them?</p>
      <ReachChart
        className={`wave-chart ${height < 7 || cutAtLabel(columns) ? 'is-bare' : ''}`}
        columns={mergeLanes(columns)}
        fleet={others}
        highlight={highlight ? targetHeightRange(highlight) : null}
        layers={briefing.layers || undefined}
        height={height}
        onHoverColumn={onAnswers}
      />
      {inHand ? (
        <>
          <p className="wave-line">{withThisLine(inHand.kind, columns)}</p>
          {after && (
            <FirepowerMeter level={after.level} gap={columns.some((c) => c.verdict !== 'ok')} />
          )}
        </>
      ) : !run.fleet.length && advice.kind === 'buy' ? (
        <p className="wave-line">
          Pick a vehicle that reaches them. Any balloon left after 3 minutes costs lives.
        </p>
      ) : (
        <>
          {deployed.length > 0 && (
            <FirepowerMeter level={power.level} gap={briefing.gaps.length > 0} />
          )}
          <AdviceCard advice={advice} onFollow={onFollow} />
        </>
      )}
    </section>
  );
}
