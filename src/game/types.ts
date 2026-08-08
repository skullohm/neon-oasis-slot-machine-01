import type { SymbolDef } from './config';

/** Index into SYMBOLS. */
export type SymbolIndex = number;

/** Index into a reel's 9-position strip. */
export type StripIndex = number;

export type Rng = () => number;

/** A single winning line result. Null payout means the spin lost. */
export interface WinInfo {
  /** The matched symbol. */
  symbol: SymbolDef;
  /** 2 or 3. */
  matchCount: 2 | 3;
  /** Which reels carried the match, in order. */
  reels: number[];
  /** Payout before the floor was applied, for display and debugging. */
  base: number;
  /** Final credits awarded. */
  payout: number;
  /** True when the floor rule raised the payout above the base formula. */
  floored: boolean;
}

export interface SpinResult {
  /** Strip index each reel came to rest on. */
  stops: StripIndex[];
  /** grid[reel][row] — row 1 is the payline. */
  grid: SymbolDef[][];
  /** The payline row on its own, for convenience. */
  line: SymbolDef[];
  /** Null when the spin did not win. */
  win: WinInfo | null;
  /** True when reels 1 and 2 landed the same payline symbol. */
  anticipation: boolean;
  /** Credits awarded. 0 on a loss. */
  payout: number;
}
