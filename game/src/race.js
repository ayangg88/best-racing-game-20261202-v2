// Solar Apex — the race itself: player physics, rival AI with rubber-band
// pacing, lap timing, live positions, collisions and the finish.
import {
  ACCEL, BRAKE, CENTRIFUGAL, DECEL, MAX_SPEED, OFF_ROAD_DECEL, OFF_ROAD_LIMIT,
  PLAYER_Z, RUMBLE_LENGTH, SEGMENT_LENGTH, STEER_RATE, TOTAL_LAPS, clamp,
} from './config.js';
import { findSegment } from './track.js';

const RIVAL_DEFS = [
  { name: 'VEX', color: '#19c2b8', dark: '#0d7a74', speed: 0.945, lane: -0.55 },
  { name: 'NOVA', color: '#8b5cf6', dark: '#5b34b8', speed: 0.925, lane: 0.5 },
  { name: 'KIP', color: '#a3e635', dark: '#65a30d', speed: 0.9, lane: 0.1 },
];

export const PLAYER_COLOR = '#ff5a1f';
export const PLAYER_DARK = '#c22e0a';

function makeRival(def, index) {
  return {
    name: def.name,
    color: def.color,
    dark: def.dark,
    baseSpeed: def.speed,
    lane: def.lane,
    z: (index + 1) * 700,
    x: def.lane,
    speed: 0,
    lap: 1,
    finished: false,
    finishTime: null,
    wobble: index * 1.7,
  };
}

/** Total distance covered: lap progress plus laps already banked. */
function totalDistance(car, trackLength) {
  if (car.finished) return TOTAL_LAPS * trackLength + (100000 - car.finishTime);
  // A car still behind the start line counts negative, never a wrapped lap.
  const z = car.z < 0 ? car.z : car.z % trackLength;
  return (car.lap - 1) * trackLength + z;
}

export class Race {
  constructor(track) {
    this.track = track;
    this.reset();
  }

  reset() {
    this.player = {
      z: 0,
      x: 0,
      speed: 0,
      lap: 1,
      lapStart: 0,
      lastLap: null,
      bestLap: null,
      finished: false,
      finishTime: null,
      offRoad: false,
      skidding: false,
      bumped: false,
    };
    this.rivals = RIVAL_DEFS.map((def, index) => makeRival(def, index));
    this.time = 0;
    this.finished = false;
    this.positions = [this.player, ...this.rivals].map((car) => ({ car, rank: 1 }));
    this.updatePositions();
  }

  get trackLength() {
    return this.track.length;
  }

  get playerLap() {
    return Math.min(this.player.lap, TOTAL_LAPS);
  }

  get playerPosition() {
    const entry = this.positions.find((item) => item.car === this.player);
    return entry ? entry.rank : 4;
  }

  get raceProgress() {
    return clamp(totalDistance(this.player, this.trackLength) / (TOTAL_LAPS * this.trackLength), 0, 1);
  }

  /** All four cars, best first, with their rank and race progress for the HUD. */
  rankedCars() {
    return this.positions.map((item) => ({
      car: item.car,
      rank: item.rank,
      progress: clamp(totalDistance(item.car, this.trackLength) / (TOTAL_LAPS * this.trackLength), 0, 1),
      isPlayer: item.car === this.player,
    }));
  }

  updatePositions() {
    const cars = [this.player, ...this.rivals];
    const scored = cars.map((car) => ({ car, distance: totalDistance(car, this.trackLength) }));
    scored.sort((a, b) => b.distance - a.distance);
    scored.forEach((entry, index) => {
      entry.rank = index + 1;
    });
    this.positions = scored;
  }

  /** One fixed physics step. `drive` is { throttle, brake, steer } in -1..1. */
  step(dt, drive) {
    this.time += dt;
    const player = this.player;
    const segment = findSegment(this.track, player.z + PLAYER_Z);
    const speedPercent = player.speed / MAX_SPEED;

    if (drive.throttle) player.speed += ACCEL * dt;
    else if (drive.brake) player.speed += BRAKE * dt;
    else player.speed += DECEL * dt;

    player.offRoad = Math.abs(player.x) > 1;
    if (player.offRoad && player.speed > OFF_ROAD_LIMIT) player.speed += OFF_ROAD_DECEL * dt;

    // Corners throw the car wide; steering fights it back.
    player.x -= dt * CENTRIFUGAL * speedPercent * segment.curve * 0.9;
    player.x += dt * STEER_RATE * speedPercent * drive.steer;
    player.x = clamp(player.x, -2.4, 2.4);
    player.skidding = Math.abs(drive.steer) > 0.6 && speedPercent > 0.55;
    player.bumped = false;

    if (player.speed < 0) player.speed = 0;
    if (player.speed > MAX_SPEED) player.speed = MAX_SPEED;
    player.z += player.speed * dt;

    this.updateRivals(dt, segment);
    this.checkCollisions();

    const wrapped = player.z >= this.trackLength;
    if (wrapped) {
      player.z -= this.trackLength;
      this.crossLine(player);
    }
    for (const rival of this.rivals) {
      if (rival.z >= this.trackLength) {
        rival.z -= this.trackLength;
        this.crossLine(rival);
      }
    }
    this.updatePositions();
    return player;
  }

  crossLine(car) {
    const lapTime = this.time - (car.lapStart || 0);
    car.lap += 1;
    car.lapStart = this.time;
    if (car === this.player) {
      this.player.lastLap = lapTime;
      if (this.player.bestLap === null || lapTime < this.player.bestLap) this.player.bestLap = lapTime;
    }
    if (car.lap > TOTAL_LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = this.time;
      if (car === this.player) {
        this.finished = true;
        this.player.finishTime = this.time;
      }
    }
  }

  updateRivals(dt, playerSegment) {
    const playerDistance = totalDistance(this.player, this.trackLength);
    for (const rival of this.rivals) {
      if (rival.finished) continue;
      const segment = findSegment(this.track, rival.z + PLAYER_Z);
      const curveSlow = 1 - Math.min(0.28, Math.abs(segment.curve) * 0.055);
      let target = MAX_SPEED * rival.baseSpeed * curveSlow;
      // Rubber band: the field stays close for the whole race.
      const gap = playerDistance - totalDistance(rival, this.trackLength);
      if (gap > 2600) target *= 1.07;
      else if (gap < -2600) target *= 0.93;
      if (rival.speed < target) rival.speed += ACCEL * 0.9 * dt;
      else rival.speed += DECEL * 1.4 * dt;
      rival.speed = clamp(rival.speed, 0, MAX_SPEED);
      const wander = Math.sin(this.time * 0.5 + rival.wobble) * 0.25;
      const wantX = clamp(rival.lane + wander - segment.curve * 0.06, -0.85, 0.85);
      rival.x += clamp(wantX - rival.x, -dt * 1.2, dt * 1.2);
      rival.z += rival.speed * dt;
    }
  }

  checkCollisions() {
    const player = this.player;
    for (const rival of this.rivals) {
      const dz = Math.abs(rival.z - player.z);
      const dx = Math.abs(rival.x - player.x);
      if (dz < 130 && dx < 0.42) {
        player.speed = Math.min(player.speed, rival.speed * 0.86);
        player.x += player.x < rival.x ? -0.06 : 0.06;
        player.bumped = true;
      }
    }
  }

  /** Autopilot for screenshot staging and attract mode: full throttle, early braking. */
  autopilot() {
    const player = this.player;
    const ahead = findSegment(this.track, player.z + PLAYER_Z + SEGMENT_LENGTH * 26);
    const curveAhead = ahead.curve;
    const speedPercent = player.speed / MAX_SPEED;
    // Aim for the inside of the coming bend, then let the corner throw the car wide.
    const wantX = clamp(curveAhead * 0.12, -0.7, 0.7);
    const steer = clamp((wantX - player.x) * 2.0, -1, 1);
    const brake = Math.abs(curveAhead) >= 5 && speedPercent > 0.72;
    return { throttle: !brake, brake, steer };
  }

  /** Run the race forward with the autopilot for `seconds` of game time. */
  simulate(seconds, dt) {
    const steps = Math.floor(seconds / dt);
    for (let index = 0; index < steps; index += 1) {
      if (this.finished) break;
      this.step(dt, this.autopilot());
    }
  }
}
