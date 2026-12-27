// Sharing a shift: a picture drawn on a canvas (your last delivery, the logo and the result), then the phone's share sheet or a small panel.
const SHARE_URL = 'https://camriera.github.io/fly-pie/';
class Share {
  constructor(gl, $) {
    this.gl = gl; this.$ = $; this.shot = document.createElement('canvas'); this.has = false; this.due = 0; this.art = {};
    for (const [k, w] of [['ly', 76], ['le', 72]]) { const i = this.art[k] = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 4}" height="400" viewBox="0 0 ${w} 100">${$(k).innerHTML}</svg>`); }
    $('share').onclick = () => this.open(); $('shx').onclick = () => this.close(); $('sharev').onclick = e => { if (e.target === $('sharev')) this.close(); }; $('sharev').onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); this.close(); } };
    $('shcopy').onclick = async () => { const t = $('shtext'); let ok = false; try { await navigator.clipboard.writeText(t.value); ok = true; } catch { t.focus(); t.select(); try { ok = document.execCommand('copy'); } catch { } } $('shmsg').textContent = ok ? 'Copied.' : 'The text is selected. Copy it with your keyboard.'; };
  }
  start() { this.has = false; this.due = 0; }
  soon() { this.due = performance.now() + 450; } // after the confetti opens
  photo() { // must run straight after a frame is drawn, while the picture is still in the canvas
    this.due = 0; const g = this.gl, tall = innerHeight > innerWidth, W = tall ? 1080 : 1200, H = tall ? 1350 : 630, c = this.shot; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } // the crop puts the drone clear of the text: on the right when wide, in the middle when tall
    const s = Math.min(g.width / W, g.height / H) / (tall ? 1 : 1.4), w = W * s, h = H * s; c.getContext('2d').drawImage(g, clamp(g.width * .5 - w * (tall ? .5 : .7), 0, g.width - w), clamp(g.height * .68 - h * .52, 0, g.height - h), w, h, 0, 0, W, H); this.has = true;
  }
  word(x, X, Y, s) { // the logo on one line. X, Y is the left end of the baseline and s the letter size
    x.font = `${s}px DelaS`; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; const run = (dy, flat) => { let u = X; for (const [t, k, w] of [['Fl', 'ly', .76], ['Pi', 'le', .72]]) { x.fillStyle = flat ? LOGO.red : LOGO.cream; x.fillText(t, u, Y + dy); u += x.measureText(t).width + s * .02; if (!flat) { x.save(); x.shadowColor = LOGO.red; x.shadowOffsetY = s * .035; x.drawImage(this.art[k], u, Y - s * .7, s * w, s); x.restore(); } u += s * (w + .24); } }; run(s * .035, true); run(0, false);
  }
  card(d) {
    const p = this.shot, W = p.width, H = p.height, c = document.createElement('canvas'), x = c.getContext('2d'), m = W * .05; c.width = W; c.height = H; x.drawImage(p, 0, 0); x.globalCompositeOperation = 'screen'; x.globalAlpha = .6; x.drawImage(p, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; // brighter, dusk is dim at postcard size
    const tall = H > W, shade = (g, l) => { for (const [k, a] of l) g.addColorStop(k, `rgba(20,13,18,${a})`); x.fillStyle = g; x.fillRect(0, 0, W, H); }; if (tall) shade(x.createLinearGradient(0, 0, 0, H), [[0, .6], [.25, 0], [.62, 0], [.8, .8], [1, .92]]); else shade(x.createLinearGradient(0, 0, W, 0), [[0, .86], [.3, .7], [.58, 0]]); this.word(x, m, m + 92, 118);
    if (d) { const fit = (t, f, s) => { do x.font = f.replace('#', s); while (x.measureText(t).width > (tall ? W - m * 2 : W * .5) && (s -= 2) > 20); }; x.textAlign = 'left'; x.fillStyle = LOGO.cheese; fit(d.head, '#px DelaS', 46); x.fillText(d.head, m, H - m - 168); x.fillStyle = LOGO.cream; fit(d.big, '#px DelaS', 104); x.fillText(d.big, m, H - m - 62); fit(d.line, '700 #px ZenS', 32); x.fillText(d.line, m, H - m); } return c;
  }
  // the picture is made as soon as the results open: phones only allow the share sheet straight after a tap
  ready(d) { this.d = d; this.blob = null; const n = this.n = (this.n || 0) + 1; if (this.has) this.card(d).toBlob(b => { if (n === this.n) this.blob = b; }, 'image/jpeg', .88); }
  async open() {
    const d = this.d, f = this.blob && new File([this.blob], 'fly-pie.jpg', { type: 'image/jpeg' }); if (matchMedia('(pointer: coarse)').matches && navigator.share) { const o = { title: 'Fly Pie', text: d.text, url: SHARE_URL }; let full = o; try { if (f && navigator.canShare?.({ ...o, files: [f] })) full = { ...o, files: [f] }; await navigator.share(full); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const $ = this.$, all = d.text + ' ' + SHARE_URL; if (this.src) URL.revokeObjectURL(this.src); this.src = this.blob ? URL.createObjectURL(this.blob) : ''; $('shimg').hidden = $('shsave').hidden = !this.src; if (this.src) { $('shimg').src = $('shsave').href = this.src; } $('shtext').value = all; $('shmsg').textContent = ''; $('shtw').href = 'https://x.com/intent/post?text=' + encodeURIComponent(all); $('shbs').href = 'https://bsky.app/intent/compose?text=' + encodeURIComponent(all); $('sharev').hidden = false; $('shcopy').focus();
  }
  close() { this.$('sharev').hidden = true; this.$('share').focus(); }
}
