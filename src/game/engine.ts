import {
  SYMBOLS,
  SYMBOL_COUNT,
  TOTAL_WEIGHT,
  BET_TIERS,
  REEL_COUNT,
  PAYLINE_ROW,
  WIN_FLOOR_MULTIPLIER,
  ENABLE_TWO_OF_A_KIND,
  TWO_OF_A_KIND_SHARE,
  TWO_OF_A_KIND_MODE,
  BIG_WIN_THRESHOLD,
} from './config';
import type { SymbolDef } from './config';
import { STRIP_ORDER, stripIndexOf } from './strips';
import type { Rng, SpinResult, WinInfo } from './types';

// ---------------------------------------------------------------------------
// Weighted selection
// ---------------------------------------------------------------------------

/** Cumulative weight boundaries, built once. */
const CUMULATIVE: number[] = (() => {
  const out: number[] = [];
  let running = 0;
  for (const s of SYMBOLS) {
    running += s.weight;
    out.push(running);
  }
  return out;
})();

/** Pick a symbol index according to SYMBOLS weights. */
export function pickSymbolIndex(rng: Rng): number {
  const roll = rng() * TOTAL_WEIGHT;
  for (let i = 0; i < SYMBOL_COUNT; i++) {
    if (roll < CUMULATIVE[i]) return i;
  }
  return SYMBOL_COUNT - 1; // unreachable except for float edge cases
}

/** Probability of a given symbol landing on any one reel's payline. */
export function symbolProbability(symbolIndex: number): number {
  return SYMBOLS[symbolIndex].weight / TOTAL_WEIGHT;
}

// ---------------------------------------------------------------------------
// Payout
// ---------------------------------------------------------------------------

export function multiplierForBet(bet: number): number {
  const tier = BET_TIERS.find((t) => t.bet === bet);
  if (!tier) throw new Error(`engine: no bet tier for ${bet}`);
  return tier.multiplier;
}

/**
 * The payout formula, exactly as specified:
 *
 *   raw    = symbolValue * tierMultiplier
 *   base   = 3 of a kind ? raw : floor(raw * TWO_OF_A_KIND_SHARE)
 *   payout = max(base, bet * WIN_FLOOR_MULTIPLIER)
 *
 * The floor exists because the raw formula produces losing wins at the high
 * tier: Agents at a 500 bet is 10 * 10 = 100, a 400 credit loss on a spin the
 * player just watched light up as a win.
 */
export function payoutFor(symbol: SymbolDef, matchCount: 2 | 3, bet: number): {
  base: number;
  payout: number;
  floored: boolean;
} {
  const raw = symbol.value * multiplierForBet(bet);
  const base = matchCount === 3 ? raw : Math.floor(raw * TWO_OF_A_KIND_SHARE);
  const floor = bet * WIN_FLOOR_MULTIPLIER;
  const payout = Math.max(base, floor);
  return { base, payout, floored: payout > base };
}

// ---------------------------------------------------------------------------
// Payline resolution
// ---------------------------------------------------------------------------

/** Reel pairs that count as a two-of-a-kind, by mode. */
const PAIRS: Record<typeof TWO_OF_A_KIND_MODE, readonly (readonly [number, number])[]> = {
  any: [[0, 1], [1, 2], [0, 2]],
  adjacent: [[0, 1], [1, 2]],
};

/**
 * Resolve one payline. Three-of-a-kind and two-of-a-kind are mutually
 * exclusive by definition (all three vs exactly two), so nothing double-pays.
 */
export function resolveLine(line: readonly SymbolDef[], bet: number): WinInfo | null {
  const [a, b, c] = line;

  if (a.id === b.id && b.id === c.id) {
    const { base, payout, floored } = payoutFor(a, 3, bet);
    return { symbol: a, matchCount: 3, reels: [0, 1, 2], base, payout, floored };
  }

  if (!ENABLE_TWO_OF_A_KIND) return null;

  for (const [i, j] of PAIRS[TWO_OF_A_KIND_MODE]) {
    if (line[i].id === line[j].id) {
      const { base, payout, floored } = payoutFor(line[i], 2, bet);
      return { symbol: line[i], matchCount: 2, reels: [i, j], base, payout, floored };
    }
  }

  return null;
}

export function isBigWin(payout: number, bet: number): boolean {
  return payout >= bet * BIG_WIN_THRESHOLD;
}

// ---------------------------------------------------------------------------
// Spin
// ---------------------------------------------------------------------------

/**
 * Produce the complete 3x3 result before anything is drawn. The animation is
 * theatre played out against a decision that has already been made.
 */
export function spin(bet: number, rng: Rng = Math.random): SpinResult {
  const stops: number[] = [];
  const grid: SymbolDef[][] = [];

  for (let reel = 0; reel < REEL_COUNT; reel++) {
    const symbolIndex = pickSymbolIndex(rng);
    const stop = stripIndexOf(reel, symbolIndex);
    const strip = STRIP_ORDER[reel];
    const above = strip[(stop - 1 + SYMBOL_COUNT) % SYMBOL_COUNT];
    const below = strip[(stop + 1) % SYMBOL_COUNT];

    stops.push(stop);
    grid.push([above, strip[stop], below]);
  }

  const line = grid.map((column) => column[PAYLINE_ROW]);
  const win = resolveLine(line, bet);

  return {
    stops,
    grid,
    line,
    win,
    // Anticipation keys off the PAYLINE only. Any other cell matching is noise
    // and firing on it would make the tension meaningless.
    anticipation: line[0].id === line[1].id,
    payout: win ? win.payout : 0,
  };
}

/**
 * Mulberry32. Small, fast, and seedable, so tests and the dev harness can
 * reproduce an exact spin.
 */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
