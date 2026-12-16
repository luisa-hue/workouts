import { progressAt, buildCues, buildSegments, configTotal, DEFAULT_CONFIGS, formatClock, viewAt, type TimerConfig } from '../src/lib/timer.ts';
import { extractExercises, listLines, suggestTimer } from '../src/lib/timerParse.ts';

let fail = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { fail++; console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want)); }
};
const cfg = (over: Partial<TimerConfig>): TimerConfig => ({ ...DEFAULT_CONFIGS[over.mode ?? 'EMOM'], ...over });

// ---- clock format
eq('clock', [formatClock(75), formatClock(600), formatClock(3725), formatClock(5, true)], ['1:15', '10:00', '1:02:05', '00:05']);

// ---- segments
const emom = cfg({ mode: 'EMOM', prep: 10, work: 150, rounds: 4 });
const es = buildSegments(emom);
eq('emom segments', es.map((s) => [s.kind, s.start, s.dur, s.round]), [['prep', 0, 10, 0], ['work', 10, 150, 1], ['work', 160, 150, 2], ['work', 310, 150, 3], ['work', 460, 150, 4]]);
eq('emom total', configTotal(emom), 600);
const tab = cfg({ mode: 'TABATA' });
eq('tabata count', buildSegments(tab).filter((s) => s.kind === 'work').length, 8);
eq('tabata no rest after last', buildSegments({ ...tab, prep: 0 }).at(-1)?.kind, 'work');
eq('tabata total', configTotal(tab), 8 * 20 + 7 * 10);
eq('fortime no cap', buildSegments(cfg({ mode: 'FORTIME', prep: 0 }))[0].dur, Infinity);

// ---- view
let v = viewAt(emom, es, 3);
eq('prep view', [v.phase, v.display], ['prep', 7]);
v = viewAt(emom, es, 10);
eq('work start', [v.phase, v.display, v.round, v.rounds, v.totalLeft], ['work', 150, 1, 4, 600]);
v = viewAt(emom, es, 13);
eq('work 3s in (screenshot: 02:27, total 09:57)', [v.display, v.totalLeft], [147, 597]);
v = viewAt(emom, es, 160.2);
eq('round 2', [v.round, v.display], [2, 150]);
v = viewAt(emom, es, 610);
eq('done', v.phase, 'done');
const ft = cfg({ mode: 'FORTIME', prep: 0, work: 0 });
v = viewAt(ft, buildSegments(ft), 75.9);
eq('for time counts up', [v.display, v.totalLeft], [75, null]);

// ---- exercises on screen
const ex = cfg({ mode: 'EMOM', prep: 10, work: 60, rounds: 4, exercises: ['A', 'B', 'C'] });
const xs = buildSegments(ex);
eq('prep shows first as next', [xs[0].exercise, xs[0].next], [undefined, 'A']);
eq('exercises cycle', xs.filter((s) => s.kind === 'work').map((s) => s.exercise), ['A', 'B', 'C', 'A']);
eq('next exercise', xs.filter((s) => s.kind === 'work').map((s) => s.next), ['B', 'C', 'A', undefined]);

// ---- cues
const two = buildCues(buildSegments(cfg({ mode: 'EMOM', prep: 10, work: 120, rounds: 2 })));
eq('2 min set cues', two.filter((c) => c.kind === 'chime').map((c) => [c.at, c.chime]), [[70, 'half'], [120, 'ten'], [190, 'half'], [240, 'ten']].map(([a, t]) => [a, t]).filter(() => true).length ? [[70, 'half'], [120, 'ten'], [190, 'half'], [240, 'ten']] : []);
eq('3 min set says 1 minute', buildCues(buildSegments(cfg({ mode: 'AMRAP', prep: 0, work: 180 }))).filter((c) => c.kind === 'chime').map((c) => [c.at, c.chime]), [[90, 'half'], [120, 'minute'], [170, 'ten']]);
eq('1 min set: half and ten', buildCues(buildSegments(cfg({ mode: 'EMOM', prep: 0, work: 60, rounds: 1 }))).filter((c) => c.kind === 'chime').map((c) => c.chime), ['half', 'ten']);
eq('20 s set: no chimes', buildCues(buildSegments(cfg({ mode: 'EMOM', prep: 0, work: 20, rounds: 1 }))).filter((c) => c.kind === 'chime').length, 0);
eq('tabata work 20s: no voice', buildCues(buildSegments(tab)).some((c) => c.kind === 'chime'), false);
const pc = buildCues(buildSegments(cfg({ mode: 'EMOM', prep: 10, work: 60, rounds: 2 })));
eq('countdown 3-2-1 then go', pc.filter((c) => c.at <= 10).map((c) => [c.at, c.kind]), [[7, 'tick'], [8, 'tick'], [9, 'tick'], [10, 'go']]);
eq('last cue is end', pc.at(-1), { at: 130, kind: 'end' });
eq('ticks before next interval', pc.filter((c) => c.at > 60 && c.at <= 70).map((c) => [c.at, c.kind]), [[67, 'tick'], [68, 'tick'], [69, 'tick'], [70, 'go']]);
eq('tabata rest cue', buildCues(buildSegments({ ...tab, prep: 0 })).filter((c) => c.at >= 20 && c.at <= 30).map((c) => [c.at, c.kind]), [[20, 'rest'], [27, 'tick'], [28, 'tick'], [29, 'tick'], [30, 'go']].filter(() => true).length ? [[20, 'rest'], [27, 'tick'], [28, 'tick'], [29, 'tick'], [30, 'go']] : []);

// ---- suggestions
const s = (title: string, text: string) => suggestTimer(title, text);
const lab = (title: string, text: string) => s(title, text)?.label ?? null;
eq('HRX intervals (screenshot)', lab('HRX INTERVALS', "Perform SOLO or in PAIRS\n\nEvery 4 Min x 8 Set's\n\n(1) 800/1000m Row\n\n(2) 60m Burpee Broad Jump"), 'EMOM 4:00 × 8');
eq('HRX exercises', s('HRX INTERVALS', "Every 4 Min x 8 Set's\n(1) 800/1000m Row\n(2) 60m Burpee Broad Jump\n(3) 800/1000m Ski\n(4) 100m Sled Push@Moderate Weight\n(5) 60 Wall Ball@4/6kg\n(6) 800m Run\n(7) 60m BW Walking Lunges\n(8) 1600/2000m Bike Erg")?.config.exercises.length, 8);
eq('2:30 x 4 sets', lab('', '2:30min x 4 sets'), 'EMOM 2:30 × 4');
eq('3 min x 5 sets', lab('', '3 min x 5 sets of: 10 burpees'), 'EMOM 3:00 × 5');
eq('every 90 sec', lab('', 'Every 90 sec for 6 rounds'), 'EMOM 1:30 × 6');
eq('every 2:30 x 4', lab('', 'Every 2:30 x 4'), 'EMOM 2:30 × 4');
eq('EMOM 12', lab('EMOM 12', ''), 'EMOM 1:00 × 12');
eq('12 min EMOM', lab('', '12 min EMOM'), 'EMOM 1:00 × 12');
eq('E2MOM 10', lab('', 'E2MOM 10'), 'EMOM 2:00 × 5');
eq('E3MOM x 5', lab('', 'E3MOM x 5'), 'EMOM 3:00 × 5');
eq('EMOM no number', lab('EMOM', ''), 'EMOM 1:00 × 10');
eq('AMRAP 12', lab('', 'AMRAP 12'), 'AMRAP 12:00');
eq('AMRAP 20 min', lab('', 'AMRAP 20 min: 5 pull-ups'), 'AMRAP 20:00');
eq('20 min AMRAP', lab('', '20 min AMRAP'), 'AMRAP 20:00');
eq('amrap quote', lab('', "AMRAP 8'"), 'AMRAP 8:00');
eq('as many rounds', lab('', 'As many rounds as possible in 15 min'), 'AMRAP 15:00');
eq('tabata plain', lab('Tabata', ''), 'Tabata 0:20 / 0:10 × 8');
eq('tabata custom', lab('', '40 sec on / 20 sec off x 6'), 'Tabata 0:40 / 0:20 × 6');
eq('for time', lab('', 'For Time\n21-15-9 Thrusters'), 'For Time');
eq('for time cap', lab('', 'For time (time cap: 12 min)'), 'For Time, cap 12:00');
eq('cap before', lab('', 'For time, 15 min cap'), 'For Time, cap 15:00');
eq('plain strength: no timer', lab('Back Squat', '5 x 5 @ 75%\nRest 2 min between sets'), null);
eq('5x3 not time', lab('', '5 x 3 sets of deadlifts'), null);
eq('empty', s('', ''), null);
eq('amrap beats every', lab('', 'AMRAP 12: 5 burpees\nEvery 4 min x 3 sets'), 'AMRAP 12:00');
eq('amrap lists the movements', s('', 'AMRAP 12\n(1) a\n(2) b')?.config.exercises, ['a', 'b']);

// ---- exercise extraction
eq('numbered', extractExercises('Every 2 min\n1) Pull-ups\n2) Push-ups\n3) Squats'), ['Pull-ups', 'Push-ups', 'Squats']);
eq('min lines', extractExercises('EMOM 10\nMin 1: 5 Power Cleans\nMin 2: 10 Burpees'), ['5 Power Cleans', '10 Burpees']);
eq('odd even', extractExercises('EMOM 10\nOdd: 12 Cal Row\nEven: 10 Burpees'), ['12 Cal Row', '10 Burpees']);
eq('letters', extractExercises('A) Run 200m\nB) Rest'), ['Run 200m', 'Rest']);
eq('one item is not a list', extractExercises('1) Only one'), []);
eq('times are not items', extractExercises('10:00 warm up\n12:30 work'), []);

// A series without a numbered list: the lines under "Every" become one entry for every interval.
{
  const pull = suggestTimer('PULL STRENGTH', 'Every 2:30 x 4 Sets\n\n6 Pull-ups@RPE 8 - Add weight, perform at bodyweight or use band to achieve rep scheme based on your strength.\n\nThen;\n\n3 Sets -\n10 KB SDHP@24/32kg\n20s MAX Effort Erg');
  eq('series: mode', pull?.config.mode, 'EMOM');
  eq('series: every 2:30 x 4', [pull?.config.work, pull?.config.rounds], [150, 4]);
  eq('series: one tidy entry', pull?.config.exercises, ['6 Pull-ups@RPE 8\n3 Sets\n10 KB SDHP@24/32kg\n20s MAX Effort Erg']);
}
console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILED`);
// Open For Time: the ring turns once in two hours.
{
  const open = cfg({ mode: 'FORTIME', prep: 0, work: 0 });
  eq('open ring at 1 h', progressAt(open, buildSegments(open), 3600), 0.5);
}
// AMRAP and For Time list the movements as written.
{
  const am = suggestTimer('ENGINE', 'AMRAP 12\n10 Wall Balls@9/6kg\n8 Burpees over the Bar\n6 Pull-ups');
  eq('amrap mode', am?.config.mode, 'AMRAP');
  eq('amrap lines', am?.config.exercises, ['10 Wall Balls@9/6kg', '8 Burpees over the Bar', '6 Pull-ups']);
  eq('list drops header and Then', listLines('For Time\nThen;\n21 Thrusters -\n21 Pull-ups'), ['21 Thrusters', '21 Pull-ups']);
}
process.exit(fail ? 1 : 0);
