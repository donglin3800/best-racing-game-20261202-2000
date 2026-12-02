// Cinder Bay Circuit: every number the race is tuned from.
// One file, one job: track shape, cars, race rules and tuning constants.

export const WORLD = { width: 3200, height: 2000 };
export const TRACK_WIDTH = 124;
export const LAPS_TO_WIN = 3;
export const CAR_COUNT = 6;
export const VIEW = { width: 1280, height: 720 };

// Control points of the centreline, clockwise. The loop is a long bottom
// straight, a tight hairpin at the east end, a fast top straight with a
// kink, and a pair of S-curves down the west side back to the start.
export const TRACK_POINTS = [
  [500, 1480], [1100, 1560], [1800, 1540], [2400, 1400],
  [2820, 1080], [2880, 720], [2560, 430], [1980, 360],
  [1450, 420], [1000, 340], [620, 520], [420, 820],
  [560, 1120], [380, 1330],
];

// The three cars the player can pick. Each trades top speed for grip.
export const PLAYER_CARS = [
  { id: 'ember', name: 'Ember GT', color: '#ffb020', stripe: '#7c2d12', top: 640, accel: 460, grip: 1.0, desc: 'Balanced — quick everywhere' },
  { id: 'harbor', name: 'Harbor S', color: '#22d3ee', stripe: '#0e7490', top: 700, accel: 420, grip: 0.88, desc: 'Fastest — loose in the hairpin' },
  { id: 'dune', name: 'Dune R', color: '#a3e635', stripe: '#3f6212', top: 590, accel: 500, grip: 1.12, desc: 'Grippy — brakes late, turns flat' },
];

// The five rivals. Their numbers and colours never change, so a screenshot
// always reads the same field.
export const RIVALS = [
  { name: 'Mara', color: '#f472b6', top: 655, accel: 450, grip: 0.98, skill: 0.97 },
  { name: 'Juno', color: '#a78bfa', top: 640, accel: 465, grip: 1.0, skill: 0.95 },
  { name: 'Kip', color: '#f87171', top: 625, accel: 470, grip: 1.02, skill: 0.92 },
  { name: 'Sable', color: '#e2e8f0', top: 610, accel: 440, grip: 1.04, skill: 0.9 },
  { name: 'Rook', color: '#fb923c', top: 600, accel: 430, grip: 1.0, skill: 0.87 },
];

export const TUNING = {
  brake: 760,
  drag: 0.22,
  offTrackDrag: 1.6,
  offTrackTop: 265,
  steerRate: 2.7,
  driftGrip: 0.45,
  carRadius: 24,
  checkpointEvery: 18,
  rubberBand: 0.06,
  aiLookaheadBase: 130,
  aiLookaheadSpeed: 0.38,
};

// Speed shown on the HUD: world px/s mapped to km/h.
export function kmh(speed) { return Math.round(speed * 0.31); }

export function formatTime(ms) {
  if (ms == null || !Number.isFinite(ms)) return '--:--.---';
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const mm = total % 1000;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(mm).padStart(3, '0')}`;
}
