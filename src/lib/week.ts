import { addDays, isoWeekday, mondayOf } from './dates';
import type { Resolved, Schedule } from './schedule';
import { PROGRAMS, type Program } from '../types';

/**
 * "My week": the order the user actually trains in.
 * Each training day (1 = Mon ... 7 = Sun) points at a standard workout of the same week:
 * a program and the weekday it was written for (1 = Mon ... 5 = Fri).
 * Example: Monday -> BUILD Tuesday, Tuesday -> SHRED Wednesday.
 */
export interface PlanEntry {
  program: Program;
  day: number;
}
export type WeekPlan = Partial<Record<number, PlanEntry>>;

export const TRAINING_DAYS = [1, 2, 3, 4, 5, 6, 7];
export const SOURCE_DAYS = [1, 2, 3, 4, 5];
export const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const DAY_SHORT = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Reads whatever came from storage and keeps only valid entries. Returns null when nothing is planned. */
export function sanitizePlan(raw: unknown): WeekPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const out: WeekPlan = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const dow = Number(k);
    if (!Number.isInteger(dow) || dow < 1 || dow > 7) continue;
    const e = v as { program?: unknown; day?: unknown } | null;
    if (!e || typeof e !== 'object') continue;
    const program = PROGRAMS.find((p) => p === e.program);
    const day = Number(e.day);
    if (!program || !Number.isInteger(day) || day < 1 || day > 5) continue;
    out[dow] = { program, day };
  }
  return Object.keys(out).length > 0 ? out : null;
}

export interface Planned {
  entry: PlanEntry;
  /** The calendar date the standard schedule gives this workout (same week as the requested date). */
  standard: string;
  /** What to show for it, or null when that program has no workout for the standard date. */
  resolved: Resolved | null;
}

/** What the plan says to train on a date, or null when the date is not a training day. */
export function resolvePlanned(plan: WeekPlan, schedules: Record<Program, Schedule>, date: string): Planned | null {
  const entry = plan[isoWeekday(date)];
  if (!entry) return null;
  const standard = addDays(mondayOf(date), entry.day - 1);
  return { entry, standard, resolved: schedules[entry.program].resolve(standard) };
}

/** Closest date before (dir -1) or after (dir 1) with a planned workout, looking at most two weeks out. */
export function stepPlanned(plan: WeekPlan, schedules: Record<Program, Schedule>, from: string, dir: 1 | -1): string | null {
  for (let i = 1; i <= 14; i++) {
    const d = addDays(from, dir * i);
    if (resolvePlanned(plan, schedules, d)?.resolved) return d;
  }
  return null;
}
