// Tiny modelling kit: accumulates triangles with colour and material data into one geometry.
class Mesher {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.uv = []; this.mtx = new THREE.Matrix4(); this.stack = []; this.mat = [0, 0, 0, 0]; }
  push(m) { this.stack.push(this.mtx.clone()); if (m) this.mtx.multiply(m); return this; }
  pop() { this.mtx = this.stack.pop(); return this; }
  at(x, y, z, ry = 0, rx = 0, rz = 0, s = 1) { return this.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s))); }
  use(e = 0, k = 0, a = 0, b = 0) { this.mat = [e, k, a, b]; return this; }
  v(p, n, c, u) { const P = new THREE.Vector3(...p).applyMatrix4(this.mtx), N = new THREE.Vector3(...n).transformDirection(this.mtx); this.p.push(P.x, P.y, P.z); this.n.push(N.x, N.y, N.z); this.c.push(...c); this.m.push(...this.mat); this.uv.push(u ? u[0] : 0, u ? u[1] : 0); }
  tri(a, b, c, col, na, nb, nc, ua, ub, uc) { if (!na) { const x = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize(); na = nb = nc = [x.x, x.y, x.z]; } this.v(a, na, col, ua); this.v(b, nb || na, col, ub); this.v(c, nc || na, col, uc); return this; }
  quad(a, b, c, d, col, uv) { uv = uv || [[0, 0], [1, 0], [1, 1], [0, 1]]; this.tri(a, b, c, col, null, null, null, uv[0], uv[1], uv[2]); this.tri(a, c, d, col, null, null, null, uv[0], uv[2], uv[3]); }
  box(x, y, z, w, h, d, col, taper = 1, taperZ = taper) { // centred on x,z; y is the base
    const a = w / 2, e = d / 2, b = a * taper, f = e * taperZ, B = [[x - a, y, z + e], [x + a, y, z + e], [x + a, y, z - e], [x - a, y, z - e]], T = [[x - b, y + h, z + f], [x + b, y + h, z + f], [x + b, y + h, z - f], [x - b, y + h, z - f]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, L = i % 2 ? d : w; this.quad(B[i], B[j], T[j], T[i], col, [[0, 0], [L, 0], [L, h], [0, h]]); }
    this.quad(T[0], T[1], T[2], T[3], col); this.quad(B[3], B[2], B[1], B[0], col); return this;
  }
  // box with rounded vertical corners and a soft top edge
  round(x, y, z, w, h, d, r, col, seg = 5, bev = r * .5) {
    const ring = (ins, yy) => { const o = []; for (let k = 0; k < 4; k++) for (let i = 0; i <= seg; i++) { const a = (k + i / seg) * Math.PI / 2, sx = [1, -1, -1, 1][k], sz = [1, 1, -1, -1][k]; o.push([x + sx * (w / 2 - r) + Math.cos(a) * (r - ins), yy, z + sz * (d / 2 - r) + Math.sin(a) * (r - ins), Math.cos(a), Math.sin(a)]); } return o; };
    const L = [[bev, y, -1], [bev * .3, y + bev * .3, -.7], [0, y + bev, 0], [0, y + h - bev, 0], [bev * .3, y + h - bev * .3, .7], [bev, y + h, 1]], R = L.map(l => ring(l[0], l[1])), N = R[0].length;
    const nn = (q, t) => { const s = Math.sqrt(1 - Math.min(1, t * t)); return [q[3] * s, t, q[4] * s]; };
    for (let l = 0; l < 5; l++) for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = R[l][i], b = R[l][j], c = R[l + 1][j], e = R[l + 1][i], ta = L[l][2], tb = L[l + 1][2]; const P = q => q.slice(0, 3); this.tri(P(a), P(c), P(b), col, nn(a, ta), nn(c, tb), nn(b, ta), [i / N, l / 5], [j / N, (l + 1) / 5], [j / N, l / 5]); this.tri(P(a), P(e), P(c), col, nn(a, ta), nn(e, tb), nn(c, tb)); }
    for (const [R1, up] of [[R[5], 1], [R[0], -1]]) { const cy = R1[0][1]; for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = R1[i].slice(0, 3), b = R1[j].slice(0, 3), c = [x, cy, z]; const f = q => [(q[0] - x) / w + .5, (q[2] - z) / d + .5]; up > 0 ? this.tri(c, b, a, col, [0, 1, 0], [0, 1, 0], [0, 1, 0], [.5, .5], f(b), f(a)) : this.tri(c, a, b, col, [0, -1, 0], [0, -1, 0], [0, -1, 0]); } }
    return this;
  }
  // tube between two points
  cyl(a, b, r0, r1, col, n = 8, cap = true) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize(), s = Math.abs(d.y) > .95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), u = new THREE.Vector3().crossVectors(d, s).normalize(), w = new THREE.Vector3().crossVectors(d, u);
    const P = (O, r, t) => { const c = Math.cos(t), q = Math.sin(t), k = u.clone().multiplyScalar(c).addScaledVector(w, q); return [O.clone().addScaledVector(k, r).toArray(), k.toArray()]; };
    for (let i = 0; i < n; i++) { const t0 = i / n * TAU, t1 = (i + 1) / n * TAU, [p0, n0] = P(A, r0, t0), [p1, n1] = P(A, r0, t1), [p2, n2] = P(B, r1, t1), [p3, n3] = P(B, r1, t0); this.tri(p0, p1, p2, col, n0, n1, n2, [i / n, 0], [(i + 1) / n, 0], [(i + 1) / n, 1]); this.tri(p0, p2, p3, col, n0, n2, n3, [i / n, 0], [(i + 1) / n, 1], [i / n, 1]); if (cap) { if (r1 > .001) this.tri(B.toArray(), p3, p2, col); if (r0 > .001) this.tri(A.toArray(), p1, p0, col); } }
    return this;
  }
  beam(a, b, t, col) { // square strut
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize(), s = Math.abs(d.y) > .95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), u = new THREE.Vector3().crossVectors(d, s).normalize().multiplyScalar(t / 2), w = new THREE.Vector3().crossVectors(d, u).normalize().multiplyScalar(t / 2);
    const f = (O, i, j) => O.clone().addScaledVector(u, i).addScaledVector(w, j).toArray(), k = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const p = k[i], q = k[(i + 1) % 4]; this.quad(f(A, ...p), f(A, ...q), f(B, ...q), f(B, ...p), col); } return this;
  }
  lathe(x, z, prof, col, n = 16) { // [[r,y],...]
    for (let l = 0; l + 1 < prof.length; l++) { const [r0, y0] = prof[l], [r1, y1] = prof[l + 1], dl = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / dl, ny = -(r1 - r0) / dl; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), A = [x + r0 * ca, y0, z + r0 * sa], B = [x + r0 * cb, y0, z + r0 * sb], C = [x + r1 * cb, y1, z + r1 * sb], D = [x + r1 * ca, y1, z + r1 * sa], na = [ca * nr, ny, sa * nr], nb = [cb * nr, ny, sb * nr]; this.tri(A, C, B, col, na, nb, nb); this.tri(A, D, C, col, na, na, nb); } } return this;
  }
  // smooth-shaded surface over a grid of points; normals point away from `mid`, a point or a function of the grid point
  skin(g, col, mid, wrap = false) {
    const R = g.length, C = g[0].length, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], N = g.map((r, i) => r.map((p, j) => { const a = sub(g[Math.min(R - 1, i + 1)][j], g[Math.max(0, i - 1)][j]), b = sub(r[wrap ? (j + 1) % C : Math.min(C - 1, j + 1)], r[wrap ? (j + C - 1) % C : Math.max(0, j - 1)]); let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const o = sub(p, typeof mid === 'function' ? mid(p) : mid), l = Math.hypot(...n) || 1, s = (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0 ? -1 : 1) / l; return l < 1e-9 ? [0, 1, 0] : n.map(v => v * s); }));
    const T = (a, b, c, na, nb, nc) => { const u = sub(b, a), v = sub(c, a), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (Math.hypot(...f) < 1e-9) return; f[0] * (na[0] + nb[0] + nc[0]) + f[1] * (na[1] + nb[1] + nc[1]) + f[2] * (na[2] + nb[2] + nc[2]) < 0 ? this.tri(a, c, b, col, na, nc, nb) : this.tri(a, b, c, col, na, nb, nc); };
    for (let i = 0; i + 1 < R; i++) for (let j = 0; j < (wrap ? C : C - 1); j++) { const k = (j + 1) % C; T(g[i][j], g[i][k], g[i + 1][k], N[i][j], N[i][k], N[i + 1][k]); T(g[i][j], g[i + 1][k], g[i + 1][j], N[i][j], N[i + 1][k], N[i + 1][j]); } return this;
  }
  loft(rings, col, n = 10, pw = 2.3) { // [[y, rx, rz, cx, cz],...] stacked rounded sections
    const e = 2 / pw, f = v => Math.sign(v) * Math.abs(v) ** e; return this.skin(rings.map(([y, rx, rz, cx = 0, cz = 0]) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return [cx + f(Math.cos(a)) * rx, y, cz + f(Math.sin(a)) * rz]; })), col, p => { const l = rings.reduce((q, r) => Math.abs(r[0] - p[1]) < Math.abs(q[0] - p[1]) ? r : q); return [l[3] || 0, p[1], l[4] || 0]; }, true);
  }
  // profile in (z,y), extruded along x with an inset on both sides
  extrude(prof, x0, x1, col, inset) { const n = prof.length, L = prof.map(p => [x0 + (inset ? inset(p) : 0), p[1], p[0]]), R = prof.map(p => [x1 - (inset ? inset(p) : 0), p[1], p[0]]); for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(L[i], L[j], R[j], R[i], col); } const tris = THREE.ShapeUtils.triangulateShape(prof.map(p => new THREE.Vector2(p[0], p[1])), []); for (const [a, b, c] of tris) { this.tri(L[a], L[c], L[b], col); this.tri(R[a], R[b], R[c], col); } return this; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(this.m, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); return g; }
}
// Instanced copy of a mesher geometry with four spare numbers per instance.
function instanced(geo, count, material) {
  const m = new THREE.InstancedMesh(geo.clone(), material, count); m.geometry.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4)); m.frustumCulled = false; return m;
}
