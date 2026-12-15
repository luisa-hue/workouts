import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import Segmented from './Segmented';
import { useTimer } from '../lib/timer-context';
import { configTotal, DEFAULT_CONFIGS, formatClock, MODE_LABELS, TIMER_MODES, type TimerConfig, type TimerMode } from '../lib/timer';
import type { Suggestion } from '../lib/timerParse';

const PREP_CHOICES = [0, 3, 5, 10, 15, 20, 30];

/** Minutes and seconds as two small number fields. */
function DurationField({ value, onChange, label }: { value: number; onChange: (seconds: number) => void; label: string }) {
  const m = Math.floor(value / 60);
  const s = value % 60;
  const [mt, setMt] = useState(String(m));
  const [st, setSt] = useState(String(s).padStart(2, '0'));

  // Follow changes that come from outside (switching type, applying the suggestion).
  useEffect(() => {
    if (Number(mt || 0) * 60 + Number(st || 0) !== value) {
      setMt(String(m));
      setSt(String(s).padStart(2, '0'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <span className="duration" role="group" aria-label={label}>
      <input
        inputMode="numeric"
        aria-label={`${label} minutes`}
        value={mt}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 3);
          setMt(v);
          onChange(Number(v || 0) * 60 + Number(st || 0));
        }}
      />
      <span className="duration-sep">:</span>
      <input
        inputMode="numeric"
        aria-label={`${label} seconds`}
        value={st}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 2);
          setSt(v);
          onChange(Number(mt || 0) * 60 + Math.min(59, Number(v || 0)));
        }}
        onBlur={() => setSt(String(Math.min(59, Number(st || 0))).padStart(2, '0'))}
      />
    </span>
  );
}

function RoundsField({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const clamp = (n: number) => Math.min(200, Math.max(1, n));
  return (
    <span className="rounds-field">
      <button type="button" className="round-btn pressable" aria-label="Fewer" onClick={() => onChange(clamp(value - 1))}>
        <Minus size={16} />
      </button>
      <input
        inputMode="numeric"
        aria-label="Rounds"
        value={String(value)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange(clamp(Number(e.target.value.replace(/\D/g, '').slice(0, 3) || 1)))}
      />
      <button type="button" className="round-btn pressable" aria-label="More" onClick={() => onChange(clamp(value + 1))}>
        <Plus size={16} />
      </button>
    </span>
  );
}

export default function TimerForm({ initial, suggestion, onStart }: { initial: TimerConfig; suggestion?: Suggestion | null; onStart: (config: TimerConfig) => void }) {
  const timer = useTimer();
  const [cfg, setCfg] = useState<TimerConfig>(initial);
  const [exText, setExText] = useState(initial.exercises.join('\n'));

  function setMode(mode: TimerMode) {
    setCfg((c) => ({ ...DEFAULT_CONFIGS[mode], prep: c.prep, title: c.title, workoutText: c.workoutText }));
  }
  function patch(p: Partial<TimerConfig>) {
    setCfg((c) => ({ ...c, ...p }));
  }
  function applySuggestion() {
    if (!suggestion) return;
    setCfg(suggestion.config);
    setExText(suggestion.config.exercises.join('\n'));
  }

  const exercises = exText.split('\n').map((l) => l.trim()).filter(Boolean);
  const final: TimerConfig = { ...cfg, exercises: cfg.mode === 'EMOM' || cfg.mode === 'TABATA' ? exercises : [] };
  const total = configTotal(final);

  function start() {
    if (timer.session && (timer.status === 'running' || timer.status === 'paused') && !window.confirm('Replace the timer that is running?')) return;
    onStart(final);
  }

  return (
    <div className="timer-form">
      <Segmented options={TIMER_MODES} value={cfg.mode} onChange={setMode} label="Timer type" labels={MODE_LABELS} />

      {suggestion && (
        <button type="button" className="suggest-chip pressable" onClick={applySuggestion}>
          From the workout: <strong>{suggestion.label}</strong>
        </button>
      )}

      <section className="card list">
        {cfg.mode === 'AMRAP' && (
          <div className="row">
            <span>Time</span>
            <DurationField label="Time" value={cfg.work} onChange={(work) => patch({ work: Math.max(1, work) })} />
          </div>
        )}
        {cfg.mode === 'FORTIME' && (
          <div className="row">
            <span>
              Time cap<small className="row-hint">0:00 = no cap</small>
            </span>
            <DurationField label="Time cap" value={cfg.work} onChange={(work) => patch({ work })} />
          </div>
        )}
        {cfg.mode === 'EMOM' && (
          <div className="row">
            <span>Every</span>
            <DurationField label="Interval" value={cfg.work} onChange={(work) => patch({ work: Math.max(1, work) })} />
          </div>
        )}
        {cfg.mode === 'TABATA' && (
          <>
            <div className="row">
              <span>Work</span>
              <DurationField label="Work" value={cfg.work} onChange={(work) => patch({ work: Math.max(1, work) })} />
            </div>
            <div className="row">
              <span>Rest</span>
              <DurationField label="Rest" value={cfg.rest} onChange={(rest) => patch({ rest })} />
            </div>
          </>
        )}
        {(cfg.mode === 'EMOM' || cfg.mode === 'TABATA') && (
          <div className="row">
            <span>Rounds</span>
            <RoundsField value={cfg.rounds} onChange={(rounds) => patch({ rounds })} />
          </div>
        )}
        <label className="row">
          <span>Countdown</span>
          <select className="inline-select" value={cfg.prep} onChange={(e) => patch({ prep: Number(e.target.value) })}>
            {PREP_CHOICES.map((p) => (
              <option key={p} value={p}>
                {p === 0 ? 'None' : `${p} seconds`}
              </option>
            ))}
          </select>
        </label>
      </section>

      {(cfg.mode === 'EMOM' || cfg.mode === 'TABATA') && (
        <label className="log-field">
          <span className="field-label">What to do in each interval (optional)</span>
          <textarea
            rows={Math.min(8, Math.max(3, exercises.length + 1))}
            value={exText}
            onChange={(e) => setExText(e.target.value)}
            placeholder={'One line per interval, in order.\n800m Row\n60m Burpee Broad Jump'}
          />
        </label>
      )}

      <p className="timer-total">
        {Number.isFinite(total) ? `Total ${formatClock(total)}` : 'No time cap'}
        {cfg.prep > 0 ? ` + ${cfg.prep}s countdown` : ''}
      </p>
      <button type="button" className="primary-btn pressable" onClick={start}>
        Start
      </button>
    </div>
  );
}
