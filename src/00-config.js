// Tuning. Everything that changes how the game feels lives here.
const CFG = {
  seed: 20417,
  shift: 300,            // seconds in one shift
  flight: {
    speed: 25, boost: 44, climb: 13,      // m/s
    accel: 2.6, drag: 1.7,                // response rate when steering, when coasting (1/s)
    boostAccel: 3.2, tilt: 0.42,          // tilt in radians at full acceleration
    radius: 0.95, ceiling: 215, bounce: 0.45,
    mouse: 0.0021, keyYaw: 1.9
  },
  battery: { drain: 1 / 13, trickle: 1 / 90, charge: 1 / 2.2 },   // per second
  pizza: { coolTime: 78, hitDamage: 0.018, hitMin: 5 },           // seconds from oven to stone cold
  pay: { base: 900, perMetre: 2.4, heat: 1100, care: 500, streak: 0.15 },
  drop: { radius: 5.5, height: 8, hold: 2 },
  noFly: { fine: 300, every: 3 },
  camera: { fov: 62, boost: 17, views: [[7.2, 1.9, 62, 0], [8.4, 2.3, 67, .105], [9.6, 2.7, 71, .13]] }  // close, medium, far: metres back, metres up, field of view, tilt down in radians
};
const TAU = Math.PI * 2;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
function makeRng(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  r.pick = l => l[Math.floor(r() * l.length)];
  r.chance = p => r() < p;
  return r;
}
