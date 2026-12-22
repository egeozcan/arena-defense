import { useState } from 'react';
import { VEHICLES, type VehicleKind } from '../../sim/data';
import { armorDamageFactor, vehicleStats } from '../../sim/capabilities';
import { useGame } from '../game/useGame';
import { Dialog } from '../kit/Dialog';
import { Icon } from '../kit/Icon';
import { Key } from '../kit/Key';
import { Lesson } from '../kit/Lesson';
import { VehicleThumb } from '../VehicleThumb';
import { stockVehicle } from '../wave-forecast';
import { ALL_KEYS, KeyList } from './menus/keys';

const TABS = { basics: 'The basics', controls: 'Controls', vehicles: 'Vehicles' };
type Tab = keyof typeof TABS;

const GOOD_AT: Record<VehicleKind, string> = {
  harvester: 'Mows down low crowds.',
  sprayer: 'Sprays a whole cone at once.',
  excavator: 'Breaks armor with heavy hits.',
  crane: 'Hooks what flies high.',
  baler: 'Shoots bales through a line.',
  blower: 'Blows packs to your fleet.',
  bulldozer: 'Plows low crowds, armor too.',
  mixer: 'Lobs concrete that splashes.',
};
/** Height of the little reach scale, in meters. */
const TOP = 12;

function Vehicles() {
  return (
    <ul className="help-vehicles">
      {(Object.keys(VEHICLES) as VehicleKind[]).map((kind) => {
        const stock = stockVehicle(kind);
        const { min, max } = vehicleStats(stock);
        const armor = armorDamageFactor(stock);
        return (
          <li key={kind} className="help-vehicle well">
            <span className="vehicle-tile" data-kind={kind}>
              <VehicleThumb kind={kind} />
            </span>
            <div>
              <h3>{VEHICLES[kind].short}</h3>
              <p>{GOOD_AT[kind]}</p>
              <p className="help-facts">
                <span>
                  <Icon name="height" />
                  {min} to {max} m high
                </span>
                <span className={armor ? '' : 'is-none'}>
                  <Icon name={armor ? 'shield' : 'close'} />
                  {armor
                    ? `${armor === 1 ? 'Full' : `${armor * 100}%`} damage to armor`
                    : 'Can’t hurt armor'}
                </span>
              </p>
            </div>
            <span className="help-reach" aria-hidden="true">
              <i
                style={{
                  bottom: `${(min / TOP) * 100}%`,
                  height: `${((Math.min(max, TOP) - min) / TOP) * 100}%`,
                }}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Four pictures, the controls, the vehicles. */
export function HowToPlay() {
  const { closeDialog } = useGame();
  const [tab, setTab] = useState<Tab>('basics');
  return (
    <Dialog
      title="How to play"
      onClose={closeDialog}
      back
      prop="blueprint"
      foreman="point"
      width="min(68rem, 100vw - 26rem)"
      className="help"
      aside={
        <div className="help-tabs well" role="group" aria-label="Topic">
          {(Object.keys(TABS) as Tab[]).map((name) => (
            <Key
              key={name}
              size="small"
              tone={name === tab ? 'cream' : 'quiet'}
              aria-pressed={name === tab}
              data-autofocus={name === tab || undefined}
              onClick={() => setTab(name)}
            >
              {TABS[name]}
            </Key>
          ))}
        </div>
      }
    >
      {tab === 'basics' && (
        <>
          <p className="help-lead">
            Pop every balloon within three minutes. Each one left costs lives; at zero you retry the
            round.
          </p>
          <div className="help-lessons">
            <Lesson clip="reach" title="Reach">
              A tool only hits balloons at its height. A harvester works near the floor; high-flyers
              need a crane or blower.
            </Lesson>
            <Lesson clip="armor" title="Armor">
              Harvester, crane and blower can’t hurt armor until Attack tier 3. An excavator does it
              best.
            </Lesson>
            <Lesson clip="rush" title="Pop Rush">
              Ten pops with no long pause set the whole fleet rushing for five seconds.
            </Lesson>
            <Lesson clip="drive" title="Drive">
              The fleet drives itself. Pick a vehicle and press F to take the wheel, any time in a
              wave.
            </Lesson>
          </div>
        </>
      )}
      {tab === 'controls' && (
        <div className="help-controls">
          {ALL_KEYS.map((groups) => (
            <div key={groups[0].title}>
              {groups.map(({ title, rows }) => (
                <section key={title}>
                  <h3>{title}</h3>
                  <KeyList rows={rows} />
                </section>
              ))}
            </div>
          ))}
        </div>
      )}
      {tab === 'vehicles' && (
        <>
          <p className="help-lead">
            How high each one reaches when it is new. Upgrades raise it for some.
          </p>
          <Vehicles />
        </>
      )}
    </Dialog>
  );
}
