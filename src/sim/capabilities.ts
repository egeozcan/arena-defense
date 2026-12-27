import { SURFACE_GRIP, VEHICLES, type OwnedVehicle } from './data';
import { POP_RUSH } from './pop-rush';
import {
  hasDirective,
  isBulkActive,
  isLeanActive,
  isSingletonOwned,
  overclockPhase,
  type StrategyContext,
} from './strategy';

export type { StrategyContext };

type TargetableVehicle = Pick<OwnedVehicle, 'kind' | 'upgrades'> &
  Partial<Pick<OwnedVehicle, 'targeting'>>;

export function vehicleStats(v: TargetableVehicle, ctx?: StrategyContext) {
  const s = VEHICLES[v.kind],
    u = v.upgrades;
  const hard = ctx?.mode === 'hard';
  const trade = !!ctx && ctx.mode !== 'easy';
  const nonNearest = !!v.targeting && v.targeting !== 'Nearest';

  let damage =
    s.damage *
    (u.attack >= 1 ? 1.25 : 1) *
    (u.attack >= 4 ? 2 : 1) *
    (u.attack === 5 ? (v.kind === 'harvester' ? 2 : v.kind === 'crane' ? 1 : 3) : 1);

  let interval =
    (s.interval * (u.attack >= 2 ? 0.8 : 1)) /
    // Damage alone is wasted on one-hit targets. Small reload improvements
    // keep each power tier useful without replacing Speed's pursuit/overdrive.
    (u.attack >= 1 ? 1.1 : 1) /
    (u.attack >= 4 ? 1.1 : 1) /
    (u.attack === 5 && v.kind !== 'crane' ? 1.15 : 1) /
    (u.speed >= 2 ? 1.15 : 1) /
    (v.kind === 'crane' && u.unique >= 2 ? 1.25 : 1) /
    (v.kind === 'baler' && u.unique >= 3 ? 1.25 : 1);

  let speed =
    s.speed *
    (u.speed >= 1 ? 1.15 : 1) *
    (u.speed >= 3 ? 1.3 : 1) *
    (u.speed === 5 ? 1.15 : 1) *
    (u.traction === 5 ? 1.2 : 1) *
    (v.kind === 'crane' && u.unique === 5 ? 0.5 : 1);

  let traction = Math.min(1, s.traction + Math.min(2, u.traction) * 0.1);

  let range =
    s.range +
    (u.unique >= 1
      ? v.kind === 'crane' || v.kind === 'baler'
        ? 2
        : v.kind === 'harvester'
          ? 0.5
          : v.kind === 'bulldozer'
            ? 0.5
            : 1
      : 0) +
    (v.kind === 'excavator' && u.unique >= 3 ? 1 : 0) +
    (v.kind === 'crane' && u.unique === 5 ? 4 : 0) +
    (v.kind === 'blower' && u.unique >= 4 ? 2 : 0) +
    (v.kind === 'bulldozer' && u.unique === 5 ? 0.7 : 0);

  let max =
    v.kind === 'harvester'
      ? u.unique >= 4
        ? 3
        : u.unique >= 2
          ? 2
          : 1.5
      : v.kind === 'bulldozer' && u.unique >= 4
        ? 2.8
        : (v.kind === 'crane' && u.unique === 5) || (v.kind === 'blower' && u.unique >= 4)
          ? 14
          : s.max;

  if (ctx?.directives?.length) {
    if (hasDirective(ctx, 'heavy_hydraulics') && trade) {
      interval *= hard ? 1.1 : 1.07;
      speed *= hard ? 0.9 : 0.93;
    }
    if (hasDirective(ctx, 'air_superiority')) {
      if (v.kind === 'crane' || v.kind === 'blower') {
        range += 2;
        interval /= 1.2;
      } else if (trade && s.max <= 5) {
        interval /= hard ? 0.88 : 0.92;
      }
    }
    if (hasDirective(ctx, 'frontline_sweep')) {
      if (v.kind === 'harvester' || v.kind === 'bulldozer' || v.kind === 'sprayer') {
        interval /= 1.22;
        max += 0.45;
      } else if (trade && (v.kind === 'crane' || v.kind === 'baler' || v.kind === 'mixer')) {
        interval /= hard ? 0.82 : 0.88;
      }
    }
    if (hasDirective(ctx, 'heavy_artillery')) {
      if (v.kind === 'baler' || v.kind === 'mixer' || v.kind === 'crane') {
        damage *= 1.2;
        range += 1.5;
      } else if (
        trade &&
        (v.kind === 'harvester' || v.kind === 'bulldozer' || v.kind === 'sprayer')
      ) {
        interval /= hard ? 0.78 : 0.85;
      }
    }
    if (isLeanActive(ctx)) {
      damage *= 1.2;
      interval /= 1.18;
      speed *= 1.15;
    }
    if (isBulkActive(ctx)) {
      speed *= 1.12;
      interval /= 1.1;
    }
    if (isSingletonOwned(ctx, v.kind)) {
      interval /= 1.18;
    }
    if (hasDirective(ctx, 'all_terrain')) {
      traction = Math.min(1, traction + 0.2);
      speed *= 1.08;
      if (trade) {
        if (s.range >= 4) range = Math.max(1.8, range - (hard ? 0.55 : 0.4));
        else interval /= hard ? 0.91 : 0.94;
      }
    }
    if (hasDirective(ctx, 'tactical_command') && trade) {
      interval /= hard ? 0.88 : 0.92;
    }
    if (hasDirective(ctx, 'pinpoint')) {
      if (nonNearest) {
        damage *= 1.35;
        range += 2;
        interval /= 1.2;
      } else if (trade) {
        interval /= hard ? 0.85 : 0.9;
      }
    }
    const burst = overclockPhase(ctx);
    if (burst === 1) {
      interval /= 1.28;
      speed *= 1.2;
    } else if (burst === -1) {
      interval /= hard ? 0.84 : 0.88;
      speed *= hard ? 0.88 : 0.92;
    }
  }

  return { damage, interval, speed, traction, range, min: s.min, max };
}

// Combat and preparation share the same altitude tolerance and armor rules.
export function armorDamageFactor(v: TargetableVehicle, ctx?: StrategyContext): number {
  let factor =
    v.kind === 'excavator'
      ? 1
      : v.kind === 'bulldozer'
        ? 0.75
        : v.kind === 'sprayer' || v.kind === 'mixer'
          ? 0.5
          : v.kind === 'baler'
            ? 0.25
            : 0;
  if (v.upgrades.attack >= 3) factor = v.kind === 'excavator' ? 1.5 : factor + (1 - factor) * 0.5;
  if (v.kind === 'sprayer' && v.upgrades.unique >= 4) factor = 1;
  if (v.kind === 'mixer' && v.upgrades.unique >= 4) factor = 1;
  if (factor > 0 && hasDirective(ctx, 'heavy_hydraulics')) factor = Math.min(1.85, factor + 0.35);
  return factor;
}

export function targetHeightRange(v: TargetableVehicle, ctx?: StrategyContext): [number, number] {
  const stats = vehicleStats(v, ctx);
  return [stats.min - 0.15, stats.max + 0.2];
}

export function canTargetBalloon(
  v: TargetableVehicle,
  height: number,
  armored: boolean,
  ctx?: StrategyContext,
) {
  const [min, max] = targetHeightRange(v, ctx);
  return height >= min && height <= max && (!armored || armorDamageFactor(v, ctx) > 0);
}

export function toolIntervalTicks(
  v: TargetableVehicle,
  overdrive = false,
  rush = false,
  ctx?: StrategyContext,
) {
  const rate = Math.min(2.6, (overdrive ? 2 : 1) * (rush ? POP_RUSH.tool : 1));
  return Math.max(1, (vehicleStats(v, ctx).interval * 60) / rate);
}

type MobileVehicle = Pick<OwnedVehicle, 'kind' | 'upgrades'>;
export function terrainHandlingFactor(
  v: MobileVehicle,
  terrain: number,
  ctx?: StrategyContext,
) {
  if (v.upgrades.traction === 5) return 1;
  if (v.upgrades.traction >= 3 && (terrain === 0.4 || terrain === SURFACE_GRIP.rough))
    terrain += 0.2;
  if (v.upgrades.traction >= 4 && terrain === SURFACE_GRIP.oil) terrain += 0.1;
  const bonus = hasDirective(ctx, 'all_terrain') ? 0.2 : 0;
  const traction = Math.min(
    1,
    VEHICLES[v.kind].traction + Math.min(2, v.upgrades.traction) * 0.1 + bonus,
  );
  return Math.min(1, terrain + 0.5 * traction);
}

export function terrainSpeedFactor(v: MobileVehicle, terrain: number, ctx?: StrategyContext) {
  if (v.upgrades.traction === 5) return 1;
  const handling = terrainHandlingFactor(v, terrain, ctx);
  // Oil chiefly compromises control; loose stones add rolling resistance.
  let factor =
    terrain === SURFACE_GRIP.oil
      ? 0.65 + 0.35 * handling
      : terrain === SURFACE_GRIP.rough
        ? 0.85 * handling
        : handling;
  if (
    hasDirective(ctx, 'all_terrain') &&
    (terrain === 0.4 || terrain === SURFACE_GRIP.oil || terrain === SURFACE_GRIP.rough)
  )
    factor = Math.min(1, factor * 1.18);
  return factor;
}

export function terrainRouteCost(v: MobileVehicle, terrain: number, ctx?: StrategyContext) {
  // Turning/braking adds delay on oil even when straight-line travel stays quick.
  return (
    1 / terrainSpeedFactor(v, terrain, ctx) +
    (terrain === SURFACE_GRIP.oil ? (1 - terrainHandlingFactor(v, terrain, ctx)) * 0.65 : 0)
  );
}

// Tool geometry is shared by combat and the balance audit. Angles are half cones.
export function vehicleTool(v: TargetableVehicle, ctx?: StrategyContext) {
  const u = v.upgrades,
    kind = v.kind;
  const hard = ctx?.mode === 'hard';
  const trade = !!ctx && ctx.mode !== 'easy';

  let cone =
    kind === 'harvester'
      ? 1.2
      : kind === 'bulldozer'
        ? u.unique === 5
          ? 1.35
          : u.unique >= 2
            ? 1.12
            : 0.8
        : kind === 'sprayer'
          ? u.unique === 5
            ? Math.PI
            : u.unique >= 2
              ? Math.PI / 6
              : Math.PI / 9
          : kind === 'blower'
            ? u.unique >= 2
              ? Math.PI / 5
              : Math.PI / 9
            : 0;

  let splash =
    kind === 'excavator' && u.unique >= 2
      ? 1
      : kind === 'crane' && u.unique >= 3
        ? 1.5
        : kind === 'mixer'
          ? u.unique === 5
            ? 2.5
            : u.unique >= 2
              ? 1.75
              : 1.25
          : 0;

  let pierce = kind === 'baler' ? (u.unique >= 4 ? 12 : u.unique >= 2 ? 8 : 4) : 0;
  let maxVictims = 0;

  if (ctx?.directives?.length) {
    if (hasDirective(ctx, 'heavy_hydraulics') && splash > 0) splash += 0.4;
    if (hasDirective(ctx, 'heavy_artillery') && kind === 'baler') pierce += 2;
    if (hasDirective(ctx, 'pinpoint') && trade) {
      const areaScale = hard ? 0.65 : 0.75;
      if (kind === 'sprayer' || kind === 'blower') cone *= areaScale;
      if (splash > 0) splash *= areaScale;
      if (pierce > 0) pierce = Math.max(2, Math.round(pierce * (hard ? 0.7 : 0.8)));
      if (kind === 'harvester' || kind === 'bulldozer') maxVictims = hard ? 2 : 3;
    }
  }

  return {
    cone,
    rear: kind === 'harvester' && u.unique >= 3,
    splash,
    targets: kind === 'crane' && (u.attack === 5 || u.unique === 5) ? 2 : 1,
    pierce,
    maxVictims,
    baleRadius: kind === 'baler' ? (u.unique >= 4 ? 0.65 : 0.35) : 0,
    burst: kind === 'baler' && u.unique === 5 ? 2 : 0,
    shockwave: kind === 'excavator' && u.unique >= 4 ? 3 : 0,
    pull: kind === 'harvester' && u.unique === 5 ? 4 : 0,
    wind: kind === 'blower' ? (u.unique >= 3 ? 5 : 3) : 0,
    vortex: kind === 'blower' && u.unique === 5,
    slow: (kind === 'sprayer' || kind === 'bulldozer' || kind === 'mixer') && u.unique >= 3,
    acid: kind === 'sprayer' && u.unique >= 4,
    demolish: kind === 'excavator' && u.unique === 5,
    magnet: kind === 'crane' && u.unique >= 4,
  };
}
