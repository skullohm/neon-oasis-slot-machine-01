import { useEffect, useRef } from 'react';
import type { SessionStats } from '../game/reducer';

interface Props {
  open: boolean;
  credits: number;
  stats: SessionStats;
  onClose: () => void;
  onPlayAgain: () => void;
}

export function CashOutPanel({ open, credits, stats, onClose, onPlayAgain }: Props) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      // Keep focus inside the dialog.
      const focusable = panelRef.current?.querySelectorAll<HTMLElement>('button');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const net = stats.netChange;
  const hitRate = stats.spins ? Math.round((stats.wins / stats.spins) * 100) : 0;

  return (
    <div className="cashout-scrim" onClick={onClose}>
      <div
        className="cashout"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cashout-title"
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="cashout-title" className="cashout-title">Cash Out</h2>

        <dl className="cashout-stats">
          <Row label="Spins" value={stats.spins.toLocaleString()} />
          <Row label="Wins" value={`${stats.wins.toLocaleString()} · ${hitRate}%`} />
          <Row label="Biggest win" value={stats.biggestWin.toLocaleString()} tone="yellow" />
          <Row
            label="Net change"
            value={`${net >= 0 ? '+' : '−'}${Math.abs(net).toLocaleString()}`}
            tone={net >= 0 ? 'cyan' : 'pink'}
          />
          <Row label="Credits" value={credits.toLocaleString()} tone="yellow" big />
        </dl>

        <div className="cashout-actions">
          <button type="button" className="ctl-btn" data-color="cyan" ref={closeRef} onClick={onClose}>
            Keep Playing
          </button>
          <button type="button" className="ctl-btn" data-color="pink" onClick={onPlayAgain}>
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  tone,
  big,
}: {
  label: string;
  value: string;
  tone?: 'cyan' | 'pink' | 'yellow';
  big?: boolean;
}) {
  return (
    <div className="cashout-row" data-big={big ? 'true' : undefined}>
      <dt>{label}</dt>
      <dd data-color={tone}>{value}</dd>
    </div>
  );
}
