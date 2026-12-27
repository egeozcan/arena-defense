import type { CSSProperties } from 'react';
import { ABILITIES, type AbilityKind } from '../../../sim/data';
import { abilityCost } from '../../../sim/economy';
import { gustLowerAmount, pitchforkRadius } from '../../../sim/strategy';
import { useGame } from '../../game/useGame';
import { Icon, type IconName } from '../../kit/Icon';
import { Key } from '../../kit/Key';
import { chargeOf } from './moments';

const BELT: { kind: AbilityKind; name: string; icon: IconName; hotkey: string; aim: string }[] = [
  {
    kind: 'gust',
    name: 'Gust',
    icon: 'wind',
    hotkey: 'q',
    aim: 'Drag where the wind should blow',
  },
  { kind: 'boost', name: 'Boost', icon: 'boost', hotkey: 'w', aim: 'Click a vehicle' },
  {
    kind: 'pitchfork',
    name: 'Pitchfork',
    icon: 'fork',
    hotkey: 'e',
    aim: 'Click where it should land',
  },
];
export const abilityOf = (kind: AbilityKind) => BELT.find((a) => a.kind === kind)!;

/** The three abilities. The row is not there until one is owned. */
export function AbilityBelt({ called }: { called: AbilityKind | null }) {
  const { run, sim, active, armed, setArmed, useAbility: arm } = useGame();
  if (!Object.keys(run.abilities).length) return null;
  const aiming = armed ? abilityOf(armed) : null;
  return (
    <div className="ability-dock">
      {aiming && (
        <div className="ability-aim plate" key={aiming.kind} role="status">
          <Icon name={aiming.icon} size="1.5rem" />
          <b>{aiming.aim}</b>
          <Key size="small" hotkey="Escape" sound="back" onClick={() => setArmed(null)}>
            Cancel
          </Key>
        </div>
      )}
      <div className="ability-belt">
        {BELT.map(({ kind, name, icon, hotkey }, i) => {
          const charge = chargeOf(kind, run, sim?.abilityReady[kind] ?? [], sim?.tick ?? 0);
          const stagger = { '--stagger': `${i * 40}ms` } as CSSProperties;
          if (!charge.owned) {
            const price = `$${abilityCost(run, kind).toLocaleString('en-US')} in the garage`;
            return (
              <div
                key={kind}
                className="ability is-locked from-bottom"
                style={stagger}
                title={price}
              >
                <Icon name="lock" />
                <span className="ability-name">{name}</span>
                <span className="sr-only">not owned, {price}</span>
              </div>
            );
          }
          const desc =
            kind === 'gust'
              ? `Drag across the arena to push balloons. Pulls high-flyers down ${Number(gustLowerAmount(run).toFixed(1))} m.`
              : kind === 'pitchfork'
                ? `Click the arena to deal 3 damage in a ${Number(pitchforkRadius(run).toFixed(1))} m radius.`
                : ABILITIES[kind].description;
          const ready = charge.ready && active;
          const state = armed === kind ? 'is-armed' : armed ? 'is-dimmed' : '';
          return (
            <div
              key={kind}
              className={`ability from-bottom ${state} ${called === kind && !armed ? 'is-called' : ''}`}
              style={stagger}
              title={desc}
            >
              <Key
                className={`ability-key ${charge.ready ? 'is-ready' : ''}`}
                icon={icon}
                hotkey={hotkey}
                aria-disabled={!ready || undefined}
                aria-pressed={armed === kind}
                aria-label={`${ABILITIES[kind].name}, ${charge.ready ? 'ready' : `ready in ${charge.wait} s`}. ${desc}`}
                sound={ready ? 'press' : 'refuse'}
                style={{ '--charge': `${charge.filled * 100}%` } as CSSProperties}
                onClick={() => ready && arm(kind)}
              >
                {!charge.ready && <span className="num">{charge.wait}</span>}
              </Key>
              {charge.charges.length > 1 && (
                <span
                  className="ability-pips"
                  title={`${charge.charges.filter(Boolean).length} of ${charge.charges.length} charges ready`}
                >
                  {[...charge.charges]
                    .sort((x, y) => +y - +x)
                    .map((full, k) => (
                      <i key={k} className={full ? 'is-full' : ''} />
                    ))}
                </span>
              )}
              <span className="ability-name" aria-hidden="true">
                {name}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
