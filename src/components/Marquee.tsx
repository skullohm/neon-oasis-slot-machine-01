interface Props {
  flashing: boolean;
}

/**
 * The sign. Idles with a slow ambient flicker plus one irregular stutter every
 * few seconds, the way a tired neon tube actually behaves, and switches to a
 * fast pink-to-white cycle for the length of a win.
 *
 * Under reduced motion both animations are killed by the single
 * [data-motion="reduced"] block in neon.css and the tube holds a steady glow.
 */
export function Marquee({ flashing }: Props) {
  return (
    <div className="marquee" data-flashing={flashing}>
      <div className="marquee-bulbs" aria-hidden="true">
        {Array.from({ length: 22 }, (_, i) => (
          <span key={i} className="bulb" style={{ '--i': i } as React.CSSProperties} />
        ))}
      </div>

      <h1 className="marquee-text">
        <span className="marquee-line marquee-line--1">Neon</span>
        <span className="marquee-line marquee-line--2">Oasis</span>
      </h1>

      <span className="marquee-palm marquee-palm--l" aria-hidden="true">
        <PalmGlyph />
      </span>
      <span className="marquee-palm marquee-palm--r" aria-hidden="true">
        <PalmGlyph />
      </span>
    </div>
  );
}

function PalmGlyph() {
  return (
    <svg viewBox="0 0 48 56" className="palm" focusable="false" aria-hidden="true">
      <g fill="none" strokeLinecap="round">
        <path className="ink-mid" d="M24 54 C23 40 22 30 20 22" />
        <path className="ink-mid" d="M20 22 C12 14 6 14 2 18 M20 22 C14 10 8 6 2 8 M20 22 C26 12 34 8 42 12 M20 22 C28 16 38 18 44 24 M20 22 C22 12 26 6 32 4" />
        <path className="ink-core" d="M24 54 C23 40 22 30 20 22" />
      </g>
    </svg>
  );
}
