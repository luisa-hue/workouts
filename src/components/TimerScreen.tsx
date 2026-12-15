import { useState, type CSSProperties } from 'react';
import { Bell, Check, ChevronLeft, ChevronUp, Minus, Palette, Pause, Play, Plus, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { REST_COLOR, useTimer } from '../lib/timer-context';
import { formatClock, MODE_LABELS } from '../lib/timer';

const TICKS = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 60) * 2 * Math.PI;
  return { x1: 150 + Math.sin(a) * 137, y1: 150 - Math.cos(a) * 137, x2: 150 + Math.sin(a) * 147, y2: 150 - Math.cos(a) * 147 };
});

/** What the big caption says for each phase. */
export function phaseLabel(phase: string): string {
  return phase === 'prep' ? 'Get ready' : phase === 'rest' ? 'Rest' : phase === 'work' ? 'Work' : 'Done';
}

export default function TimerScreen() {
  const t = useTimer();
  const [showWorkout, setShowWorkout] = useState(false);
  const { session, view, status } = t;
  if (!session || !view) return null;

  const cfg = session.config;
  const phase = view.phase;
  const color = phase === 'rest' ? REST_COLOR : phase === 'prep' ? '#ffffff' : phase === 'done' ? REST_COLOR : t.theme;
  const intervals = cfg.mode === 'EMOM' || cfg.mode === 'TABATA';
  const hasExercises = cfg.exercises.some((e) => e.trim() !== '');
  const openEnded = cfg.mode === 'FORTIME' && cfg.work === 0;
  // The ring turns once a minute when there is no end to count towards.
  const ringProgress = view.seg && !Number.isFinite(view.seg.dur) ? (view.display % 60) / 60 : view.progress;

  const nowText = phase === 'prep' ? 'Get ready' : phase === 'rest' ? 'Rest' : (view.exercise ?? '');
  const nextText = view.next ?? (phase === 'work' ? 'Finish' : '');

  const SoundIcon = t.sound === 'all' ? Volume2 : t.sound === 'beeps' ? Bell : VolumeX;
  const soundLabel = t.sound === 'all' ? 'Beeps and voice' : t.sound === 'beeps' ? 'Beeps only' : 'Sound off';

  function toggle() {
    if (status === 'running') t.pause();
    else if (status !== 'done') t.play();
  }

  const showWorkoutText = Boolean(cfg.workoutText);

  return (
    <div className={t.open ? 'timer-screen open' : 'timer-screen'} style={{ '--timer': color } as CSSProperties} aria-hidden={!t.open}>
      <header className="timer-top">
        <button type="button" className="timer-icon pressable" onClick={t.minimize} aria-label="Close timer">
          <ChevronLeft size={30} />
        </button>
        <h2 className="timer-title">{MODE_LABELS[cfg.mode]}</h2>
        <div className="timer-top-right">
          <button type="button" className="timer-icon pressable" onClick={t.cycleTheme} aria-label="Change color">
            <Palette size={26} />
          </button>
          <button type="button" className="timer-icon pressable" onClick={t.cycleSound} aria-label={soundLabel}>
            <SoundIcon size={26} />
          </button>
        </div>
      </header>

      <div className="timer-round">{intervals ? `${view.round}/${view.rounds}` : ' '}</div>

      <div className="timer-ring">
        <svg viewBox="0 0 300 300" className="timer-ring-svg" aria-hidden="true">
          {TICKS.map((tk, i) => (
            <line key={i} x1={tk.x1} y1={tk.y1} x2={tk.x2} y2={tk.y2} stroke="rgba(255,255,255,0.32)" strokeWidth="2" strokeLinecap="round" />
          ))}
          {ringProgress > 0.004 && (
            <circle
              cx="150" cy="150" r="142" fill="none" stroke="var(--timer)" strokeWidth="9" strokeLinecap="round"
              pathLength="1" strokeDasharray={`${Math.min(1, ringProgress)} 1`} transform="rotate(-90 150 150)"
            />
          )}
        </svg>
        <button type="button" className="timer-center" onClick={toggle} aria-label={status === 'running' ? 'Pause' : 'Start'}>
          {status === 'idle' ? (
            <Play size={88} fill="currentColor" strokeWidth={1} />
          ) : (
            <>
              <span className="timer-phase">{phaseLabel(phase)}</span>
              <span className="timer-digits">{phase === 'done' && !openEnded && cfg.mode !== 'FORTIME' ? '0:00' : formatClock(view.display)}</span>
              {status === 'paused' && <span className="timer-paused">Paused</span>}
            </>
          )}
        </button>
      </div>

      <p className="timer-total-line">
        {phase === 'done'
          ? cfg.mode === 'AMRAP'
            ? `${t.rounds} ${t.rounds === 1 ? 'round' : 'rounds'}`
            : `Total time: ${formatClock(view.workElapsed)}`
          : view.totalLeft !== null
            ? `Total time: ${formatClock(view.totalLeft, true)}`
            : `Total time: ${formatClock(view.workElapsed, true)}`}
      </p>

      {cfg.mode === 'AMRAP' && phase !== 'done' && (
        <div className="timer-rounds">
          <button type="button" className="timer-small pressable" onClick={() => t.addRound(-1)} aria-label="Remove a round" disabled={t.rounds === 0}>
            <Minus size={20} />
          </button>
          <span>
            Rounds <strong>{t.rounds}</strong>
          </span>
          <button type="button" className="timer-small plus pressable" onClick={() => t.addRound(1)} aria-label="Add a round">
            <Plus size={22} />
          </button>
        </div>
      )}

      {hasExercises && phase !== 'done' && (
        <div className="timer-ex">
          <div className="timer-ex-now">
            <span className="timer-ex-tag">Now</span>
            <strong>{nowText}</strong>
          </div>
          {nextText && (
            <div className="timer-ex-next">
              <span className="timer-ex-tag">Next</span>
              <span>{nextText}</span>
            </div>
          )}
        </div>
      )}

      <div className="timer-controls">
        <button type="button" className="timer-small pressable" onClick={t.reset} disabled={status === 'idle'} aria-label="Reset">
          <RotateCcw size={24} />
        </button>
        {status === 'done' ? (
          <button type="button" className="timer-main pressable" onClick={t.reset} aria-label="Restart">
            <RotateCcw size={34} />
          </button>
        ) : (
          <button type="button" className="timer-main pressable" onClick={toggle} aria-label={status === 'running' ? 'Pause' : 'Start'}>
            {status === 'running' ? <Pause size={36} fill="currentColor" /> : <Play size={36} fill="currentColor" />}
          </button>
        )}
        {cfg.mode === 'FORTIME' && status !== 'idle' && status !== 'done' ? (
          <button type="button" className="timer-small pressable" onClick={t.finish} aria-label="Finish">
            <Check size={26} />
          </button>
        ) : (
          <span className="timer-small spacer" />
        )}
      </div>

      {showWorkoutText ? (
        <button type="button" className="timer-show pressable" onClick={() => setShowWorkout((v) => !v)}>
          <ChevronUp size={20} className={showWorkout ? 'flip' : ''} />
          {showWorkout ? 'Hide workout' : 'Show workout'}
        </button>
      ) : (
        <span className="timer-show-space" />
      )}

      <div className={showWorkout ? 'timer-workout open' : 'timer-workout'} aria-hidden={!showWorkout}>
        <pre>{cfg.workoutText}</pre>
      </div>
    </div>
  );
}
