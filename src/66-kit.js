// Upgrades you can see. Each level bolts more onto the drone; the whole kit is rebuilt when one is bought.
function droneKit(scene, drone) {
  const gold = hex(0xd8a032), carbon = hex(0x25272b), metal = hex(0x9aa0a5), red = hex(0xc92419), cream = hex(0xefe2c6), foil = hex(0xb9bec2), HUB = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [i * .98, j * .86, i, j]);
  const bodyMesh = new THREE.Mesh(new THREE.BufferGeometry(), scene.userData.solid), boxMesh = new THREE.Mesh(new THREE.BufferGeometry(), scene.userData.solid); drone.body.add(bodyMesh); drone.box.add(boxMesh);
  return up => {
    const M = new Mesher(), K = new Mesher(), L = k => up[k] || 0;
    // motors: brass bells, a brass band on each duct, then two thrusters at the back
    if (L('motors') > 0) for (const [x, z] of HUB) M.use(0, 3).lathe(x, z, [[.001, .075], [.05, .078], [.085, .092], [.108, .118], [.116, .15], [.116, .2], [.106, .222], [.001, .226]], gold, 32).lathe(x, z, [[.05, .37], [.05, .392], [.04, .408], [.022, .417], [.001, .42]], gold, 24);
    if (L('motors') > 1) for (const [x, z] of HUB) M.use(0, 3).lathe(x, z, [[.566, .335], [.592, .34], [.592, .372], [.566, .38]], gold, 44);
    if (L('motors') > 2) for (const s of [-1, 1]) { M.use(0, 3).cyl([s * .25, .27, .5], [s * .25, .27, .86], .1, .085, carbon, 16).cyl([s * .25, .27, .84], [s * .25, .27, .9], .105, .11, gold, 16); M.use(5, 5).cyl([s * .25, .27, .9], [s * .25, .27, .908], .078, .078, [1, .42, .12], 14); }
    // battery: cells strapped along the flanks
    { const at = [[.5, .03], [.5, .185], [.625, .108]]; for (let i = 0; i < L('battery'); i++) for (const s of [-1, 1]) { const [x, y] = at[i]; M.use(0, 3).cyl([s * x, y, -.27], [s * x, y, .27], .072, .072, carbon, 14).cyl([s * x, y, .27], [s * x, y, .3], .04, .04, metal, 10).cyl([s * x, y, -.3], [s * x, y, -.27], .04, .04, metal, 10); M.use(2.6, 5).cyl([s * x, y, .1], [s * x, y, .15], .0745, .0745, [.25, 1, .45], 14, false).cyl([s * x, y, -.15], [s * x, y, -.1], .0745, .0745, [.25, 1, .45], 14, false); } }
    // gyros: tail fins, canards, then a spinning-top housing on the nose
    if (L('gyros') > 0) for (const s of [-1, 1]) M.use(0, 3).at(s * .34, .33, .5, 0, 0, -s * .3).extrude([[-.2, 0], [.16, 0], [.24, .3], [.1, .3]], -.014, .014, red).pop();
    if (L('gyros') > 1) for (const s of [-1, 1]) { M.use(0, 3).at(s * .4, .14, -.5, s * .28).box(s * .17, 0, 0, .36, .022, .17, cream).box(s * .35, -.02, 0, .02, .07, .19, red).pop(); }
    if (L('gyros') > 2) { M.use(0, 3).lathe(0, -.3, [[.001, .33], [.16, .34], [.16, .37], [.13, .385], [.001, .39]], carbon, 28).lathe(0, -.3, [[.001, .39], [.06, .4], [.09, .44], [.06, .48], [.001, .49]], gold, 22); M.use(3.2, 5).lathe(0, -.3, [[.112, .388], [.128, .398], [.128, .404], [.112, .404]], [.3, .75, 1], 28); }
    // frame: front bumper, side rails, then a rail right round
    const pipe = (pts, r, c) => { M.use(0, 3); for (let i = 0; i < pts.length - 1; i++) M.cyl(pts[i], pts[i + 1], r, r, c, 12, false); }, arc = ([x, z, i, j], a0, a1, n = 33) => { const m = Math.atan2(j, i); return Array.from({ length: n }, (_, k) => { const t = m + lerp(a0, a1, k / (n - 1)); return [x + Math.cos(t) * .69, .3, z + Math.sin(t) * .69]; }); }, stay = ([x, z, i, j], a) => { const t = Math.atan2(j, i) + a; M.use(0, 3).cyl([x + Math.cos(t) * .56, .3, z + Math.sin(t) * .56], [x + Math.cos(t) * .69, .3, z + Math.sin(t) * .69], .018, .018, metal, 7); }, pad = h => { const [x, z, i, j] = h, m = Math.atan2(j, i); for (const a of [-.55, 0, .55]) pipe(arc([x, z, i, j], a - .17, a + .17, 9), .031, red); };
    if (L('frame') > 0) { pipe([[-.42, -.02, -.66], [-.34, 0, -.86], [.34, 0, -.86], [.42, -.02, -.66]], .024, carbon); pipe([[-.2, 0, -.86], [.2, 0, -.86]], .036, red); for (const s of [-1, 1]) M.use(0, 3).cyl([s * .2, 0, -.6], [s * .2, 0, -.86], .02, .02, metal, 7); }
    if (L('frame') > 1) for (const h of HUB) { pipe(arc(h, -.95, .95), .018, carbon); pad(h); stay(h, -.7); stay(h, 0); stay(h, .7); }
    if (L('frame') > 2) { const e = HUB.map(h => arc(h, -.95, .95)); const near = (a, b) => { let m = 1e9, r = null; for (const p of [a[0], a.at(-1)]) for (const q of [b[0], b.at(-1)]) { const d = Math.hypot(p[0] - q[0], p[2] - q[2]); if (d < m) { m = d; r = [p, q]; } } return r; }; for (let i = 0; i < 4; i++) pipe(near(e[i], e[(i + 1) % 4]), .018, carbon); }
    // winch: a drum under the belly, a second drum, then guide lamps
    for (let i = 0; i < Math.min(2, L('winch')); i++) { const z = i ? .3 : -.24; M.use(0, 3).cyl([-.2, -.19, z], [.2, -.19, z], .06, .06, gold, 14).cyl([-.23, -.19, z], [-.2, -.19, z], .1, .1, carbon, 16).cyl([.2, -.19, z], [.23, -.19, z], .1, .1, carbon, 16); }
    if (L('winch') > 2) for (const [x, z] of [[-.36, -.5], [.36, -.5], [-.36, .54], [.36, .54]]) { M.use(0, 3).lathe(x, z, [[.001, -.18], [.05, -.17], [.06, -.12], [.04, -.09]], carbon, 12); M.use(4, 5).lathe(x, z, [[.001, -.186], [.036, -.182], [.036, -.176]], [.4, 1, .6], 12); }
    // net launcher: a barrel under the nose for each net it carries
    for (let i = 0; i < L('net'); i++) { const x = [[0], [-.12, .12], [-.2, 0, .2]][L('net') - 1][i]; M.use(0, 3).cyl([x, -.13, -.42], [x, -.1, -.84], .07, .085, carbon, 16).cyl([x, -.1, -.8], [x, -.099, -.86], .095, .098, gold, 16).cyl([x, -.02, -.5], [x, -.1, -.5], .025, .025, metal, 8); M.use(.6, 3).cyl([x, -.099, -.861], [x, -.099, -.866], .07, .07, cream, 14); }
    // hot box: foil corners, a heated tray, then glowing coils along the lid
    if (L('hot') > 0) for (const i of [-1, 1]) for (const j of [-1, 1]) K.use(0, 3).box(i * .405, -.004, j * .438, .08, .165, .014, foil).box(i * .438, -.004, j * .405, .014, .165, .08, foil);
    if (L('hot') > 1) { K.use(0, 3).box(0, -.055, 0, .95, .05, .95, carbon); for (const s of [-1, 1]) K.use(2.4, 5).box(0, -.038, s * .476, .8, .016, .006, [1, .36, .08]).box(s * .476, -.038, 0, .006, .016, .8, [1, .36, .08]); }
    if (L('hot') > 2) for (const s of [-1, 1]) for (const o of [.3, .37]) K.use(3, 5).box(s * o, .156, 0, .022, .014, .74, [1, .3, .06]);
    for (const [m, g] of [[bodyMesh, M], [boxMesh, K]]) { m.geometry.dispose(); m.visible = g.p.length > 0; if (m.visible) m.geometry = g.geo(); }
  };
}
