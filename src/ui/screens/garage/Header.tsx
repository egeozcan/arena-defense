import { useMemo, useState } from 'react';
import { DIRECTIVES } from '../../../sim/strategy';
import { useGame, type GarageTab } from '../../game/useGame';
import { BalloonIcon } from '../../kit/BalloonIcon';
import { useCashInFlight } from '../../kit/coins';
import { Icon, type IconName } from '../../kit/Icon';
import { Key } from '../../kit/Key';
import { Rolling } from '../../kit/Rolling';
import { ahead } from '../../logic/ahead';
import { waveColumns, type Verdict } from '../../logic/reach';
import { LastRound } from './LastRound';
import { stripLine } from './traits';

const TABS: { tab: GarageTab; name: string; icon: IconName }[] = [
  { tab: 'shop', name: 'Shop', icon: 'cart' },
  { tab: 'upgrades', name: 'Upgrades', icon: 'wrench' },
  { tab: 'abilities', name: 'Abilities', icon: 'tap' },
];
const MARK: Record<Verdict, { icon: IconName; says: string }> = {
  ok: { icon: 'check', says: 'your fleet hits them' },
  armor: { icon: 'shield', says: 'armor stops your tools' },
  out: { icon: 'alert', says: 'some or all out of reach' },
};

/** Tabs, the coming wave in one line, what follows it, and cash. */
export function Header({ onTab }: { onTab: (tab: GarageTab) => void }) {
  const game = useGame();
  const { run, tab, briefing, summary, lastRound, directiveDue } = game;
  const directives = run.directives ?? [];
  const directiveTip = directives.map((id) => DIRECTIVES[id].name).join(' · ');
  const flying = useCashInFlight();
  const [open, setOpen] = useState(false);
  const columns = useMemo(() => waveColumns(run), [run]);
  const recommendation = stripLine(game);
  const next = useMemo(() => {
    const news = ahead(run);
    return news.find((n) => n.news.type === 'kind') ?? news[0];
  }, [run]);
  return (
    <header className="garage-head">
      <nav className="garage-tabs plate from-top" aria-label="Garage">
        {TABS.map((t) => (
          <Key
            key={t.tab}
            icon={t.icon}
            tone={tab === t.tab ? 'cream' : 'quiet'}
            aria-current={tab === t.tab ? 'page' : undefined}
            onClick={() => onTab(t.tab)}
          >
            {t.name}
          </Key>
        ))}
      </nav>
      <button
        className="garage-strip plate from-top"
        onClick={() => game.openDialog('details')}
        aria-label={`Round ${run.round}. ${columns
          .map((c) => `${c.count} ${c.name}, ${MARK[c.verdict].says}`)
          .join('. ')}. ${recommendation}. Details`}
      >
        <b className="display num">Round {run.round}</b>
        {columns.map((c) => (
          <span key={c.kind} className={`garage-count num is-${c.verdict}`} title={c.name}>
            <BalloonIcon kind={c.kind} layer={briefing.layers} size="1.5rem" />
            {c.count}
            <Icon name={MARK[c.verdict].icon} size={c.verdict === 'ok' ? '.75rem' : '.9375rem'} />
          </span>
        ))}
        <span className="garage-says" title={recommendation}>
          {recommendation}
        </span>
        <span className="garage-more">
          Details <Icon name="arrow" size=".75rem" />
        </span>
      </button>
      <div className="garage-cash plate resource-cash from-top" title="Cash" data-cash>
        <Icon name="cash" />
        <b className="display">
          <Rolling value={run.cash - flying} prefix="$" ms={flying ? 1 : 300} />
        </b>
        <span className="sr-only">cash</span>
      </div>
      {(directiveDue || directives.length > 0) && (
        <div className="garage-directives from-top" style={{ '--stagger': '60ms' } as never}>
          {directiveDue && (
            <Key
              tone="gold"
              size="small"
              icon="star"
              onClick={() => game.openDialog('directive')}
            >
              {run.mode === 'easy' ? 'Pick crew perk' : 'Pick directive'}
            </Key>
          )}
          {directives.length > 0 && (
            <span title={directiveTip}>
              <Key
                size="small"
                icon="star"
                aria-label={`${directives.length} active directives: ${directiveTip}`}
                onClick={() => game.openDialog('details')}
              >
                {directives.length}{' '}
                {run.mode === 'easy'
                  ? directives.length === 1
                    ? 'perk'
                    : 'perks'
                  : directives.length === 1
                    ? 'directive'
                    : 'directives'}
              </Key>
            </span>
          )}
        </div>
      )}
      {next && (
        <p className="garage-ahead plate from-top" style={{ '--stagger': '60ms' } as never}>
          {next.news.type === 'kind' ? (
            <BalloonIcon kind={next.news.kind} size="1.125rem" />
          ) : (
            <Icon name="track" />
          )}
          <span>
            <b>
              {next.news.type === 'kind' ? 'New in round' : 'In round'} {next.round}:
            </b>{' '}
            {next.title.toLowerCase()}. {next.body}
          </span>
        </p>
      )}
      {summary && lastRound !== null && (
        <div className="garage-last from-top" style={{ '--stagger': '60ms' } as never}>
          <Key size="small" icon="film" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            Last round
          </Key>
          {open && <LastRound summary={summary} round={lastRound} onClose={() => setOpen(false)} />}
        </div>
      )}
    </header>
  );
}
