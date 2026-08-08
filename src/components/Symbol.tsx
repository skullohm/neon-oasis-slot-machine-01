import { memo } from 'react';
import type { GlyphId, SymbolDef } from '../game/config';

/**
 * Symbols are drawn, not imported. Each is an original neon badge in the
 * game's own visual language: no real company logo appears anywhere.
 *
 * The glow is built from stacked strokes rather than an SVG filter. A
 * feGaussianBlur on every tile would mean 160-odd blurred subtrees, all of
 * which must rasterise before the first spin and none of which can stay on the
 * compositor. Three concentric strokes (wide and faint, mid, thin white core)
 * read as neon at this size and cost nothing but geometry.
 */

const HEX = 'M6 58 L33 15 L87 15 L114 58 L87 101 L33 101 Z';

const GLYPHS: Record<GlyphId, string> = {
  // OpenClaw: three talons
  claw: 'M46 50 C46 38 52 32 60 32 C68 32 74 38 74 50 M38 52 C38 42 42 36 48 34 M82 52 C82 42 78 36 72 34',
  // Hermes: swept wings
  wing: 'M60 34 L60 52 M60 38 C50 30 40 30 32 36 C40 40 50 42 60 44 M60 38 C70 30 80 30 88 36 C80 40 70 42 60 44',
  // Claude: starburst
  spark: 'M60 28 L60 56 M46 42 L74 42 M50 32 L70 52 M70 32 L50 52',
  // OpenAI: interlocked loop
  knot: 'M60 30 C71 30 78 37 78 44 C78 53 70 58 60 58 C50 58 42 53 42 44 C42 37 49 30 60 30 M48 36 L72 52 M72 36 L48 52',
  // Gemini: four-point sparkle
  star4: 'M60 28 C62 40 66 44 78 46 C66 48 62 52 60 64 C58 52 54 48 42 46 C54 44 58 40 60 28 Z',
  // xAI: crossed slashes
  slash: 'M44 58 L76 30 M52 30 L68 44 M60 58 L76 58',
  // DeepSeek: whale
  whale: 'M38 50 C42 40 52 36 62 38 C72 40 78 46 82 52 C74 56 62 58 52 56 C44 54 40 52 38 50 Z M82 52 L88 42 M82 52 L90 54',
  // Token: coin
  coin: 'M60 30 A16 16 0 1 1 59.9 30 Z M60 38 A8 8 0 1 1 59.9 38 Z',
  // Agents: connected nodes
  nodes: 'M60 30 L44 56 M60 30 L76 56 M44 56 L76 56 M60 30 A4 4 0 1 1 59.9 30 Z M44 56 A4 4 0 1 1 43.9 56 Z M76 56 A4 4 0 1 1 75.9 56 Z',
};

interface Props {
  symbol: SymbolDef;
  /** Larger, brighter treatment used on the payline and in the paytable. */
  emphasis?: boolean;
}

function SymbolBadgeImpl({ symbol, emphasis = false }: Props) {
  const glyph = GLYPHS[symbol.glyph];

  return (
    <svg
      className={`badge${emphasis ? ' badge--emphasis' : ''}`}
      viewBox="0 0 120 120"
      role="img"
      aria-label={symbol.label}
      focusable="false"
    >
      <g className="badge-frame" fill="none" strokeLinejoin="round">
        <path d={HEX} className="ink-halo" />
        <path d={HEX} className="ink-mid" />
        <path d={HEX} className="ink-core" />
      </g>

      <g className="badge-glyph" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={glyph} className="ink-halo" />
        <path d={glyph} className="ink-mid" />
        <path d={glyph} className="ink-core" />
      </g>

      <text className="badge-word" x="60" y="88" textAnchor="middle">
        {symbol.label.toUpperCase()}
      </text>
    </svg>
  );
}

export const SymbolBadge = memo(SymbolBadgeImpl);
