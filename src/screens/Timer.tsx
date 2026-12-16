import { useState } from 'react';
import Segmented from '../components/Segmented';
import TimerForm from '../components/TimerForm';
import { getAudioRoute, setAudioRoute, type AudioRoute } from '../lib/timerAudio';
import { useTimer } from '../lib/timer-context';
import { DEFAULT_CONFIGS, describeConfig, TIMER_MODES, type TimerConfig } from '../lib/timer';

const LAST_KEY = 'workouts.timer.last';

/** The timer used last time, so the usual one is a tap away. */
function loadLast(): TimerConfig {
  try {
    const raw = JSON.parse(localStorage.getItem(LAST_KEY) ?? 'null') as Partial<TimerConfig> | null;
    if (raw && TIMER_MODES.includes(raw.mode as never)) {
      const base = DEFAULT_CONFIGS[raw.mode as TimerConfig['mode']];
      const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);
      return {
        ...base,
        prep: num(raw.prep, base.prep),
        work: num(raw.work, base.work),
        rest: num(raw.rest, base.rest),
        rounds: Math.max(1, num(raw.rounds, base.rounds)),
        exercises: Array.isArray(raw.exercises) ? raw.exercises.filter((e): e is string => typeof e === 'string') : [],
      };
    }
  } catch {
    /* ignore a broken value */
  }
  return DEFAULT_CONFIGS.EMOM;
}

export default function TimerTab() {
  const timer = useTimer();
  const [initial] = useState(loadLast);
  const [route, setRoute] = useState<AudioRoute>(getAudioRoute);
  const active = timer.session && timer.status !== 'idle' ? timer.session.config : null;

  return (
    <main>
      <header className="page-head">
        <div>
          <h1 className="large-title">Timer</h1>
          <p className="subtitle">AMRAP, For Time, EMOM and Tabata.</p>
        </div>
      </header>

      {active && (
        <section className="card timer-active">
          <p className="timer-active-title">
            {timer.status === 'done' ? 'Finished' : timer.status === 'paused' ? 'Paused' : timer.status === 'idle' ? 'Ready' : 'Running'}: {describeConfig(active)}
          </p>
          <div className="timer-active-actions">
            <button type="button" className="secondary-btn pressable" onClick={timer.expand}>
              Open
            </button>
            <button type="button" className="secondary-btn pressable" onClick={timer.end}>
              End
            </button>
          </div>
        </section>
      )}

      <TimerForm
        initial={initial}
        onStart={(config) => {
          try {
            localStorage.setItem(LAST_KEY, JSON.stringify({ ...config, title: undefined, workoutText: undefined }));
          } catch {
            /* storage unavailable */
          }
          timer.begin(config);
        }}
      />

      <section className="card timer-audio">
        <p className="timer-active-title">Sound with music</p>
        <Segmented
          options={['mix', 'loud'] as AudioRoute[]}
          value={route}
          label="Sound with music"
          labels={{ mix: 'Like a game', loud: 'Plays on silent' }}
          onChange={(r) => {
            setRoute(r);
            setAudioRoute(r);
          }}
        />
        <p className="row-hint">
          {route === 'loud'
            ? 'Beeps and chimes play even when the ring switch is on silent. They should not pause your music; tell me if they do.'
            : 'Plays on top of your music like a game does, but the ring switch on silent mutes it.'}
        </p>
      </section>
    </main>
  );
}
