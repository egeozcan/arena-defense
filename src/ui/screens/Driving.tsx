import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ABILITIES, BALLOONS, VEHICLES, VEHICLE_ABILITIES } from '../../sim/data';
import { vehicleStats } from '../../sim/capabilities';
import { abilityCooldownTicks, vehicleAbilityCooldownTicks } from '../../sim/economy';
import type { SimVehicle } from '../../sim/engine';
import { contractCap, contractLabel, speedClearDeadline } from '../../sim/strategy';
import {
  canSwitchDriverSide,
  driverSide,
  driverViewAngle,
  isContactTool,
} from '../../sim/vehicle-pilot';
import { useGame } from '../game/useGame';
import { Resources, RoundPlate, TypesLeft } from '../hud/TopBar';
import { WaveBar } from '../hud/WaveBar';
import { BalloonIcon } from '../kit/BalloonIcon';
import { BumpCount, RushFrame } from '../kit/ChainMeter';
import { Hint } from '../kit/Hint';
import { Icon } from '../kit/Icon';
import { Kbd, Key } from '../kit/Key';
import { Screen } from '../kit/Screen';
import type { SimView } from '../sim-client';
import { bearingOf, readAim, toolState, type Aim } from './drive/aim';
import { Chain } from './drive/Chain';
import { Compass } from './drive/Compass';
import { Radar } from './drive/Radar';
import { useOutlined } from './drive/useOutlined';

const GUIDE_MS = 10_000;
/** How long each wave has been driven. The key guide goes after ten seconds, whoever is at the wheel. */
const driven = new WeakMap<SimView, number>();

const metres = (n: number) => Number(n.toFixed(1)).toString();
const clock = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** The cockpit. */
export function Driving() {
  const { sim, driverId } = useGame();
  const v = sim?.vehicles.find((v) => v.id === driverId);
  return sim && v ? <Seat sim={sim} v={v} /> : null;
}

function Seat({ sim, v }: { sim: SimView; v: SimVehicle }) {
  const game = useGame();
  const { paused, dialogs, driverControls, progress, speed, coach } = game;
  const input = driverControls.input.current;
  const outlined = useOutlined(sim, v, driverControls.input);
  const aim = readAim(v, sim, input, outlined);
  const view = bearingOf(driverViewAngle(v, input));
  const running = !paused && !dialogs.length;

  const [guide, setGuide] = useState(() => (driven.get(sim) ?? 0) < GUIDE_MS);
  useEffect(() => {
    if (!guide || !running) return;
    let last = performance.now();
    const timer = setInterval(() => {
      // A frozen page is not driving.
      const now = performance.now(),
        total = (driven.get(sim) ?? 0) + Math.min(now - last, 400);
      last = now;
      driven.set(sim, total);
      if (total >= GUIDE_MS) setGuide(false);
    }, 250);
    return () => clearInterval(timer);
  }, [guide, running, sim]);

  const [first] = useState(() => coach.needs('drive'));
  const { finish } = coach;
  useEffect(() => {
    if (!guide) finish('drive');
  }, [guide, finish]);

  const seconds = sim.secondsLeft;
  const contractId = sim.run.contract;
  const contractInfo = contractId ? contractLabel(contractId, sim.run) : null;
  const deadline =
    contractId === 'speed_clear'
      ? speedClearDeadline(
          sim.run.mode,
          sim.run.arena,
          sim.run.round,
          sim.plan.conditions.includes('ambush'),
        )
      : 0;
  const elapsedSec = sim.tick / 60;
  const contractFailed =
    (contractId === 'speed_clear' && elapsedSec > deadline) ||
    (contractId === 'iron_discipline' && sim.abilitiesUsed > 0) ||
    (contractId === 'compact_crew' &&
      sim.vehicles.length > contractCap(sim.run.mode, sim.run.round));
  return (
    <Screen className="drive">
      <div className="drive-shade" />
      {sim.rhythm.active(sim.tick) && <RushFrame />}
      <Resources />
      <div className="drive-left-stack">
        <TypesLeft />
        {contractInfo && (
          <div className={`drive-contract plate ${contractFailed ? 'is-missed' : ''}`}>
            <Icon name={contractFailed ? 'close' : 'star'} size=".8125rem" />
            <span>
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
          </div>
        )}
      </div>
      <RoundPlate
        title={
          <span className={seconds <= 10 ? 'drive-last' : seconds <= 30 ? 'drive-late' : ''}>
            {clock(seconds)}
            {speed > 1 && <small className="drive-pace">{speed}×</small>}
          </span>
        }
        aside={`${progress.left} balloon${progress.left === 1 ? '' : 's'} left`}
        extra={<Chain sim={sim} />}
      >
        <WaveBar />
      </RoundPlate>
      <Compass view={view} />
      <SeatBar />
      <Radar v={v} sim={sim} view={view} />
      {running && !driverControls.locked && (
        <button className="drive-capture plate from-top" onClick={driverControls.requestMouse}>
          <Icon name="mouse" />
          {driverControls.lockUnavailable ? (
            <b>Hold the right mouse button and drag to look</b>
          ) : (
            <>
              <b>Click to look around</b>
              <span className="label">Esc frees the pointer</span>
            </>
          )}
        </button>
      )}
      <Reticle v={v} tick={sim.tick} aim={aim} />
      {aim.target && (
        <div className="drive-target plate">
          <BalloonIcon
            kind={aim.target.kind}
            layer={aim.target.layer}
            armored={aim.target.armor}
            size="1.25rem"
          />
          <b className="num">
            {BALLOONS[aim.target.kind].name}
            {aim.target.kind === 'high' || aim.target.kind === 'carrier' ? '' : ' balloon'},{' '}
            {Math.max(1, Math.round(aim.distance))} m away
          </b>
        </div>
      )}
      <Controls v={v} sim={sim} />
      {guide && (
        <dl className="drive-guide plate from-right" data-keep="drive-guide">
          {[
            ['W A S D', 'Drive'],
            ['Space', 'Brake'],
            ['Mouse', 'Look'],
            ['Shift', 'Focus your aim'],
            ['R', 'Center view'],
            ['1 2 3', 'Game speed'],
          ].map(([key, what]) => (
            <div key={key}>
              <dt>
                <Kbd>{key}</Kbd>
              </dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
      )}
      {first && guide && (
        <Hint title="You have the wheel" className="drive-first">
          The rest of your fleet keeps fighting. F takes you back to it.
        </Hint>
      )}
    </Screen>
  );
}

/** Way out and system buttons. View and zoom have no meaning in the seat. */
function SeatBar() {
  const game = useGame();
  return (
    <div className="system-bar from-top" data-keep="drive-system">
      <Key icon="back" hotkey="f" onClick={game.exitVehicle} sound={null}>
        Back to fleet
      </Key>
      <Key size="small" icon="fullscreen" aria-label="Fullscreen" onClick={game.toggleFullscreen} />
      <Key
        size="small"
        icon={game.settings.muted ? 'mute' : 'sound'}
        aria-label={game.settings.muted ? 'Turn sound on' : 'Mute'}
        onClick={game.toggleSound}
      />
      <Key
        size="small"
        icon="pause"
        hotkey="p"
        chip={false}
        aria-label="Pause"
        onClick={game.openMenu}
      />
    </div>
  );
}

function Reticle({ v, tick, aim }: { v: SimVehicle; tick: number; aim: Aim }) {
  const last = useRef({ pops: v.pops, tick: -100, amount: 0 });
  if (v.pops > last.current.pops)
    last.current = { pops: v.pops, tick, amount: v.pops - last.current.pops };
  const hit = tick - last.current.tick < 22;
  return (
    <div className={`drive-aim is-${aim.tone}`}>
      <span className="drive-reticle" aria-hidden="true">
        <i className="drive-dot" />
        {hit && (
          <span key={last.current.tick}>
            <i className="drive-hit fx" />
            <b className="drive-plus display num">+{last.current.amount}</b>
          </span>
        )}
      </span>
      <span className="drive-do" role={v.state === 'stuck' ? 'status' : undefined}>
        <Icon name={aim.icon} />
        {aim.label}
      </span>
    </div>
  );
}

function Gear({ v }: { v: SimVehicle }) {
  const braking = useGame().driverControls.input.current.brake;
  const [letter, name] = braking
    ? ['Brake', 'Braking']
    : v.speed < -0.1
      ? ['R', 'Reverse']
      : v.speed > 0.1
        ? ['D', 'Drive']
        : ['N', 'Neutral'];
  return (
    <span
      className={`drive-gear well display is-${name.toLowerCase()}`}
      title={name}
      aria-label={`${name}, ${Math.round(Math.abs(v.speed) * 3.6)} kilometers per hour`}
      role="img"
    >
      {letter}
    </span>
  );
}

/** A ring that fills while something recharges, with the seconds inside. */
function Recharge({ wait, whole }: { wait: number; whole: number }) {
  return (
    <span
      className="drive-recharge num"
      style={{ '--full': 1 - Math.min(1, wait / whole) } as CSSProperties}
    >
      <span>{Math.ceil(wait / 60)}</span>
    </span>
  );
}

/** The slim plate between the dials: this vehicle, its tool and what its driver can press. */
function Controls({ v, sim }: { v: SimVehicle; sim: SimView }) {
  const game = useGame();
  const { paused, driverControls } = game;
  const input = driverControls.input.current;
  const ctx = { ...sim.run, tick: sim.tick };
  const stats = vehicleStats(v, ctx),
    tool = toolState(v, sim.tick, input.fire),
    rear = driverSide(v, input) === 'rear';
  // The dials leave a fixed share of the screen, but letters stop shrinking at 13 pixels.
  const tight = game.settings.text > 100 || innerHeight < 830 || innerWidth < 1300;
  const own = VEHICLE_ABILITIES[v.kind],
    ownWhole = vehicleAbilityCooldownTicks(sim.run, v.kind),
    wait = Math.max(0, v.cooldown - sim.tick),
    unlocked = v.upgrades.unique >= 3;
  const tier = sim.run.abilities.boost,
    boostWhole = abilityCooldownTicks(sim.run, 'boost', tier ?? 0),
    charges = sim.abilityReady.boost,
    ready = charges.filter((tick) => tick <= sim.tick).length,
    boostWait = Math.max(0, Math.min(...charges) - sim.tick),
    boosted = v.boostUntil > sim.tick;
  return (
    <section
      className={`drive-plate plate from-bottom ${tight ? 'is-tight' : ''}`}
      data-keep="drive-plate"
      aria-label={VEHICLES[v.kind].short}
    >
      <div className="drive-row">
        <Gear v={v} />
        <h2>{VEHICLES[v.kind].short}</h2>
        <span className={`drive-tool ${tool.busy ? 'is-live' : ''}`}>
          <Icon name={tool.icon} />
          {rear ? (
            'W drives backward'
          ) : (
            <span>
              {tool.tool && <span className="drive-extra">{tool.tool} </span>}
              {tool.text}
            </span>
          )}
        </span>
        <span className="drive-reach label num">
          <span title={`Reaches ${metres(stats.min)} to ${metres(stats.max)} m high`}>
            <Icon name="height" />
            <span className="sr-only">Reaches </span>
            {metres(stats.min)} to {metres(stats.max)} m
          </span>
          {!isContactTool(v.kind) && (
            <span title={`Reaches ${metres(stats.range)} m far`}>
              <Icon name="range" />
              <span className="sr-only">Range </span>
              {metres(stats.range)} m
            </span>
          )}
        </span>
        <span className="drive-pops label">
          <b className="display">
            <BumpCount value={v.pops} />
          </b>{' '}
          pop{v.pops === 1 ? '' : 's'}
          <span className="drive-extra"> by you</span>
        </span>
      </div>
      <div className="drive-row drive-keys">
        <span title={unlocked ? undefined : 'Its special path unlocks this at tier 3'}>
          <Key
            size="small"
            icon={!unlocked ? 'lock' : wait ? undefined : 'star'}
            hotkey="x"
            chip={unlocked}
            disabled={paused || !unlocked || wait > 0}
            onClick={game.driverAbility}
          >
            {unlocked && wait > 0 && <Recharge wait={wait} whole={ownWhole} />}
            {own.name}
            {!unlocked && ', tier 3'}
          </Key>
        </span>
        <span
          title={
            tier === undefined
              ? `Not owned. Buy ${ABILITIES.boost.name.toLowerCase()} in the garage`
              : 'Doubles speed and tool speed for 8 s'
          }
        >
          <Key
            size="small"
            icon={tier === undefined ? 'lock' : ready ? 'boost' : undefined}
            hotkey="q"
            chip={tier !== undefined}
            className={boosted ? 'is-running' : ''}
            disabled={paused || tier === undefined || !ready}
            onClick={game.driverBoost}
          >
            {tier !== undefined && !ready && (
              <Recharge wait={boostWait} whole={boostWhole} />
            )}
            {boosted ? 'Boosted' : 'Boost'}
            {ready > 1 && ' ×2'}
          </Key>
        </span>
        {canSwitchDriverSide(v) && (
          <Key
            size="small"
            icon="mirror"
            hotkey="c"
            disabled={paused}
            onClick={driverControls.switchSide}
          >
            {rear ? 'Look ahead' : 'Look back'}
          </Key>
        )}
        <Key
          size="small"
          icon="wheel"
          hotkey="Tab"
          disabled={paused || sim.vehicles.length < 2}
          onClick={game.nextVehicle}
        >
          Next
        </Key>
      </div>
    </section>
  );
}
