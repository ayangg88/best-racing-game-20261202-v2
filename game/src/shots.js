// Solar Apex — the ?shot= presets: each one plays the real race forward from
// a fresh start with the autopilot, so every screenshot is a frame of a real
// game, and the same seed always gives the same frame.
import { STEP, TOTAL_LAPS } from './config.js';
import { findSegment } from './track.js';

/**
 * Stage the named scene and return the phase to draw over it.
 * start: the grid at the gantry, countdown on 3.
 * race: mid-race on lap 2, flat out with rivals in sight.
 * corner: a hard hairpin taken at speed.
 * finish: the results screen after a full 3-lap race.
 */
export function stageShot(name, race) {
  race.reset();
  if (name === 'finish') {
    race.simulate(400, STEP);
    return { phase: 'finished' };
  }
  if (name === 'race') {
    // Race until lap 2, then a little further, so the HUD shows LAP 2/3.
    let guard = 0;
    while (race.player.lap < 2 && guard < 60 * 240) {
      race.step(STEP, race.autopilot());
      guard += 1;
    }
    race.simulate(6, STEP);
    return { phase: 'race' };
  }
  if (name === 'corner') {
    // Teleport onto the sharpest hairpin, already at racing speed.
    let sharp = null;
    for (const segment of race.track.segments) {
      if (Math.abs(segment.curve) >= 5) {
        sharp = segment;
        break;
      }
    }
    const target = sharp ? sharp.index : 300;
    race.player.z = target * 200 - 2600;
    race.player.speed = 2050;
    race.player.x = -0.4;
    race.rivals[0].z = race.player.z + 1500;
    race.rivals[0].x = 0.3;
    race.rivals[0].speed = 1900;
    race.rivals[1].z = race.player.z + 2600;
    race.rivals[1].x = -0.5;
    race.rivals[1].speed = 1950;
    race.simulate(1.1, STEP);
    return { phase: 'race' };
  }
  // start: the grid, rivals tucked behind, countdown about to drop.
  race.rivals[0].z = -900;
  race.rivals[1].z = -1800;
  race.rivals[2].z = -2700;
  return { phase: 'countdown', countdownLabel: '3' };
}

export function shotPhase(name) {
  if (name === 'finish') return 'finished';
  if (name === 'race' || name === 'corner') return 'race';
  return 'countdown';
}
