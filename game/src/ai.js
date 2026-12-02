// The rival drivers: one job — turn a car on the racing line.
// Each follows the centreline a little ahead, brakes for the bend it can
// see coming, and keeps the field close with a rubber band: a car far
// behind gets a small top-speed lift, a runaway leader gets a small cut.

import { TUNING } from './config.js';
import { clamp, angleDiff, jitter } from './random.js';

export function makeAiDriver(car, rng) {
  return {
    car, rng,
    // A fixed lateral offset per car, so rivals spread across the ribbon
    // instead of queuing nose to tail on the same line.
    offset: jitter(rng, 26),
    wobble: rng() * Math.PI * 2,
  };
}

export function aiInput(driver, track, playerProgress, dt, now) {
  const car = driver.car;
  if (car.finished) return { throttle: 0, brake: 1, steer: 0, drift: false, topBoost: 1 };
  const look = TUNING.aiLookaheadBase + Math.abs(car.speed) * TUNING.aiLookaheadSpeed;
  const target = track.ahead(car.sampleIndex, look);
  // Aim at the racing line, offset sideways, with a slow wobble so no two
  // rivals drive the identical line lap after lap.
  const wob = Math.sin(now / 1400 + driver.wobble) * 8;
  const tx = target.x + target.nx * (driver.offset + wob);
  const ty = target.y + target.ny * (driver.offset + wob);
  const want = Math.atan2(ty - car.y, tx - car.x);
  let steer = clamp(angleDiff(car.angle, want) * 2.2, -1, 1);

  // Brake early for the bend ahead: the corner speed at the lookahead
  // point is the speed to aim for, not the speed to discover too late.
  const corner = track.cornerSpeed(car.sampleIndex + Math.round(look / 8));
  const wantSpeed = Math.min(car.top * car.skill, corner);
  let throttle = 1, brake = 0;
  if (car.speed > wantSpeed + 12) { throttle = 0; brake = 0.7; }
  if (Math.abs(angleDiff(car.angle, want)) > 1.1 && car.speed > 300) {
    throttle = 0.2; brake = 0.5;
  }
  // If the car is pointing the wrong way (spun after a collision), back
  // off the throttle and steer back onto the line instead of ploughing on.
  if (Math.abs(angleDiff(car.angle, track.samples[car.sampleIndex].angle)) > 2.2) {
    throttle = 0; brake = 0.4; steer = clamp(angleDiff(car.angle, want), -1, 1);
  }

  // Rubber band: keep the field within a few seconds of the player.
  const gap = playerProgress - car.progress;
  let topBoost = 1;
  if (gap > 500) topBoost = 1 + TUNING.rubberBand;
  else if (gap < -900) topBoost = 1 - TUNING.rubberBand * 0.8;
  void dt;
  return { throttle, brake, steer, drift: false, topBoost };
}

// Order the field by progress, highest first. Ties keep grid order.
export function raceOrder(cars) {
  return [...cars].sort((a, b) => b.progress - a.progress || a.slot - b.slot);
}
