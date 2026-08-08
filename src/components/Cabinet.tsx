import { PAYLINE_ROW, REEL_COUNT } from '../game/config';
import { STRIP_ORDER } from '../game/strips';
import type { useSlotMachine } from '../hooks/useSlotMachine';
import { BetSelector } from './BetSelector';
import { ControlPanel } from './ControlPanel';
import { CreditDisplay } from './CreditDisplay';
import { LaserSweep } from './LaserSweep';
import { Lever } from './Lever';
import { Marquee } from './Marquee';
import { Reel } from './Reel';
import { SymbolBadge } from './Symbol';

type Machine = ReturnType<typeof useSlotMachine>;

interface Props {
  machine: Machine;
  onCashOut: () => void;
}

export function Cabinet({ machine, onCashOut }: Props) {
  const { state, profile } = machine;
  const busy = state.status !== 'idle';
  const broke = state.credits < state.bet;
  const winning = state.win.active;

  const winningReels = new Set(state.win.cells.map(([reel]) => reel));

  return (
    <div className="cabinet-wrap">
      <div className="cabinet" data-winning={winning}>
        <div className="cabinet-shell">
          <Marquee flashing={winning && profile.flash} />

          <div className="screen">
            {/* The drums are decorative to assistive tech. Exposing them means
                162 badge labels in the accessibility tree, none of which say
                anything about the payline. The live region in App announces
                the actual result once per spin instead. */}
            <div
              className="reels"
              aria-hidden="true"
              data-anticipating={
                state.reels[REEL_COUNT - 1]?.phase === 'spinning' &&
                state.result?.anticipation === true
              }
            >
              {state.reels.map((reel, i) => {
                const isWinner = winning && winningReels.has(i);
                const symbol = state.result?.line[i];
                return (
                  <div className="reel-slot" key={i} data-winner={isWinner}>
                    <Reel
                      index={i}
                      order={STRIP_ORDER[i]}
                      stop={reel.stop}
                      spin={reel.spin}
                      phase={reel.phase}
                      profile={profile}
                      register={machine.registerReel}
                    />

                    {/* The winning badge pops forward as three stacked layers:
                        magenta shifted left, cyan shifted right, sharp on top.
                        That is the chromatic split, done with two extra
                        elements instead of a filter. */}
                    {isWinner && symbol && (
                      <div
                        className="win-pop"
                        data-color={symbol.color}
                        style={
                          {
                            '--pop-delay': `${i * profile.badgeStagger}ms`,
                          } as React.CSSProperties
                        }
                        aria-hidden="true"
                      >
                        <span className="win-pop-layer win-pop-layer--m">
                          <SymbolBadge symbol={symbol} emphasis />
                        </span>
                        <span className="win-pop-layer win-pop-layer--c">
                          <SymbolBadge symbol={symbol} emphasis />
                        </span>
                        <span className="win-pop-layer win-pop-layer--s">
                          <SymbolBadge symbol={symbol} emphasis />
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="payline" data-active={winning} aria-hidden="true" />
              <LaserSweep active={winning} sweepMs={profile.laser} />
            </div>

            <p className="payline-note" aria-hidden="true">
              Payline · centre row
            </p>
          </div>

          <CreditDisplay value={state.credits} register={machine.registerCounter} />

          <div className="win-banner" data-active={winning} aria-hidden="true">
            {state.win.big ? 'BIG WIN' : 'WIN'} +{state.win.payout.toLocaleString()}
          </div>

          <BetSelector
            bet={state.bet}
            credits={state.credits}
            locked={busy}
            onSelect={machine.setBet}
          />

          <button
            type="button"
            className="spin-btn"
            aria-disabled={busy || broke}
            disabled={busy || broke}
            onClick={() => machine.spin('manual')}
          >
            <span className="spin-btn-face">{broke && !busy ? 'No Credits' : 'Spin'}</span>
            <span className="spin-btn-hint">Space</span>
          </button>

          <ControlPanel
            autoPlay={state.autoPlay}
            spinning={busy}
            onCashOut={onCashOut}
            onToggleAuto={machine.toggleAutoPlay}
            onNewGame={machine.newGame}
          />
        </div>

        <div className="cabinet-base" aria-hidden="true">
          <span className="vent" />
          <span className="vent" />
          <span className="vent" />
        </div>
      </div>

      <Lever disabled={busy || broke} onPull={() => machine.spin('lever')} />

      <p className="sr-only">
        Slot machine. Three reels, one payline on the centre row. Row {PAYLINE_ROW + 1} pays.
      </p>
    </div>
  );
}
