// The party boat: a long lantern-lit yakatabune that circles the harbour. Its roof is a moving drop-off.
class PartyBoat {
  constructor(C, scene) {
    this.c = { x: 10, z: 500, a: 112, b: 44 }; this.v = 5.2; this.len = 13.5; this.wide = 3.1; this.top = 1.5; this.s = 0; // half length, half width and roof height
    this.drop = { kind: 'boat', at: 'aboard the party boat', moving: true, x: 0, y: this.top, z: 0, a: 0, vx: 0, vz: 0 }; const M = new Mesher(), hull = hex(0x3b261c), wood = hex(0x8a5a34), roof = hex(0x5d2b22), gold = hex(0xd8a032), Y = -2.5;
    M.use(0, 1).extrude([[-13.5, Y + 2.1], [-12, Y - .4], [11, Y - .4], [15.6, Y + 2.7], [11, Y + 1.5], [-11, Y + 1.5]], -2.9, 2.9, hull, p => Math.max(0, (Math.abs(p[0]) - 9) * .42)); M.use(.9, 4); for (const s of [-1, 1]) { const x = s * 2.62, z = s * 10; M.quad([x, Y + 1.5, z], [x, Y + 1.5, -z], [x, Y + 3.5, -z], [x, Y + 3.5, z], [1, .68, .34], [[0, 0], [13, 0], [13, 1], [0, 1]]); } M.use(.8, 0).box(0, Y + 1.5, 0, 5, 2, 20, [1, .62, .3]);
    M.use(0, 1).box(0, Y + 3.5, 0, 6.2, .42, 22, roof); M.use(0, 0).box(0, Y + 3.92, 0, 5.9, .08, 21.6, wood); for (const s of [-1, 1]) { M.use(0, 1).box(s * 3.02, Y + 3.9, 0, .1, .7, 21.8, roof); M.use(0, 3).box(s * 3.02, Y + 4.6, 0, .14, .06, 21.8, gold); M.use(0, 1).box(0, Y + 3.9, s * 10.9, 6.1, .7, .1, roof); for (let k = 0; k < 17; k++) M.use(2.6, 0).lathe(s * 3.32, -9.6 + k * 1.2, [[.01, Y + 2.6], [.2, Y + 2.72], [.2, Y + 3.06], [.01, Y + 3.18]], k % 4 === 1 ? [1, .75, .35] : [1, .13, .05], 9); for (let k = -2; k <= 2; k++) M.use(0, 1).box(s * 2.66, Y + 1.5, k * 5, .16, 2, .2, hull); }
    M.use(0, 0).lathe(0, 0, [[.001, this.top + .09], [2.4, this.top + .09], [2.5, this.top + .02]], hex(0x3e4043), 40); M.use(1.1, 0); for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, b = (i + 1) / 40 * TAU, f = (r, t) => [Math.cos(t) * r, this.top + .1, Math.sin(t) * r]; M.quad(f(2.2, b), f(2.2, a), f(2.34, a), f(2.34, b), [1, .8, .5]); }
    for (const z of [-9.8, 9.8]) { M.use(0, 3).cyl([0, this.top, z], [0, this.top + 3.4, z], .06, .05, gold, 8); } for (let k = 0; k < 13; k++) { const t = k / 12 * 2 - 1, y = this.top + 3.3 - (1 - t * t) * .1 + (Math.abs(t) < .42 ? 40 : 0); if (y < 20) M.use(3, 0).lathe(0, t * 9.8, [[.01, y - .3], [.12, y - .22], [.12, y - .06], [.01, y]], [1, .8, .45], 7); }
    this.g = new THREE.Group(); const m = new THREE.Mesh(M.geo(), scene.userData.solid); m.frustumCulled = false; this.g.add(m); scene.add(this.g); this.update(0, 0);
  }
  update(dt, t) {
    const c = this.c, ca = Math.cos(this.s), sa = Math.sin(this.s), tx = -sa * c.a, tz = ca * c.b, l = Math.hypot(tx, tz); this.s = (this.s + this.v * dt / l) % TAU; const d = this.drop; d.x = c.x + ca * c.a; d.z = c.z + sa * c.b; d.vx = tx / l * this.v; d.vz = tz / l * this.v; d.a = Math.atan2(tz, tx); this.yaw = Math.atan2(tx, tz); this.g.position.set(d.x, Math.sin(t * .8) * .05, d.z); this.g.rotation.set(Math.sin(t * .6) * .008, this.yaw - Math.PI, Math.sin(t * .9) * .012);
  }
  touch(game) { // keeps the drone out of the cabin and above the roof
    const p = game.p, dx = p.x - this.drop.x, dz = p.z - this.drop.z, R = CFG.flight.radius; if (dx * dx + dz * dz > 330 || p.y > this.top + R) return; const s = Math.sin(this.yaw), c = Math.cos(this.yaw), X = dx * c - dz * s, Z = dx * s + dz * c, ex = this.wide + R - Math.abs(X), ez = this.len + R - Math.abs(Z), ey = this.top + R - p.y; if (ex <= 0 || ez <= 0) return;
    if (ey < Math.min(ex, ez)) game.contact(0, 1, 0, ey); else if (ex < ez) { const g = Math.sign(X) || 1; game.contact(c * g, 0, -s * g, ex); } else { const g = Math.sign(Z) || 1; game.contact(s * g, 0, c * g, ez); }
  }
}
