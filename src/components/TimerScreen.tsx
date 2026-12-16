import { useRef, useState, type CSSProperties, type UIEvent } from 'react';
import { Bell, Check, Minimize2, Minus, Palette, Pause, Play, Plus, RotateCcw, Volume2, VolumeX, X, ChevronUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { REST_COLOR, useTimer } from '../lib/timer-context';
import { formatClock, MODE_LABELS, progressAt, type TimerBlock } from '../lib/timer';
import { useFrame, useLandscape } from '../lib/useLandscape';

/** What the caption says for each phase. */
export function phaseLabel(phase: string): string {
  return phase === 'prep' ? 'Get ready' : phase === 'rest' ? 'Rest' : phase === 'work' ? 'Work' : 'Done';
}

export function phaseColor(phase: string, theme: string): string {
  return phase === 'rest' || phase === 'done' ? REST_COLOR : phase === 'prep' ? '#ffffff' : theme;
}

/** Table workouts: swipe sideways between the blocks, neighbours peek in faded, dots show the page. */
function Blocks({ blocks }: { blocks: TimerBlock[] }) {
  const [page, setPage] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const step = () => {
    const card = track.current?.firstElementChild as HTMLElement | null;
    return card ? card.offsetWidth + 12 : 0;
  };
  function onScroll(e: UIEvent<HTMLDivElement>) {
    const w = step();
    if (w) setPage(Math.max(0, Math.min(blocks.length - 1, Math.round(e.currentTarget.scrollLeft / w))));
  }
  function go(to: number) {
    const i = Math.max(0, Math.min(blocks.length - 1, to));
    track.current?.scrollTo({ left: i * step(), behavior: 'smooth' });
  }
  return (
    <div className="blocks">
      <div className="blocks-track" ref={track} onScroll={onScroll}>
        {blocks.map((b, i) => (
          <section key={i} className={i === page ? 'block-card on' : 'block-card'}>
            <span className="timer-ex-tag">{b.title}</span>
            {b.items.map((x, j) => (
              <div className="block-line" key={j}>
                <span className="block-name">{x.name}</span>
                <span className="block-target">{x.target}</span>
              </div>
            ))}
          </section>
        ))}
      </div>
      <div className="blocks-nav">
        <button type="button" className="blocks-arrow pressable" onClick={() => go(page - 1)} disabled={page === 0} aria-label="Previous block">
          <ChevronLeft size={20} />
        </button>
        <div className="blocks-dots" aria-hidden="true">
          {blocks.map((_, i) => (
            <i key={i} className={i === page ? 'on' : ''} />
          ))}
        </div>
        <button type="button" className="blocks-arrow pressable" onClick={() => go(page + 1)} disabled={page === blocks.length - 1} aria-label="Next block">
          <ChevronRight size={20} />
        </button>
      </div>
      <p className="blocks-hint">Swipe to change block</p>
    </div>
  );
}

const R = 140;
const CIRC = 2 * Math.PI * R;

/**
 * The full-screen timer. In portrait it opens only when asked for (the card is the default);
 * held sideways it always takes over, with the timer on the left and the workout and controls on the right.
 */
export default function TimerScreen() {
  const t = useTimer();
  const landscape = useLandscape();
  const [showWorkout, setShowWorkout] = useState(false);
  const arc = useRef<SVGCircleElement>(null);
  const { session, view, status } = t;

  // The ring grows on every animation frame, so it never moves in steps.
  useFrame(() => {
    if (!arc.current || !session) return;
    const p = progressAt(session.config, session.segs, t.getElapsed());
    arc.current.style.strokeDasharray = `${Math.max(0.0001, p) * CIRC} ${CIRC}`;
    arc.current.style.opacity = p < 0.002 ? '0' : '1';
  }, status === 'running');

  if (!session || !view) return null;
  const visible = landscape || t.full;

  const cfg = session.config;
  const phase = view.phase;
  const color = phaseColor(phase, t.theme);
  const intervals = cfg.mode === 'EMOM' || cfg.mode === 'TABATA';
  const exercises = cfg.exercises.filter((e) => e.trim() !== '');
  const hasExercises = intervals && exercises.length > 0;
  const blocks = cfg.mode === 'FORTIME' && cfg.blocks && cfg.blocks.length > 0 ? cfg.blocks : null;
  const listOnly = (cfg.mode === 'FORTIME' || cfg.mode === 'AMRAP') && !blocks && exercises.length > 0;
  const openEnded = cfg.mode === 'FORTIME' && cfg.work === 0;
  const nowText = phase === 'prep' ? 'Get ready' : phase === 'rest' ? 'Rest' : (view.exercise ?? '');
  const nextText = view.next ?? (phase === 'work' ? 'Finish' : '');
  // Which line of the list is current: the interval number, wrapping like the exercises do.
  const current = hasExercises && phase !== 'done' ? (Math.max(1, view.round) - 1) % exercises.length : -1;

  const SoundIcon = t.sound === 'all' ? Volume2 : t.sound === 'beeps' ? Bell : VolumeX;
  const soundLabel = t.sound === 'all' ? 'Beeps and chimes' : t.sound === 'beeps' ? 'Beeps only' : 'Sound off';

  function toggle() {
    if (status === 'running') t.pause();
    else if (status === 'paused') t.play();
    else if (status === 'idle') t.play();
  }

  const totalLine =
    phase === 'done'
      ? cfg.mode === 'AMRAP'
        ? `${t.rounds} ${t.rounds === 1 ? 'round' : 'rounds'}`
        : `Total time ${formatClock(view.workElapsed)}`
      : view.totalLeft !== null
        ? `${formatClock(view.totalLeft, true)} left in total`
        : `${formatClock(view.workElapsed, true)} so far`;

  return (
    <div className={`${visible ? 'timer-screen open' : 'timer-screen'}${blocks ? ' blocks-mode' : ''}`} style={{ '--timer': color } as CSSProperties} aria-hidden={!visible}>
      <header className="timer-top">
        <button type="button" className="timer-icon pressable" onClick={t.minimize} aria-label="Back to the small timer">
          <Minimize2 size={24} />
        </button>
        <h2 className="timer-title">
          {MODE_LABELS[cfg.mode]}
          {intervals && <span className="timer-title-round">{`${view.round}/${view.rounds}`}</span>}
        </h2>
        <div className="timer-top-right">
          <button type="button" className="timer-icon pressable" onClick={t.cycleTheme} aria-label="Change color">
            <Palette size={24} />
          </button>
          <button type="button" className="timer-icon pressable" onClick={t.cycleSound} aria-label={soundLabel}>
            <SoundIcon size={24} />
          </button>
        </div>
      </header>

      <div className="timer-left">
        <div className="timer-round">{intervals ? `${view.round}/${view.rounds}` : ' '}</div>

        <div className="timer-ring">
          <svg viewBox="0 0 300 300" className="timer-ring-svg" aria-hidden="true">
            <circle cx="150" cy="150" r={R} fill="none" stroke="#3a3a3c" strokeWidth="8" />
            <circle
              ref={arc} cx="150" cy="150" r={R} fill="none" stroke="var(--timer)" strokeWidth="8" strokeLinecap="round"
              strokeDasharray={`${Math.max(0.0001, view.progress) * CIRC} ${CIRC}`} transform="rotate(-90 150 150)"
              className="timer-arc"
            />
          </svg>
          <div className="timer-center">
            <span className="timer-phase">{blocks && phase === 'work' ? 'Workout' : openEnded && phase === 'work' ? 'Forever' : phaseLabel(phase)}</span>
            <span className="timer-digits">{phase === 'done' && !openEnded && cfg.mode !== 'FORTIME' ? '0:00' : formatClock(view.display)}</span>
            {status === 'paused' && <span className="timer-paused">Paused</span>}
          </div>
        </div>

        <p className="timer-total-line">{totalLine}</p>
      </div>

      <div className="timer-right">
        {hasExercises && phase !== 'done' && (
          <div className="timer-ex timer-ex-now-next">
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

        {blocks ? (
          <Blocks blocks={blocks} />
        ) : listOnly ? (
          <div className="timer-ex timer-ex-list list-shown">
            <span className="timer-ex-tag">Workout</span>
            {exercises.map((e, i) => (
              <div key={i} className="timer-line plain">
                <span>{i + 1}</span>
                {e}
              </div>
            ))}
          </div>
        ) : hasExercises ? (
          <div className="timer-ex timer-ex-list">
            <span className="timer-ex-tag">Workout</span>
            {/* The current exercise is always first; the others move up behind it. */}
            {exercises.map((e, i) => ({ e, n: i + 1 })).map((_, k, all) => all[(Math.max(0, current) + k) % all.length]).map((x, k) => (
              <div key={x.n} className={k === 0 && current >= 0 ? 'timer-line on' : 'timer-line'}>
                <span>{x.n}</span>
                {x.e}
              </div>
            ))}
          </div>
        ) : (
          cfg.workoutText && (
            <div className="timer-ex timer-ex-list">
              <span className="timer-ex-tag">Workout</span>
              <pre className="timer-pre">{cfg.workoutText}</pre>
            </div>
          )
        )}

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

        {cfg.mode === 'FORTIME' && status !== 'idle' && status !== 'done' && (
          <button type="button" className="timer-finish pressable" onClick={t.finish}>
            <Check size={20} /> Finish
          </button>
        )}

        <div className="timer-controls">
          <button type="button" className="timer-small pressable" onClick={t.reset} aria-label="Reset">
            <RotateCcw size={22} />
          </button>
          {status === 'done' ? (
            <button type="button" className="timer-main pressable" onClick={t.reset} aria-label="Restart">
              <RotateCcw size={30} />
            </button>
          ) : (
            <button type="button" className="timer-main pressable" onClick={toggle} aria-label={status === 'running' ? 'Pause' : 'Start'}>
              {status === 'running' ? <Pause size={30} fill="currentColor" strokeWidth={1} /> : <Play size={30} fill="currentColor" strokeWidth={1} />}
            </button>
          )}
          <button type="button" className="timer-small pressable" onClick={t.end} aria-label="End timer">
            <X size={22} />
          </button>
        </div>

        {cfg.workoutText && (
          <button type="button" className="timer-show pressable" onClick={() => setShowWorkout((v) => !v)}>
            <ChevronUp size={20} className={showWorkout ? 'flip' : ''} />
            {showWorkout ? 'Hide workout' : 'Show workout'}
          </button>
        )}
      </div>

      <div className={showWorkout && visible ? 'timer-workout open' : 'timer-workout'} aria-hidden={!showWorkout}>
        <pre>{cfg.workoutText}</pre>
      </div>
    </div>
  );
}
