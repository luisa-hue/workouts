import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Maximize2, Pause, Play, X } from 'lucide-react';
import { REST_COLOR, useTimer } from '../lib/timer-context';
import { formatClock } from '../lib/timer';
import { phaseLabel } from './TimerScreen';

/**
 * The timer when the full screen is closed: a black pill that grows out of the Dynamic Island
 * (an animation around it, not a real Live Activity), shows the time, and opens up for a moment
 * when a new interval starts.
 */
export default function TimerIsland() {
  const t = useTimer();
  const { session, view, status, open } = t;
  const [expanded, setExpanded] = useState(false);
  const [flashUntil, setFlashUntil] = useState(0);
  const [, force] = useState(0);

  const visible = Boolean(session && view) && !open && status !== 'idle';
  const key = view ? `${view.phase}:${view.seg?.start ?? 0}` : '';
  const prevKey = useRef(key);

  // A new interval (or the end) opens the pill for a few seconds, like a Live Activity alert.
  useEffect(() => {
    const changed = prevKey.current !== key;
    prevKey.current = key;
    if (visible && changed && key !== '') setFlashUntil(Date.now() + 3500);
  }, [key, visible]);

  useEffect(() => {
    const wait = flashUntil - Date.now();
    if (wait <= 0) return;
    const id = window.setTimeout(() => force((n) => n + 1), wait + 50);
    return () => window.clearTimeout(id);
  }, [flashUntil]);

  useEffect(() => {
    if (!visible) setExpanded(false);
  }, [visible]);

  const big = visible && (expanded || Date.now() < flashUntil);
  const phase = view?.phase ?? 'prep';
  const color = phase === 'rest' || phase === 'done' ? REST_COLOR : phase === 'prep' ? '#ffffff' : t.theme;
  const cfg = session?.config;
  const intervals = cfg ? cfg.mode === 'EMOM' || cfg.mode === 'TABATA' : false;
  const timeText = !view ? '' : phase === 'done' ? 'Done' : formatClock(view.display, true);
  const nowText = !view ? '' : phase === 'prep' ? 'Get ready' : phase === 'rest' ? 'Rest' : (view.exercise ?? '');
  const nextText = view?.next ?? '';

  function toggle() {
    if (status === 'running') t.pause();
    else if (status === 'paused') t.play();
  }

  const cls = ['island', visible ? 'show' : '', big ? 'big' : ''].filter(Boolean).join(' ');

  return (
    <div className={cls} style={{ '--timer': color } as CSSProperties} aria-hidden={!visible}>
      <button type="button" className="island-compact" onClick={() => setExpanded(true)} tabIndex={big || !visible ? -1 : 0} aria-label="Timer">
        <span className="island-ring" />
        <span className="island-gap" />
        <span className="island-time">{timeText}</span>
      </button>

      <div className="island-body">
        <button type="button" className="island-head" onClick={() => { setExpanded(false); setFlashUntil(0); }} tabIndex={big ? 0 : -1} aria-label="Collapse">
          <span className="island-phase">
            {phaseLabel(phase)}
            {intervals && view && phase !== 'done' ? ` · ${view.round}/${view.rounds}` : ''}
            {cfg?.mode === 'AMRAP' && phase !== 'done' ? ` · ${t.rounds} rounds` : ''}
          </span>
          <span className="island-time-big">{timeText}</span>
        </button>
        {nowText && (
          <p className="island-now">
            {nowText}
            {nextText && <span className="island-next"> · Next: {nextText}</span>}
          </p>
        )}
        <div className="island-actions">
          {status !== 'done' && (
            <button type="button" className="island-btn pressable" onClick={toggle} tabIndex={big ? 0 : -1} aria-label={status === 'running' ? 'Pause' : 'Resume'}>
              {status === 'running' ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
            </button>
          )}
          <button type="button" className="island-btn pressable" onClick={t.expand} tabIndex={big ? 0 : -1} aria-label="Open timer">
            <Maximize2 size={19} />
          </button>
          <button type="button" className="island-btn pressable" onClick={t.end} tabIndex={big ? 0 : -1} aria-label="End timer">
            <X size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}
