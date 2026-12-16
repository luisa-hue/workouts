import { useEffect, useRef, useState } from 'react';
import { useFlingClose } from '../lib/useFlingClose';
import TimerForm from './TimerForm';
import { useKeyboardInset } from './LogSheet';
import { useTimer } from '../lib/timer-context';
import { X } from 'lucide-react';
import type { TimerConfig } from '../lib/timer';
import type { Suggestion } from '../lib/timerParse';

export interface TimerTarget {
  /** Changes every time the sheet is opened, so the form starts fresh. */
  id: number;
  config: TimerConfig;
  suggestion: Suggestion | null;
}

/** Timer setup as a bottom sheet over the workout. */
export default function TimerSheet({ target, onClose }: { target: TimerTarget | null; onClose: () => void }) {
  const timer = useTimer();
  const open = target !== null;
  const kb = useKeyboardInset(open);
  const sheetRef = useRef<HTMLDivElement>(null);
  useFlingClose(sheetRef, open, onClose);

  // Keep the last target while the sheet slides out.
  const [shown, setShown] = useState<TimerTarget | null>(target);
  useEffect(() => {
    if (target) setShown(target);
  }, [target]);
  const t = target ?? shown;
  const style = kb.height ? { bottom: kb.bottom, maxHeight: kb.height - 12 } : undefined;

  return (
    <>
      <div className={open ? 'backdrop open' : 'backdrop'} onClick={onClose} />
      <div ref={sheetRef} className={open ? 'sheet log-sheet timer-sheet open' : 'sheet log-sheet timer-sheet'} style={style} role="dialog" aria-modal="true" aria-hidden={!open} aria-label="Timer">
        <div className="sheet-grab" />
        {t && (
          <>
            <div className="log-head">
              <h2 className="log-title">{t.config.title ?? 'Timer'}</h2>
              <button type="button" className="sheet-x pressable" onClick={onClose} aria-label="Close">
                <X size={20} />
              </button>
            </div>
            <TimerForm
              key={t.id}
              initial={t.config}
              suggestion={t.suggestion}
              onStart={(config) => {
                timer.begin(config);
                onClose();
              }}
            />
          </>
        )}
      </div>
    </>
  );
}
