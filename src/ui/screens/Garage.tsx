import { useEffect, useMemo, useRef, useState } from 'react';
import { vehiclePrice, type OwnedVehicle } from '../../sim/data';
import { canSellVehicle, sellRefund } from '../../sim/economy';
import { sellRefundRate } from '../../sim/strategy';
import { useGame, type GarageTab } from '../game/useGame';
import { useGarageDoor } from '../game/useGarageDoor';
import { flyCoins } from '../kit/coins';
import { Key } from '../kit/Key';
import { Screen } from '../kit/Screen';
import { Sign } from '../kit/Sign';
import { stockVehicle } from '../wave-forecast';
import { Abilities } from './garage/Abilities';
import { Header } from './garage/Header';
import { KINDS, ShopPanel, ShopTiles, buyIsTheFix } from './garage/Shop';
import { SellKey, Tools, VehicleName, Workshop } from './garage/Turntable';
import { BuildStats, FleetTiles, UpgradeBoard, usePick } from './garage/Upgrades';
import { installIsTheFix, withTier } from './garage/tiers';
import { forwardLine } from './garage/traits';
import { useRem } from './garage/useRem';

/** The full-screen workshop: shop, upgrades, abilities. */
export function Garage() {
  const game = useGame();
  const { through } = useGarageDoor();
  const { run, tab, advice, owned, shopKind, dialogs, directiveDue } = game;
  const { rem } = useRem();
  const [working, setWorking] = useState(false);
  const pick = usePick(owned);
  const last = useRef<number | null>(owned?.id ?? null);
  if (owned) last.current = owned.id;

  useEffect(() => {
    // The abilities show the arena, where no vehicle should look chosen.
    if (tab === 'abilities') game.setSelected(null);
    else if (tab === 'upgrades' && !owned && run.fleet.length)
      game.setSelected((run.fleet.find((v) => v.id === last.current) ?? run.fleet[0]).id);
  }, [tab, owned, run.fleet]);

  const gold = useMemo(() => {
    if (directiveDue) return false;
    if (tab === 'shop')
      return vehiclePrice(run, shopKind) <= run.cash && buyIsTheFix(run, advice, shopKind);
    return tab === 'upgrades' && !!owned && !!pick && installIsTheFix(run, advice, owned, pick);
  }, [directiveDue, tab, run, advice, shopKind, owned, pick]);

  function choose(v: OwnedVehicle) {
    if (v.id !== owned?.id) game.setInspect(null);
    game.setSelected(v.id);
  }
  function turn(by: number) {
    const next = <T,>(list: T[], i: number) => list[(i + by + list.length) % list.length];
    if (tab === 'shop') game.setShopKind(next(KINDS, KINDS.indexOf(shopKind)));
    else if (tab === 'upgrades' && owned) choose(next(run.fleet, run.fleet.indexOf(owned)));
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!by || dialogs.length || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      turn(by);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const stock = useMemo(() => stockVehicle(shopKind), [shopKind]);
  // The model wears the tier that is being looked at.
  const dressed = useMemo(
    () => (owned && pick ? withTier(owned, pick.path, pick.tier) : null),
    [owned, pick],
  );
  const free = useMemo(() => {
    const px = (left: number, right: number, top: number, bottom: number) => ({
      left: left * rem,
      right: right * rem,
      top: top * rem,
      bottom: bottom * rem,
    });
    return tab === 'shop' ? px(2, 30, 15, 11) : px(2, 44, 19, 16.5);
  }, [tab, rem]);
  const refund = owned ? sellRefund(run, owned) : 0;
  const refundPct = Math.round(sellRefundRate(run) * 100);
  const hasDirectiveRow = directiveDue || (run.directives?.length ?? 0) > 0;
  const tools = { working, onWorking: setWorking };

  return (
    <Screen className={`garage garage-${tab} ${hasDirectiveRow ? 'has-directives' : ''}`} leave={false}>
      {tab === 'abilities' ? (
        <Abilities />
      ) : (
        <Workshop
          vehicle={tab === 'upgrades' && dressed ? dressed : stock}
          working={working}
          free={free}
        />
      )}
      {tab === 'shop' && (
        <>
          <div className="garage-about">
            <VehicleName key={shopKind} vehicle={stock} />
            <Tools {...tools} />
          </div>
          <div className="garage-dock">
            <ShopTiles />
          </div>
          <ShopPanel gold={gold} />
        </>
      )}
      {tab === 'upgrades' &&
        (owned && pick && dressed ? (
          <>
            <div className="garage-about">
              <VehicleName key={owned.id} vehicle={owned} />
              <Tools {...tools}>
                <SellKey
                  key={owned.id}
                  refund={refund}
                  pct={refundPct}
                  last={run.fleet.length === 1}
                  allowed={canSellVehicle(run, owned.id)}
                  onSell={() => {
                    void flyCoins(
                      { x: window.innerWidth * 0.29, y: window.innerHeight * 0.55 },
                      refund,
                    );
                    game.sell();
                    game.setInspect(null);
                  }}
                />
              </Tools>
            </div>
            <div className="garage-dock">
              <BuildStats vehicle={owned} next={dressed} />
              <FleetTiles onPick={choose} />
            </div>
            <UpgradeBoard vehicle={owned} pick={pick} gold={gold} />
          </>
        ) : (
          !run.fleet.length && (
            <section className="garage-panel garage-empty panel from-right">
              <Sign place="yard">Upgrade paths</Sign>
              <p>You have no vehicle to upgrade yet.</p>
              <Key icon="cart" onClick={() => game.setTab('shop')}>
                To the shop
              </Key>
            </section>
          )
        ))}
      <Header onTab={(next: GarageTab) => game.setTab(next)} />
      <div className="garage-go from-bottom">
        <Key
          tone={gold || directiveDue ? 'blue' : 'gold'}
          size="large"
          hotkey="Enter"
          trail="arrow"
          sub={forwardLine(game)}
          alsoKey="Escape g"
          onClick={() =>
            void through((g) =>
              // The one the recommendation means comes into the hand first.
              advice.kind === 'deploy' ? g.deployVehicle(advice.vehicleId) : g.setup(),
            )
          }
        >
          To the arena
        </Key>
      </div>
    </Screen>
  );
}
