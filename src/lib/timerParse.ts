import { DEFAULT_CONFIGS, describeConfig, type TimerConfig } from './timer';

/**
 * Finds the timer a workout asks for, from its title and text.
 * Conservative on purpose: when it is not sure it returns null and the Timer button just opens a blank timer.
 */
export interface Suggestion {
  config: TimerConfig;
  label: string;
}

const UNIT_MIN = "(?:min(?:ute)?s?|mins?|m(?![a-z])|')";
const UNIT_SEC = '(?:sec(?:ond)?s?|secs?|s(?![a-z])|")';
const DUR = '(\\d+:\\d{2}|\\d+)';

/** "2:30" -> 150, "4" with minutes -> 240, "90" with seconds -> 90. */
function seconds(token: string, unit: string | undefined, defaultUnit: 'min' | 'sec' = 'min'): number {
  if (token.includes(':')) {
    const [m, s] = token.split(':').map(Number);
    return m * 60 + s;
  }
  const n = Number(token);
  const u = (unit ?? '').toLowerCase();
  if (u === '' ) return defaultUnit === 'min' ? n * 60 : n;
  return /^(sec|s$|")/.test(u) ? n : n * 60;
}

function normalise(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[×]/g, 'x')
    .replace(/\s+/g, ' ');
}

/** Numbered or lettered lines ("(1) Row", "2. Burpees", "Min 3: Squats", "Odd: x / Even: y"). */
export function extractExercises(text: string): string[] {
  const items: { key: number; text: string }[] = [];
  const odd: string[] = [];
  const even: string[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    let m = /^(?:min(?:ute)?s?\.?\s*)?\(?(\d{1,2})\s*[).:\]\-–]\s*(.+)$/i.exec(line);
    if (m && !/^\d{1,2}\s*[:]\s*\d{2}\b/.test(line)) {
      items.push({ key: Number(m[1]), text: m[2].trim() });
      continue;
    }
    m = /^\(?([a-f])\s*[).:\-–]\s*(.+)$/i.exec(line);
    if (m) {
      items.push({ key: m[1].toLowerCase().charCodeAt(0) - 96, text: m[2].trim() });
      continue;
    }
    m = /^(odd|even)(?:\s*min(?:ute)?s?)?\s*[:\-–]\s*(.+)$/i.exec(line);
    if (m) (m[1].toLowerCase() === 'odd' ? odd : even).push(m[2].trim());
  }
  if (items.length >= 2) {
    const sorted = [...items].sort((a, b) => a.key - b.key);
    return sorted.map((i) => i.text.replace(/\s+/g, ' '));
  }
  if (odd.length > 0 && even.length > 0) return [odd.join(' + '), even.join(' + ')];
  return [];
}

/**
 * When the workout has no numbered list, the whole series is what you do in every interval:
 * the lines under the "Every ..." header, tidied, as one entry.
 */
export function seriesText(text: string): string[] {
  const lines: string[] = [];
  for (const raw of text.split('\n')) {
    let line = raw.trim();
    if (!line) continue;
    if (/^every\b/i.test(line) || /\be\d*mom\b/i.test(line) || /^then\s*[;:.,-]*$/i.test(line)) continue;
    line = line.replace(/\s*[-–:;]\s*$/, '');
    if (line.length > 40) line = line.replace(/\s[-–]\s.*$/, '');
    if (line) lines.push(line);
  }
  return lines.length > 0 ? [lines.join('\n')] : [];
}

/**
 * For AMRAP and For Time the movements are listed as they are written, one per line, without the timer header.
 */
export function listLines(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split('\n')) {
    let line = raw.trim().replace(/^[-•*]\s*/, '');
    if (!line) continue;
    if (/^(amrap|for[ -]?time|every|e\d*mom|emom|tabata|time ?cap|cap)\b/i.test(line)) continue;
    if (/^then\s*[;:.,-]*$/i.test(line)) continue;
    if (/^(perform|score|note|rest)\b/i.test(line) && line.length > 40) continue;
    line = line.replace(/\s*[-–:;]\s*$/, '');
    if (line) out.push(line);
  }
  return out.slice(0, 12);
}

function make(base: Partial<TimerConfig> & Pick<TimerConfig, 'mode'>, title: string, text: string, withExercises: boolean): Suggestion {
  const config: TimerConfig = {
    ...DEFAULT_CONFIGS[base.mode],
    ...base,
    exercises: withExercises
      ? (extractExercises(text).length > 0 ? extractExercises(text) : seriesText(text))
      : extractExercises(text).length > 0
        ? extractExercises(text)
        : listLines(text),
    title: title.trim() || undefined,
    workoutText: [title.trim(), text.trim()].filter(Boolean).join('\n\n') || undefined,
  };
  config.rounds = Math.min(200, Math.max(1, Math.round(config.rounds)));
  return { config, label: describeConfig(config) };
}

export function suggestTimer(title: string | null | undefined, body: string | null | undefined): Suggestion | null {
  const rawTitle = (title ?? '').trim();
  const rawText = (body ?? '').trim();
  if (!rawTitle && !rawText) return null;
  const t = normalise(`${rawTitle}\n${rawText}`.replace(/\n/g, ' \n '));
  const flat = t.replace(/\n/g, ' ');
  let m: RegExpExecArray | null;

  // Tabata, with or without "20 on / 10 off" details.
  const onOff = new RegExp(`${DUR}\\s*${UNIT_SEC}?\\s*(?:on|work)\\s*[/,&+-]?\\s*(?:and\\s*)?${DUR}\\s*${UNIT_SEC}?\\s*(?:off|rest)(?:\\s*(?:x|for)\\s*(\\d+))?`);
  m = onOff.exec(flat);
  if (m) {
    return make({ mode: 'TABATA', work: seconds(m[1], 's', 'sec'), rest: seconds(m[2], 's', 'sec'), rounds: m[3] ? Number(m[3]) : 8 }, rawTitle, rawText, true);
  }
  if (/\btabata\b/.test(flat)) return make({ mode: 'TABATA' }, rawTitle, rawText, true);

  // E2MOM 10 (10 minutes in total) or E3MOM x 5 (5 rounds).
  m = /\be(\d+)mom\b\s*(?:(x)\s*)?(?:for\s*)?(\d+)?/.exec(flat);
  if (m) {
    const every = Number(m[1]);
    const n = m[3] ? Number(m[3]) : 0;
    const rounds = n === 0 ? 10 : m[2] ? n : Math.max(1, Math.floor(n / every));
    return make({ mode: 'EMOM', work: every * 60, rounds }, rawTitle, rawText, true);
  }

  // EMOM 12, EMOM x 12, EMOM for 12 min, 12 min EMOM.
  if (/\bemom\b/.test(flat)) {
    const after = new RegExp(`\\bemom\\b\\s*(?:for|x|-|:|of)?\\s*(\\d+)\\s*${UNIT_MIN}?`).exec(flat);
    const before = new RegExp(`(\\d+)\\s*${UNIT_MIN}?\\s*emom\\b`).exec(flat);
    const total = after ? Number(after[1]) : before ? Number(before[1]) : 10;
    return make({ mode: 'EMOM', work: 60, rounds: total }, rawTitle, rawText, true);
  }

  // AMRAP 12, 12 min AMRAP, as many rounds as possible in 12 min.
  const amrapAfter = new RegExp(`amrap\\s*(?:in|of|for|-|:)?\\s*${DUR}\\s*(${UNIT_MIN})?`).exec(flat);
  const amrapBefore = new RegExp(`${DUR}\\s*${UNIT_MIN}\\s*amrap`).exec(flat);
  const amrapWords = new RegExp(`as many (?:rounds|reps)[a-z ]*?as possible\\s*(?:in|of|for)?\\s*${DUR}\\s*(${UNIT_MIN})?`).exec(flat);
  const am = amrapAfter ?? amrapBefore ?? amrapWords;
  if (am) return make({ mode: 'AMRAP', work: seconds(am[1], am[2] ?? 'min') }, rawTitle, rawText, false);

  // Every 4 min x 8 sets, every 90 sec for 6 rounds, every 2:30 x 4.
  m = new RegExp(`every\\s+${DUR}\\s*(${UNIT_MIN}|${UNIT_SEC})?\\s*(?:x|for|,)?\\s*(\\d+)\\s*(?:set'?s?|rounds?|times?|x)?`).exec(flat);
  if (m && Number(m[3]) >= 1) {
    return make({ mode: 'EMOM', work: seconds(m[1], m[2]), rounds: Number(m[3]) }, rawTitle, rawText, true);
  }

  // 2:30 min x 4 sets, 3 min x 5 rounds (needs a unit or a colon so "5 x 3 sets" is not read as time).
  m = new RegExp(`(\\d+:\\d{2}|\\d+\\s*(?:${UNIT_MIN}|${UNIT_SEC}))\\s*(${UNIT_MIN}|${UNIT_SEC})?\\s*x\\s*(\\d+)\\s*(?:set'?s?|rounds?)`).exec(flat);
  if (m) {
    const numeric = /^(\d+:\d{2}|\d+)/.exec(m[1])![1];
    const unit = /[a-z'"]+$/.exec(m[1].replace(/\s+/g, ''))?.[0] ?? m[2];
    return make({ mode: 'EMOM', work: seconds(numeric, unit || m[2]), rounds: Number(m[3]) }, rawTitle, rawText, true);
  }

  // For time, optionally with a cap.
  if (/\bfor[ -]time\b/.test(flat)) {
    const cap =
      new RegExp(`(?:time\\s*cap|cap)\\s*(?:of|at|:|-)?\\s*${DUR}\\s*(${UNIT_MIN})?`).exec(flat) ??
      new RegExp(`${DUR}\\s*${UNIT_MIN}\\s*(?:time\\s*)?cap`).exec(flat);
    return make({ mode: 'FORTIME', work: cap ? seconds(cap[1], cap[2] ?? 'min') : 0 }, rawTitle, rawText, false);
  }
  return null;
}
