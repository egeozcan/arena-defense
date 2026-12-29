import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  PATHS,
  VEHICLES,
  VEHICLE_ABILITIES,
  upgradePrice,
  type OwnedVehicle,
  type PathName,
} from '../../../sim/data';
import { VehicleThumb } from '../../VehicleThumb';
import { useGame } from '../../game/useGame';
import { BalloonIcon } from '../../kit/BalloonIcon';
import { Icon } from '../../kit/Icon';
import { Key } from '../../kit/Key';
import { Sign } from '../../kit/Sign';
import { Stamp } from '../../kit/Stamp';
import { Stat } from '../../kit/Stat';
import { payCoins } from '../../kit/coins';
import { UPGRADE_DIRECTIONS } from '../../vehicle-guide';
import { UpgradeStepArt } from '../../UpgradeStepArt';
import { BEST, figures, short } from './Shop';
import { fleetName } from './traits';
import { useRem } from './useRem';
import {
  changesBetween,
  fixesWave,
  priceUpTo,
  reachableTier,
  suggestedTier,
  waveNews,
  type Pick,
} from './tiers';
import {
  closedBecause,
  closesForGood,
  detail,
  pathHint,
  pathIcon,
  pathName,
  tierName,
} from './upgrade-copy';

const TIERS = [1, 2, 3, 4, 5];
const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;
const POWER = { light: 'Too weak', fair: 'Close', strong: 'Strong' };

/** The tier in the detail card: the one the player clicked, or the suggested one. */
export function usePick(v: OwnedVehicle | undefined): Pick | null {
  const { run, advice, inspect } = useGame();
  return useMemo(
    () => (v ? (inspect ?? suggestedTier(run, v, advice)) : null),
    [run, advice, inspect, v],
  );
}

/** Your vehicles as tiles. */
export function FleetTiles({ onPick }: { onPick: (v: OwnedVehicle) => void }) {
  const { run, owned } = useGame();
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    rail.current
      ?.querySelector('.is-chosen')
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [owned?.id]);
  return (
    <div
      ref={rail}
      className="garage-tiles board-tiles plate from-bottom"
      role="group"
      aria-label="Your fleet"
    >
      {run.fleet.map((v) => (
        <button
          key={v.id}
          className={`garage-tile well ${v.placed ? '' : 'is-parked'} ${v.id === owned?.id ? 'is-chosen' : ''}`}
          aria-pressed={v.id === owned?.id}
          onClick={() => onPick(v)}
        >
          <span className="vehicle-tile is-head" data-kind={v.kind} />
          <VehicleThumb kind={v.kind} />
          <span className="garage-tile-name">{fleetName(run.fleet, v)}</span>
          {!v.placed && <span className="garage-parked">Parked</span>}
        </button>
      ))}
    </div>
  );
}

/** What the vehicle does now, with hatched ends where the inspected tier would take it. */
export function BuildStats({ vehicle, next }: { vehicle: OwnedVehicle; next: OwnedVehicle }) {
  const { run } = useGame();
  const now = figures(vehicle, run),
    then = figures(next, run);
  const bar = (of: (f: typeof now) => number, top: number) => {
    // A build can beat the best stock vehicle. The scale then grows with it.
    const scale = Math.max(top, of(now), of(then));
    return { fill: of(now) / scale, ghost: of(then) / scale };
  };
  return (
    <div className="board-stats plate from-bottom" aria-label="What it does now" role="group">
      <Stat label="Reach" value={`${short(now.max)} m`} {...bar((f) => f.max, 14)} />
      <Stat label="Range" value={`${short(now.range)} m`} {...bar((f) => f.range, BEST.range)} />
      <Stat
        label="Damage per second"
        value={short(now.power)}
        {...bar((f) => f.power, BEST.power)}
      />
      <Stat label="Speed" value={short(now.speed)} {...bar((f) => f.speed, BEST.speed)} />
      <Stat
        label="Grip"
        value={`${Math.round(now.traction * 100)}%`}
        {...bar((f) => f.traction, BEST.grip)}
      />
    </div>
  );
}

function Path({
  vehicle,
  path,
  pick,
  stamped,
  peeking,
  onPeek,
}: {
  vehicle: OwnedVehicle;
  path: PathName;
  pick: Pick;
  /** Tier that was fitted a moment ago. */
  stamped: number | null;
  /** A closed path that is open for reading. */
  peeking: boolean;
  onPeek: () => void;
}) {
  const { run, setInspect } = useGame();
  const fitted = vehicle.upgrades[path],
    limit = reachableTier(vehicle, path);
  const name = pathName(vehicle.kind, path),
    icon = pathIcon(vehicle.kind, path);
  const closed = !fitted && !limit;
  const head = (
    <span className="board-path">
      <Icon name={icon} size="1.625rem" />
      <span>
        <b className="display">{name}</b>
        {!closed && <span>{pathHint(vehicle.kind, path)}</span>}
      </span>
    </span>
  );
  if (closed && !peeking)
    return (
      <button
        className={`board-row well is-closed path-${path}`}
        aria-expanded={false}
        title="Look at its tiers"
        onClick={onPeek}
      >
        {head}
        <span className="board-why">
          <Icon name="lock" size=".9375rem" /> {closedBecause(vehicle, path)}
        </span>
        <Icon name="arrow" size=".875rem" className="board-unfold" />
      </button>
    );
  return (
    <div className={`board-row well path-${path} ${closed ? 'is-closed' : ''}`}>
      {closed ? (
        <button className="board-fold" aria-expanded={true} onClick={onPeek}>
          {head}
        </button>
      ) : (
        head
      )}
      <div className="board-tiers" role="group" aria-label={`${name} tiers`}>
        <i className="board-line" aria-hidden="true">
          <i style={{ transform: `scaleX(${Math.max(0, fitted - 1) / 4})` }} />
        </i>
        {TIERS.map((tier) => {
          const own = tier <= fitted,
            shut = !own && tier > limit,
            next = !shut && tier === fitted + 1;
          const cost = own || shut ? 0 : upgradePrice(run, vehicle, path, tier);
          const state = own ? 'Fitted' : shut ? 'Closed' : dollars(cost);
          const art = (
            <UpgradeStepArt kind={vehicle.kind} path={path} tier={tier} className="board-art" />
          );
          return (
            <button
              key={tier}
              className={`board-tier ${own ? 'is-own' : shut ? 'is-shut' : next ? 'is-next' : 'is-later'} ${pick.path === path && pick.tier === tier ? 'is-picked' : ''}`}
              data-tier={`${path}-${tier}`}
              aria-pressed={pick.path === path && pick.tier === tier}
              aria-label={`${name} tier ${tier}, ${tierName(vehicle.kind, path, tier)}. ${state}`}
              onClick={() => setInspect({ path, tier })}
            >
              <span className="board-badge">
                {stamped === tier ? (
                  <Stamp tone="sky" tilt={0}>
                    {art}
                  </Stamp>
                ) : (
                  art
                )}
                {own && (
                  <i className="board-mark is-check">
                    <Icon name="check" size=".6875rem" />
                  </i>
                )}
                {path === 'unique' && tier === 3 && (
                  <i className="board-mark is-star">
                    <Icon name="star" size=".75rem" />
                  </i>
                )}
              </span>
              <span className="board-price num">
                {shut ? <Icon name="lock" size=".75rem" /> : state}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Four paths on one board, and one card about the chosen tier. */
export function UpgradeBoard({
  vehicle,
  pick,
  gold,
}: {
  vehicle: OwnedVehicle;
  pick: Pick;
  /** Installing this tier is the best next step. */
  gold: boolean;
}) {
  const game = useGame();
  const { run, setInspect } = game;
  const { tall } = useRem();
  const [peek, setPeek] = useState<PathName | null>(null);
  const [stamped, setStamped] = useState<Pick | null>(null);
  /** Tier the player has just bought. Its steps are fitted one after the other. */
  const [goal, setGoal] = useState<Pick | null>(null);
  const [reading, setReading] = useState(false);

  useEffect(() => {
    setPeek(null);
    setStamped(null);
    setGoal(null);
    setReading(false);
  }, [vehicle.id]);
  // One click may pay for several tiers. The rules know one step at a time, so take them in turn, all
  // before the next paint so that no other click gets in between.
  useLayoutEffect(() => {
    if (!goal) return;
    if (vehicle.upgrades[goal.path] < goal.tier) return game.upgrade(goal.path);
    setStamped(goal);
    setGoal(null);
    setInspect(null);
  }, [goal, vehicle]);

  const { path, tier } = pick;
  const kind = vehicle.kind,
    fitted = vehicle.upgrades[path],
    name = pathName(kind, path);
  const own = tier <= fitted,
    shut = !own && tier > reachableTier(vehicle, path);
  const total = own || shut ? 0 : priceUpTo(run, vehicle, path, tier),
    lack = total - run.cash,
    steps = tier - fitted;
  const about = useMemo(() => {
    // A fitted tier is compared with the build before it, a closed one with its own path so far.
    const base =
      own || shut ? { ...vehicle, upgrades: { ...vehicle.upgrades, [path]: tier - 1 } } : vehicle;
    const after = { ...base, upgrades: { ...base.upgrades, [path]: tier } };
    return {
      changes: changesBetween(base, after, run),
      news: own || shut ? [] : waveNews(game.briefing.threats, vehicle, after, run),
      verdict: own || shut ? null : fixesWave(run, vehicle, after),
    };
  }, [run, vehicle, path, tier, own, shut, game.briefing]);
  const { changes, news, verdict } = about;
  const closes = own || shut ? null : closesForGood(vehicle, path, tier);
  const open = PATHS.filter(
    (p) => vehicle.upgrades[p] || reachableTier(vehicle, p) || peek === p,
  ).length;
  // Decided from the window and not from the card, so that looking at another tier moves nothing.
  const tight = open > 2 || tall - (game.settings.text - 100) / 5 < 54;

  return (
    <section
      className={`board-panel garage-panel panel from-right ${tight ? 'is-tight' : ''}`}
      aria-label="Upgrade paths"
    >
      <Sign place="yard" aside="Pick two. One can reach tier 5, the other stops at 2.">
        Upgrade paths
      </Sign>
      <div className="board-heads label num" aria-hidden="true">
        {TIERS.map((n) => (
          <span key={n}>Tier {n}</span>
        ))}
      </div>
      <div className="board">
        {PATHS.map((p) => (
          <Path
            key={p}
            vehicle={vehicle}
            path={p}
            pick={pick}
            stamped={stamped?.path === p ? stamped.tier : null}
            peeking={peek === p}
            onPeek={() => {
              setPeek(peek === p ? null : p);
              setInspect(peek === p ? null : { path: p, tier: 1 });
            }}
          />
        ))}
      </div>
      <div className={`board-card path-${path}`}>
        <UpgradeStepArt kind={kind} path={path} tier={tier} className="board-big" />
        <div className="board-about" key={`${vehicle.id}-${path}-${tier}-${reading}`}>
          <span className="board-which">
            {name}, {steps > 1 && !shut ? `tiers ${fitted + 1} to ${tier}` : `tier ${tier}`}
            {path === 'unique' && tier >= 3 && fitted < 3 && !shut && (
              <span className="is-info">
                <Icon name="star" size=".875rem" /> Unlocks {VEHICLE_ABILITIES[kind].name}
              </span>
            )}
          </span>
          <h3>{tierName(kind, path, tier)}</h3>
          {reading ? (
            <p className="board-full">
              {detail(kind, path, tier - 1)} {name} path: {UPGRADE_DIRECTIONS[kind][path]}
            </p>
          ) : (
            <>
              {changes.length ? (
                <ul className="board-changes num">
                  {changes.slice(0, 3).map((c) => (
                    <li key={c.label}>
                      <span>{c.label}</span> {c.from}
                      <Icon name="arrow" size=".8125rem" />
                      <span className="sr-only">to</span>
                      <b>{c.to}</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{detail(kind, path, tier - 1)}</p>
              )}
              {news.slice(0, 2).map(({ column, text }) => (
                <p key={column.kind} className="board-line-of">
                  With this tier:
                  <BalloonIcon kind={column.kind} layer={game.briefing.layers} size="1.125rem" />
                  <span className="sr-only">{column.name}</span>
                  <b className="is-good">{text}</b>
                </p>
              ))}
              {verdict && (
                <p className={`board-line-of is-${verdict.tone}`}>
                  {verdict.tone === 'good' && <Icon name="check" size=".875rem" />}
                  {verdict.text}
                  {verdict.power && (
                    <>
                      <span className="is-bad">{POWER[verdict.power.from]}</span>
                      <Icon name="arrow" size=".8125rem" />
                      <b className="is-good">{POWER[verdict.power.to]}</b>
                    </>
                  )}
                </p>
              )}
              {closes && <p className="board-closes">{closes}</p>}
              {shut && <p className="board-closes">{closedBecause(vehicle, path) ?? 'Closed.'}</p>}
            </>
          )}
        </div>
        <div className="board-buy">
          {own ? (
            <span className="board-fitted">
              <Icon name="check" /> Fitted
            </span>
          ) : shut ? (
            <span className="board-fitted is-shut">
              <Icon name="lock" /> Closed
            </span>
          ) : (
            <Key
              tone={gold ? 'gold' : 'blue'}
              spends
              sound={null}
              disabled={lack > 0 || !!goal}
              className="board-install"
              onClick={() => {
                const badge = document.querySelector(`[data-tier="${path}-${tier}"]`);
                if (badge) void payCoins(badge, total);
                setGoal(pick);
              }}
              sub={
                <span className="num">
                  {dollars(total)}
                  {steps > 1 && `, ${steps} tiers`}
                </span>
              }
            >
              Install
            </Key>
          )}
          {lack > 0 && !own && !shut && (
            <span className="board-lack num">
              <Icon name="lock" size=".75rem" /> {dollars(lack)} short
            </span>
          )}
          <Key
            tone="quiet"
            size="small"
            aria-pressed={reading}
            onClick={() => setReading((r) => !r)}
          >
            {reading ? 'Less' : 'More'}
          </Key>
        </div>
      </div>
      <p className="sr-only" role="status">
        {stamped && `${VEHICLES[kind].short}: ${tierName(kind, stamped.path, stamped.tier)} fitted`}
      </p>
    </section>
  );
}
