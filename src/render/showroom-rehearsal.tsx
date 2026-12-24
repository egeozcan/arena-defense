import type { ReactNode } from 'react';
import type { VehicleKind } from '../sim/data';
import { FarmTools } from './farm-tools';
import { Track, Wheel } from './RunningGear';
import { StaticBatch } from './StaticBatch';
import { STOCK_UPGRADES, vehicleAppearance } from './vehicle-appearance';
import { Frame } from './VehicleBody';
import { VehicleCab } from './VehicleCab';
import { groundTexture } from './vehicle-finishes';

const PAINT = '#ffffff';

function Tool({ kind }: { kind: VehicleKind }) {
  return (
    <FarmTools
      kind={kind}
      c={PAINT}
      tiers={STOCK_UPGRADES}
      appearance={vehicleAppearance(kind)}
      tool={{ current: null }}
      reel={{ current: null }}
      upper={{ current: null }}
      cockpit={false}
      working={false}
      onShow
    />
  );
}

/** The dust under a working tool. */
function Ground() {
  return (
    <mesh>
      <planeGeometry />
      <meshBasicMaterial
        map={groundTexture(true)}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

/**
 * Pieces of vehicles that together use every shader a vehicle can ask for. A whole vehicle takes
 * too long to put together between two frames. A shader that is missing here costs a pause the first
 * time its vehicle is shown, nothing worse.
 */
export const REHEARSAL: readonly ReactNode[] = [
  <Wheel paint={PAINT} kind="harvester" x={0} z={0} big />,
  <Track paint={PAINT} kind="crane" x={0} />,
  <Ground />,
  ...[
    <Frame kind="harvester" farm paint={PAINT} wheels={{ front: 0.58, rear: 0.43 }} />,
    <VehicleCab kind="harvester" paint={PAINT} />,
    <Tool kind="sprayer" />,
    <Tool kind="blower" />,
  ].map((piece) => (
    <StaticBatch deps={[]} articulated>
      {piece}
    </StaticBatch>
  )),
].map((piece, i) => <group key={i}>{piece}</group>);
