import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSheetDrag } from '../lib/useSheetDrag';

export interface WheelOption {
  value: number;
  label: string;
}

const ITEM = 44;

/** One scrolling column, like the iOS picker: it snaps to a row and reports the row it stopped on. */
export function WheelColumn({ options, value, onChange, label }: { options: WheelOption[]; value: number; onChange: (v: number) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const settle = useRef<number | undefined>(undefined);
  const index = Math.max(0, options.findIndex((o) => o.value === value));

  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = index * ITEM;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A change that did not come from scrolling (custom time typed in) moves the wheel.
  useEffect(() => {
    const el = ref.current;
    if (el && Math.abs(el.scrollTop - index * ITEM) > ITEM / 2) el.scrollTo({ top: index * ITEM, behavior: 'smooth' });
  }, [index]);

  function onScroll() {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const i = Math.min(options.length - 1, Math.max(0, Math.round(el.scrollTop / ITEM)));
      if (options[i] && options[i].value !== value) onChange(options[i].value);
    }, 80);
  }

  return (
    <div className="wheel-col" role="listbox" aria-label={label} ref={ref} onScroll={onScroll}>
      {options.map((o, i) => (
        <div
          key={o.value}
          role="option"
          aria-selected={i === index}
          className={i === index ? 'wheel-item on' : 'wheel-item'}
          onClick={() => ref.current?.scrollTo({ top: i * ITEM, behavior: 'smooth' })}
        >
          {o.label}
        </div>
      ))}
    </div>
  );
}

/** A panel that slides up over the sheet, with its own grab handle (swipe down closes it). */
export function PickerPanel({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const drag = useSheetDrag(onClose);
  return createPortal(
    <>
      <div className={open ? 'backdrop picker-backdrop open' : 'backdrop picker-backdrop'} onClick={onClose} />
      <div className={open ? 'sheet picker-panel open' : 'sheet picker-panel'} style={drag.style} role="dialog" aria-modal="true" aria-hidden={!open} aria-label={title}>
        <div className="sheet-handle" {...drag.handle}>
          <div className="sheet-grab" />
        </div>
        <div className="picker-head">
          <h2 className="log-title">{title}</h2>
          <button type="button" className="picker-done pressable" onClick={onClose}>
            Done
          </button>
        </div>
        {open && children}
      </div>
    </>,
    document.body,
  );
}
