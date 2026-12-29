import { useEffect, useRef, useState } from 'react';
import type { OwnedVehicle, VehicleKind } from '../../sim/data';
import { footprint } from '../../sim/data';
import { prepareGarage, releaseGarage } from '../../render/showroom-prepare';
import { screenPoint } from '../../render/screen-point';
import { isConstrainedMemory } from '../logic/hardware';
import { useGame } from '../game/useGame';
import { FleetRail, GoesFor, type FleetState } from '../hud/FleetRail';
import { ARENA_NAMES, MODE_NAMES, Resources, RoundPlate, SystemBar } from '../hud/TopBar';
import { payCoins } from '../kit/coins';
import { Hint } from '../kit/Hint';
import { Key } from '../kit/Key';
import { Screen } from '../kit/Screen';
import { stockVehicle } from '../wave-forecast';
import { Dock } from './deploy/Dock';
import { NextWave } from './deploy/NextWave';
import { PlacingPlate, WhyNot } from './deploy/Placing';
import { useGarageDoor } from '../game/useGarageDoor';
import { band, lower, startLine } from './deploy/words';

/** Between waves in the arena: next wave, fleet, shop dock. */
export function Deploy() {
  const game = useGame();
  const {
    run,
    order,
    placing,
    inHand,
    deployed,
    parked,
    unwanted,
    overCap,
    directiveDue,
    briefing,
    advice,
    coach,
    ready,
  } = game;
  const { leaving, through } = useGarageDoor();
  const [pointed, setPointed] = useState<VehicleKind | null>(null);
  /** Vehicles that can hit the balloons under the pointer in the chart. */
  const [answers, setAnswers] = useState<number[] | null>(null);
  /** Below 960 px the two side panels share the screen. */
  const [side, setSide] = useState<'wave' | 'fleet' | null>('wave');

  useEffect(() => {
    if (game.settings.graphics === 'high' && !isConstrainedMemory()) void prepareGarage();
    else void releaseGarage();
  }, [game.settings.graphics]);

  // The coins fly once the vehicle stands on the floor.
  const bought = useRef<OwnedVehicle | null>(null);
  useEffect(() => {
    const before = bought.current;
    bought.current = order;
    const landed = !order && before && run.fleet.find((v) => v.id === before.id && v.placed);
    if (!landed) return;
    const [w, d] = footprint(landed);
    const spot = screenPoint(landed.x + w / 2, 1, landed.z + d / 2);
    if (spot) void payCoins(spot, landed.spent);
  }, [order, run.fleet]);

  useEffect(() => {
    if (run.fleet.length || placing !== null) coach.finish('buy');
    if (deployed.length) coach.finish('place');
  }, [run.fleet.length, placing, deployed.length, coach]);

  useEffect(() => setPointed(null), [placing]);

  const first = run.round === 1 && !run.freeplay;
  const welcome = !run.fleet.length && advice.kind === 'buy' ? advice.vehicle : null;
  const checks =
    !game.launchSeen &&
    (briefing.gaps.length > 0 ||
      unwanted.length > 0 ||
      game.tooWeak ||
      directiveDue ||
      overCap > 0);
  const mark = !first
    ? null
    : inHand
      ? coach.needs('place') && 'place'
      : welcome
        ? coach.needs('buy') && 'buy'
        : deployed.length > 0 && !advice.fix && coach.needs('start') && 'start';
  const framed =
    inHand ??
    (pointed
      ? (parked.find((v) => v.kind === pointed) ?? stockVehicle(pointed))
      : run.fleet.find((v) => v.id === (game.hovered ?? game.selected)));

  function stateOf(v: OwnedVehicle): FleetState {
    if (v.id === placing) return { text: 'Placing', icon: 'move', tone: 'info' };
    if (!v.placed)
      return {
        text: 'Parked',
        icon: unwanted.includes(v) ? 'alert' : 'clock',
        tone: unwanted.includes(v) ? 'warn' : 'dim',
        full: unwanted.includes(v) ? 'Only deployed vehicles fight' : 'Parked for Skeleton Crew',
      };
    return { text: v.id === game.selected ? band(v, run) : 'Ready', icon: 'check', tone: 'good' };
  }
  function follow() {
    // Upgrades and savings lead to the garage, everything else happens on this floor.
    if (advice.kind === 'upgrade' || advice.kind === 'save') void through((g) => g.followAdvice());
    else game.followAdvice();
  }

  return (
    <Screen className="deploy" leave={!leaving} data-side={side ?? 'none'}>
      <Resources />
      <RoundPlate title="Get ready" aside={`${ARENA_NAMES[run.arena]}, ${MODE_NAMES[run.mode]}`} />
      <SystemBar grid />
      <div className="deploy-tabs from-top" role="group" aria-label="Panels">
        {(['wave', 'fleet'] as const).map((name) => (
          <Key
            key={name}
            size="small"
            tone={side === name ? 'cream' : 'blue'}
            aria-pressed={side === name}
            onClick={() => setSide(side === name ? null : name)}
          >
            {name === 'wave' ? 'Next wave' : 'Your fleet'}
          </Key>
        ))}
      </div>
      <NextWave
        inHand={inHand}
        highlight={framed}
        onFollow={follow}
        onAnswers={(ids) => {
          setAnswers(ids);
          game.setHovered(ids?.length === 1 ? ids[0] : null);
        }}
      />
      <FleetRail
        stateOf={stateOf}
        // Cards that cannot answer the balloons under the pointer step back.
        badge={(v) => answers && !answers.includes(v.id) && <i className="deploy-idle" hidden />}
        panel={
          inHand
            ? undefined
            : (v) => (
                <>
                  <div className="deploy-actions">
                    {v.placed ? (
                      <>
                        <Key size="small" icon="move" hotkey="m" onClick={game.moveVehicle}>
                          Move
                        </Key>
                        <Key size="small" icon="rot" hotkey="r" onClick={game.rotateVehicle}>
                          Rotate
                        </Key>
                      </>
                    ) : (
                      <Key
                        size="small"
                        icon="move"
                        hotkey="m"
                        onClick={() => game.deployVehicle(v.id)}
                      >
                        Deploy
                      </Key>
                    )}
                    <Key
                      size="small"
                      icon="wrench"
                      hotkey="u"
                      onClick={() => void through((g) => g.openGarage('upgrades', v.id))}
                    >
                      Upgrade
                    </Key>
                    {v.placed && (
                      <Key
                        size="small"
                        icon="minus"
                        hotkey="Delete"
                        sound={null}
                        onClick={game.unplaceVehicle}
                      >
                        Recall
                      </Key>
                    )}
                  </div>
                  <GoesFor vehicle={v} />
                </>
              )
        }
      />
      {inHand ? (
        <>
          <PlacingPlate vehicle={inHand} />
          <WhyNot vehicle={inHand} />
        </>
      ) : (
        <>
          <Dock
            recommended={directiveDue ? null : welcome}
            pointed={pointed}
            onPoint={setPointed}
            onGarage={() => void through((g) => g.openGarage())}
          />
          <Key
            className="deploy-start from-bottom"
            size="large"
            trail="play"
            hotkey="Enter"
            tone={
              deployed.length && !directiveDue && !overCap && !(advice.fix && advice.label)
                ? 'gold'
                : 'blue'
            }
            disabled={!deployed.length || !ready}
            sub={
              ready || !deployed.length
                ? startLine({
                    briefing,
                    deployed,
                    parked: unwanted,
                    tooWeak: game.tooWeak,
                    advice,
                    pendingDirective: directiveDue,
                    compactOverCap: overCap,
                    ctx: run,
                  })
                : 'Loading'
            }
            onClick={() => {
              if (!checks) coach.finish('start');
              game.start();
            }}
          >
            Start wave
          </Key>
        </>
      )}
      {mark === 'buy' && welcome && (
        <Hint title="This one reaches them" step="1 of 3" className="coach-buy">
          Click the {lower(welcome)} to pick it up.
        </Hint>
      )}
      {mark === 'place' && (
        <Hint title="Put it on the floor" step="2 of 3" className="coach-place">
          Click a free spot. The arrow shows which way it looks.
        </Hint>
      )}
      {mark === 'start' && (
        <Hint title="Start the wave" step="3 of 3" className="coach-start">
          Your{' '}
          {deployed.length > 1
            ? 'vehicles drive themselves'
            : `${lower(deployed[0].kind)} drives itself`}
          . Pop them all in 3 minutes. Any left cost lives.
        </Hint>
      )}
    </Screen>
  );
}
