import {
  SYMBOL_COUNT,
  STRIP_REPEATS,
  REST_CYCLE,
  JUMP_CYCLES,
  ROWS,
  TIMING,
} from './config';
import type { MotionProfile } from './motion';

/**
 * Reel geometry.
 *
 * Offsets are expressed as a PERCENTAGE of the strip's own height, not in
 * pixels. A CSS `translate3d(0, -34.5%, 0)` on the strip resolves against the
 * strip's height, so the whole system is immune to the tile size changing at a
 * breakpoint or to a mid-spin resize. Pixels only appear for the overshoot,
 * which must be a fixed physical distance regardless of tile size, and CSS
 * `calc()` happily mixes the two inside a transform.
 */

/** Total tiles rendered per strip. */
export const TOTAL_TILES = STRIP_REPEATS * SYMBOL_COUNT; // 54

/** Tiles of travel added to every spin, on top of the distance to the target. */
const JUMP_TILES = JUMP_CYCLES * SYMBOL_COUNT; // 27

/**
 * Tiles scrolled from the top of the strip to the top edge of the 3-row window
 * when `stop` is showing on the payline.
 *
 * The window shows tiles [n, n+1, n+2] with n+1 on the payline, so the top tile
 * sits one above the stop.
 */
function restTiles(stop: number): number {
  return REST_CYCLE * SYMBOL_COUNT + stop - 1; // 8..16
}

/** Percentage translate for a given tile offset. Negative: the strip rides up. */
function toPercent(tiles: number): number {
  return -(tiles / TOTAL_TILES) * 100;
}

export interface SpinParams {
  /** Identifies the run these params belong to; stale ones are ignored. */
  runId: number;
  /** Starting translate, as a percentage string. */
  from: string;
  /** Resting translate, as a percentage string. */
  to: string;
  /** Overshoot distance in px, applied past the stop then damped. */
  bounce: number;
  bounce2: number;
  durationMs: number;
  /** Keyframe name and easing to run. */
  keyframes: 'reel-run' | 'reel-run-slow';
  easing: string;
  /** ms from animation start at which the strip first reaches the target. */
  contactMs: number;
  /** True when this reel is the drawn-out third reel. */
  anticipating: boolean;
}

/**
 * Deterministic jitter so a reel's cadence varies spin to spin without needing
 * Math.random inside a render path.
 */
function jitter(amount: number, rng: () => number): number {
  return amount === 0 ? 0 : Math.round((rng() * 2 - 1) * amount);
}

export function buildSpinParams(
  reel: number,
  prevStop: number,
  nextStop: number,
  profile: MotionProfile,
  runId: number,
  anticipating: boolean,
  rng: () => number = Math.random,
): SpinParams {
  const toTiles = restTiles(nextStop);
  const fromTiles = restTiles(prevStop) + JUMP_TILES;

  // fromTiles - toTiles is always a whole number of tiles and the strip is a
  // repeating 9-symbol cycle, so seating the strip at `from` before the run
  // starts shows exactly the same three symbols it showed at rest. The rebase
  // is invisible.
  //
  // Bounds: max fromTiles = 16 + 27 = 43; 43 + 3 visible rows = 46 < 54. The
  // window never runs off the end of the strip.

  const baseDuration = anticipating
    ? profile.anticipationDur
    : profile.reelDur[reel] ?? profile.reelDur[profile.reelDur.length - 1];
  const durationMs = Math.max(1, baseDuration + jitter(profile.jitter, rng));

  const contactFraction = anticipating ? TIMING.contactAtSlow : TIMING.contactAt;

  return {
    runId,
    from: `${toPercent(fromTiles).toFixed(4)}%`,
    to: `${toPercent(toTiles).toFixed(4)}%`,
    bounce: profile.bounce,
    bounce2: Math.round(profile.bounce * 0.3),
    durationMs,
    keyframes: anticipating ? 'reel-run-slow' : 'reel-run',
    easing: anticipating ? 'var(--ease-anticipate)' : 'var(--ease-run)',
    contactMs: Math.round(durationMs * contactFraction),
    anticipating,
  };
}

/** Resting transform for a stop, used when snapping after an abort. */
export function restTransform(stop: number): string {
  return `translate3d(0, ${toPercent(restTiles(stop)).toFixed(4)}%, 0)`;
}

/** Sanity: the visible window must always fit inside the rendered strip. */
if (import.meta.env?.DEV) {
  const maxTop = restTiles(SYMBOL_COUNT - 1) + JUMP_TILES;
  if (maxTop + ROWS > TOTAL_TILES) {
    throw new Error(
      `reelMath: strip too short. Need ${maxTop + ROWS} tiles, have ${TOTAL_TILES}. ` +
        `Raise STRIP_REPEATS or lower JUMP_CYCLES in config.ts.`,
    );
  }
}
