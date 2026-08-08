import { SYMBOLS, REEL_COUNT, SYMBOL_COUNT } from './config';
import type { SymbolDef } from './config';

/**
 * Each reel carries a fixed 9-position strip: a distinct permutation of the
 * nine symbols. The strip NEVER changes at runtime.
 *
 * Weighting lives in the engine's symbol pick, not in strip composition. The
 * engine picks a weighted payline symbol, maps it to that reel's strip index,
 * and the visible top and bottom rows fall out as the strip's neighbours. Only
 * the centre row pays, so this is both correct and physically honest: exactly
 * how a mechanical drum behaves.
 *
 * Because every strip is a permutation, no symbol is ever adjacent to itself
 * (including across the wrap). That guarantees a near miss always reads as a
 * miss, which is what makes the anticipation slowdown legible.
 *
 * The three permutations differ so the reels never look synchronised.
 */
const STRIP_INDICES: readonly (readonly number[])[] = [
  [8, 3, 6, 1, 7, 4, 0, 5, 2],
  [7, 2, 5, 8, 0, 6, 3, 1, 4],
  [6, 0, 8, 4, 2, 7, 5, 3, 1],
] as const;

export const STRIP_ORDER: readonly (readonly SymbolDef[])[] = STRIP_INDICES.map((strip) =>
  strip.map((i) => SYMBOLS[i]),
);

/** stripPosition[reel][symbolIndex] -> strip index. Inverse of STRIP_INDICES. */
const STRIP_POSITION: readonly (readonly number[])[] = STRIP_INDICES.map((strip) => {
  const inverse = new Array<number>(SYMBOL_COUNT);
  strip.forEach((symbolIndex, position) => {
    inverse[symbolIndex] = position;
  });
  return inverse;
});

/** Where on `reel`'s strip does the symbol at SYMBOLS[symbolIndex] sit? */
export function stripIndexOf(reel: number, symbolIndex: number): number {
  return STRIP_POSITION[reel][symbolIndex];
}

// Development guard: catch a hand-edited strip that is no longer a permutation.
if (import.meta.env?.DEV) {
  if (STRIP_INDICES.length !== REEL_COUNT) {
    throw new Error(`strips.ts: expected ${REEL_COUNT} strips, found ${STRIP_INDICES.length}`);
  }
  STRIP_INDICES.forEach((strip, reel) => {
    const unique = new Set(strip);
    if (strip.length !== SYMBOL_COUNT || unique.size !== SYMBOL_COUNT) {
      throw new Error(`strips.ts: reel ${reel} is not a permutation of all ${SYMBOL_COUNT} symbols`);
    }
    for (let i = 0; i < strip.length; i++) {
      const next = strip[(i + 1) % strip.length];
      if (strip[i] === next) {
        throw new Error(`strips.ts: reel ${reel} repeats a symbol at position ${i}`);
      }
    }
  });
}
