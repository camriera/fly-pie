// Campaign rules: upgrades, customer ratings, and the save. No drawing in here, so it can be tested on its own.
const pct = v => (v > 0 ? '+' : '−') + Math.round(Math.abs(v) * 100) + '%';
const UPGRADES = [
  { id: 'hot', name: 'Hot box', does: 'Hot enough for five slices', cost: [10000, 48000, 120000], show: t => Math.round(t.pizza.coolTime / 2) + ' s' },
  { id: 'motors', name: 'Motors', does: 'Top speed', cost: [12000, 54000, 132000], show: t => Math.round(t.flight.speed * 3.6) + ' km/h' },
  { id: 'battery', name: 'Battery', does: 'Boost on a full charge', cost: [8000, 40000, 100000], show: t => Math.round(1 / t.battery.drain) + ' s' },
  { id: 'gyros', name: 'Gyros', does: 'Steering and braking', cost: [8000, 42000, 106000], show: t => Math.round(t.flight.accel / CFG.flight.accel * 100) + '%' },
  { id: 'frame', name: 'Bumpers', does: 'Crash damage to the pizza', cost: [5000, 34000, 88000], show: t => Math.round(t.pizza.hitDamage / CFG.pizza.hitDamage * 100) + '%' },
  { id: 'winch', name: 'Fast winch', does: 'Time to lower a box', cost: [6000, 33000, 82000], show: t => t.drop.hold.toFixed(1) + ' s' },
  { id: 'net', name: 'Net launcher', does: 'Nets loaded with every pizza', cost: [8000, 39000, 95000], show: t => t.net.n ? t.net.n + (t.net.n === 1 ? ' net, ' : ' nets, ') + t.net.range + ' m' : 'None' }
];
const UP_LEVEL = [1, 3, 7]; // courier level needed for each step of an upgrade
function tuned(up = {}) { // the flight settings with upgrades applied
  const L = k => up[k] || 0, F = CFG.flight, g = L('gyros'), m = 1 + .08 * L('motors');
  return { flight: { ...F, speed: F.speed * m, boost: F.boost * m, climb: F.climb * (1 + .1 * g), accel: F.accel * (1 + .2 * g), boostAccel: F.boostAccel * (1 + .15 * g), drag: F.drag * (1 + .3 * g) }, battery: { ...CFG.battery, drain: CFG.battery.drain / (1 + .3 * L('battery')), trickle: CFG.battery.trickle * (1 + .15 * L('battery')) }, pizza: { ...CFG.pizza, coolTime: CFG.pizza.coolTime * (1 + .22 * L('hot')), hitDamage: CFG.pizza.hitDamage * (1 - .25 * L('frame')) }, drop: { ...CFG.drop, hold: [2, 1.5, 1.1, .7][L('winch')] }, net: { n: L('net'), range: [0, 40, 48, 56][L('net')] } };
}
const dueIn = L => Math.round(12 + L / 16); // seconds a customer expects to wait once the pizza has left the shop
const TIP = [0, -.5, -.2, 0, .1, .25];
// What an order pays in the campaign. Bonuses add up instead of multiplying each other, so a good night can at most double the menu price
const STREAK = { each: .05, max: .25 };
function orderPay(c, { streak = 0, turf = 0, fame = 0, s = 3 } = {}) {
  const P = CFG.pay, J = JOBS[c.job] || {}, menu = (P.base + P.perMetre * c.L + P.heat * c.heat * c.heat + P.care * c.care) * (J.late && c.took > c.due ? J.late : J.pay || 1);
  return Math.round(menu * Math.max(.2, 1 + Math.min(STREAK.max, STREAK.each * Math.max(0, streak - 1)) + turf + fame + TIP[s]) / 10) * 10;
}
// Everyone starts at five slices and takes some off for what went wrong, worst thing first
function rate(c) {
  const off = [['cold', c.heat >= .5 ? 0 : c.heat >= .3 ? 1 : c.heat >= .1 ? 2 : 3], ['squashed', c.care >= .8 ? 0 : c.care >= .5 ? 1 : c.care >= .25 ? 2 : 3], ['late', c.took <= c.due ? 0 : c.took <= c.due * 1.6 ? 1 : 2]].filter(o => o[1]).sort((a, b) => b[1] - a[1]);
  return { s: Math.max(1, 5 - off.reduce((t, o) => t + o[1], 0)), off };
}
const RAVE = { 'Mrs. Oda': 'Quiet as a moth. The baby slept through it.', 'Kenji': 'Encore. We are naming a song after you.', 'Dr. Hayashi': 'Extra basil, as ordered. A steady hand.', 'Yuki & Ren': 'Best thing in the flat so far.', 'Coach Mori': 'Twelve kids, total silence. A miracle.', 'Grandpa Sato': 'Faster than the scooter. Do not tell the scooter.', 'Aoi': 'It was still bubbling. I cried.', 'Studio Nami': 'You beat our deadline. We did not.', 'Haru': 'You saw me waving!', 'The Tanaka twins': 'Exactly half pineapple. Peace at last.', 'Mei': 'The candles stayed lit. Best guest here.', 'Officer Endo': 'Textbook flying. I checked.', 'Ichiro': 'The cat asked for your name.', 'Sora': 'Hotter than Betelgeuse, and closer.', 'Rin': 'I smelled it two blocks away. Perfect.', 'Chef Goto': 'Better than mine. Say nothing.' };
const GRIPE = {
  cold: [['Could have been hotter.', 'Warm-ish. I had hopes.', 'The cheese had stopped stretching.'], ['It arrived cold.', 'My tea was warmer than this.', 'I have put it in the oven. Again.']],
  squashed: [['The toppings had moved to one side.', 'A little dented, like my trust.', 'One corner did not make it.'], ['Was this pizza in an accident?', 'It was more of a calzone by the end.', 'I ate it with a spoon.']],
  late: [['A bit slow tonight.', 'I had started on the crackers.', 'You took the scenic route.'], ['I gave up and had cereal.', 'My guests have gone home.', 'I had time to learn the violin.']]
};
const WHY = { cold: ['lukewarm', 'cold'], squashed: ['a bit squashed', 'badly squashed'], late: ['late', 'very late'] }, reasons = r => { const t = r.off.map(([k, n]) => WHY[k][n > 1 ? 1 : 0]).join(', '); return t && t[0].toUpperCase() + t.slice(1); };
// the three things every customer judges, good or bad, for the pop-up after a delivery
const marks = c => { const n = Object.fromEntries(c.rate.off), d = Math.round(c.due - c.took); return [[n.cold ? WHY.cold[n.cold > 1 ? 1 : 0] : 'hot', !n.cold], [n.squashed ? WHY.squashed[n.squashed > 1 ? 1 : 0] : 'whole', !n.squashed], [d >= 0 ? d + ' s early' : -d + ' s late', !n.late]]; };
// Turf: your share of the orders in each district, from 0 to 100. Karasu Pizza has the rest. Losing it costs money, never upgrades or progress
const FRONTS = ['neon', 'hills', 'core', 'bay'];
const TURF = {
  start: { neon: 75, hills: 55, core: 45, bay: 35 }, hold: 70, lost: 30, bonus: .25, cut: .15, // your share at the start, and what holding or losing a district does to pay
  from: 2, open: 3,             // Karasu arrives in the Bay on night 2 and goes after the whole city from night 3
  push: 2,                      // good deliveries count double in the district you push
  rival: 2, knock: 3, net: 2,   // share per Karasu delivery, per ram, per net
  raid: 10, raidFor: 36, saved: 4, prize: 1500 // a raid takes this much over this many seconds. Stopping it earns share and money
};
const turfGain = s => [0, -2, 0, 1, 2, 3][s], turfLoss = t => t <= TURF.lost ? 1 : TURF.rival; // it eases off once it is winning
const turfSide = t => t >= TURF.hold ? 1 : t <= TURF.lost ? -1 : 0, turfPay = t => t == null ? 0 : [-TURF.cut, 0, TURF.bonus][turfSide(t) + 1];
const cleanTurf = o => Object.fromEntries(FRONTS.map(k => { const v = Number.isFinite(o) ? (k === 'bay' ? o : null) /* older saves only had the Bay */ : o?.[k]; return [k, Number.isFinite(v) ? clamp(Math.round(v), 0, 100) : TURF.start[k]]; }));
// What Karasu does tonight. It depends only on the save, so reloading the page doesn't change it
// A crew's mood, 0 to 4. Each crew has its own: mostly how much of its own ground you hold, then the city as a whole, then its grudge.
// A grudge grows when you knock that crew down, shrinks when it gets the better of you, and fades every night. A crew needs time to settle in: one new trick a night at most
const MOODS = [
  { name: 'relaxed', now: '', wind: .95, daze: 3, tries: 2, /* slip: dodges a net. again: strikes twice. raid: extra share a raid takes */ slip: 0, bluff: 0, again: 0, raid: 0 },
  { name: 'watchful', now: 'It strikes sooner and dodges some nets.', wind: .8, daze: 3, tries: 2, slip: .15, bluff: 0, again: 0, raid: 0 },
  { name: 'annoyed', now: 'Yellow eyes are a bluff. Red eyes are real.', wind: .68, daze: 2.8, tries: 2, slip: .3, bluff: .3, again: 0, raid: 2 },
  { name: 'angry', now: 'Its raids have a guard, and it may strike twice.', wind: .56, daze: 2.6, tries: 3, slip: .42, bluff: .38, again: .35, raid: 4 },
  { name: 'furious', now: 'Expect a guard, bluffs and double strikes.', wind: .47, daze: 2.4, tries: 3, slip: .52, bluff: .45, again: .6, raid: 6 }
];
const GRUDGE = { knock: 3, win: -2, raid: -3, max: 12, min: -6, fade: .8, sore: 4, smug: -2 }; // turf alone makes a crew angry at most. Only a sore one gets furious
const share = (turf, l) => l.reduce((s, k) => s + turf[k], 0) / l.length, homeOf = (crew, night) => FRONTS.filter(k => holder(k, night).id === crew);
function crewMood(crew, night, turf, grudge = 0) {
  const home = share(turf, homeOf(crew, night)), a = .6 * home + .4 * share(turf, FRONTS) + grudge, cap = Math.max(0, night - Math.max(3, CREWS[crew].from)), m = Math.min(a >= 80 ? 4 : a >= 70 ? 3 : a >= 60 ? 2 : a >= 50 ? 1 : 0, grudge >= GRUDGE.sore ? 4 : grudge <= GRUDGE.smug ? 2 : 3);
  return { mood: Math.min(m, cap), why: m > cap ? 'new' : grudge >= GRUDGE.sore ? 'grudge' : grudge <= GRUDGE.smug ? 'winning' : home >= TURF.hold ? 'home' : home <= TURF.lost ? 'safe' : '' };
}
const perCrew = (o, f) => Object.fromEntries(Object.keys(CREWS).map(k => [k, f(o?.[k], k)]));
const habitLean = h => (h.net - h.ram) / (h.net + h.ram + 2); // 1 if you always net it, -1 if you always ram it
function crewPlan(night, turf, grudge) {
  if (night < TURF.open) return { where: 'bay', raids: 0, mood: 0, why: 'new', crew: 'karasu' }; const r = makeRng(night * 7919 + 13), w = FRONTS.map(k => 15 + turf[k]); r(); let x = r() * w.reduce((a, b) => a + b), i = 0; while (i < 3 && (x -= w[i]) > 0) i++; // it likes the places you are doing well
  const debut = newCrew(night), where = debut ? CREWS[debut].home : FRONTS[i];
  const crew = crewFor(where, night); return { where, crew, raids: Math.min(3, (night < 5 ? 1 : 2) + (FRONTS.every(k => turf[k] >= TURF.hold) ? 1 : 0)), ...crewMood(crew, night, turf, grudge?.[crew]) };
}
const HELPS = { cold: 'hot', squashed: 'frame', late: 'motors' };
const review = (who, r, pick = Math.random()) => { if (r.s === 5) return RAVE[who] || 'Hot, whole and on time.'; const [k, n] = r.off[0], l = GRIPE[k][n > 1 ? 1 : 0]; return l[Math.floor(pick * l.length) % l.length]; };

const xpFor = L => 75 * L * (L - 1); // total experience needed to reach level L
const levelOf = xp => { let L = 1; while (xp >= xpFor(L + 1)) L++; return L; };
const SAVE_V = 1, SAVE_KEY = 'flypie.campaign';
const sum32 = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
class Campaign {
  constructor(box) { this.box = box; this.s = null; this.note = ''; this.ok = true; try { box.setItem(SAVE_KEY + '.test', '1'); box.removeItem(SAVE_KEY + '.test'); } catch { this.ok = false; } this.load(); }
  static fresh() { return { v: SAVE_V, night: 1, money: 0, xp: 0, up: {}, r: [], n: 0, best: 0, turf: { ...TURF.start }, push: 'bay', habit: perCrew(null, () => ({ net: 0, ram: 0 })), grudge: perCrew(null, () => 0), fam: famFresh() }; }
  // Never trust a save: it may be old, hand-edited or cut short. Returns a clean copy, or throws
  static clean(o) {
    if (!o || typeof o !== 'object' || !Number.isInteger(o.v)) throw new Error('That is not a Fly Pie save.'); if (o.v > SAVE_V) throw new Error('That save is from a newer version of the game. Reload the page and try again.');
    const int = (x, a, b) => Number.isFinite(x) ? clamp(Math.round(x), a, b) : a, marks = a => (Array.isArray(a) ? a : []).filter(x => Number.isInteger(x) && x > 0 && x < 6), s = Campaign.fresh();
    s.night = int(o.night, 1, 1e6); s.money = int(o.money, 0, 1e10); s.xp = int(o.xp, 0, 1e8); s.best = int(o.best, 0, 1e9); s.turf = cleanTurf(o.turf); s.push = FRONTS.includes(o.push) ? o.push : 'bay'; for (const c in CREWS) { for (const k of ['net', 'ram']) { const v = o.habit?.[c]?.[k] ?? o.habit?.[k]; /* older saves had one memory for all crews */ s.habit[c][k] = Number.isFinite(v) ? clamp(v, 0, 20) : 0; } const g = o.grudge?.[c]; s.grudge[c] = Number.isFinite(g) ? clamp(g, GRUDGE.min, GRUDGE.max) : 0; } s.fam = famClean(o.fam); s.r = marks(o.r).slice(-30); s.n = int(o.n, s.r.length, 1e8); for (const u of UPGRADES) { const l = int(o.up?.[u.id], 0, u.cost.length); if (l) s.up[u.id] = l; } if (o.open) s.open = { y: int(o.open.y, 0, 1e9), r: marks(o.open.r), ...(o.open.turf != null ? { turf: cleanTurf(o.open.turf) } : {}) }; return s;
  }
  load() {
    this.s = null; let raw = null; try { raw = this.box.getItem(SAVE_KEY); } catch { this.ok = false; } if (!raw) return;
    try { this.s = Campaign.clean(JSON.parse(raw)); } catch (e) { try { this.box.setItem(SAVE_KEY + '.old', raw); } catch { } this.note = 'Your saved campaign could not be read. ' + (e instanceof SyntaxError ? 'The file is damaged.' : e.message); return; }
    if (this.s.open) { const y = this.s.open.y, n = this.s.night; if (this.close()) this.note = `Night ${n} was cut short. The ¥${y.toLocaleString('en-US')} you had made is safe.`; } // the game closed mid-shift
  }
  save() { try { this.box.setItem(SAVE_KEY, JSON.stringify(this.s)); this.ok = true; } catch { this.ok = false; } return this.ok; }
  begin() { this.s = Campaign.fresh(); this.note = ''; this.save(); }
  wipe() { this.s = null; this.note = ''; try { this.box.removeItem(SAVE_KEY); } catch { } }
  get level() { return levelOf(this.s.xp); }
  get rating() { const r = this.s.r; return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0; }
  get fame() { return this.s.r.length ? Math.round((this.rating - 3) * 10 * Math.min(1, this.s.r.length / 10)) / 100 : 0; } // what customers will pay above or below the menu price
  get contested() { return this.s.night >= TURF.from; }
  get fronts() { return this.s.night >= TURF.open ? FRONTS : this.contested ? ['bay'] : []; }
  get plan() { return crewPlan(this.s.night, this.s.turf, this.s.grudge); }
  get moods() { const s = this.s; return crewsOn(s.night).map(crew => ({ crew, ...crewMood(crew, s.night, s.turf, s.grudge[crew]) })); }
  get kit() { return UPGRADES.filter(u => u.id !== 'net' || this.contested); } // nothing to net before Karasu shows up
  study(crew, net) { const h = this.s.habit[crew], k = net ? 'net' : 'ram'; h[k] = Math.min(20, h[k] + 1); this.grudge(crew, 'knock'); } // each crew remembers how you beat it, and that you did
  grudge(crew, what) { const g = this.s.grudge; g[crew] = clamp(g[crew] + GRUDGE[what], GRUDGE.min, GRUDGE.max); }
  aimAt(k) { if (!this.fronts.includes(k)) return false; this.s.push = k; this.save(); return true; }
  check(money, marks, turf = this.s.turf) { this.s.open = { y: money, r: marks, turf: { ...turf } }; this.save(); } // after every delivery, so a crash costs nothing
  close() { // bank the night. Returns what changed, or null if nothing happened
    const o = this.s.open, s = this.s, crew = this.contested ? this.plan.crew : null; delete s.open; if (!o || !(o.y || o.r.length)) { this.save(); return null; } const from = this.level, gain = o.r.reduce((a, b) => a + b * 10, 0), was = this.rating; const turf0 = s.turf; s.turf = o.turf ?? s.turf; s.money += o.y; s.xp += gain; s.r = [...s.r, ...o.r].slice(-30); s.n += o.r.length; const record = o.y > s.best; s.best = Math.max(s.best, o.y); if (crew) for (const k in s.habit[crew]) s.habit[crew][k] = Math.round(s.habit[crew][k] * 70) / 100; /* only the crew that flew tonight forgets a little */ for (const k in s.grudge) s.grudge[k] = Math.round(s.grudge[k] * GRUDGE.fade * 100) / 100; const night = s.night++, mood = crew && crewMood(crew, s.night, s.turf, s.grudge[crew]).mood; this.save(); return { crew, mood, night, gain, from, to: this.level, was, record, turf0, turf: s.turf };
  }
  get next() { const L = this.level, i = UP_LEVEL.find(x => x > L); return i ? `Level ${i} opens the ${i === UP_LEVEL[1] ? 'second' : 'third'} step of every upgrade` : ''; }
  aim() { // the cheapest upgrade that is open but not yet affordable, or the best one that is
    const l = this.kit.map(u => ({ u, o: this.offer(u) })).filter(x => !x.o.max && !x.o.locked).sort((a, b) => a.o.cost - b.o.cost); if (!l.length) return ''; const can = l.filter(x => !x.o.short); return can.length ? can.length === 1 ? `You can afford ${can[0].u.name}.` : 'You can afford an upgrade.' : `¥${l[0].o.short.toLocaleString('en-US')} more buys ${l[0].u.name}.`;
  }
  offer(u) { const have = this.s.up[u.id] || 0; if (have >= u.cost.length) return { have, max: true }; const cost = u.cost[have], need = UP_LEVEL[have]; return { have, cost, need, locked: this.level < need, short: Math.max(0, cost - this.s.money) }; }
  buy(id) { const u = UPGRADES.find(x => x.id === id), o = this.offer(u); if (o.max || o.locked || o.short) return false; this.s.money -= o.cost; this.s.up[id] = o.have + 1; this.save(); return true; }
  code() { const j = JSON.stringify(this.s); return 'FLYPIE.' + btoa(j).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') + '.' + sum32(j); }
  static read(text) { const m = /FLYPIE\.([\w-]+)\.([0-9a-z]+)/.exec(String(text).replace(/\s+/g, '')); if (!m) throw new Error(/FLYPIE/.test(text) ? 'Part of that code is missing. Copy all of it and try again.' : 'That does not look like a save code.'); let j; try { j = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')); } catch { j = ''; } if (sum32(j) !== m[2]) throw new Error('Part of that code is missing. Copy all of it and try again.'); const s = Campaign.clean(JSON.parse(j)); return s; }
  restore(s) { this.s = s; this.note = ''; if (s.open) this.close(); else this.save(); }
}
