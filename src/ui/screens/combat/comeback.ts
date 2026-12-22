import { VEHICLES, type PathName, type Run, type VehicleKind } from '../../../sim/data';
import type { Advice } from '../../logic/advice';
import type { Postmortem } from '../../logic/postmortem';
import { BALLOON_NAMES } from '../../logic/reach';
import { forecast, stockVehicle } from '../../wave-forecast';

export interface Comeback {
  title: string;
  body: string;
  /** Whose picture stands beside it. */
  vehicle: VehicleKind | null;
}

const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;
const lower = (kind: VehicleKind) => VEHICLES[kind].short.toLowerCase();
const nameOf = (l: Postmortem) =>
  `${l.armored && l.kind !== 'armored' ? 'armored ' : ''}${BALLOON_NAMES[l.kind]}`;

/** "With it your fleet reaches both", checked against the forecast, or null when it reaches none. */
function reaches(run: Run, fleet: Run['fleet'], shown: Postmortem[]) {
  const missed = shown.filter((l) => l.cause !== 'time');
  const { gaps } = forecast(run, fleet);
  const fixed = missed.filter(
    (l) => !gaps.some((g) => !g.child && g.kind === l.kind && g.armored === l.armored),
  );
  if (!fixed.length) return null;
  const who =
    fixed.length === shown.length && fixed.length > 1
      ? 'both'
      : `the ${fixed.map(nameOf).join(' and the ')}`;
  return `With it your fleet reaches ${who}.`;
}

/**
 * What to do about a defeat with the money the player goes back with. `run` is the run as it stood
 * before the wave, `shown` are the groups listed above it.
 */
export function comebackFor(run: Run, advice: Advice, shown: Postmortem[]): Comeback {
  const money = `You go back with ${dollars(run.cash)}.`;
  const deployed = run.fleet.filter((v) => v.placed);
  const stronger =
    advice.power &&
    (advice.power.to === 'light'
      ? 'It helps, but the fleet stays too weak. Use your abilities too.'
      : `That takes your firepower from too weak to ${advice.power.to === 'fair' ? 'close' : 'strong'}.`);

  if (advice.kind === 'deploy') {
    const v = run.fleet.find((o) => o.id === advice.vehicleId)!;
    const reach = reaches(run, [...deployed, { ...v, placed: true }], shown);
    return {
      title: `Deploy your ${lower(v.kind)}`,
      body: `It was parked. ${reach ?? 'Only deployed vehicles fight.'}`,
      vehicle: v.kind,
    };
  }
  if (advice.kind === 'buy') {
    const { vehicle, cost } = advice;
    const again = deployed.some((v) => v.kind === vehicle);
    const reach = reaches(run, [...deployed, stockVehicle(vehicle)], shown);
    return {
      title: `Buy ${again ? 'another' : /^[aeiou]/.test(lower(vehicle)) ? 'an' : 'a'} ${lower(vehicle)}, ${dollars(cost)}`,
      body: `${stronger ?? reach ?? 'It hits what your fleet could not.'} ${money}`,
      vehicle,
    };
  }
  if (advice.kind === 'upgrade') {
    const v = run.fleet.find((o) => o.id === advice.vehicleId)!;
    const path: PathName = advice.path;
    const upgraded = { ...v, upgrades: { ...v.upgrades, [path]: advice.tier } };
    const reach = reaches(
      run,
      deployed.map((o) => (o.id === v.id ? upgraded : o)),
      shown,
    );
    const name =
      path === 'unique' ? VEHICLES[v.kind].unique : path[0].toUpperCase() + path.slice(1);
    return {
      title: `${name} tier ${advice.tier} for your ${lower(v.kind)}, ${dollars(advice.cost)}`,
      body: `${stronger ?? reach ?? 'It hits what your fleet could not.'} ${money}`,
      vehicle: v.kind,
    };
  }
  if (advice.kind === 'save')
    return {
      title: 'Sell a vehicle or start over',
      body: `Nothing you can afford closes the gap. ${money}`,
      vehicle: null,
    };
  return {
    title: 'It was close. Try it another way',
    body: 'Your fleet reaches them all. Use your abilities, or drive a vehicle yourself.',
    vehicle: null,
  };
}
