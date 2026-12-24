import { useLayoutEffect, useRef, type RefObject } from 'react';
import { Box3, Vector3, type Group } from 'three';
import type { VehicleUpgrades } from './vehicle-appearance';

/** A low header or blade is carried a hand above the ground at work. On show it is set down. */
export function useRest(tool: RefObject<Group | null>, onShow: boolean, tiers: VehicleUpgrades) {
  const drop = useRef(0);
  const { attack, unique, speed, traction } = tiers;
  useLayoutEffect(() => {
    const group = tool.current;
    drop.current = 0;
    if (!onShow || !group?.parent) return;
    group.updateWorldMatrix(true, true);
    const foot = new Box3().setFromObject(group, true).min;
    drop.current = Math.max(0, group.parent.worldToLocal(new Vector3(foot.x, foot.y, foot.z)).y);
    // The first picture is taken before the first frame of the clock.
    const home = group.position.y;
    group.position.y = home - drop.current;
    return () => {
      group.position.y = home;
    };
  }, [tool, onShow, attack, unique, speed, traction]);
  return drop;
}
