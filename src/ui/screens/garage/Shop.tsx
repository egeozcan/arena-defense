import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  VEHICLES,
  vehiclePrice,
  type OwnedVehicle,
  type Run,
  type VehicleKind,
} from '../../../sim/data';
import { targetHeightRange, vehicleStats, type StrategyContext } from '../../../sim/capabilities';
import { contractCap } from '../../../sim/strategy';
import { VehicleThumb } from '../../VehicleThumb';
import { useGame } from '../../game/useGame';
import { useGarageDoor } from '../../game/useGarageDoor';
import { FirepowerMeter } from '../../kit/FirepowerMeter';
import { Icon } from '../../kit/Icon';
import { Key } from '../../kit/Key';
import { ReachChart } from '../../kit/ReachChart';
import { Sign } from '../../kit/Sign';
import { Stat } from '../../kit/Stat';
import { payCoins } from '../../kit/coins';
import { closingKinds, type Advice } from '../../logic/advice';
import { firepower } from '../../logic/firepower';
import { waveColumns } from '../../logic/reach';
import { VEHICLE_GUIDES } from '../../vehicle-guide';
import { forecast, stockVehicle } from '../../wave-forecast';
import { damagePerSecond } from './tiers';
import { useRem } from './useRem';

export const KINDS = Object.keys(VEHICLES) as VehicleKind[];
const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;

const STOCK = KINDS.map(stockVehicle);
const best = (of: (v: OwnedVehicle) => number) => Math.max(...STOCK.map(of));
/** The most any vehicle has fresh from the shop. Bars are drawn against it. */
export const BEST = {
  power: best(damagePerSecond),
  range: best((v) => vehicleStats(v).range),
  speed: best((v) => vehicleStats(v).speed),
  grip: best((v) => vehicleStats(v).traction),
};
export const figures = (v: OwnedVehicle, ctx?: StrategyContext) => ({
  ...vehicleStats(v, ctx),
  power: damagePerSecond(v, ctx),
});
export const short = (n: number) => Number(n.toFixed(n < 9.95 ? 1 : 0)).toLocaleString('en-US');

/** True when buying this kind is the best next step: the one gold button of the shop. */
export function buyIsTheFix(run: Run, advice: Advice, kind: VehicleKind) {
  if (advice.kind === 'buy' && advice.vehicle === kind) return true;
  if (advice.kind === 'deploy' || advice.kind === 'ready' || advice.power) return false;
  const deployed = run.fleet.filter((v) => v.placed);
  if (run.contract === 'compact_crew' && deployed.length >= contractCap(run.mode, run.round))
    return false;
  return (
    vehiclePrice(run, kind) <= run.cash &&
    !forecast(run, [...deployed, stockVehicle(kind)]).gaps.length
  );
}

/** Eight tiles. A tick marks the kinds that close the gap of the coming wave. */
export function ShopTiles() {
  const { run, parked, shopKind, setShopKind } = useGame();
  const closers = useMemo(() => closingKinds(run), [run]);
  return (
    <div className="shop-tiles garage-tiles plate from-bottom" role="group" aria-label="Vehicles">
      {KINDS.map((kind) => {
        const cost = vehiclePrice(run, kind),
          short = cost - run.cash,
          waits = parked.some((v) => v.kind === kind);
        return (
          <button
            key={kind}
            className={`garage-tile well ${short > 0 ? 'is-poor' : ''} ${kind === shopKind ? 'is-chosen' : ''}`}
            aria-pressed={kind === shopKind}
            title={short > 0 ? `${dollars(short)} more needed` : undefined}
            onClick={() => setShopKind(kind)}
          >
            <span className="vehicle-tile is-head" data-kind={kind} />
            <VehicleThumb kind={kind} />
            <span className="garage-tile-name">{VEHICLES[kind].short}</span>
            <b className="display num garage-tile-price">
              {short > 0 && <Icon name="lock" size=".75rem" />}
              {dollars(cost)}
            </b>
            {waits && <span className="garage-parked">Parked</span>}
            {closers.includes(kind) && (
              <span className="garage-tick" title="Closes the gap">
                <Icon name="check" size=".6875rem" />
                <span className="sr-only">Reaches what your fleet can’t</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Height of the chart in rem. It takes what the rest of the panel leaves above "To the arena". */
const PLOT = { least: 5, most: 10.5 };

/** What the chosen vehicle would do for the coming wave, and the button that buys it. */
export function ShopPanel({ gold }: { gold: boolean }) {
  const game = useGame();
  const { through } = useGarageDoor();
  const { rem, tall } = useRem();
  const panel = useRef<HTMLElement>(null);
  const [plot, setPlot] = useState(PLOT.most);
  const { run, briefing, deployed, parked, shopKind } = game;
  const [reading, setReading] = useState(false);
  const word = VEHICLES[shopKind].short.toLowerCase();
  const cost = vehiclePrice(run, shopKind);
  const lack = cost - run.cash;
  const stock = useMemo(() => stockVehicle(shopKind), [shopKind]);
  const idle = parked.filter((v) => v.kind === shopKind);
  const waiting = idle.at(0);
  const previewRun = useMemo(
    () => (waiting ? run : { ...run, fleet: [...run.fleet, stock] }),
    [run, waiting, stock],
  );
  const shown = useMemo(() => {
    const fleet = [...deployed, waiting ?? stock];
    return {
      fleet,
      columns: waveColumns(previewRun, fleet),
      gap: forecast(previewRun, fleet).gaps.length > 0,
      power: firepower(previewRun, fleet).level,
    };
  }, [previewRun, deployed, waiting, stock]);
  // The words grow with the text setting, so the room for the chart has to be measured.
  useLayoutEffect(() => {
    const chart = panel.current?.querySelector<HTMLElement>('.reach-plot');
    if (!panel.current || !chart) return;
    const rest = (panel.current.offsetHeight - chart.offsetHeight) / rem;
    const room = tall - panel.current.offsetTop / rem - rest - 8.25;
    setPlot(Math.max(PLOT.least, Math.min(PLOT.most, Math.floor(room * 4) / 4)));
  }, [rem, tall, game.settings.text, waiting, reading, lack > 0]);
  const f = figures(waiting ?? stock, { ...previewRun, deployed: shown.fleet });
  const guide = VEHICLE_GUIDES[shopKind];
  function buy() {
    void payCoins({ x: window.innerWidth * 0.34, y: window.innerHeight * 0.55 }, cost);
    game.buy(shopKind);
  }
  return (
    <section
      ref={panel}
      className="shop-panel garage-panel panel from-right"
      aria-label={`The ${word}`}
    >
      <Sign
        place="yard"
        aside={
          reading ? (
            <Key
              size="small"
              icon="back"
              hotkey="Escape"
              sound="back"
              onClick={() => setReading(false)}
            >
              Back
            </Key>
          ) : (
            `Against round ${run.round}`
          )
        }
      >
        {reading ? VEHICLES[shopKind].short : `With this ${word}`}
      </Sign>
      {reading ? (
        <div className="shop-guide">
          <p className="shop-role">{VEHICLES[shopKind].role}</p>
          <h3 className="is-good">
            <Icon name="check" size="1rem" /> Strengths
          </h3>
          <p>{guide.strength}</p>
          <h3 className="is-warn">
            <Icon name="alert" size="1rem" /> Weaknesses
          </h3>
          <p>{guide.weakness}</p>
          <h3 className="is-info">
            <Icon name="plus" size="1rem" /> Partners
          </h3>
          <p>{guide.partner}</p>
        </div>
      ) : (
        <>
          <ReachChart
            columns={shown.columns}
            fleet={shown.fleet}
            ctx={previewRun}
            highlight={targetHeightRange(waiting ?? stock, previewRun)}
            layers={briefing.layers}
            height={plot}
          />
          <FirepowerMeter level={shown.power} gap={shown.gap} />
          <div className="shop-stats">
            <Stat label="Damage per second" value={short(f.power)} fill={f.power / BEST.power} />
            <Stat label="Range" value={`${short(f.range)} m`} fill={f.range / BEST.range} />
            <Stat label="Speed" value={short(f.speed)} fill={f.speed / BEST.speed} />
            <Stat
              label="Grip"
              value={`${Math.round(f.traction * 100)}%`}
              fill={f.traction / BEST.grip}
            />
          </div>
        </>
      )}
      {waiting ? (
        <div className="shop-owned">
          <p>
            <Icon name="alert" size="1rem" />{' '}
            {idle.length > 1
              ? `${idle.length} of yours are still parked.`
              : 'You own one. It is still parked.'}
          </p>
          <div>
            <Key onClick={() => void through((g) => g.deployVehicle(waiting.id))}>
              {idle.length > 1 ? 'Deploy one' : 'Deploy yours'}
            </Key>
            <Key
              className="shop-again"
              spends
              sound={null}
              icon={lack > 0 ? 'lock' : undefined}
              disabled={lack > 0}
              onClick={buy}
            >
              Buy another <span className="shop-price num">{dollars(cost)}</span>
            </Key>
          </div>
        </div>
      ) : (
        <Key
          className="shop-buy"
          size="large"
          tone={gold ? 'gold' : 'blue'}
          spends
          sound={null}
          disabled={lack > 0}
          sub={lack > 0 ? `${dollars(lack)} more needed` : undefined}
          onClick={buy}
        >
          Buy {word}
          <span className="shop-price num">{dollars(cost)}</span>
        </Key>
      )}
      {!reading && (
        <button className="shop-more" onClick={() => setReading(true)}>
          Strengths, weaknesses and partners <Icon name="arrow" size=".75rem" />
        </button>
      )}
    </section>
  );
}
