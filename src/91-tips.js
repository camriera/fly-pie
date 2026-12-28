// The tip jar: one quiet line and a link, after a good quick shift and at the end of the story. The game never handles money
const TIP_JAR = 'https://ko-fi.com/cambearpig';
const TIP_RULE = { good: 9000, every: 3 }; // what counts as a good shift, and how many good shifts go by between asks
// The lines: id, words, link text and, for some, when they are true. `r` is the shift: pizzas, hot, hits, km, streak, record
const TIPS = [
  ['hot', r => `${r.pizzas} pizzas, all still hot. Drivers have been tipped for less.`, 'Tip the driver', r => r.hot === r.pizzas && r.pizzas > 3],
  ['clean', r => 'Not one bump. The pizza barely knew it was flying.', 'Tip the driver', r => r.hits === 0],
  ['bumpy', r => `${r.hits} bumps, and the pizza still made it. That is service.`, 'Tip the driver anyway', r => r.hits > 5],
  ['far', r => `${r.km.toFixed(1)} km flown tonight. The drone runs on batteries and praise.`, 'Buy it a battery', r => r.km > 5],
  ['streak', r => `${r.streak} good ones in a row. The drone would like that remembered at tip time.`, 'Remember it', r => r.streak > 5],
  ['record', r => 'A new best shift. The drone is trying to act normal about it.', 'Tip the drone', r => r.record],
  ['stiff', r => 'You wouldn’t stiff your pizza drone, would you?', 'Tip the drone'],
  ['cash', r => 'The drone can’t accept cash. Its human can.', 'Leave a tip'],
  ['tokyo', r => 'Nobody tips in Tokyo. The drone is from out of town.', 'Tip like a tourist'],
  ['eats', r => 'The drone doesn’t eat pizza. Its human makes up for that.', 'Buy the human a slice'],
  ['jar', r => 'There is a tip jar. The drone put it there itself.', 'See the jar']
];
// Which line to show after a quick shift, or null. Updates the counts in `store`
function tipLine(store, money, r, rnd = Math.random) {
  const first = !store.shifts && !store.best; store.shifts = (store.shifts || 0) + 1; if (store.tipped || first || money < TIP_RULE.good) return null; // never on a first or a poor shift, and never again once they have opened the jar
  const n = store.good = (store.good || 0) + 1; if ((n - 1) % TIP_RULE.every) return null;
  const fits = TIPS.filter(t => !t[3] || t[3](r)), seen = Array.isArray(store.tips) ? store.tips : []; let l = fits.filter(t => !seen.includes(t[0])); if (!l.length) { l = fits.filter(t => t[0] !== seen[seen.length - 1]); store.tips = []; } else store.tips = seen; // every line that fits comes up once before any repeats
  const own = l.filter(t => t[3]), from = own.length && rnd() < .6 ? own : l, t = from[Math.floor(rnd() * from.length)]; store.tips = [...store.tips, t[0]]; return [t[1](r), t[2], t[0]]; // lines about this very shift come up more often
}
const TIP_END = ['You saved the shop. The tip jar is by the door.', 'Leave a tip'];
function showTip(e, line, onOpen) { e.hidden = !line; if (!line) return; e.innerHTML = `${line[0]} <a href="${TIP_JAR}" target="_blank" rel="noopener">${line[1]}<span class="vh"> (opens Ko-fi in a new tab)</span></a>`; e.querySelector('a').onclick = onOpen; }
