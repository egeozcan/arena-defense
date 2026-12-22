import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import { Bounds } from '@react-three/drei';
import { VehicleLighting } from '../src/render/VehicleLighting';
import { VehicleModel } from '../src/render/models';
import { PATHS, VEHICLES, type VehicleKind, type PathName } from '../src/sim/data';
import { STOCK_UPGRADES, type VehicleUpgrades } from '../src/render/vehicle-appearance';

// Development only: the garage models with any upgrades. `vehicle-portraits` bakes the pictures.
function IconPreview({ kind, upgrades }: { kind: VehicleKind; upgrades: VehicleUpgrades }) {
  return (
    <article>
      <h2>{VEHICLES[kind].short}</h2>
      <div className="preview">
        <Canvas
          shadows
          orthographic
          frameloop="demand"
          dpr={3}
          camera={{
            // Keep the inward-facing bucket teeth clear of the tracks in silhouette.
            position: kind === 'excavator' ? [14, 8, 7.5] : [10, 8, 12],
            zoom: 35,
            near: 0.1,
            far: 100,
          }}
          gl={{ alpha: true, antialias: true }}
        >
          <VehicleLighting shadows />
          <Bounds key={JSON.stringify(upgrades)} fit clip margin={1.02} maxDuration={0}>
            <VehicleModel kind={kind} upgrades={upgrades} />
          </Bounds>
        </Canvas>
      </div>
    </article>
  );
}

function Studio() {
  const [path, setPath] = useState<PathName>('unique');
  const [tier, setTier] = useState(0);
  const [secondary, setSecondary] = useState<PathName>('speed');
  const [secondaryTier, setSecondaryTier] = useState(0);
  const upgrades = {
    ...STOCK_UPGRADES,
    [path]: tier,
    ...(secondary !== path ? { [secondary]: secondaryTier } : {}),
  };
  return (
    <>
      <div className="controls">
        <label>
          Primary path{' '}
          <select
            aria-label="Primary path"
            value={path}
            onChange={(e) => setPath(e.target.value as PathName)}
          >
            {PATHS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          Primary tier{' '}
          <select
            aria-label="Primary tier"
            value={tier}
            onChange={(e) => setTier(Number(e.target.value))}
          >
            {[0, 1, 2, 3, 4, 5].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Secondary path{' '}
          <select
            aria-label="Secondary path"
            value={secondary}
            onChange={(e) => setSecondary(e.target.value as PathName)}
          >
            {PATHS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          Secondary tier{' '}
          <select
            aria-label="Secondary tier"
            value={secondaryTier}
            onChange={(e) => setSecondaryTier(Number(e.target.value))}
          >
            {[0, 1, 2].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>
      <main>
        {(Object.keys(VEHICLES) as VehicleKind[]).map((kind) => (
          <IconPreview key={kind} kind={kind} upgrades={upgrades} />
        ))}
      </main>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<Studio />);
