import { TIMING } from './config';
import type { MotionProfile } from './motion';
import type { SpinParams } from './reelMath';
import type { Cue } from './scheduler';
import type { SpinResult } from './types';

export interface TimelineHandlers {
  onReelStart(reel: number, params: SpinParams): void;
  /** The strip has physically reached its stop. Fire the click here. */
  onReelContact(reel: number): void;
  /** The bounce has finished settling. */
  onReelSettled(reel: number): void;
  /** Reels 1 and 2 matched; the third reel is taking its time. */
  onAnticipationStart(durationMs: number): void;
  onAllSettled(): void;
  onWinBegin(): void;
  onCountUp(from: number, to: number, durationMs: number): void;
  onSpinEnd(totalMs: number): void;
}

export interface TimelineInput {
  result: SpinResult;
  spins: SpinParams[];
  profile: MotionProfile;
  creditsBefore: number;
}

export interface BuiltTimeline {
  cues: Cue[];
  /** Total run length, used to pace auto-play. */
  totalMs: number;
}

/**
 * Turn a decided result into a sorted cue list.
 *
 * The same code path builds both the full and the reduced timeline; only the
 * numbers in the profile differ, and zero-duration cues collapse on their own.
 */
export function buildTimeline(input: TimelineInput, h: TimelineHandlers): BuiltTimeline {
  const { result, spins, profile, creditsBefore } = input;
  const cues: Cue[] = [];

  let allSettledAt = 0;
  let secondSettledAt = 0;

  spins.forEach((params, reel) => {
    const startAt = reel * profile.stagger;
    const contactAt = startAt + params.contactMs;
    const settledAt = startAt + params.durationMs;

    cues.push({ at: startAt, label: `reel${reel}:start`, fn: () => h.onReelStart(reel, params) });
    cues.push({ at: contactAt, label: `reel${reel}:contact`, fn: () => h.onReelContact(reel) });
    cues.push({ at: settledAt, label: `reel${reel}:settled`, fn: () => h.onReelSettled(reel) });

    if (reel === 1) secondSettledAt = settledAt;
    allSettledAt = Math.max(allSettledAt, settledAt);
  });

  // The rising tone starts the instant reel 2 confirms the match and runs
  // until reel 3 makes contact, where it terminates into the click.
  if (result.anticipation && spins.length === 3) {
    const thirdContactAt = 2 * profile.stagger + spins[2].contactMs;
    const sweepMs = Math.max(0, thirdContactAt - secondSettledAt);
    if (sweepMs > 0) {
      cues.push({
        at: secondSettledAt,
        label: 'anticipation',
        fn: () => h.onAnticipationStart(sweepMs),
      });
    }
  }

  cues.push({ at: allSettledAt, label: 'allSettled', fn: () => h.onAllSettled() });

  let totalMs: number;

  if (result.payout > 0) {
    const laserAt = allSettledAt + profile.laserDelay;
    // The beams meet in the middle; everything else keys off that instant.
    const impactAt = laserAt + profile.laser;
    const countMs = profile.countMs(result.payout);

    cues.push({ at: laserAt, label: 'win:begin', fn: () => h.onWinBegin() });
    cues.push({
      at: impactAt,
      label: 'win:countup',
      fn: () => h.onCountUp(creditsBefore, creditsBefore + result.payout, countMs),
    });

    const tail = Math.max(countMs, profile.marqueeMs, profile.badgeDelay + profile.badgeMs);
    totalMs = impactAt + tail;
  } else {
    totalMs = allSettledAt + TIMING.lossSettle;
  }

  cues.push({ at: totalMs, label: 'spin:end', fn: () => h.onSpinEnd(totalMs) });

  return { cues, totalMs };
}
