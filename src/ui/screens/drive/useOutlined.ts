import { useEffect, useMemo } from 'react';
import { CabView } from '../../../render/cab-view';
import { DriverRig } from '../../../render/driver-rig';
import type { SimVehicle } from '../../../sim/engine';
import { driverEye, driverSide, type DriverInput } from '../../../sim/vehicle-pilot';
import type { SimView } from '../../sim-client';

/**
 * The balloon the scene outlines. The scene keeps its choice to itself, so the same rule runs here
 * in step with it, frame by frame: it holds on to a balloon and would drift if it ran less often.
 */
export function useOutlined(sim: SimView, v: SimVehicle, input: { current: DriverInput }) {
  const rig = useMemo(() => new DriverRig(), []);
  const view = useMemo(() => new CabView(v.id, input, rig), [v.id, input, rig]);
  useEffect(() => {
    let frame = 0;
    const follow = () => {
      const live = sim.vehicles.find((other) => other.id === v.id);
      if (live) {
        const [, height] = driverEye(live.kind, driverSide(live, input.current));
        rig.eye.set(live.x - sim.arena.width / 2, height, live.z - sim.arena.depth / 2);
        view.update(sim, 1, 0.1, true);
      }
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [sim, v.id, input, rig, view]);
  return sim.balloons.find((b) => view.of(b.id).mark > 0.5);
}
