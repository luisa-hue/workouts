import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { buildCues, buildSegments, segmentsEnd, viewAt, type Cue, type Segment, type TimerConfig, type View } from './timer';
import { beep, SOUND_MODES, speak, stopSpeaking, unlockAudio, type SoundMode } from './timerAudio';

export type TimerStatus = 'idle' | 'running' | 'paused' | 'done';

export const TIMER_THEMES = ['#ff00ff', '#fa114f', '#92e82a', '#1eeaef', '#ff9f0a', '#ffffff'];
export const REST_COLOR = '#92e82a';

interface Session {
  config: TimerConfig;
  segs: Segment[];
  cues: Cue[];
}

interface Clock {
  /** Milliseconds already elapsed before the current run. */
  base: number;
  /** When the current run started, or null while stopped. */
  startedAt: number | null;
}

interface TimerState {
  session: Session | null;
  status: TimerStatus;
  /** The full-screen timer is showing. */
  open: boolean;
  view: View | null;
  /** Seconds since play, including the countdown. */
  elapsed: number;
  /** Rounds counted by hand (AMRAP). */
  rounds: number;
  sound: SoundMode;
  theme: string;
  begin: (config: TimerConfig) => void;
  play: () => void;
  pause: () => void;
  reset: () => void;
  /** For Time: stop the clock. */
  finish: () => void;
  /** Hide the full screen; a running timer keeps going. */
  minimize: () => void;
  expand: () => void;
  /** Throw the timer away. */
  end: () => void;
  addRound: (delta: number) => void;
  cycleSound: () => void;
  cycleTheme: () => void;
}

const Ctx = createContext<TimerState | null>(null);
const SOUND_KEY = 'workouts.timer.sound';
const THEME_KEY = 'workouts.timer.theme';

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return (allowed as readonly string[]).includes(v ?? '') ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
}

export function TimerProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<TimerStatus>('idle');
  const [open, setOpen] = useState(false);
  const [clock, setClock] = useState<Clock>({ base: 0, startedAt: null });
  const [now, setNow] = useState(() => Date.now());
  const [rounds, setRounds] = useState(0);
  const [sound, setSound] = useState<SoundMode>(() => read(SOUND_KEY, SOUND_MODES, 'all'));
  const [theme, setTheme] = useState<string>(() => read(THEME_KEY, TIMER_THEMES, TIMER_THEMES[0]));

  // Refs so the 100 ms tick always sees the latest values.
  const sessionRef = useRef(session);
  const clockRef = useRef(clock);
  const soundRef = useRef(sound);
  const cueIndex = useRef(0);
  sessionRef.current = session;
  clockRef.current = clock;
  soundRef.current = sound;

  const elapsedNow = useCallback((at: number) => {
    const c = clockRef.current;
    return (c.base + (c.startedAt === null ? 0 : at - c.startedAt)) / 1000;
  }, []);

  const tick = useCallback(() => {
    const s = sessionRef.current;
    if (!s || clockRef.current.startedAt === null) return;
    const at = Date.now();
    const elapsed = elapsedNow(at);
    setNow(at);

    while (cueIndex.current < s.cues.length) {
      const cue = s.cues[cueIndex.current];
      if (cue.at > elapsed + 0.3) break; // beeps are scheduled up to 0.3 s ahead, so they land on time
      cueIndex.current++;
      if (cue.at < elapsed - 1) continue; // missed while the screen was off: do not play stale beeps
      const mode = soundRef.current;
      if (mode === 'off') continue;
      if (cue.kind === 'say') {
        if (mode === 'all' && cue.text) speak(cue.text);
      } else {
        beep(cue.kind, Math.max(0, cue.at - elapsed));
      }
    }

    const end = segmentsEnd(s.segs);
    if (Number.isFinite(end) && elapsed >= end) {
      setClock({ base: end * 1000, startedAt: null });
      setStatus('done');
    }
  }, [elapsedNow]);

  useEffect(() => {
    if (status !== 'running') return;
    const id = window.setInterval(tick, 100);
    tick();
    return () => window.clearInterval(id);
  }, [status, tick]);

  // Keep the screen on while the timer runs.
  useEffect(() => {
    if (status !== 'running') return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        const l = await navigator.wakeLock?.request('screen');
        if (!l) return;
        if (cancelled) void l.release();
        else lock = l;
      } catch {
        /* not allowed or not supported */
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void request();
    };
    void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, [status]);

  const begin = useCallback((config: TimerConfig) => {
    stopSpeaking();
    const segs = buildSegments(config);
    setSession({ config, segs, cues: buildCues(segs) });
    cueIndex.current = 0;
    setClock({ base: 0, startedAt: null });
    setRounds(0);
    setStatus('idle');
    setOpen(true);
  }, []);

  const play = useCallback(() => {
    unlockAudio();
    const at = Date.now();
    setClock((c) => ({ base: c.base, startedAt: at }));
    setNow(at);
    setStatus('running');
  }, []);

  const pause = useCallback(() => {
    stopSpeaking();
    const at = Date.now();
    setClock((c) => ({ base: c.base + (c.startedAt === null ? 0 : at - c.startedAt), startedAt: null }));
    setStatus('paused');
  }, []);

  const reset = useCallback(() => {
    stopSpeaking();
    cueIndex.current = 0;
    setClock({ base: 0, startedAt: null });
    setRounds(0);
    setStatus('idle');
  }, []);

  const finish = useCallback(() => {
    stopSpeaking();
    const at = Date.now();
    setClock((c) => ({ base: c.base + (c.startedAt === null ? 0 : at - c.startedAt), startedAt: null }));
    setStatus('done');
  }, []);

  const end = useCallback(() => {
    stopSpeaking();
    setSession(null);
    setStatus('idle');
    setOpen(false);
    setClock({ base: 0, startedAt: null });
    setRounds(0);
  }, []);

  const minimize = useCallback(() => {
    setOpen(false);
    // A timer that never started, or already finished, has nothing to keep.
    if (statusRef.current === 'idle' || statusRef.current === 'done') end();
  }, [end]);
  const statusRef = useRef(status);
  statusRef.current = status;

  const expand = useCallback(() => setOpen(true), []);
  const addRound = useCallback((delta: number) => setRounds((r) => Math.max(0, r + delta)), []);

  const cycleSound = useCallback(() => {
    const next = SOUND_MODES[(SOUND_MODES.indexOf(soundRef.current) + 1) % SOUND_MODES.length];
    setSound(next);
    write(SOUND_KEY, next);
    if (next !== 'all') stopSpeaking();
  }, []);

  const cycleTheme = useCallback(() => {
    setTheme((t) => {
      const next = TIMER_THEMES[(TIMER_THEMES.indexOf(t) + 1) % TIMER_THEMES.length];
      write(THEME_KEY, next);
      return next;
    });
  }, []);

  const elapsed = status === 'running' ? elapsedNow(now) : clock.base / 1000;
  const view = useMemo(() => (session ? viewAt(session.config, session.segs, elapsed) : null), [session, elapsed]);

  const value: TimerState = {
    session, status, open, view, elapsed, rounds, sound, theme,
    begin, play, pause, reset, finish, minimize, expand, end, addRound, cycleSound, cycleTheme,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTimer(): TimerState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTimer must be used inside TimerProvider');
  return v;
}
