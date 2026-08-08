import { STARTING_CREDITS, DEFAULT_BET, PAYLINE_ROW, REEL_COUNT } from './config';
import type { SpinParams } from './reelMath';
import type { SpinResult } from './types';

export type Status = 'idle' | 'spinning' | 'resolving' | 'paying';
export type ReelPhase = 'idle' | 'spinning' | 'settling';
export type AutoStopReason = 'manual' | 'funds' | 'reset';

export interface ReelState {
  stop: number;
  phase: ReelPhase;
  spin: SpinParams | null;
}

export interface SessionStats {
  spins: number;
  wins: number;
  biggestWin: number;
  netChange: number;
}

export interface WinState {
  active: boolean;
  payout: number;
  /** [reel, row] pairs to highlight. */
  cells: [number, number][];
  big: boolean;
}

export interface GameState {
  status: Status;
  runId: number;
  credits: number;
  bet: number;
  reels: ReelState[];
  result: SpinResult | null;
  win: WinState;
  lastWin: number;
  autoPlay: boolean;
  autoStopReason: AutoStopReason | null;
  reduced: boolean;
  sessionStats: SessionStats;
}

export const emptyStats = (): SessionStats => ({
  spins: 0,
  wins: 0,
  biggestWin: 0,
  netChange: 0,
});

const idleReel = (stop: number): ReelState => ({ stop, phase: 'idle', spin: null });

export const noWin = (): WinState => ({ active: false, payout: 0, cells: [], big: false });

export function initialState(): GameState {
  return {
    status: 'idle',
    runId: 0,
    credits: STARTING_CREDITS,
    bet: DEFAULT_BET,
    // Staggered opening stops so the machine does not boot showing a free win.
    reels: [idleReel(0), idleReel(3), idleReel(6)],
    result: null,
    win: noWin(),
    lastWin: 0,
    autoPlay: false,
    autoStopReason: null,
    reduced: false,
    sessionStats: emptyStats(),
  };
}

/**
 * The single definition of "may a spin start right now".
 *
 * The spacebar handler, the lever, and the auto-play timer all consult this
 * one predicate, and SPIN_START re-checks it, so no two callers can ever hold
 * different opinions about whether a spin is legal.
 */
export function canSpin(state: GameState): boolean {
  return state.status === 'idle' && state.credits >= state.bet;
}

export function canAfford(state: GameState, bet: number): boolean {
  return state.credits >= bet;
}

export type Action =
  | { type: 'HYDRATE'; credits: number; sessionStats: SessionStats }
  | { type: 'SPIN_START'; runId: number; result: SpinResult; spins: SpinParams[] }
  | { type: 'REEL_CONTACT'; runId: number; reel: number }
  | { type: 'REEL_SETTLED'; runId: number; reel: number }
  | { type: 'ALL_SETTLED'; runId: number }
  | { type: 'WIN_BEGIN'; runId: number }
  | { type: 'PAYOUT_COMMIT'; runId: number }
  | { type: 'SPIN_END'; runId: number }
  | { type: 'ABORT' }
  | { type: 'SET_BET'; bet: number }
  | { type: 'AUTOPLAY_ON' }
  | { type: 'AUTOPLAY_OFF'; reason: AutoStopReason }
  | { type: 'NEW_GAME' }
  | { type: 'SET_REDUCED'; reduced: boolean };

/**
 * Actions carrying a runId are dropped once that run has been superseded.
 * SPIN_START is exempt: it is the action that establishes the new runId.
 */
function isStale(state: GameState, action: Action): boolean {
  if (action.type === 'SPIN_START') return false;
  return 'runId' in action && action.runId !== state.runId;
}

export function reducer(state: GameState, action: Action): GameState {
  if (isStale(state, action)) return state;

  switch (action.type) {
    case 'HYDRATE':
      return { ...state, credits: action.credits, sessionStats: action.sessionStats };

    case 'SPIN_START': {
      if (!canSpin(state)) return state;
      return {
        ...state,
        status: 'spinning',
        runId: action.runId,
        // Deducted synchronously so every downstream affordability check reads
        // post-bet credits.
        credits: state.credits - state.bet,
        result: action.result,
        win: noWin(),
        lastWin: 0,
        autoStopReason: null,
        reels: state.reels.map((_, i) => ({
          stop: action.result.stops[i],
          phase: 'spinning' as const,
          spin: action.spins[i],
        })),
        sessionStats: {
          ...state.sessionStats,
          spins: state.sessionStats.spins + 1,
          netChange: state.sessionStats.netChange - state.bet,
        },
      };
    }

    case 'REEL_CONTACT':
      return {
        ...state,
        reels: state.reels.map((reel, i) =>
          i === action.reel ? { ...reel, phase: 'settling' } : reel,
        ),
      };

    case 'REEL_SETTLED':
      return {
        ...state,
        reels: state.reels.map((reel, i) =>
          i === action.reel ? { ...reel, phase: 'idle', spin: null } : reel,
        ),
      };

    case 'ALL_SETTLED':
      return { ...state, status: 'resolving' };

    case 'WIN_BEGIN': {
      const result = state.result;
      if (!result?.win) return state;
      return {
        ...state,
        status: 'paying',
        win: {
          active: true,
          payout: result.win.payout,
          cells: result.win.reels.map((reel) => [reel, PAYLINE_ROW] as [number, number]),
          big: result.win.payout >= state.bet * 10,
        },
      };
    }

    case 'PAYOUT_COMMIT': {
      const payout = state.result?.payout ?? 0;
      if (payout <= 0) return state;
      return {
        ...state,
        credits: state.credits + payout,
        lastWin: payout,
        sessionStats: {
          ...state.sessionStats,
          wins: state.sessionStats.wins + 1,
          biggestWin: Math.max(state.sessionStats.biggestWin, payout),
          netChange: state.sessionStats.netChange + payout,
        },
      };
    }

    case 'SPIN_END': {
      const stoppedForFunds = state.autoPlay && state.credits < state.bet;
      return {
        ...state,
        status: 'idle',
        win: { ...state.win, active: false },
        autoPlay: stoppedForFunds ? false : state.autoPlay,
        autoStopReason: stoppedForFunds ? 'funds' : state.autoStopReason,
        reels: state.reels.map((reel) => ({ ...reel, phase: 'idle', spin: null })),
      };
    }

    case 'ABORT':
      // Bumping runId here invalidates every cue still holding the old one.
      return {
        ...state,
        status: 'idle',
        runId: state.runId + 1,
        win: noWin(),
        reels: state.reels.map((reel) => ({ ...reel, phase: 'idle', spin: null })),
      };

    case 'SET_BET':
      if (state.status !== 'idle' || !canAfford(state, action.bet)) return state;
      return { ...state, bet: action.bet };

    case 'AUTOPLAY_ON':
      if (!canAfford(state, state.bet)) return state;
      return { ...state, autoPlay: true, autoStopReason: null };

    case 'AUTOPLAY_OFF':
      return { ...state, autoPlay: false, autoStopReason: action.reason };

    case 'NEW_GAME':
      return {
        ...initialState(),
        runId: state.runId + 1,
        bet: DEFAULT_BET,
        reduced: state.reduced,
        reels: state.reels.map((reel) => ({ ...reel, phase: 'idle', spin: null })),
      };

    case 'SET_REDUCED':
      return { ...state, reduced: action.reduced };

    default:
      return state;
  }
}

/** Guard used by the dev harness and tests. */
export const REEL_INDICES = Array.from({ length: REEL_COUNT }, (_, i) => i);
