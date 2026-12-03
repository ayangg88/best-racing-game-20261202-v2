// Solar Apex — the coastal circuit: builds the segment list, hills, curves
// and every roadside object (palms, rocks, signs, flags, billboards, gantry)
// from a seed, so the same seed always builds the same track.
import { SEGMENT_LENGTH, RUMBLE_LENGTH, mulberry32, easeInOut } from './config.js';

const SECTION_CURVE_EASY = 2;
const SECTION_CURVE_MEDIUM = 3;
const SECTION_CURVE_HARD = 5;

/** One road piece: its curve, its two end heights, and the objects beside it. */
function makeSegment(index) {
  return {
    index,
    curve: 0,
    p1: { world: { x: 0, y: 0, z: index * SEGMENT_LENGTH }, camera: {}, screen: {} },
    p2: { world: { x: 0, y: 0, z: (index + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
    sprites: [],
    cars: [],
    color: 'light',
    fog: 0,
    clip: 0,
    looped: false,
  };
}

/** Lay one stretch of road: enter/hold/leave lengths, a curve and a height change. */
function addRoad(segments, enter, hold, leave, curve, dy) {
  const startY = segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n += 1) addSegment(segments, easeInOut(0, curve, n / enter), startY, dy, n, total);
  for (let n = 0; n < hold; n += 1) addSegment(segments, curve, startY, dy, enter + n, total);
  for (let n = 0; n < leave; n += 1) addSegment(segments, easeInOut(curve, 0, n / leave), startY, dy, enter + hold + n, total);
}

function addSegment(segments, curve, startY, dy, n, total) {
  const segment = makeSegment(segments.length);
  segment.curve = curve;
  segment.p1.world.y = startY + dy * easeInOut(0, 1, n / total);
  segment.p2.world.y = startY + dy * easeInOut(0, 1, (n + 1) / total);
  segment.color = Math.floor(segments.length / RUMBLE_LENGTH) % 2 === 0 ? 'light' : 'dark';
  segments.push(segment);
}

function addStraight(segments, length) {
  addRoad(segments, Math.floor(length / 3), Math.floor(length / 3), length - 2 * Math.floor(length / 3), 0, 0);
}

function addSprite(segments, index, type, offset) {
  if (index < 0 || index >= segments.length) return;
  segments[index].sprites.push({ type, offset });
}

/** Scatter palms, rocks, signs and billboards along the whole circuit. */
function decorate(segments, seed) {
  const random = mulberry32(seed);
  const total = segments.length;
  for (let index = 8; index < total - 4; index += 1) {
    const roll = random();
    if (index % 5 === 0) {
      addSprite(segments, index, 'palm', index % 10 === 0 ? -1.7 : 1.7);
    } else if (roll < 0.08) {
      addSprite(segments, index, 'rock', random() < 0.5 ? -2.4 : 2.4);
    } else if (roll < 0.13) {
      addSprite(segments, index, 'sign', random() < 0.5 ? -1.5 : 1.5);
    }
    if (index % 47 === 0) addSprite(segments, index, 'billboard', random() < 0.5 ? -2.6 : 2.6);
    if (index % 9 === 4) addSprite(segments, index, 'palm', index % 18 === 4 ? 2.1 : -2.1);
  }
  // Cheering flags crowd the start straight just past the line, where the
  // camera sees them at a readable size instead of filling the frame.
  for (let index = 12; index < 26; index += 1) {
    addSprite(segments, index, 'flag', -1.45);
    addSprite(segments, index, 'flag', 1.45);
  }
  addSprite(segments, 0, 'gantry', 0);
}

/** Build the Solar Apex coastal loop: sun straight, cliff climbs, S-curves, hairpins. */
export function buildTrack(seed) {
  const segments = [];
  addStraight(segments, 25);
  addRoad(segments, 15, 25, 15, SECTION_CURVE_EASY, 900);
  addRoad(segments, 15, 30, 15, -SECTION_CURVE_MEDIUM, -500);
  addRoad(segments, 12, 20, 12, 4, 0);
  addRoad(segments, 12, 20, 12, -4, 700);
  addRoad(segments, 20, 30, 20, 0, -1100);
  addRoad(segments, 15, 25, 15, SECTION_CURVE_HARD, 0);
  addRoad(segments, 15, 25, 15, -SECTION_CURVE_HARD, 400);
  addRoad(segments, 12, 20, 12, -SECTION_CURVE_EASY, -600);
  addRoad(segments, 25, 40, 25, 0, 0);
  decorate(segments, seed);
  return { segments, length: segments.length * SEGMENT_LENGTH, count: segments.length };
}

export function findSegment(track, z) {
  const index = Math.floor(z / SEGMENT_LENGTH) % track.count;
  return track.segments[(index + track.count) % track.count];
}

/** A flat 2D outline of the loop, for the minimap: integrate the curves. */
export function trackOutline(track) {
  const points = [];
  let x = 0;
  let y = 0;
  let angle = 0;
  for (let index = 0; index < track.count; index += 1) {
    angle += track.segments[index].curve * 0.0035;
    x += Math.cos(angle) * 2;
    y += Math.sin(angle) * 2;
    points.push({ x, y });
  }
  return points;
}
