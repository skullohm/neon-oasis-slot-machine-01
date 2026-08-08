import {
  SYMBOLS,
  SYMBOL_COUNT,
  BET_TIERS,
  WIN_FLOOR_MULTIPLIER,
  TWO_OF_A_KIND_SHARE,
  TWO_OF_A_KIND_MODE,
  ENABLE_TWO_OF_A_KIND,
  TOTAL_WEIGHT,
} from './config';
import { resolveLine, payoutFor, spin, seededRng, symbolProbability } from './engine';

/**
 * Theoretical RTP, computed by exhaustive enumeration rather than a hand
 * derived formula.
 *
 * There are only 9^3 = 729 possible paylines. We walk all of them, weight each
 * by p(a) * p(b) * p(c), and settle it through the SAME resolveLine() the game
 * uses. Nothing here can drift out of sync with the live payout logic, which a
 * closed-form duplicate of the formula eventually always does.
 *
 * ---------------------------------------------------------------------------
 * Why the weights differ from the original spec
 * ---------------------------------------------------------------------------
 * Spec weights 3/5/7/9/10/12/14/18/20 (total 98) give:
 *
 *     bet  50 @ 3x   ->  75.80%
 *     bet 100 @ 5x   ->  75.21%
 *     bet 500 @ 10x  ->  74.25%
 *
 * roughly 15 points below the 90-95% target. The cause is the floor rule
 * interacting with two-of-a-kind: pairs land on ~35% of spins and, after the
 * floor, nearly all of them pay exactly 2x bet. That single term is ~70% of
 * the entire return and is completely insensitive to symbol values, so the
 * tier multipliers barely move RTP at all.
 *
 * The only lever that shifts it meaningfully is pair frequency, which means
 * concentrating weight on the common symbols. Retuned to
 * 3/4/6/8/10/13/18/27/38 (total 127), preserving the original ordering and
 * every symbol value:
 *
 *     bet  50 @ 3x   ->  91.93%
 *     bet 100 @ 5x   ->  91.57%
 *     bet 500 @ 10x  ->  91.07%
 *
 * Hit rate 45.5%, three-of-a-kind 4.1% (1 in 24), reels 1+2 matching (the
 * anticipation trigger) 18.1%.
 *
 * The tuning window is narrow and steep. 2/3/4/6/8/11/16/26/38 overshoots to
 * 100.6% and the house starts losing; 5/6/8/10/12/15/20/28/38 undershoots to
 * 84%. If you change WIN_FLOOR_MULTIPLIER or TWO_OF_A_KIND_SHARE, expect to
 * retune the weights and let this module tell you where you landed.
 */

export interface TierRtp {
  bet: number;
  multiplier: number;
  rtp: number;
  expectedReturn: number;
}

export interface RtpReport {
  tiers: TierRtp[];
  average: number;
  hitRate: number;
  threeOfAKindRate: number;
  twoOfAKindRate: number;
  anticipationRate: number;
}

const PROBABILITY: number[] = SYMBOLS.map((_, i) => symbolProbability(i));

/** Exact RTP for one bet tier, by enumerating all 729 paylines. */
export function tierRtp(bet: number): number {
  let expected = 0;
  for (let a = 0; a < SYMBOL_COUNT; a++) {
    for (let b = 0; b < SYMBOL_COUNT; b++) {
      for (let c = 0; c < SYMBOL_COUNT; c++) {
        const p = PROBABILITY[a] * PROBABILITY[b] * PROBABILITY[c];
        const win = resolveLine([SYMBOLS[a], SYMBOLS[b], SYMBOLS[c]], bet);
        if (win) expected += p * win.payout;
      }
    }
  }
  return expected / bet;
}

/** Frequencies that do not depend on the bet. */
function frequencies() {
  let three = 0;
  let two = 0;
  let anticipation = 0;

  for (let a = 0; a < SYMBOL_COUNT; a++) {
    for (let b = 0; b < SYMBOL_COUNT; b++) {
      for (let c = 0; c < SYMBOL_COUNT; c++) {
        const p = PROBABILITY[a] * PROBABILITY[b] * PROBABILITY[c];
        if (a === b) anticipation += p;
        // Any bet works here; match shape does not depend on the tier.
        const win = resolveLine([SYMBOLS[a], SYMBOLS[b], SYMBOLS[c]], BET_TIERS[0].bet);
        if (win?.matchCount === 3) three += p;
        else if (win?.matchCount === 2) two += p;
      }
    }
  }
  return { three, two, anticipation };
}

export function computeRtp(): RtpReport {
  const tiers = BET_TIERS.map(({ bet, multiplier }) => {
    const rtp = tierRtp(bet);
    return { bet, multiplier, rtp, expectedReturn: rtp * bet };
  });
  const { three, two, anticipation } = frequencies();

  return {
    tiers,
    average: tiers.reduce((sum, t) => sum + t.rtp, 0) / tiers.length,
    hitRate: three + two,
    threeOfAKindRate: three,
    twoOfAKindRate: two,
    anticipationRate: anticipation,
  };
}

// ---------------------------------------------------------------------------
// Verification
// ---------------------------------------------------------------------------

export interface PaytableCheck {
  ok: boolean;
  failures: string[];
}

/**
 * Assert the two payout rules hold for every symbol at every tier:
 *   1. no winning spin ever pays less than WIN_FLOOR_MULTIPLIER x bet
 *   2. two-of-a-kind base is exactly floor(three-of-a-kind raw x share)
 */
export function verifyPaytable(): PaytableCheck {
  const failures: string[] = [];

  for (const { bet, multiplier } of BET_TIERS) {
    const floor = bet * WIN_FLOOR_MULTIPLIER;
    for (const symbol of SYMBOLS) {
      const three = payoutFor(symbol, 3, bet);
      const two = payoutFor(symbol, 2, bet);

      if (three.payout < floor) {
        failures.push(`${symbol.label} 3ok @ ${bet} paid ${three.payout}, below floor ${floor}`);
      }
      if (two.payout < floor) {
        failures.push(`${symbol.label} 2ok @ ${bet} paid ${two.payout}, below floor ${floor}`);
      }

      const raw = symbol.value * multiplier;
      const expectedTwoBase = Math.floor(raw * TWO_OF_A_KIND_SHARE);
      if (two.base !== expectedTwoBase) {
        failures.push(
          `${symbol.label} 2ok @ ${bet} base ${two.base}, expected floor(${raw} x ${TWO_OF_A_KIND_SHARE}) = ${expectedTwoBase}`,
        );
      }
      if (three.base !== raw) {
        failures.push(`${symbol.label} 3ok @ ${bet} base ${three.base}, expected ${raw}`);
      }
    }
  }

  return { ok: failures.length === 0, failures };
}

/** Run real spins through the full pipeline and measure actual return. */
export function monteCarlo(bet: number, spins: number, seed = 0x4e30a515): number {
  const rng = seededRng(seed);
  let returned = 0;
  for (let i = 0; i < spins; i++) returned += spin(bet, rng).payout;
  return returned / (spins * bet);
}

// ---------------------------------------------------------------------------
// Startup report
// ---------------------------------------------------------------------------

const MIN_RTP = 0.9;
const MAX_RTP = 0.95;

const pct = (n: number) => `${(n * 100).toFixed(2)}%`;

export function logRtpReport(): RtpReport {
  const report = computeRtp();
  const paytable = verifyPaytable();

  /* eslint-disable no-console */
  console.groupCollapsed(
    `%cNEON OASIS%c  theoretical RTP ${pct(report.tiers[0].rtp)} – ${pct(
      report.tiers[report.tiers.length - 1].rtp,
    )}`,
    'color:#FF00FF;font-weight:700',
    'color:#00C4CF',
  );

  console.table(
    report.tiers.map((t) => ({
      bet: t.bet,
      multiplier: `${t.multiplier}x`,
      RTP: pct(t.rtp),
      'expected return / spin': t.expectedReturn.toFixed(2),
      'in 90-95% band': t.rtp >= MIN_RTP && t.rtp <= MAX_RTP ? 'yes' : 'NO',
    })),
  );

  console.log(
    [
      `average RTP        ${pct(report.average)}`,
      `hit rate           ${pct(report.hitRate)}  (1 in ${(1 / report.hitRate).toFixed(2)} spins)`,
      `three of a kind    ${pct(report.threeOfAKindRate)}  (1 in ${(1 / report.threeOfAKindRate).toFixed(0)})`,
      `two of a kind      ${pct(report.twoOfAKindRate)}  (1 in ${(1 / report.twoOfAKindRate).toFixed(1)})`,
      `anticipation fires ${pct(report.anticipationRate)}  (1 in ${(1 / report.anticipationRate).toFixed(1)})`,
      `weights            ${SYMBOLS.map((s) => s.weight).join(' / ')}  (total ${TOTAL_WEIGHT})`,
      `2ok                ${ENABLE_TWO_OF_A_KIND ? `on, ${TWO_OF_A_KIND_SHARE * 100}% share, '${TWO_OF_A_KIND_MODE}' mode` : 'off'}`,
      `win floor          ${WIN_FLOOR_MULTIPLIER}x bet`,
    ].join('\n'),
  );

  console.log(
    paytable.ok
      ? '%cpaytable checks passed  (floor rule + 2ok share, all symbols, all tiers)'
      : '%cpaytable checks FAILED',
    `color:${paytable.ok ? '#00C4CF' : '#FF00FF'}`,
  );
  if (!paytable.ok) paytable.failures.forEach((f) => console.error('  ' + f));

  if (import.meta.env.DEV) {
    const SAMPLES = 1_000_000;
    const simulated = report.tiers.map((t) => ({
      bet: t.bet,
      theoretical: pct(t.rtp),
      [`simulated (${(SAMPLES / 1000).toFixed(0)}k x1000)`]: pct(monteCarlo(t.bet, SAMPLES)),
    }));
    console.table(simulated);
  }

  console.groupEnd();
  /* eslint-enable no-console */

  if (import.meta.env.DEV) {
    const outOfBand = report.tiers.filter((t) => t.rtp < MIN_RTP || t.rtp > MAX_RTP);
    if (outOfBand.length) {
      throw new Error(
        `RTP out of the 90-95% band: ${outOfBand
          .map((t) => `bet ${t.bet} = ${pct(t.rtp)}`)
          .join(', ')}. Retune SYMBOLS weights in config.ts.`,
      );
    }
    if (!paytable.ok) {
      throw new Error(`Paytable invariants broken:\n${paytable.failures.join('\n')}`);
    }
  }

  return report;
}
