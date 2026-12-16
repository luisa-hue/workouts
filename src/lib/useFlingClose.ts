import { useEffect, type RefObject } from 'react';

/**
 * A quick flick downwards at the top of a sheet closes it, the way you would throw a card away.
 * Only when the content is already scrolled to the top, so reading and scrolling are never in the way.
 */
export function useFlingClose(ref: RefObject<HTMLElement | null>, active: boolean, onClose: () => void): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    let y0 = 0;
    let t0 = 0;
    let atTop = false;
    let tracking = false;
    const start = (e: TouchEvent) => {
      tracking = e.touches.length === 1;
      atTop = el.scrollTop <= 0;
      y0 = e.touches[0].clientY;
      t0 = e.timeStamp;
    };
    const end = (e: TouchEvent) => {
      if (!tracking || !atTop) return;
      tracking = false;
      const dy = e.changedTouches[0].clientY - y0;
      const dt = Math.max(1, e.timeStamp - t0);
      const fast = dy > 70 && dy / dt > 0.6;
      if (fast || dy > 220) onClose();
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchend', end, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchend', end);
    };
  }, [ref, active, onClose]);
}
