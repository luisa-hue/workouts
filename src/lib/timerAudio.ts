import type { CueKind } from './timer';

export type SoundMode = 'all' | 'beeps' | 'off';
export const SOUND_MODES: SoundMode[] = ['all', 'beeps', 'off'];

/**
 * How the timer shares the phone's audio.
 * mix: plays on top of Spotify and others (they keep playing), but the ring/silent switch mutes it.
 * loud: ignores the silent switch, but iOS pauses other audio while the timer is open.
 * A web app cannot do both at once; that needs a native app.
 */
export type AudioRoute = 'mix' | 'loud';
export const AUDIO_ROUTES: AudioRoute[] = ['mix', 'loud'];
const ROUTE_KEY = 'workouts.timer.route';

export function getAudioRoute(): AudioRoute {
  try {
    const v = localStorage.getItem(ROUTE_KEY);
    if (v === 'mix' || v === 'loud') return v;
  } catch {
    /* storage unavailable */
  }
  return 'mix';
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
  try {
    window.speechSynthesis?.speak(new SpeechSynthesisUtterance(''));
  } catch {
    /* speech unavailable */
  }
}

function tone(freq: number, startIn: number, dur: number, gain: number): void {
  if (!ctx) return;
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
export function beep(kind: Exclude<CueKind, 'say'>, delay: number): void {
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

export function speak(text: string): void {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = 1;
    u.volume = 1;
    const voice = synth.getVoices().find((v) => v.lang === 'en-US') ?? synth.getVoices().find((v) => v.lang.startsWith('en'));
    if (voice) u.voice = voice;
    synth.speak(u);
  } catch {
    /* speech unavailable */
  }
}

export function stopSpeaking(): void {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* speech unavailable */
  }
}
