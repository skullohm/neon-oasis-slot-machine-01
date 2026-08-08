import { TIMING } from './config';

/**
 * Motion is shipped as a profile object, never as a boolean.
 *
 * Components read numbers from the profile; they never ask "am I in reduced
 * motion". buildTimeline() runs the same code path for both profiles and
 * zero-duration cues simply collapse. That keeps the reduced-motion branch to
 * a single structural `if` in <Reel> plus one CSS override block, instead of a
 * check scattered through every component.
 */
export interface MotionProfile {
  stagger: number;
  reelDur: readonly number[];
  anticipationDur: number;
  jitter: number;
  bounce: number;
  /** True: skip the spin entirely and cross-fade to the result. */
  crossfade: boolean;
  crossfadeMs: number;
  laser: number;
  laserDelay: number;
  marqueeMs: number;
  badgeMs: number;
  badgeStagger: number;
  badgeDelay: number;
  countMs: (payout: number) => number;
  parallax: boolean;
  flash: boolean;
}

export const FULL: MotionProfile = {
  stagger: TIMING.reelStagger,
  reelDur: TIMING.reelDuration,
  anticipationDur: TIMING.anticipationDuration,
  jitter: TIMING.reelJitter,
  bounce: TIMING.overshoot,
  crossfade: false,
  crossfadeMs: 0,
  laser: TIMING.laserSweep,
  laserDelay: TIMING.laserDelay,
  marqueeMs: TIMING.marqueeFlash,
  badgeMs: TIMING.badgePop,
  badgeStagger: TIMING.badgeStagger,
  badgeDelay: TIMING.badgePopDelay,
  countMs: (payout) => Math.min(1800, Math.max(600, payout * 12)),
  parallax: true,
  flash: true,
};

/**
 * Reduced motion is not reduced sound. The anticipation delay survives at
 * 600ms with its audio sweep intact, so a player who cannot tolerate the
 * flashing still gets the tell that makes the game worth playing.
 */
export const REDUCED: MotionProfile = {
  stagger: 0,
  reelDur: [220, 220, 220],
  anticipationDur: 600,
  jitter: 0,
  bounce: 0,
  crossfade: true,
  crossfadeMs: 200,
  laser: 0,
  laserDelay: 0,
  marqueeMs: 0,
  badgeMs: 0,
  badgeStagger: 0,
  badgeDelay: 0,
  countMs: () => 400,
  parallax: false,
  flash: false,
};

export const profileFor = (reduced: boolean): MotionProfile => (reduced ? REDUCED : FULL);
