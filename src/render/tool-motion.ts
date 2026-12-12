import type { VehicleKind } from '../sim/data';

// A quick compression followed by a much smaller counterstroke, in simulation ticks.
const response = {
  baler: [14, 1],
  mixer: [18, 0.85],
  crane: [16, 0.58],
  excavator: [18, 1],
  harvester: [7, 0.2],
  bulldozer: [12, 0.66],
  blower: [14, 0.22],
  sprayer: [10, 0.14],
} satisfies Record<VehicleKind, [number, number]>;

export function toolPulse(kind: VehicleKind, ticks: number) {
  const [duration, power] = response[kind];
  if (ticks < 0 || ticks >= duration) return 0;
  const t = ticks / duration;
  return power * Math.sin(t * Math.PI * 2) * (1 - t) ** 2 * 1.65;
}
