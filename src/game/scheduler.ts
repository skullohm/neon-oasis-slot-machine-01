/**
 * One clock drives every timed cue in a spin.
 *
 * Not setTimeout chains: those duplicate the CSS timings in JS, drift under
 * load, and leave one cancellation surface per pending timer.
 *
 * Not animationend: that is authoritative for "the pixels stopped" but useless
 * as a control plane. The reel stop click has to fire at the contact frame
 * (~86% of the animation), not at the end. A click landing 200ms after the
 * reel visibly stops is the single most amateur-sounding detail in a slot
 * build. animationend is used only for DOM cleanup, never for logic.
 *
 * requestAnimationFrame is the primary driver, because it is the only clock
 * actually aligned with the frames the reels are drawn on. But rAF does not
 * merely throttle in a hidden tab, it stops dead. Left on rAF alone, a player
 * who starts a spin and switches tabs comes back to a frozen machine with the
 * bet already deducted and the reels stuck mid-flight, because not one cue
 * ever fired.
 *
 * So each pending cue is armed on both rAF and a timer, and whichever arrives
 * first drains the queue. Frames are used when there are frames; timers keep
 * the game honest when there are not. Both read performance.now(), which is
 * the same time origin rAF is handed, so the two paths cannot disagree about
 * what time it is.
 */

export interface Cue {
  /** ms from the start of the run. */
  at: number;
  fn: (elapsed: number) => void;
  /** Optional tag, useful when debugging a timeline. */
  label?: string;
}

export interface Scheduler {
  run(cues: Cue[]): void;
  cancel(): void;
  readonly busy: boolean;
}

export function createScheduler(): Scheduler {
  let raf = 0;
  let timer = 0;
  let queue: Cue[] = [];
  let t0 = 0;
  let live = false;

  const clearTimers = () => {
    if (raf) cancelAnimationFrame(raf);
    if (timer) clearTimeout(timer);
    raf = 0;
    timer = 0;
  };

  const drain = (now: number) => {
    if (!live) return;
    const elapsed = now - t0;
    while (queue.length && queue[0].at <= elapsed) {
      const cue = queue.shift()!;
      cue.fn(elapsed);
      if (!live) return; // a cue may have cancelled the run
    }
    if (!queue.length) {
      live = false;
      clearTimers();
      return;
    }
    arm();
  };

  function arm() {
    clearTimers();
    raf = requestAnimationFrame((now) => {
      raf = 0;
      drain(now);
    });
    const wait = Math.max(0, queue[0].at - (performance.now() - t0));
    timer = window.setTimeout(() => {
      timer = 0;
      drain(performance.now());
    }, wait);
  }

  return {
    run(cues: Cue[]) {
      this.cancel();
      queue = [...cues].sort((a, b) => a.at - b.at);
      if (!queue.length) return;
      live = true;
      t0 = performance.now();
      arm();
    },
    cancel() {
      live = false;
      clearTimers();
      queue = [];
    },
    get busy() {
      return live;
    },
  };
}
