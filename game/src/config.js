// Solar Apex — shared tuning constants for the sunset coastal racer.
// One clear job: every number the track, physics and renderer agree on.
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

export const SEGMENT_LENGTH = 200;
export const RUMBLE_LENGTH = 3;
export const LANES = 3;
export const ROAD_WIDTH = 2100;
export const CAMERA_HEIGHT = 1050;
export const CAMERA_DEPTH = 0.84;
export const DRAW_DISTANCE = 210;
export const FOG_DENSITY = 5;

export const TOTAL_LAPS = 3;
export const RACER_COUNT = 4;

export const MAX_SPEED = SEGMENT_LENGTH * 12;
export const ACCEL = MAX_SPEED / 4.5;
export const BRAKE = -MAX_SPEED * 1.1;
export const DECEL = -MAX_SPEED / 5;
export const OFF_ROAD_DECEL = -MAX_SPEED / 1.3;
export const OFF_ROAD_LIMIT = MAX_SPEED / 4;
export const CENTRIFUGAL = 0.32;
export const STEER_RATE = 2.1;

export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;
export const STEP = 1 / 60;

export const KMH_TOP = 322;

export const SUNSET = {
  skyTop: '#1c1038',
  skyMid: '#7b2d5e',
  skyLow: '#ff7a3d',
  horizon: '#ffb347',
  sunCore: '#fff3b0',
  sunGlow: '#ff9a3d',
  mountainFar: '#5a2a63',
  mountainNear: '#3a1c4d',
  sea: '#1d4e6b',
  seaLight: '#2f7d9e',
  sandLight: '#e8b06a',
  sandDark: '#d99a52',
  grassLight: '#7d9b4a',
  grassDark: '#6b8a3e',
  roadLight: '#4a4a55',
  roadDark: '#43434e',
  rumbleLight: '#f2ede4',
  rumbleDark: '#c22f2f',
  lane: '#f5f0dc',
  fog: '255, 150, 90',
};

export function kmh(speed) {
  return Math.round((speed / MAX_SPEED) * KMH_TOP);
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  const secs = Math.floor(total % 60);
  const millis = Math.floor((total - Math.floor(total)) * 1000);
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function easeInOut(a, b, t) {
  return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);
}

export function mulberry32(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
