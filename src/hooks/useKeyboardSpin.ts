import { useEffect } from 'react';

const INTERACTIVE = 'button, a[href], input, select, textarea, [role="button"], [tabindex]';

/**
 * Spacebar spins. If focus is already sitting on a control, the browser's own
 * Space activation wins and this stays out of the way, so Tab-and-Space play
 * never fires two actions from one press.
 */
export function useKeyboardSpin(onSpin: () => void) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.(INTERACTIVE)) return;
      e.preventDefault(); // stop the page scrolling
      onSpin();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSpin]);
}
