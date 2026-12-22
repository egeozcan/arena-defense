import { useGame } from '../game/useGame';

/** The whole wave in one bar: popped, in the arena, still to come. */
export function WaveBar() {
  const { progress } = useGame();
  const done = Math.round(progress.done * 100);
  return (
    <div
      className="wave-bar well"
      role="progressbar"
      aria-label="Wave popped"
      aria-valuenow={done}
      aria-valuemin={0}
      aria-valuemax={100}
      title={`${done}% popped, ${progress.toGo} pops to go`}
    >
      <i className="wave-done" style={{ scale: `${progress.done} 1` }} />
      <i
        className="wave-field"
        style={{ translate: `${progress.done * 100}% 0`, scale: `${progress.field} 1` }}
      />
    </div>
  );
}
