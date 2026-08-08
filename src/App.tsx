import { useCallback, useState } from 'react';
import { Backdrop } from './components/Backdrop';
import { Cabinet } from './components/Cabinet';
import { CashOutPanel } from './components/CashOutPanel';
import { MuteToggle } from './components/MuteToggle';
import { useKeyboardSpin } from './hooks/useKeyboardSpin';
import { useSlotMachine } from './hooks/useSlotMachine';

const TICKER = 'Just have a positive attitude it will become your reality';

export default function App() {
  const machine = useSlotMachine();
  const [cashOutOpen, setCashOutOpen] = useState(false);

  const spinFromKey = useCallback(() => {
    if (cashOutOpen) return;
    machine.spin('key');
  }, [cashOutOpen, machine]);

  useKeyboardSpin(spinFromKey);

  const playAgain = useCallback(() => {
    machine.newGame();
    setCashOutOpen(false);
  }, [machine]);

  return (
    <>
      <Backdrop parallax={machine.profile.parallax} />

      <div className="stage">
        <header className="ticker" role="presentation">
          <span className="ticker-star" aria-hidden="true">★</span>
          <span className="ticker-text">{TICKER}</span>
          <span className="ticker-star" aria-hidden="true">★</span>
        </header>

        <MuteToggle
          muted={machine.muted}
          showPrompt={machine.soundPrompt}
          onToggle={() => machine.setMuted(!machine.muted)}
        />

        <main className="stage-main">
          <Cabinet machine={machine} onCashOut={() => setCashOutOpen(true)} />
        </main>

        <p className="sr-only" role="status" aria-live="polite">
          {machine.announcement}
        </p>
      </div>

      <CashOutPanel
        open={cashOutOpen}
        credits={machine.state.credits}
        stats={machine.state.sessionStats}
        onClose={() => setCashOutOpen(false)}
        onPlayAgain={playAgain}
      />
    </>
  );
}
