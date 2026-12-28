// The first flight: four moves, one pickup, one delivery, and no clock. It runs once, before a new player's first shift. Skipping it counts as seen.
// Each lesson: the words (touch, then keyboard), what lights up, and how much of it to do before the next one
const LESSONS = [
  { id: 'fly', need: 14, lit: () => ['#stick'], say: s => ['Push the left stick to fly', 'Try every direction'], key: ['<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to fly', 'Try every direction'], did: (g, w, dt) => Math.hypot(g.input.f, g.input.s) > .15 ? Math.hypot(g.v.x, g.v.z) * dt : 0 },
  { id: 'turn', need: .9, lit: s => [s.swap ? '#stick' : '#stick2'], say: s => [`Push the ${s.swap ? 'left' : 'right'} stick sideways to turn`, 'Dragging the view works too'], key: ['Move the mouse to turn', 'Or press <kbd>←</kbd> <kbd>→</kbd>'], did: (g, w) => Math.abs(g.yaw - w.yaw) },
  { id: 'climb', need: 7, lit: () => ['#stick2'], say: () => ['Push the right stick up to climb', 'Pull it down to drop'], key: ['<kbd>Space</kbd> to climb', '<kbd>Shift</kbd> to drop'], did: (g, w, dt) => Math.abs(g.input.u) > .15 ? Math.abs(g.v.y) * dt : 0 },
  { id: 'boost', need: 1, lit: s => ['#tbo', '#stick'], say: s => [s.tapBoost ? 'Tap Boost while you fly' : 'Hold Boost while you fly', s.tapBoost ? 'Tap again to stop' : 'Tap it twice and it stays on'], key: ['Hold <kbd>E</kbd> while you fly', 'Press it twice and it stays on'], did: (g, w, dt) => g.input.boost && g.boostK > .3 ? dt : 0 },
  { id: 'pick', lit: () => ['#ticket'], say: () => ['Fly to the red beam', 'Hover low over the shop to load a pizza'], done: g => !!g.carry },
  { id: 'drop', lit: () => ['#pizza'], say: () => ['Follow the orange beam', 'Hover in the ring to drop it. Hot pizza pays more'], done: g => g.done.length > 0 },
  { id: 'bye', need: 1.5, lit: () => [], say: () => ['Delivered!', 'One happy customer'], did: (g, w, dt) => dt }
];
class Tutorial {
  constructor(game, C, col, $, touch) { Object.assign(this, { game, C, col, $, touch }); this.on = false; this.off = false; }
  begin(store, over) { // the drone starts out in the open, facing the shop
    const g = this.game, S = this.C.shop, K = this.C.scramble, a = Math.atan2(K.x - S.x, K.z - S.z); let D = Math.max(40, Math.hypot(K.x - S.x, K.z - S.z)), y = S.y + 7; const at = () => [S.x + Math.sin(a) * D, S.z + Math.cos(a) * D]; for (let i = 0; i < 12; i++) { const [x, z] = at(); if (!this.col.hit(x, y, z, 5)) break; y += 4; }
    const [x, z] = at(); g.p.set(x, y, z); g.pp.copy(g.p); g.yaw = g.body.yaw = Math.atan2(x - S.x, z - S.z); this.store = store; this.over = over; this.on = true;
    const near = g.book.all.filter(o => o.d.kind === 'roof' && o.L > 90).sort((p, q) => p.L - q.L)[0]; if (near) { g.book.greet(near.d); g.next = { i: near.i, d: near.d, L: near.L, n: 1, heat: 1, care: 1 }; g.emit('order', g.next); }
    this.$('hud').classList.add('tut'); this.$('coach').hidden = false; this.go(0);
  }
  go(i) {
    const g = this.game, s = this.store, L = this.L = LESSONS[this.i = i]; this.n = 0; this.was = { yaw: g.yaw }; this.$('hud').classList.toggle('moves', i < 4); this.$('hud').dataset.tut = L.id;
    const [a, b] = !this.touch() && L.key || L.say(s); this.$('cot').innerHTML = a; this.$('cos').innerHTML = b; this.$('cod').innerHTML = LESSONS.slice(0, 6).map((_, k) => `<i class="${k < i ? 'y' : k === i ? 'n' : ''}"></i>`).join('');
    document.querySelectorAll('#hud .lit').forEach(e => e.classList.remove('lit')); for (const q of L.lit(s)) document.querySelector(q)?.classList.add('lit'); const c = this.$('coach'); c.classList.remove('in'); void c.offsetWidth; c.classList.add('in');
  }
  step(dt) { // no clock, and the pizza and battery never run out
    if (!this.on || this.game.state !== 'play') return; const g = this.game, L = this.L; g.time = CFG.shift; g.battery = Math.max(.3, g.battery); if (g.carry) { g.carry.heat = Math.max(.8, g.carry.heat); g.carry.care = Math.max(.6, g.carry.care); } if (this.i < 4) g.hold = 0; // no pizza until the moves are done
    if (L.id === 'turn') this.n = L.did(g, this.was); else if (L.did) this.n += L.did(g, this.was, dt); const ok = L.done ? L.done(g) : this.n >= L.need; if (!ok) return;
    if (this.i === LESSONS.length - 1) this.end(true); else { this.over('step'); this.go(this.i + 1); }
  }
  stop() { if (!this.on) return; this.on = false; this.$('coach').hidden = true; this.$('hud').classList.remove('tut', 'moves'); delete this.$('hud').dataset.tut; document.querySelectorAll('#hud .lit').forEach(e => e.classList.remove('lit')); }
  end(flown) { if (!this.on) return; this.stop(); this.over(flown ? 'flown' : 'skip'); }
}
