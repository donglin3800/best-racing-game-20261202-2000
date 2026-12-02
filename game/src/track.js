// The track: a closed Catmull-Rom loop sampled into a dense centreline,
// with a tangent, a normal, a curvature and a checkpoint at every sample.
// Everything else (physics, AI, rendering) reads the track through this.

import { TRACK_POINTS, TRACK_WIDTH, TUNING } from './config.js';
import { clamp } from './random.js';

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  const per = 24;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      const [x, y] = catmull(p0, p1, p2, p3, k / per);
      samples.push({ x, y });
    }
  }
  const count = samples.length;
  // Cumulative distance along the loop, for progress and lap timing.
  const dist = new Array(count + 1).fill(0);
  for (let i = 0; i < count; i++) {
    const a = samples[i], b = samples[(i + 1) % count];
    dist[i + 1] = dist[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const length = dist[count];
  for (let i = 0; i < count; i++) {
    const prev = samples[(i - 1 + count) % count];
    const next = samples[(i + 1) % count];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len, ty = dy / len;
    const ahead = samples[(i + 6) % count];
    const turn = (ahead.x - samples[i].x) * ty - (ahead.y - samples[i].y) * tx;
    samples[i].tx = tx; samples[i].ty = ty;
    samples[i].nx = -ty; samples[i].ny = tx;
    samples[i].angle = Math.atan2(ty, tx);
    samples[i].s = dist[i];
    samples[i].curvature = turn;
  }
  return {
    samples, count, length, width: TRACK_WIDTH,
    // Nearest sample to a point, searching near the last known index so a
    // car cannot teleport its progress by cutting across the infield.
    nearest(x, y, hint) {
      let best = hint ?? 0, bestD = Infinity;
      const span = 40;
      for (let k = -span; k <= span; k++) {
        const i = (((hint ?? 0) + k) % count + count) % count;
        const s = samples[i];
        const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
        if (d < bestD) { bestD = d; best = i; }
      }
      // If the car is far from the hint (a reset, a shot), scan the loop.
      if (bestD > 400 * 400) {
        for (let i = 0; i < count; i++) {
          const s = samples[i];
          const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
          if (d < bestD) { bestD = d; best = i; }
        }
      }
      const s = samples[best];
      const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
      return { index: best, dist: Math.sqrt(bestD), lateral, sample: s };
    },
    // Point a little ahead on the centreline, for AI steering targets.
    ahead(index, metres) {
      let target = (index + Math.round(metres / (length / count))) % count;
      if (target < 0) target += count;
      return samples[target];
    },
    // The fastest speed a car should carry through the bend at index.
    cornerSpeed(index) {
      let worst = 0;
      for (let k = 0; k < 14; k++) {
        worst = Math.max(worst, Math.abs(samples[(index + k) % count].curvature));
      }
      // A straight (small bend) allows full speed; a hairpin (~90px bend
      // over the lookahead) forces the car down to about half speed.
      return clamp(660 - worst * 2.4, 300, 660);
    },
    checkpointIndex(sampleIndex) {
      return Math.floor(sampleIndex / TUNING.checkpointEvery);
    },
  };
}

// Grid slots at the start line: two columns, staggered, behind the line.
export function gridSlot(track, slot) {
  const col = slot % 2;
  const row = Math.floor(slot / 2);
  const back = 70 + row * 62;
  const s = track.samples[0];
  const at = track.ahead(0, -back);
  const side = (col === 0 ? -1 : 1) * 30;
  return {
    x: at.x + at.nx * side,
    y: at.y + at.ny * side,
    angle: at.angle,
  };
}
