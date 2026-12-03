// Solar Apex — everything the eye sees: the pseudo-3D sunset coast, the road,
// roadside objects, the cars, the HUD, the countdown and the results screen.
import {
  CAMERA_DEPTH, CAMERA_HEIGHT, DRAW_DISTANCE, FOG_DENSITY, KMH_TOP, LANES,
  MAX_SPEED, PLAYER_Z, ROAD_WIDTH, SEGMENT_LENGTH, SUNSET, TOTAL_LAPS,
  VIEW_HEIGHT, VIEW_WIDTH, clamp, formatTime, kmh, lerp,
} from './config.js';
import { findSegment, trackOutline } from './track.js';
import { PLAYER_COLOR, PLAYER_DARK } from './race.js';

let outlineCache = null;
let outlineTrack = null;

function project(point, cameraX, cameraY, cameraZ) {
  point.camera.x = point.world.x - cameraX;
  point.camera.y = point.world.y - cameraY;
  point.camera.z = point.world.z - cameraZ;
  point.screen.scale = CAMERA_DEPTH / Math.max(1, point.camera.z);
  point.screen.x = Math.round(VIEW_WIDTH / 2 + point.screen.scale * point.camera.x * VIEW_WIDTH / 2);
  point.screen.y = Math.round(VIEW_HEIGHT / 2 - point.screen.scale * point.camera.y * VIEW_HEIGHT / 2);
  point.screen.w = Math.round(point.screen.scale * ROAD_WIDTH * VIEW_WIDTH / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = 'rgba(12, 8, 24, 0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function exponentialFog(distance, density) {
  return 1 / Math.exp(distance * distance * density);
}

/* ---------------- sky, sun, mountains, sea ---------------- */

function drawSky(ctx, now) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
  gradient.addColorStop(0, SUNSET.skyTop);
  gradient.addColorStop(0.42, SUNSET.skyMid);
  gradient.addColorStop(0.62, SUNSET.skyLow);
  gradient.addColorStop(0.72, SUNSET.horizon);
  gradient.addColorStop(0.73, SUNSET.sea);
  gradient.addColorStop(1, '#0e1a2e');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  // The setting sun, low over the sea, with a breathing glow.
  const sunX = 872;
  const sunY = 296;
  const pulse = 1 + Math.sin(now * 0.8) * 0.02;
  const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 190 * pulse);
  glow.addColorStop(0, 'rgba(255, 214, 120, 0.95)');
  glow.addColorStop(0.35, 'rgba(255, 154, 61, 0.55)');
  glow.addColorStop(1, 'rgba(255, 122, 61, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = SUNSET.sunCore;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 58 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 122, 61, 0.9)';
  ctx.fillRect(sunX - 58, sunY + 20, 116, 5);
  ctx.fillRect(sunX - 58, sunY + 34, 116, 4);

  // Sun glitter on the sea, right of the road.
  ctx.fillStyle = SUNSET.sea;
  ctx.fillRect(760, 336, VIEW_WIDTH - 760, 44);
  ctx.fillStyle = SUNSET.seaLight;
  ctx.fillRect(760, 336, VIEW_WIDTH - 760, 5);
  for (let i = 0; i < 7; i += 1) {
    const w = 60 - i * 6;
    ctx.fillStyle = `rgba(255, 190, 110, ${0.5 - i * 0.06})`;
    ctx.fillRect(sunX - w / 2, 344 + i * 5, w, 2.5);
  }

  // Mountain silhouettes: far ridge, then a nearer darker one.
  ctx.fillStyle = SUNSET.mountainFar;
  ctx.beginPath();
  ctx.moveTo(0, 362);
  for (let x = 0; x <= VIEW_WIDTH; x += 32) {
    ctx.lineTo(x, 362 - 46 - Math.sin(x * 0.011 + 1.3) * 26 - Math.sin(x * 0.004) * 18);
  }
  ctx.lineTo(VIEW_WIDTH, 380);
  ctx.lineTo(0, 380);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = SUNSET.mountainNear;
  ctx.beginPath();
  ctx.moveTo(0, 366);
  for (let x = 0; x <= VIEW_WIDTH; x += 28) {
    ctx.lineTo(x, 366 - 22 - Math.sin(x * 0.017 + 4.1) * 14 - Math.sin(x * 0.006 + 2) * 10);
  }
  ctx.lineTo(VIEW_WIDTH, 384);
  ctx.lineTo(0, 384);
  ctx.closePath();
  ctx.fill();
}

/* ---------------- roadside sprites ---------------- */

function drawPalm(ctx, x, y, w, h) {
  const trunkW = Math.max(2, w * 0.09);
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = trunkW;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + w * 0.12, y - h * 0.55, x + w * 0.05, y - h * 0.82);
  ctx.stroke();
  const topX = x + w * 0.05;
  const topY = y - h * 0.82;
  ctx.strokeStyle = '#2f7a3d';
  ctx.lineWidth = Math.max(2, w * 0.06);
  for (let i = 0; i < 6; i += 1) {
    const angle = -Math.PI * (0.08 + i * 0.17);
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(
      topX + Math.cos(angle) * w * 0.42,
      topY + Math.sin(angle) * h * 0.16 - h * 0.1,
      topX + Math.cos(angle) * w * 0.52,
      topY + Math.sin(angle) * h * 0.22 + h * 0.06,
    );
    ctx.stroke();
  }
  ctx.fillStyle = '#8a5a35';
  ctx.beginPath();
  ctx.arc(topX - w * 0.05, topY + h * 0.02, Math.max(2, w * 0.05), 0, Math.PI * 2);
  ctx.arc(topX + w * 0.06, topY + h * 0.03, Math.max(2, w * 0.045), 0, Math.PI * 2);
  ctx.fill();
}

function drawRock(ctx, x, y, w, h) {
  ctx.fillStyle = '#8d8578';
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x - w * 0.32, y - h * 0.72);
  ctx.lineTo(x + w * 0.1, y - h);
  ctx.lineTo(x + w * 0.42, y - h * 0.55);
  ctx.lineTo(x + w / 2, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 235, 200, 0.35)';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.32, y - h * 0.72);
  ctx.lineTo(x + w * 0.1, y - h);
  ctx.lineTo(x + w * 0.18, y - h * 0.4);
  ctx.lineTo(x - w * 0.1, y - h * 0.3);
  ctx.closePath();
  ctx.fill();
}

function drawSign(ctx, x, y, w, h, text) {
  const postW = Math.max(2, w * 0.06);
  ctx.fillStyle = '#5c5348';
  ctx.fillRect(x - postW / 2, y - h * 0.55, postW, h * 0.55);
  const boardW = w;
  const boardH = h * 0.42;
  const boardY = y - h;
  roundRect(ctx, x - boardW / 2, boardY, boardW, boardH, Math.max(2, boardH * 0.12));
  ctx.fillStyle = '#123a5c';
  ctx.fill();
  ctx.strokeStyle = '#f5f0dc';
  ctx.lineWidth = Math.max(1, boardH * 0.06);
  ctx.stroke();
  if (w > 46) {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = `bold ${Math.round(boardH * 0.34)}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, boardY + boardH / 2);
  }
}

function drawFlag(ctx, x, y, w, h) {
  ctx.strokeStyle = '#d8d2c4';
  ctx.lineWidth = Math.max(1.5, w * 0.07);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - h);
  ctx.stroke();
  const wave = Math.sin(y * 0.05) * w * 0.06;
  ctx.fillStyle = '#ff5a1f';
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + w * 0.85, y - h * 0.82 + wave);
  ctx.lineTo(x, y - h * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.moveTo(x, y - h * 0.82);
  ctx.lineTo(x + w * 0.42, y - h * 0.74 + wave * 0.5);
  ctx.lineTo(x, y - h * 0.66);
  ctx.closePath();
  ctx.fill();
}

function drawBillboard(ctx, x, y, w, h) {
  ctx.fillStyle = '#4a4038';
  ctx.fillRect(x - w * 0.32, y - h * 0.42, w * 0.08, h * 0.42);
  ctx.fillRect(x + w * 0.24, y - h * 0.42, w * 0.08, h * 0.42);
  const boardW = w;
  const boardH = h * 0.6;
  const boardY = y - h;
  roundRect(ctx, x - boardW / 2, boardY, boardW, boardH, Math.max(2, boardH * 0.08));
  ctx.fillStyle = '#1c1038';
  ctx.fill();
  ctx.strokeStyle = '#ff9a3d';
  ctx.lineWidth = Math.max(2, boardH * 0.05);
  ctx.stroke();
  ctx.fillStyle = '#ff7a3d';
  ctx.beginPath();
  ctx.arc(x, boardY + boardH * 0.34, boardH * 0.2, 0, Math.PI * 2);
  ctx.fill();
  if (w > 120) {
    ctx.fillStyle = '#fff3e0';
    ctx.font = `bold ${Math.round(boardH * 0.22)}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SOLAR APEX', x, boardY + boardH * 0.74);
  }
}

function drawGantry(ctx, segment) {
  const p1 = segment.p1.screen;
  if (p1.scale <= 0) return;
  const left = p1.x - p1.w;
  const right = p1.x + p1.w;
  const top = p1.y - p1.w * 0.85;
  const postW = Math.max(3, p1.w * 0.05);
  ctx.fillStyle = '#2c2438';
  ctx.fillRect(left - postW, top, postW, p1.y - top);
  ctx.fillRect(right, top, postW, p1.y - top);
  const beamH = Math.max(8, p1.w * 0.16);
  ctx.fillStyle = '#120a1e';
  ctx.fillRect(left, top, right - left, beamH);
  const squares = 14;
  const squareW = (right - left) / squares;
  for (let i = 0; i < squares; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#f5f0dc' : '#14101c';
    ctx.fillRect(left + i * squareW, top, squareW, beamH * 0.55);
  }
  if (right - left > 130) {
    ctx.fillStyle = '#ff5a1f';
    ctx.font = `bold ${Math.round(beamH * 0.42)}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★ FINISH ★', (left + right) / 2, top + beamH * 0.76);
  }
}

function drawSprite(ctx, sprite, segment) {
  const p1 = segment.p1.screen;
  if (p1.scale <= 0) return;
  const destX = p1.x + p1.scale * sprite.offset * ROAD_WIDTH * (VIEW_WIDTH / 2);
  const destY = p1.y;
  if (segment.clip < destY) return;
  if (sprite.type === 'gantry') {
    drawGantry(ctx, segment);
    return;
  }
  const sizes = {
    palm: { w: 2600, h: 5600 },
    rock: { w: 1900, h: 1200 },
    sign: { w: 2300, h: 2400 },
    flag: { w: 900, h: 2700 },
    billboard: { w: 5400, h: 3800 },
  };
  const size = sizes[sprite.type];
  if (!size) return;
  const w = p1.scale * size.w * (VIEW_WIDTH / 2);
  const h = p1.scale * size.h * (VIEW_WIDTH / 2);
  if (w < 3 || h < 4) return;
  // A roadside object right beside the camera would fill the frame with one
  // trunk or post: let it go once it is too close to read as an object.
  if (w > 1500 || h > 1500) return;
  if (sprite.type === 'palm') drawPalm(ctx, destX, destY, w, h);
  else if (sprite.type === 'rock') drawRock(ctx, destX, destY, w, h);
  else if (sprite.type === 'sign') drawSign(ctx, destX, destY, w, h, 'COAST 200');
  else if (sprite.type === 'flag') drawFlag(ctx, destX, destY, w, h);
  else if (sprite.type === 'billboard') drawBillboard(ctx, destX, destY, w, h);
}

/* ---------------- cars ---------------- */

function drawCar(ctx, cx, bottomY, w, h, color, dark, opts) {
  const brake = opts && opts.brake;
  const steer = (opts && opts.steer) || 0;
  ctx.save();
  ctx.translate(cx, bottomY);
  if (steer !== 0) ctx.rotate(steer * 0.045);
  ctx.translate(-cx, -bottomY);
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cx, bottomY - h * 0.02, w * 0.48, h * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#14101c';
  ctx.fillRect(cx - w * 0.47, bottomY - h * 0.3, w * 0.1, h * 0.3);
  ctx.fillRect(cx + w * 0.37, bottomY - h * 0.3, w * 0.1, h * 0.3);
  // Lower body.
  const bodyGrad = ctx.createLinearGradient(cx, bottomY - h * 0.62, cx, bottomY);
  bodyGrad.addColorStop(0, color);
  bodyGrad.addColorStop(1, dark);
  roundRect(ctx, cx - w * 0.46, bottomY - h * 0.58, w * 0.92, h * 0.58, h * 0.09);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  // Cabin + rear window.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.34, bottomY - h * 0.56);
  ctx.lineTo(cx - w * 0.27, bottomY - h * 0.9);
  ctx.lineTo(cx + w * 0.27, bottomY - h * 0.9);
  ctx.lineTo(cx + w * 0.34, bottomY - h * 0.56);
  ctx.closePath();
  ctx.fill();
  const glass = ctx.createLinearGradient(cx, bottomY - h * 0.9, cx, bottomY - h * 0.56);
  glass.addColorStop(0, '#2b3a55');
  glass.addColorStop(0.5, '#ff9a3d');
  glass.addColorStop(1, '#1a2438');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.29, bottomY - h * 0.58);
  ctx.lineTo(cx - w * 0.23, bottomY - h * 0.85);
  ctx.lineTo(cx + w * 0.23, bottomY - h * 0.85);
  ctx.lineTo(cx + w * 0.29, bottomY - h * 0.58);
  ctx.closePath();
  ctx.fill();
  // Spoiler.
  ctx.fillStyle = dark;
  ctx.fillRect(cx - w * 0.42, bottomY - h * 0.72, w * 0.84, h * 0.045);
  ctx.fillRect(cx - w * 0.36, bottomY - h * 0.66, w * 0.05, h * 0.08);
  ctx.fillRect(cx + w * 0.31, bottomY - h * 0.66, w * 0.05, h * 0.08);
  // Centre stripe for the player car.
  if (opts && opts.stripe) {
    ctx.fillStyle = 'rgba(255, 243, 224, 0.92)';
    ctx.fillRect(cx - w * 0.045, bottomY - h * 0.9, w * 0.09, h * 0.9);
  }
  // Taillight bar.
  if (brake) {
    ctx.shadowColor = '#ff2d2d';
    ctx.shadowBlur = h * 0.22;
  }
  ctx.fillStyle = brake ? '#ff4040' : '#c22f2f';
  roundRect(ctx, cx - w * 0.4, bottomY - h * 0.42, w * 0.8, h * 0.075, h * 0.03);
  ctx.fill();
  ctx.shadowBlur = 0;
  // Bumper, plate, exhausts.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(cx - w * 0.46, bottomY - h * 0.14, w * 0.92, h * 0.1);
  if (w > 90) {
    ctx.fillStyle = '#f5f0dc';
    ctx.fillRect(cx - w * 0.11, bottomY - h * 0.3, w * 0.22, h * 0.1);
    ctx.fillStyle = '#14101c';
    ctx.font = `bold ${Math.round(h * 0.07)}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts && opts.plate ? opts.plate : 'APEX', cx, bottomY - h * 0.25);
    ctx.fillStyle = '#c9c2b2';
    ctx.beginPath();
    ctx.arc(cx - w * 0.3, bottomY - h * 0.07, h * 0.035, 0, Math.PI * 2);
    ctx.arc(cx + w * 0.3, bottomY - h * 0.07, h * 0.035, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ---------------- road ---------------- */

function renderSegment(ctx, segment, now) {
  const p1 = segment.p1.screen;
  const p2 = segment.p2.screen;
  const light = segment.color === 'light';
  const grass = light ? SUNSET.grassLight : SUNSET.grassDark;
  const sand = light ? SUNSET.sandLight : SUNSET.sandDark;
  const road = light ? SUNSET.roadLight : SUNSET.roadDark;
  const rumble = light ? SUNSET.rumbleLight : SUNSET.rumbleDark;

  // Ground: golden grass on the left, beach sand on the right (the coast).
  polygon(ctx, 0, p2.y, p1.x - p1.w, p2.y, p1.x - p1.w, p1.y, 0, p1.y, grass);
  polygon(ctx, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, VIEW_WIDTH, p2.y, VIEW_WIDTH, p1.y, sand);
  // Rumble strips, then the asphalt.
  polygon(ctx, p1.x - p1.w * 1.16, p1.y, p1.x + p1.w * 1.16, p1.y, p2.x + p2.w * 1.16, p2.y, p2.x - p2.w * 1.16, p2.y, rumble);
  polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, road);
  // Lane dashes.
  if (light) {
    const laneW1 = (p1.w * 2) / LANES;
    const laneW2 = (p2.w * 2) / LANES;
    for (let lane = 1; lane < LANES; lane += 1) {
      const lx1 = p1.x - p1.w + laneW1 * lane;
      const lx2 = p2.x - p2.w + laneW2 * lane;
      polygon(ctx, lx1 - p1.w * 0.012, p1.y, lx1 + p1.w * 0.012, p1.y, lx2 + p2.w * 0.012, p2.y, lx2 - p2.w * 0.012, p2.y, SUNSET.lane);
    }
  }
  // Checkered finish line on the start segment.
  if (segment.index === 0) {
    const squares = 10;
    for (let i = 0; i < squares; i += 1) {
      const x1 = p1.x - p1.w + (i * p1.w * 2) / squares;
      const x2 = p2.x - p2.w + (i * p2.w * 2) / squares;
      const x1b = p1.x - p1.w + ((i + 1) * p1.w * 2) / squares;
      const x2b = p2.x - p2.w + ((i + 1) * p2.w * 2) / squares;
      polygon(ctx, x1, p1.y, x1b, p1.y, x2b, p2.y, x2, p2.y, i % 2 === 0 ? '#f5f0dc' : '#14101c');
    }
  }
  // Fog washes the far road toward the sunset haze.
  if (segment.fog < 1) {
    ctx.fillStyle = `rgba(${SUNSET.fog}, ${(1 - segment.fog) * 0.85})`;
    ctx.fillRect(0, p2.y, VIEW_WIDTH, p1.y - p2.y + 1);
  }
  for (const sprite of segment.sprites) drawSprite(ctx, sprite, segment);
}

function drawRivalCar(ctx, car, segment, percent) {
  const p1 = segment.p1.screen;
  const p2 = segment.p2.screen;
  const scale = lerp(p1.scale, p2.scale, percent);
  const x = lerp(p1.x, p2.x, percent) + scale * car.x * ROAD_WIDTH * (VIEW_WIDTH / 2);
  const y = lerp(p1.y, p2.y, percent);
  const w = scale * 1500 * (VIEW_WIDTH / 2);
  const h = w * 0.56;
  if (w < 4 || y < 0) return;
  drawCar(ctx, x, y, w, h, car.color, car.dark, { plate: car.name });
}

/* ---------------- HUD ---------------- */

function drawHud(ctx, race, ui) {
  const player = race.player;
  const speedPercent = clamp(player.speed / MAX_SPEED, 0, 1);
  ctx.textBaseline = 'alphabetic';

  // Top-left: lap + position.
  panel(ctx, 20, 16, 216, 104);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAP', 40, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px Arial, sans-serif';
  ctx.fillText(`${race.playerLap} / ${TOTAL_LAPS}`, 38, 88);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`P${race.playerPosition}`, 218, 86);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText('OF 4', 218, 106);

  // Top-centre: race timer + last/best lap.
  panel(ctx, VIEW_WIDTH / 2 - 180, 16, 360, 92);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(formatTime(race.time), VIEW_WIDTH / 2, 62);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText(`LAST ${formatTime(player.lastLap)}    BEST ${formatTime(player.bestLap)}`, VIEW_WIDTH / 2, 92);

  // Top-right: speed.
  panel(ctx, VIEW_WIDTH - 268, 16, 248, 104);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 58px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh(player.speed)), VIEW_WIDTH - 96, 78);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText('km/h', VIEW_WIDTH - 38, 78);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  roundRect(ctx, VIEW_WIDTH - 248, 92, 208, 12, 6);
  ctx.fill();
  const speedGrad = ctx.createLinearGradient(VIEW_WIDTH - 248, 0, VIEW_WIDTH - 40, 0);
  speedGrad.addColorStop(0, '#ffb347');
  speedGrad.addColorStop(1, '#ff3b30');
  ctx.fillStyle = speedGrad;
  if (speedPercent > 0.02) {
    roundRect(ctx, VIEW_WIDTH - 248, 92, Math.max(12, 208 * speedPercent), 12, 6);
    ctx.fill();
  }

  // Top-centre, under the timer: race progress with a dot per car.
  const barX = VIEW_WIDTH / 2 - 250;
  const barY = 126;
  const barW = 500;
  ctx.fillStyle = 'rgba(12, 8, 24, 0.55)';
  roundRect(ctx, barX - 12, barY - 12, barW + 24, 34, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.fillRect(barX, barY, barW, 5);
  for (let lap = 1; lap < TOTAL_LAPS; lap += 1) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(barX + (barW * lap) / TOTAL_LAPS - 1, barY - 3, 2, 11);
  }
  for (const entry of race.rankedCars()) {
    const dotX = barX + entry.progress * barW;
    ctx.fillStyle = entry.isPlayer ? '#ffcf3f' : entry.car.color;
    ctx.beginPath();
    ctx.arc(dotX, barY + 2.5, entry.isPlayer ? 8 : 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🏁 FINISH', barX + barW + 44, barY + 7);

  // Bottom-right: minimap of the coastal loop.
  if (outlineTrack !== race.track) {
    outlineCache = trackOutline(race.track);
    outlineTrack = race.track;
  }
  const mapX = VIEW_WIDTH - 252;
  const mapY = VIEW_HEIGHT - 158;
  const mapW = 232;
  const mapH = 118;
  panel(ctx, mapX, mapY, mapW, mapH);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of outlineCache) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  const scaleX = (mapW - 28) / (maxX - minX);
  const scaleY = (mapH - 28) / (maxY - minY);
  const offsetX = mapX + (mapW - (maxX - minX) * scaleX) / 2;
  const offsetY = mapY + (mapH - (maxY - minY) * scaleY) / 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i < outlineCache.length; i += 1) {
    const px = offsetX + (outlineCache[i].x - minX) * scaleX;
    const py = offsetY + (outlineCache[i].y - minY) * scaleY;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  for (const entry of race.rankedCars()) {
    const index = Math.floor(entry.progress * (outlineCache.length - 1)) % outlineCache.length;
    const point = outlineCache[index];
    ctx.fillStyle = entry.isPlayer ? '#ffcf3f' : entry.car.color;
    ctx.beginPath();
    ctx.arc(offsetX + (point.x - minX) * scaleX, offsetY + (point.y - minY) * scaleY, entry.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bottom-left: controls hint.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD / ARROWS drive · hold mouse to steer · P pause · R restart · M mute', 22, VIEW_HEIGHT - 18);

  if (player.offRoad && ui.phase === 'race') {
    ctx.fillStyle = Math.sin(ui.now * 10) > 0 ? '#ffb347' : '#ff5a1f';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OFF ROAD — SLOWING DOWN', VIEW_WIDTH / 2, VIEW_HEIGHT - 78);
  }
  if (ui.muted) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('MUTED', VIEW_WIDTH - 22, VIEW_HEIGHT - 168);
  }
}

/* ---------------- overlays ---------------- */

function drawCountdown(ctx, ui) {
  if (ui.phase !== 'countdown') return;
  const label = ui.countdownLabel;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 24;
  ctx.fillStyle = label === 'GO!' ? '#a3e635' : '#ffffff';
  ctx.font = 'italic bold 150px Arial, sans-serif';
  ctx.fillText(label, VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 40);
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SOLAR APEX — SUNSET COAST GRAND PRIX', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 70);
}

function drawTitle(ctx, race, ui) {
  const shade = ctx.createLinearGradient(0, VIEW_HEIGHT * 0.45, 0, VIEW_HEIGHT);
  shade.addColorStop(0, 'rgba(12, 8, 24, 0)');
  shade.addColorStop(1, 'rgba(12, 8, 24, 0.78)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, VIEW_HEIGHT * 0.45, VIEW_WIDTH, VIEW_HEIGHT * 0.55);
  ctx.textAlign = 'center';
  const titleGrad = ctx.createLinearGradient(VIEW_WIDTH / 2 - 320, 0, VIEW_WIDTH / 2 + 320, 0);
  titleGrad.addColorStop(0, '#ffe9a8');
  titleGrad.addColorStop(0.5, '#ff7a3d');
  titleGrad.addColorStop(1, '#ff3b30');
  ctx.fillStyle = titleGrad;
  ctx.font = 'italic bold 96px Arial, sans-serif';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 18;
  ctx.fillText('SOLAR APEX', VIEW_WIDTH / 2, 470);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('SUNSET COAST GRAND PRIX  ·  3 LAPS  ·  4 DRIVERS', VIEW_WIDTH / 2, 516);
  ctx.fillStyle = Math.sin(ui.now * 4) > -0.4 ? '#ffcf3f' : '#ffffff';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText('PRESS ENTER TO RACE', VIEW_WIDTH / 2, 566);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText('WASD / ARROWS drive and steer · hold mouse to steer · brake before the hairpins · P pause · R restart', VIEW_WIDTH / 2, 606);
  if (race.player.bestLap !== null) {
    ctx.fillText(`BEST LAP ${formatTime(race.player.bestLap)}`, VIEW_WIDTH / 2, 634);
  }
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(12, 8, 24, 0.55)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic bold 72px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 10);
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('Press P to keep racing · R to restart', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 44);
}

function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(12, 8, 24, 0.6)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  panel(ctx, VIEW_WIDTH / 2 - 300, 110, 600, 470);
  const position = race.playerPosition;
  const winner = position === 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = winner ? '#ffcf3f' : '#ffffff';
  ctx.font = 'italic bold 64px Arial, sans-serif';
  ctx.fillText(winner ? '🏆 RACE WON!' : 'FINISH!', VIEW_WIDTH / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText(`YOU FINISHED P${position} OF 4`, VIEW_WIDTH / 2, 244);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText(`TOTAL TIME  ${formatTime(race.player.finishTime)}`, VIEW_WIDTH / 2, 292);
  ctx.fillText(`BEST LAP  ${formatTime(race.player.bestLap)}`, VIEW_WIDTH / 2, 326);
  ctx.fillText(`LAST LAP  ${formatTime(race.player.lastLap)}`, VIEW_WIDTH / 2, 360);
  const standings = race.rankedCars();
  ctx.font = 'bold 20px Arial, sans-serif';
  let y = 410;
  for (const entry of standings) {
    ctx.fillStyle = entry.isPlayer ? '#ffcf3f' : entry.car.color;
    const name = entry.isPlayer ? 'YOU' : entry.car.name;
    ctx.fillText(`P${entry.rank}  ${name}${entry.car.finished ? `  ${formatTime(entry.car.finishTime)}` : ''}`, VIEW_WIDTH / 2, y);
    y += 30;
  }
  ctx.fillStyle = Math.sin(Date.now() / 300) > -0.4 ? '#ffcf3f' : '#ffffff';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('Press R to race again', VIEW_WIDTH / 2, 548);
}

/* ---------------- main render ---------------- */

export function render(ctx, race, ui) {
  const now = ui.now;
  drawSky(ctx, now);
  const track = race.track;
  const player = race.player;
  const speedPercent = clamp(player.speed / MAX_SPEED, 0, 1);
  // The camera position, wrapped onto the loop: the classic segment walk only
  // works for a position inside [0, trackLength), and the start preset parks
  // the player a little behind the line (a negative z) to frame the gantry.
  const trackLength = track.length;
  const cameraPosition = ((player.z % trackLength) + trackLength) % trackLength;
  const baseSegment = findSegment(track, cameraPosition);
  const basePercent = ((cameraPosition % SEGMENT_LENGTH) + SEGMENT_LENGTH) % SEGMENT_LENGTH / SEGMENT_LENGTH;
  const playerSegment = findSegment(track, cameraPosition + PLAYER_Z);
  const playerPercent = ((cameraPosition + PLAYER_Z) % SEGMENT_LENGTH + SEGMENT_LENGTH) % SEGMENT_LENGTH / SEGMENT_LENGTH;
  const playerY = lerp(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPercent);

  // Attach rivals to their segments for this frame.
  for (const segment of track.segments) segment.cars.length = 0;
  for (const rival of race.rivals) {
    if (rival.finished) continue;
    const segment = findSegment(track, rival.z);
    segment.cars.push(rival);
  }

  let maxY = VIEW_HEIGHT;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);
  for (let n = 0; n < DRAW_DISTANCE; n += 1) {
    const segment = track.segments[(baseSegment.index + n) % track.count];
    segment.looped = segment.index < baseSegment.index;
    segment.fog = exponentialFog(n / DRAW_DISTANCE, FOG_DENSITY);
    segment.clip = maxY;
    const cameraZ = cameraPosition - (segment.looped ? track.length : 0);
    project(segment.p1, player.x * ROAD_WIDTH - x, playerY + CAMERA_HEIGHT, cameraZ);
    project(segment.p2, player.x * ROAD_WIDTH - x - dx, playerY + CAMERA_HEIGHT, cameraZ);
    x += dx;
    dx += segment.curve;
    if (segment.p1.camera.z <= CAMERA_DEPTH || segment.p2.screen.y >= segment.p1.screen.y || segment.p2.screen.y >= maxY) continue;
    renderSegment(ctx, segment, now);
    maxY = segment.p1.screen.y;
  }

  // Rivals, far to near, so nearer cars paint over farther ones.
  for (let n = DRAW_DISTANCE - 1; n >= 0; n -= 1) {
    const segment = track.segments[(baseSegment.index + n) % track.count];
    for (const rival of segment.cars) {
      const percent = ((rival.z % SEGMENT_LENGTH) + SEGMENT_LENGTH) % SEGMENT_LENGTH / SEGMENT_LENGTH;
      drawRivalCar(ctx, rival, segment, percent);
    }
  }

  // Speed lines at the screen edges when flat out.
  if (speedPercent > 0.72 && ui.phase === 'race') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i += 1) {
      const side = i % 2 === 0;
      const sx = side ? 20 + i * 9 : VIEW_WIDTH - 20 - i * 9;
      const sy = 120 + ((i * 97 + now * 900) % 420);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy + 46 + speedPercent * 40);
      ctx.stroke();
    }
  }

  // The player's car, bottom centre, leaning into the steering.
  const bounce = Math.sin(now * 26) * speedPercent * 2.2 + (player.offRoad ? Math.sin(now * 46) * 3 : 0);
  drawCar(
    ctx,
    VIEW_WIDTH / 2 + ui.steer * 26,
    VIEW_HEIGHT - 26 + bounce,
    330,
    196,
    PLAYER_COLOR,
    PLAYER_DARK,
    { brake: ui.braking, steer: ui.steer, stripe: true, plate: 'APEX' },
  );

  drawHud(ctx, race, ui);
  drawCountdown(ctx, ui);
  if (ui.phase === 'title') drawTitle(ctx, race, ui);
  if (ui.phase === 'paused') drawPaused(ctx);
  if (ui.phase === 'finished') drawResults(ctx, race);
}

export { KMH_TOP };
