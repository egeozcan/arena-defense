import { useMemo, type ReactNode } from 'react';
import { VEHICLES } from '../../sim/data';
import {
  ARCHETYPES,
  CONDITIONS,
  DIRECTIVES,
  conditionBadge,
  contractLabel,
} from '../../sim/strategy';
import { useGame } from '../game/useGame';
import { BalloonIcon } from '../kit/BalloonIcon';
import { Dialog } from '../kit/Dialog';
import { Icon } from '../kit/Icon';
import { ahead, strategyAhead } from '../logic/ahead';
import { waveColumns } from '../logic/reach';
import { VehicleThumb } from '../VehicleThumb';
import { POWER_NAMES } from './deploy/NextWave';
import {
  groundWords,
  kindWords,
  trickWords,
  waveFacts,
  waveIntro,
  type WaveFact,
} from './deploy/words';

const POWER = {
  light: 'Time will run out before your fleet has popped everything it reaches.',
  fair: 'It can go either way. Your abilities decide it.',
  strong: 'Enough damage to finish what your fleet reaches before the time is up.',
};

function Drop() {
  return (
    <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
      <path
        d="M12 2.500C8 8 5.500 11.500 5.500 15a6.500 6.500 0 0 0 13 0c0-3.500-2.500-7-6.500-12.500z"
        fill="#1b2236"
        stroke="#a9b8d4"
        strokeWidth="2"
      />
    </svg>
  );
}

function Fact({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="details-fact">
      <span className="details-icon">{icon}</span>
      <div>
        <h3>{title}</h3>
        {children}
      </div>
    </li>
  );
}

function Who({ column }: { column: WaveFact['column'] }) {
  return (
    <ul className="details-who" aria-label="Who can hit them">
      {column.responders.map((v, i) => {
        const part = i >= column.full;
        return (
          <li key={v.id} className={part ? 'is-part' : ''}>
            <VehicleThumb kind={v.kind} />
            <span className="sr-only">{VEHICLES[v.kind].short}</span>
            {part && <b>Part</b>}
          </li>
        );
      })}
    </ul>
  );
}

/** Everything known about the coming wave. */
export function WaveDetails() {
  const { run, plan, arena, deployed, briefing, power, closeDialog } = useGame();
  const facts = useMemo(
    () => waveFacts(run, waveColumns(run, deployed), briefing.layers),
    [run, deployed, briefing.layers],
  );
  const news = useMemo(() => ahead(run), [run]);
  const stratNews = useMemo(() => strategyAhead(run), [run]);
  const tricks = trickWords(briefing, run),
    ground = groundWords(arena, briefing);
  const gap = briefing.gaps.length > 0;
  const archetype = ARCHETYPES[plan.archetype];
  const contract = run.contract ? contractLabel(run.contract, run) : null;
  const directives = run.directives ?? [];
  return (
    <Dialog
      title={`Round ${run.round}`}
      className="details"
      onClose={closeDialog}
      back
      side
      place={run.arena}
      prop="clipboard"
      width="40rem"
    >
      <p className="details-lead">{waveIntro(run)}</p>
      <ul>
        {plan.archetype !== 'standard' && (
          <Fact icon={<Icon name="flag" />} title={`Wave pattern: ${archetype.name}`}>
            <p>{archetype.tip}</p>
          </Fact>
        )}
        {plan.conditions.map((id) => (
          <Fact
            key={id}
            icon={<Icon name={id === 'crosswind' ? 'wind' : id === 'updraft' ? 'height' : 'alert'} />}
            title={conditionBadge(id, plan.windDir)}
          >
            <p>{CONDITIONS[id].tip}</p>
          </Fact>
        ))}
        {contract && (
          <Fact icon={<Icon name="star" />} title={`Contract: ${contract.name}`}>
            <p>
              {contract.rule}. Reward: <b>{contract.reward}</b>.
            </p>
          </Fact>
        )}
        {facts.map(({ column, title, habit, notes }) => (
          <Fact
            key={column.kind}
            icon={<BalloonIcon kind={column.kind} layer={briefing.layers || 1} size="2.5rem" />}
            title={title}
          >
            <p>{[habit, ...(column.responders.length ? [] : notes)].filter(Boolean).join(' ')}</p>
            {column.responders.length > 0 && (
              <>
                <Who column={column} />
                {notes.length > 0 && <p className="label">{notes.join(' ')}</p>}
              </>
            )}
          </Fact>
        ))}
        {tricks.length > 0 && (
          <Fact icon={<Icon name="wind" />} title="Some have tricks">
            <p>{tricks.join(' ')}</p>
          </Fact>
        )}
        {ground.length > 0 && (
          <Fact icon={<Icon name="track" />} title="On the floor">
            <p>{ground.join(' ')}</p>
          </Fact>
        )}
        {deployed.length > 0 && (
          <Fact
            icon={<Icon name="hit" />}
            title={`${gap ? 'Firepower for the rest' : 'Firepower'}: ${POWER_NAMES[power.level].toLowerCase()}`}
          >
            <p>{POWER[power.level]}</p>
          </Fact>
        )}
      </ul>
      {directives.length > 0 && (
        <>
          <h2 className="display">
            {run.mode === 'easy' ? 'Active crew perks' : 'Active yard directives'}
          </h2>
          <ul>
            {directives.map((id) => {
              const meta = DIRECTIVES[id];
              const tradeoff = meta.tradeoff[run.mode];
              return (
                <Fact key={id} icon={<Icon name="star" />} title={meta.name}>
                  <p>{meta.upside[run.mode]}</p>
                  {tradeoff && <p className="label">Trade-off: {tradeoff}</p>}
                </Fact>
              );
            })}
          </ul>
        </>
      )}
      {(news.length > 0 || stratNews.length > 0) && (
        <>
          <h2 className="display">Coming up</h2>
          <ul>
            {news.map((n) => (
              <li key={`${n.round}-${n.title}`} className="details-fact is-ahead">
                <b className="details-round display num">
                  <span className="sr-only">Round </span>
                  {n.round}
                </b>
                <span className="details-icon">
                  {n.news.type === 'kind' ? (
                    <BalloonIcon kind={n.news.kind} size="1.75rem" />
                  ) : n.news.type === 'oil' ? (
                    <Drop />
                  ) : (
                    <Icon name="track" />
                  )}
                </span>
                <div>
                  <h3>{n.news.type === 'kind' ? kindWords(n.news.kind, n.news.count) : n.title}</h3>
                  <p>
                    {n.news.type === 'kind' && 'New. '}
                    {n.body}
                  </p>
                </div>
              </li>
            ))}
            {stratNews.map((s) => (
              <li key={`strat-${s.round}-${s.title}`} className="details-fact is-ahead">
                <b className="details-round display num">
                  <span className="sr-only">Round </span>
                  {s.round}
                </b>
                <span className="details-icon">
                  <Icon name={s.kind === 'directive' ? 'star' : 'wind'} />
                </span>
                <div>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}
