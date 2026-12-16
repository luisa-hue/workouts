/**
 * Workout timer engine (pure, no browser APIs).
 * A config becomes a list of timed segments; the clock position gives the view; the segments give the sound cues.
 */

export type TimerMode = 'AMRAP' | 'FORTIME' | 'EMOM' | 'TABATA';
export const TIMER_MODES: TimerMode[] = ['AMRAP', 'FORTIME', 'EMOM', 'TABATA'];
export const MODE_LABELS: Record<TimerMode, string> = { AMRAP: 'AMRAP', FORTIME: 'For Time', EMOM: 'EMOM', TABATA: 'Tabata' };

/** A block of a table workout (set, bi-set, tri-set...) shown on the full screen timer. */
export interface TimerBlock {
  title: string;
  items: { name: string; target: string }[];
}

export interface TimerConfig {
  mode: TimerMode;
  /** Countdown before the start, in seconds (0 = none). */
  prep: number;
  /** AMRAP: total time. For Time: time cap (0 = no cap). EMOM: the interval. Tabata: work time. */
  work: number;
  /** Tabata: rest between work intervals. */
  rest: number;
  /** EMOM and Tabata: number of intervals. */
  rounds: number;
  /** EMOM and Tabata: what to do in each interval, repeating when there are fewer than intervals. */
  exercises: string[];
  title?: string;
  workoutText?: string;
  /** Table workouts: blocks the person swipes between on the full screen. */
  blocks?: TimerBlock[];
}

export const DEFAULT_CONFIGS: Record<TimerMode, TimerConfig> = {
  AMRAP: { mode: 'AMRAP', prep: 10, work: 600, rest: 0, rounds: 1, exercises: [] },
  FORTIME: { mode: 'FORTIME', prep: 10, work: 0, rest: 0, rounds: 1, exercises: [] },
  EMOM: { mode: 'EMOM', prep: 10, work: 60, rest: 0, rounds: 10, exercises: [] },
  TABATA: { mode: 'TABATA', prep: 10, work: 20, rest: 10, rounds: 8, exercises: [] },
};

export interface Segment {
  kind: 'prep' | 'work' | 'rest';
  /** Seconds from the moment play is pressed. */
  start: number;
  /** Seconds. Infinity for For Time without a cap. */
  dur: number;
  /** 1-based interval number (0 during the countdown). */
  round: number;
  exercise?: string;
  /** What comes in the next work interval. */
  next?: string;
}

export function buildSegments(cfg: TimerConfig): Segment[] {
  const segs: Segment[] = [];
  let t = 0;
  const push = (kind: Segment['kind'], dur: number, round: number, exercise?: string, next?: string) => {
    segs.push({ kind, start: t, dur, round, exercise, next });
    t += dur;
  };
  const ex = cfg.exercises.filter((e) => e.trim() !== '');
  const exAt = (i: number) => (ex.length > 0 ? ex[i % ex.length] : undefined);

  if (cfg.prep > 0) push('prep', cfg.prep, 0, undefined, exAt(0));

  if (cfg.mode === 'AMRAP') {
    push('work', Math.max(1, cfg.work), 1);
  } else if (cfg.mode === 'FORTIME') {
    push('work', cfg.work > 0 ? cfg.work : Infinity, 1);
  } else {
    const rounds = Math.max(1, Math.round(cfg.rounds));
    const interval = Math.max(1, cfg.work);
    const rest = cfg.mode === 'TABATA' ? Math.max(0, cfg.rest) : 0;
    for (let r = 1; r <= rounds; r++) {
      push('work', interval, r, exAt(r - 1), r < rounds ? exAt(r) : undefined);
      if (rest > 0 && r < rounds) push('rest', rest, r, undefined, exAt(r));
    }
  }
  return segs;
}

/** Whole time of the workout part (without the countdown). Infinity for an open For Time. */
export function workTotal(segs: Segment[]): number {
  return segs.filter((s) => s.kind !== 'prep').reduce((sum, s) => sum + s.dur, 0);
}

export function segmentsEnd(segs: Segment[]): number {
  const last = segs[segs.length - 1];
  return last ? last.start + last.dur : 0;
}

export interface View {
  phase: 'prep' | 'work' | 'rest' | 'done';
  seg: Segment | null;
  /** The big number, in whole seconds. */
  display: number;
  /** Fraction of the current segment that has passed, 0 to 1. */
  progress: number;
  round: number;
  rounds: number;
  /** Small number: time left in the whole workout, or null for an open For Time. */
  totalLeft: number | null;
  /** Seconds since the work started (the countdown does not count). */
  workElapsed: number;
  exercise?: string;
  next?: string;
}

export function viewAt(cfg: TimerConfig, segs: Segment[], t: number): View {
  const rounds = cfg.mode === 'EMOM' || cfg.mode === 'TABATA' ? Math.max(1, Math.round(cfg.rounds)) : 1;
  const prepLen = segs[0]?.kind === 'prep' ? segs[0].dur : 0;
  const total = workTotal(segs);
  const workElapsed = Math.max(0, t - prepLen);
  const end = segmentsEnd(segs);
  const countUp = cfg.mode === 'FORTIME';

  if (t >= end || segs.length === 0) {
    const last = [...segs].reverse().find((s) => s.kind === 'work') ?? null;
    return {
      phase: 'done', seg: last, display: countUp ? Math.floor(Math.min(workElapsed, total)) : 0, progress: 1,
      round: rounds, rounds, totalLeft: 0, workElapsed: Math.min(workElapsed, total), exercise: undefined, next: undefined,
    };
  }

  const seg = segs.find((s) => t >= s.start && t < s.start + s.dur) ?? segs[segs.length - 1];
  const segElapsed = Math.max(0, t - seg.start);
  const segLeft = seg.dur - segElapsed;
  const progress = Number.isFinite(seg.dur) ? Math.min(1, segElapsed / seg.dur) : 0;
  const totalLeft = Number.isFinite(total) ? Math.max(0, total - workElapsed) : null;
  const display = countUp && seg.kind === 'work' ? Math.floor(segElapsed) : Math.ceil(segLeft - 1e-9);

  return {
    phase: seg.kind, seg, display, progress, round: Math.max(seg.round, seg.kind === 'prep' ? 1 : 0), rounds,
    totalLeft: totalLeft === null ? null : Math.ceil(totalLeft - 1e-9), workElapsed, exercise: seg.exercise, next: seg.next,
  };
}

/** Seconds for one turn of the ring when the timer has no end. */
export const OPEN_RING = 7200;

/** Progress of the current interval, 0 to 1, continuous (not rounded to whole seconds). */
export function progressAt(cfg: TimerConfig, segs: Segment[], t: number): number {
  const v = viewAt(cfg, segs, t);
  if (v.phase === 'done') return 1;
  // With no end to count towards (For Time without a cap) the ring turns once in two hours.
  if (v.seg && !Number.isFinite(v.seg.dur)) return (((t - v.seg.start) % OPEN_RING) + OPEN_RING) % OPEN_RING / OPEN_RING;
  return v.progress;
}

export type ChimeKind = 'half' | 'minute' | 'ten';
export type CueKind = 'tick' | 'go' | 'rest' | 'end' | 'chime';
export interface Cue {
  at: number;
  kind: CueKind;
  chime?: ChimeKind;
}

/**
 * The sounds, in order: short beeps for the last 3 seconds of every interval, a long beep when work starts,
 * a lower one when rest starts, a double beep at the very end, and chimes for longer intervals:
 * half way (30 s or more), 1 minute left (3 min or more), 10 seconds left (30 s or more).
 */
export function buildCues(segs: Segment[]): Cue[] {
  const cues: Cue[] = [];
  segs.forEach((s) => {
    if (s.kind === 'work') cues.push({ at: s.start, kind: 'go' });
    if (s.kind === 'rest') cues.push({ at: s.start, kind: 'rest' });
    if (!Number.isFinite(s.dur)) return;
    const end = s.start + s.dur;
    if (s.dur >= 4) for (const k of [3, 2, 1]) cues.push({ at: end - k, kind: 'tick' });
    if (s.kind === 'work') {
      if (s.dur >= 30) cues.push({ at: s.start + s.dur / 2, kind: 'chime', chime: 'half' });
      if (s.dur >= 180) cues.push({ at: end - 60, kind: 'chime', chime: 'minute' });
      if (s.dur >= 30) cues.push({ at: end - 10, kind: 'chime', chime: 'ten' });
    }
  });
  const finish = segmentsEnd(segs);
  if (Number.isFinite(finish) && segs.length > 0) cues.push({ at: finish, kind: 'end' });
  return cues.sort((a, b) => a.at - b.at);
}

/** 75 -> "1:15", 600 -> "10:00", 3725 -> "1:02:05". */
export function formatClock(sec: number, pad = false): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${h}:${two(m)}:${two(r)}`;
  return pad ? `${two(m)}:${two(r)}` : `${m}:${two(r)}`;
}

export function configTotal(cfg: TimerConfig): number {
  return workTotal(buildSegments({ ...cfg, prep: 0 }));
}

/** Short description, e.g. "EMOM 4:00 × 8" or "Tabata 0:20 / 0:10 × 8". */
export function describeConfig(cfg: TimerConfig): string {
  switch (cfg.mode) {
    case 'AMRAP':
      return `AMRAP ${formatClock(cfg.work)}`;
    case 'FORTIME':
      return cfg.work > 0 ? `For Time, cap ${formatClock(cfg.work)}` : 'For Time';
    case 'EMOM':
      return `EMOM ${formatClock(cfg.work)} × ${cfg.rounds}`;
    case 'TABATA':
      return `Tabata ${formatClock(cfg.work)} / ${formatClock(cfg.rest)} × ${cfg.rounds}`;
  }
}
