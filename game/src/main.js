// Solar Apex — game loop and wiring: canvas setup, phases (title, countdown,
// race, paused, finished), input, sound, and the ?shot= screenshot presets.
import { Input } from './input.js';
import { Race } from './race.js';
import { SoundEngine } from './audio.js';
import { buildTrack } from './track.js';
import { render } from './render.js';
import { stageShot } from './shots.js';
import { STEP, VIEW_HEIGHT, VIEW_WIDTH, clamp } from './config.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_WIDTH;
canvas.height = VIEW_HEIGHT;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shotName = params.get('shot');

const track = buildTrack(seed);
const race = new Race(track);
// The title screen frames the grid from behind the line, like the start shot.
race.player.z = -3000;
const input = new Input(canvas);
const sound = new SoundEngine();

const game = {
  phase: 'title',
  countdownLeft: 3,
  countdownTimer: 0,
  countdownLabel: '3',
  now: 0,
  steer: 0,
  braking: false,
  muted: false,
  shotMode: Boolean(shotName),
  frozen: false,
};

function startCountdown() {
  race.reset();
  game.phase = 'countdown';
  game.countdownLeft = 3;
  game.countdownTimer = 0;
  game.countdownLabel = '3';
  sound.countdown(false);
}

function beginRace() {
  game.phase = 'race';
  game.countdownLabel = 'GO!';
  sound.countdown(true);
  setTimeout(() => {
    if (game.phase === 'race') game.countdownLabel = '';
  }, 700);
}

function finishRace() {
  game.phase = 'finished';
  sound.lapChime();
}

function update(dt) {
  game.now += dt;
  if (game.phase === 'title') {
    // Attract mode: the camera drifts slowly toward the grid, framing the
    // gantry and the rivals ahead, then eases back to the start of the move.
    race.player.z += 40 * dt;
    if (race.player.z > -2600) race.player.z = -3000;
    if (input.wasPressed('enter', ' ')) {
      sound.unlock();
      startCountdown();
    }
    return;
  }
  if (game.phase === 'countdown') {
    game.countdownTimer += dt;
    const step = Math.floor(game.countdownTimer);
    if (step < 3) {
      const label = String(3 - step);
      if (label !== game.countdownLabel) {
        game.countdownLabel = label;
        sound.countdown(false);
      }
    } else {
      beginRace();
    }
    return;
  }
  if (game.phase === 'paused') {
    if (input.wasPressed('p', 'escape')) game.phase = 'race';
    if (input.wasPressed('r')) {
      race.reset();
      startCountdown();
    }
    return;
  }
  if (game.phase === 'finished') {
    if (input.wasPressed('r', 'enter', ' ')) {
      race.reset();
      startCountdown();
    }
    return;
  }
  // Racing.
  if (input.wasPressed('p', 'escape')) {
    game.phase = 'paused';
    return;
  }
  if (input.wasPressed('r')) {
    race.reset();
    startCountdown();
    return;
  }
  if (input.wasPressed('m')) {
    game.muted = sound.toggleMute();
  }
  const steer = input.steer;
  game.steer += clamp(steer - game.steer, -dt * 6, dt * 6);
  game.braking = input.brake;
  const beforeLap = race.player.lap;
  race.step(dt, { throttle: input.throttle, brake: input.brake, steer });
  if (race.player.lap !== beforeLap && !race.finished) sound.lapChime();
  if (race.player.bumped) sound.bump();
  sound.setEngine(
    clamp(race.player.speed / 2400, 0, 1),
    race.player.skidding,
    race.player.offRoad,
    true,
  );
  if (race.finished) finishRace();
}

function frame(timestamp) {
  const dt = Math.min(1 / 30, STEP);
  if (!game.frozen) update(dt);
  render(ctx, race, {
    phase: game.phase,
    countdownLabel: game.countdownLabel,
    now: game.now,
    steer: game.steer,
    braking: game.braking,
    muted: game.muted,
  });
  input.endFrame();
  requestAnimationFrame(frame);
}

// Screenshot presets: stage a real race state, draw it once, freeze it.
if (shotName) {
  const staged = stageShot(shotName, race);
  game.phase = staged.phase;
  game.countdownLabel = staged.countdownLabel || '';
  game.now = 12.4;
  game.steer = shotName === 'corner' ? 0.7 : 0.15;
  game.braking = shotName === 'corner';
  game.frozen = true;
  race.player.skidding = shotName === 'corner';
  render(ctx, race, {
    phase: game.phase,
    countdownLabel: game.countdownLabel,
    now: game.now,
    steer: game.steer,
    braking: game.braking,
    muted: false,
  });
  window.__shotReady = true;
} else {
  window.__shotReady = false;
  requestAnimationFrame(frame);
}

// Debug hook for headless playtests: the live race state, read-only shapes.
window.__solar = {
  get phase() {
    return game.phase;
  },
  get lap() {
    return race.playerLap;
  },
  get position() {
    return race.playerPosition;
  },
  get speed() {
    return race.player.speed;
  },
  get time() {
    return race.time;
  },
  get finished() {
    return race.finished;
  },
  get playerZ() {
    return race.player.z;
  },
  startRace() {
    sound.unlock();
    startCountdown();
  },
  autopilotStep() {
    race.step(STEP, race.autopilot());
    if (race.finished) game.phase = 'finished';
    return race.player.lap;
  },
};
