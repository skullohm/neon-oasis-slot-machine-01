interface Props {
  active: boolean;
  sweepMs: number;
}

/**
 * The signature moment. Two magenta beams fire in from the left and right
 * edges of the payline and meet in the centre with a white core flash.
 *
 * Both beams are scaleX transforms on a pre-painted gradient, so the whole
 * effect stays on the compositor.
 */
export function LaserSweep({ active, sweepMs }: Props) {
  return (
    <div
      className="laser"
      data-active={active}
      style={{ '--sweep': `${sweepMs}ms` } as React.CSSProperties}
      aria-hidden="true"
    >
      <span className="laser-beam laser-beam--l" />
      <span className="laser-beam laser-beam--r" />
      <span className="laser-impact" />
    </div>
  );
}
