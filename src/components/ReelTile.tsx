import { memo } from 'react';
import type { SymbolDef } from '../game/config';
import { SymbolBadge } from './Symbol';

interface Props {
  symbol: SymbolDef;
}

/**
 * One position on a reel strip.
 *
 * Two stacked layers: the sharp badge and a colour smear. While the reel is
 * running, [data-phase="spinning"] cross-fades to the smear with opacity only.
 *
 * The obvious implementation of motion blur, filter: blur() on the moving
 * strip, is the fastest way to a 30fps build: it pulls the strip off the
 * compositor and repaints thousands of pixels every frame. At 23 symbols per
 * second nobody can read a badge anyway, so the smear is just a gradient in
 * the symbol's colour. One element, painted once, composited free.
 */
function ReelTileImpl({ symbol }: Props) {
  return (
    <div className="tile" data-color={symbol.color}>
      <div className="tile-sharp">
        <SymbolBadge symbol={symbol} />
      </div>
      <div className="tile-smear" aria-hidden="true" />
    </div>
  );
}

export const ReelTile = memo(ReelTileImpl);
