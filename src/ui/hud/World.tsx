import { useEffect, useMemo, useState } from 'react';
import { arenaFor, canPlace, type OwnedVehicle, type Run } from '../../sim/data';
import { ArenaScene } from '../../render/ArenaScene';
import { useGame } from '../game/useGame';
import { safeAreaFor, type View } from '../logic/layout';
import { bestVehicle } from '../logic/run-stats';
import { reducedMotion } from '../logic/settings';
import { stockVehicle } from '../wave-forecast';

function useRem() {
  const read = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const [rem, setRem] = useState(read);
  useEffect(() => {
    const update = () => setRem(read());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return rem;
}

/** On a first visit nobody is parked yet, so a stock harvester poses for the title. */
function posed(run: Run): Run {
  if (run.fleet.some((v) => v.placed)) return run;
  const arena = arenaFor(run.arena, run.round, run.seed, run.mode);
  const model: OwnedVehicle = { ...stockVehicle('harvester'), id: -1, rotation: 0.6 };
  for (let r = 0; r < arena.width / 2; r++)
    for (const dx of [0, r, -r]) {
      const x = Math.round(arena.width / 2 + dx),
        z = Math.round(arena.depth / 2);
      if (canPlace(arena, [], model, x, z)) return { ...run, fleet: [{ ...model, x, z }] };
    }
  return { ...run, fleet: [{ ...model, x: arena.width / 2, z: arena.depth / 2 }] };
}

/** The arena behind every screen, framed in the part the interface leaves free. */
export function World() {
  const game = useGame();
  const { run, screen, phase, active, driverId } = game;
  const rem = useRem();
  const title = screen === 'title' || phase === 'victory';
  // A vehicle on order hangs on the pointer like any other, though the run does not own it yet.
  const shown = useMemo(() => {
    if (title) return posed(run);
    const { inHand } = game;
    if (!inHand) return run;
    const fleet = run.fleet.map((v) => (v.id === inHand.id ? inHand : v));
    return { ...run, fleet: fleet.includes(inHand) ? fleet : [...fleet, inHand] };
  }, [title, run, game.inHand]);
  const view: View = title
    ? 'title'
    : phase === 'over'
      ? 'over'
      : phase === 'garage'
        ? 'abilities'
        : phase === 'setup'
          ? 'deploy'
          : 'combat';
  const safeArea = useMemo(() => safeAreaFor(view, rem), [view, rem]);
  const calm = reducedMotion(game.settings);
  const aiming = game.placing !== null || game.armed !== null;
  return (
    <div
      className={`world ${aiming ? 'is-aiming' : ''} ${phase === 'over' ? 'is-lost' : ''}`}
      ref={game.worldSurface}
      inert={title || undefined}
    >
      <ArenaScene
        run={shown}
        sim={title ? null : game.sim}
        phase={title ? 'garage' : phase}
        cinematic={phase === 'victory' ? 'victory' : title}
        heroId={bestVehicle(game.stats)?.id}
        safeArea={safeArea}
        interpolation={game.interpolation}
        selected={title ? null : game.selected}
        highlightVehicle={title || driverId !== null ? null : (game.hovered ?? game.selected)}
        calm={calm}
        shake={game.settings.shake}
        follow={game.settings.follow}
        quality={game.settings.graphics}
        frozen={phase === 'garage' && !title && game.tab !== 'abilities'}
        placementId={game.placing}
        shopKind={game.shopKind}
        grid={game.grid}
        rotation={game.rotation}
        zoom={game.zoom}
        driverId={driverId}
        driverInput={game.driverControls.input}
        driverFocus={game.driverControls.focus}
        onPlace={game.place}
        onVehicle={game.vehicleClick}
        onVehicleHover={(id) => game.setHovered(id)}
        onPoint={game.point}
        onGust={game.gust}
        armed={active ? game.armed : null}
      />
      {!title && driverId === null && <div className="world-vignette" />}
    </div>
  );
}
