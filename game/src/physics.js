// Car physics: one job — move a car one step, honestly.
// Throttle, braking, steering that fades with speed, drifting on the
// handbrake, off-track drag, and a soft push back from the track edge.

import { TUNING } from './config.js';
import { clamp, angleDiff } from './random.js';

export function makeCar(spec, slot) {
  return {
    name: spec.name, color: spec.color, stripe: spec.stripe || '#111827',
    top: spec.top, accel: spec.accel, grip: spec.grip, skill: spec.skill ?? 1,
    x: 0, y: 0, angle: 0, speed: 0, slide: 0,
    lap: 1, checkpoint: 0, progress: 0, sampleIndex: 0,
    finished: false, finishTime: null, bestLap: null, lastLap: null,
    lapStart: 0, offTrack: false, drifting: false, scraping: false,
    lateral: 0, slot,
  };
}

// Place a car on the grid slot the track hands out.
export function placeOnGrid(car, slotPos) {
  car.x = slotPos.x; car.y = slotPos.y; car.angle = slotPos.angle;
  car.speed = 0; car.slide = 0;
}

export function stepCar(car, input, dt, track) {
  const top = car.top * (input.topBoost ?? 1);
  const grip = car.grip * (input.drift ? TUNING.driftGrip : 1);
  // Longitudinal: throttle, brake, drag. Off the asphalt the car bogs down.
  if (input.throttle > 0) car.speed += car.accel * input.throttle * dt;
  if (input.brake > 0) car.speed -= TUNING.brake * input.brake * dt;
  const drag = car.offTrack ? TUNING.offTrackDrag : TUNING.drag;
  car.speed -= car.speed * drag * dt;
  const cap = car.offTrack ? TUNING.offTrackTop : top;
  car.speed = clamp(car.speed, -120, cap);
  if (Math.abs(car.speed) < 4 && input.throttle === 0) car.speed = 0;

  // Steering: sharper when slow, lazier at full speed; the handbrake lets
  // the tail step out, which is how the hairpin is taken fast.
  const steerAuthority = 0.55 + 0.45 * (1 - Math.abs(car.speed) / Math.max(top, 1));
  const steer = input.steer * TUNING.steerRate * steerAuthority * grip * Math.sign(car.speed || 1);
  car.angle += steer * dt * clamp(Math.abs(car.speed) / 120, 0.25, 1);
  car.drifting = input.drift && Math.abs(car.speed) > 240 && Math.abs(input.steer) > 0.4;
  car.slide = car.drifting ? clamp(car.slide + dt * 3, 0, 1) : Math.max(0, car.slide - dt * 4);

  const vx = Math.cos(car.angle) * car.speed;
  const vy = Math.sin(car.angle) * car.speed;
  car.x += vx * dt;
  car.y += vy * dt;

  // Track edge: measure where the car sits against the centreline.
  const near = track.nearest(car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.lateral = near.lateral;
  const half = track.width / 2 - 14;
  car.offTrack = Math.abs(near.lateral) > half;
  car.scraping = false;
  if (Math.abs(near.lateral) > half + 18) {
    // Push the car back inside the ribbon and scrub speed, like a wall.
    const push = Math.abs(near.lateral) - (half + 18);
    car.x -= near.sample.nx * Math.sign(near.lateral) * push;
    car.y -= near.sample.ny * Math.sign(near.lateral) * push;
    car.speed *= 0.94;
    car.scraping = true;
  }

  // Progress: lap * loop length + distance along the loop. Crossing the
  // start sample with most checkpoints banked is a completed lap.
  // Checkpoints bank only in order: the grid sits just behind the start
  // line, so the nearest sample there is at the end of the loop — banking
  // that index outright would hand every car the final checkpoint free
  // and let the first line crossing count as a lap.
  const lapLen = track.length;
  const s = near.sample.s;
  const cp = track.checkpointIndex(near.index);
  if (cp > car.checkpoint && cp <= car.checkpoint + 2) car.checkpoint = cp;
  car.progress = (car.lap - 1) * lapLen + s;
  return near;
}

// Lap crossing is judged in main.js from progress: the car must have
// banked the last checkpoint of the loop before sample 0 counts, so
// cutting the infield cannot skip a lap.

// Resolve two cars overlapping: push them apart and trade speed.
// The trade is conservative — both cars take the pair average, with no
// per-collision loss. A lossy factor here is a trap: a four-car scrum
// collides several times per frame, and a 4% cut per hit compounds into
// a pack that can never accelerate out of the start.
export function collideCars(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = TUNING.carRadius * 2 - 4;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d, ny = dy / d;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const avg = (a.speed + b.speed) / 2;
  a.speed = avg; b.speed = avg;
}

// Which way a car is pointing relative to the track, for the AI and HUD.
export function headingError(car, track) {
  const s = track.samples[car.sampleIndex];
  return angleDiff(car.angle, s.angle);
}
