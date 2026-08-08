import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AUTOPLAY_MIN_GAP_MS, AUTOPLAY_PERIOD_MS, REEL_COUNT } from '../game/config';
import { spin as engineSpin } from '../game/engine';
import { profileFor } from '../game/motion';
import { buildSpinParams } from '../game/reelMath';
import { canSpin, initialState, reducer } from '../game/reducer';
import type { GameState } from '../game/reducer';
import { createScheduler } from '../game/scheduler';
import { buildTimeline } from '../game/timeline';
import { createSynth } from '../audio/synth';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';
import { loadSaved, usePersistence } from './usePersistence';

/** Imperative surface each <Reel> registers so an abort can snap it home. */
export interface ReelApi {
  snap(stop: number): void;
}

/** Imperative surface <CreditDisplay> registers for the count-up. */
export interface CounterApi {
  countTo(from: number, to: number, ms: number): void;
  stop(): void;
}

export type SpinSource = 'manual' | 'auto' | 'lever' | 'key';

export function useSlotMachine() {
  const systemReduced = usePrefersReducedMotion();
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const [muted, setMutedState] = useState(true);
  const [announcement, setAnnouncement] = useState('');
  const [soundPrompt, setSoundPrompt] = useState(true);

  // --- refs: none of these ever cause a render ----------------------------
  const stateRef = useRef(state);
  const runIdRef = useRef(state.runId);
  const schedulerRef = useRef(createScheduler());
  const synthRef = useRef<ReturnType<typeof createSynth> | null>(null);
  const autoRef = useRef(0);
  const reelApis = useRef<(ReelApi | null)[]>(Array(REEL_COUNT).fill(null));
  const counterRef = useRef<CounterApi | null>(null);

  useLayoutEffect(() => {
    stateRef.current = state;
  });

  if (synthRef.current === null) synthRef.current = createSynth();
  const synth = synthRef.current;

  const profile = useMemo(() => profileFor(state.reduced), [state.reduced]);

  // --- boot ---------------------------------------------------------------
  useEffect(() => {
    const saved = loadSaved();
    if (saved) {
      dispatch({ type: 'HYDRATE', credits: saved.credits, sessionStats: saved.sessionStats });
      setMutedState(saved.muted);
      if (!saved.muted) setSoundPrompt(false);
    }
  }, []);

  useEffect(() => {
    dispatch({ type: 'SET_REDUCED', reduced: systemReduced });
    document.documentElement.dataset.motion = systemReduced ? 'reduced' : 'full';
  }, [systemReduced]);

  usePersistence(state.credits, state.sessionStats, muted);

  // The AudioContext starts suspended. Resume it on the first gesture of any
  // kind, once, or the first spin's entire sound design is swallowed.
  useEffect(() => {
    const unlock = () => synth.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [synth]);

  // --- registration -------------------------------------------------------
  const registerReel = useCallback((index: number, api: ReelApi | null) => {
    reelApis.current[index] = api;
  }, []);

  const registerCounter = useCallback((api: CounterApi | null) => {
    counterRef.current = api;
  }, []);

  // --- cancellation -------------------------------------------------------
  const clearAutoTimer = useCallback(() => {
    if (autoRef.current) clearTimeout(autoRef.current);
    autoRef.current = 0;
  }, []);

  /**
   * One teardown path, called from unmount, new game, and any interruption.
   * Bumps runId so every cue closure and every queued action still holding the
   * old id becomes inert, then physically restores the DOM.
   */
  const abortRun = useCallback(() => {
    runIdRef.current = stateRef.current.runId + 1;
    schedulerRef.current.cancel();
    clearAutoTimer();
    synth.panic();
    counterRef.current?.stop();
    stateRef.current.reels.forEach((reel, i) => reelApis.current[i]?.snap(reel.stop));
    dispatch({ type: 'ABORT' });
  }, [clearAutoTimer, synth]);

  useEffect(() => {
    const scheduler = schedulerRef.current;
    return () => {
      scheduler.cancel();
      if (autoRef.current) clearTimeout(autoRef.current);
      synth.dispose();
    };
  }, [synth]);

  // --- auto-play ----------------------------------------------------------
  const beginSpinRef = useRef<(source: SpinSource) => void>(() => {});

  /**
   * A self-rearming chain, never setInterval. An interval keeps firing during
   * a 3.7s anticipation spin, drifts against the animation clock, and leaves a
   * queued tick behind when it is switched off. Invariant: clearTimeout before
   * every setTimeout, so at most one timer exists at any moment.
   */
  const armAutoplay = useCallback(
    (spinMs: number, creditsAfter: number) => {
      clearAutoTimer();
      const s = stateRef.current;
      if (!s.autoPlay) return;
      if (creditsAfter < s.bet) return; // SPIN_END already flipped autoPlay off

      const delay = Math.max(AUTOPLAY_MIN_GAP_MS, AUTOPLAY_PERIOD_MS - spinMs);
      const armedRun = runIdRef.current;

      autoRef.current = window.setTimeout(() => {
        autoRef.current = 0;
        if (armedRun !== runIdRef.current) return;
        const now = stateRef.current;
        if (!now.autoPlay) return;
        if (now.credits < now.bet) {
          dispatch({ type: 'AUTOPLAY_OFF', reason: 'funds' });
          return;
        }
        if (now.status !== 'idle') {
          armAutoplay(0, now.credits); // still busy: re-arm, never fire into a spin
          return;
        }
        beginSpinRef.current('auto');
      }, delay);
    },
    [clearAutoTimer],
  );

  // --- the spin -----------------------------------------------------------
  const beginSpin = useCallback(
    (source: SpinSource) => {
      const s: GameState = stateRef.current;

      if (!canSpin(s)) {
        if (s.status === 'idle' && s.credits < s.bet) {
          synth.denied();
          if (s.autoPlay) dispatch({ type: 'AUTOPLAY_OFF', reason: 'funds' });
        }
        return;
      }

      clearAutoTimer();
      synth.unlock();

      const runId = s.runId + 1;
      runIdRef.current = runId;

      // Decided in full before a single pixel moves.
      const result = engineSpin(s.bet);
      const activeProfile = profileFor(s.reduced);

      const spins = result.stops.map((stop, i) =>
        buildSpinParams(
          i,
          s.reels[i].stop,
          stop,
          activeProfile,
          runId,
          i === REEL_COUNT - 1 && result.anticipation,
        ),
      );

      const allSettledMs = Math.max(
        ...spins.map((p, i) => i * activeProfile.stagger + p.durationMs),
      );

      dispatch({ type: 'SPIN_START', runId, result, spins });

      const guard = <A extends unknown[]>(fn: (...args: A) => void) => (...args: A) => {
        if (runIdRef.current !== runId) return;
        fn(...args);
      };

      const creditsAfterBet = s.credits - s.bet;

      const { cues } = buildTimeline(
        { result, spins, profile: activeProfile, creditsBefore: creditsAfterBet },
        {
          onReelStart: guard((reel) => {
            if (reel === 0 && !activeProfile.crossfade) synth.whirStart(allSettledMs);
          }),
          onReelContact: guard((reel) => {
            dispatch({ type: 'REEL_CONTACT', runId, reel });
            synth.click(reel);
            if (reel === REEL_COUNT - 1) synth.whirStop();
          }),
          onReelSettled: guard((reel) => dispatch({ type: 'REEL_SETTLED', runId, reel })),
          onAnticipationStart: guard((ms) => synth.sweep(ms)),
          onAllSettled: guard(() => dispatch({ type: 'ALL_SETTLED', runId })),
          onWinBegin: guard(() => {
            dispatch({ type: 'WIN_BEGIN', runId });
            synth.win(result.payout, s.bet, activeProfile.countMs(result.payout));
          }),
          onCountUp: guard((from, to, ms) => {
            counterRef.current?.countTo(from, to, ms);
            dispatch({ type: 'PAYOUT_COMMIT', runId });
          }),
          onSpinEnd: guard((totalMs) => {
            dispatch({ type: 'SPIN_END', runId });
            setAnnouncement(describe(result, s.bet));
            armAutoplay(totalMs, creditsAfterBet + result.payout);
          }),
        },
      );

      schedulerRef.current.run(cues);
      void source;
    },
    [armAutoplay, clearAutoTimer, synth],
  );

  beginSpinRef.current = beginSpin;

  // --- player actions -----------------------------------------------------
  const setBet = useCallback(
    (bet: number) => {
      const s = stateRef.current;
      if (s.status !== 'idle') return;
      if (s.credits < bet) {
        synth.denied();
        return;
      }
      synth.blip();
      dispatch({ type: 'SET_BET', bet });
    },
    [synth],
  );

  const toggleAutoPlay = useCallback(() => {
    const s = stateRef.current;
    synth.blip();
    if (s.autoPlay) {
      clearAutoTimer();
      dispatch({ type: 'AUTOPLAY_OFF', reason: 'manual' });
      return;
    }
    if (s.credits < s.bet) {
      synth.denied();
      return;
    }
    dispatch({ type: 'AUTOPLAY_ON' });
    if (s.status === 'idle') beginSpinRef.current('auto');
    else armAutoplay(0, s.credits);
  }, [armAutoplay, clearAutoTimer, synth]);

  const newGame = useCallback(() => {
    abortRun();
    runIdRef.current = stateRef.current.runId + 1;
    dispatch({ type: 'NEW_GAME' });
    setAnnouncement('New game. Credits reset to 2,500.');
    synth.blip();
  }, [abortRun, synth]);

  const setMuted = useCallback(
    (next: boolean) => {
      setMutedState(next);
      setSoundPrompt(false);
      synth.setMuted(next);
      if (!next) synth.blip();
    },
    [synth],
  );

  useEffect(() => {
    synth.setMuted(muted);
  }, [muted, synth]);

  const dismissSoundPrompt = useCallback(() => setSoundPrompt(false), []);

  return {
    state,
    profile,
    muted,
    soundPrompt,
    announcement,
    spin: beginSpin,
    setBet,
    toggleAutoPlay,
    newGame,
    setMuted,
    dismissSoundPrompt,
    registerReel,
    registerCounter,
    synth,
  };
}

function describe(result: ReturnType<typeof engineSpin>, bet: number): string {
  const line = result.line.map((s) => s.label).join(', ');
  if (!result.win) return `${line}. No win. Bet ${bet}.`;
  const kind = result.win.matchCount === 3 ? 'Three' : 'Two';
  return `${line}. ${kind} ${result.win.symbol.label}. Won ${result.win.payout.toLocaleString()} credits.`;
}
