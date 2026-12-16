import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Plus, X } from 'lucide-react';
import Segmented from './Segmented';
import { PickerPanel, WheelColumn, type WheelOption } from './Wheel';
import { useTimer } from '../lib/timer-context';
import { configTotal, DEFAULT_CONFIGS, formatClock, MODE_LABELS, TIMER_MODES, type TimerConfig, type TimerMode } from '../lib/timer';
import type { Suggestion } from '../lib/timerParse';

/** A text box that grows with its text; the keyboard must not hide it, so it scrolls itself into view on focus. */
function LineInput({ value, onChange, label, inputRef }: { value: string; onChange: (v: string) => void; label: string; inputRef: (el: HTMLTextAreaElement | null) => void }) {
  const el = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    if (!el.current) return;
    el.current.style.height = '0px';
    el.current.style.height = `${el.current.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={(node) => {
        el.current = node;
        inputRef(node);
      }}
      rows={1}
      value={value}
      aria-label={label}
      placeholder="Exercise"
      onChange={(e) => onChange(e.target.value)}
      onFocus={(e) => {
        const target = e.currentTarget;
        // Wait for the keyboard to finish opening, then bring the box to the middle of what is left.
        window.setTimeout(() => target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350);
      }}
    />
  );
}

const PREP_CHOICES = [0, 3, 5, 10, 15, 20, 30];

function range(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let v = from; v <= to; v += step) out.push(v);
  return out;
}

type DurationKind = 'every' | 'work' | 'rest' | 'amrap' | 'cap';

/** The times a wheel offers: fine steps for short times, coarser for long ones (15 s to 3 min, 30 s to 5 min, then 1 min). */
function durationValues(kind: DurationKind, current: number): number[] {
  let base: number[];
  switch (kind) {
    case 'every':
      base = [...range(15, 180, 15), ...range(210, 300, 30), ...range(360, 1800, 60)];
      break;
    case 'work':
      base = [...range(5, 60, 5), ...range(75, 180, 15), ...range(210, 300, 30), ...range(360, 600, 60)];
      break;
    case 'rest':
      base = [0, ...range(5, 60, 5), ...range(75, 180, 15), ...range(210, 300, 30)];
      break;
    case 'amrap':
      base = [...range(60, 300, 30), ...range(360, 5400, 60)];
      break;
    case 'cap':
      base = [0, ...range(60, 300, 30), ...range(360, 5400, 60)];
      break;
  }
  return Array.from(new Set([...base, current])).sort((a, b) => a - b);
}

function durationLabel(kind: DurationKind, v: number): string {
  if (v === 0) return kind === 'cap' ? 'No cap' : 'None';
  return formatClock(v);
}

/** Minutes and seconds typed in, for a time the wheel does not offer. */
function DurationField({ value, onChange, label }: { value: number; onChange: (seconds: number) => void; label: string }) {
  const m = Math.floor(value / 60);
  const s = value % 60;
  const [mt, setMt] = useState(String(m));
  const [st, setSt] = useState(String(s).padStart(2, '0'));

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

interface Col {
  key: 'work' | 'rest' | 'rounds';
  label: string;
  kind?: DurationKind;
}

function columnsFor(mode: TimerMode): Col[] {
  switch (mode) {
    case 'AMRAP':
      return [{ key: 'work', label: 'Time', kind: 'amrap' }];
    case 'FORTIME':
      return [{ key: 'work', label: 'Time cap', kind: 'cap' }];
    case 'EMOM':
      return [{ key: 'work', label: 'Every', kind: 'every' }, { key: 'rounds', label: 'Rounds' }];
    case 'TABATA':
      return [{ key: 'work', label: 'Work', kind: 'work' }, { key: 'rest', label: 'Rest', kind: 'rest' }, { key: 'rounds', label: 'Rounds' }];
  }
}

function clockTime(secondsFromNow: number): string {
  return new Date(Date.now() + secondsFromNow * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export default function TimerForm({ initial, suggestion, onStart }: { initial: TimerConfig; suggestion?: Suggestion | null; onStart: (config: TimerConfig) => void }) {
  const timer = useTimer();
  const [cfg, setCfg] = useState<TimerConfig>(initial);
  const [exOn, setExOn] = useState(initial.exercises.some((e) => e.trim() !== ''));
  const [lines, setLines] = useState<string[]>(initial.exercises);
  const [picker, setPicker] = useState(false);
  const [custom, setCustom] = useState(false);
  const lineRefs = useRef<(HTMLTextAreaElement | null)[]>([]);

  const intervals = cfg.mode === 'EMOM' || cfg.mode === 'TABATA';
  const forTime = cfg.mode === 'FORTIME';
  const forever = forTime && cfg.work === 0;
  const listable = intervals || forTime || cfg.mode === 'AMRAP';
  const cols = columnsFor(cfg.mode);

  function setMode(mode: TimerMode) {
    setCfg((c) => ({ ...DEFAULT_CONFIGS[mode], prep: c.prep, title: c.title, workoutText: c.workoutText, blocks: c.blocks }));
  }
  function patch(p: Partial<TimerConfig>) {
    setCfg((c) => ({ ...c, ...p }));
  }
  function applySuggestion() {
    if (!suggestion) return;
    setCfg({ ...suggestion.config, title: cfg.title, workoutText: cfg.workoutText });
    setLines(suggestion.config.exercises);
    setExOn(suggestion.config.exercises.length > 0);
  }
  function addLine() {
    // The new row is on screen and focused inside the tap, so the keyboard opens straight away.
    flushSync(() => setLines((ls) => [...ls, '']));
    lineRefs.current[lineRefs.current.length - 1]?.focus();
  }
  function toggleEx() {
    if (!exOn && lines.length === 0) {
      flushSync(() => {
        setLines(['']);
        setExOn(true);
      });
      lineRefs.current[0]?.focus();
      return;
    }
    setExOn((on) => !on);
  }

  const exercises = lines.map((l) => l.trim()).filter(Boolean);
  const final: TimerConfig = { ...cfg, exercises: listable && exOn ? exercises : [] };
  const total = configTotal(final);
  const noCap = !Number.isFinite(total);

  const roundOptions: WheelOption[] = useMemo(() => {
    const max = Math.max(100, cfg.rounds);
    return Array.from({ length: max }, (_, i) => {
      const n = i + 1;
      const t = configTotal({ ...cfg, rounds: n });
      return { value: n, label: `${n} · ${formatClock(t)}` };
    });
  }, [cfg]);

  function pillText(c: Col): string {
    if (c.key === 'rounds') return String(cfg.rounds);
    return forTime && forever ? 'Off' : durationLabel(c.kind as DurationKind, cfg[c.key]);
  }
  function setCol(c: Col, v: number) {
    if (c.key === 'rounds') patch({ rounds: v });
    else if (c.key === 'work') patch({ work: cfg.mode === 'FORTIME' ? v : Math.max(1, v) });
    else patch({ rest: v });
  }

  const sub =
    cfg.mode === 'EMOM'
      ? `${cfg.rounds} rounds × ${formatClock(cfg.work)}`
      : cfg.mode === 'TABATA'
        ? `${cfg.rounds} rounds × ${formatClock(cfg.work)} work, ${formatClock(cfg.rest)} rest`
        : cfg.mode === 'AMRAP'
          ? 'As many rounds as possible'
          : noCap
            ? 'No end. Stop it when you finish.'
            : 'Counts up, stops at the cap';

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
        {forTime && (
          <div className="row">
            <span>
              Forever
              <small className="row-hint">Counts up with no end</small>
            </span>
            <button type="button" role="switch" aria-checked={forever} aria-label="Forever" className={forever ? 'tswitch on' : 'tswitch'} onClick={() => patch({ work: forever ? 1200 : 0 })}>
              <span />
            </button>
          </div>
        )}
        {cols.map((c) => (
          <div className={forTime && forever ? 'row dim' : 'row'} key={c.key}>
            <span>
              {c.label}
            </span>
            <button type="button" className="pick-pill pressable" disabled={forTime && forever} onClick={() => { setCustom(false); setPicker(true); }} aria-label={`${c.label}: ${pillText(c)}`}>
              {pillText(c)}
            </button>
          </div>
        ))}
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

      <div className="total-card">
        <div>
          <p className="total-label">This will take</p>
          <p className="total-sub">
            {sub}
            {!noCap ? ` · done at ${clockTime(cfg.prep + total)}` : ''}
          </p>
        </div>
        <p className="total-time">{noCap ? '∞' : formatClock(total, true)}</p>
      </div>

      {listable && (
        <section className="ex-section">
          <div className="ex-head">
            <div>
              <p className="ex-title">{intervals ? 'Exercises per interval' : 'Show exercises'}</p>
              <p className="ex-sub">{exOn ? (intervals ? 'Shown on the timer as now and next' : 'Listed on the full screen timer') : 'Off: the timer shows only the time'}</p>
            </div>
            <button type="button" role="switch" aria-checked={exOn} aria-label="Use exercises" className={exOn ? 'tswitch on' : 'tswitch'} onClick={toggleEx}>
              <span />
            </button>
          </div>
          {exOn && (
            <div className="card list ex-list">
              {lines.map((line, i) => (
                <div className="ex-row" key={i}>
                  <span className="ex-num">{i + 1}</span>
                  <LineInput
                    value={line}
                    label={`Interval ${i + 1}`}
                    inputRef={(node) => {
                      lineRefs.current[i] = node;
                    }}
                    onChange={(v) => setLines((ls) => ls.map((l, j) => (j === i ? v : l)))}
                  />
                  <button type="button" className="ex-del pressable" aria-label={`Remove interval ${i + 1}`} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>
                    <X size={16} />
                  </button>
                </div>
              ))}
              <button type="button" className="ex-add pressable" onClick={addLine}>
                <Plus size={16} /> Add line
              </button>
            </div>
          )}
        </section>
      )}

      <button type="button" className="primary-btn timer-start pressable" onClick={start}>
        Start
      </button>

      <PickerPanel open={picker} title={cols.map((c) => c.label).join(' · ')} onClose={() => setPicker(false)}>
        <div className="wheel-wrap">
          <div className="wheel-band" />
          <div className="wheel-heads">
            {cols.map((c) => (
              <span key={c.key}>{c.label}</span>
            ))}
          </div>
          <div className="wheel-cols">
            {cols.map((c) => {
              const options: WheelOption[] =
                c.key === 'rounds'
                  ? roundOptions
                  : durationValues(c.kind as DurationKind, cfg[c.key]).map((v) => ({ value: v, label: durationLabel(c.kind as DurationKind, v) }));
              return <WheelColumn key={c.key + cfg.mode} label={c.label} options={options} value={cfg[c.key]} onChange={(v) => setCol(c, v)} />;
            })}
          </div>
        </div>
        <button type="button" className="link-btn wheel-custom" onClick={() => setCustom((v) => !v)}>
          Set custom time
        </button>
        {custom && (
          <div className="wheel-custom-fields">
            {cols
              .filter((c) => c.kind)
              .map((c) => (
                <div className="row" key={c.key}>
                  <span>{c.label}</span>
                  <DurationField label={c.label} value={cfg[c.key as 'work' | 'rest']} onChange={(v) => setCol(c, v)} />
                </div>
              ))}
          </div>
        )}
        <p className="wheel-note">15 s steps up to 3:00, 30 s up to 5:00, then 1 min. Rounds shows the total time.</p>
      </PickerPanel>
    </div>
  );
}
