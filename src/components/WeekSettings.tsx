import { useEffect, useState } from 'react';
import { useWeek } from '../lib/week-context';
import { DAY_NAMES, SOURCE_DAYS, TRAINING_DAYS, type WeekPlan } from '../lib/week';
import { PROGRAMS, type Program } from '../types';

/** One select value per training day: "off" or "BUILD:2". */
type Draft = Record<number, string>;

const OFF = 'off';

/** Before anything is saved, start from the standard week: BUILD of the same day, weekend off. */
function standardDraft(): Draft {
  const d: Draft = {};
  for (const t of TRAINING_DAYS) d[t] = t <= 5 ? `BUILD:${t}` : OFF;
  return d;
}

function toDraft(plan: WeekPlan | null): Draft {
  if (!plan) return standardDraft();
  const d: Draft = {};
  for (const t of TRAINING_DAYS) {
    const e = plan[t];
    d[t] = e ? `${e.program}:${e.day}` : OFF;
  }
  return d;
}

function toPlan(draft: Draft): WeekPlan {
  const plan: WeekPlan = {};
  for (const t of TRAINING_DAYS) {
    const v = draft[t];
    if (!v || v === OFF) continue;
    const [program, day] = v.split(':');
    plan[t] = { program: program as Program, day: Number(day) };
  }
  return plan;
}

const same = (a: Draft, b: Draft) => TRAINING_DAYS.every((t) => a[t] === b[t]);

function friendly(message: string): string {
  return message.includes('week_plan')
    ? 'The My week table is missing in Supabase. Run supabase/schema.sql in the SQL Editor, then reload the app.'
    : message;
}

export default function WeekSettings() {
  const week = useWeek();
  const [draft, setDraft] = useState<Draft>(() => toDraft(week.plan));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Follow the saved plan when it loads or changes.
  useEffect(() => setDraft(toDraft(week.plan)), [week.plan]);

  const saved = toDraft(week.plan);
  const changed = !same(draft, saved);
  const anyTraining = TRAINING_DAYS.some((t) => draft[t] !== OFF);
  const canSave = anyTraining && (changed || !week.plan);

  async function run(action: () => Promise<void>, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage({ kind: 'ok', text: done });
    } catch (e) {
      setMessage({ kind: 'error', text: friendly(e instanceof Error ? e.message : 'Something went wrong.') });
    } finally {
      setBusy(false);
    }
  }

  function onReset() {
    if (!window.confirm('Go back to the standard schedule? Your saved week will be removed.')) return;
    void run(async () => {
      await week.reset();
      setDraft(standardDraft());
    }, 'Back to the standard schedule.');
  }

  return (
    <>
      <h2 className="section-title">My week</h2>
      <section className="card">
        <p className="card-text">
          Choose the workout you do each day. The app opens on it, and you can still browse the standard BUILD and SHRED days.
        </p>
        <div className="list week-list">
          {TRAINING_DAYS.map((t) => (
            <label key={t} className="row">
              <span>{DAY_NAMES[t]}</span>
              <select
                className="inline-select"
                value={draft[t]}
                onChange={(e) => setDraft((d) => ({ ...d, [t]: e.target.value }))}
                aria-label={`Workout on ${DAY_NAMES[t]}`}
              >
                <option value={OFF}>Off</option>
                {PROGRAMS.map((p) => (
                  <optgroup key={p} label={p}>
                    {SOURCE_DAYS.map((s) => (
                      <option key={s} value={`${p}:${s}`}>
                        {p} {DAY_NAMES[s]}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          ))}
        </div>

        {message && <p className={message.kind === 'error' ? 'error' : 'status'}>{message.text}</p>}
        {week.error && !message && <p className="error">{friendly(week.error)}</p>}

        <button
          type="button"
          className="primary-btn pressable week-save"
          disabled={busy || !canSave}
          onClick={() => void run(() => week.save(toPlan(draft)), 'Saved. The app will open on your week.')}
        >
          {busy ? 'Saving…' : week.plan ? 'Save changes' : 'Save my week'}
        </button>
        {week.plan && (
          <button type="button" className="secondary-btn pressable week-reset" disabled={busy} onClick={onReset}>
            Back to standard schedule
          </button>
        )}
      </section>
    </>
  );
}
