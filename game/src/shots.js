// Staged screenshots: one job — put the race into a fixed, readable pose
// for each shot, with no input and no ticking clock, so a screenshot taken
// in a headless browser is the same picture every time.
//   ?shot=start  grid at the line, countdown 3
//   ?shot=play   lap 2, the pack bunched through the hairpin
//   ?shot=chase  lap 3, the player slipstreaming second on the straight
//   ?shot=finish the player crossing the line first

import { mulberry32 } from './random.js';
import { gridSlot } from './track.js';

function place(state, car, sampleIndex, lateral, speed) {
  const idx = ((sampleIndex % state.track.count) + state.track.count) % state.track.count;
  const s = state.track.samples[idx];
  car.x = s.x + s.nx * lateral;
  car.y = s.y + s.ny * lateral;
  car.angle = s.angle;
  car.speed = speed;
  car.sampleIndex = idx;
  car.lateral = lateral;
  car.progress = (car.lap - 1) * state.track.length + s.s;
}

function smoke(state, x, y, n, color) {
  const rng = mulberry32(7);
  for (let i = 0; i < n; i++) {
    state.particles.push({
      x: x + (rng() - 0.5) * 60, y: y + (rng() - 0.5) * 40,
      vx: 0, vy: 0, life: 0.6 + rng() * 0.4, max: 1,
      color, size: 10 + rng() * 12,
    });
  }
}

export function applyShot(state, name, seed) {
  const track = state.track;
  const cars = state.cars;
  const player = cars[state.playerIndex];
  state.mode = 'shot';
  state.message = null;
  state.particles = [];
  cars.forEach((c) => { c.finished = false; c.finishTime = null; });

  if (name === 'start') {
    // Fixed grid: the player starts third, mid-pack, with the field
    // visible ahead and the start line under the front row.
    const player = cars[state.playerIndex];
    const others = cars.filter((c) => c !== player);
    const slots = [2, 0, 1, 3, 4, 5];
    const placed = [player, ...others];
    placed.forEach((car, i) => {
      const slot = gridSlot(track, slots[i]);
      car.x = slot.x; car.y = slot.y; car.angle = slot.angle;
      car.speed = 0; car.lap = 1; car.sampleIndex = 0;
      // Progress behind the line, so the HUD reads the grid order.
      car.progress = -slots[i] * 60;
      car.checkpoint = 0;
    });
    state.countdown = 3;
    state.mode = 'countdown';
    state.timeMs = 0;
    return;
  }

  if (name === 'play') {
    // Lap 2, hairpin (samples ~125-145): the pack is bunched, the player
    // third, drifting, smoke behind the leader. Order is by car identity,
    // not by array slot, so the HUD always reads the player third.
    const base = 132;
    const rivals = cars.filter((c) => c !== player);
    const seq = [rivals[0], rivals[1], player, rivals[2], rivals[3], rivals[4]];
    seq.forEach((car, rank) => {
      const idx = base - rank * 7;
      car.lap = 2;
      place(state, car, idx, (rank % 2 === 0 ? -28 : 28), 380 + (5 - rank) * 12);
      car.checkpoint = Math.floor(idx / 18);
      car.drifting = car === player;
    });
    player.lap = 2;
    // A lap of Cinder Bay runs about 13 seconds at race pace.
    state.timeMs = 27400;
    player.bestLap = 12830; player.lastLap = 13110;
    smoke(state, seq[0].x, seq[0].y, 8, '#e5e7eb');
    state.message = 'LAP 2 — HAIRPIN';
    return;
  }

  if (name === 'chase') {
    // Lap 3, bottom straight (samples ~5-50): the player second, closing
    // on the leader at full speed. Order is by car identity, so the HUD
    // always reads the player second. Base 50 keeps every car on the
    // straight: a sample below 0 would wrap to the end of the loop, whose
    // distance-along-track is near a full lap and would read as first.
    const base = 50;
    const rivals = cars.filter((c) => c !== player);
    const seq = [rivals[0], player, rivals[1], rivals[2], rivals[3], rivals[4]];
    seq.forEach((car, rank) => {
      const idx = base - rank * 9;
      car.lap = 3;
      place(state, car, idx, car === player ? -20 : (rank % 2 === 0 ? -34 : 30), 610 - rank * 8);
      car.checkpoint = Math.floor(idx / 18);
    });
    player.lap = 3;
    state.timeMs = 39500;
    player.bestLap = 12480; player.lastLap = 12920;
    state.message = 'FINAL LAP — 2nd, CLOSING IN';
    return;
  }

  // finish: the player has just crossed the line first, confetti in the air.
  // Order is by car identity, so the player is always the winner here.
  const rivals = cars.filter((c) => c !== player);
  const seq = [player, ...rivals];
  seq.forEach((car, rank) => {
    const idx = (0 - rank * 18 + track.count) % track.count;
    car.lap = car === player ? 4 : 3;
    place(state, car, idx, car === player ? 0 : (rank % 2 === 0 ? -30 : 30), car === player ? 420 : 380);
    car.checkpoint = Math.floor(idx / 18);
    if (car === player) { car.finished = true; car.finishTime = 39800; }
  });
  player.lap = 3;
  state.timeMs = 39800;
  player.bestLap = 12420; player.lastLap = 12420;
  state.mode = 'finish';
  state.message = null;
  const rng = mulberry32(seed || 1);
  for (let i = 0; i < 60; i++) {
    state.particles.push({
      x: player.x + (rng() - 0.5) * 700, y: player.y + (rng() - 0.5) * 420,
      vx: 0, vy: 0, life: 1, max: 1,
      color: ['#fbbf24', '#f472b6', '#22d3ee', '#a3e635', '#ffffff'][i % 5],
      size: 6 + rng() * 8,
    });
  }
}
