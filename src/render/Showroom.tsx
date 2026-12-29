import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { VehicleKind } from '../sim/data';
import type { Quality } from './motion';
import type { FreeArea } from './showroom-camera';
import { isConstrainedMemory } from '../ui/logic/hardware';
import { closeStudio, openStudio, type Studio } from './showroom-studio';
import type { VehicleUpgrades } from './vehicle-appearance';

export type { FreeArea } from './showroom-camera';

function useReducedMotion() {
  const query = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const [reduced, setReduced] = useState(query.matches);
  useEffect(() => {
    const change = () => setReduced(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, [query]);
  return reduced;
}

export interface ShowroomProps {
  kind: VehicleKind;
  upgrades?: VehicleUpgrades;
  /** Runs the vehicle's tool. */
  working?: boolean;
  /** No turning, no drop and no drifting dust. Reduced motion implies it. */
  still?: boolean;
  /** Share of the width the vehicle moves left. Ignored when `free` is given. */
  shift?: number;
  /** CSS pixels the interface covers on each side; the vehicle fits the rest. */
  free?: FreeArea;
  /** Low: a plainer picture that costs less. */
  quality?: Quality;
}

/**
 * The garage. There is only one, built by `prepareGarage` or, if that has not happened, right here,
 * which blocks the page. Mounting this puts it on screen; unmounting only puts it away.
 */
export function Showroom({
  kind,
  upgrades,
  working = false,
  still = false,
  shift = 0,
  free,
  quality,
}: ShowroomProps) {
  const calm = useReducedMotion() || still;
  const host = useRef<HTMLDivElement>(null);
  const studio = useRef<Studio>(null);
  // Only a change of vehicle drops one in: not opening the garage, not upgrades.
  const first = useRef(kind);
  const [swapped, setSwapped] = useState(false);
  if (!swapped && first.current !== kind) setSwapped(true);

  const rich = quality !== 'low';
  const [life, renew] = useReducer((count: number) => count + 1, 0);
  useLayoutEffect(() => {
    const element = host.current!;
    const garage = openStudio(rich);
    garage.enter(element, renew);
    studio.current = garage;
    return () => {
      garage.leave(element);
      studio.current = null;
      // On low quality or memory-constrained devices (e.g. iPads), free the second WebGL context
      // immediately when leaving the garage instead of keeping ~80 MB resident during combat.
      if (!rich || isConstrainedMemory()) closeStudio();
    };
  }, [life, rich]);
  useLayoutEffect(() => {
    studio.current?.show({
      kind,
      upgrades,
      working,
      still: calm,
      shift,
      free,
      quality,
      drop: swapped,
    });
  });
  return (
    <div
      ref={host}
      style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}
    />
  );
}
