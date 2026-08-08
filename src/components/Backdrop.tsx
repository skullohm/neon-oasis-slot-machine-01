import { useEffect, useMemo, useRef } from 'react';

interface Props {
  parallax: boolean;
}

interface Building {
  left: number;
  width: number;
  height: number;
  depth: 0 | 1 | 2;
  windows: number;
}

/** Deterministic skyline. No Math.random in a render path. */
function buildSkyline(seed: number, count: number, depth: 0 | 1 | 2): Building[] {
  let a = seed >>> 0;
  const rand = () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
  const out: Building[] = [];
  let x = -4;
  for (let i = 0; i < count; i++) {
    const width = 3 + rand() * 6;
    out.push({
      left: x,
      width,
      height: 14 + rand() * (depth === 0 ? 46 : depth === 1 ? 34 : 24),
      depth,
      windows: Math.round(4 + rand() * 10),
    });
    x += width + 0.6 + rand() * 2.4;
    if (x > 104) break;
  }
  return out;
}

/**
 * Ambient only. It sets the room the cabinet stands in and must never compete
 * with it for attention, so everything here is low contrast, slow, and behind
 * a vignette. Parallax is a single transform on two wrapper layers rather than
 * per-element movement.
 */
export function Backdrop({ parallax }: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  const far = useMemo(() => buildSkyline(0x51ce, 26, 2), []);
  const mid = useMemo(() => buildSkyline(0x9a37, 20, 1), []);
  const near = useMemo(() => buildSkyline(0x4b1f, 14, 0), []);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || !parallax) {
      el?.style.setProperty('--px', '0');
      el?.style.setProperty('--py', '0');
      return;
    }
    let raf = 0;
    let tx = 0;
    let ty = 0;

    const onMove = (e: PointerEvent) => {
      tx = (e.clientX / window.innerWidth - 0.5) * 2;
      ty = (e.clientY / window.innerHeight - 0.5) * 2;
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          el.style.setProperty('--px', tx.toFixed(4));
          el.style.setProperty('--py', ty.toFixed(4));
        });
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [parallax]);

  return (
    <div className="backdrop" ref={rootRef} aria-hidden="true">
      <div className="bd-sky" />
      <div className="bd-sunburst" />
      <div className="bd-streaks">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className="bd-streak" style={{ '--i': i } as React.CSSProperties} />
        ))}
      </div>

      <div className="bd-city bd-city--far">{far.map(renderBuilding)}</div>
      <div className="bd-city bd-city--mid">{mid.map(renderBuilding)}</div>
      <div className="bd-city bd-city--near">{near.map(renderBuilding)}</div>

      <div className="bd-grid" />
      <div className="bd-vignette" />
    </div>
  );
}

function renderBuilding(b: Building, i: number) {
  return (
    <span
      key={i}
      className="bd-building"
      style={
        {
          left: `${b.left}%`,
          width: `${b.width}%`,
          height: `${b.height}%`,
          '--w': b.windows,
        } as React.CSSProperties
      }
    >
      <span className="bd-windows" />
    </span>
  );
}
