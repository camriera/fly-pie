// Who orders, from where, and in what order. Spots and customers are separate, so a familiar roof can bring a new face.
const FOLK = { // a note that starts with ^ only makes sense on a rooftop
  'Mrs. Oda': ['Knock softly. The baby just went down.', 'The baby is up again. Bring extra napkins.', 'My mother-in-law is visiting. Please be on time.'],
  'Kenji': ['Band practice. We have eaten nothing but rice crackers.', 'The drummer quit. This is comfort pizza.', 'We wrote a song about your crust.'],
  'Dr. Hayashi': ['Night shift. Extra basil, please.', 'Eleven patients. Zero lunches.', 'I prescribe this to myself.'],
  'Yuki & Ren': ['First night in the new flat. No plates yet.', 'We found the plates. We have no table.', 'Anniversary. We both forgot. Help.'],
  'Coach Mori': ['Twelve kids. One pizza. Pray for me.', 'We lost nine to nil. They need this.', 'We won! They want two each.'],
  'Grandpa Sato': ['In my day pizza came by scooter.', 'My granddaughter set up this app.', 'No pineapple. I will know.'],
  'Aoi': ['If it is still bubbling I will cry.', 'Diet starts tomorrow. Again.', 'I told my friends you are fast.'],
  'Studio Nami': ['Deadline is midnight. Hurry.', 'The deadline moved. We are still here.', 'Please do not photograph the whiteboard.'],
  'Haru': ['Look for the person waving. That is me, waving.', 'I am waving again.', 'My arm is tired. Come quickly.'],
  'The Tanaka twins': ['One half pineapple. Do not take sides.', 'Cut it exactly in half. We will check.', 'Mum said yes. Do not ask Mum.'],
  'Mei': ['^Rooftop birthday! Mind the candles.', 'Leftover cake for the pilot, if you have hands.', 'Surprise party. Fly quietly.'],
  'Officer Endo': ['Legal airspace only, thank you.', 'I am off duty. Mostly.', 'I clocked you last time. Nice cornering.'],
  'Ichiro': ['My cat likes the crust.', 'The cat has asked for you by name.', 'Beware of cat.'],
  'Sora': ['Telescope night. Please dim your lights.', 'Clouds. So, pizza instead.', 'I saw you leave through the telescope.'],
  'Rin': ['I can hear your rotors. I can smell the cheese.', 'Movie starts in ten minutes.', 'I have been thinking about this since noon.'],
  'Chef Goto': ['Tell no one that I ordered this.', 'Research. Purely research.', 'My own kitchen is closed. Not a word.'],
  'Auntie Fumi': ['You look thin. Have a slice yourself.', 'The whole street is coming over.', 'Mind the washing line, dear.'],
  'DJ Kaede': ['Set starts at nine. Feed me before the drop.', 'If I miss the beat, it was the cheese.', 'Louder rotors, please.'],
  'Mr. Watanabe': ['Still at the office. Do not tell my wife.', 'My wife knows. Bring two forks.', 'Quarterly results. Send carbs.'],
  'Professor Ueda': ['A circle in a square box. Discuss.', 'I am marking ninety essays.', 'Eight slices, seven students. Fascinating.'],
  'Hina': ['I saved my pocket money for this!', 'Can you do a flip?', 'My brother said drones are not real.'],
  'Captain Ozawa': ['Forty years at sea. Never had one this fast.', 'Wind is from the east. Mind yourself.', 'The gulls are watching. Be quick.'],
  'Tomo': ['Moving day. The oven is still in a box.', 'I live on the wrong side of every elevator.', 'Third pizza this week. No judgement.'],
  'Nurse Kimura': ['Ten-minute break. Starting now.', 'The night ward says hello.', 'Hot food, for once. Please.']
};
// Special orders. `from` is the campaign night each one first turns up, so they arrive one at a time. Quick shifts have them all
const JOBS = {
  rush: { from: 2, name: 'Rush order', tag: 'Rush', tip: 'On time pays 70% extra. Late pays 40% less', pay: 1.7, late: .6 },
  stack: { from: 3, name: 'Party stack', tag: 'Party', tip: 'Five boxes. You are heavy, so brake early', pay: 1.5, weight: .72, frail: 1.7, boxes: 4 },
  double: { from: 4, name: 'Double drop', tag: 'Double', tip: 'Two customers. Fly to either one first', pay: 1, boxes: 1 },
  package: { from: Infinity, name: 'Family package', tag: 'Box', tip: 'Radar sees it above 34 m. Stay low', pay: 1 }, // only ever comes from the story
  boat: { from: 5, name: 'Party boat', tag: 'Boat', tip: 'It keeps moving. Hover low over the deck', pay: 1.4 }
};
class OrderBook {
  constructor(C, seen) {
    this.bag = []; this.C = C; this.rnd = Math.random; const n = C.drops.length, ok = a => Array.isArray(a) ? a : []; this.names = Object.keys(FOLK);
    this.spots = ok(seen?.s).filter(i => Number.isInteger(i) && i >= 0 && i < n).slice(-n); this.faces = ok(seen?.f).filter(k => this.names.includes(k)).slice(-60); // most recent last
    this.all = C.drops.map((d, i) => ({ i, d, L: Math.hypot(d.x - C.shop.x, d.z - C.shop.z), D: C.districtAt(d.x, d.z) }));
  }
  one(a) { return a[Math.floor(this.rnd() * a.length)]; }
  stale(list, key, log, min) { const age = k => log.lastIndexOf(k), s = [...list].sort((a, b) => age(key(a)) - age(key(b))), never = s.filter(o => age(key(o)) < 0); return never.length >= min ? never : s.slice(0, Math.max(min, Math.ceil(s.length * .3))); } // what you have gone longest without seeing
  // about half the orders after the first are special. Each kind comes up once before any repeats, and a new kind comes first
  job(done, night) {
    const last = done.at(-1)?.job; if (!done.length || this.rnd() > (last ? .35 : .65)) return null; const open = Object.keys(JOBS).filter(k => JOBS[k].from <= night && (k !== 'boat' || this.C.boat)); if (!open.length) return null;
    if (!this.bag.length) { this.bag = open.map(k => [JOBS[k].from === night && !this.shown ? -1 : this.rnd(), k]).sort((a, b) => a[0] - b[0]).map(x => x[1]); this.shown = true; } if (this.bag[0] === last) { if (this.bag.length < 2) { this.bag = []; return null; } this.bag.push(this.bag.shift()); } return this.bag.shift();
  }
  parcel(avoid) { // a quiet, low spot for the family's package
    const f = (a, k) => { const b = a.filter(k); return b.length ? b : a; }; let l = f(this.all, o => o.d.y < 20 && o.L > 230 && o.L < 470); l = f(l, o => o.D !== avoid); const o = this.one(this.stale(l, k => k.i, this.spots, 3)); this.mark(o.i); o.d.who = 'Mr. Tatsumi'; o.d.note = 'You did not look inside. Good.'; return { i: o.i, d: o.d, L: o.L, job: 'package' };
  }
  open() { this.bag = []; this.shown = false; } // a new shift
  greet(d) { const who = this.one(this.stale(this.names, k => k, this.faces, 6)), notes = FOLK[who].filter(t => t[0] !== '^' || d.kind === 'roof'); d.who = who; d.note = notes[this.faces.filter(k => k === who).length % notes.length].replace('^', ''); this.faces.push(who); this.faces = this.faces.slice(-60); }
  mark(i) { this.spots = this.spots.filter(k => k !== i); this.spots.push(i); }
  next(done, push, night = 99) {
    const job = this.job(done, night); if (job === 'boat') { const d = this.C.boat.drop, S = this.C.shop; this.greet(d); return { i: -1, d, L: Math.hypot(d.x - S.x, d.z - S.z), job }; }
    const o = this.plain(done, push); if (!job) return o; o.job = job; if (job !== 'double') return o;
    const gap = p => Math.hypot(p.d.x - o.d.x, p.d.z - o.d.z), lately = new Set(this.spots.slice(-24)); let l = this.all.filter(p => p.i !== o.i && gap(p) > 110 && gap(p) < 300 && p.L < 620); const m = l.filter(p => !lately.has(p.i)); if (m.length) l = m; if (!l.length) { delete o.job; return o; }
    const p = this.one(this.stale(l, k => k.i, this.spots, 3)); this.greet(p.d); this.mark(p.i); o.stops = [{ i: o.i, d: o.d, L: o.L }, { i: p.i, d: p.d, L: p.L }]; return o;
  }
  plain(done, push) { // long and short trips alternate, districts change, and in the campaign at least one order in three goes to the district you push
    const n = done.length, last = done.slice(-3).map(c => c.d), some = (a, f) => { const b = a.filter(f); return b.length ? b : a; }; const lately = new Set(this.spots.slice(-Math.floor(this.all.length * .45))); let c = this.all.filter(o => !lately.has(o.i));
    if (push && n && !done.slice(-2).some(o => this.C.districtAt(o.d.x, o.d.z) === push)) c = some(c, o => o.D === push);
    else { c = some(c, o => n ? (n % 2 ? o.L > 280 : o.L < 420) : o.L < 270 && o.d.kind === 'roof'); if (n) c = some(c, o => o.D !== this.C.districtAt(last.at(-1).x, last.at(-1).z)); const D = this.one(c).D; c = c.filter(o => o.D === D); }
    c = some(c, o => last.every(d => Math.hypot(o.d.x - d.x, o.d.z - d.z) > 120)); const o = this.one(this.stale(c, k => k.i, this.spots, 3));
    this.greet(o.d); this.mark(o.i); return { i: o.i, d: o.d, L: o.L };
  }
  get seen() { return { s: this.spots, f: this.faces }; }
}
