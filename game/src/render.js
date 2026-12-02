// Drawing: one job — turn race state into a picture.
// The camera stays north-up and follows the player, so the track's shape
// is always readable. The HUD stays off the road: lap, speed and position
// live in the corners, and the minimap shows the whole loop at a glance.

import { VIEW, kmh, formatTime } from './config.js';
import { mulberry32, clamp } from './random.js';

const GRASS = '#4a8a44';
const GRASS_DARK = '#417a3c';
const ASPHALT = '#3a3f47';
const EDGE = '#20242b';

// Decorations are placed once, from a fixed seed, so every run and every
// screenshot shows the same trees, stands and tyre stacks.
function buildDecor(track) {
  const rng = mulberry32(20261202);
  const trees = [], rocks = [];
  for (let i = 0; i < 90; i++) {
    const x = 120 + rng() * 2960, y = 120 + rng() * 1760;
    const near = track.nearest(x, y, 0);
    if (near.dist < 190) continue;
    if (rng() < 0.75) trees.push({ x, y, r: 16 + rng() * 14 });
    else rocks.push({ x, y, r: 8 + rng() * 10 });
  }
  return { trees, rocks };
}

let decorCache = null;
export function decorFor(track) {
  if (!decorCache) decorCache = buildDecor(track);
  return decorCache;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTrackShape(ctx, track) {
  const pts = track.samples;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function drawGrass(ctx) {
  ctx.fillStyle = GRASS;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

// Mow stripes across the world, in world space, faint enough to read as grass.
function drawStripes(ctx, cam) {
  ctx.fillStyle = GRASS_DARK;
  const stripe = 260;
  const left = cam.x - VIEW.width / 2 / cam.zoom - stripe;
  const right = cam.x + VIEW.width / cam.zoom;
  const top = cam.y - VIEW.height / 2 / cam.zoom - stripe;
  const start = Math.floor(left / stripe) * stripe;
  for (let x = start; x < right; x += stripe * 2) {
    ctx.fillRect(x, top, stripe, VIEW.height / cam.zoom + stripe * 2);
  }
}

function drawLake(ctx) {
  ctx.fillStyle = '#2f6f9f';
  ctx.beginPath(); ctx.ellipse(1500, 900, 330, 190, -0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3d84b8';
  ctx.beginPath(); ctx.ellipse(1500, 900, 300, 165, -0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8f4ff';
  ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('CINDER BAY', 1500, 908);
}

function drawDecor(ctx, track) {
  const { trees, rocks } = decorFor(track);
  for (const r of rocks) {
    ctx.fillStyle = '#8d949c';
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.fill();
  }
  for (const t of trees) {
    ctx.fillStyle = '#1d4d1a';
    ctx.beginPath(); ctx.arc(t.x + 3, t.y + 4, t.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2f7a2a';
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#57a34f';
    ctx.beginPath(); ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  // Grandstand beside the bottom straight, east of the start line, so it
  // never crowds the start-line camera or the minimap.
  ctx.fillStyle = '#6b7280';
  roundRect(ctx, 1750, 1700, 420, 70, 8); ctx.fill();
  ctx.fillStyle = '#f59e0b';
  for (let i = 0; i < 10; i++) ctx.fillRect(1762 + i * 40, 1712, 28, 46);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('CINDER BAY GRANDSTAND', 1960, 1748);
  // Tyre stacks guarding the hairpin.
  ctx.fillStyle = '#111827';
  for (const [x, y] of [[2930, 640], [2930, 800], [2760, 560]]) {
    ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111827';
  }
}

function drawStartLine(ctx, track) {
  const s = track.samples[0];
  ctx.save();
  ctx.translate(s.x, s.y); ctx.rotate(s.angle);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 6; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f8fafc' : '#111827';
      ctx.fillRect(-14 + row * 14, -track.width / 2 + col * (track.width / 6), 14, track.width / 6);
    }
  }
  ctx.restore();
}

function drawTrack(ctx, track) {
  drawTrackShape(ctx, track);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = EDGE; ctx.lineWidth = track.width + 18; ctx.stroke();
  ctx.strokeStyle = ASPHALT; ctx.lineWidth = track.width; ctx.stroke();
  // Red-white curbs on the two edges, drawn as dashed strokes.
  ctx.setLineDash([26, 26]);
  ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 7;
  ctx.save(); ctx.translate(0, 0); ctx.stroke(); ctx.restore();
  ctx.setLineDash([]);
  drawTrackShape(ctx, track);
  ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 3;
  ctx.setLineDash([20, 26]); ctx.stroke(); ctx.setLineDash([]);
  drawStartLine(ctx, track);
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle + (car.drifting ? car.slide * 0.35 : 0));
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(2, 4, 26, 15, 0, 0, Math.PI * 2); ctx.fill();
  // Body.
  ctx.fillStyle = car.color;
  roundRect(ctx, -24, -13, 48, 26, 8); ctx.fill();
  ctx.fillStyle = car.stripe;
  ctx.fillRect(-6, -13, 12, 26);
  // Windshield and rear window.
  ctx.fillStyle = '#0f172a';
  roundRect(ctx, 6, -10, 10, 20, 3); ctx.fill();
  roundRect(ctx, -18, -10, 7, 20, 3); ctx.fill();
  // Wheels.
  ctx.fillStyle = '#111827';
  ctx.fillRect(-18, -16, 10, 5); ctx.fillRect(8, -16, 10, 5);
  ctx.fillRect(-18, 11, 10, 5); ctx.fillRect(8, 11, 10, 5);
  // Headlights.
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(22, -9, 3, 5); ctx.fillRect(22, 4, 3, 5);
  if (isPlayer) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  // Number plate above the car, always upright.
  ctx.fillStyle = '#111827';
  ctx.beginPath(); ctx.arc(car.x, car.y - 34, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(car.slot + 1), car.x, car.y - 33);
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1) * 0.8;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + (1 - p.life / p.max)), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,14,20,0.78)';
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 10); ctx.stroke();
}

function drawHud(ctx, state, order) {
  const player = state.cars[state.playerIndex];
  // Top-left: lap and race time.
  panel(ctx, 14, 12, 250, 64);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(`LAP ${Math.min(player.lap, 3)}/3`, 28, 42);
  ctx.fillStyle = '#e5e7eb'; ctx.font = '20px sans-serif';
  ctx.fillText(formatTime(state.timeMs), 150, 42);
  // Top-centre: position, big enough to read at a glance.
  panel(ctx, VIEW.width / 2 - 90, 12, 180, 64);
  const pos = order.indexOf(player) + 1;
  ctx.fillStyle = pos === 1 ? '#fbbf24' : '#ffffff';
  ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`${pos}${pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'} / 6`, VIEW.width / 2, 54);
  // Bottom-left: speed.
  panel(ctx, 14, VIEW.height - 92, 240, 78);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(String(kmh(Math.abs(player.speed))), 28, VIEW.height - 38);
  ctx.fillStyle = '#9ca3af'; ctx.font = '18px sans-serif';
  ctx.fillText('km/h', 150, VIEW.height - 38);
  ctx.fillStyle = player.offTrack ? '#f87171' : '#a3e635';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(player.offTrack ? 'OFF TRACK — SLOW' : player.drifting ? 'DRIFT!' : 'ON THE RACING LINE', 28, VIEW.height - 20);
  // Best / last lap.
  ctx.fillStyle = '#e5e7eb'; ctx.font = '16px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`BEST ${formatTime(player.bestLap)}`, 270, VIEW.height - 58);
  ctx.fillText(`LAST ${formatTime(player.lastLap)}`, 270, VIEW.height - 34);
  // Position tower, left edge.
  panel(ctx, 14, 96, 168, 6 * 30 + 16);
  ctx.font = 'bold 16px sans-serif';
  order.forEach((car, i) => {
    const y = 96 + 24 + i * 30;
    ctx.fillStyle = car.color;
    ctx.fillRect(26, y - 11, 14, 14);
    ctx.fillStyle = car === player ? '#fbbf24' : '#e5e7eb';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}  ${car.name}`, 48, y + 2);
  });
  drawMinimap(ctx, state);
  if (state.message) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(state.message, VIEW.width / 2, 150);
  }
}

function drawMinimap(ctx, state) {
  const w = 196, h = 122, x = VIEW.width - w - 14, y = VIEW.height - h - 14;
  panel(ctx, x, y, w, h);
  const sx = (w - 24) / 3200, sy = (h - 24) / 2000, s = Math.min(sx, sy);
  const ox = x + 12, oy = y + 12;
  ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  state.track.samples.forEach((p, i) => {
    const px = ox + p.x * s, py = oy + p.y * s;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  for (const car of state.cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath(); ctx.arc(ox + car.x * s, oy + car.y * s, car === state.cars[state.playerIndex] ? 5 : 3.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#e5e7eb'; ctx.font = '12px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('CINDER BAY', x + 10, y + 14);
}

function drawCountdown(ctx, n) {
  // The number sits high on the screen, so the grid of cars below it stays
  // visible in the countdown shot.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 130px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(n === 0 ? 'GO!' : String(n), VIEW.width / 2, 190);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 26px sans-serif';
  ctx.fillText('CINDER BAY CIRCUIT  •  3 LAPS', VIEW.width / 2, 280);
}

export function drawTitle(ctx, state, cars) {
  ctx.fillStyle = '#0f1f16';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // A strip of the track as a backdrop banner.
  ctx.save();
  ctx.translate(0, 90);
  ctx.scale(0.42, 0.42);
  drawTrackShape(ctx, state.track);
  ctx.strokeStyle = '#3a3f47'; ctx.lineWidth = 130; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 4; ctx.setLineDash([20, 26]); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 72px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('CINDER BAY', VIEW.width / 2, 150);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 34px sans-serif';
  ctx.fillText('CIRCUIT  •  6 CARS  •  3 LAPS', VIEW.width / 2, 196);
  ctx.fillStyle = '#d1d5db'; ctx.font = '20px sans-serif';
  ctx.fillText('Brake early for the hairpin. Drift the S-curves. Win the bay.', VIEW.width / 2, 232);
  // Car select cards.
  cars.forEach((car, i) => {
    const x = 200 + i * 300, y = 300, w = 260, h = 170;
    const selected = i === state.selectedCar;
    ctx.fillStyle = selected ? 'rgba(251,191,36,0.22)' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, x, y, w, h, 12); ctx.fill();
    if (selected) { ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3; roundRect(ctx, x, y, w, h, 12); ctx.stroke(); }
    ctx.fillStyle = car.color;
    roundRect(ctx, x + 30, y + 28, 200, 44, 10); ctx.fill();
    ctx.fillStyle = '#111827'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(car.name, x + w / 2, y + 58);
    ctx.fillStyle = '#e5e7eb'; ctx.font = '16px sans-serif';
    ctx.fillText(car.desc, x + w / 2, y + 100);
    ctx.fillStyle = '#9ca3af'; ctx.font = '15px sans-serif';
    ctx.fillText(`TOP ${kmh(car.top)} km/h  •  GRIP ${car.grip.toFixed(2)}`, x + w / 2, y + 132);
    ctx.fillStyle = selected ? '#fbbf24' : '#9ca3af';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(selected ? '◉ SELECTED — press ENTER' : '○ press ' + (i + 1), x + w / 2, y + 158);
  });
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 24px sans-serif';
  ctx.fillText('WASD / ARROWS drive  •  SPACE drift  •  R restart  •  M sound', VIEW.width / 2, 540);
  ctx.fillStyle = '#9ca3af'; ctx.font = '17px sans-serif';
  ctx.fillText('Rivals: Mara, Juno, Kip, Sable and Rook — the field stays close all race.', VIEW.width / 2, 574);
  ctx.fillStyle = '#fbbf24'; ctx.font = 'bold 26px sans-serif';
  ctx.fillText('CLICK START, OR PRESS ENTER', VIEW.width / 2, 630);
}

export function drawFinish(ctx, state, order) {
  ctx.fillStyle = 'rgba(5,10,8,0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const player = state.cars[state.playerIndex];
  const pos = order.indexOf(player) + 1;
  ctx.fillStyle = '#fbbf24'; ctx.font = 'bold 58px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(pos === 1 ? 'YOU WIN THE BAY!' : `FINISH — ${pos}${pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'} PLACE`, VIEW.width / 2, 120);
  ctx.fillStyle = '#e5e7eb'; ctx.font = '22px sans-serif';
  ctx.fillText(`Total ${formatTime(state.timeMs)}   •   Best lap ${formatTime(player.bestLap)}`, VIEW.width / 2, 162);
  const x = VIEW.width / 2 - 260, y = 200;
  panel(ctx, x, y, 520, 6 * 44 + 30);
  ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'left';
  order.forEach((car, i) => {
    const rowY = y + 34 + i * 44;
    ctx.fillStyle = car.color; ctx.fillRect(x + 22, rowY - 14, 16, 16);
    ctx.fillStyle = i === 0 ? '#fbbf24' : '#e5e7eb';
    ctx.fillText(`${i + 1}  ${car.name}`, x + 52, rowY);
    ctx.textAlign = 'right';
    ctx.fillText(car.finishTime != null ? formatTime(car.finishTime) : '—', x + 498, rowY);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('Press R to race again  •  1 / 2 / 3 to change car', VIEW.width / 2, y + 6 * 44 + 72);
}

export function render(ctx, state, order) {
  ctx.textBaseline = 'alphabetic';
  if (state.mode === 'title') { drawTitle(ctx, state, state.playerCars); return; }
  const player = state.cars[state.playerIndex];
  const cam = state.camera;
  const zoom = 0.92;
  cam.zoom = zoom;
  drawGrass(ctx);
  ctx.save();
  // World space, camera centred on the player.
  ctx.translate(VIEW.width / 2, VIEW.height / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-cam.x, -cam.y);
  drawStripes(ctx, cam);
  drawLake(ctx);
  drawDecor(ctx, state.track);
  drawTrack(ctx, state.track);
  drawParticles(ctx, state.particles);
  const sorted = [...state.cars].sort((a, b) => a.y - b.y);
  for (const car of sorted) drawCar(ctx, car, car === player);
  ctx.restore();
  if (state.mode === 'finish') { drawHud(ctx, state, order); drawFinish(ctx, state, order); return; }
  drawHud(ctx, state, order);
  if (state.mode === 'countdown') drawCountdown(ctx, state.countdown);
  if (state.mode === 'paused') {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 54px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press P', VIEW.width / 2, VIEW.height / 2);
  }
}
