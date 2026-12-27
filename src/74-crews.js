// The rival crews. One works the city each night. `from` is the campaign night a crew turns up; from then on it holds whatever you don't in its home district.
const CREWS = {
  karasu: { name: 'Karasu', full: 'Karasu Pizza', home: 'bay', from: 2, style: 'ram', col: '#7547dc', dark: '#4a22a8', rgb: [.5, .16, 1.3], eye: [1.6, .6, 4], bits: [.4, .15, .95], beam: 'violet', call: 'caw', how: 'It rams you. Roll when its eyes turn red.', met: 'Its eyes turn red just before it strikes' },
  tanuki: { name: 'Tanuki', full: 'Tanuki Pizza', home: 'hills', from: 4, style: 'snatch', col: '#2f8a4c', dark: '#1d5c33', rgb: [.12, .9, .3], eye: [3.2, 2.6, .8], bits: [.2, .6, .25], beam: 'green', call: 'pon', how: 'It steals pizzas. Roll on red, or chase it down.', met: 'It wants your pizza. Roll when its eyes turn red' },
  denki: { name: 'Denki', full: 'Denki Pizza', home: 'core', from: 7, style: 'zap', col: '#1b6fd0', dark: '#134a8e', rgb: [.1, .5, 1.6], eye: [.5, 2.4, 4.5], bits: [.15, .5, 1], beam: 'blue', call: 'buzz', how: 'It drains batteries. Roll on red, or boost away.', met: 'It drains your battery. Roll when its eyes turn red' }
};
for (const k in CREWS) CREWS[k].id = k;
const TOWN = { night: 0, crew: 'karasu' }; // what the maps and bars should show: set by the shop and at the start of a night
const crewsOn = night => Object.keys(CREWS).filter(k => night >= CREWS[k].from);
const crewAt = (D, night) => crewsOn(night).find(k => CREWS[k].home === D); // whose home this is, if they are in town yet
const holder = (D, night = TOWN.night) => CREWS[crewAt(D, night) || 'karasu'];
const rivalNow = () => CREWS[TOWN.crew];
const newCrew = night => Object.keys(CREWS).find(k => k !== 'karasu' && CREWS[k].from === night); // first night in town
const crewFor = (where, night) => { const l = crewsOn(night); return newCrew(night) || crewAt(where, night) || l[night % l.length] || 'karasu'; }; // nobody lives in Hoshimachi, so they take turns
function townIs(night, crew) { TOWN.night = night; TOWN.crew = crew || 'karasu'; if (typeof document !== 'undefined') { const s = document.documentElement.style, c = rivalNow(); s.setProperty('--rk', c.col); s.setProperty('--rkd', c.dark); } }
