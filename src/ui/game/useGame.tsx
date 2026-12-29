import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ABILITIES,
  MODES,
  VEHICLES,
  arenaFor,
  canPlace,
  fitFleet,
  newRun,
  upgradeAllowed,
  upgradePrice,
  vehiclePrice,
  type AbilityKind,
  type ArenaKind,
  type Mode,
  type OwnedVehicle,
  type PathName,
  type Run,
  type TargetMode,
  type VehicleKind,
} from '../../sim/data';
import type { Summary } from '../../sim/engine';
import { canTargetBalloon } from '../../sim/capabilities';
import {
  canBuyAbility,
  canSellVehicle,
  purchaseAbility,
  sellRefund,
  sellVehicle,
} from '../../sim/economy';
import {
  DIRECTIVES,
  compactOverCap,
  contractOffers,
  directiveChoices,
  freshSeed,
  pendingDirective,
  roundPlan,
  supplyGrantCash,
  unwantedParked,
  type ContractId,
  type DirectiveId,
} from '../../sim/strategy';
import { canSwitchDriverSide, type DriverInput } from '../../sim/vehicle-pilot';
import { createEngineSound, playPop, playRush } from '../audio';
import { CombatAudio } from '../combat-audio';
import { afterDoor } from '../kit/door';
import { hotkeyOwner } from '../kit/hotkeys';
import { pressKey } from '../kit/motion';
import { advise, type Advice } from '../logic/advice';
import { firepower } from '../logic/firepower';
import { rescueFor } from '../logic/rescue';
import { useCoach } from '../logic/coach';
import { postmortem, type Postmortem } from '../logic/postmortem';
import { countRound, emptyStats, loadStats, saveStats, type RunStats } from '../logic/run-stats';
import { isIPad } from '../logic/hardware';
import { hasSavedGraphics, updateSettings, useSettings } from '../logic/settings';
import { trackRun, type WaveProgress } from '../logic/wave-progress';
import { SimClient, type SimView } from '../sim-client';
import { audioContext, playUi } from '../sound';
import { useDriverControls } from '../useDriverControls';
import { forecast } from '../wave-forecast';
import { loadRun, saveRun, markWave, openWave, firstTime } from './storage';
import { useSoundtrack } from './useSoundtrack';

/**
 * garage and setup are between waves, countdown and round are a wave, summary shows its result,
 * victory and over end the run.
 */
export type Phase = 'garage' | 'setup' | 'countdown' | 'round' | 'summary' | 'victory' | 'over';
export type GarageTab = 'shop' | 'upgrades' | 'abilities';
export interface GameNotice {
  text: string;
  bad: boolean;
  id: number;
  /** A button beside the text. The notice then stays longer. */
  action?: { label: string; run: () => void };
}
export type DialogName =
  'pause' | 'new' | 'help' | 'settings' | 'launch' | 'details' | 'quit' | 'directive';

function withVehicle(run: Run, v: OwnedVehicle): Run {
  return { ...run, cash: run.cash - v.spent, fleet: [...run.fleet, v], nextId: run.nextId + 1 };
}

/** Everything the screens read and every action they can take. One instance lives in the shell. */
export function useGameState() {
  const [run, setRun] = useState<Run>(loadRun);
  const [screen, setScreen] = useState<'title' | 'game'>('title');
  const [phase, setPhase] = useState<Phase>('setup');
  const [tab, setTab] = useState<GarageTab>('shop');
  /** Vehicle on the shop turntable. */
  const [shopKind, setShopKind] = useState<VehicleKind>('harvester');
  /** Upgrade the player is inspecting, or null for the suggested one. */
  const [inspect, setInspect] = useState<{ path: PathName; tier: number } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  /** Vehicle under the pointer in the rail or the arena. Lights it up in both. */
  const [hovered, setHovered] = useState<number | null>(null);
  const [sim, setSim] = useState<SimView | null>(null);
  const simRef = useRef<SimView | null>(null);
  const client = useRef<SimClient | null>(null);
  const [ready, setReady] = useState(false);
  const [engineError, setEngineError] = useState('');
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(false);
  const [, setFrame] = useState(0);
  /** What the launch check last warned about. The same state is not questioned twice. */
  const warned = useRef('');
  const [summary, setSummary] = useState<Summary | null>(null);
  /** The round `summary` belongs to. */
  const [lastRound, setLastRound] = useState<number | null>(null);
  const [loss, setLoss] = useState<Postmortem[]>([]);
  /** After a defeat: what the money from before the wave could still do about it. */
  const [comeback, setComeback] = useState<Advice | null>(null);
  const [stats, setStats] = useState<RunStats>(() => loadStats(run));
  const [gridOn, setGrid] = useState(false);
  const [placing, setPlacing] = useState<number | null>(null);
  /** Vehicle picked in the dock but not paid for yet: it is charged when it is placed. */
  const [order, setOrder] = useState<OwnedVehicle | null>(null);
  /** How the vehicle on the pointer is turned. The run learns of it when the vehicle lands. */
  const [turned, setTurned] = useState<{ id: number; rotation: number } | null>(null);
  const [countdown, setCountdown] = useState(2);
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [armed, setArmed] = useState<AbilityKind | null>(null);
  const [notice, setNotice] = useState<GameNotice | null>(null);
  /** Open dialogs, front-most last. A dialog opened from another returns to it. */
  const [dialogs, setDialogs] = useState<DialogName[]>([]);
  const [pendingAutoDirective, setPendingAutoDirective] = useState(false);
  const [newArena, setNewArena] = useState<ArenaKind>('barn');
  const [newMode, setNewMode] = useState<Mode>('easy');
  const [driverId, setDriverId] = useState<number | null>(null);
  const settings = useSettings();
  const coach = useCoach();
  const sound = !settings.muted;
  const drivingSpeed = useRef(1);
  const worldSurface = useRef<HTMLDivElement>(null);
  const lastDriverInput = useRef('');
  const engineVoice = useRef<ReturnType<typeof createEngineSound> | null>(null);
  const lastReplay = useRef<{ round: number; data: ReturnType<SimView['replay']> } | null>(null);
  const latest = useRef({
    screen,
    phase,
    dialogs,
    speed,
    paused,
    driverId,
    graphics: settings.graphics,
  });
  latest.current = {
    screen,
    phase,
    dialogs,
    speed,
    paused,
    driverId,
    graphics: settings.graphics,
  };
  // What was under the pointer is gone with its screen, without a pointerleave.
  useEffect(() => setHovered(null), [phase, screen]);
  useEffect(() => setTurned(null), [placing]);
  const notifiedPops = useRef(0);
  const notifiedRushes = useRef(0);
  const settled = useRef<SimView | null>(null);
  const interpolation = useRef(1);
  /** The run as it stood when the wave started. Defeat and quitting go back to it. */
  const checkpoint = useRef<Run>(run);
  /** The last result, for the garage, while the countdown can still be called off. */
  const lastResult = useRef<{ summary: Summary | null; round: number | null }>({
    summary: null,
    round: null,
  });
  const tracker = useRef<ReturnType<typeof trackRun> | null>(null);

  const owned =
    run.fleet.find((v) => v.id === selected) ?? (order?.id === selected ? order : undefined);
  /** The vehicle on the pointer: on order, waiting for its place, or being moved. */
  const inHand = useMemo(() => {
    if (placing === null) return undefined;
    const v = order?.id === placing ? order : run.fleet.find((v) => v.id === placing);
    return v && turned?.id === v.id ? { ...v, rotation: turned.rotation } : v;
  }, [placing, order, run.fleet, turned]);
  const liveVehicle = sim?.vehicles.find((v) => v.id === selected);
  const arena = useMemo(
    () => arenaFor(run.arena, run.round, run.seed, run.mode),
    [run.arena, run.round, run.seed, run.mode],
  );
  const plan = useMemo(() => roundPlan(run), [run.mode, run.round, run.seed, run.contract]);
  const deployed = useMemo(() => run.fleet.filter((v) => v.placed), [run.fleet]);
  const parked = useMemo(() => run.fleet.filter((v) => !v.placed), [run.fleet]);
  const unwanted = useMemo(
    () => unwantedParked(run, deployed.length, parked),
    [run.mode, run.round, run.contract, deployed.length, parked],
  );
  const overCap = useMemo(
    () => compactOverCap(run, deployed.length),
    [run.mode, run.round, run.contract, deployed.length],
  );
  const directiveDue = useMemo(() => pendingDirective(run), [run]);
  const briefing = useMemo(() => forecast(run), [run]);
  const advice = useMemo(() => advise(run), [run]);
  const power = useMemo(() => firepower(run, deployed), [run, deployed]);
  const tooWeak = deployed.length > 0 && power.level === 'light';
  const launchKey = [
    run.seed,
    run.round,
    run.contract ?? '',
    directiveDue ? 'dir' : '',
    overCap ? `cap-${overCap}` : '',
    ...briefing.gaps.map((g) => g.key),
    ...unwanted.map((v) => v.id),
    tooWeak && `weak-${deployed.length}`,
  ].join();
  const launchSeen = warned.current === launchKey;
  const active = phase === 'round';
  const finished = phase === 'summary' || phase === 'over' || phase === 'victory';
  /** True when a run worth continuing is saved. */
  const hasRun = run.round > 1 || run.fleet.length > 0 || Object.keys(run.abilities).length > 0;
  const lastWave = !run.freeplay && run.round >= MODES[run.mode].rounds;
  /** Balloons in the arena that nothing in the fleet can hit. */
  const outOfReach =
    active && sim
      ? sim.balloons.filter(
          (b) =>
            !sim.vehicles.some(
              (v) =>
                canTargetBalloon(v, b.y, b.armor, sim.run) ||
                canTargetBalloon(v, b.float, b.armor, sim.run),
            ),
        )
      : [];
  /** An ability that is ready and still gets at them. Ending the wave stays quiet while there is one. */
  const rescue =
    sim && outOfReach.length
      ? rescueFor(
          outOfReach,
          sim.vehicles,
          (kind) => sim.abilityReady[kind].some((t) => t <= sim.tick),
          sim.run,
        )
      : null;
  // Until the worker's first snapshot the view is empty, which would read as a finished wave.
  const progress: WaveProgress =
    sim && tracker.current && (sim.tick || sim.pending || sim.balloons.length)
      ? tracker.current(sim.balloons, sim.pending)
      : { done: 0, field: 0, coming: 1, toGo: 0, left: briefing.total, kinds: [] };

  const driverControls = useDriverControls({
    vehicleId: driverId,
    canSwitchSide: !!sim?.vehicles.some((v) => v.id === driverId && canSwitchDriverSide(v)),
    enabled: active && driverId !== null && !dialogs.length,
    paused,
    surface: worldSurface,
    onPause: (p) => {
      latest.current.paused = p;
      setPaused(p);
    },
    onExit: exitVehicle,
    onNext: nextVehicle,
    onAbility: driverAbility,
    onBoost: driverBoost,
    onSpeed: setSpeed,
  });
  useEffect(() => {
    if (driverId === null || !sound || paused || !active || !sim) return;
    const vehicle = sim.vehicles.find((v) => v.id === driverId);
    const ctx = audioContext();
    if (!vehicle || !ctx) return;
    const voice = createEngineSound(ctx, vehicle.kind);
    engineVoice.current = voice;
    return () => {
      voice.stop();
      engineVoice.current = null;
    };
  }, [driverId, sound, paused, active, sim]);
  useSoundtrack({ screen, phase, arena: run.arena, paused, sim, progress });
  useEffect(() => {
    // The round simulates in a worker; the page only renders its snapshots.
    const worker = new SimClient(setEngineError);
    client.current = worker;
    worker.ready.then(() => setReady(true)).catch(() => {});
    return () => {
      simRef.current?.dispose();
      simRef.current = null;
      worker.terminate();
      client.current = null;
    };
  }, []);
  useEffect(() => {
    if ((phase === 'garage' || phase === 'setup') && screen === 'game' && !saveRun(run))
      toast('This browser cannot save your run. Keep this tab open to continue.', true);
  }, [run, phase, screen]);
  useEffect(() => {
    if (!pendingAutoDirective) return;
    let cancelled = false;
    void afterDoor().then(() => {
      if (cancelled) return;
      setPendingAutoDirective(false);
      const now = latest.current;
      if (
        now.screen === 'game' &&
        !now.dialogs.length &&
        (now.phase === 'garage' || now.phase === 'setup')
      ) {
        setDialogs((open) => [...open.filter((d) => d !== 'directive'), 'directive']);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pendingAutoDirective]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.action ? 12000 : 4500);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    const combatAudio = new CombatAudio();
    let id = 0,
      last = 0,
      acc = 0,
      owed = 0,
      lastUI = 0,
      slow = { since: 0, frames: 0 };
    function loop(now: number) {
      const dt = last ? Math.min((now - last) / 1000, 0.12) : 0;
      const autoFallback = isIPad() && !hasSavedGraphics() && latest.current.graphics === 'high';
      const watchPhase = autoFallback
        ? latest.current.phase !== 'garage'
        : latest.current.phase === 'round';
      if (!watchPhase || latest.current.paused || document.hidden) slow = { since: now, frames: 0 };
      else if (!slow.since) slow = { since: now, frames: 1 };
      else if (++slow.frames && now - slow.since > (autoFallback ? 4_000 : 10_000)) {
        const fps = (slow.frames * 1000) / (now - slow.since);
        if (fps < (autoFallback ? 42 : 40)) {
          if (autoFallback) switchToLowGraphics();
          else offerLowGraphics();
        }
        slow = { since: now, frames: 0 };
      }
      last = now;
      const current = simRef.current;
      if (current && latest.current.phase === 'round')
        combatAudio.update(current, latest.current.paused ? null : audioContext());
      if (current && latest.current.phase === 'round' && !latest.current.paused) {
        acc += dt * latest.current.speed;
        // Ticks owed while the worker is busy carry over, capped like a stalled frame.
        while (acc >= 1 / 60 && owed < 8 && !current.summary) {
          acc -= 1 / 60;
          owed++;
        }
        if (owed === 8) acc = Math.min(acc, 1 / 60);
        if (owed && !current.summary) {
          let drive: { vehicleId: number; input: DriverInput } | undefined;
          const signature =
            latest.current.driverId !== null ? JSON.stringify(driverControls.input.current) : '';
          if (signature && signature !== lastDriverInput.current)
            drive = {
              vehicleId: latest.current.driverId!,
              input: { ...driverControls.input.current },
            };
          if (current.advance(owed, Math.min(1, acc * 60), drive)) {
            owed = 0;
            if (drive) lastDriverInput.current = signature;
          }
        }
        if (current.pops > notifiedPops.current) {
          const amount = current.pops - notifiedPops.current;
          notifiedPops.current = current.pops;
          const ctx = audioContext();
          if (ctx) playPop(ctx, current.events.slice(-amount), current.rhythm.streak);
        }
        if (current.rhythm.rushes > notifiedRushes.current) {
          notifiedRushes.current = current.rhythm.rushes;
          const ctx = audioContext();
          if (ctx) playRush(ctx);
        }
        if (current.summary?.cleared && current.tailTicks < 15) {
          current.tailTicks += dt * 60;
        } else if (current.summary && settled.current !== current) {
          settled.current = current;
          if (latest.current.driverId !== null) {
            setDriverId(null);
            latest.current.driverId = null;
            latest.current.speed = drivingSpeed.current;
            setSpeed(drivingSpeed.current);
            driverControls.releaseMouse();
          }
          settle(current, current.summary);
          setArmed(null);
          acc = 0;
          owed = 0;
        }
      }
      interpolation.current = current
        ? current.interpolate(
            now,
            latest.current.speed,
            latest.current.phase !== 'round' || latest.current.paused,
          )
        : 1;
      if (now - lastUI > 100) {
        const vehicle = current?.vehicles.find((v) => v.id === latest.current.driverId);
        if (vehicle)
          engineVoice.current?.update(Math.abs(vehicle.speed), vehicle.state === 'attacking');
        if (latest.current.phase === 'round' && !latest.current.paused) setFrame((f) => f + 1);
        lastUI = now;
      }
      id = requestAnimationFrame(loop);
    }
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
  /** A wave has ended: pay out, count it, and show the result over the still arena. */
  function settle(view: SimView, result: Summary) {
    const before = view.run;
    const livesRemaining = Math.max(0, before.lives - result.livesLost);
    const healedLives =
      livesRemaining > 0 && result.contract?.lives
        ? Math.min(MODES[before.mode].lives, livesRemaining + result.contract.lives)
        : livesRemaining;
    const after = {
      ...before,
      cash: before.cash + result.earned,
      lives: healedLives,
      // Targeting can change during the wave.
      fleet: before.fleet.map((v) => ({
        ...v,
        targeting: view.vehicles.find((live) => live.id === v.id)?.targeting ?? v.targeting,
      })),
    };
    // A lost wave counts as unfinished: the run goes on from before it.
    if (after.lives > 0) markWave(null);
    latest.current.phase = 'summary';
    // The garage still offers it when the wave itself is gone.
    lastReplay.current = { round: before.round, data: view.replay() };
    setPhase('summary');
    setSummary(result);
    setLastRound(before.round);
    setRun(after);
    setLoss(
      result.livesLost
        ? postmortem(
            view.balloons,
            before.fleet.filter((v) => v.placed),
            before,
          )
        : [],
    );
    if (after.lives <= 0) {
      setComeback(advise(checkpoint.current));
      return;
    }
    const totals = countRound(loadStats(before), before, result, view.vehicles);
    setStats(totals);
    saveStats(totals);
    // Saved at once, so closing the page on the result does not cost the round.
    saveRun(following(after));
  }
  /** The run with the next round's arena, in freeplay once the last round is won. */
  function following(r: Run): Run {
    const next: Run = {
      ...r,
      freeplay: r.freeplay || r.round >= MODES[r.mode].rounds,
      round: r.round + 1,
      fleet: fitFleet(arenaFor(r.arena, r.round + 1, r.seed, r.mode), r.fleet),
    };
    delete next.contract;
    return next;
  }
  function clearSim() {
    simRef.current?.dispose();
    simRef.current = null;
    tracker.current = null;
    setSim(null);
  }
  function toast(text: string, bad = false) {
    setNotice({ text, bad, id: performance.now() });
  }
  /** On an iPad without a saved choice, step down automatically if high graphics cannot hold frame rate. */
  function switchToLowGraphics() {
    if (latest.current.graphics === 'low' || hasSavedGraphics()) return;
    updateSettings({ graphics: 'low' });
    setNotice({
      text: 'Switched to low graphics for smoother play.',
      bad: false,
      id: performance.now(),
      action: {
        label: 'Keep high',
        run: () => {
          updateSettings({ graphics: 'high' });
          setNotice(null);
        },
      },
    });
  }
  /** Ten slow seconds in a wave. It is offered once per browser and never happens by itself. */
  function offerLowGraphics() {
    if (latest.current.graphics === 'low' || !firstTime('balloon-arena-low-offered-v1')) return;
    setNotice({
      text: 'The game runs slowly here.',
      bad: false,
      id: performance.now(),
      action: {
        label: 'Use low graphics',
        run: () => {
          updateSettings({ graphics: 'low' });
          setNotice(null);
        },
      },
    });
  }
  function refuse(text: string) {
    playUi('refuse');
    toast(text, true);
  }
  function openDialog(name: DialogName) {
    if (active) {
      latest.current.paused = true;
      setPaused(true);
    }
    setDialogs((open) => [...open.filter((d) => d !== name), name]);
  }
  function closeDialog() {
    setDialogs((open) => open.slice(0, -1));
  }
  /** Pause a wave, or open the menu between waves. */
  function openMenu() {
    if (active) {
      latest.current.paused = true;
      setPaused(true);
    } else openDialog('pause');
  }
  function resume() {
    setDialogs([]);
    latest.current.paused = false;
    setPaused(false);
    if (driverId !== null) driverControls.requestMouse();
  }
  /** Title to arena, with the saved run. */
  function play() {
    setDialogs([]);
    setScreen('game');
    playUi('open');
  }
  /** Back to the title. A wave in progress is dropped and the run returns to before it. */
  function quit() {
    if (driverId !== null) exitVehicle();
    setDialogs([]);
    if (active || phase === 'countdown' || phase === 'over') setRun(checkpoint.current);
    else if (phase === 'summary' || phase === 'victory')
      setRun(run.lives > 0 ? following(run) : checkpoint.current);
    clearSim();
    setPendingAutoDirective(false);
    setOrder(null);
    setPhase('setup');
    latest.current.phase = 'setup';
    setPaused(false);
    setPlacing(null);
    setSelected(null);
    setArmed(null);
    setScreen('title');
  }
  /** Same wave again, from the moment before it started. */
  function retry() {
    clearSim();
    setRun(checkpoint.current);
    setPhase('setup');
    setSummary(null);
    setLoss([]);
    setSelected(null);
    setPlacing(null);
  }
  /**
   * Buy a vehicle. With `deploy` it hangs on the pointer first and is only paid for when it lands on
   * the floor, so Esc costs nothing.
   */
  function buy(kind: VehicleKind, deploy = false) {
    const cost = vehiclePrice(run, kind);
    if (run.cash < cost)
      return refuse(
        `The ${VEHICLES[kind].short.toLowerCase()} costs $${(cost - run.cash).toLocaleString('en-US')} more than you have.`,
      );
    const v: OwnedVehicle = {
      id: run.nextId,
      kind,
      upgrades: { attack: 0, speed: 0, traction: 0, unique: 0 },
      spent: cost,
      placed: false,
      x: 0,
      z: 0,
      rotation: 0,
      targeting: 'Nearest',
    };
    setShopKind(kind);
    if (deploy) {
      setPhase('setup');
      setOrder(v);
      setSelected(v.id);
      setPlacing(v.id);
      return;
    }
    setRun((r) => withVehicle(r, v));
    setSelected(v.id);
    playUi('buy');
    toast(`${VEHICLES[kind].short} bought. Deploy it from the arena.`);
  }
  /** Dock key: a vehicle of this kind that waits in the garage goes first, then a new one. */
  function dock(kind: VehicleKind) {
    const waiting = parked.find((v) => v.kind === kind);
    if (order?.kind === kind) cancelPlacing();
    else if (waiting && waiting.id !== placing) deployVehicle(waiting.id);
    else buy(kind, true);
  }
  function upgrade(path: PathName) {
    if (!owned || phase !== 'garage' || !upgradeAllowed(owned, path)) return;
    const cost = upgradePrice(run, owned, path);
    if (run.cash < cost)
      return refuse(`You need $${(cost - run.cash).toLocaleString('en-US')} more.`);
    setRun((r) => ({
      ...r,
      cash: r.cash - cost,
      fleet: r.fleet.map((v) =>
        v.id === owned.id
          ? {
              ...v,
              spent: v.spent + cost,
              upgrades: { ...v.upgrades, [path]: v.upgrades[path] + 1 },
            }
          : v,
      ),
    }));
    playUi('install');
  }
  function sell() {
    if (!owned || phase !== 'garage') return;
    if (!canSellVehicle(run, owned.id))
      return refuse('Keep enough cash to replace your last vehicle.');
    const refund = sellRefund(run, owned);
    setRun((r) => sellVehicle(r, owned.id));
    setSelected(null);
    toast(`Vehicle sold for $${refund}.`);
  }
  const place = useCallback(
    (x: number, z: number) => {
      const vehicle = inHand;
      if (phase !== 'setup' || !vehicle) return;
      if (!canPlace(arena, run.fleet, vehicle, x, z))
        // The tag at the pointer already says why.
        return playUi('refuse');
      const landed = { ...vehicle, placed: true, x, z };
      let nextFleet: OwnedVehicle[];
      if (order?.id === vehicle.id) {
        nextFleet = [...run.fleet, landed];
        setRun((r) => withVehicle(r, landed));
        setOrder(null);
        playUi('buy');
      } else {
        nextFleet = run.fleet.map((v) => (v.id === vehicle.id ? landed : v));
        setRun((r) => ({ ...r, fleet: r.fleet.map((v) => (v.id === vehicle.id ? landed : v)) }));
      }
      const nextDeployedCount = nextFleet.filter((v) => v.placed).length;
      const remainingParked = nextFleet.filter((v) => !v.placed && v.id !== vehicle.id);
      const next = unwantedParked(run, nextDeployedCount, remainingParked)[0];
      setPlacing(next?.id ?? null);
      if (next) setSelected(next.id);
      playUi('place');
    },
    [phase, inHand, order, arena, run],
  );
  function deployVehicle(id: number) {
    setOrder(null);
    setPhase('setup');
    setSelected(id);
    setPlacing(id);
  }
  async function exportReplay() {
    if (!lastReplay.current) return;
    const { round, data } = lastReplay.current;
    const replay = await data;
    const blob = new Blob([JSON.stringify(replay, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `balloon-round-${round}-replay.json`;
    link.click();
    URL.revokeObjectURL(url);
  }
  function rotateVehicle() {
    if (phase !== 'setup') return;
    const quarter = (v: OwnedVehicle) => (v.rotation + Math.PI / 2) % (Math.PI * 2);
    if (inHand) return setTurned({ id: inHand.id, rotation: quarter(inHand) });
    if (!owned) return;
    const changed = { ...owned, rotation: quarter(owned) };
    if (changed.placed && !canPlace(arena, run.fleet, changed, changed.x, changed.z))
      return refuse('There isn’t enough room to rotate here. Move the vehicle first.');
    setRun((r) => ({ ...r, fleet: r.fleet.map((v) => (v.id === owned.id ? changed : v)) }));
  }
  function setup() {
    setPhase('setup');
    const next = unwanted[0];
    setPlacing(next?.id ?? null);
    if (next) setSelected(next.id);
  }
  function pickDirective(id: DirectiveId) {
    if (!pendingDirective(run) || !directiveChoices(run).includes(id)) return;
    setRun((r) => {
      if (!pendingDirective(r) || !directiveChoices(r).includes(id)) return r;
      return { ...r, directives: [...(r.directives ?? []), id] };
    });
    setDialogs((open) => open.filter((d) => d !== 'directive'));
    playUi('install');
    toast(`${DIRECTIVES[id].name} adopted.`);
  }
  function skipDirective() {
    if (!pendingDirective(run) || run.mode === 'easy') return;
    const grant = supplyGrantCash(run.round);
    setRun((r) => {
      if (!pendingDirective(r) || r.mode === 'easy') return r;
      return {
        ...r,
        cash: r.cash + supplyGrantCash(r.round),
        skippedDirectives: (r.skippedDirectives ?? 0) + 1,
      };
    });
    setDialogs((open) => open.filter((d) => d !== 'directive'));
    playUi('buy');
    toast(`Directive declined. +$${grant} supply grant.`);
  }
  function setContract(contract: ContractId | undefined) {
    if (phase !== 'setup' && phase !== 'garage') return;
    if (contract && !contractOffers(run, MODES[run.mode].lives).includes(contract)) return;
    setRun((r) => {
      if (contract && !contractOffers(r, MODES[r.mode].lives).includes(contract)) return r;
      const next = { ...r };
      if (contract) next.contract = contract;
      else delete next.contract;
      return next;
    });
    playUi('press');
  }
  function openGarage(next: GarageTab = 'shop', vehicleId?: number) {
    if (active || phase === 'countdown' || finished) return;
    if (vehicleId !== undefined) setSelected(vehicleId);
    else if (next === 'upgrades' && !owned && run.fleet.length) setSelected(run.fleet[0].id);
    setOrder(null);
    setPlacing(null);
    setInspect(null);
    setDialogs([]);
    setPhase('garage');
    setTab(next);
  }
  function unplaceVehicle() {
    if (!owned || phase !== 'setup') return;
    if (order) return cancelPlacing();
    setRun((r) => ({
      ...r,
      fleet: r.fleet.map((v) => (v.id === owned.id ? { ...v, placed: false } : v)),
    }));
    setPlacing(null);
    playUi('back');
  }
  function moveVehicle() {
    if (!owned || phase !== 'setup') return;
    setPlacing(owned.id);
  }
  function cancelPlacing() {
    if (order) setSelected(null);
    setOrder(null);
    setPlacing(null);
  }
  /** Do what the recommendation says. */
  function followAdvice() {
    if (advice.kind === 'deploy') deployVehicle(advice.vehicleId);
    else if (advice.kind === 'buy') buy(advice.vehicle, true);
    else if (advice.kind === 'upgrade') {
      openGarage('upgrades', advice.vehicleId);
      setInspect({ path: advice.path, tier: advice.tier });
    } else if (advice.kind === 'save' && advice.vehicle) {
      setShopKind(advice.vehicle);
      openGarage('shop');
    }
  }
  function toggleFullscreen() {
    const action = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    void action.catch(() => toast('Fullscreen is unavailable in this browser.'));
  }
  function toggleSound() {
    updateSettings({ muted: !settings.muted });
  }
  /** Start the wave, or open the launch check when something is left to fix. */
  function start(acceptRisk = false) {
    if (!deployed.length || !ready || phase !== 'setup' || !client.current) return;
    if (
      !acceptRisk &&
      !launchSeen &&
      (briefing.gaps.length || unwanted.length || tooWeak || directiveDue || overCap > 0)
    ) {
      warned.current = launchKey;
      return openDialog('launch');
    }
    setDialogs([]);
    checkpoint.current = run;
    markWave(run.round);
    const s = client.current.start(run);
    simRef.current = s;
    tracker.current = trackRun(run);
    setSim(s);
    lastResult.current = { summary, round: lastRound };
    setSummary(null);
    setLastRound(null);
    setLoss([]);
    setPaused(false);
    setPhase('countdown');
    setCountdown(2);
    setSelected(null);
    setOrder(null);
    setPlacing(null);
    setArmed(null);
    playUi('count');
    notifiedPops.current = 0;
    notifiedRushes.current = 0;
  }
  /** Nothing has happened yet, so the run is still the one from before the wave. */
  function cancelCountdown() {
    clearSim();
    markWave(null);
    setSummary(lastResult.current.summary);
    setLastRound(lastResult.current.round);
    setPhase('setup');
  }
  function finishWave() {
    if (active && !paused && sim?.canFinishEarly) sim.enqueue({ ability: 'finish' });
    setArmed(null);
  }
  function useAbility(kind: AbilityKind) {
    if (!sim || !active || paused) return;
    if (!sim.abilityReady[kind].some((t) => t <= sim.tick)) return;
    setArmed(armed === kind ? null : kind);
  }
  /** Fire the selected vehicle's own ability. */
  function useVehicleAbility(id = selected) {
    if (sim && active && !paused && id !== null) sim.enqueue({ ability: 'vehicle', vehicleId: id });
  }
  function enterVehicle(id = selected ?? sim?.vehicles[0]?.id) {
    if (
      !active ||
      !sim ||
      paused ||
      dialogs.length > 0 ||
      id === undefined ||
      !sim.vehicles.some((v) => v.id === id)
    )
      return;
    if (driverId === null) drivingSpeed.current = speed;
    latest.current.speed = 1;
    latest.current.driverId = id;
    setSpeed(1);
    setDriverId(id);
    setSelected(id);
    setArmed(null);
    lastDriverInput.current = '';
    driverControls.clear();
    sim.enqueue({ ability: 'pilot', vehicleId: id });
    driverControls.requestMouse();
    playUi('open');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  function exitVehicle() {
    simRef.current?.enqueue({ ability: 'pilot' });
    latest.current.driverId = null;
    latest.current.speed = drivingSpeed.current;
    setDriverId(null);
    setSpeed(drivingSpeed.current);
    lastDriverInput.current = '';
    driverControls.releaseMouse();
    playUi('back');
  }
  function nextVehicle() {
    if (!sim || paused || sim.vehicles.length < 2) return;
    const index = sim.vehicles.findIndex((v) => v.id === driverId);
    enterVehicle(sim.vehicles[(index + 1) % sim.vehicles.length].id);
  }
  function driverAbility() {
    if (!sim || driverId === null || paused) return;
    sim.enqueue({ ability: 'vehicle', vehicleId: driverId });
  }
  function driverBoost() {
    if (!sim || driverId === null || paused) return;
    sim.enqueue({ ability: 'boost', vehicleId: driverId });
  }
  function vehicleClick(id: number) {
    if (driverId !== null || (phase === 'setup' && inHand)) return;
    setSelected(id);
    if (active && armed === 'boost') {
      sim?.enqueue({ ability: 'boost', vehicleId: id });
      setArmed(null);
    }
  }
  function setTargeting(targeting: TargetMode) {
    if (!owned) return;
    if (active) sim?.enqueue({ ability: 'targeting', vehicleId: owned.id, targeting });
    setRun((r) => ({
      ...r,
      fleet: r.fleet.map((v) => (v.id === owned.id ? { ...v, targeting } : v)),
    }));
  }
  function point(x: number, z: number) {
    if (!active || paused || !armed) return;
    if (armed === 'pitchfork') {
      sim?.enqueue({ ability: armed, x: x + 0.5, z: z + 0.5 });
      setArmed(null);
    }
  }
  function gust(dx: number, dz: number) {
    if (active && !paused && armed === 'gust') {
      sim?.enqueue({ ability: 'gust', dx, dz });
      setArmed(null);
    }
  }
  /** Leave the results: on to the garage, or to the end of the run. */
  function nextRound() {
    if (phase !== 'summary') return;
    if (run.lives <= 0) {
      setPhase('over');
      return;
    }
    if (lastWave) {
      setPhase('victory');
      return;
    }
    advance('garage');
  }
  function advance(to: 'garage' | 'setup') {
    clearSim();
    const next = following(run);
    setRun(next);
    setPhase(to);
    setSelected(next.fleet[0]?.id ?? null);
    setPlacing(null);
    setInspect(null);
    setTab('upgrades');
    setArmed(null);
    if (pendingDirective(next)) setPendingAutoDirective(true);
  }
  function continueFreeplay() {
    if (phase === 'victory') advance('garage');
  }
  /** Replace the saved run with a new one. */
  function startRun(mode: Mode, kind: ArenaKind) {
    if (driverId !== null) exitVehicle();
    clearSim();
    setPendingAutoDirective(false);
    setOrder(null);
    const fresh = newRun(mode, kind, freshSeed(run.seed));
    markWave(null);
    setRun(fresh);
    checkpoint.current = fresh;
    // Fresh seeds and reset totals start each new run cleanly.
    setStats(emptyStats(fresh));
    saveStats(emptyStats(fresh));
    setPhase('setup');
    setScreen('game');
    setSpeed(1);
    setPlacing(null);
    setSummary(null);
    setLoss([]);
    setLastRound(null);
    setSelected(null);
    setTab('shop');
    setRotation(0);
    setZoom(1);
    setDialogs([]);
    setPaused(false);
    setArmed(null);
    playUi('open');
  }
  function buyAbility(kind: AbilityKind) {
    if (phase !== 'garage') return;
    if (!canBuyAbility(run, kind))
      return refuse(
        run.abilities[kind] === 2
          ? `${ABILITIES[kind].name} is fully upgraded.`
          : 'Keep enough cash for a vehicle before you buy abilities.',
      );
    setRun((r) => purchaseAbility(r, kind));
    playUi('install');
  }
  const rotateView = () => setRotation((r) => r - 1);
  const zoomIn = () => setZoom((z) => Math.min(1.6, z + 0.15));
  const zoomOut = () => setZoom((z) => Math.max(0.65, z - 0.15));

  useEffect(() => {
    if (phase !== 'countdown' || dialogs.length) return;
    if (countdown === 0) {
      // Esc in the last moment has already taken the wave away.
      if (!simRef.current) return;
      setPhase('round');
      playUi('go');
      return;
    }
    const timer = setTimeout(() => {
      setCountdown((n) => n - 1);
      playUi('count');
    }, 500);
    return () => clearTimeout(timer);
  }, [phase, countdown, dialogs.length]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const target = e.target instanceof Element ? e.target : null;
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.repeat ||
        (target?.closest('input, textarea') && e.key !== 'Escape')
      )
        return;
      // The driver's own handler takes the keys while driving; a paused driver uses the menu.
      if (driverId !== null && active && !paused && !dialogs.length) return;
      // Let focused controls use their native activation instead of game shortcuts.
      if (
        (e.key === 'Enter' || e.code === 'Space') &&
        // A list that was opened with the mouse keeps the focus, but not the pause key.
        target?.closest('button, a[href], select:focus-visible, summary, [role="button"]')
      )
        return;
      const owner = hotkeyOwner(e.key === '=' ? '+' : e.key === 'Backspace' ? 'Delete' : e.key);
      if (owner) {
        e.preventDefault();
        pressKey(owner);
        owner.click();
        return;
      }
      if (dialogs.length || screen === 'title') return;
      if (phase === 'countdown') {
        if (e.key === 'Escape') cancelCountdown();
        return;
      }
      const letter = e.key.toLowerCase();
      if (e.key === 'Escape') {
        e.preventDefault();
        if (placing !== null) cancelPlacing();
        else if (armed) setArmed(null);
        else if (active) paused ? resume() : openMenu();
        else if (selected !== null) setSelected(null);
        else if (phase === 'setup') openMenu();
        return;
      }
      if (e.code === 'Space' && active) {
        e.preventDefault();
        paused ? resume() : openMenu();
      } else if (letter === 'r') rotateVehicle();
      else if (letter === 'v') rotateView();
    }
    // Buttons keep focus after a click, and Space would then press them again instead of pausing.
    function release(e: MouseEvent) {
      const button = e.target instanceof Element ? e.target.closest('button') : null;
      if (e.detail && button && !button.closest('[role="dialog"]')) button.blur();
    }
    window.addEventListener('keydown', key);
    window.addEventListener('click', release);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('click', release);
    };
  });

  return {
    // The run and where the player is
    run,
    screen,
    phase,
    active,
    finished,
    ready,
    engineError,
    hasRun,
    /** The wave of this round was started and never finished. */
    interrupted: openWave() === run.round,
    lastWave,
    arena,
    plan,
    deployed,
    parked,
    unwanted,
    overCap,
    directiveDue,
    briefing,
    advice,
    launchSeen,
    comeback,
    order,
    stats,
    loss,
    summary,
    lastRound,
    countdown,
    // Selection and tools
    selected,
    setSelected,
    hovered,
    setHovered,
    owned,
    liveVehicle,
    placing,
    inHand,
    grid: gridOn || (phase === 'setup' && placing !== null && settings.grid),
    setGrid,
    armed,
    setArmed,
    tab,
    setTab,
    shopKind,
    setShopKind,
    inspect,
    setInspect,
    // The running wave
    sim,
    speed,
    setSpeed,
    paused,
    progress,
    outOfReach,
    rescue,
    power,
    tooWeak,
    interpolation,
    driverId,
    driverControls,
    // Dialogs, notices, settings
    dialogs,
    openDialog,
    closeDialog,
    openMenu,
    resume,
    notice,
    setNotice,
    toast,
    refuse,
    settings,
    coach,
    toggleSound,
    toggleFullscreen,
    newArena,
    setNewArena,
    newMode,
    setNewMode,
    // View
    worldSurface,
    rotation,
    zoom,
    rotateView,
    zoomIn,
    zoomOut,
    // Actions
    play,
    quit,
    retry,
    startRun,
    continueFreeplay,
    nextRound,
    start,
    cancelCountdown,
    finishWave,
    setup,
    pickDirective,
    skipDirective,
    setContract,
    openGarage,
    followAdvice,
    buy,
    dock,
    buyAbility,
    upgrade,
    sell,
    place,
    deployVehicle,
    moveVehicle,
    rotateVehicle,
    unplaceVehicle,
    cancelPlacing,
    vehicleClick,
    setTargeting,
    useAbility,
    useVehicleAbility,
    point,
    gust,
    enterVehicle,
    exitVehicle,
    nextVehicle,
    driverAbility,
    driverBoost,
    exportReplay,
  };
}
export type Game = ReturnType<typeof useGameState>;

const GameContext = createContext<Game | null>(null);
export const GameProvider = GameContext.Provider;
export function useGame(): Game {
  const game = useContext(GameContext);
  if (!game) throw new Error('useGame needs the game shell around it');
  return game;
}
