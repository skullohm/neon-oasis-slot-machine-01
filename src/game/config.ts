/**
 * NEON OASIS — every tunable number lives here.
 * Rebalance the whole game from this one file.
 */

// ---------------------------------------------------------------------------
// Economy
// ---------------------------------------------------------------------------

export const STARTING_CREDITS = 2500;

/**
 * Every winning spin pays at least this multiple of the bet.
 * Applied AFTER the base formula. Set to 0 to disable the floor entirely.
 *
 * Be aware: at 2 this floor dominates the return. Two-of-a-kind hits ~42% of
 * spins and after flooring almost always pays exactly 2x bet, which is roughly
 * 80% of total RTP. Symbol values barely move the needle. Lowering this to 1.5
 * or 1 hands the paytable back its differentiation but drops RTP hard, so
 * retune SYMBOLS weights alongside it (rtp.ts will tell you where you landed).
 */
export const WIN_FLOOR_MULTIPLIER = 2;

/** Pay two matching symbols on the payline, not just three. */
export const ENABLE_TWO_OF_A_KIND = true;

/** Two-of-a-kind pays this share of the three-of-a-kind value, floored down. */
export const TWO_OF_A_KIND_SHARE = 0.25;

/**
 * 'any'      — reels 1+2, 2+3, or 1+3 all count as a pair.
 * 'adjacent' — only 1+2 or 2+3 count (classic left-to-right adjacency).
 *
 * 'adjacent' cuts the hit rate by roughly a third and pushes RTP well below
 * the 90% target with the current weights.
 */
export const TWO_OF_A_KIND_MODE: 'any' | 'adjacent' = 'any';

/** A win of at least this multiple of the bet triggers the layered fanfare. */
export const BIG_WIN_THRESHOLD = 10;

// ---------------------------------------------------------------------------
// Symbols
// ---------------------------------------------------------------------------

export type SymbolColor = 'cyan' | 'yellow' | 'purple' | 'pink';
export type GlyphId =
  | 'claw' | 'wing' | 'spark' | 'knot' | 'star4'
  | 'slash' | 'whale' | 'coin' | 'nodes';

export interface SymbolDef {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly weight: number;
  readonly color: SymbolColor;
  readonly glyph: GlyphId;
}

/**
 * Ordered high value to low. Weight is relative frequency on every reel.
 *
 * Weights were retuned from the original spec (3/5/7/9/10/12/14/18/20) because
 * that distribution produced 74-76% RTP, roughly 15 points under the 90-95%
 * target. Values and ordering are unchanged. See rtp.ts for the derivation.
 */
export const SYMBOLS: readonly SymbolDef[] = [
  { id: 'openclaw', label: 'OpenClaw', value: 200, weight:  3, color: 'cyan',   glyph: 'claw'  },
  { id: 'hermes',   label: 'Hermes',   value: 125, weight:  4, color: 'yellow', glyph: 'wing'  },
  { id: 'claude',   label: 'Claude',   value: 100, weight:  6, color: 'purple', glyph: 'spark' },
  { id: 'openai',   label: 'OpenAI',   value:  80, weight:  8, color: 'cyan',   glyph: 'knot'  },
  { id: 'gemini',   label: 'Gemini',   value:  70, weight: 10, color: 'pink',   glyph: 'star4' },
  { id: 'xai',      label: 'xAI',      value:  60, weight: 13, color: 'purple', glyph: 'slash' },
  { id: 'deepseek', label: 'DeepSeek', value:  50, weight: 18, color: 'cyan',   glyph: 'whale' },
  { id: 'token',    label: 'Token',    value:  20, weight: 27, color: 'yellow', glyph: 'coin'  },
  { id: 'agents',   label: 'Agents',   value:  10, weight: 38, color: 'pink',   glyph: 'nodes' },
] as const;

export const SYMBOL_COUNT = SYMBOLS.length;
export const TOTAL_WEIGHT = SYMBOLS.reduce((sum, s) => sum + s.weight, 0);

// ---------------------------------------------------------------------------
// Bet tiers
// ---------------------------------------------------------------------------

export interface BetTier {
  readonly bet: number;
  readonly multiplier: number;
}

export const BET_TIERS: readonly BetTier[] = [
  { bet:  50, multiplier:  3 },
  { bet: 100, multiplier:  5 },
  { bet: 500, multiplier: 10 },
] as const;

export const DEFAULT_BET = BET_TIERS[0].bet;

// ---------------------------------------------------------------------------
// Reel geometry — JS owns these, CSS reads them off custom properties
// ---------------------------------------------------------------------------

export const REEL_COUNT = 3;
export const ROWS = 3;
/** Index of the paying row within the 3 visible rows. */
export const PAYLINE_ROW = 1;

/** Times the 9-symbol cycle repeats down the strip. */
export const STRIP_REPEATS = 6;
/** Cycle the strip rests in, so there is always headroom above for the rebase. */
export const REST_CYCLE = 1;
/** Whole cycles of travel added on top of the rest position for each spin. */
export const JUMP_CYCLES = 3;

// ---------------------------------------------------------------------------
// Motion / timing (ms unless noted)
// ---------------------------------------------------------------------------

export const TIMING = {
  /** Delay between each reel starting. */
  reelStagger: 150,
  /** Base spin duration per reel, before jitter. */
  reelDuration: [1400, 1450, 1500] as const,
  /** Reel 3's duration when reels 1 and 2 matched. */
  anticipationDuration: 3400,
  /** Random +/- applied per reel per spin so the cadence never sounds metronomic. */
  reelJitter: 40,
  /** Fraction of the animation at which the strip first reaches its target. */
  contactAt: 0.86,
  contactAtSlow: 0.94,
  /** Pixel overshoot past the stop, then the damped rebound. */
  overshoot: 13,
  overshoot2: 4,

  /** Win sequence, offsets from the moment the last reel makes contact. */
  laserDelay: 120,
  laserSweep: 260,
  laserFlash: 90,
  marqueeFlash: 1200,
  badgePopDelay: 400,
  badgePop: 420,
  badgeStagger: 70,
  /** Beat after a losing spin before controls re-enable. */
  lossSettle: 200,
} as const;

export const AUTOPLAY_PERIOD_MS = 2500;
/** Never fire the next auto-spin sooner than this after the previous resolved. */
export const AUTOPLAY_MIN_GAP_MS = 400;

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

export const STORAGE_KEY = 'neon-oasis:v1';

// ---------------------------------------------------------------------------
// Audio
// ---------------------------------------------------------------------------

export const AUDIO = {
  masterGain: 0.22,
  /** Every voice is scheduled this far ahead of ctx.currentTime. */
  lookahead: 0.02,
  /** Max simultaneous voices before new ones are dropped. */
  voiceCap: 24,
  /** Fade applied by panic() so aborts never click. */
  panicRamp: 0.02,
} as const;
