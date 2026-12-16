import { useRef, type CSSProperties } from 'react';
import { Pause, Play, X } from 'lucide-react';
import { useTimer } from '../lib/timer-context';
import { formatClock, progressAt } from '../lib/timer';
import { useFrame, useLandscape } from '../lib/useLandscape';
import { phaseColor, phaseLabel } from './TimerScreen';

const BARS = Array.from({ length: 40 }, (_, i) => (i % 5 === 0 ? 30 : 22));

/**
 * The small timer: a black card the size of the iPhone timer, floating just under the real Dynamic Island
 * (an animation of ours, not a Live Activity). Tap it for the full screen.
 */
export default function TimerIsland() {
  const t = useTimer();
  const landscape = useLandscape();
  const fill = useRef<HTMLDivElement>(null);
  const { session, view, status } = t;

  useFrame(() => {
    if (!fill.current || !session) return;
    fill.current.style.width = `${progressAt(session.config, session.segs, t.getElapsed()) * 100}%`;
  }, status === 'running');

  const visible = Boolean(session && view) && !t.full && !landscape;
  const phase = view?.phase ?? 'prep';
  const cfg = session?.config;
  const intervals = cfg ? cfg.mode === 'EMOM' || cfg.mode === 'TABATA' : false;
  const openEnded = cfg ? cfg.mode === 'FORTIME' && cfg.work === 0 : false;
  const timeText = !view ? '' : phase === 'done' && !openEnded && cfg?.mode !== 'FORTIME' ? '0:00' : formatClock(view.display);
  const right = !view || !cfg ? '' : intervals ? `ROUND ${view.round}/${view.rounds}` : cfg.mode === 'AMRAP' ? `${t.rounds} ${t.rounds === 1 ? 'ROUND' : 'ROUNDS'}` : '';
  const under = !view ? '' : view.totalLeft !== null ? `${formatClock(view.totalLeft, true)} left` : `${formatClock(view.workElapsed, true)} so far`;

  function toggle() {
    if (status === 'running') t.pause();
    else t.play();
  }

  return (
    <div
      className={visible ? 'island show' : 'island'}
      style={{ '--timer': phaseColor(phase, t.theme) } as CSSProperties}
      aria-hidden={!visible}
    >
      <button type="button" className="island-open" onClick={t.expand} tabIndex={visible ? 0 : -1} aria-label="Open the full screen timer" />
      <div className="island-top">
        <span className="island-phase">{phaseLabel(phase)}</span>
        <span className="island-gap" />
        <span className="island-round">{right}</span>
      </div>
      <div className="island-bars" aria-hidden="true">
        <div className="island-bars-row dim">
          {BARS.map((h, i) => <i key={i} style={{ height: h }} />)}
        </div>
        <div className="island-bars-fill" ref={fill}>
          <div className="island-bars-row">
            {BARS.map((h, i) => <i key={i} style={{ height: h }} />)}
          </div>
        </div>
      </div>
      <span className="island-under">{under}</span>
      <div className="island-bottom">
        {status !== 'done' && (
          <button type="button" className="island-pill pressable" onClick={toggle} tabIndex={visible ? 0 : -1} aria-label={status === 'running' ? 'Pause' : status === 'idle' ? 'Start' : 'Resume'}>
            {status === 'running' ? <Pause size={20} fill="currentColor" strokeWidth={1} /> : <Play size={20} fill="currentColor" strokeWidth={1} />}
          </button>
        )}
        <button type="button" className="island-x pressable" onClick={t.end} tabIndex={visible ? 0 : -1} aria-label="End timer">
          <X size={18} />
        </button>
        <span className="island-time">{timeText}</span>
      </div>
    </div>
  );
}
