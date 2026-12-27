import { useEffect, useRef, useState } from 'react';
import { screenPoint } from '../../../render/screen-point';
import { useGame } from '../../game/useGame';
import { Headline } from '../../kit/Headline';
import { Kbd } from '../../kit/Key';
import { freeSpot } from './moments';

type Word = 'ready' | 'pop' | 'rush';

/** Room for "Pop Rush!" in rem, tilt and shadow included. */
const RUSH_SIZE = { width: 32, height: 10.5 };

/** Puts the title of the Rush on the floor where it hides the fewest balloons and vehicles. */
function rushSpot(things: { x: number; y?: number; z: number }[]) {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const free = {
    left: 3 * rem,
    top: 10 * rem,
    width: window.innerWidth - 24 * rem,
    height: window.innerHeight - 20.5 * rem,
  };
  return freeSpot(
    things.flatMap((t) => screenPoint(t.x, t.y ?? 0.8, t.z) ?? []),
    free,
    { width: RUSH_SIZE.width * rem, height: RUSH_SIZE.height * rem },
    { x: free.left + free.width / 2, y: free.top + free.height / 2 },
  );
}

/** The big words of a wave: "Ready?", "Pop!", "Pop Rush!", and independent "Second surge!" callout. */
export function Announcer({ onRushTitle }: { onRushTitle: (on: boolean) => void }) {
  const { phase, sim } = useGame();
  const [word, setWord] = useState<Word | null>(phase === 'countdown' ? 'ready' : null);
  const [surgeBanner, setSurgeBanner] = useState(false);
  const [spot, setSpot] = useState({ x: 0, y: 0 });
  const before = useRef(phase);
  const rushes = sim?.rhythm.rushes ?? 0;
  const surgeActive = !!sim?.surgeActive;
  // Coming back from the wheel must not announce what has already been announced.
  const announced = useRef(rushes);
  const surgeAnnounced = useRef(surgeActive);
  useEffect(() => {
    if (before.current === 'countdown' && phase === 'round') setWord('pop');
    before.current = phase;
  }, [phase]);
  useEffect(() => {
    if (rushes === announced.current) return;
    announced.current = rushes;
    if (rushes !== 1 || !sim) return;
    setSpot(rushSpot([...sim.balloons, ...sim.vehicles, ...sim.vehicles, ...sim.vehicles]));
    setWord('rush');
    onRushTitle(true);
  }, [rushes, sim, onRushTitle]);
  useEffect(() => {
    if (!surgeActive) {
      surgeAnnounced.current = false;
      return;
    }
    if (surgeAnnounced.current) return;
    surgeAnnounced.current = true;
    setSurgeBanner(true);
  }, [surgeActive]);
  return (
    <>
      <div className="combat-say">
        {word === 'ready' && <Headline text="Ready?" tone="cream" tilt={-3} />}
        {word === 'pop' && (
          <Headline
            text="Pop!"
            tone="fire"
            enter="slam"
            tilt={-5}
            hold={620}
            onDone={() => setWord(null)}
          />
        )}
        {phase === 'countdown' && (
          <p className="combat-back">
            <Kbd>Esc</Kbd> Back to your fleet
          </p>
        )}
      </div>
      {surgeBanner && (
        <div className="combat-surge-banner" role="status">
          <Headline
            text="Second surge!"
            tone="gold"
            tilt={-2}
            hold={1100}
            onDone={() => setSurgeBanner(false)}
          />
        </div>
      )}
      {word === 'rush' && (
        <div className="combat-rush-title" style={{ left: spot.x, top: spot.y }}>
          <Headline
            text="Pop Rush!"
            tone="fire"
            tilt={-4}
            sweep
            hold={1100}
            onDone={() => {
              setWord(null);
              onRushTitle(false);
            }}
          />
        </div>
      )}
    </>
  );
}
