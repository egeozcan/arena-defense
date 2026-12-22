import {
  PATHS,
  SHARED_EFFECTS,
  UNIQUE_EFFECTS,
  VEHICLES,
  upgradeAllowed,
  type OwnedVehicle,
  type PathName,
  type VehicleKind,
} from '../../../sim/data';
import type { IconName } from '../../kit/Icon';

const UNIQUE_DETAILS: Record<VehicleKind, string[]> = {
  baler: [
    'Extends horizontal shot range from 7 m to 9 m. Height coverage stays at 0–4 m.',
    'Each travelling bale can hit 8 balloons instead of 4. Each balloon is hit once per bale.',
    'Runs the press 25% faster. Unlocks Bale barrage: three piercing shots in a widening fan (26 s cooldown).',
    'Wider bales catch scattered targets and pierce up to 12 balloons per shot.',
    'Bales burst into straw at their endpoint, dealing half shot damage within a 2 m sphere. Obstacles stop bales.',
  ],
  blower: [
    'Extends horizontal air range from 6 m to 7 m. Height coverage stays at 1.5–12 m.',
    'Widens the gust cone from 40° to 72° to herd and damage more balloons.',
    'Strengthens herding wind. Unlocks Downburst: lowers nearby balloons to 1.2 m for 5 seconds, including armored balloons (30 s cooldown).',
    'Extends horizontal air range from 7 m to 9 m and raises height coverage from 12 m to 14 m. Wider reach helps herding and Downburst even below the ceiling.',
    'Each gust first gathers balloons into a pack, then releases them toward a teammate. Pair with a baler for piercing shots.',
  ],
  harvester: [
    'Adds 0.5 m of horizontal range to catch more low balloons in each sweep.',
    'Raises the cutting height from 1.5 m to 2 m.',
    'Cuts behind the chassis without turning around. Unlocks Full throttle: 3 seconds of double movement speed and damage, aimed at a dense crowd (24 s cooldown).',
    'Raises the cutting height to 3 m, covering more mid-height balloons.',
    'Pulls balloons within 4 m toward the header so crowds stay in cutting range.',
  ],
  sprayer: [
    'Extends horizontal spray range from 5 m to 6 m. Height coverage stays at 0–4 m.',
    'Widens the spray cone from 40° to 60° to catch more balloons per attack.',
    'Hits slow balloons for 3 seconds. Unlocks Sticky cloud: a 6-second slowing cloud around the sprayer (30 s cooldown).',
    'Deals full damage to armored balloons and removes their armor after 3 acid hits.',
    'Sprays in every direction, hitting all eligible balloons within range.',
  ],
  excavator: [
    'Extends horizontal arm range from 5 m to 6 m. Height coverage stays at 0–5 m.',
    'Each strike also hits eligible balloons within 1 m of the target.',
    'Extends horizontal range to 7 m. Unlocks Ground slam: 3 damage that bypasses armor within 4 m, below 2 m high (36 s cooldown).',
    'Each attack also damages balloons below 1 m high within 3 m of the chassis.',
    "Destroys all remaining layers at once, preventing child balloons. Earns only the outer pop's cash and Pop Rush charge.",
  ],
  crane: [
    'Extends horizontal boom range from 6 m to 8 m. Height coverage stays at 3–12 m.',
    'Swings the hook 25% faster for more frequent attacks.',
    'Adds splash damage within 1.5 m of the target. Unlocks Hook yank: lowers a nearby balloon to 2 m for 5 seconds, letting low tools help (28 s cooldown).',
    'Slows carriers within boom range by 60% and lowers those above 3 m to 3 m, where raised harvester headers can help. Lower carriers stay low; the crane can still hit those at 3 m.',
    'Reaches 12 m horizontally and 14 m high. Two hooks each retain wrecking-ball splash; overlapping blasts hit each balloon once. Travels at half speed with the tower fitted.',
  ],
  bulldozer: [
    'Extends horizontal blade range from 2.8 m to 3.3 m. Height coverage stays at 0–1.8 m.',
    'Widens the front sweep from about 92° to 128° so it catches more low balloons per hit.',
    'Crushes loose hay instead of pushing it. Sweeps slow hit balloons for 2 seconds. Unlocks Blade sweep: an immediate 3-damage front sweep out to 3.8 m (30 s cooldown).',
    'Raises blade height from 1.8 m to 2.8 m, covering more layered and carrier balloons.',
    'Extends horizontal range to 4 m and widens the sweep to about 155°. Still cannot reach high-flyers.',
  ],
  mixer: [
    'Extends horizontal concrete range from 7 m to 8 m. Height coverage stays at 0–5 m.',
    'Grows splash radius from 1.25 m to 1.75 m, hitting more of a cluster.',
    'Splat slows hit balloons for 2 seconds. Unlocks Slab drop: 2.5 damage within 2.5 m of a nearby eligible target (34 s cooldown).',
    'Reinforced concrete deals full damage to armored balloons instead of half.',
    'Grows splash radius to 2.5 m. Each balloon is damaged once per blast.',
  ],
};
const SIGNATURES: Record<VehicleKind, string> = {
  baler: 'Triples bale damage and runs the tool another 15% faster.',
  blower: 'Triples air-burst damage and runs the tool another 15% faster.',
  harvester: 'Doubles cutting damage again and runs the tool another 15% faster.',
  sprayer: 'Triples spray damage and runs the tool another 15% faster.',
  excavator: 'Triples crushing damage and runs the tool another 15% faster.',
  crane:
    'Adds a second hook: strikes two balloons per swing within boom range. Earlier damage bonuses still apply.',
  bulldozer: 'Triples blade damage and runs the tool another 15% faster.',
  mixer: 'Triples concrete damage and runs the tool another 15% faster.',
};
/** What a tier does, in full. `index` counts from 0. */
export function detail(kind: VehicleKind, path: PathName, index: number) {
  if (path === 'unique') return UNIQUE_DETAILS[kind][index];
  if (path === 'attack')
    return [
      'Multiplies damage per hit by 1.25 and runs the tool 10% faster. Faster reloads also help against one-hit balloons.',
      'Cuts the time between attacks by 20%, for 25% more attacks per second.',
      kind === 'excavator'
        ? 'Deals 50% bonus damage to armored balloons. Keeps full damage against other balloons.'
        : 'Bypasses half of armor resistance. Tools that could not damage armor can now target it.',
      'Doubles damage per hit and runs the tool another 10% faster. Both stack with earlier upgrades.',
      SIGNATURES[kind],
    ][index];
  if (path === 'speed')
    return [
      'Multiplies movement speed by 1.15 to reach the next target sooner.',
      'Runs the tool 15% faster. This stacks with Attack path improvements.',
      'Adds another 30% movement speed, stacking with tier 1.',
      'Each pop grants 5 seconds of double tool speed. Further pops refresh the timer.',
      'Keeps double tool speed active continuously and adds 15% movement speed. Faster pursuit still helps when every shot already pops a balloon and refreshes tier 4 overdrive.',
    ][index];
  return [
    'Adds 0.1 traction to reduce terrain slowdown and improve route choices. Strengthens hay pushing and speeds up clearing.',
    'Adds another 0.1 traction, up to a maximum grip rating of 1. Strengthens hay pushing and speeds up clearing.',
    'Improves mud and rough-ground grip by 0.2. Enables hay pushing on sprayers, cranes and blowers; improves pushing force and clearing speed on other chassis.',
    'Adds 0.1 oil grip for shorter braking and tighter turns, strengthens hay pushing, and checks blocked traffic twice as often. Crushers also clear hay faster.',
    'Restores full control on oil, removes terrain slowdown and adds 20% movement speed. Stronger hay pushing and faster clearing still require contact and room; bales never become passable scenery.',
  ][index];
}

const PATH_NAMES = { attack: 'Attack', speed: 'Speed', traction: 'Traction' } as const;
export const pathName = (kind: VehicleKind, path: PathName) =>
  path === 'unique' ? VEHICLES[kind].unique : PATH_NAMES[path];

const PATH_ICONS = { attack: 'target', speed: 'speed', traction: 'track' } as const;
const UNIQUE_ICONS: Record<VehicleKind, IconName> = {
  harvester: 'header',
  sprayer: 'chemicals',
  excavator: 'hydraulics',
  crane: 'boom',
  baler: 'press',
  blower: 'airflow',
  bulldozer: 'blade',
  mixer: 'drum',
};
export const pathIcon = (kind: VehicleKind, path: PathName): IconName =>
  path === 'unique' ? UNIQUE_ICONS[kind] : PATH_ICONS[path];

const HINTS = {
  attack: 'Hits harder',
  speed: 'Quicker all round',
  traction: 'Grips any ground',
} as const;
const UNIQUE_HINTS: Record<VehicleKind, string> = {
  harvester: 'Reaches higher',
  sprayer: 'Sticky, then acid',
  excavator: 'Hits groups',
  crane: 'Longer, wider hits',
  baler: 'More per bale',
  blower: 'Wider, higher air',
  bulldozer: 'Wider, higher blade',
  mixer: 'Bigger splash',
};
/** Two or three words under the name of a path. */
export const pathHint = (kind: VehicleKind, path: PathName) =>
  path === 'unique' ? UNIQUE_HINTS[kind] : HINTS[path];

const TIERS = {
  attack: ['Harder hits', 'Quicker tool', 'Armor breaker', 'Double damage', 'Triple damage'],
  speed: ['Faster drive', 'Faster tool', 'Top gear', 'Overdrive after a pop', 'Endless overdrive'],
  traction: ['Better grip', 'More grip', 'Rough ground grip', 'Oil grip', 'Full grip'],
};
const UNIQUE_TIERS: Record<VehicleKind, string[]> = {
  harvester: ['Wider header', 'Lifted header', 'Rear header', 'Raised header', 'Pulling thresher'],
  sprayer: ['Longer spray', 'Wider spray', 'Sticky spray', 'Acid', 'Fog cannon'],
  excavator: ['Longer arm', 'Splash', 'Extra long arm', 'Ground shockwave', 'Demolisher'],
  crane: ['Longer boom', 'Faster hook', 'Wrecking ball', 'Magnet', 'Mobile tower'],
  baler: ['Longer shots', 'Piercing bales', 'Faster press', 'Wide bales', 'Bursting bales'],
  blower: ['Longer gusts', 'Wider gusts', 'Stronger wind', 'High gusts', 'Gathering vortex'],
  bulldozer: ['Longer blade', 'Wider blade', 'Sticky rubble', 'Raised blade', 'Demolition blade'],
  mixer: ['Longer chute', 'Bigger splash', 'Wet concrete', 'Reinforced mix', 'Huge splash'],
};
/** The name of a tier. What it does stands next to it in numbers. `tier` counts from 1. */
export function tierName(kind: VehicleKind, path: PathName, tier: number) {
  if (path === 'unique') return UNIQUE_TIERS[kind][tier - 1];
  if (path === 'attack' && tier === 5) {
    if (kind === 'crane') return 'Twin hooks';
    if (kind === 'harvester') return 'Double damage again';
  }
  if (path === 'attack' && tier === 3 && kind === 'excavator') return 'Bonus against armor';
  return TIERS[path][tier - 1];
}

const list = (names: string[]) => names.join(' and ');

/** The paths a vehicle is committed to, the furthest one first. */
export const chosenPaths = (v: OwnedVehicle) =>
  PATHS.filter((p) => v.upgrades[p] > 0).sort((a, b) => v.upgrades[b] - v.upgrades[a]);

/** Why nothing on this path can be bought any more, or null when something can. */
export function closedBecause(v: OwnedVehicle, path: PathName) {
  if (upgradeAllowed(v, path)) return null;
  if (v.upgrades[path] === 5) return 'All five tiers are fitted.';
  const chosen = chosenPaths(v);
  return v.upgrades[path]
    ? `${pathName(v.kind, chosen[0])} is the main path. This one stops at tier 2.`
    : `Closed. You chose ${list(chosen.map((p) => pathName(v.kind, p)))}.`;
}

/** What buying up to `tier` rules out for good, or null. */
export function closesForGood(v: OwnedVehicle, path: PathName, tier: number) {
  const parts: string[] = [];
  const chosen = PATHS.filter((p) => v.upgrades[p] > 0);
  const others = chosen.filter((p) => p !== path);
  if (!v.upgrades[path] && others.length === 1) {
    const shut = PATHS.filter((p) => p !== path && p !== others[0]);
    parts.push(`Closes ${list(shut.map((p) => pathName(v.kind, p)))} for good.`);
  }
  if (tier >= 3 && v.upgrades[path] < 3)
    parts.push(
      others.length
        ? `${pathName(v.kind, others[0])} then stops at tier 2.`
        : 'Your second path will stop at tier 2.',
    );
  return parts.length ? parts.join(' ') : null;
}
