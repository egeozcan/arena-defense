import { useEffect } from 'react';
import { GameProvider, useGameState, type DialogName } from './game/useGame';
import { Notice } from './hud/Notice';
import { World } from './hud/World';
import { applySettings } from './logic/settings';
import { Combat } from './screens/Combat';
import { Deploy } from './screens/Deploy';
import { DirectiveModal } from './screens/DirectiveModal';
import { Driving } from './screens/Driving';
import { EndScreen } from './screens/EndScreen';
import { Garage } from './screens/Garage';
import { HowToPlay } from './screens/HowToPlay';
import { LaunchCheck } from './screens/LaunchCheck';
import { NewRun } from './screens/NewRun';
import { Pause } from './screens/Pause';
import { Quit } from './screens/Quit';
import { Results } from './screens/Results';
import { Settings } from './screens/Settings';
import { Title } from './screens/Title';
import { WaveDetails } from './screens/WaveDetails';

const DIALOGS: Record<DialogName, () => React.ReactNode> = {
  pause: Pause,
  new: NewRun,
  help: HowToPlay,
  settings: Settings,
  launch: LaunchCheck,
  details: WaveDetails,
  quit: Quit,
  directive: DirectiveModal,
};

/** Chooses the screen for the moment. State and rules live in useGameState. */
export default function App() {
  const game = useGameState();
  const { screen, phase, active, paused, driverId, dialogs } = game;
  useEffect(applySettings, []);
  // The pause menu stays under a dialog opened from it.
  const open: DialogName[] = active && paused ? ['pause', ...dialogs] : dialogs;
  return (
    <GameProvider value={game}>
      <main className="game" data-screen={screen === 'title' ? 'title' : phase}>
        <World />
        {screen === 'title' ? (
          <Title />
        ) : (
          <>
            {phase === 'setup' && <Deploy />}
            {phase === 'garage' && <Garage />}
            {(phase === 'countdown' || active) &&
              (driverId === null ? <Combat /> : <Driving key={driverId} />)}
            {phase === 'summary' && <Results />}
            {(phase === 'victory' || phase === 'over') && <EndScreen />}
          </>
        )}
        <Notice />
      </main>
      {open.map((name) => {
        const Dialog = DIALOGS[name];
        return <Dialog key={name} />;
      })}
    </GameProvider>
  );
}
