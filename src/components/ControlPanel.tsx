import { useEffect, useRef, useState } from 'react';

interface Props {
  autoPlay: boolean;
  spinning: boolean;
  onCashOut: () => void;
  onToggleAuto: () => void;
  onNewGame: () => void;
}

/**
 * The lower button row. NEW GAME arms a confirm step first, because wiping a
 * session by mis-clicking is the one irreversible thing on this cabinet.
 */
export function ControlPanel({ autoPlay, spinning, onCashOut, onToggleAuto, onNewGame }: Props) {
  const [confirming, setConfirming] = useState(false);
  const timer = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  const armConfirm = () => {
    if (confirming) {
      clearTimeout(timer.current);
      setConfirming(false);
      onNewGame();
      return;
    }
    setConfirming(true);
    timer.current = window.setTimeout(() => setConfirming(false), 4000);
  };

  return (
    <div className="control-row">
      <button type="button" className="ctl-btn" data-color="pink" onClick={onCashOut}>
        Cash<span className="ctl-break"> </span>Out
      </button>

      <button
        type="button"
        className="ctl-btn"
        data-color="cyan"
        data-active={autoPlay}
        aria-pressed={autoPlay}
        onClick={onToggleAuto}
      >
        {autoPlay ? 'Stop' : 'Auto'}
      </button>

      <button
        type="button"
        className="ctl-btn"
        data-color="yellow"
        data-armed={confirming}
        aria-disabled={spinning}
        disabled={spinning}
        onClick={armConfirm}
      >
        {confirming ? 'Sure?' : 'New Game'}
      </button>

      <button
        type="button"
        className="ctl-btn ctl-btn--dim"
        data-color="purple"
        aria-disabled="true"
        disabled
        title="Coming soon"
      >
        Jackpot<span className="ctl-break"> </span>Run
        <span className="ctl-tooltip" role="tooltip">Coming soon</span>
      </button>
    </div>
  );
}
