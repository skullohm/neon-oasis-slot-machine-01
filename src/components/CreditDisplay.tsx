import { useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import type { CounterApi } from '../hooks/useSlotMachine';

const DIGITS = 6; // 999,999 ceiling. Grouped 3 + 3 around a fixed comma.

interface Props {
  value: number;
  register: (api: CounterApi | null) => void;
}

/**
 * Credits, with a count-up that cannot shift the layout.
 *
 * font-variant-numeric: tabular-nums alone is not enough. Orbitron's tnum
 * coverage in the Google build is not guaranteed, and a 4-to-5 digit
 * transition reflows regardless of glyph widths.
 *
 * So: a constant number of digit slots, each with an explicit width, spaced by
 * flex gap rather than letter-spacing, with a fixed comma between the groups.
 * Leading zeros are dimmed rather than removed, which is how a real cabinet
 * display reads anyway. The digit count never changes, so there is nothing to
 * reflow.
 */
export function CreditDisplay({ value, register }: Props) {
  const cells = useRef<(HTMLSpanElement | null)[]>([]);
  const commaRef = useRef<HTMLSpanElement | null>(null);
  const rafRef = useRef(0);
  const guardRef = useRef(0);
  const animating = useRef(false);
  const apiRef = useRef<CounterApi | null>(null);

  const paint = useCallback((n: number) => {
    const text = String(Math.max(0, Math.round(n))).padStart(DIGITS, '0');
    const firstSignificant = text.search(/[1-9]/);
    const padUpTo = firstSignificant === -1 ? DIGITS - 1 : firstSignificant;

    for (let i = 0; i < DIGITS; i++) {
      const el = cells.current[i];
      if (!el) continue;
      const char = text[i];
      const node = el.firstChild as Text | null;
      if (node && node.data !== char) {
        node.data = char;
        // Restart the roll on this digit only.
        el.classList.remove('roll');
        void el.offsetWidth;
        el.classList.add('roll');
      }
      el.classList.toggle('pad', i < padUpTo);
    }
    // The comma dims with the thousands group so "500" does not read as ",500".
    commaRef.current?.classList.toggle('pad', padUpTo >= 3);
  }, []);

  const halt = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    clearTimeout(guardRef.current);
    rafRef.current = 0;
    guardRef.current = 0;
    animating.current = false;
  }, []);

  useImperativeHandle(
    apiRef,
    (): CounterApi => ({
      countTo(from, to, ms) {
        halt();
        animating.current = true;
        const t0 = performance.now();

        const finish = () => {
          halt();
          paint(to);
        };

        const step = (now: number) => {
          const p = Math.min(1, (now - t0) / Math.max(1, ms));
          if (p >= 1) {
            finish();
            return;
          }
          paint(from + (to - from) * (1 - Math.pow(1 - p, 3)));
          rafRef.current = requestAnimationFrame(step);
        };

        // rAF stops entirely in a hidden tab, so the roll-up would stall
        // partway and, worse, leave `animating` latched true, which suppresses
        // the authoritative sync below and desyncs the display from state for
        // good. The guard timer always lands the final value.
        guardRef.current = window.setTimeout(finish, ms + 80);
        rafRef.current = requestAnimationFrame(step);
      },
      stop: halt,
    }),
    [halt, paint],
  );

  useEffect(() => {
    register(apiRef.current);
    return () => register(null);
  }, [register]);

  // Authoritative sync. Skipped mid-count so the committed payout does not
  // snap the display to its final value while the ticks are still running.
  useEffect(() => {
    if (!animating.current) paint(value);
  }, [value, paint]);

  useEffect(() => halt, [halt]);

  const digit = (i: number) => (
    <span key={i} className="digit" ref={(el) => { cells.current[i] = el; }}>
      0
    </span>
  );

  return (
    <div className="credit-display">
      <span className="credit-label">Credits</span>
      <div className="credit-value" role="status" aria-live="off">
        <span className="credit-currency" aria-hidden="true">$</span>
        <span className="credit-digits" aria-hidden="true">
          {[0, 1, 2].map(digit)}
          <span className="comma" ref={commaRef}>,</span>
          {[3, 4, 5].map(digit)}
        </span>
        <span className="sr-only">{value.toLocaleString()} credits</span>
      </div>
    </div>
  );
}
