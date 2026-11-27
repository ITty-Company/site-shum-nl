// SHUM — хореография: чистые функции от progress p∈[0,1] (без DOM и THREE). ?p=0.34 всегда даёт один и тот же кадр.
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, t) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };
export const smoother = (a, b, t) => { const x = clamp((t - a) / (b - a)); return x * x * x * (x * (x * 6 - 15) + 10); };
// окно: 0 → 1 (a..b), держит, 1 → 0 (c..d)
export const win = (p, a, b, c, d) => smooth(a, b, p) * (1 - smooth(c, d, p));
const bell = (p, c, w) => Math.exp(-(((p - c) / w) ** 2));

export const SEGS = [
  { id: 'hero', t0: 0, t1: .08, clock: '23:00' },
  { id: 'promise', t0: .08, t1: .2, clock: '23:45' },
  { id: 'explode', t0: .2, t1: .36, clock: '00:30' },
  { id: 'letters', t0: .36, t1: .6, clock: '01:30' },
  { id: 'process', t0: .6, t1: .75, clock: '03:00' },
  { id: 'archive', t0: .75, t1: .88, clock: '04:00' },
  { id: 'drop', t0: .88, t1: 1.0001, clock: '06:00' },
];
export const segIndex = p => { for (let i = 0; i < SEGS.length; i++) if (p < SEGS[i].t1) return i; return SEGS.length - 1; };
// часы ночи 23:00 → 06:00 (7 часов)
export const clockAt = p => { const m = Math.round(clamp(p) * 420), h = (23 + Math.floor(m / 60)) % 24, mm = m % 60; return String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); };

// буквы в покое (как лого: вразнобой ±5°)
export const REST = [
  { x: -1.98, y: .95, z: 0, rz: -5 }, { x: -.68, y: .9, z: .09, rz: 3 }, { x: .64, y: .98, z: -.06, rz: -3 }, { x: 1.98, y: .92, z: .07, rz: 5 },
];
export const VISIT = [.405, .465, .525, .585];  // камера у S, H, U, M
export const SUB = { x: 0, y: -1.2, z: 0 };

// ---------- камера: ключи [p, pos, target, fov] → Catmull-Rom ----------
export const CAM = [
  [0, [.3, .6, 6.9], [-.05, .15, 0], 35],
  [.07, [.28, .58, 6.6], [-.05, .15, 0], 35],
  [.16, [3.9, .25, 6.3], [.6, -.15, 0], 38],
  [.27, [-1.25, 1.15, 5.2], [-.15, .8, 1.1], 36],
  [.35, [-.4, 1.0, 6.4], [-.1, .7, 1.0], 36],
  [VISIT[0], [-1.0, 1.05, 3.5], [REST[0].x - .55, .95, 0], 36],
  [VISIT[1], [.2, 1.0, 3.5], [REST[1].x - .55, .9, 0], 36],
  [VISIT[2], [1.5, 1.05, 3.5], [REST[2].x - .55, .98, 0], 36],
  [VISIT[3], [2.85, 1.0, 3.6], [REST[3].x - .55, .92, 0], 36],
  [.66, [1.0, -.25, 4.6], [-1.05, -.95, .45], 40],
  [.735, [-.6, -.1, 4.8], [-1.0, -.85, .4], 40],
  [.79, [0, 1.05, 3.4], [0, 1.0, -4], 46],
  [.835, [0, 1.15, -1.2], [0, 1.0, -8], 50],
  [.87, [.4, 1.3, -5.2], [0, .9, 0], 40],
  [.905, [6.2, 1.1, 1.8], [0, .6, 0], 36],
  [.95, [0, .55, 9.0], [0, .3, 0], 35],
  [1, [0, .45, 9.4], [0, .25, 0], 35],
];
function cr(p0, p1, p2, p3, t) { const t2 = t * t, t3 = t2 * t; return .5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); }
export function camAt(p, aspect = 16 / 9) {
  p = clamp(p); let i = 0; while (i < CAM.length - 2 && p > CAM[i + 1][0]) i++;
  const k0 = CAM[Math.max(0, i - 1)], k1 = CAM[i], k2 = CAM[i + 1], k3 = CAM[Math.min(CAM.length - 1, i + 2)];
  const t = smooth(0, 1, (p - k1[0]) / (k2[0] - k1[0]));
  const pos = [0, 1, 2].map(j => cr(k0[1][j], k1[1][j], k2[1][j], k3[1][j], t));
  const tgt = [0, 1, 2].map(j => cr(k0[2][j], k1[2][j], k2[2][j], k3[2][j], t));
  const fov = lerp(k1[3], k2[3], t);
  // портрет/узкий экран: камера отъезжает от цели, чтобы предмет помещался по ширине
  const f = clamp(1.5 / aspect, 1, 2.35) * (aspect < 1 ? 1 + .32 * (1 - smooth(.06, .14, p)) : 1);
  // пролёт сквозь конфетти/буквы (архив) отдаляем меньше, иначе камера выходит из коридора
  const fly = win(p, .76, .785, .86, .89), ff = lerp(f, 1 + (f - 1) * .25, fly);
  const out = [0, 1, 2].map(j => tgt[j] + (pos[j] - tgt[j]) * ff);
  // на портрете цель hero по центру (текст внизу)
  if (aspect < 1) { const c = 1 - smooth(.06, .14, p); tgt[0] = lerp(tgt[0], 0, c * .9); out[0] = lerp(out[0], 0, c * .9); tgt[1] -= 1.15 * c; out[1] -= 1.15 * c;
    const m = win(p, .6, .64, .73, .76); tgt[0] += 1.05 * m; out[0] += 1.05 * m; tgt[1] -= .9 * m; out[1] -= .9 * m; }
  return { pos: out, tgt, fov };
}

// ---------- поза каждой буквы ----------
export function letterPose(i, p) {
  const r = REST[i];
  let x = r.x, y = r.y, z = r.z, rx = 0, ry = 0, rz = r.rz, s = 1, sy = 1, inflate = 1, glow = 0, dim = 0;
  inflate += .24 * win(p, .085, .14, .17, .21);                      // 23:45 — бас подкачивает
  const ex = win(p, .185, .25, .33, .375), ez = win(p, .175, .21, .35, .385); // 00:30 — разлёт S (глубина раньше, чтобы S не задела H)
  if (i === 0) { x = lerp(x, -.05, ex); y = lerp(y, .8, ex); z = lerp(z, 1.15, ez); ry = lerp(0, -38, ex); rz = lerp(rz, 0, ex); s = lerp(1, 1.12, ex); }
  else { const dx = [0, -3.4, 3.1, 4.4][i]; x = lerp(x, dx, ex); z = lerp(z, -2.3, ez); y += ex * (i % 2 ? .25 : -.1); dim = ex * .55; ry = ex * (i === 1 ? 24 : -24); }
  for (let k = 0; k < 4; k++) if (k === i) glow = bell(p, VISIT[k], .028) * win(p, .37, .385, .6, .62);
  if (glow > 0) { s *= 1 + glow * .06; ry += glow * -16; }
  const up = win(p, .59, .64, .73, .775); y += up * .55;                  // 03:00 — шары поднимаются над сабом
  const spread = win(p, .74, .785, .875, .925); x *= 1 + .78 * spread; y += spread * (.1 + (i % 2) * .22); rz += spread * (i % 2 ? 9 : -9);
  const drop = smooth(.89, .97, p); x *= 1 - .07 * drop; y += drop * .32;
  // squash-удар баса на 06:00
  const hit = bell(p, .955, .012); sy *= 1 - .22 * hit; s *= 1 + .1 * hit;
  inflate += .14 * bell(p, .97, .02);
  return { pos: [x, y, z], rot: [rx, ry * Math.PI / 180, rz * Math.PI / 180], scale: [s, s * sy, s], inflate, glow, dim };
}
// разлёт S на слои (задний ряд первым): back, seam, front, valve, air
export function explodeParts(p) {
  return {
    back: -.62 * win(p, .19, .235, .345, .375),
    front: .62 * win(p, .205, .25, .33, .365),
    valve: .55 * win(p, .215, .26, .325, .36),
    air: win(p, .22, .27, .32, .36),
  };
}
// общее состояние сцены
export function sceneState(p) {
  return {
    labels: win(p, .235, .265, .325, .35),
    pump: win(p, .085, .14, .17, .21),
    wrist: smooth(.615, .725, p),
    steps: [smooth(.615, .65, p), smooth(.65, .685, p), smooth(.685, .725, p)],
    fire: win(p, .755, .775, .8, .815), pink: win(p, .8, .815, .835, .85), ice: win(p, .835, .85, .875, .9),
    burst: smooth(.94, 1, p), shock: smooth(.945, .995, p), drop: smooth(.89, .97, p),
    beams: .45 + .55 * win(p, .75, .78, .9, .95) + .4 * smooth(.93, 1, p),
  };
}
// окна текстовых панелей
export const PANELS = {
  hero: p => 1 - smooth(.035, .07, p),
  promise: p => win(p, .09, .115, .175, .2),
  explode: p => win(p, .225, .255, .33, .355),
  l0: p => win(p, VISIT[0] - .035, VISIT[0] - .015, VISIT[0] + .018, VISIT[0] + .032),
  l1: p => win(p, VISIT[1] - .03, VISIT[1] - .015, VISIT[1] + .018, VISIT[1] + .032),
  l2: p => win(p, VISIT[2] - .03, VISIT[2] - .015, VISIT[2] + .018, VISIT[2] + .032),
  l3: p => win(p, VISIT[3] - .03, VISIT[3] - .015, VISIT[3] + .018, VISIT[3] + .035),
  process: p => win(p, .605, .625, .73, .755),
  archive: p => win(p, .755, .77, .885, .9),
  final: p => smooth(.925, .96, p),
};
// demo: [τ сек, progress]
export const DEMO = [[0, 0], [2.5, 0], [6.5, .2], [11.5, .36], [14, .405], [15.5, .43], [17, .465], [18.5, .49], [20, .525], [21.5, .55], [23, .585], [27.5, .75], [33, .89], [37, 1], [40, 1]];
export function demoAt(t) { for (let i = 0; i < DEMO.length - 1; i++) { const [a, pa] = DEMO[i], [b, pb] = DEMO[i + 1]; if (t <= b) return lerp(pa, pb, smoother(a, b, t)); } return 1; }
