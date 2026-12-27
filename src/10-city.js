// City layout. Pure data, no rendering.
// Streets are laid out on a flat (u,v) plan, then bent by warp() so that nothing is quite square.
const warp = (u, v) => [
  u + 24 * Math.sin(v * 0.0052 + 0.6) + 7 * Math.sin(v * 0.014 + u * 0.004),
  v + 20 * Math.sin(u * 0.0055 + 1.1) + 7 * Math.sin(u * 0.012 - v * 0.005)
];
// Fixed-point inverse, good to a few centimetres.
const unwarp = (x, z) => { let u = x, v = z; for (let i = 0; i < 9; i++) { const p = warp(u, v); u += x - p[0]; v += z - p[1]; } return [u, v]; };

const T = { PLAIN: 0, PUNCH: 1, RIBBON: 2, CURTAIN: 3, BALCONY: 4, HOUSE: 5, SHED: 6, PAVE: 7, GLOW: 8, AC: 10, VEND: 11, GRASS: 12, GRAVEL: 13, PAD: 14, RAIL: 15, CONTAINER: 16 };
const hex = h => { const f = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return [f(h >> 16 & 255), f(h >> 8 & 255), f(h & 255)]; };

const DISTRICTS = {
  neon:  { name: 'Hoshimachi', short: 'Hoshi', jp: '星町', color: '#e8476a' },
  hills: { name: 'Nezu Hills', short: 'Hills', jp: '根津坂', color: '#8a9a5b' },
  bay:   { name: 'Shiokaze Bay', short: 'Bay', jp: '潮風湾', color: '#4f9db5' },
  core:  { name: 'Kasumi Core', short: 'Core', jp: '霞センター', color: '#8d8bb8' }
};

function buildCity() {
  const rnd = makeRng(CFG.seed);
  const C = {
    boxes: [], clutter: [], far: [], cyls: [], roofs: [], signs: [], colliders: [], roads: [], lights: [], glints: [],
    trees: [], poles: [], lanterns: [], plants: [], idle: [], wires: [], vending: [], parked: [], buildings: [], drops: [], walks: [], water: [], landmarks: [], noFly: [], mapBlocks: [], people: []
  };
  const U = [-560, -330, -90, 150, 370, 560], V = [-560, -330, -110, 120, 380];
  const UW = [20, 22, 28, 44, 22, 20], VW = [20, 26, 30, 26, 16];
  C.U = U; C.V = V; C.UW = UW; C.VW = VW; C.canal = 3; C.canalHalf = 16;
  const grid = [ // rows north to south
    ['hills', 'park', 'core', 'core', 'core'],
    ['hills', 'neon', 'neon', 'core', 'core'],
    ['temple', 'neon', 'neon', 'bay', 'bay'],
    ['hills', 'tower', 'bay', 'wheel', 'port']
  ];
  C.districtAt = (x, z) => {
    const [u, v] = unwarp(x, z);
    if (v > 388) return 'bay';
    let i = 0, j = 0; while (i < 4 && u > U[i + 1]) i++; while (j < 3 && v > V[j + 1]) j++;
    return { hills: 'hills', park: 'hills', temple: 'hills', tower: 'bay', wheel: 'bay', port: 'bay', neon: 'neon', core: 'core', bay: 'bay' }[grid[j][i]];
  };

  // Four corners. Edge P0->P1 is the front, running clockwise seen from above.
  const quad = (u0, v0, u1, v1, front = 0) => {
    const p = [warp(u0, v0), warp(u1, v0), warp(u1, v1), warp(u0, v1)];
    return [p[front], p[(front + 1) % 4], p[(front + 2) % 4], p[(front + 3) % 4]];
  };
  const at = (q, s, t) => { const a = [lerp(q[0][0], q[1][0], s), lerp(q[0][1], q[1][1], s)], b = [lerp(q[3][0], q[2][0], s), lerp(q[3][1], q[2][1], s)]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; };
  const sub = (q, s0, t0, s1, t1) => [at(q, s0, t0), at(q, s1, t0), at(q, s1, t1), at(q, s0, t1)];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const dims = q => [dist(q[0], q[1]), dist(q[1], q[2])];
  const rot = (x, z, w, d, a) => { const c = Math.cos(a), s = Math.sin(a), f = (i, j) => [x + c * i - s * j, z + s * i + c * j]; return [f(-w / 2, -d / 2), f(w / 2, -d / 2), f(w / 2, d / 2), f(-w / 2, d / 2)]; };
  const ang = q => Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]);
  Object.assign(C, { quad, at, sub, dims, rot, ang });

  const box = (list, q, y0, y1, type, col, o = {}) => { const b = { q, y0, y1, type, col, seed: o.seed ?? rnd(), base: o.base ?? y0, lit: o.lit ?? 0.5, shop: o.shop ?? 0, var: o.var ?? rnd() }; list.push(b); return b; };
  const solid = (q, y0, y1) => C.colliders.push({ q, y0, y1 });
  const light = (x, z, r, col, k = 1) => C.lights.push({ x, z, r, col, k });
  const glint = (x, y, z, col, size, blink = 0) => C.glints.push({ x, y, z, col, size, blink });
  const cyl = (x, z, r0, r1, y0, y1, col, kind = 0) => C.cyls.push({ x, z, r0, r1, y0, y1, col, kind });
  Object.assign(C, { box, solid, light, glint, cyl });

  // ---------- palettes, muted the way real Tokyo tile and mortar is ----------
  const WALLS = [0xc4c2bd, 0xaeb0b0, 0xd2d0ca, 0x9a9b9b, 0xc2b8a8, 0xdad8d3, 0x8c7566, 0xcfcfce, 0x9ea4a8, 0x74797e, 0xb3a898, 0xa7abac, 0xdcd9d0, 0x8d9092, 0xc9c1b2, 0xb8bcbe].map(hex);
  const HOUSES = [0xcfc8ba, 0xb8ad9a, 0xd8d4ca, 0x9d8f7c, 0x8c8378, 0xbfb6ab, 0x776a5e, 0xa9a59d].map(hex);
  const TILES = [0x34383d, 0x2c3036, 0x3b3c40, 0x3d3431, 0x2f3b44, 0x4a3a33].map(hex);
  const GLASS = [0x3d4e5a, 0x46525c, 0x35464c, 0x4d565e, 0x2f3d49].map(hex);
  const NEON = [[1, .16, .22], [1, .42, .12], [.15, .62, 1], [.2, .95, .75], [1, .2, .6], [1, .82, .35], [.95, .95, 1]];
  const WARM = [1, .62, .28], LAMP = [1, .72, .42], COOL = [.75, .88, 1];

  // ---------- rooftop kit ----------
  function parapet(q, y, h, col, list = C.clutter) {
    const [w, d] = dims(q), a = Math.min(.25 / w, .3), b = Math.min(.25 / d, .3);
    box(list, sub(q, 0, 0, 1, b), y, y + h, T.PLAIN, col); box(list, sub(q, 0, 1 - b, 1, 1), y, y + h, T.PLAIN, col);
    box(list, sub(q, 0, b, a, 1 - b), y, y + h, T.PLAIN, col); box(list, sub(q, 1 - a, b, 1, 1 - b), y, y + h, T.PLAIN, col);
  }
  function tank(p, y) {
    const r = rnd.range(1, 1.5), leg = hex(0x6a6d70);
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(C.clutter, rot(p[0] + i * r * .7, p[1] + j * r * .7, .12, .12, 0), y, y + 1.5, T.PLAIN, leg);
    if (rnd.chance(.55)) { cyl(p[0], p[1], r, r, y + 1.5, y + 3.6, hex(0xc8c9c4)); cyl(p[0], p[1], r * 1.02, r * .15, y + 3.6, y + 4.15, hex(0xb7b9b5)); }
    else box(C.clutter, rot(p[0], p[1], r * 2, r * 1.7, 0), y + 1.5, y + 3.5, T.PLAIN, hex(0xc5c3b6));
  }
  function acRow(q, y, n) {
    const a = ang(q), [w] = dims(q);
    for (let i = 0; i < n; i++) { const p = at(q, (i + .5) / n, .5); if ((i + 1) * 1.15 > w) break; box(C.clutter, rot(p[0], p[1], .95, .42, a), y + .12, y + .95, T.AC, hex(0xc3c4bd)); }
  }
  function bigAC(q, y) {
    const a = ang(q), n = rnd.int(1, 3);
    for (let i = 0; i < n; i++) { const p = at(q, (i + .5) / n, .5); box(C.clutter, rot(p[0], p[1], 1.7, 1.5, a), y + .15, y + 2.1, T.AC, hex(0xb3b6b4), { var: 1 }); }
  }
  function roofKit(q, y, wall, o = {}) {
    const [w, d] = dims(q);
    parapet(q, y, .9, wall);
    if (w < 6 || d < 6) return;
    const pad = o.pad, zones = [[.06, .62, .4, .94], [.6, .62, .94, .94], [.06, .08, .3, .5], [.66, .08, .94, .5]];
    // stair head
    const z = rnd.int(0, 1), s = zones[z], bq = sub(q, s[0], s[1], z ? s[2] : Math.min(s[2], s[0] + 5 / w), s[3]);
    const bh = rnd.range(2.6, 3.4);
    box(C.boxes, bq, y, y + bh, T.PLAIN, wall); solid(bq, y, y + bh);
    const c0 = at(bq, .5, .5);
    if (rnd.chance(.5)) tank(c0, y + bh);
    else if (rnd.chance(.5)) { cyl(c0[0], c0[1], .05, .03, y + bh, y + bh + rnd.range(3, 7), hex(0x8a8d90)); }
    const other = zones[1 - z], oq = sub(q, ...other);
    if (rnd.chance(.6)) bigAC(oq, y); else acRow(oq, y, rnd.int(2, 6));
    if (!pad && d > 9 && rnd.chance(.6)) acRow(sub(q, .1, .1, .9, .2), y, rnd.int(2, 7));
    if (!pad && w > 12 && rnd.chance(.35)) { // roof garden
      const gq = sub(q, .35, .12, .62, .5); box(C.clutter, gq, y, y + .45, T.GRASS, hex(0x5a6b3a));
      const p = at(gq, .5, .5); C.trees.push({ x: p[0], y: y + .4, z: p[1], h: rnd.range(2.6, 3.6), kind: 3, seed: rnd() });
    }
    if (!pad && rnd.chance(.5)) { const p = at(q, .5, .6), n = rnd.int(2, 5); box(C.clutter, rot(p[0], p[1], .35, Math.min(d * .6, 8), ang(q)), y + .3, y + .65, T.PLAIN, hex(0x9da1a3)); }
  }
  // ---------- signs ----------
  const SIGN_V = 30, SIGN_H = 22, BOARD = 24, placed = [[], [], []];
  const pickSign = (kind, n, q, apart) => { const [x, z] = at(q, .5, .5); let best = 0, bd = -1; for (let t = 0; t < 9; t++) { const id = rnd.int(0, n - 1); let d = 1e9; for (const p of placed[kind]) if (p[2] === id) d = Math.min(d, Math.hypot(p[0] - x, p[1] - z)); if (d > bd) { bd = d; best = id; } if (d > apart) break; } placed[kind].push([x, z, best]); return best; };
  function blade(q, y, h, w, side = 0) { // vertical sign sticking out of the front
    h = Math.min(h, w * 5); w = h / 5; const id = pickSign(0, SIGN_V, q, 70), [bw] = dims(q), th = .32, s0 = side ? 1 - (.1 + th) / bw : .1 / bw, d = dims(q)[1];
    const sq = sub(q, s0, -(w + .25) / d, s0 + th / bw, -.25 / d);
    C.signs.push({ q: sq, y0: y, y1: y + h, id, kind: 0, k: rnd.range(1.5, 2.4), flick: rnd.chance(.04) ? 1 : 0 });
    const p = at(sq, .5, .5), n = NEON[id % NEON.length]; light(p[0], p[1], 9, n, .5 * Math.min(1, 9 / Math.max(3, y)));
    box(C.clutter, sub(q, s0 + .08 / bw, -.25 / d, s0 + .2 / bw, 0), y + h * .2, y + h * .2 + .12, T.PLAIN, hex(0x555555));
    box(C.clutter, sub(q, s0 + .08 / bw, -.25 / d, s0 + .2 / bw, 0), y + h * .8, y + h * .8 + .12, T.PLAIN, hex(0x555555));
  }
  function band(q, y, h, a, b) { // horizontal sign on the front
    const id = pickSign(1, SIGN_H, q, 60), [bw, d] = dims(q), need = h * 5.33 / bw; if (need < b - a) { const m = lerp(a + need / 2, b - need / 2, rnd()); a = m - need / 2; b = m + need / 2; } else { h = (b - a) * bw / 5.33; }
    C.signs.push({ q: sub(q, a, -.35 / d, b, -.02 / d), y0: y, y1: y + h, id, kind: 1, k: rnd.range(1.2, 2.2), flick: 0 });
    const p = at(q, (a + b) / 2, -2 / d); light(p[0], p[1], 9, NEON[(id * 3) % NEON.length], .55);
  }
  function billboard(q, y) {
    const [w, d] = dims(q), bw = Math.min(w * .92, 15), h = bw * .5, s = (1 - bw / w) / 2, steel = hex(0x4b4f54);
    for (let i = 0; i <= 4; i++) { const p = lerp(s + .02, 1 - s - .02, i / 4); box(C.clutter, sub(q, p - .08 / w, .1, p + .08 / w, .1 + .16 / d), y, y + 2 + h, T.PLAIN, steel); box(C.clutter, sub(q, p - .06 / w, .1 + 1.6 / d, p + .06 / w, .1 + 1.72 / d), y, y + 2 + h * .7, T.PLAIN, steel); }
    for (let i = 0; i < 3; i++) box(C.clutter, sub(q, s, .1 + .1 / d, 1 - s, .1 + 1.7 / d), y + 1.8 + i * h * .33, y + 1.9 + i * h * .33, T.PLAIN, steel);
    const sq = sub(q, s, .1 - .3 / d, 1 - s, .1);
    C.signs.push({ q: sq, y0: y + 2, y1: y + 2 + h, id: pickSign(2, BOARD, sq, 260), kind: 2, k: 1.5, flick: 0 });
    solid(sub(q, s, .1 - .3 / d, 1 - s, .1 + 1.7 / d), y, y + 2 + h);
  }

  // the stack of tenant plates at the edge of a mixed-use building
  function plates(q, floors, side) {
    const [w, d] = dims(q), pw = Math.min(3.4, w * .34), h = pw / 5.33, s0 = side ? 1 - (pw + .15) / w : .15 / w;
    for (let f = 1; f < floors; f++) if (rnd.chance(.82)) { const y = 4 + f * FL - 2.6 + (FL - h) * .3; C.signs.push({ q: sub(q, s0, -.24 / d, s0 + pw / w, -.02 / d), y0: y, y1: y + h, id: rnd.int(0, SIGN_H - 1), kind: 1, k: rnd.range(1, 1.9), flick: rnd.chance(.02) ? 1 : 0 }); }
    const p = at(q, side ? .85 : .15, -2 / d); light(p[0], p[1], 9, NEON[rnd.int(0, 6)], .5);
  }
  function screen(q, y, bw, s) { // large facade screen
    const [w, d] = dims(q), h = bw / 2, a = s - bw / w / 2; C.signs.push({ q: sub(q, a, -.5 / d, a + bw / w, -.02 / d), y0: y, y1: y + h, id: pickSign(2, BOARD, q, 260), kind: 2, k: 1.5, flick: 0 }); const p = at(q, s, -5 / d); light(p[0], p[1], 20, rnd.pick(NEON), .8);
  }
  const lantern = (x, y, z, s = 1) => C.lanterns.push({ x, y, z, s });
  function dress(q, h, floors, k) { // everything a neon-district frontage wears
    const [w, d] = dims(q); if (w < 5) return;
    if (rnd.chance(.9 * k)) blade(q, rnd.range(4.4, 6), Math.min(h - 6, rnd.range(6, 9.5)), rnd.range(1.2, 1.9), 0);
    if (h > 19 && rnd.chance(.6 * k)) blade(q, rnd.range(13, Math.max(13.1, h - 8)), 7, rnd.range(1.1, 1.6), 0);
    const r = rnd(); if (r < .42 * k) plates(q, floors, 1); else if (r < .8 * k) blade(q, rnd.range(4.4, 7), Math.min(h - 6, rnd.range(5, 8.5)), rnd.range(1, 1.6), 1);
    if (w > 12) { if (rnd.chance(.85 * k)) band(q, 3.3, 1.2, .05, .47); if (rnd.chance(.7 * k)) band(q, 3.3, 1.2, .53, .95); } else if (rnd.chance(.85 * k)) band(q, 3.3, 1.2, .06, .94);
    if (floors > 4 && rnd.chance(.3 * k)) band(q, h - 3, 2.3, .12, .88); if (floors > 4 && w > 10 && rnd.chance(.24 * k)) screen(q, h * .52, Math.min(w * .62, 9), .5);
    if (rnd.chance(.42 * k)) { const n = Math.floor(Math.min(w * .5, 7) / .75), s = rnd.range(.1, .4); for (let i = 0; i < n; i++) { const p = at(q, s + i * .75 / w, -.55 / d); lantern(p[0], 2.72, p[1]); } const p = at(q, s + .1, -1.5 / d); light(p[0], p[1], 6, [1, .25, .08], .8); }
    for (let i = 0; i < 3; i++) if (rnd.chance(.4 * k)) { const s = rnd.range(.05, .95), c = rnd.pick([0xb8341f, 0xc79a1c, 0x2c5f8a, 0x4b4e50].map(hex)), n = rnd.int(1, 3), p = at(q, s, -.45 / d); for (let j = 0; j < n; j++) box(C.clutter, rot(p[0], p[1], .46, .36, ang(q) + rnd.range(-.15, .15)), .12 + j * .3, .12 + j * .3 + .28, T.PLAIN, c); }
  }

  // ---------- buildings ----------
  const FL = 3.3;
  function record(q, h, kind, dis) { const b = { q, h, kind, dis, pad: false }; C.buildings.push(b); return b; }
  function zakkyo(q, floors, o = {}) {
    const [w, d] = dims(q), h = 4 + floors * FL + .4, wall = rnd.pick(WALLS), r = rnd();
    const type = o.type ?? (r < .5 ? T.PUNCH : r < .78 ? T.RIBBON : T.CURTAIN);
    const col = type === T.CURTAIN ? rnd.pick(GLASS) : wall, lit = rnd.range(.28, .6);
    const b = record(q, h, 'zakkyo', o.dis || 'neon');
    b.pad = o.pad;
    const set = !o.pad && floors > 6 && d > 11 && rnd.chance(.35) ? rnd.int(2, 3) : 0, h1 = h - set * FL;
    box(C.boxes, q, 0, h1, type, col, { lit, shop: 1 }); solid(q, 0, h1);
    let rq = q;
    if (set) { rq = sub(q, 0, .3, 1, 1); box(C.boxes, rq, h1, h, type, col, { lit, base: 0 }); solid(rq, h1, h); parapet(sub(q, 0, 0, 1, .3), h1, 1, wall); }
    roofKit(rq, h, wall, o);
    const front = at(q, .5, -2 / d); light(front[0], front[1], 9, rnd.chance(.6) ? WARM : COOL, .8);
    b.floors = floors; b.roofQ = rq; b.main = C.boxes.findLast(k => k.shop === 1 && k.q === q);
    if (o.quiet) { if (rnd.chance(.4)) band(q, 3.35, 1.1, .1, .9); if (rnd.chance(.3)) blade(q, 5, 6, 1.2, 0); }
    else { b.neon = 1; dress(q, h1, floors, 1); if (!o.pad && w > 9 && floors > 3 && rnd.chance(.5)) billboard(rq, h); }
    // back-of-house condensers climbing the rear wall
    for (let f = 1; f < floors; f++) if (rnd.chance(.6)) { const s = rnd.range(.15, .8); const p = at(q, s, 1 + .35 / d); box(C.clutter, rot(p[0], p[1], .9, .4, ang(q) + Math.PI), 4 + f * FL - .6, 4 + f * FL + .2, T.AC, hex(0xbdbeb6)); }
    if (h > 45) aviation(rq, h);
    return b;
  }
  function aviation(q, y) { for (const [s, t] of [[.04, .04], [.96, .04], [.96, .96], [.04, .96]]) { const p = at(q, s, t); glint(p[0], y + 1.4, p[1], [1, .05, .03], 1.5, 1 + ((y * 7) % 1)); } }
  function tower(q, h, o = {}) {
    const [w, d] = dims(q), glassy = o.type ?? (rnd.chance(.55) ? T.CURTAIN : T.RIBBON), col = glassy === T.CURTAIN ? rnd.pick(GLASS) : rnd.pick(WALLS);
    const b = record(q, h, 'tower', o.dis || 'core'), lit = rnd.range(.26, .56), sd = rnd();
    box(C.boxes, q, 0, 11.4, T.CURTAIN, rnd.pick(GLASS), { lit: .85, shop: 2 }); solid(q, 0, 11.4);
    parapet(q, 11.4, 1.1, hex(0x8b8d8e));
    let y = 11.4, s = .1, sq = sub(q, s, s, 1 - s, 1 - s);
    const steps = rnd.int(1, 3), cut = [1, .8, .62], form = h > 60 ? rnd.int(0, 5) : 9;
    for (let i = 0; i < steps; i++) {
      const top = i === steps - 1 ? h : h * (steps === 2 ? .72 : [.55, .8][i]);
      box(C.boxes, sq, y, top, glassy, col, { lit, base: 0, seed: sd, var: .3 }); solid(sq, y, top);
      if (i < steps - 1) { parapet(sq, top, 1, col); const e = .09; sq = i % 2 ? sub(sq, 0, e, 1, 1 - e) : sub(sq, e, 0, 1 - e, 1); }
      y = top;
    }
    if (form === 1) { // twin heads
      const e = rnd.range(16, 30); for (const [a, b2] of [[0, .4], [.6, 1]]) { const t = sub(sq, a, .06, b2, .94); box(C.boxes, t, y, y + e, glassy, col, { lit, base: 0, seed: sd, var: .3 }); solid(t, y, y + e); parapet(t, y + e, 1.2, col); aviation(t, y + e); } }
    else if (form === 2) { // tapering crown
      let t = sq; for (let i = 0; i < 4; i++) { t = sub(t, .1, .1, .9, .9); box(C.boxes, t, y + i * 5.4, y + (i + 1) * 5.4, glassy, col, { lit: .8, base: 0, seed: sd, var: .3 }); solid(t, y + i * 5.4, y + (i + 1) * 5.4); } const p = at(t, .5, .5); cyl(p[0], p[1], .5, .08, y + 21.6, y + 40, hex(0xb8bcc0)); aviation(t, y + 21); }
    else if (form === 3) { // lantern crown
      const t = sub(sq, .06, .06, .94, .94); box(C.boxes, t, y, y + 5.2, T.GLOW, [.62, .60, .52].map(k => k * .55), {}); for (let i = 0; i <= 8; i++) for (const [a, b2] of [[i / 8, 0], [i / 8, 1], [0, i / 8], [1, i / 8]]) { const p = at(sq, lerp(.02, .98, a), lerp(.02, .98, b2)); box(C.clutter, rot(p[0], p[1], .6, .6, ang(sq)), y, y + 7, T.PLAIN, col); } solid(sq, y, y + 7); }
    else if (form === 4) { // side core rising past the slab
      const t = sub(sq, -.02, .3, .16, .7); box(C.boxes, t, 11.4, y + 14, T.PLAIN, hex(0x6d7276)); solid(t, 11.4, y + 14); box(C.clutter, sub(t, -.03, .44, .02, .56), 14, y + 12, T.GLOW, [.35, .42, .5], {}); }
    const cr = sub(sq, .2, .2, .8, .8), ch = rnd.range(4, 9);
    if (form !== 2 && form !== 3) parapet(sq, y, 1.6, hex(0x7c8084)); if (form === 2 || form === 1) { b.top = y; const c = at(q, .5, -3 / d); light(c[0], c[1], 16, [1, .8, .58], .9); aviation(sq, h * .55); return b; } box(C.boxes, cr, y, y + ch, T.PLAIN, hex(0x74787c)); solid(cr, y, y + ch);
    for (let i = 0; i < 3; i++) { const p = at(cr, .2 + i * .3, .5); cyl(p[0], p[1], 1.5, 1.5, y + ch, y + ch + 1.3, hex(0x9aa0a4), 1); }
    if (rnd.chance(.5)) { const p = at(cr, .5, .2); cyl(p[0], p[1], .22, .08, y + ch, y + ch + rnd.range(9, 20), hex(0xb8bcc0)); }
    aviation(sq, y + 1); if (h > 90) aviation(sq, h * .55);
    b.top = y; const c = at(q, .5, -3 / d); light(c[0], c[1], 16, [1, .8, .58], .9);
    return b;
  }
  function mansion(q, floors, o = {}) {
    const [w, d] = dims(q), h = 3.6 + floors * 3, wall = rnd.pick(WALLS);
    const b = record(q, h, 'mansion', o.dis || 'bay'); b.pad = o.pad;
    box(C.boxes, q, 0, h, T.BALCONY, wall, { lit: rnd.range(.4, .65), shop: rnd.chance(.4) ? 1 : 0 }); solid(q, 0, h);
    roofKit(q, h, wall, o); if (h > 45) aviation(q, h);
    // stair and lift core breaks the slab silhouette
    if (floors > 5) { const cq = sub(q, .42, .9, .58, 1 + 2.2 / d); box(C.boxes, cq, 0, h + 3.2, T.PLAIN, wall.map(c => c * .82)); solid(cq, 0, h + 3.2); }
    const p = at(q, .5, -2 / d); light(p[0], p[1], 8, LAMP, .45);
    return b;
  }
  function house(q) {
    const [w, d] = dims(q), fl = rnd.chance(.8) ? 2 : 3, h = fl * 2.8 + .3, wall = rnd.pick(HOUSES);
    const b = record(q, h, 'house', 'hills'); b.low = true;
    const flat = rnd.chance(.25);
    box(C.boxes, q, 0, h, T.HOUSE, wall, { lit: rnd.range(.3, .7) });
    { // the small stuff that collects around a house
      const [w, d] = dims(q), a = ang(q), put = (f, s, off, W, D, y, H, t, c) => { const Q = [0, 1, 2, 3].map(i => q[(i + f) % 4]), [L, dd] = dims(Q), p = at(Q, s, -off / dd); box(C.clutter, rot(p[0], p[1], W, D, ang(Q)), y, y + H, t, c); };
      for (const f of [0, 1, 2, 3]) { put(f, .03, .06, .09, .09, .1, h - .3, T.PLAIN, hex(0x8b8d8c)); put(f, .5, .05, (f % 2 ? d : w) - .1, .06, .1, .42, T.PLAIN, hex(0x7c7a75)); if (rnd.chance(.6)) { const s = rnd.range(.2, .8); put(f, s, .42, .82, .32, .22, .62, T.AC, hex(0xcfd0cb)); if (h > 5) put(f, s + .06, .05, .05, .05, .8, h - 1.2, T.PLAIN, wall.map(k => k * .8)); } if (rnd.chance(.45)) put(f, rnd.range(.1, .9), .08, .3, .14, 1.4, .42, T.PLAIN, hex(0x9da09f)); if (rnd.chance(.55)) { const s = rnd.range(.1, .75), n = rnd.int(2, 5); for (let i = 0; i < n; i++) { const z = rnd.range(.22, .4); put(f, s + i * .5 / (f % 2 ? d : w), .35, z, z, .1, z, T.PLAIN, hex(rnd.pick([0x9a4f30, 0x6f7376, 0x3d5a78, 0xb9b2a2]))); { const Q = [0, 1, 2, 3].map(k => q[(k + f) % 4]), p = at(Q, s + i * .5 / (f % 2 ? d : w), -.35 / dims(Q)[1]); C.plants.push({ x: p[0], y: .1 + z, z: p[1], s: rnd.range(.35, .95), a: rnd() * 6, c: rnd() }); } } } if (rnd.chance(.3)) put(f, rnd.range(.2, .8), .2, .9, .06, 3.1, .5, T.RAIL, hex(0xb9bcbc)); }
    }
    if (flat) { solid(q, 0, h + .6); parapet(q, h, .7, wall, C.boxes); if (rnd.chance(.5)) acRow(sub(q, .1, .7, .9, .9), h, 2); }
    else {
      const o = .5, rq = sub(q, -o / w, -o / d, 1 + o / w, 1 + o / d), rh = Math.min(w, d) * rnd.range(.26, .36);
      C.roofs.push({ q: w > d ? rq : [rq[1], rq[2], rq[3], rq[0]], y: h - .05, h: rh, col: rnd.pick(TILES), hip: rnd.chance(.35) ? .28 : 0, wall });
      solid(q, 0, h + rh * .7);
    }
    if (rnd.chance(.5)) { const eq = sub(q, .1, -1.6 / d, .5, 0); box(C.boxes, eq, 2.5, 2.68, T.PLAIN, rnd.pick(TILES)); }
    if (rnd.chance(.6)) { const p = at(q, rnd.range(.2, .8), -.35 / d); box(C.clutter, rot(p[0], p[1], .85, .35, ang(q)), .05, .75, T.AC, hex(0xc3c4bd)); }
    const p = at(q, .6, -1 / d); if (rnd.chance(.5)) light(p[0], p[1], 4, WARM, .4);
    return b;
  }
  function shed(q, h) {
    const [w, d] = dims(q), col = rnd.pick([0x7b8b91, 0x8a8f8c, 0x9a8f7e, 0x5f6f78, 0xa4a39b].map(hex));
    const b = record(q, h, 'shed', 'bay'); box(C.boxes, q, 0, h, T.SHED, col, { lit: .5 });
    C.roofs.push({ q: w > d ? q : [q[1], q[2], q[3], q[0]], y: h, h: Math.min(w, d) * .13, col: hex(0x7d8488), hip: 0, wall: col, metal: 1 }); solid(q, 0, h + 1.5);
    const p = at(q, .5, -2 / d); light(p[0], p[1], 11, LAMP, .8); return b;
  }

  // ---------- open lots ----------
  function coinPark(q) {
    const [w, d] = dims(q); box(C.boxes, q, 0, .06, T.PLAIN, hex(0x4a4c4e));
    const n = Math.floor(w / 2.7), a = ang(q);
    for (let i = 0; i < n; i++) { const p = at(q, (i + .5) / n, .62); if (rnd.chance(.65)) C.parked.push({ x: p[0], z: p[1], a: a + Math.PI / 2, y: .06, seed: rnd() }); const l = at(q, i / n, .6); box(C.clutter, rot(l[0], l[1], .1, 4.6, a), .06, .075, T.PLAIN, hex(0xb8b8b0)); }
    const s = at(q, .06, .06); C.signs.push({ q: rot(s[0], s[1], .3, 1.3, a), y0: 2.6, y1: 5.2, id: SIGN_V, kind: 0, k: 1.6, flick: 0 }); cyl(s[0], s[1], .09, .09, 0, 2.6, hex(0x888888)); light(s[0], s[1], 11, [1, .85, .4], .9);
    vend(at(q, .16, .1), a); return q;
  }
  const VCOL = [0xa9aaa8, 0x9c1d24, 0x1a4279, 0xb3b1ab].map(hex);
  function vend(p, a) { const c = rnd.pick(VCOL); box(C.clutter, rot(p[0], p[1], 1.05, .75, a), .02, 1.9, T.VEND, c); light(p[0] + Math.sin(a) * 1, p[1] - Math.cos(a) * 1, 4.5, [.85, .93, 1], .9); }
  function pocketPark(q) { box(C.boxes, q, 0, .18, T.GRAVEL, hex(0x8d8371)); const n = rnd.int(2, 4); for (let i = 0; i < n; i++) { const p = at(q, rnd.range(.15, .85), rnd.range(.2, .85)); C.trees.push({ x: p[0], y: .1, z: p[1], h: rnd.range(6, 9), kind: 0, seed: rnd() }); } const p = at(q, .5, .5); light(p[0], p[1], 10, LAMP, .5); }

  // ---------- subdivision ----------
  const alleys = [];
  function strip(kind, u0, v0, u1, v1, along, w) { C.roads.push({ kind, u0, v0, u1, v1, along, w }); }
  function split(r, dis, depth) {
    const [u0, v0, u1, v1] = r, w = u1 - u0, d = v1 - v0, max = { hills: 52, neon: 58, core: 100, bay: 78 }[dis];
    if (Math.max(w, d) > max) {
      const alley = depth === 0 ? (dis === 'hills' ? 7 : 9) : { hills: 4.4, neon: 5.2, core: 9, bay: 8 }[dis], t = rnd.range(.38, .62);
      if (w > d) { const m = u0 + w * t; strip('alley', m - alley / 2, v0, m + alley / 2, v1, 'v', alley); alleys.push([m, v0, m, v1, alley, dis]); split([u0, v0, m - alley / 2, v1], dis, depth + 1); split([m + alley / 2, v0, u1, v1], dis, depth + 1); }
      else { const m = v0 + d * t; strip('alley', u0, m - alley / 2, u1, m + alley / 2, 'u', alley); alleys.push([u0, m, u1, m, alley, dis]); split([u0, v0, u1, m - alley / 2], dis, depth + 1); split([u0, m + alley / 2, u1, v1], dis, depth + 1); }
      return;
    }
    block(r, dis);
  }
  function slab(u0, v0, u1, v1, y, type = T.PAVE, col = hex(0x8b8882)) {
    const nu = Math.max(1, Math.ceil((u1 - u0) / 24)), nv = Math.max(1, Math.ceil((v1 - v0) / 24));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) box(C.boxes, quad(lerp(u0, u1, i / nu), lerp(v0, v1, j / nv), lerp(u0, u1, (i + 1) / nu), lerp(v0, v1, (j + 1) / nv)), -.3, y, type, col, { var: .5, lit: 0 });
  }
  function block(r, dis) {
    const [U0, V0, U1, V1] = r; slab(U0, V0, U1, V1, .12); C.mapBlocks.push({ r, dis });
    const m = dis === 'hills' ? .7 : 1.1, u0 = U0 + m, v0 = V0 + m, u1 = U1 - m, v1 = V1 - m;
    const horiz = u1 - u0 >= v1 - v0, L = horiz ? u1 - u0 : v1 - v0, D = horiz ? v1 - v0 : u1 - u0;
    const deep = { hills: 13, neon: 20, core: 42, bay: 26 }[dis], rows = D > deep * 1.35 ? 2 : 1;
    for (let k = 0; k < rows; k++) {
      const a = D / rows * k + (k ? .4 : 0), b = D / rows * (k + 1) - (k ? 0 : rows > 1 ? .4 : 0);
      let x = 0;
      while (x < L - 1) {
        const lo = { hills: 8, neon: 8, core: 34, bay: 17 }[dis], hi = { hills: 12.5, neon: 17, core: 52, bay: 34 }[dis];
        let w = rnd.range(lo, hi); if (L - x - w < lo) w = L - x;
        const g = dis === 'hills' ? .7 : .22, s0 = x + g, s1 = x + w - g, back = dis === 'hills' ? rnd.range(1.2, 3.2) : rows > 1 ? .5 : 0;
        const fr = horiz ? (k ? 2 : 0) : (k ? 1 : 3);
        let a0 = a, b0 = b; if (k) a0 += back; else if (rows > 1) b0 -= back;
        const q = horiz ? quad(u0 + s0, v0 + a0, u0 + s1, v0 + b0, fr) : quad(u0 + a0, v0 + s0, u0 + b0, v0 + s1, fr);
        lot(q, dis, horiz ? u0 + (s0 + s1) / 2 : u0 + (a0 + b0) / 2, horiz ? v0 + (a0 + b0) / 2 : v0 + (s0 + s1) / 2);
        x += w;
      }
    }
  }
  function lot(q, dis, u, v) {
    const [w, d] = dims(q), r = rnd();
    if (dis === 'hills') {
      if (r < .045) return coinPark(q); if (r < .08) return pocketPark(q);
      if (r < .17 && w > 9) return mansion(q, rnd.int(3, 6), { dis: 'hills' });
      return house(q);
    }
    if (dis === 'neon') {
      const c = Math.hypot(u + 90, v + 110); // taller toward the crossing
      if (r < .04) return coinPark(q);
      const f = Math.round(rnd.range(3, 7) + 7 * Math.exp(-(c * c) / 9000) * rnd.range(.5, 1.2));
      return zakkyo(q, clamp(f, 2, 14));
    }
    if (dis === 'core') {
      if (w * d < 700) return zakkyo(q, rnd.int(7, 13), { quiet: 1, dis: 'core' });
      return tower(q, 60 + 105 * Math.pow(rnd(), 1.5) * (1 - .3 * smooth(-100, 100, v)));
    }
    if (r < .12) return shed(q, rnd.range(7, 11));
    if (r < .17) return pocketPark(q);
    if (r < .3) return zakkyo(q, rnd.int(3, 7), { quiet: 1, dis: 'bay' });
    return mansion(q, rnd.chance(.25) ? rnd.int(13, 24) : rnd.int(5, 12), { dis: 'bay' });
  }

  // ---------- shop: corner lot overlooking the scramble ----------
  function shop(r) {
    const q = quad(...r, 3), h = 25.4, wall = hex(0x9a8f82);
    box(C.boxes, q, 0, h, T.RIBBON, wall, { lit: .8, shop: 1 + 14 / 64, var: .2 }); solid(q, 0, h); C.buildings.push({ q, h, kind: 'shop', dis: 'neon' });
    parapet(q, h, .7, wall, C.boxes); slab(r[0] - 1, r[1] - 1, r[2] + 1, r[3] + 1, .12);
    blade(q, 6, 13, 1.7, 0); band(q, 3.35, 1.1, .1, .9);
    const c = at(q, .54, .36); C.shop = { q, x: c[0], y: h, z: c[1], a: ang(q) }; light(c[0], c[1], 14, [1, .5, .25], .5);
    // kiosk at the back of the roof
    const k = sub(q, .12, .7, .88, .97); box(C.boxes, k, h, h + 4.2, T.PLAIN, hex(0xb73228)); solid(k, h, h + 4.4); C.shop.kiosk = k;
  }

  // ---------- superblocks ----------
  const rect = (i, j) => [U[i] + UW[i] / 2, V[j] + VW[j] / 2, U[i + 1] - UW[i + 1] / 2, V[j + 1] - VW[j + 1] / 2];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) {
    const R = rect(i, j), kind = grid[j][i], s = 5, I = [R[0] + s, R[1] + s, R[2] - s, R[3] - s];
    // pavement ring
    slab(R[0], R[1], R[2], I[1], .15); slab(R[0], I[3], R[2], R[3], .15); slab(R[0], I[1], I[0], I[3], .15); slab(I[2], I[1], R[2], I[3], .15);
    C.walks.push([R[0] + 2.6, R[1] + 2.6, R[2] - 2.6, R[1] + 2.6], [R[2] - 2.6, R[1] + 2.6, R[2] - 2.6, R[3] - 2.6], [R[2] - 2.6, R[3] - 2.6, R[0] + 2.6, R[3] - 2.6], [R[0] + 2.6, R[3] - 2.6, R[0] + 2.6, R[1] + 2.6]);
    // kerb trees and lamps
    const edge = (u0, v0, u1, v1, nu, nv) => {
      const L = Math.hypot(u1 - u0, v1 - v0), n = Math.round(L / 11);
      for (let k = 1; k < n; k++) { const t = k / n, u = lerp(u0, u1, t), v = lerp(v0, v1, t), p = warp(u, v);
        if (k % 3 === 1) { const p2 = warp(u + nu * 3, v + nv * 3); C.poles.push({ x: p[0], z: p[1], dx: p2[0] - p[0], dz: p2[1] - p[1], kind: 'lamp' }); light(p2[0], p2[1], 13, LAMP, 1.25); }
        else if (rnd.chance(kind === 'neon' ? .5 : .82)) { C.trees.push({ x: p[0], y: .15, z: p[1], h: rnd.range(6, 9), kind: kind === 'hills' ? 0 : 1, seed: rnd() }); box(C.clutter, rot(p[0], p[1], 1.3, 1.3, 0), .1, .19, T.GRAVEL, hex(0x55483a)); } }
    };
    edge(R[0] + 1.1, R[1] + 1.1, R[2] - 1.1, R[1] + 1.1, 0, -1); edge(R[0] + 1.1, R[3] - 1.1, R[2] - 1.1, R[3] - 1.1, 0, 1);
    edge(R[0] + 1.1, R[1] + 1.1, R[0] + 1.1, R[3] - 1.1, -1, 0); edge(R[2] - 1.1, R[1] + 1.1, R[2] - 1.1, R[3] - 1.1, 1, 0);
    if (DISTRICTS[kind]) {
      if (i === 2 && j === 2) { const a = [I[0], I[1], I[0] + 27, I[1] + 24]; shop(a); strip('alley', a[2] + 1, a[1], a[2] + 6, a[3], 'v', 5); strip('alley', I[0], a[3] + 1, I[2], a[3] + 6, 'u', 5); split([a[2] + 6, I[1], I[2], a[3]], kind, 1); split([I[0], a[3] + 6, I[2], I[3]], kind, 0); }
      else split(I, kind, 0);
    } else special(kind, I);
  }

  function special(kind, I) {
    const [u0, v0, u1, v1] = I, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, W = u1 - u0, H = v1 - v0;
    const bushes = (n, ok) => { for (let i = 0, t = 0; i < n && t < n * 14; t++) { const u = rnd.range(u0 + 2, u1 - 2), v = rnd.range(v0 + 2, v1 - 2); if (!ok(u, v)) continue; const p = warp(u, v), h = rnd.range(1.9, 3); C.trees.push({ x: p[0], y: -h * .36, z: p[1], h, kind: rnd.chance(.2) ? 3 : 0, seed: rnd() * .7, bush: 1 }); i++; } };
    const scatter = (n, ok, hs, kinds) => { for (let i = 0, t = 0; i < n && t < n * 8; t++) { const u = rnd.range(u0 + 3, u1 - 3), v = rnd.range(v0 + 3, v1 - 3); if (!ok(u, v)) continue; const p = warp(u, v); if (C.trees.some(q => Math.abs(q.x - p[0]) < 3.6 && Math.abs(q.z - p[1]) < 3.6)) continue; C.trees.push({ x: p[0], y: .15, z: p[1], h: rnd.range(...hs), kind: rnd.pick(kinds), seed: rnd() }); i++; } };
    C.mapBlocks.push({ r: I, dis: kind === 'port' || kind === 'wheel' ? 'bay' : 'park' });
    if (kind === 'park') {
      // Garden with a pond, closed airspace above it
      slab(u0, v0, u1, v1, .14, T.GRASS, hex(0x4d5c34));
      const p = warp(cu, cv); C.pond = { x: p[0], z: p[1], r: 38 };
      scatter(150, (u, v) => Math.hypot(u - cu, v - cv) > 50, [6, 13], [0, 0, 2, 1]);
      C.noFly.push({ x: p[0], z: p[1], r: 92, name: 'Imperial garden' });
      C.landmarks.push({ name: 'Garden', x: p[0], z: p[1] }); bushes(80, (u, v) => { const r = Math.hypot(u - cu, v - cv); return r > 49 && r < 60 || r > 85; }); pathRing(cu, cv, 46, 3); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, q = warp(cu + Math.cos(a) * 50, cv + Math.sin(a) * 50); stoneLamp(q); }
    } else if (kind === 'temple') {
      slab(u0, v0, u1, v1, .14, T.GRAVEL, hex(0xa39a86));
      const p = warp(cu + 45, cv - 35), h = warp(cu - 15, cv - 30), g = warp(cu - 15, cv + 72);
      C.temple = { pagoda: p, hall: h, gate: g }; solid(rot(p[0], p[1], 13, 13, 0), 0, 36); solid(rot(h[0], h[1], 34, 22, 0), 0, 15); solid(rot(g[0], g[1], 16, 6, 0), 5, 11);
      scatter(95, (u, v) => { const x = u - cu, y = v - cv; return !(Math.abs(x + 15) < 26 && y > -52) && Math.hypot(x - 45, y + 35) > 16; }, [6, 12], [0, 2, 1, 0]);
      C.landmarks.push({ name: 'Pagoda', x: p[0], z: p[1] });
      for (let k = 0; k < 7; k++) for (const s of [-1, 1]) stoneLamp(warp(cu - 15 + s * 7, cv + 62 - k * 11));
      C.temple.path = [cu - 15, cv - 16, cu - 15, cv + 95]; light(h[0], h[1] + 14, 22, WARM, 1.2); light(p[0], p[1], 18, WARM, 1); for (const [a, b] of [[-48, -10], [-46, 30], [22, 20], [50, 5], [24, 55], [54, 48], [-44, 66], [-50, -48], [14, -64]]) { const q = warp(cu + a, cv + b); stoneLamp(q); light(q[0], q[1], 13, WARM, .8); }
      { const wl = (a, b, c, e) => { const n = Math.max(1, Math.round(Math.hypot(c - a, e - b) / 14)); for (let i = 0; i < n; i++) { const p0 = [lerp(a, c, i / n), lerp(b, e, i / n)], p1 = [lerp(a, c, (i + 1) / n), lerp(b, e, (i + 1) / n)], hz = Math.abs(c - a) > Math.abs(e - b), f = k => hz ? quad(p0[0], p0[1] - k, p1[0], p1[1] + k) : quad(p0[0] - k, p0[1], p1[0] + k, p1[1], 1); const q = f(.22); box(C.boxes, q, 0, 1.9, T.PLAIN, hex(0xd8cfba)); solid(q, 0, 2.3); C.roofs.push({ q: f(.62), y: 1.88, h: .5, col: hex(0x33373b), hip: 0, wall: hex(0x5a4030) }); } }; wl(u0 + 1, v0 + 1, u1 - 1, v0 + 1); wl(u0 + 1, v0 + 1, u0 + 1, v1 - 1); wl(u1 - 1, v0 + 1, u1 - 1, v1 - 1); wl(u0 + 1, v1 - 1, cu - 24, v1 - 1); wl(cu - 6, v1 - 1, u1 - 1, v1 - 1); }
      for (let k = 0; k < 6; k++) { const a = rnd.range(u0 + 12, u1 - 34), b = rnd.range(v0 + 12, v1 - 30); if (Math.abs(a + 10 - cu + 15) < 38 && b > cv - 60) continue; slab(a, b, a + rnd.range(14, 24), b + rnd.range(12, 20), .2, T.GRASS, hex(0x4a5a30)); }
      bushes(70, (u, v) => { const x = u - cu + 15, y = v - cv; return (Math.abs(Math.abs(x) - 9.5) < 1.6 && y > -8) || (Math.abs(x) > 26 && rnd.chance(.5)); });
      for (let k = 0; k < 16; k++) { const p = warp(cu - 15 + rnd.range(-6, 6), cv + rnd.range(-12, 90)); C.idle.push({ x: p[0], z: p[1], a: rnd() * TAU }); }
      for (let k = 0; k < 9; k++) slab(cu - 19, cv - 16 + k * 12, cu - 11, cv - 4 + k * 12, .2, T.PAVE, hex(0x9b958b));
    } else if (kind === 'tower') {
      slab(u0, v0, u1, v1, .14, T.GRASS, hex(0x4d5a36));
      const p = warp(cu, cv + 10); C.tower = { x: p[0], z: p[1], h: 196, r: 30 };
      solid(rot(p[0], p[1], 50, 50, 0), 0, 6); solid(rot(p[0], p[1], 40, 40, 0), 6, 40); solid(rot(p[0], p[1], 21, 21, 0), 40, 92); solid(rot(p[0], p[1], 13, 13, 0), 92, 150); solid(rot(p[0], p[1], 5, 5, 0), 150, 196);
      box(C.boxes, rot(p[0], p[1], 40, 32, ang(quad(u0, v0, u1, v1))), 0, 13, T.CURTAIN, hex(0x5a4a42), { lit: .95, shop: 2 }); solid(rot(p[0], p[1], 40, 32, 0), 0, 13);
      scatter(140, (u, v) => Math.hypot(u - cu, v - cv - 10) > 48, [6, 12], [0, 1, 0, 2]); pathRing(cu, cv + 10, 42, 5);
      C.landmarks.push({ name: 'Akane Tower', x: p[0], z: p[1] }); bushes(90, (u, v) => { const r = Math.hypot(u - cu, v - cv - 10); return r > 46 && r < 52 || r > 80; }); for (let k = 0; k < 40; k++) { const a = rnd() * TAU, r = rnd.range(34, 45), q = warp(cu + Math.cos(a) * r, cv + 10 + Math.sin(a) * r); C.idle.push({ x: q[0], z: q[1], a: rnd() * TAU }); } light(p[0], p[1], 55, [1, .42, .16], 1.1);
      for (let k = 0; k < 10; k++) { const a = k / 10 * TAU, q = warp(cu + Math.cos(a) * 42, cv + 10 + Math.sin(a) * 42); C.poles.push({ x: q[0], z: q[1], dx: 0, dz: 1, kind: 'park' }); light(q[0], q[1], 11, LAMP, .9); }
    } else if (kind === 'wheel') {
      slab(u0, v0, u1, v1, .14, T.PAVE, hex(0x9a948a));
      const p = warp(cu + 20, v1 - 62); C.wheel = { x: p[0], z: p[1], y: 52, r: 44, a: .35 }; C.landmarks.push({ name: 'Moon Wheel', x: p[0], z: p[1] });
      const c = Math.cos(.35), s = Math.sin(.35); for (let k = -4; k <= 4; k++) { const hx = k * 9.6, hh = Math.sqrt(Math.max(0, 47 * 47 - hx * hx)); solid(rot(p[0] + hx * c, p[1] + hx * s, 10, 5, .35), 52 - hh, 52 + hh); }
      light(p[0], p[1], 50, [.5, .7, 1], .7); scatter(46, (u, v) => v < cv - 10 || Math.abs(u - cu - 20) > 62, [5, 9], [0, 1]);
      // lawns, hedges and benches around the plaza, with a ring walk under the wheel
      const wu = cu + 20, wv = v1 - 62; for (const [a, b, c, e] of [[u0 + 6, v0 + 40, cu - 34, v0 + 92], [cu - 22, v0 + 40, cu + 40, v0 + 92], [cu + 52, v0 + 40, u1 - 6, v0 + 92], [u0 + 6, v0 + 104, cu - 46, v1 - 14]]) { slab(a, b, c, e, .24, T.GRASS, hex(0x50633a)); for (const [p0, p1, p2, p3] of [[a, b - .5, c, b + .5], [a, e - .5, c, e + .5]]) for (let t = p0; t < p2 - 9; t += 11) box(C.boxes, quad(t, p1, t + 8.4, p3), .1, 1, T.GRASS, hex(0x3d5229), { lit: 0 }); }
      pathRing(wu, wv, 40, 2.4); pathRing(wu, wv, 30, 1.2); bushes(50, (u, v) => v > v0 + 42 && v < v0 + 90 && rnd.chance(.4)); for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, q = warp(wu + Math.cos(a) * 44, wv + Math.sin(a) * 44); if (Math.sin(a) > .85) continue; box(C.clutter, rot(q[0], q[1], 1.8, .5, a + Math.PI / 2), .5, .58, T.PLAIN, hex(0x7a5636)); for (const s of [-.7, .7]) box(C.clutter, rot(q[0] - Math.sin(a) * s, q[1] + Math.cos(a) * s, .1, .45, a + Math.PI / 2), .1, .5, T.PLAIN, hex(0x3c3f42)); const l = warp(wu + Math.cos(a + .2) * 36, wv + Math.sin(a + .2) * 36); C.poles.push({ x: l[0], z: l[1], dx: 0, dz: 1, kind: 'park' }); light(l[0], l[1], 11, LAMP, .9); }
      for (let k = 0; k < 90; k++) { const f = rnd.chance(.6), q = f ? warp(rnd.range(u0 + 12, u1 - 12), v0 + rnd.range(25, 36)) : warp(wu + rnd.range(-46, 46), wv + rnd.range(-46, 46)); C.idle.push({ x: q[0], z: q[1], a: rnd() * TAU }); }
      for (let k = 0; k < 7; k++) { const u = lerp(u0 + 14, u1 - 20, k / 6), q = quad(u, v0 + 16, u + 9, v0 + 23, 2); const b = box(C.boxes, q, 0, 3.4, T.CURTAIN, hex(0x6b4a38), { lit: 1, shop: 1 }); solid(q, 0, 3.8); C.signs.push({ q: sub(q, .06, -.3 / 7, .94, 0), y0: 3.2, y1: 4.2, id: k + 5, kind: 1, k: 1.8, flick: 0 }); const e = at(q, .5, -.3); light(e[0], e[1], 10, WARM, 1); }
      for (let k = 0; k < 12; k++) { const q = warp(lerp(u0 + 8, u1 - 8, k / 11), v1 - 4); C.poles.push({ x: q[0], z: q[1], dx: 0, dz: -1, kind: 'park' }); light(q[0], q[1], 11, LAMP, .9); }
    } else if (kind === 'port') {
      slab(u0, v0, u1, v1, .14, T.PLAIN, hex(0x77766f));
      C.cranes = [warp(u0 + 34, v1 - 16), warp(u1 - 40, v1 - 16)]; C.landmarks.push({ name: 'Port cranes', x: (C.cranes[0][0] + C.cranes[1][0]) / 2, z: C.cranes[0][1] });
      const cols = [0x8c3a2e, 0x2f5f7a, 0x3f6b52, 0xa9763a, 0x8d8d88, 0x5b3b56].map(hex);
      for (let a = 0; a < 4; a++) for (let b = 0; b < 9; b++) { if (rnd.chance(.12)) continue; const u = u0 + 14 + a * 36, v = v0 + 92 + b * 6.2; if (v > v1 - 48) continue; for (let l = 0, n = rnd.int(1, 5); l < n; l++) for (let e = 0; e < 2; e++) box(C.boxes, quad(u + e * 12.6, v, u + 12.2 + e * 12.6, v + 2.5), .14 + l * 2.6, .14 + l * 2.6 + 2.58, T.CONTAINER, rnd.pick(cols), { lit: 0 }); solid(quad(u, v, u + 25, v + 2.5), 0, 14); }
      for (let k = 0; k < 4; k++) { const q = quad(u0 + 4 + k * 37, v0 + 6, u0 + 37 + k * 37, v0 + 40, 0); if (u0 + 37 + k * 37 < u1) shed(q, 12); }
      for (let k = 0; k < 4; k++) { const e = warp(lerp(u0 + 12, u1 - 12, k / 3), v1 - 52); cyl(e[0], e[1], .22, .15, 0, 21, hex(0x8b9093)); solid(rot(e[0], e[1], .8, .8, 0), 0, 21); glint(e[0], 21, e[1], [1, .85, .6], 3.5); light(e[0], e[1], 32, [1, .82, .55], 1.3); }
      for (const c of C.cranes) solid(rot(c[0], c[1], 17, 20, 0), 30, 38);
    }
  }
  function stoneLamp(p) { cyl(p[0], p[1], .28, .2, .1, 1.2, hex(0x807c74)); box(C.clutter, rot(p[0], p[1], .5, .5, 0), 1.2, 1.7, T.GLOW, [1, .55, .2]); cyl(p[0], p[1], .55, .05, 1.7, 2.1, hex(0x77736b)); light(p[0], p[1], 6, WARM, .8); }
  function pathRing(cu, cv, r, w) { const n = 40; for (let k = 0; k < n; k++) { const f = (a, e) => warp(cu + Math.cos(a) * e, cv + Math.sin(a) * e), a = k / n * TAU, b = (k + 1) / n * TAU; box(C.boxes, [f(b, r + w / 2), f(a, r + w / 2), f(a, r - w / 2), f(b, r - w / 2)].reverse(), 0, .19, T.GRAVEL, hex(0x958b78), { lit: 0 }); } }

  // ---------- avenues, canal, bay ----------
  const E = 1000;
  for (let j = 0; j < V.length; j++) { // rows, broken at column avenues
    let prev = -E; for (const [k, u] of [...U.entries(), [9, E]]) { const h = k === 9 ? 0 : (k === 3 ? C.canalHalf : UW[k] / 2); strip(j === 4 ? 'quay' : 'avenue', prev, V[j] - VW[j] / 2, u - h, V[j] + VW[j] / 2, 'u', VW[j]); if (k === 9) break; if (k !== 3) strip('cross', u - h, V[j] - VW[j] / 2, u + h, V[j] + VW[j] / 2, j === 2 && k === 2 ? 'scramble' : 'u', VW[j]); else if (j < 4) strip('bridge', u - h, V[j] - VW[j] / 2, u + h, V[j] + VW[j] / 2, 'u', VW[j]); prev = u + h; }
  }
  for (let i = 0; i < U.length; i++) { let prev = -E; for (let j = 0; j < V.length; j++) { const h = VW[j] / 2; if (i === 3) { if (j) for (const s of [-1, 1]) { const a = U[i] + s * C.canalHalf, b = U[i] + s * UW[i] / 2; slab(Math.min(a, b), prev, Math.max(a, b), V[j] - h, .15, T.PAVE, hex(0x928d84)); } else strip('avenue', U[i] - UW[i] / 2, prev, U[i] + UW[i] / 2, V[j] - h, 'v', UW[i]); } else strip('avenue', U[i] - UW[i] / 2, prev, U[i] + UW[i] / 2, V[j] - h, 'v', UW[i]); prev = V[j] + h; } }
  for (const s of [-1, 1]) for (let v = V[0] + 10; v < V[4] + 8; v += 20) { const u = U[3] + s * (C.canalHalf + .15); box(C.boxes, quad(u - .3, v, u + .3, Math.min(v + 20, V[4] + 8)), -4, .16, T.PLAIN, hex(0x6f6c66), { lit: 0 }); }
  { const e = V[0] + 10; box(C.boxes, quad(U[3] - 17, e - .4, U[3] + 17, e), -4, .1, T.PLAIN, hex(0x6f6c66), { lit: 0 }); }
  for (let j = 1; j < 4; j++) for (const s of [-1, 1]) { const v = V[j] + s * (VW[j] / 2 - .3); box(C.boxes, quad(U[3] - 16, v - .3, U[3] + 16, v + .3), -1.6, 1, T.PLAIN, hex(0x8b867c), { lit: 0 }); }
  C.water.push({ u0: U[3] - C.canalHalf, u1: U[3] + C.canalHalf, v0: V[0] + 10, v1: V[4] + 9 });
  for (let j = 1; j < 5; j++) for (const s of [-1, 1]) { // quay rails, lamps and willows
    const v0 = V[j - 1] + VW[j - 1] / 2, v1 = V[j] - VW[j] / 2, u = U[3] + s * (C.canalHalf + .3), n = Math.round((v1 - v0) / 24);
    for (let k = 0; k < n; k++) box(C.boxes, quad(u - .12, lerp(v0, v1, k / n), u + .12, lerp(v0, v1, (k + 1) / n)), 0, 1.15, T.RAIL, hex(0x5d6264), { lit: 0 });
    for (let k = 1; k < n * 2; k++) { const p = warp(u + s * 1.4, lerp(v0, v1, k / (n * 2))); if (k % 3 === 0) { C.poles.push({ x: p[0], z: p[1], dx: -s, dz: 0, kind: 'park' }); light(p[0], p[1], 11, LAMP, .95); } else if (rnd.chance(.6)) C.trees.push({ x: p[0], y: .15, z: p[1], h: rnd.range(5, 7.5), kind: 0, seed: rnd() }); }
  }
  for (let u = -560; u < 560; u += 20) { if (Math.abs(u + 10 - U[3]) < 20) continue; box(C.boxes, quad(u, 387.7, u + 20, 388), -3.5, 1.1, T.RAIL, hex(0x6d7274), { lit: 0 }); if (u % 40 === 0) { const p = warp(u + 5, 385.5); C.poles.push({ x: p[0], z: p[1], dx: 0, dz: -1, kind: 'park' }); light(p[0], p[1], 11, LAMP, .9); } }

  // ---------- alley life ----------
  for (const [u0, v0, u1, v1, w, dis] of alleys) {
    const L = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(L / 27)), nu = -(v1 - v0) / L, nv = (u1 - u0) / L, side = rnd.chance(.5) ? 1 : -1; let last = null;
    C.walks.push([u0, v0, u1, v1]);
    if (dis === 'core') continue;
    for (let k = 0; k <= n; k++) { const t = clamp((k + .02) / n, .03, .97), o = side * (w / 2 - .45), p = warp(lerp(u0, u1, t) + nu * o, lerp(v0, v1, t) + nv * o), p2 = warp(lerp(u0, u1, t), lerp(v0, v1, t));
      const pole = { x: p[0], z: p[1], dx: p2[0] - p[0], dz: p2[1] - p[1], kind: 'utility', tr: rnd.chance(.45), h: 9.2 }; C.poles.push(pole); light(p2[0], p2[1], 9, rnd.chance(.6) ? [.95, .95, 1] : LAMP, .75);
      if (last) C.wires.push([last, pole]); last = pole;
      if (k < n && rnd.chance(.5)) { const tt = t + .4 / n, oo = -side * (w / 2 + .3), a = Math.atan2(v1 - v0, u1 - u0), vp = warp(lerp(u0, u1, tt) + nu * oo, lerp(v0, v1, tt) + nv * oo); vend(vp, side > 0 ? a + Math.PI : a); if (rnd.chance(.4)) { const v2 = [vp[0] + Math.cos(a) * 1.15, vp[1] + Math.sin(a) * 1.15]; vend(v2, side > 0 ? a + Math.PI : a); } }
      if (k < n && w > 6 && rnd.chance(.3)) { const tt = t + .6 / n, oo = -side * (w / 2 - 1.1), pp = warp(lerp(u0, u1, tt) + nu * oo, lerp(v0, v1, tt) + nv * oo); C.parked.push({ x: pp[0], z: pp[1], a: Math.atan2(v1 - v0, u1 - u0), y: 0, seed: rnd() }); }
    }
  }

  // ---------- outskirts: cheaper blocks that carry the city to the horizon ----------
  const OU = [-1000, -780, -560, -330, -90, 150, 370, 560, 780, 1000], OV = [-1000, -780, -560, -330, -110, 120, 380];
  for (let j = 0; j < 6; j++) for (let i = 0; i < 9; i++) {
    if (i >= 2 && i < 7 && j >= 2) continue;
    const s = 15, cu = (OU[i] + OU[i + 1]) / 2, cv = (OV[j] + OV[j + 1]) / 2, high = Math.exp(-(((cu - 260) ** 2 + (cv + 700) ** 2) / 150000));
    slab(OU[i] + s - 3, OV[j] + s - 3, OU[i + 1] - s + 3, OV[j + 1] - s + 3, .12);
    for (let u = OU[i] + s; u < OU[i + 1] - s - 8;) { const w = rnd.range(13, 26); for (let v = OV[j] + s; v < OV[j + 1] - s - 8;) { const d = rnd.range(12, 24);
        const q = quad(u, v, Math.min(u + w - 2.5, OU[i + 1] - s), Math.min(v + d - 2.5, OV[j + 1] - s), rnd.int(0, 3)), h = 7 + rnd() ** 2 * 26 + high * 90 * rnd() ** 2, ty = h > 45 ? rnd.pick([T.CURTAIN, T.RIBBON]) : rnd.pick([T.PUNCH, T.BALCONY, T.PUNCH, T.RIBBON, T.HOUSE]);
        box(C.far, q, 0, h, ty, ty === T.CURTAIN ? rnd.pick(GLASS) : rnd.pick(WALLS), { lit: rnd.range(.35, .7) }); if (rnd.chance(.5)) box(C.far, sub(q, .2, .3, .55, .75), h, h + 3, T.PLAIN, rnd.pick(WALLS));
        if (h > 50) aviation(q, h); if (rnd.chance(.35)) { const p = at(q, .5, -.2); light(p[0], p[1], 16, rnd.chance(.7) ? LAMP : COOL, .8); } v += d; } u += w; }
  }
  for (let k = 0; k < 5200; k++) { // sprawl
    const a = rnd() * TAU, r = 1050 + 2700 * Math.pow(rnd(), .8), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z > 300 && !(z > 1350)) continue; if (Math.max(Math.abs(x), Math.abs(z)) < 1060) continue;
    const c = Math.exp(-(((x + 900) ** 2 + (z + 1500) ** 2) / 260000)) + Math.exp(-(((x - 1300) ** 2 + (z + 900) ** 2) / 200000)) + .8 * Math.exp(-(((x - 500) ** 2 + (z - 1700) ** 2) / 200000)), w = rnd.range(16, 36), h = 8 + rnd() ** 2 * 26 + c * 130 * rnd() ** 2.2;
    const ty = h > 45 ? rnd.pick([T.CURTAIN, T.RIBBON, T.BALCONY]) : rnd.pick([T.PUNCH, T.BALCONY, T.RIBBON]);
    const q = rot(x, z, w, rnd.range(14, 30), rnd() * 1.5); box(C.far, q, -1, h, ty, ty === T.CURTAIN ? rnd.pick(GLASS) : rnd.pick(WALLS), { lit: rnd.range(.35, .7) }); if (h > 75) aviation(q, h);
  }

  { const p = warp(262, -455); C.noFly.push({ x: p[0], z: p[1], r: 74, name: 'Skyport control' }); }
  // ---------- corner buildings wear signs on their street-facing sides too ----------
  { const inside = (q, x, z) => { let k = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; k += ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) > 0 ? 1 : -1; } return Math.abs(k) === 4; }, near = C.buildings.map(b => ({ b, c: at(b.q, .5, .5) }));
    for (const b of C.buildings) if (b.main && b.floors) for (const f of [1, 2, 3]) { // service clutter on the sides and back
      const q = [0, 1, 2, 3].map(i => b.q[(i + f) % 4]), [w, d] = dims(q), a = ang(q), h = b.main.y1, put = (s, off, W, D, y, H, t, c) => { const p = at(q, s, -off / d); box(C.clutter, rot(p[0], p[1], W, D, a), y, y + H, t, c); }, gr = hex(rnd.pick([0x8f9190, 0x777a7a, 0xa9a69e]));
      const n = Math.max(2, Math.round(w / 5)); for (let i = 0; i < n; i++) { const s = (i + rnd.range(.15, .85)) / n, k = rnd(); if (k < .35) { put(s, .09, .13, .13, 3.9, h - 4.1, T.PLAIN, gr); if (rnd.chance(.5)) put(s + .25 / w, .08, .07, .07, 3.9, h - 6, T.PLAIN, gr); } else if (k < .6) { const y = 4 + rnd.int(0, 1) * FL + .15; put(s, .24, .95, .44, y, .5, T.AC, hex(0xc2c3bc)); } else if (k < .8) { put(s, .16, .4, .3, 4.1, .4, T.PLAIN, gr); put(s, .1, .5, .18, 4.6, .12, T.PLAIN, gr); } else put(s, .12, .55, .2, 4.3, .75, T.PLAIN, hex(0xb3b1a8)); }
    }
    for (const b of C.buildings) if (b.neon || b.main || b.kind === 'shop') for (const f of [1, 3, 2]) { const q = [0, 1, 2, 3].map(i => b.q[(i + f) % 4]), d = dims(q)[1], p = [at(q, .25, -3.4 / d), at(q, .75, -3.4 / d)], c = at(q, .5, .5); if (near.some(n => n.b !== b && Math.hypot(n.c[0] - c[0], n.c[1] - c[1]) < 45 && p.every(k => inside(n.b.q, k[0], k[1])))) continue; const e = at(q, .5, 0), s = Math.hypot(e[0] - warp(-90, -110)[0], e[1] - warp(-90, -110)[1]) < 46; if (b.main) b.main.shop += (1 << f) / 64; if (b.kind !== 'shop') { dress(q, b.main ? b.main.y1 : b.h, b.floors || 3, !b.neon ? .35 : f === 2 ? .5 : 1); if (s && b.h > 20) screen(q, 9, Math.min(dims(q)[0] * .8, 15), .5); } } }
  // festoons over the back streets
  for (const [u0, v0, u1, v1, w, dis] of alleys) if (dis === 'neon') { const L = Math.hypot(u1 - u0, v1 - v0), nu = -(v1 - v0) / L, nv = (u1 - u0) / L; for (let s = 7; s < L - 4; s += rnd.range(10, 19)) { if (rnd.chance(.35)) continue; const n = Math.round(w / .95), y = rnd.range(4.6, 5.6); for (let i = 0; i <= n; i++) { const t = i / n, o = (t - .5) * w, p = warp(lerp(u0, u1, s / L) + nu * o, lerp(v0, v1, s / L) + nv * o); lantern(p[0], y - Math.sin(t * Math.PI) * .5, p[1], .85); } const p = warp(lerp(u0, u1, s / L), lerp(v0, v1, s / L)); light(p[0], p[1], 8, [1, .34, .12], .75); } }

  // ---------- drop-off points ----------
  const flat = C.buildings.filter(b => (b.kind === 'zakkyo' || b.kind === 'mansion') && b.h > 9 && b.h < 62 && dims(b.q)[0] > 10 && dims(b.q)[1] > 11);
  const tall = C.buildings.filter(b => b.kind === 'tower' && b.h > 70);
  const far = (x, z, m) => Math.hypot(x - C.shop.x, z - C.shop.z) > 130 && !C.noFly.some(n => Math.hypot(x - n.x, z - n.z) < n.r + 20) && !C.drops.some(d => Math.hypot(x - d.x, z - d.z) < m);
  const addDrop = (kind, x, y, z, a, extra) => C.drops.push({ kind, x, y, z, a, ...extra });
  const drop = { roof: 13, balcony: 5, street: 9 };
  for (let t = 0; t < 900 && drop.roof; t++) { const b = rnd.pick(flat), p = at(b.q, .5, .33); if (!far(p[0], p[1], 95)) continue; const f = at(b.q, .5, .95); C.padSpots = C.padSpots || []; addDrop('roof', p[0], b.h, p[1], ang(b.q), { b, floor: Math.round((b.h - 4) / FL) }); b.pad = true; drop.roof--; }
  for (let t = 0; t < 400 && drop.balcony && tall.length; t++) { const b = rnd.pick(tall); if (b.pad) continue; const s = sub(b.q, .1, .1, .9, .9), [w, d] = dims(s), fl = rnd.int(8, 15), y = fl * 4, p = at(s, .5, -4.2 / d); if (!far(p[0], p[1], 60)) continue; const pq = sub(s, .5 - 5 / w, -8 / d, .5 + 5 / w, 0); box(C.boxes, pq, y - .5, y, T.PLAIN, hex(0xa09c94), { lit: 0 }); solid(pq, y - .5, y); for (const r of [[0, 0, 1, .02], [0, 0, .016, 1], [.984, 0, 1, 1]]) box(C.boxes, sub(pq, ...r), y, y + 1.1, T.RAIL, hex(0x8a9094), { lit: 0 }); addDrop('balcony', p[0], y, p[1], ang(b.q), { b, floor: fl }); b.pad = true; drop.balcony--; }
  const spots = [warp(-445, 95 - 60), warp(-200, 135 + 8), warp(241, 169), warp(300, 365), warp(-420, 372), warp(-60, 372), warp(520, 372), warp(-330 + 14, -240), warp(262, -330 + 16), warp(-545, -330 - 16), warp(384, 20)];
  for (const p of spots) if (drop.street-- > 0) addDrop('street', p[0], .15, p[1], 0, { floor: 0 });
  // Many more, from their own random stream so the city itself stays the same. Every spot needs open sky above it.
  { const R = makeRng(CFG.seed + 7), cell = 24, grid = new Map(), put = (o, hard) => { const X = o.q.map(p => p[0]), Z = o.q.map(p => p[1]); for (let i = Math.floor((Math.min(...X) - 8) / cell); i <= Math.floor((Math.max(...X) + 8) / cell); i++) for (let j = Math.floor((Math.min(...Z) - 8) / cell); j <= Math.floor((Math.max(...Z) + 8) / cell); j++) { const k = i * 5000 + j; (grid.get(k) || grid.set(k, []).get(k)).push([o, hard]); } };
    for (const b of C.colliders) put(b, true); for (const b of C.boxes) put(b, false);
    const gap = (q, x, z) => { let m = -1e9, cx = 0, cz = 0; for (const p of q) { cx += p[0] / 4; cz += p[1] / 4; } for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], L = dist(a, b) || 1e-6; let nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L; if ((cx - a[0]) * nx + (cz - a[1]) * nz > 0) { nx = -nx; nz = -nz; } m = Math.max(m, (x - a[0]) * nx + (z - a[1]) * nz); } return m; };
    const open = (x, z, y, sky, low) => !(grid.get(Math.floor(x / cell) * 5000 + Math.floor(z / cell)) || []).some(([o, hard]) => hard ? o.y1 > y + .5 && gap(o.q, x, z) < sky : o.y1 > y + .35 && o.y0 < y + 7 && gap(o.q, x, z) < low);
    const off = (L, x, z, m) => !L.some(o => Math.hypot(o.x - x, o.z - z) < m), boards = C.signs.filter(o => o.kind === 2).map(o => { const c = at(o.q, .5, .5); return { x: c[0], z: c[1] }; });
    const count = {}, room = (x, z, D, n, m) => (count[D] || 0) < n && C.districtAt(x, z) === D && far(x, z, m) && Math.max(Math.abs(x), Math.abs(z)) < 585, add = (D, ...a) => { addDrop(...a); count[D] = (count[D] || 0) + 1; };
    for (const [D, n, m] of [['neon', 24, 40], ['bay', 12, 60], ['hills', 12, 45]]) for (let t = 0, L = C.buildings.filter(b => /zakkyo|mansion|shed/.test(b.kind) && b.h > 6.5 && b.h < 62 && !b.pad && Math.min(...dims(b.q)) > 9.5 && C.districtAt(...at(b.q, .5, .5)) === D); t < 1500 && L.length; t++) {
      const b = R.pick(L), p = at(b.q, R.pick([.5, .4, .6]), R.pick([.33, .5, .66])); if (b.pad || !room(p[0], p[1], D, n, m) || -gap(b.q, p[0], p[1]) < 4 || !open(p[0], p[1], b.h, 6, 3) || !off(boards, p[0], p[1], 13)) continue; add(D, 'roof', p[0], b.h, p[1], ang(b.q), { b, floor: b.kind === 'shed' ? 0 : Math.max(2, Math.round((b.h - 4) / FL)) }); b.pad = true; }
    for (let t = 0; t < 900 && tall.length; t++) { const b = R.pick(tall), f = R.int(0, 3), q0 = [0, 1, 2, 3].map(i => b.q[(i + f) % 4]), s = sub(q0, .1, .1, .9, .9), [w, d] = dims(s), fl = R.int(6, 16), y = fl * 4, p = at(s, .5, -4.2 / d); if (b.pad || y > b.h - 10 || !room(p[0], p[1], 'core', 16, 48) || !open(p[0], p[1], y - 1, 3.4, 2.5) || [10, 16, 22, 28].some(k => { const o = at(s, .5, -k / d); return !open(o[0], o[1], y - 1, 5, 0); })) continue; // and a clear way in from the front
      const pq = sub(s, .5 - 5 / w, -8 / d, .5 + 5 / w, 0); box(C.boxes, pq, y - .5, y, T.PLAIN, hex(0xa09c94), { lit: 0, seed: R(), var: R() }); solid(pq, y - .5, y); for (const r of [[0, 0, 1, .02], [0, 0, .016, 1], [.984, 0, 1, 1]]) box(C.boxes, sub(pq, ...r), y, y + 1.1, T.RAIL, hex(0x8a9094), { lit: 0, seed: R(), var: R() }); add('core', 'balcony', p[0], y, p[1], ang(q0), { b, floor: fl }); b.pad = true; }
    const ground = (D, n, m, i, j, name, sky = 7) => { for (let t = 0, k = 0; t < 900 && k < n; t++) { const p = warp(R.range(U[i] + UW[i] / 2 + 9, U[i + 1] - UW[i + 1] / 2 - 9), R.range(V[j] + VW[j] / 2 + 9, V[j + 1] - VW[j + 1] / 2 - 9)); if (!room(p[0], p[1], D, 99, m) || !open(p[0], p[1], .2, sky, 3.6) || !off(C.parked, p[0], p[1], 6) || !off(C.vending, p[0], p[1], 5)) continue; add(D, 'street', p[0], .24, p[1], R() * TAU, { floor: 0, at: name }); k++; } };
    ground('hills', 5, 45, 0, 2, 'temple garden'); ground('hills', 4, 50, 1, 0, 'garden gate'); ground('hills', 3, 60, 0, 0, 'back lane', 5.6); ground('hills', 3, 60, 0, 1, 'back lane', 5.6); ground('hills', 3, 60, 0, 3, 'back lane', 5.6); ground('bay', 3, 60, 1, 3, 'tower park'); ground('bay', 3, 60, 3, 3, 'wheel plaza'); ground('bay', 2, 60, 4, 3, 'container yard');
    // two roofs nobody orders to, for the other crews
    C.bases = {}; const RB = makeRng(CFG.seed + 31); for (const [D, lo, hi, m] of [['hills', 9, 40, 4], ['core', 16, 100, 8]]) { const L = C.buildings.filter(b => /mansion|tower/.test(b.kind) && !b.pad && b.h > lo && b.h < hi && C.districtAt(...at(b.q, .5, .5)) === D); for (const e of [30, 12, 5]) for (let t = 0; t < 900 && L.length && !C.bases[D]; t++) {
      const b = RB.pick(L), a = ang(b.q) + RB.int(0, 3) * Math.PI / 2, p = at(b.q, RB.range(.15, .85), RB.range(.15, .85)), k = [p[0] - 4.4 * Math.cos(a), p[1] - 4.4 * Math.sin(a)]; /* k: the kitchen, behind the pad */ if (-gap(b.q, p[0], p[1]) < m || -gap(b.q, k[0], k[1]) < Math.min(m, 3) || !open(p[0], p[1], b.h, 3.4, 3) || !open(k[0], k[1], b.h, 3, 2.6) || !off(C.drops, p[0], p[1], e) || !off(boards, p[0], p[1], 9) || C.noFly.some(n => Math.hypot(p[0] - n.x, p[1] - n.z) < n.r + 25) || Math.hypot(p[0] - C.shop.x, p[1] - C.shop.z) < 170 || Math.max(Math.abs(p[0]), Math.abs(p[1])) > 560) continue;
      C.bases[D] = { kind: 'base', x: p[0], y: b.h, z: p[1], a, at: true }; b.pad = true; } } }
  // Pads need clear roofs: lift anything small that landed on one.
  const clear = d => b => { if (d.kind === 'balcony' || b.y0 < d.y - .5 || b.y0 > d.y + 9) return true; const c = at(b.q, .5, .5); return Math.hypot(c[0] - d.x, c[1] - d.z) > (d.kind === 'base' ? 7 : 4.4); };
  for (const d of [...C.drops, ...Object.values(C.bases)]) { C.clutter = C.clutter.filter(clear(d)); C.trees = C.trees.filter(t => Math.hypot(t.x - d.x, t.z - d.z) > (d.at ? 9 : 5.5)); C.signs = C.signs.filter(s => { if (s.kind !== 2) return true; const c = at(s.q, .5, .5); return Math.hypot(c[0] - d.x, c[1] - d.z) > 9; }); C.poles = C.poles.filter(p => Math.hypot(p.x - d.x, p.z - d.z) > 3); light(d.x, d.z, 6, [1, .5, .3], .3); }

  // Scramble hologram and the paths things travel on.
  const sc = warp(U[2], V[2]); C.scramble = { x: sc[0], z: sc[1] }; C.landmarks.push({ name: 'Scramble', x: sc[0], z: sc[1] });
  const path = (pts, r, step = 5) => { // uv polyline with rounded corners, returned as warped points
    const out = []; for (let i = 0; i < pts.length; i++) { const p = pts[i]; if (!i || i === pts.length - 1) { out.push(p); continue; } const a = pts[i - 1], b = pts[i + 1], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), p0 = [p[0] + (a[0] - p[0]) / la * r, p[1] + (a[1] - p[1]) / la * r], p1 = [p[0] + (b[0] - p[0]) / lb * r, p[1] + (b[1] - p[1]) / lb * r]; for (let k = 0; k <= 12; k++) { const t = k / 12, m = 1 - t; out.push([m * m * p0[0] + 2 * m * t * p[0] + t * t * p1[0], m * m * p0[1] + 2 * m * t * p[1] + t * t * p1[1]]); } }
    const d = []; for (let i = 1; i < out.length; i++) { const a = out[i - 1], b = out[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step)); for (let k = 0; k < n; k++) d.push(warp(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n))); } d.push(warp(...out[out.length - 1])); return d; };
  C.express = { y: 15, w: 15, pts: path([[-1000, 120], [150, 120], [150, -1000]], 42) };
  C.rail = { y: 8.5, w: 9, pts: path([[-1000, -330], [1000, -330]], 40) };
  for (const P of [C.express, C.rail]) for (let i = 0; i + 1 < P.pts.length; i++) { const a = P.pts[i], b = P.pts[i + 1], an = Math.atan2(b[1] - a[1], b[0] - a[0]); if (Math.max(Math.abs(a[0]), Math.abs(a[1])) > 700) continue; solid(rot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, dist(a, b) + .3, P.w, an), P.y - 1.6, P.y + (P === C.rail ? 1 : 1.2)); if (i % 5 === 2) solid(rot(a[0], a[1], 2, 2, an), 0, P.y - 1.4); if (i % 7 === 0 && P === C.express) light(a[0], a[1], 13, [1, .55, .22], .5); }
  C.bridge = { x: warp(-230, 388)[0], z0: warp(-230, 388)[1], z1: 1240, deck: 26, tower: 74, t0: 560, t1: 950 };
  return C;
}
