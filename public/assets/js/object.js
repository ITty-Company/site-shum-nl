// SHUM — процедурные «Шары SHUM»: фольгированные буквы-шары из глифов Dela Gothic One + клубный сабвуфер + конфетти.
// Всё строится кодом: контур глифа → триангуляция → подразбиение → «надув» в шейдере (высота = f(расстояние до шва)).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLYPHS } from './glyphs.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const U = 1 / 750;          // 750 ед. шрифта = 1 м сцены (высота буквы)
const PUFF_R = 125, PUFF_H = 0.16; // радиус «подушки» (ед. шрифта) и высота надува (м)
export const COLORS = { gold: 0xffd23f, violet: 0x7b2cff, ice: 0x9bd6ff, pink: 0xff4fa8, fire: 0xff7a1a, night: 0x0d0714 };

export function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- контуры глифа (TrueType quad, неявные on-curve точки; несколько контуров, дырки) ----------
function resample(raw, step = 16) {
  const seg = [], P = raw.length; let L = 0;
  for (let i = 0; i < P; i++) { const a = raw[i], b = raw[(i + 1) % P]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push(d); L += d; }
  const n = Math.max(24, Math.round(L / step)), out = []; let si = 0, acc = 0;
  for (let k = 0; k < n; k++) { const target = k * L / n; while (acc + seg[si] < target) { acc += seg[si]; si = (si + 1) % P; }
    const t = (target - acc) / (seg[si] || 1), a = raw[si], b = raw[(si + 1) % P]; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  return out;
}
const area = c => { let s = 0; for (let i = 0; i < c.length; i++) { const a = c[i], b = c[(i + 1) % c.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
function inside(pt, c) { let r = false; for (let i = 0, j = c.length - 1; i < c.length; j = i++) { const a = c[i], b = c[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) r = !r; } return r; }
function glyphContours(ch) {
  const list = []; let raw = null, cur = null;
  const q = (a, c, b, n) => { for (let k = 1; k <= n; k++) { const t = k / n, it = 1 - t; raw.push([it * it * a[0] + 2 * it * t * c[0] + t * t * b[0], it * it * a[1] + 2 * it * t * c[1] + t * t * b[1]]); } };
  const close = () => { if (raw && raw.length > 2) { const f = raw[0], l = raw[raw.length - 1]; if (Math.hypot(f[0] - l[0], f[1] - l[1]) < 1) raw.pop(); list.push(resample(raw)); } raw = null; };
  for (const c of GLYPHS[ch].cmds) {
    const op = c[0];
    if (op === 'moveTo') { close(); raw = []; cur = c[1]; raw.push(cur.slice()); }
    else if (op === 'lineTo') { cur = c[1]; raw.push(cur.slice()); }
    else if (op === 'qCurveTo') { const ps = c.slice(1);
      for (let k = 0; k < ps.length - 1; k++) { const end = k === ps.length - 2 ? ps[k + 1] : [(ps[k][0] + ps[k + 1][0]) / 2, (ps[k][1] + ps[k + 1][1]) / 2]; q(cur, ps[k], end, 10); cur = end; } }
    else if (op === 'closePath' || op === 'endPath') close();
  }
  close();
  // куски: внешний контур CCW + его дырки CW
  const ar = list.map(area), holes = list.filter((c, i) => ar[i] > 0), outers = list.filter((c, i) => ar[i] < 0).map(c => c.reverse());
  if (!outers.length) { list.forEach(c => { if (area(c) < 0) c.reverse(); }); return list.map(c => ({ outer: c, holes: [] })); }
  const pieces = outers.map(o => ({ outer: o, holes: [] }));
  for (const h of holes) { let best = null; for (const P of pieces) if (inside(h[0], P.outer) && (!best || Math.abs(area(P.outer)) < Math.abs(area(best.outer)))) best = P;
    if (best) best.holes.push(h.reverse()); else pieces.push({ outer: h.slice(), holes: [] }); }
  return pieces;
}

// ---------- геометрия одной стороны шара (кусок с дырками) ----------
function puffGeometry(piece, side, levels) {
  const rings = [piece.outer, ...piece.holes];
  let tris = THREE.ShapeUtils.triangulateShape(piece.outer.map(p => new THREE.Vector2(p[0], p[1])), piece.holes.map(h => h.map(p => new THREE.Vector2(p[0], p[1]))));
  const verts = [], ringOf = [];
  rings.forEach((r, ri) => r.forEach((p, k) => { verts.push([p[0], p[1]]); ringOf.push([ri, k]); }));
  const N = verts.length;
  for (let l = 0; l < levels; l++) {
    const cache = new Map(), next = [];
    const mid = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; let m = cache.get(k); if (m === undefined) { m = verts.length; verts.push([(verts[a][0] + verts[b][0]) / 2, (verts[a][1] + verts[b][1]) / 2]); cache.set(k, m); } return m; };
    for (const [a, b, c] of tris) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); next.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]); }
    tris = next;
  }
  const segs = []; rings.forEach(r => { for (let s = 0; s < r.length; s++) segs.push([r[s], r[(s + 1) % r.length]]); });
  const nv = verts.length, pos = new Float32Array(nv * 3), pf = new Float32Array(nv * 4), uv = new Float32Array(nv * 2);
  for (let i = 0; i < nv; i++) {
    const [x, y] = verts[i];
    let gx = 0, gy = 0, h = 0;
    if (i < N) { // шов: нормаль наружу (кольца ориентированы так, что (-ty,tx) смотрит в материал)
      const [ri, k] = ringOf[i], r = rings[ri], a = r[(k + r.length - 1) % r.length], b = r[(k + 1) % r.length];
      const tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1, K = 8.3 / PUFF_R / U; gx = -ty / tl * K; gy = tx / tl * K;
    } else {
      let best = 1e9, bx = 0, by = 0;
      for (const [a, b] of segs) { const ex = b[0] - a[0], ey = b[1] - a[1]; let t = ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey); t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = a[0] + ex * t, py = a[1] + ey * t, d = (x - px) ** 2 + (y - py) ** 2; if (d < best) { best = d; bx = px; by = py; } }
      const d = Math.sqrt(best), xn = Math.min(d / PUFF_R, 1);
      h = Math.sqrt(Math.max(0, 1 - (1 - xn) ** 2));
      const dh = xn < 1 ? (1 - xn) / Math.max(h, 0.12) / PUFF_R : 0;
      if (d > 0.001) { gx = (x - bx) / d * dh / U; gy = (y - by) / d * dh / U; }
    }
    pos[i * 3] = x * U; pos[i * 3 + 1] = y * U; pf[i * 4] = h; pf[i * 4 + 1] = gx; pf[i * 4 + 2] = gy; pf[i * 4 + 3] = side;
    uv[i * 2] = x / 800 + .5; uv[i * 2 + 1] = y / 800 + .5;
  }
  const idx = [];
  tris.forEach(t => side > 0 ? idx.push(t[0], t[1], t[2]) : idx.push(t[0], t[2], t[1]));
  return { pos, pf, uv, idx };
}
function mergePuff(parts) {
  let nv = 0, ni = 0; parts.forEach(p => { nv += p.pos.length / 3; ni += p.idx.length; });
  const pos = new Float32Array(nv * 3), pf = new Float32Array(nv * 4), uv = new Float32Array(nv * 2), idx = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
  let ov = 0, oi = 0; for (const p of parts) { const n = p.pos.length / 3; pos.set(p.pos, ov * 3); pf.set(p.pf, ov * 4); uv.set(p.uv, ov * 2); for (let k = 0; k < p.idx.length; k++) idx[oi + k] = p.idx[k] + ov; ov += n; oi += p.idx.length; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
  g.setAttribute('pf', new THREE.BufferAttribute(pf, 4)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingBox(); g.boundingSphere = new THREE.Sphere(); g.boundingBox.getBoundingSphere(g.boundingSphere); g.boundingSphere.radius += .3;
  return g;
}

// ---------- морщины фольги: canvas normal-map ----------
let _wrinkle = null;
export function wrinkleTexture(size = 512) {
  if (_wrinkle) return _wrinkle;
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  const r = mulberry(7), hgt = new Float32Array(size * size);
  for (let k = 0; k < 140; k++) { // складки = длинные тонкие гребни
    const x0 = r() * size, y0 = r() * size, a = r() * Math.PI, len = 40 + r() * 180, w = 1.5 + r() * 5, amp = (r() - .4) * .9;
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let s = -len; s < len; s += 1) for (let o = -w * 3; o < w * 3; o += 1) {
      const px = Math.round(x0 + ca * s - sa * o + size) % size, py = Math.round(y0 + sa * s + ca * o + size) % size;
      hgt[py * size + px] += amp * Math.exp(-(o * o) / (w * w)) * (1 - Math.abs(s) / len);
    }
  }
  const img = x.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let X = 0; X < size; X++) {
    const h = (a, b) => hgt[((b + size) % size) * size + ((a + size) % size)];
    const dx = h(X + 1, y) - h(X - 1, y), dy = h(X, y + 1) - h(X, y - 1);
    const nx = -dx * 2, ny = -dy * 2, nz = 1, l = Math.hypot(nx, ny, nz), i = (y * size + X) * 4;
    img.data[i] = (nx / l * .5 + .5) * 255; img.data[i + 1] = (ny / l * .5 + .5) * 255; img.data[i + 2] = (nz / l * .5 + .5) * 255; img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.2, 2.2); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return (_wrinkle = t);
}

// ---------- материал фольги с надувом в шейдере ----------
export function foilMaterial(color = COLORS.gold) {
  const m = new THREE.MeshPhysicalMaterial({ color, metalness: 0.9, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12,
    iridescence: 0.3, iridescenceIOR: 1.6, normalMap: wrinkleTexture(), normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.25,
    emissive: new THREE.Color(COLORS.gold), emissiveIntensity: 0 });
  m.userData.u = { uInflate: { value: 1 }, uDent: { value: 0 }, uDentP: { value: new THREE.Vector2() } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = 'attribute vec4 pf;\nuniform float uInflate;\nuniform float uDent;\nuniform vec2 uDentP;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `float A = uInflate * ${PUFF_H.toFixed(3)};
        vec3 objectNormal = normalize(vec3(-A * pf.y, -A * pf.z, pf.w));`)
      .replace('#include <begin_vertex>', `float dent = uDent * exp(-dot(position.xy - uDentP, position.xy - uDentP) * 9.0);
        vec3 transformed = vec3(position.xy, pf.w * (A * pf.x - dent * pf.x * 0.12));`);
  };
  m.customProgramCacheKey = () => 'shum-foil';
  return m;
}

// ---------- одна буква-шар ----------
export function buildLetter(ch, { levels = 3, color = COLORS.gold, valve = true } = {}) {
  const pieces = glyphContours(ch);
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  pieces.forEach(P => P.outer.forEach(p => { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }));
  const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2, mv = c => c.map(p => [p[0] - cx, p[1] - cy]);
  pieces.forEach(P => { P.outer = mv(P.outer); P.holes = P.holes.map(mv); });
  const mat = foilMaterial(color);
  const front = new THREE.Mesh(mergePuff(pieces.map(P => puffGeometry(P, 1, levels))), mat);
  const back = new THREE.Mesh(mergePuff(pieces.map(P => puffGeometry(P, -1, levels))), mat);
  const seamMat = new THREE.MeshPhysicalMaterial({ color: 0xf2a516, metalness: 1, roughness: 0.32, clearcoat: .6 });
  const tubes = []; pieces.forEach(P => [P.outer, ...P.holes].forEach(r => { const pts = r.map(p => new THREE.Vector3(p[0] * U, p[1] * U, 0)); tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), Math.min(600, pts.length * 2), 0.011, 5, true)); }));
  const seam = new THREE.Mesh(tubes.length > 1 ? mergeGeometries(tubes) : tubes[0], seamMat);
  const inner = new THREE.Group(); inner.add(front, back, seam);
  const g = new THREE.Group(); g.add(inner);
  let lo = pieces[0].outer[0]; pieces.forEach(P => P.outer.forEach(p => { if (p[1] < lo[1]) lo = p; }));
  const vp = new THREE.Vector3(lo[0] * U, lo[1] * U, 0);
  let valveMesh = null;
  if (valve) {
    const prof = [[0, 0], [.02, 0], [.024, -.02], [.016, -.05], [.018, -.09], [.026, -.1], [.022, -.13], [0, -.13]].map(p => new THREE.Vector2(p[0], p[1]));
    valveMesh = new THREE.Mesh(new THREE.LatheGeometry(prof, 14), new THREE.MeshPhysicalMaterial({ color: 0xffe9a8, metalness: .85, roughness: .3, clearcoat: 1 }));
    valveMesh.position.copy(vp); inner.add(valveMesh);
  }
  g.userData = { ch, mat, front, back, seam, valve: valveMesh, inner, valvePos: vp.clone().add(new THREE.Vector3(0, -0.13, 0)),
    width: (maxx - minx) * U, height: (maxy - miny) * U, adv: GLYPHS[ch].adv * U };
  front.userData.letter = back.userData.letter = g;
  return g;
}
// слово из шаров (дата, «18+», «CLUB», «404»): буквы вразнобой, как в лого
export function buildWord(text, opts = {}) {
  const g = new THREE.Group(), letters = []; let x = 0;
  const r = mulberry(text.length * 7 + 3);
  for (const ch of text) { const L = buildLetter(ch, opts); const w = ch === '.' ? L.userData.width + .12 : L.userData.width + .06;
    L.position.x = x + w / 2; L.rotation.z = (r() - .5) * .16; L.position.y = ch === '.' ? -.36 : (r() - .5) * .06; L.position.z = (r() - .5) * .08; x += w; g.add(L); letters.push(L); }
  letters.forEach(L => L.position.x -= x / 2);
  g.userData = { letters, width: x };
  return g;
}

// ---------- сабвуфер (корпус, диффузор, подвес, кольцо, болты, порт, LED) ----------
export function buildSub({ mobile = false } = {}) {
  const g = new THREE.Group();
  const W = 1.8, H = 1.45, D = 1.05;
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, mobile ? 3 : 5, 0.09),
    new THREE.MeshPhysicalMaterial({ color: 0x1c1030, roughness: 0.62, metalness: 0.15, clearcoat: 0.4, clearcoatRoughness: .5, sheen: .5, sheenColor: new THREE.Color(0x7b2cff) }));
  g.add(body);
  const front = new THREE.Group(); front.position.set(0, 0.05, D / 2); g.add(front);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 12, 72), new THREE.MeshPhysicalMaterial({ color: 0x8b86a0, metalness: 1, roughness: .25 }));
  front.add(ring);
  const cone = new THREE.Group(); front.add(cone);
  const prof = []; for (let i = 0; i <= 24; i++) { const t = i / 24, r = 0.12 + t * 0.44; prof.push(new THREE.Vector2(r, -0.22 * (1 - t) ** 1.6)); }
  const coneMesh = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), new THREE.MeshPhysicalMaterial({ color: 0x15101c, roughness: .55, metalness: .1, clearcoat: .8, clearcoatRoughness: .35, side: THREE.DoubleSide }));
  coneMesh.rotation.x = Math.PI / 2; cone.add(coneMesh);
  const surround = new THREE.Mesh(new THREE.TorusGeometry(0.575, 0.04, 12, 72), new THREE.MeshPhysicalMaterial({ color: 0x241a30, roughness: .7, clearcoat: .3 }));
  cone.add(surround);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 32, 16, 0, Math.PI * 2, 0, Math.PI * .32), new THREE.MeshPhysicalMaterial({ color: 0x2a1648, metalness: .6, roughness: .25, clearcoat: 1 }));
  cap.rotation.x = Math.PI / 2; cap.position.z = -0.21 + 0.15 * .0; cap.scale.set(1.2, 1.2, 1.2); cap.position.z = -0.205; cone.add(cap);
  const led = new THREE.Mesh(new THREE.TorusGeometry(0.665, 0.008, 6, 96), new THREE.MeshBasicMaterial({ color: 0x9a6bff }));
  led.position.z = 0.01; front.add(led);
  const bolts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 10), new THREE.MeshPhysicalMaterial({ color: 0xc8c2d8, metalness: 1, roughness: .2 }), 12);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; m4.compose(new THREE.Vector3(Math.cos(a) * .7, Math.sin(a) * .7, .02), q, new THREE.Vector3(1, 1, 1)); bolts.setMatrixAt(i, m4); }
  front.add(bolts);
  const port = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 8, 32), ring.material); port.position.set(0.68, -0.58, D / 2 + .005); g.add(port);
  const portHole = new THREE.Mesh(new THREE.CircleGeometry(0.068, 24), new THREE.MeshBasicMaterial({ color: 0x050208 })); portHole.position.set(0.68, -0.58, D / 2); g.add(portHole);
  // логотип-полоска на корпусе
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.06), new THREE.MeshBasicMaterial({ color: 0xffd23f })); plate.position.set(-0.62, -0.6, D / 2 + .004); g.add(plate);
  g.userData = { cone, led, front, W, H, D, topY: H / 2 };
  return g;
}

// ---------- конфетти ----------
export function buildConfetti(n, seed = 3) {
  const geo = new THREE.PlaneGeometry(0.055, 0.026);
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .35, metalness: .7 });
  const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.frustumCulled = false;
  const r = mulberry(seed), pal = [COLORS.gold, COLORS.gold, COLORS.violet, COLORS.ice, COLORS.pink].map(c => new THREE.Color(c));
  const data = [];
  for (let i = 0; i < n; i++) {
    data.push({ x: (r() - .5) * 12, y: -2.2 + r() * 6.5, z: -9 + r() * 13, s: .02 + r() * .05, ax: r() * 6.3, ay: r() * 6.3, w: .6 + r() * 2.2,
      dir: new THREE.Vector3(r() - .5, r() * .9 + .1, r() - .5).normalize(), sp: 2 + r() * 5, sc: .7 + r() * .8 });
    mesh.setColorAt(i, pal[i % pal.length]);
  }
  mesh.userData.data = data;
  return mesh;
}

// ---------- ленточка (плоская полоса, обновляется каждый кадр) ----------
export function buildRibbon(color = 0xffd23f, n = 36) {
  const pos = new Float32Array(n * 2 * 3), idx = [];
  for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, metalness: .55, roughness: .3, emissive: color, emissiveIntensity: .08 }));
  m.frustumCulled = false; m.userData.n = n;
  return m;
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3(), _w = new THREE.Vector3();
export function updateRibbon(rib, from, to, sag, time, phase, width = 0.022) {
  const n = rib.userData.n, pos = rib.geometry.attributes.position.array;
  _c.copy(from).lerp(to, .5); _c.y -= sag; _c.x += Math.sin(time * 1.3 + phase) * .08;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), it = 1 - t;
    _a.set(it * it * from.x + 2 * it * t * _c.x + t * t * to.x, it * it * from.y + 2 * it * t * _c.y + t * t * to.y, it * it * from.z + 2 * it * t * _c.z + t * t * to.z);
    _a.x += Math.sin(t * 9 + time * 2.2 + phase) * .025 * Math.sin(t * Math.PI);
    const tw = t * 7 + phase + time * .7; _w.set(Math.cos(tw), 0, Math.sin(tw)).multiplyScalar(width);
    pos[i * 6] = _a.x - _w.x; pos[i * 6 + 1] = _a.y; pos[i * 6 + 2] = _a.z - _w.z;
    pos[i * 6 + 3] = _a.x + _w.x; pos[i * 6 + 4] = _a.y; pos[i * 6 + 5] = _a.z + _w.z;
  }
  rib.geometry.attributes.position.needsUpdate = true; rib.geometry.computeVertexNormals();
}

// ---------- браслет-ткань: спираль вокруг узла лент ----------
export function buildWristband() {
  const pts = []; for (let i = 0; i <= 160; i++) { const t = i / 160, a = t * Math.PI * 2 * 2.6; pts.push(new THREE.Vector3(Math.cos(a) * .085, t * .32, Math.sin(a) * .085)); }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, 0.018, 6, false);
  geo.scale(1, 1, 1);
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: COLORS.pink, roughness: .7, sheen: 1, sheenColor: new THREE.Color(0xffc2e2), emissive: COLORS.pink, emissiveIntensity: .25 }));
  m.userData.total = geo.index.count;
  return m;
}

// ---------- студия для отражений: тёмный клуб + софтбоксы ----------
export function clubEnvironment(renderer) {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: 0x0a0612, side: THREE.BackSide })); s.add(room);
  const box = (w, h, c, i, p, r) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); if (r) m.rotateZ(r); s.add(m); };
  box(8, 2.2, 0xffffff, 3.2, [0, 5.5, 2]);          // верхний софтбокс
  box(1.2, 9, 0x7b2cff, 4, [-9, 0, 2]);              // фиолетовые стробы-полосы
  box(1.2, 9, 0x7b2cff, 3, [9, 0, -2]);
  box(5, 3, 0xffe6a8, 2.2, [-5, 1, 8]);              // тёплый фронт
  box(3, 2, 0x9bd6ff, 1.2, [6, -2, 7]);              // холодный рим
  box(6, 1, 0xff4fa8, 1.4, [0, -5.5, -4]);
  const pm = new THREE.PMREMGenerator(renderer); const rt = pm.fromScene(s, 0.035); pm.dispose();
  return rt.texture;
}

// ---------- прожектор-конус (объёмная плоскость) ----------
export function buildBeam(color = COLORS.violet, h = 8, r = 1.8) {
  const geo = new THREE.ConeGeometry(r, h, 40, 1, true); geo.translate(0, -h / 2, 0);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uI: { value: .5 }, uH: { value: h } },
    vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = position.y; vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uI; uniform float uH; varying float vY; varying vec3 vN; varying vec3 vV;
      void main(){ float t = clamp(-vY/uH,0.,1.); float edge = pow(abs(dot(vN,vV)),1.6); float a = (1.-t)*(1.-t)*edge*uI*.35; gl_FragColor = vec4(uColor*a, a); }` });
  return new THREE.Mesh(geo, mat);
}

// ---------- контактная тень ----------
export function contactShadow(w = 3.2, h = 2.0) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; return m;
}
