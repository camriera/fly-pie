// A short scene the first time each crew flies: it takes off from its base while its name and its trick are on screen. The night's clock waits. Any key, click or tap skips it.
const INTRO = { len: 4.2, lift: 1.3, karasu: { day: .45, side: 1, up: 2.2, run: 5, climb: 2.6 }, tanuki: { day: .25, side: 1, up: 1.2, run: 5.5, climb: 2.2 }, denki: { day: .77, side: 1, up: 1.2, run: 4.2, climb: 9, turn: 1.85 } /* a tower stands in front of its roof, so it banks away over the open side */ };
class Intro {
  constructor(C, game, cam, snd, $) { Object.assign(this, { C, game, cam, snd, $ }); this.on = false; this.off = false; this.at = new THREE.Vector3(); }
  begin(id, done) {
    const c = CREWS[id], R = this.game.rival, a = id === 'karasu' ? Math.atan2(-.937, -.35) : this.C.bases[c.home].a; this.k = INTRO[id]; this.f = [Math.cos(a), Math.sin(a)]; this.crew = c; this.done = done; this.t = 0; this.on = true; this.up = false; this.game.state = 'intro'; this.game.dayT = this.k.day;
    R.park(true); R.state = 'load'; R.yaw = Math.atan2(-this.f[0], -this.f[1]); this.$('inn').textContent = c.full; this.$('inh').textContent = c.how; this.$('ins').textContent = matchMedia('(pointer: coarse)').matches ? 'Tap to skip' : 'Press any key to skip';
  }
  step(dt) { // moves the drone and the camera by the clock alone, so it is the same at any frame rate
    if (!this.on) return; const t = this.t += dt, g = this.game, R = g.rival, h = R.home, [x, z] = this.f, k = Math.max(0, t - INTRO.lift), far = this.k.run * k * k * smooth(0, .9, k), high = 5.2 * smooth(0, 1, k) + this.k.climb * Math.max(0, k - .5) ** 1.5;
    if (k > 0 && !this.up) { this.up = true; R.state = 'out'; this.snd.play(this.crew.call); this.snd.play('lunge'); }
    const a = Math.atan2(z, x) + (this.k.turn || 0) * smooth(0, 1.1, k), px = R.p.x, pz = R.p.z; R.p.set(h.x + Math.cos(a) * far, h.y + high, h.z + Math.sin(a) * far); R.pp.copy(R.p); if (this.k.turn && far > .4) { const w = Math.atan2(px - R.p.x, pz - R.p.z) - R.yaw; R.yaw += Math.atan2(Math.sin(w), Math.cos(w)) * (1 - Math.exp(-7 * dt)); } R.tilt.p = -.42 * smooth(.3, 1.2, k); R.tilt.r = this.k.turn ? -.6 * smooth(0, .5, k) * smooth(1.5, .8, k) : Math.sin(k * 2.2) * .22 * smooth(.4, 1, k); if (t >= INTRO.len) this.end();
  }
  view() { // low beside the pad, then turning to follow it overhead
    if (!this.on) return; const c = this.cam, h = this.game.rival.home, p = this.game.rival.p, [x, z] = this.f, u = smooth(0, 1, this.t / INTRO.len), tall = c.aspect < 1, kar = this.crew.id === 'karasu', F = (kar ? 11 : 7.5) + 2 * u, S = (kar ? 5 - 8 * u : 3.4 + 1.2 * u) * this.k.side, w = smooth(INTRO.lift - .1, INTRO.lift + .9, this.t) * .96, bx = h.x + x * -2, by = h.y + .75, bz = h.z + z * -2;
    c.position.set(h.x + x * F - z * S, h.y - .6 + this.k.up + 1.2 * u, h.z + z * F + x * S); this.at.set(lerp(bx, p.x, w), lerp(by, p.y, w), lerp(bz, p.z, w)); c.lookAt(this.at); const f = tall ? 74 : 48; if (c.fov !== f) { c.fov = f; c.updateProjectionMatrix(); }
  }
  end() { if (!this.on) return; this.on = false; const g = this.game; g.rival.park(true); g.dayT = 0; g.state = 'play'; this.done(); }
}
