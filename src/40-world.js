// Turns the city plan into meshes.
const LAYER_SOFT = 2; // trees, lamps, lanterns: reflected in water, skipped nowhere
const LAYER_DETAIL = 1; // drawn for the player, skipped in the water reflection

function bakeFields(C) {
  // Height field -> sunset shadow line and blurred occlusion. Light list -> street light colour.
  const N = 1024, S = MAP_SIZE, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#000'; x.fillRect(0, 0, N, N); const k = N / S, H = 200;
  const items = [...C.boxes, ...C.far].filter(b => b.y1 > 2 && b.y0 < 60).concat(C.roofs.map(r => ({ q: r.q, y1: r.y + r.h * .6 }))).sort((a, b) => a.y1 - b.y1);
  for (const b of items) { const v = Math.min(255, Math.round(b.y1 / H * 255)); x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); b.q.forEach((p, i) => { const a = (p[0] + S / 2) * k, c = (p[1] + S / 2) * k; i ? x.lineTo(a, c) : x.moveTo(a, c); }); x.fill(); }
  const px = x.getImageData(0, 0, N, N).data, h = new Float32Array(N * N); for (let i = 0; i < N * N; i++) h[i] = px[i * 4] / 255 * H;
  // sweep away from the sun
  const sx = SUN_AZ[0], sz = SUN_AZ[1], step = 1 / k, tan = Math.tan(4.2 * Math.PI / 180), dz = sz / Math.abs(sx), drop = step * Math.hypot(1, dz) * tan, sh = new Float32Array(N * N);
  for (let i = 1; i < N; i++) { const X = sx < 0 ? i : N - 1 - i, P = sx < 0 ? X - 1 : X + 1; for (let j = 0; j < N; j++) { const f = clamp(j + dz, 0, N - 1.001), j0 = f | 0, t = f - j0, a = j0 * N + P, b = a + N; sh[j * N + X] = Math.max(0, lerp(Math.max(h[a], sh[a]), Math.max(h[b], sh[b]), t) - drop); } }
  const blur = (src, r) => { let a = src, b = new Float32Array(N * N); for (let pass = 0; pass < 4; pass++) { const hor = pass % 2 === 0; for (let i = 0; i < N; i++) { let s = 0; const id = hor ? j => i * N + j : j => j * N + i; for (let j = -r; j <= r; j++) s += a[id(clamp(j, 0, N - 1))]; for (let j = 0; j < N; j++) { b[id(j)] = s / (2 * r + 1); s += a[id(Math.min(N - 1, j + r + 1))] - a[id(Math.max(0, j - r))]; } } a = pass ? b.slice() : b; if (!pass) { a = b; b = new Float32Array(N * N); } else { b = new Float32Array(N * N); } } return a; };
  const bl = blur(h, 5), ss = blur(sh, 1);
  const L = new Float32Array(N * N * 3);
  for (const l of C.lights) { const cx = (l.x + S / 2) * k, cz = (l.z + S / 2) * k, r = l.r * k * 1.5, R = Math.ceil(r); for (let j = Math.max(0, Math.floor(cz - R)); j <= Math.min(N - 1, cz + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(N - 1, cx + R); i++) { const d = Math.hypot(i - cx, j - cz) / r; if (d >= 1) continue; const f = (1 - d * d) ** 2 * l.k * .62, o = (j * N + i) * 3; L[o] += l.col[0] * f; L[o + 1] += l.col[1] * f; L[o + 2] += l.col[2] * f; } }
  const F = THREE.DataUtils.toHalfFloat, d1 = new Uint16Array(N * N * 4), d2 = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { const s = v => v / (1 + v * .62); d1[i * 4] = F(s(L[i * 3])); d1[i * 4 + 1] = F(s(L[i * 3 + 1])); d1[i * 4 + 2] = F(s(L[i * 3 + 2])); d1[i * 4 + 3] = F(ss[i]); d2[i * 4] = Math.min(255, bl[i]); d2[i * 4 + 1] = Math.min(255, h[i]); d2[i * 4 + 3] = 255; }
  const mk = (d, t) => { const T = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, t); T.magFilter = T.minFilter = THREE.LinearFilter; T.needsUpdate = true; return T; };
  G.uL.value = mk(d1, THREE.HalfFloatType); G.uH.value = mk(d2, THREE.UnsignedByteType); C.heightAt = (X, Z) => { const i = Math.round((X + S / 2) * k), j = Math.round((Z + S / 2) * k); return i < 0 || j < 0 || i >= N || j >= N ? 0 : h[j * N + i]; };
}
const SUN_AZ = (() => { const l = Math.hypot(-.94, .34); return [-.94 / l, .34 / l]; })();

const boxGeo = (() => {
  const p = [], add = (c, y, f) => p.push(c, y, f);
  for (let f = 0; f < 4; f++) { const g = (f + 1) % 4; add(f, 0, f); add(f, 1, f); add(g, 1, f); add(f, 0, f); add(g, 1, f); add(g, 0, f); }
  add(0, 1, 4); add(3, 1, 4); add(2, 1, 4); add(0, 1, 4); add(2, 1, 4); add(1, 1, 4); add(0, 0, 5); add(1, 0, 5); add(2, 0, 5); add(0, 0, 5); add(2, 0, 5); add(3, 0, 5);
  return new THREE.Float32BufferAttribute(p, 3);
})();
function boxChunks(list, scene, size, material, detail, far) {
  const cells = new Map(); for (const b of list) { const key = far ? 0 : Math.floor(b.q[0][0] / size) + ',' + Math.floor(b.q[0][1] / size); (cells.get(key) || cells.set(key, []).get(key)).push(b); }
  for (const l of cells.values()) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', boxGeo); g.instanceCount = l.length;
    const A = { aC0: [], aC1: [], aY: [], aCol: [], aEx: [] }, bb = new THREE.Box3();
    for (const b of l) { const q = b.q; A.aC0.push(...q[0], ...q[1]); A.aC1.push(...q[2], ...q[3]); A.aY.push(b.y0, b.y1, b.type, b.seed); A.aCol.push(...b.col, b.var); A.aEx.push(b.base, b.lit, b.shop, 0); for (const c of q) { bb.expandByPoint(new THREE.Vector3(c[0], b.y0, c[1])); bb.expandByPoint(new THREE.Vector3(c[0], b.y1, c[1])); } }
    for (const k in A) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(A[k]), 4));
    g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, material); m.matrixAutoUpdate = false; if (detail) m.layers.set(LAYER_DETAIL); m.userData.detail = detail; m.userData.c = g.boundingSphere; if (far) m.frustumCulled = false; scene.add(m);
    if (detail) scene.userData.detail.push(m);
  }
}

function buildRoads(C, scene) {
  const P = [], R = [], K = [], kinds = { avenue: 1, cross: 2, alley: 3, bridge: 1, quay: 5 };
  for (const r of C.roads) {
    const al = r.along === 'v', L = al ? r.v1 - r.v0 : r.u1 - r.u0, W = r.w, n = Math.max(1, Math.ceil(L / 7)), m = W > 12 ? 4 : 2, kind = kinds[r.kind], flag = r.along === 'scramble' ? 1 : r.kind === 'avenue' ? 1 : 0, y = r.kind === 'alley' ? .03 : .01;
    const f = (i, j) => { const a = i / n * L, c = (j / m - .5) * W, p = al ? warp(r.u0 + W / 2 + c, r.v0 + a) : warp(r.u0 + a, r.v0 + W / 2 + c); return [p[0], y, p[1], a, al ? -c : c, L, W]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = f(i, j), b = f(i + 1, j), c = f(i + 1, j + 1), d = f(i, j + 1), T = al ? [a, d, c, a, c, b].reverse() : [a, d, c, a, c, b]; for (const q of T) { P.push(q[0], q[1], q[2]); R.push(q[3], q[4], q[5], q[6]); K.push(kind, flag); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(R, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 2));
  const m = new THREE.Mesh(g, mat(ROAD_VS, ROAD_FS, { u: { uR2: G.uR2, uTM2: G.uTM2, uWet: G.uWet }, p: { side: THREE.DoubleSide } })); m.frustumCulled = false; m.renderOrder = 2; scene.add(m); scene.userData.road = m;
  // ground sheet underneath
  const Mx = new Mesher(), c = hex(0x3a3b3c), rect = (u0, v0, u1, v1) => { const nu = Math.max(1, Math.ceil((u1 - u0) / 60)), nv = Math.max(1, Math.ceil((v1 - v0) / 40)); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const f = (a, b) => { const p = warp(lerp(u0, u1, a / nu), lerp(v0, v1, b / nv)); return [p[0], -.12, p[1]]; }; Mx.quad(f(i, j), f(i, j + 1), f(i + 1, j + 1), f(i + 1, j), c); } };
  const ch = C.canalHalf, cu = C.U[3]; rect(-1100, -1100, cu - ch, 388); rect(cu + ch, -1100, 1100, 388); rect(cu - ch, -1100, cu + ch, C.V[0] + 10);
  Mx.quad([-6000, -.4, -6000], [-6000, -.4, -1000], [6000, -.4, -1000], [6000, -.4, -6000], c); Mx.quad([-6000, -.4, -1000], [-6000, -.4, 388], [-1000, -.4, 388], [-1000, -.4, -1000], c); Mx.quad([1000, -.4, -1000], [1000, -.4, 388], [6000, -.4, 388], [6000, -.4, -1000], c); Mx.quad([-6000, -.4, 1330], [-6000, -.4, 6000], [6000, -.4, 6000], [6000, -.4, 1330], c);
  const gm = new THREE.Mesh(Mx.geo(), scene.userData.solid); gm.frustumCulled = false; scene.add(gm);
}

// ---------- signage ----------
const WORDS_V = ['ラーメン', '居酒屋', 'カラオケ', '喫茶', '寿司', '焼肉', '本', '質屋', 'ホテル', 'サウナ', '麻雀', '歯科', '酒', '餃子', 'うどん', '花屋', '銭湯', 'ゲーム', '電気', '時計', '写真館', '占い', '美容室', 'おでん', '串カツ', '空中便', '電池交換', '薬局', '眼鏡', '天ぷら'];
const WORDS_H = ['ドローン修理', '立ち飲み 月', '中華そば', 'スナック 星', '薬 くすり', '深夜喫茶', '回転寿司', '古書 銀河', '大衆酒場', '空の駅', '丼ぶり屋', 'レコード', '鉄板焼き', '銀だこ屋', 'お好み焼', 'パン工房', '質 買取', '24時間', '整体 猫背', '電脳部品', '生ビール', '金魚すくい'];
const boardCell = i => i < 8 ? [2048 + (i % 2) * 1024, Math.floor(i / 2) * 512] : [((i - 8) % 4) * 1024, 2048 + Math.floor((i - 8) / 4) * 512];
function signAtlas() {
  const cv = document.createElement('canvas'); cv.width = 4096; cv.height = 4096; const x = cv.getContext('2d'), rnd = makeRng(77);
  x.fillStyle = '#000'; x.fillRect(0, 0, 4096, 4096);
  const D = 'DelaS, sans-serif', B = 'BokuS, serif', O = 'DotS, monospace', Z = 'ZenS, sans-serif';
  const SCH = [['#f6f1e4', '#c3141f', '#1b1b1b'], ['#d81e2a', '#fff6e2', '#ffd34a'], ['#ffc928', '#1a1410', '#c3141f'], ['#10151f', '#ff4b6e', '#5fd8ff'], ['#0f3f8e', '#ffffff', '#ffd34a'], ['#f8f7f2', '#143a7c', '#d81e2a'], ['#0d7a55', '#fdfcf0', '#ffe27a'], ['#160d12', '#ffb347', '#ff5470'], ['#fbeee0', '#5a2310', '#d2691e'], ['#12121a', '#7dffe0', '#ff6fb5'], ['#e8508a', '#fff8fb', '#5b1030']];
  const fit = (t, f, max, size) => { x.font = `${size}px ${f}`; const w = x.measureText(t).width; if (w > max) x.font = `${size * max / w}px ${f}`; };
  for (let i = 0; i < 31; i++) {
    const X = (i % 16) * 128, Y = Math.floor(i / 16) * 640, s = i === 30 ? ['#ffc400', '#111', '#111'] : SCH[(i * 7 + 3) % SCH.length]; x.save(); x.beginPath(); x.rect(X, Y, 128, 640); x.clip(); x.fillStyle = s[0]; x.fillRect(X, Y, 128, 640);
    const dark = s[0][1] < '4' && s[0][1] !== 'f', st = i % 4; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (i === 30) { x.fillStyle = '#0b3fa0'; x.fillRect(X + 10, Y + 14, 108, 150); x.fillStyle = '#fff'; x.font = `130px ${D}`; x.fillText('P', X + 64, Y + 96); x.fillStyle = '#111'; const t = '時間貸'; [...t].forEach((c, k) => { x.font = `84px ${D}`; x.fillText(c, X + 64, Y + 225 + k * 100); }); x.font = `56px ${D}`; x.fillStyle = '#c3141f'; x.fillText('24h', X + 64, Y + 560); x.restore(); continue; }
    if (st === 1) { x.fillStyle = s[2]; x.fillRect(X, Y, 128, 96); x.fillRect(X, Y + 560, 128, 80); }
    if (st === 2) { x.strokeStyle = s[2]; x.lineWidth = 6; x.strokeRect(X + 9, Y + 9, 110, 622); }
    if (st === 3) { x.fillStyle = s[2]; x.beginPath(); x.arc(X + 64, Y + 66, 44, 0, TAU); x.fill(); x.fillStyle = s[0]; x.font = `52px ${B}`; x.fillText(WORDS_V[i][0], X + 64, Y + 68); }
    const w = [...WORDS_V[i]], top = st === 0 ? 30 : 112, h = (st === 0 ? 580 : 438) / Math.max(w.length, 2), f = [D, B, Z, D, B][i % 5], sz = Math.min(h * .94, 112);
    x.fillStyle = s[1]; if (dark) { x.shadowColor = s[1]; x.shadowBlur = 4; }
    const off = w.length < 2 ? h / 2 : 0; w.forEach((c, k) => { x.font = `${f === Z ? '700 ' : ''}${sz}px ${f}`; const cy = Y + top + off + h * (k + .5); if (c === 'ー') { x.save(); x.translate(X + 64, cy); x.rotate(Math.PI / 2); x.scale(1, -1); x.fillText(c, 0, 0); x.restore(); } else x.fillText(c, X + 64, cy); if (dark) x.fillText(c, X + 64, cy); });
    x.shadowBlur = 0; if (st === 1) { x.fillStyle = s[0]; x.font = `34px ${D}`; x.fillText(rnd.int(2, 9) + 'F', X + 64, Y + 48); x.fillText('↑', X + 64, Y + 600); } x.restore();
  }
  for (let i = 0; i < 22; i++) {
    const X = (i % 4) * 512, Y = 1280 + Math.floor(i / 4) * 96, s = SCH[(i * 5 + 1) % SCH.length], dark = s[0][1] < '4'; x.save(); x.beginPath(); x.rect(X, Y, 512, 96); x.clip(); x.fillStyle = s[0]; x.fillRect(X, Y, 512, 96); x.textAlign = 'center'; x.textBaseline = 'middle';
    if (i % 3 === 0) { x.fillStyle = s[2]; x.fillRect(X, Y, 90, 96); x.fillStyle = s[0]; x.font = `60px ${B}`; x.fillText(WORDS_H[i][0], X + 45, Y + 50); }
    if (i % 3 === 1) { x.fillStyle = s[2]; x.fillRect(X, Y, 512, 9); x.fillRect(X, Y + 87, 512, 9); }
    x.fillStyle = s[1]; if (dark) { x.shadowColor = s[1]; x.shadowBlur = 6; } fit(WORDS_H[i], [D, B, D, Z, B][i % 5], i % 3 === 0 ? 390 : 460, 66); const cx = X + (i % 3 === 0 ? 300 : 256); x.fillText(WORDS_H[i], cx, Y + 50); if (dark) x.fillText(WORDS_H[i], cx, Y + 50); x.restore();
  }
  // six rooftop boards
  const cell = boardCell, text = (t, f, px, X, Y, c, al = 'left') => { x.font = `${px}px ${f}`; x.fillStyle = c; x.textAlign = al; x.textBaseline = 'alphabetic'; x.fillText(t, X, Y); };
  const board = (i, bg, fn) => { const [X, Y] = cell(i); x.save(); x.beginPath(); x.rect(X, Y, 1024, 512); x.clip(); x.translate(X, Y); if (Array.isArray(bg)) { const g = x.createLinearGradient(0, 0, 0, 512); bg.forEach((c, k) => g.addColorStop(k / (bg.length - 1), c)); x.fillStyle = g; } else x.fillStyle = bg; x.fillRect(0, 0, 1024, 512); fn(); x.restore(); };
  const slice = (cx, cy, r, rot) => { x.save(); x.translate(cx, cy); x.rotate(rot); x.fillStyle = '#c9772c'; x.beginPath(); x.moveTo(0, r); x.arc(0, 0, r, Math.PI * .5 - .42 - Math.PI, Math.PI * .5 + .42 - Math.PI); x.closePath(); x.fill(); x.fillStyle = '#ffcf57'; x.beginPath(); x.moveTo(0, r * .86); x.arc(0, 0, r * .84, -Math.PI / 2 - .39, -Math.PI / 2 + .39); x.closePath(); x.fill(); x.fillStyle = '#d2281f'; for (const [a, b, c] of [[-.12, -.55, .13], [.17, -.4, .12], [0, -.12, .12], [-.02, .28, .09]]) { x.beginPath(); x.arc(a * r, b * r, c * r, 0, TAU); x.fill(); } x.restore(); };
  board(0, '#d9261c', () => { text('FLY PIE', D, 142, 54, 236, '#fff3dc'); text('空から、あつあつ。', D, 74, 66, 380, '#ffd45c'); slice(868, 236, 205, .45); });
  board(1, ['#101c4a', '#2b4fa8', '#7fb6e8'], () => { x.fillStyle = '#f5f3e6'; x.beginPath(); x.arc(780, 190, 120, 0, TAU); x.fill(); text('月の湯', B, 200, 70, 290, '#ffffff'); text('さっぱり、ほかほか。', Z, 58, 78, 400, '#e6f1ff'); });
  board(2, '#f7f4ea', () => { x.fillStyle = '#1f7a4c'; x.fillRect(0, 380, 1024, 132); text('緑茶', B, 280, 60, 320, '#1f7a4c'); text('ひとやすみ', D, 92, 60, 480, '#f7f4ea'); x.fillStyle = '#2d9a62'; x.beginPath(); x.roundRect(760, 70, 130, 300, 24); x.fill(); x.fillStyle = '#f7f4ea'; x.fillRect(760, 160, 130, 120); x.fillStyle = '#1f7a4c'; x.fillRect(790, 40, 70, 36); });
  board(3, ['#ff8a5c', '#ff4f7b', '#7b2ff0'], () => { text('スター航空便', D, 128, 50, 200, '#fff'); text('最短 9分', D, 170, 50, 400, '#fff2a8'); x.strokeStyle = '#fff'; x.lineWidth = 10; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(760, 330 + k * 34); x.lineTo(980, 280 + k * 34); x.stroke(); } });
  board(4, '#0e0f13', () => { x.shadowColor = '#4df0ff'; x.shadowBlur = 40; text('電脳横丁', D, 210, 512, 270, '#8ff6ff', 'center'); x.shadowColor = '#ff4f9a'; text('部品・修理・改造', D, 84, 512, 410, '#ff8fbe', 'center'); });
  board(5, '#ffd21f', () => { text('カレー', D, 250, 40, 290, '#5b2208'); text('毎日でも。', D, 100, 50, 430, '#c3141f'); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(850, 330, 150, 80, 0, 0, TAU); x.fill(); x.fillStyle = '#7a3a10'; x.beginPath(); x.ellipse(880, 322, 104, 54, 0, 0, TAU); x.fill(); });
  // eighteen more boards from a small layout grammar: name, line, price, icon, palette
  const ADS = [['星見温泉', '朝まで営業', '¥980', 'moon'], ['銀河電気', '修理は即日', '', 'bolt'], ['大盛ラーメン', '替玉無料', '¥850', 'bowl'], ['空の旅', '屋上から出発', '12分', 'plane'], ['夜の珈琲', '深煎り一杯', '¥420', 'cup'], ['猫カフェ', '予約不要', '', 'cat'], ['寿司 海', '本日入荷', '¥1,200', 'fish'], ['音楽教室', '初回無料', '', 'note'], ['花と緑', '毎日配達', '', 'flower'], ['ゲーム王', '新作入荷', '', 'pad'], ['眼科', '3F 駅前', '', 'eye'], ['生ビール', '冷えてます', '¥390', 'beer'], ['不動産', '駅 徒歩1分', '', 'house'], ['傘と靴', '雨の日割引', '20%', 'umb'], ['写真館', '証明写真', '¥700', 'cam'], ['餃子', '焼きたて', '¥380', 'gyo'], ['銀だこ屋', '外はカリッ', '¥600', 'ball'], ['占い 月', '当たります', '', 'star']];
  const PAL = [['#13294b', '#f5efe0', '#ffb52e'], ['#e9e4d6', '#b3202a', '#1d1d1d'], ['#0f5c4a', '#fbf6e4', '#ffd45c'], ['#1a1a1f', '#ff7a4d', '#f5efe0'], ['#f0a51f', '#2a1408', '#c3202a'], ['#5a2145', '#ffe3ef', '#ff9ec4'], ['#dfeaf0', '#12456f', '#e2452e'], ['#b3202a', '#fff1d6', '#ffd45c'], ['#23263a', '#9fe8ff', '#ff6f91']];
  const ICON = { moon(c) { x.arc(0, 0, 100, 0, TAU); x.fill(); x.fillStyle = c; x.beginPath(); x.arc(42, -26, 86, 0, TAU); x.fill(); }, bolt() { x.moveTo(20, -120); x.lineTo(-70, 20); x.lineTo(-8, 20); x.lineTo(-24, 120); x.lineTo(72, -28); x.lineTo(8, -28); x.fill(); }, bowl(c) { x.arc(0, -10, 115, 0, Math.PI); x.fill(); x.fillRect(-45, 100, 90, 16); x.lineWidth = 12; for (const k of [-50, 0, 50]) { x.beginPath(); x.moveTo(k, -40); x.bezierCurveTo(k + 30, -65, k - 30, -90, k, -120); x.stroke(); } }, plane() { x.moveTo(-120, 20); x.lineTo(120, -80); x.lineTo(20, 110); x.lineTo(-10, 40); x.fill(); }, cup() { x.roundRect(-90, -50, 150, 130, 26); x.fill(); x.lineWidth = 18; x.beginPath(); x.arc(66, 8, 36, -1.4, 1.4); x.stroke(); x.fillRect(-110, 96, 200, 14); }, cat(c) { x.moveTo(-90, -100); x.lineTo(-30, -60); x.lineTo(30, -60); x.lineTo(90, -100); x.lineTo(95, 30); x.quadraticCurveTo(0, 130, -95, 30); x.fill(); x.fillStyle = c; for (const k of [-38, 38]) { x.beginPath(); x.ellipse(k, 0, 11, 20, 0, 0, TAU); x.fill(); } }, fish(c) { x.ellipse(-15, 0, 100, 52, 0, 0, TAU); x.moveTo(70, 0); x.lineTo(130, -52); x.lineTo(130, 52); x.fill(); x.fillStyle = c; x.beginPath(); x.arc(-70, -10, 10, 0, TAU); x.fill(); }, note() { x.ellipse(-50, 80, 42, 30, -.3, 0, TAU); x.fill(); x.beginPath(); x.ellipse(70, 60, 42, 30, -.3, 0, TAU); x.fill(); x.fillRect(-24, -90, 16, 165); x.fillRect(96, -110, 16, 165); x.beginPath(); x.moveTo(-24, -90); x.lineTo(112, -110); x.lineTo(112, -70); x.lineTo(-24, -50); x.fill(); }, flower(c) { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; x.moveTo(Math.cos(a) * 62 + 44, Math.sin(a) * 62); x.arc(Math.cos(a) * 62, Math.sin(a) * 62, 44, 0, TAU); } x.fill(); x.fillStyle = c; x.beginPath(); x.arc(0, 0, 32, 0, TAU); x.fill(); }, pad(c) { x.roundRect(-125, -60, 250, 130, 60); x.fill(); x.fillStyle = c; x.fillRect(-88, -4, 60, 18); x.fillRect(-67, -25, 18, 60); for (const [a, b] of [[60, -14], [88, 18]]) { x.beginPath(); x.arc(a, b, 14, 0, TAU); x.fill(); } }, eye(c) { x.moveTo(-120, 0); x.quadraticCurveTo(0, -110, 120, 0); x.quadraticCurveTo(0, 110, -120, 0); x.fill(); x.fillStyle = c; x.beginPath(); x.arc(0, 0, 38, 0, TAU); x.fill(); }, beer(c) { x.roundRect(-70, -60, 120, 170, 14); x.fill(); x.lineWidth = 18; x.beginPath(); x.arc(56, 20, 40, -1.4, 1.4); x.stroke(); for (const k of [-60, -20, 20]) { x.beginPath(); x.arc(k + 10, -72, 34, 0, TAU); x.fill(); } }, house(c) { x.moveTo(0, -115); x.lineTo(120, -10); x.lineTo(85, -10); x.lineTo(85, 105); x.lineTo(-85, 105); x.lineTo(-85, -10); x.lineTo(-120, -10); x.fill(); x.fillStyle = c; x.fillRect(-22, 30, 44, 75); }, umb() { x.arc(0, 0, 118, Math.PI, 0); x.fill(); x.lineWidth = 14; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 90); x.arc(22, 90, 22, Math.PI, 0, true); x.stroke(); }, cam(c) { x.roundRect(-115, -60, 230, 150, 22); x.fill(); x.fillRect(-40, -88, 80, 34); x.fillStyle = c; x.beginPath(); x.arc(0, 14, 48, 0, TAU); x.fill(); }, gyo() { for (const k of [-50, 0, 50]) { x.moveTo(-105, k + 26); x.quadraticCurveTo(0, k - 70, 105, k + 26); x.quadraticCurveTo(0, k + 46, -105, k + 26); } x.fill(); }, ball(c) { for (const k of [-78, 0, 78]) { x.beginPath(); x.arc(k, 0, 42, 0, TAU); x.fill(); } x.fillRect(-140, -6, 280, 12); }, star() { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, r = i % 2 ? 50 : 120; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); } };
  ADS.forEach(([a, b, p, ic], k) => { const [bg, fg, ac] = PAL[(k * 4 + 1) % 9], lay = k % 3; board(6 + k, bg, () => { const F = [D, B, Z][(k * 2 + (k > 8 ? 1 : 0)) % 3], W0 = F === Z ? '700 ' : ''; const put = (t, X, Y, mx, px, c, f = F, al = 'left') => { x.font = `${f === Z ? '700 ' : ''}${px}px ${f}`; const w = x.measureText(t).width; if (w > mx) x.font = `${f === Z ? '700 ' : ''}${px * mx / w}px ${f}`; x.fillStyle = c; x.textAlign = al; x.textBaseline = 'alphabetic'; x.fillText(t, X, Y); }; const icon = (X, Y, s, c, hole) => { x.save(); x.translate(X, Y); x.scale(s, s); x.fillStyle = x.strokeStyle = c; x.beginPath(); ICON[ic](hole); x.restore(); };
    if (lay === 0) { x.fillStyle = ac; x.fillRect(0, 0, 330, 512); icon(165, 250, 1.05, bg, ac); put(a, 370, 270, 610, 190, fg); put(b, 374, 400, 400, 74, ac, Z); if (p) put(p, 984, 412, 220, 92, fg, D, 'right'); }
    else if (lay === 1) { put(a, 512, 280, 930, 250, fg, F, 'center'); x.fillStyle = ac; x.fillRect(0, 368, 1024, 144); put(b, 50, 470, 560, 84, bg, Z); if (p) put(p, 974, 474, 330, 100, bg, D, 'right'); else icon(930, 440, .46, bg, ac); }
    else { x.fillStyle = ac; x.beginPath(); x.arc(800, 256, 205, 0, TAU); x.fill(); icon(800, 256, 1.1, bg, ac); put(a, 50, 250, 520, 200, fg); put(b, 54, 350, 500, 70, fg, Z); if (p) put(p, 54, 458, 400, 90, ac, D); } }); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; return t;
}
function buildSigns(C, scene) {
  const n = C.signs.length, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', boxGeo); g.instanceCount = n; const A = { aC0: [], aC1: [], aY: [], aS: [] };
  for (const s of C.signs) { A.aC0.push(...s.q[0], ...s.q[1]); A.aC1.push(...s.q[2], ...s.q[3]); const r = s.kind === 0 ? [(s.id % 16) * 128 + 2, Math.floor(s.id / 16) * 640 + 2, 124, 636] : s.kind === 1 ? [(s.id % 4) * 512 + 2, 1282 + Math.floor(s.id / 4) * 96, 508, 92] : [boardCell(s.id)[0] + 2, boardCell(s.id)[1] + 2, 1020, 508]; A.aS.push(r[0] / 4096, r[1] / 4096, r[2] / 4096, r[3] / 4096); A.aY.push(s.y0, s.y1, s.k * (s.kind === 2 ? .8 : 1), s.kind + (s.flick ? .5 : 0)); }
  for (const k in A) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(A[k]), 4));
  const vs = GLSL_COMMON + `attribute vec4 aC0,aC1,aY,aS; varying vec3 vW,vN; varying vec2 vU; varying vec4 vS; varying float vK,vL,vF;
  vec2 corner(float i){return i<.5?aC0.xy:i<1.5?aC0.zw:i<2.5?aC1.xy:aC1.zw;}
  void main(){ float c=position.x,f=position.z; vec2 p=corner(c); vW=vec3(p.x,mix(aY.x,aY.y,position.y),p.y); vS=aS; vK=aY.z; vF=fract(aY.w)*step(.25,fract(aY.w)); float kind=floor(aY.w+.01); vec2 a=corner(f),b=corner(mod(f+1.,4.)),d=normalize(b-a+1e-6); vN=f<3.5?vec3(d.y,0.,-d.x):vec3(0,f<4.5?1:-1,0); float e=abs(c-f)<.5?1.:0.; vU=vec2(e,1.-position.y); vL=f<3.5&&(kind<.5?(f==1.||f==3.):f==0.)?1.:0.; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
  const fs = GLSL_FRAG + `uniform sampler2D uA; varying vec3 vN; varying vec2 vU; varying vec4 vS; varying float vK,vL,vF;
  void main(){ vec3 c; if(vL>.5){ vec3 t=texture2D(uA,vS.xy+vU*vS.zw).rgb; t=mix(vec3(dot(t,vec3(.3,.6,.1))),t,1.12); float fl=vF>.1?step(.12,h11(floor(uTime*11.)+vS.x*9.))*.8+.2:1.; vec2 e=min(vU,1.-vU); float tube=.82+.18*smoothstep(0.,.12,min(e.x,e.y)); c=t*(.16*irradiance(vW,vN)+vK*.60*tube*fl*(.45+.55*uLamp)*mix(1.,.72,smoothstep(1.4,2.6,t.r+t.g+t.b))); } else c=vec3(.10,.10,.11)*irradiance(vW,vN); gl_FragColor=vec4(fogged(c,vW),1.); }`;
  const m = new THREE.Mesh(g, mat(vs, fs, { u: { uA: U_(signAtlas()) } })); m.frustumCulled = false; scene.add(m);
}

// ---------- trees ----------
function leafAtlas() { // four cells: broad leaf, ginkgo, pine, maple. Drawn leaf by leaf.
  const S = 512, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S; const x = cv.getContext('2d'), rnd = makeRng(5);
  const leaf = [
    (s) => { x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(s * .42, -s * .4, 0, -s); x.quadraticCurveTo(-s * .42, -s * .4, 0, 0); x.fill(); },
    (s) => { x.beginPath(); x.moveTo(0, 0); x.lineTo(s * .55, -s * .62); x.quadraticCurveTo(s * .3, -s * .92, s * .05, -s * .8); x.lineTo(0, -s * .6); x.lineTo(-s * .05, -s * .8); x.quadraticCurveTo(-s * .3, -s * .92, -s * .55, -s * .62); x.fill(); },
    (s) => { x.lineWidth = 2.6; x.strokeStyle = x.fillStyle; for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.sin(i * .3) * s * 1.25, -Math.cos(i * .3) * s * 1.25); x.stroke(); } },
    (s) => { x.beginPath(); for (let i = 0; i < 11; i++) { const a = (i / 10 - .5) * 4.2, r = i % 2 ? s * .85 : s * .38; x.lineTo(Math.sin(a) * r, -Math.cos(a) * r - s * .15); } x.fill(); }];
  for (let k = 0; k < 4; k++) {
    x.save(); x.beginPath(); x.rect(k * S, 0, S, S); x.clip(); x.translate(k * S + S / 2, S / 2);
    const twigs = k === 2 ? 26 : 15; x.strokeStyle = 'rgb(70,70,70)';
    for (let t = 0; t < twigs; t++) { const a = t / twigs * TAU + rnd.range(-.2, .2), L = S * rnd.range(.24, .4); x.strokeStyle = 'rgb(60,60,60)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * L, Math.sin(a) * L); x.stroke(); for (let i = 0, n = k === 2 ? 9 : 13; i < n; i++) { const d = L * (.18 + .82 * i / n), s = [42, 40, 30, 38][k] * rnd.range(.7, 1.2), v = Math.round(rnd.range(125, 255)); x.save(); x.translate(Math.cos(a) * d + rnd.range(-9, 9), Math.sin(a) * d + rnd.range(-9, 9)); x.rotate(a + Math.PI / 2 + rnd.range(-1.3, 1.3)); x.fillStyle = `rgb(${v},${v},${v})`; leaf[k](s); x.restore(); } }
    x.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; t.flipY = false; return t;
}
function treeGeometry(seed, kind, lod = 0) { // unit-height tree: a branching skeleton with leaf sprays at the tips
  const rnd = makeRng(seed), P = [], N = [], X = [], A = [], bark = (a, b, r0, r1, n = 6) => { const d = b.clone().sub(a).normalize(), u = new THREE.Vector3(d.y, d.z, d.x).cross(d).normalize(), w = d.clone().cross(u); for (let i = 0; i < n; i++) { const q = [[a, r0, i], [a, r0, i + 1], [b, r1, i + 1], [a, r0, i], [b, r1, i + 1], [b, r1, i]]; for (const [o, r, k] of q) { const t = k / n * TAU, m = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t)); const p = o.clone().addScaledVector(m, r); P.push(p.x, p.y, p.z); N.push(m.x, m.y, m.z); X.push(k / n, o.y); A.push(0, .5, 0); } } };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), tips = [], pine = kind === 2, gink = kind === 1;
  const grow = (p, d, L, r, lv) => { const e = p.clone().addScaledVector(d, L); if (lod ? lv < 2 : lv < 3) bark(p, e, r, r * .62, lv > 1 ? 3 : lv ? 5 : 8); if (lv >= 2) tips.push([e, lv]); if (lv === 3) return; const n = lv === 0 ? 5 : rnd.int(3, 4); for (let i = 0; i < n; i++) { const a = (i + rnd.range(-.3, .3)) / n * TAU, s = rnd.range(.45, .95), nd = d.clone().multiplyScalar(gink ? 1.45 : .6).add(V(Math.cos(a) * s, rnd.range(.0, .55), Math.sin(a) * s)).normalize(); grow(e, nd, L * rnd.range(.6, .82), r * .55, lv + 1); } };
  const c = V(0, .64, 0), add = (o, s, nrm, ao, flat) => { const q = flat ? new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + rnd.range(-.35, .35), rnd.range(-.35, .35), rnd() * TAU, 'YXZ')) : new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd.range(-1, 1), rnd() * TAU, rnd() * TAU, 'YXZ')); const k = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, -1, 0, 0], [1, 1, 1, 1], [-1, 1, 0, 1]], j = rnd(); for (const [a, b, u, v] of k) { const p = V(a * s, b * s, 0).applyQuaternion(q).add(o); P.push(p.x, p.y, p.z); const m = nrm.clone().multiplyScalar(.8).add(p.clone().sub(o).multiplyScalar(.5 / s)).normalize(); N.push(m.x, m.y, m.z); X.push(u, v); A.push(1, ao, j); } };
  if (pine) { // leaning trunk carrying flat pads
    let p = V(0, 0, 0), d = V(rnd.range(-.2, .2), 1, rnd.range(-.2, .2)).normalize(), r = .035; for (let i = 0; i < 6; i++) { const e = p.clone().addScaledVector(d, .165); bark(p, e, r, r * .84, 7); if (i > 0) { const n = i === 5 ? 2 : 3; for (let j = 0; j < n; j++) { const a = rnd() * TAU, L = (.38 - i * .045) * rnd.range(.7, 1.1), t = e.clone().add(V(Math.cos(a) * L, .02, Math.sin(a) * L)); bark(e, t, r * .45, r * .2, 4); for (let m = 0; m < 13; m++) { const o = t.clone().add(V(rnd.range(-.13, .13), rnd.range(-.012, .035), rnd.range(-.13, .13))); add(o, rnd.range(.075, .105), V(0, 1, 0).add(o.clone().sub(t).multiplyScalar(4)).normalize(), .65 + .35 * rnd(), true); } } } d = d.clone().add(V(rnd.range(-.3, .3), .1, rnd.range(-.3, .3))).normalize(); p = e; r *= .84; } }
  else { const h = gink ? .27 : .26; grow(V(0, 0, 0), V(rnd.range(-.04, .04), 1, rnd.range(-.04, .04)).normalize(), h, gink ? .021 : .026, 0); const per = (lod ? 52 : 170) / tips.length, big = lod ? 1.72 : 1; const bb = new THREE.Box3().setFromPoints(tips.map(t => t[0])); bb.getCenter(c); const sz = bb.getSize(V(0, 0, 0)).multiplyScalar(.5); for (const [t] of tips) for (let i = 0; i < (lod ? (rnd() < per ? 1 : 0) : Math.max(1, Math.round(per + rnd() - .5))); i++) { const o = t.clone().add(V(rnd.range(-1, 1), rnd.range(-.8, .8), rnd.range(-1, 1)).multiplyScalar(.055)), rel = o.clone().sub(c), e = Math.hypot(rel.x / sz.x, rel.y / sz.y, rel.z / sz.z); add(o, rnd.range(.068, .115) * big, o.clone().sub(t).normalize().multiplyScalar(.55).add(rel.clone().divide(sz).normalize()).add(V(0, .25, 0)).normalize(), clamp(.16 + .56 * e + .34 * rel.y / sz.y, .10, 1.08), false); } }
  let top = 0; for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i]); for (let i = 0; i < P.length; i++) P[i] /= top;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(X, 2)); g.setAttribute('aL', new THREE.Float32BufferAttribute(A, 3)); return g;
}
function buildTrees(C, scene) {
  const vs = GLSL_COMMON + `attribute vec3 aL; attribute vec4 aI; varying vec3 vW,vN,vL; varying vec2 vU; varying vec4 vI; void main(){ vec3 p=position; vec4 w=instanceMatrix*vec4(p,1.); float s=aI.w*6.; float a=p.y*p.y*.16+aL.x*.05; w.x+=(sin(uTime*1.1+s+w.x*.1)+.5*sin(uTime*2.7+s*2.+position.x*9.))*a; w.z+=cos(uTime*.9+s+w.z*.1)*a*.7; w.y+=aL.x*sin(uTime*3.1+position.x*31.+position.z*27.)*.02; vW=w.xyz; vN=normalize(mat3(instanceMatrix)*normal); vL=aL; vU=uv; vI=aI; gl_Position=projectionMatrix*viewMatrix*w; }`;
  const fs = GLSL_FRAG + `uniform sampler2D uT; varying vec3 vN,vL; varying vec2 vU; varying vec4 vI;
  void main(){ vec3 alb,N=normalize(vN),V=normalize(vW-cameraPosition); float ao=vL.y,al=1.; if(vL.x>.5){ vec2 u=vec2((clamp(vU.x,.01,.99)+vI.x)*.25,vU.y); vec4 t=texture2D(uT,u); vec2 dx=dFdx(vU*512.),dy=dFdy(vU*512.); float mip=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))); al=t.a*(1.+mip*.28); al=(al-.45)/max(fwidth(al),1e-3)+.5; if(al<.02)discard; float v=t.r/max(t.a,.3); float r=vI.w; 
      vec3 g=vI.x<.5?mix(vec3(.10,.145,.035),vec3(.19,.19,.045),vL.z*.7+.3*fract(r*7.)):vI.x<1.5?mix(vec3(.50,.30,.03),vec3(.62,.44,.075),vL.z):vI.x<2.5?mix(vec3(.028,.07,.032),vec3(.05,.10,.035),vL.z):mix(vec3(.38,.05,.02),vec3(.5,.13,.03),vL.z);
      if(vI.x<.5&&fract(r*13.)>.72)g=mix(g,vec3(.42,.17,.035),.6); if(vI.x>.5&&vI.x<1.5&&fract(r*11.)>.8)g=mix(g,vec3(.25,.27,.04),.6); alb=g*(.45+.75*v); }
    else { vec2 u=vec2(vU.x*9.,vU.y*vI.y*3.); alb=vec3(.11,.085,.065)*(.5+.8*vn(u*vec2(1.,.6))); ao=.6; }
    vec3 w=vW; vec3 I=irradiance(w,N)*ao; if(vL.x>.5){ I+=street(w,-N)*.4*ao; float th=pow(max(dot(V,uSunDir),0.),3.); I+=uSunCol*th*.9*sunVis(w,vec3(0,1,0))*ao; vec3 I2=mix(uGnd,uAmb,.5)*.18*ao; I+=I2; }
    gl_FragColor=vec4(fogged(alb*I,w),clamp(al,0.,1.)); }`;
  const m = mat(vs, fs, { u: { uT: U_(leafAtlas()) }, p: { side: THREE.DoubleSide, alphaToCoverage: true } });
  const variants = []; for (let k = 0; k < 4; k++) for (let v = 0; v < 3; v++) variants.push([treeGeometry(100 + k * 10 + v, k), k === 2 ? null : treeGeometry(100 + k * 10 + v, k, 1)]);
  const groups = new Map(); for (const t of C.trees) { const key = [t.kind, Math.floor(t.seed * 2.999), Math.floor(t.x / 150), Math.floor(t.z / 150)].join(); (groups.get(key) || groups.set(key, []).get(key)).push(t); }
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const l of groups.values()) for (const lod of [0, 1]) { const t0 = l[0], vg = variants[t0.kind * 3 + Math.floor(t0.seed * 2.999)]; if (lod && !vg[1]) continue; const im = instanced(vg[lod], l.length, m), bb = new THREE.Box3(); l.forEach((t, i) => { const w = t.h * lerp(.92, 1.15, (t.seed * 17) % 1) * (t.kind === 1 ? .82 : 1); M.compose(new THREE.Vector3(t.x, t.y, t.z), q.setFromAxisAngle(up, t.seed * 60), new THREE.Vector3(w, t.h, w)); im.setMatrixAt(i, M); im.geometry.attributes.aI.setXYZW(i, t.kind, t.h, 0, t.seed); bb.expandByPoint(new THREE.Vector3(t.x, 0, t.z)); bb.expandByPoint(new THREE.Vector3(t.x, 14, t.z)); }); im.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); im.boundingSphere.radius += 8; im.frustumCulled = true; im.layers.set(LAYER_SOFT); im.userData.c = im.boundingSphere; if (vg[1]) { im.userData.pair = 1; if (lod) im.userData.near = 95; else im.userData.far = 95; } else im.userData.far = 600; scene.userData.detail.push(im); scene.add(im); }
}

// ---------- wires: screen-space width never drops under a pixel, opacity does instead ----------
function buildWires(C, scene) {
  const P = [], Q = [], S = [], seg = 9, span = (a, b, sag) => { let pr = null; for (let i = 0; i <= seg; i++) { const t = i / seg, p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)]; if (pr) for (const [e, s] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) { P.push(...(e ? p : pr)); Q.push(...(e ? pr : p)); S.push(e ? -s : s); } pr = p; } };
  for (const [a, b] of C.wires) { const L = Math.hypot(a.x - b.x, a.z - b.z); if (L > 60) continue; const nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L; for (const [o, y, s] of [[-.75, 8.75, .55], [0, 8.85, .5], [.75, 8.75, .55], [.1, 6.9, .8], [.18, 6.55, .95]]) span([a.x + nx * o, y, a.z + nz * o], [b.x + nx * o, y, b.z + nz * o], s); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1));
  const m = new THREE.Mesh(g, mat(GLSL_COMMON + `attribute vec3 aQ; attribute float aS; varying vec3 vW; varying float vA; uniform vec2 uRes; void main(){ vec4 a=projectionMatrix*viewMatrix*vec4(position,1.),b=projectionMatrix*viewMatrix*vec4(aQ,1.); vec2 d=normalize((b.xy/max(b.w,.01)-a.xy/max(a.w,.01))*uRes+1e-5); float px=.013*projectionMatrix[1][1]*uRes.y/max(a.w,.1); float w=max(px,1.1); vA=min(px/w,1.)*smoothstep(230.,120.,a.w); a.xy+=vec2(-d.y,d.x)*aS*w/uRes*a.w; vW=position; gl_Position=a; }`, GLSL_FRAG + `varying float vA; void main(){ gl_FragColor=vec4(fogged(vec3(.012)*irradiance(vW,vec3(0,1,0)),vW),vA); }`, { u: { uRes: G.uRes }, p: { transparent: true, depthWrite: false, side: THREE.DoubleSide } }));
  m.frustumCulled = false; m.renderOrder = 5; m.layers.set(LAYER_DETAIL); scene.add(m);
}
G.uR2 = U_(null); G.uTM2 = U_(null); G.uWet = U_(0);
G.uRes = U_(new THREE.Vector2(1280, 720));

// ---------- point lights you can see: lamps, beacons ----------
function buildGlints(C, scene) {
  const P = [], K = [], D = []; for (const g of C.glints) { P.push(g.x, g.y, g.z); K.push(...g.col); D.push(g.size, g.blink); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(D, 2));
  const m = new THREE.Points(g, mat(GLSL_COMMON + `attribute vec3 color; attribute vec2 aD; varying vec3 vC; uniform vec2 uRes; void main(){ vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; float px=aD.x*projectionMatrix[1][1]*uRes.y*.5/max(-v.z,.1); float s=clamp(px,2.6*uPx,90.); float b=aD.y>.5?smoothstep(-.35,.55,sin(uTime*2.1+fract(aD.y)*6.28*.25)):1.; float f=exp(-(-v.z)*uFog*.8); vC=color*mix(.35,1.,uLamp)*b*f*mix(1.,clamp(px*px/(s*s),0.,1.),.72)*2.4; gl_PointSize=s; }`, `precision highp float; varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=max(0.,1.-r); a=a*a*.35+smoothstep(.42,.2,r); gl_FragColor=vec4(vC*a,1.); }`, { u: { uRes: G.uRes }, p: { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } }));
  m.frustumCulled = false; m.renderOrder = 8; scene.add(m);
}

function buildRoofs(C, scene) {
  const M = new Mesher();
  for (const r of C.roofs) { const [a, b, c, d] = r.q, y = r.y, t = y + r.h, mid = (p, q, k = .5) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)], e0 = mid(a, d), e1 = mid(b, c), hp = r.hip, g0 = mid(e0, e1, hp), g1 = mid(e0, e1, 1 - hp), W = Math.hypot(a[0] - b[0], a[1] - b[1]), S = Math.hypot(Math.hypot(a[0] - d[0], a[1] - d[1]) / 2, r.h), v = (p, yy) => [p[0], yy, p[1]];
    M.use(0, r.metal ? 3 : 1);
    M.quad(v(b, y), v(a, y), v(g0, t), v(g1, t), r.col, [[W, 0], [0, 0], [hp * W, S], [(1 - hp) * W, S]]); M.quad(v(d, y), v(c, y), v(g1, t), v(g0, t), r.col, [[0, 0], [W, 0], [(1 - hp) * W, S], [hp * W, S]]);
    if (hp) { const D = Math.hypot(a[0] - d[0], a[1] - d[1]); M.tri(v(a, y), v(d, y), v(g0, t), r.col, null, null, null, [0, 0], [D, 0], [D / 2, S]); M.tri(v(c, y), v(b, y), v(g1, t), r.col, null, null, null, [0, 0], [D, 0], [D / 2, S]); }
    else { M.use(); M.tri(v(a, y), v(d, y), v(e0, t), r.wall); M.tri(v(c, y), v(b, y), v(e1, t), r.wall); }
    M.use(); M.quad(v(a, y), v(b, y), v(c, y), v(d, y), r.wall.map(k => k * .6)); if (!r.metal) M.cyl(v(g0, t + .03), v(g1, t + .03), .13, .13, r.col.map(k => k * .8), 5); }
  const m = new THREE.Mesh(M.geo(), scene.userData.solid); scene.add(m);
}
function buildCyls(C, scene) { const M = new Mesher(); for (const c of C.cyls) { M.use(0, c.kind ? 3 : 0); M.cyl([c.x, c.y0, c.z], [c.x, c.y1, c.z], c.r0, c.r1, c.col, c.r0 > .6 ? 14 : 6); } const m = new THREE.Mesh(M.geo(), scene.userData.solid); m.layers.set(LAYER_DETAIL); scene.add(m); }

function buildLanterns(C, scene) {
  const M = new Mesher(), r = [1, .10, .028]; M.use(1, 8).lathe(0, 0, [[.09, -.27], [.165, -.19], [.195, -.07], [.195, .07], [.165, .19], [.09, .27]], r, 9); M.use().lathe(0, 0, [[.001, -.3], [.09, -.29], [.09, -.26]], hex(0x15110f), 6).lathe(0, 0, [[.09, .26], [.09, .3], [.001, .31]], hex(0x15110f), 6);
  const cells = new Map(); for (const l of C.lanterns) { const k = Math.floor(l.x / 130) + ',' + Math.floor(l.z / 130); (cells.get(k) || cells.set(k, []).get(k)).push(l); } const g = M.geo(), m = new THREE.Matrix4();
  for (const L of cells.values()) { const im = instanced(g, L.length, scene.userData.solidI), bb = new THREE.Box3(); L.forEach((l, i) => { im.setMatrixAt(i, m.makeScale(l.s, l.s, l.s).setPosition(l.x, l.y, l.z)); bb.expandByPoint(new THREE.Vector3(l.x, l.y, l.z)); }); im.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); im.boundingSphere.radius += 1; im.frustumCulled = true; im.layers.set(LAYER_SOFT); im.userData.c = im.boundingSphere; im.userData.far = 210; scene.userData.detail.push(im); scene.add(im); }
}
function buildPlants(C, scene) { // potted plants on doorsteps
  const M = new Mesher(), rnd = makeRng(9); const g = hex(0x4d6a2c); for (let i = 0; i < 22; i++) { const a = rnd() * TAU, L = rnd.range(.45, 1), up = rnd.range(.45, 1.1), w = rnd.range(.05, .09), c = Math.cos(a), s = Math.sin(a), k = rnd.range(.55, 1.25), m = [c * L * .32, up * .62, s * L * .32], e = [c * L * .62, up * .62 + rnd.range(-.12, .2), s * L * .62]; const P = (p, o) => [p[0] - s * o, p[1], p[2] + c * o]; M.quad(P([0, 0, 0], -w * .3), P([0, 0, 0], w * .3), P(m, w), P(m, -w), g.map(v => v * k)); M.tri(P(m, -w), P(m, w), e, g.map(v => v * k * 1.25)); }
  M.lathe(0, 0, [[.16, -.36], [.22, -.02], [.24, 0], [.2, .01], [.001, -.02]], hex(0x7c4a34), 9);
  const im = instanced(M.geo(), C.plants.length, scene.userData.solidI), m = new THREE.Matrix4(), q = new THREE.Quaternion(), u = new THREE.Vector3(0, 1, 0); C.plants.forEach((p, i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(u, p.a), new THREE.Vector3(1, 1, 1).multiplyScalar(p.s)))); im.layers.set(LAYER_DETAIL); cells(im, scene, 110, 90);
}
function buildPoles(C, scene) {
  const steel = hex(0x4d5256), conc = hex(0x8f8c86), kinds = { lamp: new Mesher(), park: new Mesher(), utility: new Mesher() };
  { const M = kinds.lamp; M.use(0, 3); M.cyl([0, 0, 0], [0, .9, 0], .13, .11, steel, 8); M.cyl([0, .9, 0], [0, 7.4, 0], .085, .06, steel, 8); let p = [0, 7.4, 0]; for (let i = 1; i <= 6; i++) { const a = i / 6 * 1.45, q = [Math.sin(a) * 1.9, 7.4 + (1 - Math.cos(a)) * -.2 + Math.sin(a) * .9, 0]; M.cyl(p, q, .055, .05, steel, 6); p = q; } M.box(p[0] + .35, p[1] - .1, 0, .95, .11, .3, steel); M.use(5, 0).box(p[0] + .35, p[1] - .125, 0, .8, .025, .22, [1, .74, .45]); M.use(0, 3).box(0, 3.3, .28, .03, 1.5, .42, hex(0xa83226)); }
  { const M = kinds.park; M.use(0, 3).cyl([0, 0, 0], [0, 3.3, 0], .06, .045, steel, 8); M.use(3.2, 0).lathe(0, 0, [[.001, 3.3], [.16, 3.34], [.2, 3.5], [.16, 3.66], [.001, 3.7]], [1, .74, .45], 10); M.use(0, 3).lathe(0, 0, [[.27, 3.68], [.05, 3.8], [.001, 3.82]], steel, 10); }
  { const M = kinds.utility; M.use().cyl([0, 0, 0], [0, 9.3, 0], .16, .11, conc, 8); for (let y = 2.4; y < 8; y += .55) M.box(0, y, 0, .5, .03, .03, steel); M.box(0, 8.45, 0, .09, .09, 1.8, steel).box(0, 7.55, 0, .08, .08, 1.3, steel); for (const z of [-.75, 0, .75]) M.cyl([0, 8.54, z], [0, 8.76, z], .05, .035, hex(0xd8d6cf), 6); M.use(0, 3).cyl([.42, 6.9, 0], [.42, 7.9, 0], .27, .27, hex(0x9a9d9c), 10); M.use().box(.2, 7.2, 0, .3, .06, .06, steel).box(.55, 5.5, 0, 1.1, .05, .05, steel); M.use(4.5, 0).box(1.05, 5.42, 0, .42, .06, .14, [.92, .95, 1]); for (let k = 0; k < 8; k++) M.use().cyl([0, 1 + k * .16, 0], [0, 1.16 + k * .16, 0], .17, .17, hex(k % 2 ? 0x1c1c1c : 0xb8901c), 10, false); }
  const mt = scene.userData.solidI, Mx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const k in kinds) { const l = C.poles.filter(p => p.kind === k), im = instanced(kinds[k].geo(), l.length, mt); l.forEach((p, i) => { const a = -Math.atan2(p.dz, p.dx); Mx.compose(new THREE.Vector3(p.x, .1, p.z), q.setFromAxisAngle(up, a), new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, Mx); const o = { lamp: [2.2, 8.15], park: [0, 3.5], utility: [1.05, 5.35] }[k], L = Math.hypot(p.dx, p.dz) || 1; C.glints.push({ x: p.x + p.dx / L * o[0], y: o[1] + (k === 'lamp' ? .0 : .1), z: p.z + p.dz / L * o[0], col: k === 'utility' ? [.8, .88, 1] : [1, .7, .4], size: k === 'utility' ? .55 : .85, blink: 0 }); }); im.layers.set(LAYER_SOFT); cells(im, scene, 170, 420); }
}
// Break a static instance set into map cells so off-screen and distant ones are skipped.
function cells(im, scene, size, far) {
  const by = new Map(), M = new THREE.Matrix4(), P = new THREE.Vector3(); for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, M); P.setFromMatrixPosition(M); const k = Math.floor(P.x / size) + ',' + Math.floor(P.z / size); (by.get(k) || by.set(k, []).get(k)).push(i); }
  for (const L of by.values()) { const c = instanced(im.geometry, L.length, im.material), bb = new THREE.Box3(); L.forEach((i, j) => { im.getMatrixAt(i, M); c.setMatrixAt(j, M); bb.expandByPoint(P.setFromMatrixPosition(M)); for (let k = 0; k < 4; k++) c.geometry.attributes.aI.array[j * 4 + k] = im.geometry.attributes.aI.array[i * 4 + k]; }); c.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); c.boundingSphere.radius += 11; c.frustumCulled = true; c.layers.mask = im.layers.mask; c.userData.c = c.boundingSphere; c.userData.far = far; scene.userData.detail.push(c); scene.add(c); }
}
