import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';

/**
 * Swipe a bottom sheet down by its handle to close it.
 * Spread `handle` on the grab area and `style` on the sheet.
 */
export function useSheetDrag(onClose: () => void) {
  const [dy, setDy] = useState(0);
  const [mode, setMode] = useState<'idle' | 'drag' | 'closing'>('idle');
  const start = useRef<{ y: number; t: number } | null>(null);

  const handle = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      start.current = { y: e.clientY, t: Date.now() };
      e.currentTarget.setPointerCapture(e.pointerId);
      setMode('drag');
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      if (!start.current) return;
      setDy(Math.max(0, e.clientY - start.current.y));
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const dist = Math.max(0, e.clientY - s.y);
      const speed = dist / Math.max(1, Date.now() - s.t);
      if (dist > 90 || (speed > 0.5 && dist > 24)) {
        setMode('closing');
        onClose();
        window.setTimeout(() => {
          setMode('idle');
          setDy(0);
        }, 520);
      } else {
        setMode('idle');
        setDy(0);
      }
    },
    onPointerCancel() {
      start.current = null;
      setMode('idle');
      setDy(0);
    },
  };

  const style: CSSProperties | undefined =
    mode === 'drag' ? { transform: `translateY(${dy}px)`, transition: 'none' } : mode === 'closing' ? { transform: 'translateY(105%)' } : undefined;

  return { handle, style };
}
