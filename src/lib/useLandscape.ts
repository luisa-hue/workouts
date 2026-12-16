import { useEffect, useRef, useState } from 'react';

/** A phone held sideways. The height limit keeps tablets and desktop windows out of it. */
const QUERY = '(orientation: landscape) and (max-height: 520px)';

export function useLandscape(): boolean {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const update = () => setOn(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return on;
}

/** Calls `frame` on every animation frame while `active`, for smooth progress; once more on every render. */
export function useFrame(frame: () => void, active: boolean): void {
  const ref = useRef(frame);
  ref.current = frame;
  useEffect(() => {
    ref.current();
    if (!active) return;
    let id = 0;
    const loop = () => {
      ref.current();
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [active]);
}
