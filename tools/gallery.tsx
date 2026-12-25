import { useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/lilita-one/400.css';
import { ArenaScene } from '../src/render/ArenaScene';
import { Showroom } from '../src/render/Showroom';
import {
  VEHICLES,
  arenaFor,
  canPlace,
  newRun,
  type ArenaKind,
  type OwnedVehicle,
  type PathName,
  type Run,
  type VehicleKind,
} from '../src/sim/data';
import { neutralDriverInput } from '../src/sim/vehicle-pilot';
import { SimClient, type SimView } from '../src/ui/sim-client';
import { stockVehicle } from '../src/ui/wave-forecast';

/**
 * Development only: one picture of the game without its interface, chosen by the address.
 * `?view=arena|combat|drive|garage|title|victory` with `arena`, `kind`, `ups` (attack, speed,
 * traction, unique as digits, such as 2005), `round`, `ticks`, `zoom`, `turn` and `quality`.
 */
const NO_INPUT = { ...neutralDriverInput(), fire: true };
const ask = new URLSearchParams(location.search);
const get = (key: string, fallback: string) => ask.get(key) ?? fallback;
const view = get('view', 'arena');
const kind = get('kind', 'harvester') as VehicleKind;
const place = get('arena', 'barn') as ArenaKind;
const digits = (text: string) => {
  const [attack = 0, speed = 0, traction = 0, unique = 0] = [...text].map(Number);
  return { attack, speed, traction, unique } satisfies Record<PathName, number>;
};
const KINDS = Object.keys(VEHICLES) as VehicleKind[];
/** An upgraded fleet that shows every path's last tier at least once. */
const VETERAN: Record<VehicleKind, string> = {
  harvester: '2005',
  sprayer: '0205',
  excavator: '5200',
  crane: '0025',
  baler: '5020',
  blower: '0025',
  bulldozer: '2050',
  mixer: '0205',
};
const SPOTS: Record<ArenaKind, [number, number][]> = {
  barn: [
    [12, 11],
    [18, 17],
    [25, 12],
    [32, 17],
    [15, 22],
    [22, 23],
    [29, 23],
    [36, 12],
  ],
  yard: [
    [14, 15],
    [22, 20],
    [31, 14],
    [40, 19],
    [18, 28],
    [27, 29],
    [36, 28],
    [46, 13],
  ],
};

function fleetRun(): Run {
  const round = Number(get('round', '12'));
  const run: Run = { ...newRun('easy', place), round, cash: 5000, nextId: 40 };
  const arena = arenaFor(place, round, run.seed);
  const first = view === 'drive' ? [kind, ...KINDS.filter((k) => k !== kind)] : KINDS;
  const turns = [0, 1, 0, 2, 1, 0, 3, 0];
  for (const [i, k] of first.entries()) {
    const ups = ask.get('ups');
    const vehicle: OwnedVehicle = {
      ...stockVehicle(k),
      id: i + 1,
      placed: true,
      rotation: view === 'drive' && !i ? Number(get('turn', '0')) : (turns[i] * Math.PI) / 2,
      upgrades: digits(ups === 'veteran' ? VETERAN[k] : (ups ?? '')),
    };
    const [x, z] = SPOTS[place][i];
    search: for (let r = 0; r < 12; r++)
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz++)
          if (canPlace(arena, run.fleet, vehicle, x + dx, z + dz)) {
            run.fleet.push({ ...vehicle, x: x + dx, z: z + dz });
            break search;
          }
  }
  return run;
}

/** Runs the round in the worker as fast as it goes, up to the asked tick. */
async function played(run: Run): Promise<SimView> {
  const client = new SimClient(console.error);
  await client.ready;
  const sim = client.start(run);
  if (view === 'drive') sim.enqueue({ ability: 'pilot', vehicleId: 1 });
  const goal = Number(get('ticks', '900'));
  const drive = view === 'drive' ? { vehicleId: 1, input: NO_INPUT } : undefined;
  while (sim.tick < goal) {
    // Small steps, so that the vehicles leave their tracks.
    sim.advance(Math.min(goal - sim.tick > 1200 ? 60 : 6, goal - sim.tick), 1, drive);
    await new Promise((done) => setTimeout(done, 1));
    if (sim.summary) break;
  }
  return sim;
}

function Arena({ run, sim }: { run: Run; sim: SimView | null }) {
  const still = useMemo(() => ({ interpolation: { current: 1 } }), []);
  const nothing = () => {};
  return (
    <ArenaScene
      run={run}
      sim={sim}
      phase={sim ? 'round' : view === 'title' ? 'garage' : 'setup'}
      cinematic={view === 'victory' ? 'victory' : view === 'title'}
      heroId={1}
      safeArea={{ left: 0, right: 0, top: 0, bottom: 0 }}
      interpolation={still.interpolation}
      selected={null}
      calm={ask.has('calm')}
      shake={false}
      follow={false}
      quality={get('quality', 'high') as 'high' | 'low'}
      placementId={null}
      shopKind={kind}
      grid={false}
      rotation={Number(get('turn', '0'))}
      zoom={Number(get('zoom', '1'))}
      driverId={view === 'drive' ? 1 : null}
      driverInput={{ current: NO_INPUT }}
      driverFocus={{ current: false }}
      onPlace={nothing}
      onVehicle={nothing}
      onVehicleHover={nothing}
      onPoint={nothing}
      onGust={nothing}
      armed={null}
    />
  );
}

async function start() {
  const root = createRoot(document.getElementById('root')!);
  if (view === 'garage') {
    root.render(
      <Showroom
        kind={kind}
        upgrades={digits(get('ups', ''))}
        working={ask.has('working')}
        quality={get('quality', 'high') as 'high' | 'low'}
        free={{ left: 40, right: 40, top: 40, bottom: 40 }}
        still
      />,
    );
  } else {
    const run = fleetRun();
    const sim = view === 'combat' || view === 'drive' ? await played(run) : null;
    root.render(<Arena run={run} sim={sim} />);
  }
  document.body.dataset.ready = 'yes';
}
void start();
