import type { ReactNode } from 'react';
import { MODES } from '../../sim/data';
import { useGame } from '../game/useGame';
import { BalloonIcon } from '../kit/BalloonIcon';
import { useCashInFlight } from '../kit/coins';
import { Icon } from '../kit/Icon';
import { Key } from '../kit/Key';
import { Rolling } from '../kit/Rolling';
import { BALLOON_NAMES } from '../logic/reach';

export const ARENA_NAMES = { barn: 'Barn', yard: 'Yard' } as const;
export const MODE_NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;

/** Lives and cash, top left on every play screen. */
export function Resources({ livesHidden = false }: { livesHidden?: boolean }) {
  const { run, active, sim } = useGame();
  const flying = useCashInFlight();
  return (
    <div className="hud-resources from-top" data-keep="resources">
      {!livesHidden && (
        <div className="plate resource resource-lives" title="Lives">
          <Icon name="heart" />
          <b className="display">
            <Rolling value={run.lives} />
          </b>
          <span className="sr-only">lives</span>
        </div>
      )}
      <div className="plate resource resource-cash" title="Cash" data-cash>
        <Icon name="cash" />
        <b className="display">
          <Rolling
            value={run.cash + (active ? (sim?.popCash ?? 0) : 0) - flying}
            prefix="$"
            // While coins land, each one counts at once.
            ms={flying ? 1 : 300}
          />
        </b>
        <span className="sr-only">cash</span>
      </div>
    </div>
  );
}

/** What is still up, by type. Amber marks a type that nothing in the fleet can hit. */
export function TypesLeft() {
  const { progress, briefing } = useGame();
  if (!progress.kinds.length) return null;
  return (
    <ul className="types-left plate from-top" aria-label="Balloons left by type">
      <li className="label" aria-hidden="true">
        Left
      </li>
      {progress.kinds.map(({ kind, count }) => {
        const threats = briefing.threats.filter((t) => t.kind === kind);
        const lost = threats.length > 0 && threats.every((t) => t.coverage === 'uncovered');
        const name = `${count} ${BALLOON_NAMES[kind]}${lost ? ', out of reach' : ''}`;
        return (
          <li key={kind} className={lost ? 'is-lost' : ''} title={name}>
            <BalloonIcon kind={kind} layer={briefing.layers} size="1.375rem" />
            <b className="display num" aria-hidden="true">
              {count}
            </b>
            {lost && <Icon name="alert" size=".875rem" />}
            <span className="sr-only">{name}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** The round number in its roundel, a big line of state, and room for more. */
export function RoundPlate({
  title,
  aside,
  children,
  extra,
}: {
  title: ReactNode;
  aside?: ReactNode;
  /** Under the title, for example the wave bar. */
  children?: ReactNode;
  /** A second part to the right, for example the chain. */
  extra?: ReactNode;
}) {
  const { run } = useGame();
  const of = run.freeplay ? 'freeplay' : `of ${MODES[run.mode].rounds}`;
  return (
    <div className="round-plate plate from-top" data-arena={run.arena} data-keep="round">
      <span
        className="roundel display num"
        aria-hidden="true"
        data-digits={String(run.round).length}
      >
        {run.round}
      </span>
      <div className="round-main">
        <span className="label">
          Round {run.round} {of}
        </span>
        <div className="round-title">
          <span className="display num">{title}</span>
          {aside && <span className="label num round-aside">{aside}</span>}
        </div>
        {children}
      </div>
      {extra}
    </div>
  );
}

/** View and system buttons, top right. */
export function SystemBar({ grid = false }: { grid?: boolean }) {
  const game = useGame();
  return (
    <div className="system-bar from-top" data-keep="system">
      <Key
        size="small"
        icon="view"
        hotkey="v"
        chip={false}
        aria-label="Turn the view"
        onClick={game.rotateView}
      />
      <Key
        size="small"
        icon="minus"
        hotkey="-"
        chip={false}
        aria-label="Zoom out"
        onClick={game.zoomOut}
      />
      <Key
        size="small"
        icon="plus"
        hotkey="+"
        chip={false}
        aria-label="Zoom in"
        onClick={game.zoomIn}
      />
      {grid && (
        <Key
          size="small"
          icon="grid"
          tone={game.grid ? 'cream' : 'blue'}
          aria-pressed={game.grid}
          aria-label="Show the placement grid"
          onClick={() => game.setGrid((g) => !g)}
        />
      )}
      <span className="system-gap" />
      <Key size="small" icon="fullscreen" aria-label="Fullscreen" onClick={game.toggleFullscreen} />
      <Key
        size="small"
        icon={game.settings.muted ? 'mute' : 'sound'}
        aria-label={game.settings.muted ? 'Turn sound on' : 'Mute'}
        onClick={game.toggleSound}
      />
      <Key
        size="small"
        icon={game.active ? 'pause' : 'menu'}
        aria-label={game.active ? 'Pause' : 'Menu'}
        onClick={game.openMenu}
      />
    </div>
  );
}
