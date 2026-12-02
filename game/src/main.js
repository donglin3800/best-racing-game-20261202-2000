// The game itself: one job — hold the state, run the loop, and wire the
// screens together. Input here, physics in physics.js, rivals in ai.js,
// drawing in render.js, staged shots in shots.js.

import { PLAYER_CARS, RIVALS, LAPS_TO_WIN, CAR_COUNT, VIEW, TUNING } from './config.js';
import { buildTrack, gridSlot } from './track.js';
import { makeCar, placeOnGrid, stepCar, collideCars } from './physics.js';
import { makeAiDriver, aiInput, raceOrder } from './ai.js';
import { render } from './render.js';
import { makeAudio } from './audio.js';
import { applyShot } from './shots.js';
import { mulberry32, clamp, lerp } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const track = buildTrack();
const maxCheckpoint = Math.floor((track.count - 1) / TUNING.checkpointEvery);
const audio = makeAudio();

const state = {
  mode: 'title',
  track, cars: [], drivers: [], playerIndex: 0,
  playerCars: PLAYER_CARS, selectedCar: 0,
  camera: { x: 500, y: 1480, zoom: 0.92 },
  particles: [], timeMs: 0, countdown: 3, countdownMs: 0,
  message: null, messageUntil: 0, muted: false,
};

function buildField() {
  const spec = PLAYER_CARS[state.selectedCar];
  const player = makeCar({ name: 'YOU', color: spec.color, stripe: spec.stripe, top: spec.top, accel: spec.accel, grip: spec.grip }, 0);
  const cars = [player];
  RIVALS.forEach((r, i) => cars.push(makeCar(r, i + 1)));
  // Shuffle the grid slightly by seed so the start is not the same order
  // as the results table, but keep the player mid-pack.
  const rng = mulberry32(11);
  const gridOrder = [0, 1, 2, 3, 4, 5].sort(() => rng() - 0.5);
  const ordered = gridOrder.map((slot) => cars[slot]);
  ordered.forEach((car, i) => {
    car.slot = i;
    placeOnGrid(car, gridSlot(track, i));
    car.lap = 1; car.checkpoint = 0; car.progress = 0;
    car.finished = false; car.finishTime = null;
    car.bestLap = null; car.lastLap = null; car.lapStart = 0;
  });
  state.cars = ordered;
  state.playerIndex = ordered.indexOf(player);
  state.drivers = ordered.map((car) => (car === player ? null : makeAiDriver(car, mulberry32(100 + car.slot))));
  state.particles = [];
  state.timeMs = 0;
  state.message = null;
  const p = ordered[state.playerIndex];
  state.camera.x = p.x; state.camera.y = p.y;
}

function startCountdown() {
  buildField();
  state.mode = 'countdown';
  state.countdown = 3;
  state.countdownMs = 0;
  audio.unlock();
  audio.countdown(3);
}

function lapCrossed(car, prevIndex) {
  return prevIndex > track.count * 0.9 && car.sampleIndex < track.count * 0.1
    && car.checkpoint >= maxCheckpoint - 1;
}

function finishCar(car) {
  car.finished = true;
  car.finishTime = state.timeMs;
  if (car === state.cars[state.playerIndex]) {
    state.message = null;
  }
}

function tick(dt) {
  const player = state.cars[state.playerIndex];
  if (state.mode === 'countdown') {
    state.countdownMs += dt * 1000;
    const n = 3 - Math.floor(state.countdownMs / 1000);
    if (n !== state.countdown) {
      state.countdown = n;
      if (n >= 0) audio.countdown(n);
    }
    if (state.countdownMs >= 3000) {
      state.mode = 'race';
      state.countdown = 0;
      state.cars.forEach((c) => { c.lapStart = 0; });
      state.message = 'GO!';
      state.messageUntil = state.timeMs + 1200;
    }
    return;
  }
  if (state.mode !== 'race') return;
  state.timeMs += dt * 1000;
  if (state.message && state.timeMs > state.messageUntil) state.message = null;

  const input = readInput();
  // Player.
  const prevPlayer = player.sampleIndex;
  stepCar(player, input, dt, track);
  if (lapCrossed(player, prevPlayer)) advanceLap(player);
  // Rivals.
  state.cars.forEach((car, i) => {
    if (car === player) return;
    const prev = car.sampleIndex;
    const inp = aiInput(state.drivers[i], track, player.progress, dt, state.timeMs);
    stepCar(car, inp, dt, track);
    if (lapCrossed(car, prev)) advanceLap(car);
  });
  // Car-to-car contact.
  for (let i = 0; i < state.cars.length; i++) {
    for (let j = i + 1; j < state.cars.length; j++) collideCars(state.cars[i], state.cars[j]);
  }
  spawnEffects(player, dt);
  updateParticles(dt);
  // Camera follows the player, eased.
  state.camera.x = lerp(state.camera.x, player.x, 1 - Math.pow(0.001, dt));
  state.camera.y = lerp(state.camera.y, player.y, 1 - Math.pow(0.001, dt));
  audio.update(Math.abs(player.speed), player.top, player.drifting, true);

  if (player.finished && state.mode === 'race') {
    // Give the rest of the field a finish time from the gap behind.
    state.cars.forEach((car) => {
      if (!car.finished) car.finishTime = state.timeMs + Math.max(0, (player.progress - car.progress) / Math.max(car.top, 1)) * 1000;
    });
    state.mode = 'finish';
    audio.finish();
  }
  updateStatus();
}

function advanceLap(car) {
  const lapMs = state.timeMs - car.lapStart;
  car.lastLap = lapMs;
  if (car.bestLap == null || lapMs < car.bestLap) car.bestLap = lapMs;
  car.lapStart = state.timeMs;
  car.checkpoint = 0;
  car.lap += 1;
  car.progress = (car.lap - 1) * track.length + track.samples[car.sampleIndex].s;
  if (car.lap > LAPS_TO_WIN) {
    finishCar(car);
    if (car === state.cars[state.playerIndex]) {
      state.message = 'FINISH!';
      state.messageUntil = state.timeMs + 2000;
    }
  } else if (car === state.cars[state.playerIndex]) {
    state.message = car.lap === LAPS_TO_WIN ? 'FINAL LAP' : `LAP ${car.lap}`;
    state.messageUntil = state.timeMs + 1600;
    audio.lap();
  }
}

function spawnEffects(player, dt) {
  if (player.drifting || player.scraping) {
    state.particles.push({
      x: player.x - Math.cos(player.angle) * 22, y: player.y - Math.sin(player.angle) * 22,
      vx: 0, vy: 0, life: 0.5, max: 0.5,
      color: player.scraping ? '#fbbf24' : '#e5e7eb', size: 9,
    });
  }
  if (player.offTrack && Math.abs(player.speed) > 120) {
    state.particles.push({
      x: player.x, y: player.y, vx: 0, vy: 0, life: 0.4, max: 0.4,
      color: '#a16207', size: 8,
    });
  }
  void dt;
}

function updateParticles(dt) {
  for (const p of state.particles) p.life -= dt;
  state.particles = state.particles.filter((p) => p.life > 0);
}

function updateStatus() {
  const player = state.cars[state.playerIndex];
  const order = raceOrder(state.cars);
  const pos = order.indexOf(player) + 1;
  statusEl.textContent = `Cinder Bay Circuit. Lap ${player.lap} of 3, position ${pos} of 6, speed ${Math.round(Math.abs(player.speed) * 0.31)} kilometres per hour.`;
}

// ---- input ---------------------------------------------------------------

const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys.add(e.key.toLowerCase());
  audio.unlock();
  if (e.key === 'Enter' && state.mode === 'title') startCountdown();
  if (e.key.toLowerCase() === 'r' && (state.mode === 'race' || state.mode === 'finish' || state.mode === 'countdown')) startCountdown();
  if (e.key.toLowerCase() === 'm') {
    state.muted = !state.muted;
    audio.setMuted(state.muted);
  }
  if (e.key.toLowerCase() === 'p' && state.mode === 'race') state.mode = 'paused';
  else if (e.key.toLowerCase() === 'p' && state.mode === 'paused') state.mode = 'race';
  if (state.mode === 'title' && ['1', '2', '3'].includes(e.key)) state.selectedCar = Number(e.key) - 1;
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener('click', (e) => {
  audio.unlock();
  if (state.mode !== 'title') return;
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (VIEW.width / rect.width);
  const y = (e.clientY - rect.top) * (VIEW.height / rect.height);
  for (let i = 0; i < 3; i++) {
    const cx = 200 + i * 300;
    if (x >= cx && x <= cx + 260 && y >= 300 && y <= 470) { state.selectedCar = i; return; }
  }
  if (y > 580) startCountdown();
});

function readInput() {
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  return {
    throttle: up ? 1 : 0,
    brake: down ? 1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    drift: keys.has(' '),
    topBoost: 1,
  };
}

// ---- boot ----------------------------------------------------------------

buildField();
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  // A staged screenshot: pose the race, draw one frame, and stop. No
  // ticking clock, no input, so the picture is identical every run.
  state.selectedCar = 0;
  buildField();
  applyShot(state, shot, Number(params.get('seed') || 1));
  const order = raceOrder(state.cars);
  const player = state.cars[state.playerIndex];
  state.camera.x = player.x; state.camera.y = player.y;
  if (state.mode === 'finish') {
    state.cars.forEach((car) => { if (!car.finished) car.finishTime = state.timeMs + Math.max(0, (player.progress - car.progress) / Math.max(car.top, 1)) * 1000; });
  }
  render(ctx, state, order);
  updateStatus();
} else {
  let last = performance.now();
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    if (state.mode !== 'title' && state.mode !== 'paused') tick(dt);
    render(ctx, state, raceOrder(state.cars));
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
