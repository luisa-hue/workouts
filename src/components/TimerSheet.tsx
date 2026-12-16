import { useEffect, useState } from 'react';
import TimerForm from './TimerForm';
import { useKeyboardInset } from './LogSheet';
import { useTimer } from '../lib/timer-context';
import { useSheetDrag } from '../lib/useSheetDrag';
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
  const drag = useSheetDrag(onClose);

  // Keep the last target while the sheet slides out.
  const [shown, setShown] = useState<TimerTarget | null>(target);
  useEffect(() => {
    if (target) setShown(target);
  }, [target]);
  const t = target ?? shown;
  const kbStyle = kb.height ? { bottom: kb.bottom, maxHeight: kb.height - 12 } : undefined;
  const style = { ...kbStyle, ...drag.style };

  return (
    <>
      <div className={open ? 'backdrop open' : 'backdrop'} onClick={onClose} />
      <div className={open ? 'sheet log-sheet open' : 'sheet log-sheet'} style={style} role="dialog" aria-modal="true" aria-hidden={!open} aria-label="Timer">
        <div className="sheet-handle" {...drag.handle}>
          <div className="sheet-grab" />
        </div>
        {t && (
          <>
            <div className="log-head">
              <h2 className="log-title">{t.config.title ?? 'Timer'}</h2>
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
