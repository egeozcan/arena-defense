import {
  BALLOONS,
  type BalloonKind,
  type OwnedVehicle,
  type VehicleKind,
  VEHICLES,
} from '../../sim/data';
import {
  armorDamageFactor,
  canTargetBalloon,
  targetHeightRange,
  type StrategyContext,
} from '../../sim/capabilities';
import type { Balloon } from '../../sim/engine';
import { heightLabel, stockVehicle } from '../wave-forecast';
import { BALLOON_NAMES } from './reach';

export interface Postmortem {
  kind: BalloonKind;
  armored: boolean;
  count: number;
  /** Lives this group cost. */
  lives: number;
  /** `reach` flew too high or low, `armor` shrugged the tools off, `time` were simply too many. */
  cause: 'reach' | 'armor' | 'time';
  title: string;
  body: string;
  /** Stock vehicles that would have been able to hit them. */
  counters: VehicleKind[];
}

type Left = Pick<Balloon, 'kind' | 'float' | 'armor' | 'layer'>;

const livesOf = (list: Left[]) =>
  list.reduce((sum, b) => sum + (b.kind === 'layered' ? b.layer : BALLOONS[b.kind].lives), 0);

/** What got past the player and why, the costliest group first. */
export function postmortem(
  left: Left[],
  fleet: OwnedVehicle[],
  ctx?: StrategyContext,
): Postmortem[] {
  const groups = new Map<string, Left[]>();
  for (const b of left) {
    const hit = fleet.some((v) => canTargetBalloon(v, b.float, b.armor, ctx));
    const inHeight = fleet.some((v) => canTargetBalloon(v, b.float, false, ctx));
    const key = `${b.kind}|${b.armor}|${hit ? 'time' : inHeight ? 'armor' : 'reach'}`;
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  return [...groups]
    .sort((a, b) => livesOf(b[1]) - livesOf(a[1]) || b[1].length - a[1].length)
    .map(([key, list]) => explain(key, list, fleet, ctx));
}

function explain(
  key: string,
  list: Left[],
  fleet: OwnedVehicle[],
  ctx?: StrategyContext,
): Postmortem {
  const cause = key.split('|')[2] as Postmortem['cause'];
  const { kind, armor } = list[0];
  const low = Math.min(...list.map((b) => b.float)),
    high = Math.max(...list.map((b) => b.float));
  const name = `${armor && kind !== 'armored' ? 'armored ' : ''}${BALLOON_NAMES[kind]}`;
  const top = Math.max(0, ...fleet.map((v) => targetHeightRange(v, ctx)[1] - 0.2));
  const counters = (Object.keys(VEHICLES) as VehicleKind[]).filter((k) => {
    const v = stockVehicle(k);
    return list.filter((b) => canTargetBalloon(v, b.float, b.armor, ctx)).length >= list.length / 2;
  });
  const band = heightLabel(low, high).replace('–', ' to ');
  const body =
    cause === 'reach'
      ? `They flew ${band} up. Nothing in your fleet reached ${low > top ? `past ${Number(top.toFixed(1))} m` : 'that height'}.`
      : cause === 'armor'
        ? `Your tools reached them but could not break the armor.`
        : fleet.some((v) => armorDamageFactor(v, ctx) > 0) && armor
          ? 'You could hurt them, but not fast enough.'
          : 'Your fleet could reach them. There were too many for the time you had.';
  return {
    kind,
    armored: armor,
    count: list.length,
    lives: livesOf(list),
    cause,
    title: `${list.length} ${name}`,
    body,
    counters: cause === 'time' ? [] : counters,
  };
}
