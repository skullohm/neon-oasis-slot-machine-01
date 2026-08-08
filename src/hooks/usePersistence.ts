import { useEffect, useRef } from 'react';
import { STORAGE_KEY, STARTING_CREDITS } from '../game/config';
import type { SessionStats } from '../game/reducer';
import { emptyStats } from '../game/reducer';

interface Saved {
  credits: number;
  sessionStats: SessionStats;
  muted: boolean;
}

const isStats = (v: unknown): v is SessionStats => {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Record<string, unknown>;
  return (
    typeof s.spins === 'number' &&
    typeof s.wins === 'number' &&
    typeof s.biggestWin === 'number' &&
    typeof s.netChange === 'number'
  );
};

export function loadSaved(): Saved | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const p = parsed as Record<string, unknown>;
    if (typeof p.credits !== 'number' || !Number.isFinite(p.credits)) return null;
    return {
      credits: Math.max(0, Math.floor(p.credits)),
      sessionStats: isStats(p.sessionStats) ? p.sessionStats : emptyStats(),
      muted: typeof p.muted === 'boolean' ? p.muted : true,
    };
  } catch {
    return null;
  }
}

/** Write credits, stats, and the sound preference back on every change. */
export function usePersistence(credits: number, sessionStats: SessionStats, muted: boolean) {
  const skipFirst = useRef(true);

  useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false;
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ credits, sessionStats, muted }));
    } catch {
      // Private browsing or a full quota. Losing persistence is not worth a crash.
    }
  }, [credits, sessionStats, muted]);
}

export const DEFAULT_CREDITS = STARTING_CREDITS;
