import { useEffect, useMemo, useState } from 'react';
import {
  ABILITIES,
  vehicleRadius,
  type AbilityKind,
  type Arena,
  type OwnedVehicle,
} from '../../../sim/data';
import { abilityCooldownTicks, abilityCost, canBuyAbility } from '../../../sim/economy';
import { gustLowerAmount, pitchforkRadius } from '../../../sim/strategy';
import { screenPoint } from '../../../render/screen-point';
import { useGame } from '../../game/useGame';
import { payCoins } from '../../kit/coins';
import { Icon, type IconName } from '../../kit/Icon';
import { Key } from '../../kit/Key';
import { Sign } from '../../kit/Sign';
import { Nameplate } from './Turntable';

const KINDS = Object.keys(ABILITIES) as AbilityKind[];
const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;
const ABOUT: Record<
  AbilityKind,
  { name: string; icon: IconName; text: string; good: string; limits: string[]; ring: string }
> = {
  gust: {
    name: 'Gust',
    icon: 'wind',
    text: 'Pushes every balloon, and pulls high-flyers down 3 m',
    good: 'Brings high-flyers down',
    limits: ['The whole arena', 'Does no damage'],
    ring: 'You drag where it blows',
  },
  boost: {
    name: 'Boost',
    icon: 'boost',
    text: 'One vehicle moves and works twice as fast for 8 s',
    good: 'Twice as fast for 8 s',
    limits: ['One vehicle'],
    ring: 'You click one vehicle',
  },
  pitchfork: {
    name: 'Pitchfork',
    icon: 'fork',
    text: '3 damage in a small circle, straight through armor',
    good: 'Goes straight through armor',
    limits: ['Any height'],
    ring: 'Its real size on your arena',
  },
};
/** Radius of the pitchfork in metres, as in the simulation. */
const FORK = 1.5;

/** Seconds to recharge with `level` steps bought. The second step takes a fifth off. */
const recharge = (kind: AbilityKind, level: number) =>
  Math.round(ABILITIES[kind].cooldown * (level >= 2 ? 0.8 : 1));

/** The most open floor near the middle of the arena, so that nothing hides the ring. */
export function openFloor(arena: Arena, fleet: OwnedVehicle[]) {
  let best = { x: arena.width / 2, z: arena.depth / 2 },
    top = -Infinity;
  for (let x = 4; x <= arena.width - 4; x++)
    for (let z = 4; z <= arena.depth - 4; z++) {
      const room = Math.min(
        ...arena.obstacles.map((o) =>
          Math.hypot(
            Math.max(0, Math.abs(x - o.x) - o.w / 2),
            Math.max(0, Math.abs(z - o.z) - o.d / 2),
          ),
        ),
        ...fleet
          .filter((v) => v.placed)
          .map((v) => Math.hypot(v.x - x, v.z - z) - vehicleRadius(v)),
      );
      const score = Math.min(room, 8) - Math.hypot(x - arena.width / 2, z - arena.depth / 2) * 0.12;
      if (score > top) {
        top = score;
        best = { x, z };
      }
    }
  return best;
}

type Floor = [number, number][];
const circle = (x: number, z: number, r: number): Floor =>
  Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    return [x + Math.cos(a) * r, z + Math.sin(a) * r];
  });
/** An arrow of `length` metres along x with its tail at the given place. */
const arrow = (x: number, z: number, length: number): Floor => [
  [x, z - 0.4],
  [x + length - 2, z - 0.4],
  [x + length - 2, z - 1.3],
  [x + length, z],
  [x + length - 2, z + 1.3],
  [x + length - 2, z + 0.4],
  [x, z + 0.4],
];

/**
 * Shapes painted on the floor of the player's own arena, in its true scale. The camera may still be
 * gliding, so they are projected anew every frame; the page only changes when the picture does.
 */
function FloorMarks({
  shapes,
  label,
  at,
  side,
}: {
  shapes: Floor[];
  label: string;
  at: readonly [number, number];
  /** Where the label stands from its place. */
  side: 'above' | 'left' | 'below';
}) {
  const [drawn, setDrawn] = useState<{ paths: string[]; x: number; y: number } | null>(null);
  useEffect(() => {
    let id = 0,
      last = '';
    function frame() {
      id = requestAnimationFrame(frame);
      const spot = screenPoint(at[0], 0, at[1]);
      if (!spot) return;
      const paths = shapes.map(
        (shape) =>
          `M${shape
            .map(([x, z]) => {
              const p = screenPoint(x, 0.03, z)!;
              return `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
            })
            .join('L')}Z`,
      );
      if (paths[0] === last) return;
      last = paths[0];
      setDrawn({ paths, ...spot });
    }
    frame();
    return () => cancelAnimationFrame(id);
  }, [shapes, at]);
  if (!drawn) return null;
  return (
    <div className="abil-floor" aria-hidden="true">
      <svg>
        {drawn.paths.map((d, i) => (
          <g key={i}>
            <path d={d} className="abil-edge" />
            <path d={d} className="abil-shape" />
          </g>
        ))}
      </svg>
      <span className={`is-${side}`} style={{ left: drawn.x, top: drawn.y }}>
        {label}
      </span>
    </div>
  );
}

/** The three abilities the player aims, over the player's own arena. */
export function Abilities() {
  const game = useGame();
  const { run, arena } = game;
  const [kind, setKind] = useState<AbilityKind>(
    () =>
      KINDS.find((k) => run.abilities[k] === undefined && canBuyAbility(run, k)) ??
      KINDS.find((k) => canBuyAbility(run, k)) ??
      'gust',
  );
  const forkRadius = pitchforkRadius(run);
  const gustDrop = gustLowerAmount(run);
  const recharge = (k: AbilityKind, lvl: number) =>
    Math.round(abilityCooldownTicks(run, k, lvl >= 2 ? 1 : 0) / 60);
  const textOf = (k: AbilityKind) =>
    k === 'gust'
      ? `Pushes every balloon, and pulls high-flyers down ${Number(gustDrop.toFixed(1))} m`
      : k === 'pitchfork'
        ? `3 damage in a ${Number(forkRadius.toFixed(1))} m circle, straight through armor`
        : ABOUT[k].text;
  const about = ABOUT[kind];
  const marks = useMemo(() => {
    const spot = openFloor(arena, run.fleet);
    if (kind === 'pitchfork') {
      return {
        shapes: [circle(spot.x, spot.z, forkRadius)],
        at: [spot.x, spot.z] as const,
        side: 'left' as const,
      };
    }
    if (kind === 'boost') {
      const v = run.fleet.find((o) => o.placed);
      if (!v) return null;
      const r = vehicleRadius(v) + 1;
      return { shapes: [circle(v.x, v.z, r)], at: [v.x, v.z] as const, side: 'above' as const };
    }
    const from = Math.min(spot.x, arena.width - 9) - 4;
    return {
      shapes: [-4, 0, 4].map((dz) => arrow(from + Math.abs(dz) * 0.4, spot.z + dz, 8)),
      at: [spot.x + 3.5, spot.z + 3.5] as const,
      side: 'below' as const,
    };
  }, [arena, run.fleet, kind, forkRadius]);

  const level = (run.abilities[kind] ?? -1) + 1;
  const cost = level < 3 ? abilityCost(run, kind) : 0;
  const lack = cost - run.cash;
  const allowed = canBuyAbility(run, kind);
  return (
    <>
      <div className="abil-shade" />
      {marks && (
        <FloorMarks
          key={kind}
          shapes={marks.shapes}
          at={marks.at}
          side={marks.side}
          label={about.ring}
        />
      )}
      <div className="garage-about">
        <Nameplate key={`name-${kind}`} name={about.name} good={about.good} limits={about.limits} />
      </div>
      <section className="abil-panel garage-panel panel from-right" aria-label="Your abilities">
        <Sign place="yard" aside="Yours to aim in every round">
          Your abilities
        </Sign>
        <div className="abil-rows">
          {KINDS.map((k) => {
            const a = ABOUT[k],
              has = (run.abilities[k] ?? -1) + 1;
            return (
              <button
                key={k}
                className={`abil-row well ${k === kind ? 'is-chosen' : ''}`}
                aria-pressed={k === kind}
                onClick={() => setKind(k)}
              >
                <span className={`abil-icon ${has ? '' : 'is-locked'}`}>
                  <Icon name={a.icon} size="1.875rem" />
                </span>
                <span className="abil-text">
                  <b className="display">{a.name}</b>
                  <span>{textOf(k)}</span>
                </span>
                <span className="abil-level">
                  <span className="label">{has ? `Level ${has} of 3` : 'Not bought'}</span>
                  <span className="abil-pips" aria-hidden="true">
                    {[1, 2, 3].map((n) => (
                      <i key={n} className={n <= has ? 'is-on' : ''} />
                    ))}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="abil-card">
          <div>
            <span className="board-which">
              {about.name}, {level < 3 ? `level ${level + 1}` : 'level 3'}
            </span>
            <p className="num">
              {level === 3 ? (
                <>
                  <span className="label">Recharge</span> {recharge(kind, 3)} s
                  <span className="label">Charges</span> 2
                </>
              ) : level === 2 ? (
                <>
                  <span className="label">Charges</span> 1
                  <Icon name="arrow" size=".875rem" />
                  <b>2</b>
                </>
              ) : (
                <>
                  <span className="label">Recharge</span> {recharge(kind, 1)} s
                  {level === 1 && (
                    <>
                      <Icon name="arrow" size=".875rem" />
                      <b>{recharge(kind, 2)} s</b>
                    </>
                  )}
                </>
              )}
            </p>
            {level < 3 && !allowed && (
              <p className="abil-why">
                {lack > 0
                  ? `${dollars(lack)} more needed.`
                  : 'Keep enough cash to buy a vehicle first.'}
              </p>
            )}
          </div>
          {level === 3 ? (
            <span className="board-fitted">
              <Icon name="check" /> All levels fitted
            </span>
          ) : (
            <Key
              className="abil-install"
              spends
              sound={null}
              icon={allowed ? undefined : 'lock'}
              disabled={!allowed}
              onClick={(e) => {
                void payCoins(e.currentTarget, cost);
                game.buyAbility(kind);
              }}
            >
              Install <span className="num">{dollars(cost)}</span>
            </Key>
          )}
        </div>
        <p className="abil-note">
          Each vehicle has an ability of its own as well. It unlocks at tier 3 of its special path.
        </p>
      </section>
    </>
  );
}
