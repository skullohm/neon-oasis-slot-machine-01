import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { STRIP_REPEATS } from '../game/config';
import type { SymbolDef } from '../game/config';
import type { MotionProfile } from '../game/motion';
import { restTransform } from '../game/reelMath';
import type { SpinParams } from '../game/reelMath';
import type { ReelPhase } from '../game/reducer';
import type { ReelApi } from '../hooks/useSlotMachine';
import { ReelTile } from './ReelTile';

interface Props {
  index: number;
  order: readonly SymbolDef[];
  stop: number;
  spin: SpinParams | null;
  phase: ReelPhase;
  profile: MotionProfile;
  register: (index: number, api: ReelApi | null) => void;
}

function ReelImpl({ index, order, stop, spin, phase, profile, register }: Props) {
  const stripRef = useRef<HTMLDivElement | null>(null);

  // The strip content is constant for the lifetime of the app. Building it
  // once means React never touches these 54 nodes again.
  const tiles = useMemo(
    () =>
      Array.from({ length: STRIP_REPEATS }, (_, cycle) =>
        order.map((symbol, i) => <ReelTile key={`${cycle}-${i}`} symbol={symbol} />),
      ).flat(),
    [order],
  );

  const settle = useCallback((target: number) => {
    const el = stripRef.current;
    if (!el) return;
    el.style.animation = 'none';
    el.style.transform = restTransform(target);
    el.style.willChange = 'auto';
    el.style.opacity = '1';
  }, []);

  useEffect(() => {
    const api: ReelApi = { snap: settle };
    register(index, api);
    return () => register(index, null);
  }, [index, register, settle]);

  useLayoutEffect(() => {
    const el = stripRef.current;
    if (!el || !spin) return;

    // The one structural branch for reduced motion in the entire app.
    if (profile.crossfade) {
      el.style.animation = 'none';
      el.style.transition = 'none';
      el.style.opacity = '0';
      el.style.transform = spin.to === '' ? el.style.transform : `translate3d(0, ${spin.to}, 0)`;
      void el.offsetHeight;
      el.style.transition = `opacity ${profile.crossfadeMs}ms linear`;
      el.style.opacity = '1';
      return;
    }

    el.style.transition = 'none';
    el.style.opacity = '1';
    el.style.animation = 'none';
    el.style.setProperty('--y-from', spin.from);
    el.style.setProperty('--y-to', spin.to);
    el.style.setProperty('--bounce', `${spin.bounce}px`);
    el.style.setProperty('--bounce2', `${spin.bounce2}px`);
    el.style.transform = `translate3d(0, ${spin.from}, 0)`;

    // Deliberate reflow so the animation restarts. Three per spin, negligible,
    // and the only alternative is remounting 54 nodes.
    void el.offsetHeight;

    el.style.willChange = 'transform';
    el.style.animation = `${spin.keyframes} ${spin.durationMs}ms ${spin.easing} forwards`;
  }, [spin, profile.crossfade, profile.crossfadeMs]);

  /**
   * Land on the result whenever the reel is not mid-spin.
   *
   * animationend cannot be the only thing that settles the strip. CSS
   * animations do not run in a hidden tab, so a spin resolved by the
   * scheduler's timer fallback would finish with correct credits, a correct
   * payout and a correct announcement while the drums still showed the
   * PREVIOUS result: the pre-spin rebase is a whole number of cycles, so a
   * frozen strip displays exactly what it displayed last time. Settling from
   * state instead makes the DOM follow the result unconditionally.
   */
  useLayoutEffect(() => {
    if (spin) return;
    settle(stop);
  }, [spin, stop, settle]);

  // animationend is now pure cleanup: drop the animation and the promoted
  // layer the moment the pixels stop.
  const onAnimationEnd = useCallback(() => {
    settle(stop);
  }, [settle, stop]);

  return (
    <div className="reel" data-phase={phase} data-reel={index}>
      <div
        className="reel-strip"
        ref={stripRef}
        style={{ transform: restTransform(stop) }}
        onAnimationEnd={onAnimationEnd}
      >
        {tiles}
      </div>
      <div className="reel-glass" aria-hidden="true" />
    </div>
  );
}

export const Reel = memo(ReelImpl);
