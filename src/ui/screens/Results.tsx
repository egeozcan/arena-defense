import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { waveFor } from '../../sim/data';
import { useGame } from '../game/useGame';
import { useGarageDoor } from '../game/useGarageDoor';
import { Resources } from '../hud/TopBar';
import { BalloonIcon } from '../kit/BalloonIcon';
import { flyCoins } from '../kit/coins';
import { Confetti } from '../kit/Confetti';
import { Foreman } from '../kit/Foreman';
import { Headline, headlineLanded } from '../kit/Headline';
import { Icon } from '../kit/Icon';
import { Key } from '../kit/Key';
import { calm } from '../kit/motion';
import { plateLanded } from '../kit/ResultPlate';
import { Screen } from '../kit/Screen';
import { Stamp } from '../kit/Stamp';
import { ahead, strategyAhead } from '../logic/ahead';
import { plural } from './combat/moments';
import { bestOf, RoundPlates } from './combat/RoundPlates';
import { useSettled } from './combat/useSettled';

export { RoundPlates } from './combat/RoundPlates';

/** Title, stamp, plates, coins: when each starts, in milliseconds. */
const STAMP = 620,
  PLATES = 780,
  COINS = PLATES + plateLanded(1) + 900;

/** The wave result over the still arena. */
export function Results() {
  const { run, summary, nextRound } = useGame();
  const [held, setHeld] = useState(false);
  const lost = run.lives <= 0;
  useLayoutEffect(() => {
    // A lost run has its own screen, with everything there is to say about it.
    if (lost) return nextRound();
    // The plate has counted the pops already. The rest waits for its coins, from the first frame on.
    if (summary)
      void flyCoins(
        () => document.querySelector('.results-earned .icon'),
        summary.earned - summary.popCash,
        { delay: COINS, quiet: true },
      );
    setHeld(true);
  }, []);
  return held && !lost ? <Report /> : null;
}

function Report() {
  const { run, sim, summary, lastRound, lastWave, nextRound } = useGame();
  const { through } = useGarageDoor();
  const settled = useSettled();
  const [plates, setPlates] = useState(calm);
  const best = useMemo(() => bestOf(sim?.vehicles ?? []), []);
  useEffect(() => {
    const timer = setTimeout(() => setPlates(true), PLATES);
    return () => clearTimeout(timer);
  }, []);
  if (!summary) return null;
  const { cleared, livesLost } = summary;
  const title = cleared ? 'Round cleared!' : 'Round over';
  return (
    <Screen key="results" className="results" leave={false}>
      <div className="results-shade" />
      {cleared && <Confetti delay={headlineLanded(title) - 60} />}
      <Resources />
      <div className="results-title">
        <Headline text={title} tone={cleared ? 'gold' : 'cream'} sweep={cleared} />
        <Stamp delay={STAMP} tone={livesLost ? 'gold' : 'mint'}>
          <b className={`display results-verdict ${livesLost ? 'is-lost' : ''}`}>
            {livesLost ? `${plural(livesLost, 'life', 'lives')} lost` : 'Flawless, no lives lost'}
          </b>
        </Stamp>
        {summary.contract && (
          <p className={`results-contract plate ${summary.contract.met ? 'is-met' : 'is-missed'}`}>
            <Icon name={summary.contract.met ? 'star' : 'alert'} size="1rem" />
            <b>{summary.contract.title}:</b>{' '}
            {summary.contract.met
              ? `+$${summary.contract.cash.toLocaleString('en-US')}${
                  summary.contract.lives ? ` · +${summary.contract.lives} lives restored` : ''
                }`
              : 'contract missed'}
          </p>
        )}
      </div>
      {plates && <RoundPlates summary={summary} best={best} round={lastRound ?? run.round} />}
      {!livesLost && <Foreman mood="cheer" className="results-foreman from-bottom" />}
      {settled && (
        <>
          <Coming />
          <div className="results-forward from-bottom">
            <Key
              tone="gold"
              size="large"
              hotkey="Enter"
              trail="arrow"
              onClick={() => (lastWave ? nextRound() : void through((g) => g.nextRound()))}
            >
              {lastWave ? 'To the finish' : 'To the garage'}
            </Key>
          </div>
        </>
      )}
    </Screen>
  );
}

/** One line for what the next rounds bring. */
function Coming() {
  const { run, lastWave } = useGame();
  const nextRun = useMemo(() => ({ ...run, contract: undefined }), [run]);
  const news = useMemo(() => ahead(nextRun)[0], [nextRun]);
  const strat = useMemo(() => strategyAhead(nextRun)[0], [nextRun]);
  const count = useMemo(() => waveFor(run.round + 1, run.seed, run.mode).length, [run]);
  if (lastWave) return <p className="results-next from-bottom">That was the last round.</p>;
  if (!news && strat)
    return (
      <p className="results-next from-bottom num">
        <Icon name={strat.kind === 'directive' ? 'star' : 'wind'} size="1.75rem" />
        <span>
          <b>
            Round {strat.round}: {strat.title}.
          </b>{' '}
          {strat.body}
        </span>
      </p>
    );
  if (!news)
    return (
      <p className="results-next from-bottom num">
        <span>
          <b>
            Round {run.round + 1} brings {plural(count, 'balloon')}.
          </b>{' '}
          You know them all.
        </span>
      </p>
    );
  return (
    <p className="results-next from-bottom num">
      {news.news.type === 'kind' ? (
        <BalloonIcon kind={news.news.kind} size="1.75rem" />
      ) : (
        <Icon name="track" size="1.75rem" />
      )}
      <span>
        <b>
          Round {news.round} brings {news.title.toLowerCase()}.
        </b>{' '}
        {news.body}
      </span>
    </p>
  );
}
