import type { ChimeKind, CueKind } from './timer';

export type SoundMode = 'all' | 'beeps' | 'off';
export const SOUND_MODES: SoundMode[] = ['all', 'beeps', 'off'];

/**
 * How the timer plays its sounds.
 * loud (default): through the media channel, so the ring/silent switch does not mute it. Plain sounds (no speech)
 * did not pause Spotify in testing.
 * mix: as a game would, on top of other audio, but the ring/silent switch mutes it.
 */
export type AudioRoute = 'mix' | 'loud';
export const AUDIO_ROUTES: AudioRoute[] = ['mix', 'loud'];
const ROUTE_KEY = 'workouts.timer.route2';

export function getAudioRoute(): AudioRoute {
  try {
    const v = localStorage.getItem(ROUTE_KEY);
    if (v === 'mix' || v === 'loud') return v;
  } catch {
    /* storage unavailable */
  }
  return 'loud';
}

export function setAudioRoute(route: AudioRoute): void {
  try {
    localStorage.setItem(ROUTE_KEY, route);
  } catch {
    /* storage unavailable */
  }
  applyRoute();
}

function applyRoute(): void {
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = getAudioRoute() === 'loud' ? 'playback' : 'ambient';
  } catch {
    /* not supported */
  }
}

let ctx: AudioContext | null = null;

/** Call from a tap (play). iOS only lets audio start after a user gesture. */
export function unlockAudio(): void {
  applyRoute();
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.02);
  } catch {
    /* audio unavailable */
  }
}

/** iOS can suspend the audio context (screen lock, a call, a route change): wake it before a sound. */
function ready(): boolean {
  if (!ctx) return false;
  if (ctx.state !== 'running') void ctx.resume();
  return true;
}

function tone(freq: number, startIn: number, dur: number, gain: number): void {
  if (!ready() || !ctx) return;
  const t0 = ctx.currentTime + Math.max(0, startIn);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.setValueAtTime(gain, t0 + Math.max(0.01, dur - 0.04));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** The classic gym beeps. `delay` is how many seconds from now it should sound. */
export function beep(kind: Exclude<CueKind, 'chime'>, delay: number): void {
  switch (kind) {
    case 'tick':
      tone(880, delay, 0.15, 0.55);
      break;
    case 'go':
      tone(1320, delay, 0.75, 0.65);
      break;
    case 'rest':
      tone(660, delay, 0.4, 0.55);
      break;
    case 'end':
      tone(1320, delay, 0.35, 0.65);
      tone(1320, delay + 0.5, 0.8, 0.65);
      break;
  }
}

/** Soft bell: a sine with a quick attack and a long decay, plus a quiet octave on top. */
function bell(freq: number, startIn: number, dur: number, gain: number): void {
  if (!ready() || !ctx) return;
  const t0 = ctx.currentTime + Math.max(0, startIn);
  for (const [mult, level] of [[1, 1], [2, 0.18]] as const) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq * mult;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain * level, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }
}

/**
 * Chimes for long intervals. They replace the spoken calls: speech makes iOS pause the music, plain sounds do not.
 * half: two slow notes going up. minute: one long bell. ten: three quick notes going up.
 */
export function chime(kind: ChimeKind, delay: number): void {
  switch (kind) {
    case 'half':
      bell(659, delay, 0.9, 0.5);
      bell(880, delay + 0.28, 1.2, 0.5);
      break;
    case 'minute':
      bell(784, delay, 1.8, 0.55);
      break;
    case 'ten':
      bell(523, delay, 0.5, 0.5);
      bell(659, delay + 0.13, 0.5, 0.5);
      bell(784, delay + 0.26, 0.9, 0.5);
      break;
  }
}
