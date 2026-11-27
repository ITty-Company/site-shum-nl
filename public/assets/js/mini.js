// SHUM — облегчённые сцены внутренних страниц: тот же object.js, у каждой страницы свой ключевой объект и своё движение.
// data-mini: word (data-text) · sign · band · all · confetti · deflate (data-text) ; data-color: gold|ice|pink|violet|fire ; data-move: wave|spin|follow|orbit
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildLetter, buildWord, buildConfetti, clubEnvironment, COLORS, mulberry } from './object.js';
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MOBILE = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const COL = { gold: COLORS.gold, ice: COLORS.ice, pink: COLORS.pink, violet: 0x9a6bff, fire: COLORS.fire };
const TAN = Math.tan(16 * Math.PI / 180);
let ENV = null;

for (const canvas of document.querySelectorAll('canvas[data-mini]')) init(canvas).catch(e => { console.warn('mini', e); canvas.remove(); });

function bandMesh() {   // тканевый браслет-билет: открытый цилиндр с canvas-текстурой + застёжка
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#FF4FA8'; x.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 1024; i += 6) { x.fillStyle = i % 12 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.08)'; x.fillRect(i, 0, 3, 128); }
  x.fillStyle = '#0D0714'; x.font = '400 54px "Dela Gothic One", sans-serif'; x.textBaseline = 'middle';
  for (let k = 0; k < 2; k++) x.fillText('SHUM · 04.12 · 23:00', 30 + k * 512, 66);
  x.fillStyle = '#FFD23F'; x.fillRect(0, 0, 1024, 10); x.fillRect(0, 118, 1024, 10);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1;
  const g = new THREE.Group();
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .36, 120, 1, true), new THREE.MeshPhysicalMaterial({ map: t, side: THREE.DoubleSide, roughness: .75, sheen: 1, sheenColor: new THREE.Color(0xffc2e2) }));
  band.scale.set(1, 1, .72); g.add(band);
  const clasp = new THREE.Mesh(new RoundedBoxGeometry(.34, .46, .12, 3, .04), new THREE.MeshPhysicalMaterial({ color: 0xd8d2e8, metalness: 1, roughness: .22 }));
  clasp.position.set(0, 0, .74); g.add(clasp);
  g.rotation.x = .45; g.userData.w = 2.2; g.userData.h = 1.6;
  return g;
}
function signMesh(color) { // клубная вывеска: панель на цепях + LED-рамка + шары CLUB
  const g = new THREE.Group();
  const board = new THREE.Mesh(new RoundedBoxGeometry(3.3, 1.35, .14, 4, .06), new THREE.MeshPhysicalMaterial({ color: 0x1c1030, roughness: .5, clearcoat: .6 }));
  g.add(board);
  const led = new THREE.MeshBasicMaterial({ color: 0x9a6bff });
  [[0, .66, 3.2, .025], [0, -.66, 3.2, .025], [1.63, 0, .025, 1.3], [-1.63, 0, .025, 1.3]].forEach(([x, y, w, h]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .03), led); m.position.set(x, y, .08); g.add(m); });
  const word = buildWord('CLUB', { levels: 2, color }); word.scale.setScalar(.72); word.position.z = .2; g.add(word);
  const chainMat = new THREE.MeshPhysicalMaterial({ color: 0xbfb8d0, metalness: 1, roughness: .3 });
  [-1.2, 1.2].forEach(x => { for (let k = 0; k < 14; k++) { const l = new THREE.Mesh(new THREE.TorusGeometry(.05, .014, 6, 14), chainMat); l.position.set(x, .72 + k * .085, 0); l.rotation.y = k % 2 ? Math.PI / 2 : 0; g.add(l); } });
  g.userData = { w: 3.4, h: 2.2, letters: word.userData.letters };
  return g;
}

async function init(canvas) {
  const kind = canvas.dataset.mini, color = COL[canvas.dataset.color || 'gold'], text = canvas.dataset.text || 'S', move = canvas.dataset.move || '';
  let renderer; try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); } catch (e) { canvas.remove(); return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.5 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.environment = clubEnvironment(renderer);
  const cam = new THREE.PerspectiveCamera(32, 1, .05, 60);
  scene.add(new THREE.HemisphereLight(0x6a4aaa, 0x0d0714, .6));
  const key = new THREE.DirectionalLight(0xfff1d6, 1.5); key.position.set(2, 4, 4); scene.add(key);
  const pl = new THREE.PointLight(0x7b2cff, 14, 12, 1.6); pl.position.set(-2.5, 1, 2.5); scene.add(pl);
  const rim = new THREE.PointLight(color, 7, 10, 1.6); rim.position.set(2.5, -1, 1.8); scene.add(rim);
  const root = new THREE.Group(); scene.add(root);
  let obj, letters = [], W = 1.3, H = 1.3;
  if (kind === 'band') { try { await document.fonts.load('400 54px "Dela Gothic One"'); } catch (e) {} obj = bandMesh(); W = 2.3; H = 1.8; }
  else if (kind === 'sign') { obj = signMesh(color); W = 3.6; H = 2.0; letters = obj.userData.letters; }
  else if (kind === 'all') { obj = new THREE.Group(); 'SHUM'.split('').forEach((ch, i) => { const L = buildLetter(ch, { levels: 2, color: [COLORS.gold, 0x9a6bff, COLORS.pink, COLORS.ice][i] }); L.scale.setScalar(.62); obj.add(L); letters.push(L); }); W = 2.6; H = 1.5; }
  else if (kind === 'confetti') { obj = new THREE.Group(); W = 2; H = 2; }
  else { obj = buildWord(text, { levels: MOBILE ? 2 : 3, color }); letters = obj.userData.letters; W = obj.userData.width + .2; H = 1.25; }
  root.add(obj);
  const nConf = kind === 'confetti' ? 220 : MOBILE ? 0 : 90;
  let conf = null; if (nConf) { conf = buildConfetti(nConf, text.charCodeAt(0) + kind.length); conf.scale.setScalar(kind === 'confetti' ? .32 : .45); scene.add(conf); }
  const host = canvas.parentElement;
  const resize = () => { const w = host.clientWidth || 1, h = host.clientHeight || 1; renderer.setSize(w, h, false); cam.aspect = w / h;
    cam.position.set(0, 0, Math.max(W * 1.18 / (2 * TAN * cam.aspect), H * 1.35 / (2 * TAN), 2.4)); cam.updateProjectionMatrix(); render1(); };
  let visible = true;
  let mx = 0, my = 0, tx = 0, ty = 0, vx = 0, vy = 0, bump = 0, t = 0, last = performance.now(), running = false;
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  host.addEventListener('pointerdown', () => { bump = 1; });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), rr = mulberry(5);
  const lp = letters.map(L => L.position.clone()), lr = letters.map(L => L.rotation.z);
  function step(dt) {
    if (!RM) t += dt;
    const r = host.getBoundingClientRect(), sp = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)));   // скраб первого экрана 0..1
    const kick = RM ? 0 : Math.exp(-((t * 2) % 1) * 7);
    const follow = move === 'follow' ? 2.2 : 1;
    vx += ((my * .18 * follow - tx) * 38 - vx * 8.5) * dt; tx += vx * dt; vy += ((mx * .32 * follow - ty) * 38 - vy * 8.5) * dt; ty += vy * dt;
    bump = Math.max(0, bump - dt * 1.6);
    const wob = RM ? 0 : 1;
    root.rotation.set(tx, ty, 0); root.position.y = -sp * .4;
    if (kind === 'band') { obj.rotation.y = t * .5 + sp * 3; obj.rotation.x = .45 + sp * .6; obj.scale.set(1, 1 - .25 * bump, 1); }
    else if (kind === 'sign') { obj.rotation.z = wob * Math.sin(t * 1.3) * .05 + sp * .2; obj.rotation.x = Math.sin(t * .9) * .05 * wob; obj.position.y = -.1;
      letters.forEach((L, i) => { L.position.y = lp[i].y + Math.sin(t * 2 + i) * .03 * wob; }); }
    else if (kind === 'all') letters.forEach((L, i) => { const a = i / 4 * Math.PI * 2 + t * .35 + sp * 2; L.position.set(Math.cos(a) * .95, Math.sin(a * 2) * .2, Math.sin(a) * .8); L.rotation.y = -a + Math.PI / 2; });
    else if (kind === 'deflate') { obj.rotation.z = -.12; obj.position.y = -.25; letters.forEach((L, i) => { L.rotation.z = lr[i] + Math.sin(t * .7 + i) * .1 * wob + (i - 1) * .2; L.position.y = lp[i].y - .15 * Math.abs(i - 1); }); }
    else if (move === 'wave') letters.forEach((L, i) => { L.position.y = lp[i].y + Math.sin(t * 1.6 - i * .7) * .08 * wob; L.position.x = lp[i].x * (1 + sp * .35); L.rotation.y = Math.sin(t * .8 - i * .5) * .25 * wob; });
    else if (move === 'spin') { obj.rotation.y = sp * Math.PI * 2 + Math.sin(t * .6) * .25 * wob; obj.scale.set(1 + .06 * kick, 1 - .08 * kick, 1); }
    else letters.forEach((L, i) => { L.position.y = lp[i].y + Math.sin(t * 1.1 + i) * .05 * wob; });
    letters.forEach(L => { const u = L.userData; if (!u.mat) return;
      let inf = 1 + .03 * kick + bump * .25 - sp * .25; if (kind === 'deflate') inf = .22 + Math.sin(t * 1.2) * .06 * wob + bump * .5;
      u.mat.userData.u.uInflate.value = Math.max(.03, inf); });
    if (conf) { const D = conf.userData.data; for (let i = 0; i < D.length; i++) { const d = D[i]; let y = d.y - (t * d.s * 2) % 6.5; if (y < -2.2) y += 6.5; v.set(d.x, y, d.z * .3); if (bump) v.addScaledVector(d.dir, bump * .6); e3.set(d.ax + t * d.w, d.ay + t * d.w * .7, 0); q.setFromEuler(e3); sc.setScalar(d.sc); m4.compose(v, q, sc); conf.setMatrixAt(i, m4); } conf.instanceMatrix.needsUpdate = true; }
  }
  function render1() { step(0); renderer.render(scene, cam); }
  new ResizeObserver(resize).observe(host); resize();
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) loop(); }, { rootMargin: '100px' }).observe(canvas);
  function loop() {
    if (running || RM) { if (RM) render1(); return; } running = true; last = performance.now();
    const f = (now) => {
      if (!visible || document.hidden) { running = false; return; }
      const dt = Math.min((now - last) / 1000, 1 / 20); last = now;
      step(dt); renderer.render(scene, cam); requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && visible) loop(); });
  loop();
}
