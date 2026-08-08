import { useCallback, useEffect, useRef } from 'react';

const TRAVEL = 118;      // px of throw
const TRIGGER = 0.6;     // fraction of travel that commits the pull
const RUBBER = 0.28;     // resistance past full travel

/**
 * Drag the lever down, release, spin.
 *
 * The handle transform is written straight to the DOM through a ref during the
 * drag. Routing 60 pointer moves a second through React state would re-render
 * the whole cabinet for a decoration.
 */
export function useLever(onPull: () => void, disabled: boolean) {
  const handleRef = useRef<HTMLDivElement | null>(null);
  const dragging = useRef(false);
  const startY = useRef(0);
  const pulled = useRef(0);

  const paint = useCallback((y: number) => {
    const el = handleRef.current;
    if (el) el.style.setProperty('--pull', `${y}px`);
  }, []);

  const release = useCallback(() => {
    if (!dragging.current) return;
    dragging.current = false;
    const committed = pulled.current >= TRAVEL * TRIGGER;
    pulled.current = 0;

    const el = handleRef.current;
    if (el) {
      el.classList.add('snap');
      el.style.setProperty('--pull', '0px');
      window.setTimeout(() => el.classList.remove('snap'), 520);
    }
    if (committed) onPull();
  }, [onPull]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled) return;
      dragging.current = true;
      startY.current = e.clientY;
      pulled.current = 0;
      handleRef.current?.classList.remove('snap');
      // Capture so a drag that wanders off the handle still tracks.
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [disabled],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragging.current) return;
      const raw = Math.max(0, e.clientY - startY.current);
      // Rubber band past the stop rather than letting it run off the cabinet.
      const y = raw <= TRAVEL ? raw : TRAVEL + (raw - TRAVEL) * RUBBER;
      pulled.current = raw;
      paint(y);
    },
    [paint],
  );

  useEffect(() => {
    if (!disabled) return;
    dragging.current = false;
    paint(0);
  }, [disabled, paint]);

  return {
    handleRef,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: release,
      onPointerCancel: release,
    },
  };
}
