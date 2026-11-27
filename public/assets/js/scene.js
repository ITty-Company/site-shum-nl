// SHUM — index: одна three.js-сцена, которую ведёт скролл (p∈[0,1] → pose). Прелоадер «Насос», выноски, панели, ?demo=1, ?p=, ?t=.
import { clamp, lerp, smooth, SEGS, segIndex, clockAt, REST, SUB, camAt, letterPose, explodeParts, sceneState, PANELS, demoAt } from './choreo.js';

const Q = new URLSearchParams(location.search);
const CAP = Q.get('cap') === '1';            // покадровая запись видео: время ведёт window.__step(dt)
let VT = 0; if (CAP) performance.now = () => VT;
const RAF = CAP ? () => 0 : f => requestAnimationFrame(f);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MOBILE = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const FIXED_P = Q.has('p') ? clamp(parseFloat(Q.get('p')) || 0) : null;
const DEMO = Q.get('demo') === '1';
const T_PRE = Q.has('t') ? parseFloat(Q.get('t')) || 0 : null;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const pre = $('#pre'), preN = $('#pre-n'), preBars = $$('#pre .pre-eq i');
const body = document.body;
let SEEN = false; try { SEEN = !!sessionStorage.getItem('shum-pre'); } catch (e) {}
const SHORT = SEEN && !DEMO && T_PRE === null;
if (SHORT) pre.classList.add('is-short');

// ---------- честный счётчик прелоадера ----------
const load = { mods: 0, fonts: 0, build: 0, frames: 0 };   // доли 0..1
const W8 = { mods: 40, fonts: 15, build: 30, frames: 15 };
const target = () => Object.keys(W8).reduce((s, k) => s + W8[k] * load[k], 0);
let shown = 0, preDone = false, introT0 = 0, skipFast = false;
document.fonts.ready.then(() => { load.fonts = 1; });
const t0 = performance.now();
function tickPre(dt) {
  if (T_PRE !== null) { shown = clamp(T_PRE / 3.2) * Math.min(100, target()); }
  else {
    // жёсткий предел 4 с: при медленном рендере счёт догоняет по реальному времени, после 4 с — сразу 100
    const el = (performance.now() - t0) / 1000, left = Math.max(.15, 3.8 - el);
    const rate = skipFast ? 500 : Math.max(62, (100 - shown) / left);
    shown = Math.min(target(), shown + rate * Math.min(dt, .25));
    if (el > 4 && load.build >= .999) { load.frames = 1; load.fonts = 1; shown = 100; }
  }
  const n = Math.floor(shown);
  preN.textContent = String(n).padStart(3, '0');
  preBars.forEach((b, i) => { b.style.transform = `scaleY(${clamp(n / 100 * 1.4 - i * .03 + Math.sin(performance.now() / 120 + i * 1.7) * .08, .04, 1)})`; });
  return n;
}
const skip = () => { if (performance.now() - t0 > 1000) skipFast = true; };
addEventListener('wheel', skip, { passive: true }); addEventListener('touchstart', skip, { passive: true });
addEventListener('keydown', e => { if (e.code === 'Space' && !preDone) { e.preventDefault(); skip(); } });

// ---------- WebGL? ----------
const canvas = $('#gl');
let gl2 = null; try { gl2 = canvas.getContext('webgl2', { antialias: !MOBILE, powerPreference: 'high-performance', alpha: false }); } catch (e) {}
if (!gl2) {
  body.classList.add('no-gl'); body.classList.remove('is-locked'); pre.remove();
  const ng = $('.nogl'); ng.hidden = false; const im = ng.querySelector('img'); im.src = im.dataset.src;
} else boot().catch(err => { console.error(err); body.classList.add('no-gl'); body.classList.remove('is-locked'); pre && pre.remove(); const ng = $('.nogl'); ng.hidden = false; const im = ng.querySelector('img'); im.src = im.dataset.src; });

async function boot() {
  // анимация счётчика стартует сразу (DOM), three грузится параллельно
  let last = performance.now(), raf0;
  const preLoop = () => { const now = performance.now(); tickPre((now - last) / 1000); last = now; raf0 = requestAnimationFrame(preLoop); };
  preLoop();
  const step = (k, n) => () => { load[k] = Math.min(1, load[k] + 1 / n); };
  const imp = (u) => import(u).then(m => { step('mods', 5)(); return m; });
  const [THREE, OBJ, { EffectComposer }, { RenderPass }, { UnrealBloomPass }] = await Promise.all([
    imp('three'), imp('./object.js'), imp('three/addons/postprocessing/EffectComposer.js'), imp('three/addons/postprocessing/RenderPass.js'), imp('three/addons/postprocessing/UnrealBloomPass.js')]);
  const [{ ShaderPass }, { OutputPass }] = await Promise.all([import('three/addons/postprocessing/ShaderPass.js'), import('three/addons/postprocessing/OutputPass.js')]);
  const B = 9; const bstep = step('build', B); const yieldF = () => new Promise(r => requestAnimationFrame(() => r()));

  // ---------- renderer ----------
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl2, antialias: !MOBILE });
  const DPR_MAX = MOBILE ? 1.5 : 1.75; let dprScale = 1;
  const setDpr = () => renderer.setPixelRatio(Math.min(devicePixelRatio, DPR_MAX) * dprScale);
  setDpr(); renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0d0714);
  scene.fog = new THREE.FogExp2(0x0d0714, 0.045);
  const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, .05, 80);
  scene.environment = OBJ.clubEnvironment(renderer); bstep(); await yieldF();

  // ---------- свет ----------
  scene.add(new THREE.HemisphereLight(0x5a3a9a, 0x0d0714, .55));
  const key = new THREE.DirectionalLight(0xfff1d6, 1.6); key.position.set(2, 6, 5); scene.add(key);
  const pL = new THREE.PointLight(0x7b2cff, 26, 14, 1.6); pL.position.set(-3.5, 1.5, 2.5); scene.add(pL);
  const pR = new THREE.PointLight(0x9a6bff, 18, 14, 1.6); pR.position.set(3.8, .2, 2); scene.add(pR);
  const pDown = new THREE.PointLight(0xffd23f, 6, 6, 2); pDown.position.set(0, -.3, 1.4); scene.add(pDown);

  // ---------- предмет ----------
  const root = new THREE.Group(); scene.add(root);
  const letters = [];
  for (const ch of 'SHUM') { const L = OBJ.buildLetter(ch, { levels: MOBILE ? 2 : 3 }); root.add(L); letters.push(L); bstep(); await yieldF(); }
  const sub = OBJ.buildSub({ mobile: MOBILE }); sub.position.set(SUB.x, SUB.y, SUB.z); root.add(sub); bstep();
  const floorY = SUB.y - sub.userData.H / 2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x140b22, roughness: .38, metalness: .35 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = floorY; scene.add(floor);
  const shadow = OBJ.contactShadow(3.4, 2.2); shadow.position.set(0, floorY + .003, 0); scene.add(shadow);
  const knot = new THREE.Vector3(0, SUB.y + sub.userData.H / 2 + .02, .12);
  const ribbons = letters.map((_, i) => { const r = OBJ.buildRibbon([0xffd23f, 0x9a6bff, 0xff4fa8, 0x9bd6ff][i]); scene.add(r); return r; });
  const wrist = OBJ.buildWristband(); wrist.position.copy(knot); wrist.scale.setScalar(1.9); scene.add(wrist);
  const confetti = OBJ.buildConfetti(MOBILE ? 380 : 900); scene.add(confetti); bstep();
  // «воздух» из буквы S
  const airN = MOBILE ? 120 : 320, airG = new THREE.BufferGeometry(), airP = new Float32Array(airN * 3), airB = [];
  { const r = OBJ.mulberry(11); for (let i = 0; i < airN; i++) airB.push([(r() - .5) * 1.0, (r() - .5) * 1.0, (r() - .5) * .3, r()]); }
  airG.setAttribute('position', new THREE.BufferAttribute(airP, 3));
  const air = new THREE.Points(airG, new THREE.PointsMaterial({ color: 0xe9ddff, size: .025, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  letters[0].add(air);
  // прожекторы
  const beams = [[-2.6, 4.6, -1.5, .32, .5], [2.4, 4.6, -1, -.28, .5], [0, 5, -3, 0, .4]].slice(0, MOBILE ? 2 : 3).map(([x, y, z, rz, i]) => { const b = OBJ.buildBeam(0x7b2cff, 8, 1.7); b.position.set(x, y, z); b.rotation.z = rz; b.userData.i = i; scene.add(b); return b; });
  // ударная волна
  const shock = new THREE.Mesh(new THREE.TorusGeometry(.7, .02, 8, 96), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  shock.position.set(0, SUB.y + .05, SUB.z + sub.userData.D / 2 + .02); scene.add(shock); bstep();

  // ---------- postFX: bloom + grade (виньетка, зерно, круг-раскрытие, тон глав) ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), MOBILE ? .5 : .62, .5, .84); composer.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uReveal: { value: SHORT || RM || FIXED_P !== null ? 2 : .16 }, uCenter: { value: new THREE.Vector2(.5, .5) }, uAspect: { value: innerWidth / innerHeight }, uTint: { value: new THREE.Color(0, 0, 0) }, uFlash: { value: 0 }, uGrain: { value: .02 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uReveal, uAspect, uFlash, uGrain; uniform vec2 uCenter; uniform vec3 uTint; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
        c += uTint * (0.35 + 0.65*smoothstep(1.1, .2, length(vUv-.5)));
        c += uFlash * vec3(1., .82, .25) * .6;
        vec2 d = (vUv - .5) * vec2(uAspect, 1.); c *= 1. - .55 * smoothstep(.45, 1.25, length(d));
        c += (h(vUv*vec2(1213.,977.) + fract(uTime)*91.) - .5) * uGrain;
        vec2 q = (vUv - uCenter) * vec2(uAspect, 1.); float r = length(q);
        float m = smoothstep(uReveal, uReveal - .012, r);
        float rim = smoothstep(uReveal - .03, uReveal, r) * m;
        c = mix(vec3(.004,.002,.007), c, m) + rim * vec3(1., .82, .25) * .9;
        gl_FragColor = vec4(c, 1.); }`,
  });
  composer.addPass(grade); composer.addPass(new OutputPass()); bstep();
  // прогрев шейдеров
  camera.position.set(0, 0, 8); camera.lookAt(0, 0, 0); renderer.compile(scene, camera); composer.render(); bstep();

  // ---------- DOM ----------
  const panels = $$('[data-panel]').map(el => ({ el, id: el.dataset.panel, fn: PANELS[el.dataset.panel], chars: [...el.querySelectorAll('.inf .c')], words: [...el.querySelectorAll('.fr')], last: -1 }));
  const labels = $$('.lbl').map(el => ({ el, part: el.dataset.part }));
  const clk = $('#clk'), stp = $('#stp'), vol = $('#vol'), archWords = $$('.arch-w'), railFill = $('.rail-fill'), railSteps = $$('.rail li');
  const spacer = $('.spacer');
  let pTarget = FIXED_P ?? 0, p = pTarget;
  const scrollP = () => { const max = spacer.offsetHeight - innerHeight; return clamp(scrollY / Math.max(1, max)); };
  if (FIXED_P !== null) { requestAnimationFrame(() => scrollTo(0, FIXED_P * (spacer.offsetHeight - innerHeight))); }

  // ---------- курсор и реакции ----------
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(-9, -9);
  let mx = 0, my = 0, smx = 0, smy = 0, hovered = -1, wave = 0, pointerFresh = false, lastInput = performance.now();
  const hv = letters.map(() => ({ x: 0, v: 0 }));
  const tilt = { x: 0, vx: 0, y: 0, vy: 0 };
  const dentP = letters.map(() => new THREE.Vector2());
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; mouse.set(mx, -my); pointerFresh = true; lastInput = performance.now(); }, { passive: true });
  addEventListener('pointerdown', e => { if (e.target.closest('a,button')) return; mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight * 2 - 1)); ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(letters.flatMap(l => [l.userData.front]), false)[0]; if (hit || e.pointerType !== 'mouse') wave = 1; if (hit) { const i = letters.indexOf(hit.object.userData.letter); hv[i].v -= 6; } });
  addEventListener('scroll', () => { lastInput = performance.now(); }, { passive: true });

  // ---------- кадр ----------
  const tmpV = new THREE.Vector3(), tgtV = new THREE.Vector3(), colGold = new THREE.Color(0xffd23f), colFire = new THREE.Color(0xff7a1a), colPink = new THREE.Color(0xff4fa8), colIce = new THREE.Color(0x9bd6ff), colTmp = new THREE.Color(), colV = new THREE.Color(0x7b2cff), fogBase = new THREE.Color(0x0d0714);
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), vs = new THREE.Vector3(), vp = new THREE.Vector3();
  let time = 0, lastT = performance.now(), intro = SHORT || RM || FIXED_P !== null ? 0 : 1, revealT = -1, slowAcc = 0, fastAcc = 0, frameN = 0, skipOdd = false;
  let goodFrames = 0, demoT0 = -1;
  const introCam = { pos: [-.1, .98, 3.1], tgt: [-.05, .92, 0] };

  function frame(now) {
    const dtRaw = (now - lastT) / 1000; lastT = now;
    const dt = Math.min(dtRaw, 1 / 20);
    rafId = RAF(frame);
    // 30 fps в покое
    const idle = now - lastInput > 2500 && Math.abs(pTarget - p) < 1e-4 && preDone && !DEMO;
    if (idle && (skipOdd = !skipOdd)) return;
    const frozen = FIXED_P !== null;
    if (!frozen) time += dt;
    // прелоадер
    let n = 100;
    if (!preDone) {
      n = tickPre(dtRaw);
      if (load.build >= .999) { if (dtRaw < .034) goodFrames++; load.frames = Math.min(1, Math.max(goodFrames / 24, (now - t0) / 4000 * (load.build >= .999 ? 1 : 0))); }
      if (n >= 100 && T_PRE === null) startReveal(now);
    }
    // прогресс
    if (DEMO && preDone) { if (demoT0 < 0) demoT0 = now; const t = (now - demoT0) / 1000; pTarget = demoAt(t); window.__demo = { t, p: pTarget, done: t > 40 }; scrollTo(0, pTarget * (spacer.offsetHeight - innerHeight)); }
    else if (!frozen && preDone) pTarget = scrollP();
    p = frozen || DEMO ? pTarget : p + (pTarget - p) * (1 - Math.exp(-(RM ? 12 : 5) * dt));
    if (Math.abs(pTarget - p) < 1e-5) p = pTarget;
    const S = sceneState(p);
    const kick = frozen || RM ? 0 : Math.exp(-((time * 2) % 1) * 7);           // 120 BPM
    // курсор (сглаженный)
    smx += (mx - smx) * (1 - Math.exp(-3 * dt)); smy += (my - smy) * (1 - Math.exp(-3 * dt));
    // наклон всего предмета к курсору: пружина 38 / 8.5
    const allowHover = !frozen && !RM && !MOBILE && preDone;
    const tx = allowHover ? smx * .14 : 0, ty = allowHover ? smy * .07 : 0;
    tilt.vy += ((tx - tilt.y) * 38 - tilt.vy * 8.5) * dt; tilt.y += tilt.vy * dt;
    tilt.vx += ((ty - tilt.x) * 38 - tilt.vx * 8.5) * dt; tilt.x += tilt.vx * dt;
    root.rotation.set(tilt.x, tilt.y, 0);
    // hover-луч
    if (allowHover && pointerFresh) { pointerFresh = false; ray.setFromCamera(mouse, camera); const hit = ray.intersectObjects(letters.map(l => l.userData.front), false)[0];
      hovered = hit ? letters.indexOf(hit.object.userData.letter) : -1;
      if (hit) { const L = letters[hovered]; L.userData.inner.worldToLocal(tmpV.copy(hit.point)); dentP[hovered].set(tmpV.x, tmpV.y); }
      body.dataset.cursor = hovered >= 0 ? 'tkni' : ''; }
    wave = Math.max(0, wave - dt * 1.4);
    // буквы
    const E = explodeParts(p);
    const chap = [S.fire, S.pink, S.ice];
    colTmp.copy(colGold).lerp(colFire, S.fire).lerp(colPink, S.pink).lerp(colIce, S.ice);
    letters.forEach((L, i) => {
      const P = letterPose(i, p), u = L.userData;
      const bob = frozen || RM ? 0 : Math.sin(time * 1.1 + i * 1.7) * .045 * (1 - S.drop * .5);
      // пружина продавливания (190 / 19); соседи — меньше
      const want = hovered === i ? 1 : hovered >= 0 && Math.abs(hovered - i) === 1 ? .3 : 0;
      hv[i].v += ((want - hv[i].x) * 190 - hv[i].v * 19) * dt; hv[i].x += hv[i].v * dt;
      L.position.set(P.pos[0], P.pos[1] + bob, P.pos[2]);
      L.rotation.set(P.rot[0] + (frozen || RM ? 0 : Math.sin(time * .8 + i) * .04), P.rot[1] + (frozen || RM ? 0 : Math.sin(time * .6 + i * 2) * .06), P.rot[2]);
      L.scale.set(...P.scale);
      u.inner.position.z = -.12 * hv[i].x;
      let inflate = P.inflate * (preDone ? 1 : clamp(n / 100)) * (1 + .03 * kick * (1 + S.pump * 2)) + wave * .12;
      if (!preDone && SHORT) inflate = P.inflate;
      u.mat.userData.u.uInflate.value = Math.max(.02, inflate);
      u.mat.userData.u.uDent.value = Math.max(0, hv[i].x) * (hovered === i ? 1 : 0);
      u.mat.userData.u.uDentP.value.copy(dentP[i]);
      u.mat.color.copy(colTmp);
      u.mat.emissive.copy(colTmp); u.mat.emissiveIntensity = P.glow * .55 + S.drop * .08 * kick + .0;
      u.mat.envMapIntensity = 1.25 * (1 - P.dim * .6);
      // ленточка к сабвуферу
      L.updateMatrixWorld(); u.inner.localToWorld(tmpV.copy(u.valvePos));
      updateRibbon(ribbons[i], tmpV, knot, .25 + i * .05, frozen ? 0 : time, i * 1.3);
    });
    // разлёт S
    const s0 = letters[0].userData;
    s0.front.position.z = E.front; s0.back.position.z = E.back; if (s0.valve) s0.valve.position.x = s0.valvePos.x + E.valve, s0.valve.position.y = s0.valvePos.y + .13 - E.valve * .3;
    s0.seam.material.emissive = s0.seam.material.emissive || new THREE.Color(); s0.seam.material.emissive.setHex(0xffb000); s0.seam.material.emissiveIntensity = S.labels * .6;
    air.material.opacity = E.air * .8;
    for (let i = 0; i < airN; i++) { const b = airB[i]; const k = E.air * (1 + b[3] * 1.2); airP[i * 3] = b[0] * k + Math.sin(time + i) * .02 * E.air; airP[i * 3 + 1] = b[1] * k + (frozen ? 0 : ((time * .15 + b[3]) % 1) * .3 * E.air); airP[i * 3 + 2] = b[2] * k * 2; }
    airG.attributes.position.needsUpdate = true;
    // сабвуфер дышит
    const cz = .035 * kick * (1 + S.pump * 1.6 + S.drop) + wave * .05;
    sub.userData.cone.position.z = cz; sub.userData.led.material.color.setRGB(.6 + kick * .4, .42 + kick * .2, 1);
    pDown.intensity = 4 + kick * 6 + S.shock * 20;
    // браслет
    const tot = wrist.userData.total; wrist.geometry.setDrawRange(0, Math.floor(tot * S.wrist / 3) * 3); wrist.visible = S.wrist > .001;
    wrist.rotation.y = frozen ? 0 : time * .4;
    // конфетти: падают (время) + пролёт + залп (p) + волна клика
    const D = confetti.userData.data, cpos = shock.position;
    for (let i = 0; i < D.length; i++) {
      const d = D[i];
      let y = d.y - (frozen ? 0 : (time * d.s * 2) % 6.5); if (y < -2.2) y += 6.5;
      vp.set(d.x, y, d.z);
      if (S.burst > 0) vp.lerp(tmpV.copy(cpos).addScaledVector(d.dir, d.sp * S.burst), S.burst * (1 - S.burst * .3));
      if (wave > 0) vp.addScaledVector(d.dir, wave * .25);
      ee.set(d.ax + time * d.w, d.ay + time * d.w * .7, 0); qq.setFromEuler(ee);
      vs.setScalar(d.sc); m4.compose(vp, qq, vs); confetti.setMatrixAt(i, m4);
    }
    confetti.instanceMatrix.needsUpdate = true;
    // свет/туман по главам
    const ch = Math.max(...chap);
    colTmp.copy(colV).lerp(colFire, S.fire).lerp(colPink, S.pink).lerp(colIce, S.ice);
    beams.forEach((b, i) => { b.material.uniforms.uColor.value.copy(colTmp); b.material.uniforms.uI.value = b.userData.i * S.beams * (1 + (frozen ? 0 : Math.max(0, Math.sin(time * 9 + i * 2)) * ch * .8)) ; b.rotation.z = (i === 0 ? .32 : i === 1 ? -.28 : 0) + (frozen ? 0 : Math.sin(time * .5 + i) * .12); });
    pL.color.copy(colTmp); scene.fog.color.copy(fogBase).lerp(colTmp, ch * .06);
    scene.fog.density = .045 + ch * .02;
    grade.uniforms.uTint.value.copy(colTmp).multiplyScalar(ch * .05);
    grade.uniforms.uFlash.value = Math.exp(-(((p - .955) / .01) ** 2)) * .8;
    shock.scale.setScalar(1 + S.shock * 9); shock.material.opacity = S.shock > 0 && S.shock < 1 ? (1 - S.shock) * .9 : 0;
    // камера: интро-пролёт из диффузора → поза скролла
    const C = camAt(p, innerWidth / innerHeight);
    if (intro > 0 && revealT >= 0) intro = Math.max(0, 1 - (now - revealT) / 2600);
    const ei = intro > 0 ? 1 - Math.pow(1 - (1 - intro), 3) : 1; // easeOutCubic по прогрессу пролёта
    const k = intro > 0 ? (revealT < 0 ? 0 : ei) : 1;
    camera.position.set(lerp(introCam.pos[0], C.pos[0], k), lerp(introCam.pos[1], C.pos[1], k), lerp(introCam.pos[2], C.pos[2], k));
    tgtV.set(lerp(introCam.tgt[0], C.tgt[0], k), lerp(introCam.tgt[1], C.tgt[1], k), lerp(introCam.tgt[2], C.tgt[2], k));
    if (allowHover) { camera.position.x += smx * .18; camera.position.y -= smy * .1; }
    if (!frozen && !RM) { camera.position.x += Math.sin(time * .21) * .06; camera.position.y += Math.sin(time * .17) * .04; }
    camera.lookAt(tgtV);
    if (Math.abs(camera.fov - C.fov) > .01) { camera.fov = C.fov; camera.updateProjectionMatrix(); }
    // центр круга-раскрытия = экранная позиция диффузора
    if (!preDone) grade.uniforms.uReveal.value = .1 + .22 * clamp(n / 100);   // иллюминатор растёт со счётчиком
    grade.uniforms.uTime.value = frozen ? 0 : time;
    composer.render();
    // ---------- DOM: панели, выноски, шапка ----------
    if (preDone || SHORT) ui(p, S, E);
    // адаптивный DPR
    if (!frozen && preDone && !CAP) {
      if (dtRaw > 1 / 40) { slowAcc += dtRaw; fastAcc = 0; } else { fastAcc += dtRaw; slowAcc = Math.max(0, slowAcc - dtRaw * .5); }
      if (slowAcc > 1 && dprScale > .6) { dprScale -= .12; slowAcc = 0; setDpr(); resize(); }
      if (fastAcc > 4 && dprScale < 1) { dprScale = Math.min(1, dprScale + .06); fastAcc = 0; setDpr(); resize(); }
    }
    window.__fps = (window.__fps || 60) * .95 + (1 / Math.max(dtRaw, .001)) * .05;
  }
  const { updateRibbon } = OBJ;
  let rafId = CAP ? 0 : requestAnimationFrame(frame);
  cancelAnimationFrame(raf0);

  function startReveal(now) {
    preDone = true; revealT = now; body.classList.remove('is-locked'); body.classList.add('is-in');
    try { sessionStorage.setItem('shum-pre', '1'); } catch (e) {}
    pre.classList.add('is-out'); setTimeout(() => pre.remove(), 1400);
    if (grade.uniforms.uReveal.value < 1.9) {
      const g = window.gsap; const u = grade.uniforms.uReveal;
      if (g) g.to(u, { value: 2, duration: 1.5, ease: 'power3.inOut' }); else u.value = 2;
      wave = 1; // басовый удар
    }
    document.dispatchEvent(new CustomEvent('shum:ready'));
  }
  if (FIXED_P !== null || RM) { load.frames = 1; }

  // ---------- UI-слой ----------
  const proj = (obj, local, out) => { obj.localToWorld(out.copy(local)); out.project(camera); return out; };
  const anchors = { front: new THREE.Vector3(.18, .18, .2), seam: new THREE.Vector3(-.5, -.1, 0), valve: new THREE.Vector3(0, -.12, 0), air: new THREE.Vector3(.1, .78, .1) };
  let lastStep = -1, lastClock = '';
  function ui(p, S, E) {
    for (const P of panels) {
      const a = P.fn ? P.fn(p) : 0, ar = Math.round(a * 200) / 200;
      if (ar === P.last) continue; P.last = ar;
      P.el.style.opacity = ar; P.el.style.visibility = ar < .01 ? 'hidden' : 'visible';
      P.el.style.setProperty('--a', ar);
      // «Надув» заголовка — от альфы панели, обратимо
      const nC = P.chars.length;
      P.chars.forEach((c, i) => { const t = clamp(ar * 1.7 - i / Math.max(nC, 1) * .7); const e = t >= 1 ? 1 : t <= 0 ? 0 : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * 2.0944 * .9) + 1;
        c.style.transform = `scale(${lerp(.92, 1, t)}, ${lerp(.15, 1, e)})`; c.style.filter = t < 1 ? `blur(${((1 - t) * 8).toFixed(1)}px)` : 'none'; });
      // Focus Reveal: плоскость фокуса бежит по словам
      const nW = P.words.length;
      P.words.forEach((w, i) => { const f = clamp(ar * 1.6 - i / Math.max(nW, 1) * .6); w.style.filter = f < 1 ? `blur(${((1 - f) * 7).toFixed(1)}px)` : 'none'; w.style.opacity = .15 + .85 * f; w.style.transform = `scale(${(1.1 - .1 * f).toFixed(3)})`; });
    }
    // выноски разлёта
    const L0 = letters[0].userData;
    for (const l of labels) {
      const host = l.part === 'front' ? L0.front : l.part === 'seam' ? L0.seam : l.part === 'valve' ? (L0.valve || L0.inner) : L0.inner;
      proj(host, anchors[l.part], tmpV);
      const x = (tmpV.x * .5 + .5) * innerWidth, y = (-tmpV.y * .5 + .5) * innerHeight;
      const left = l.el.classList.contains('left');
      const colX = left ? innerWidth * .2 + 40 : innerWidth * .8 - 40 - 140; const lead = Math.max(24, Math.abs(x - colX));
      l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; l.el.style.setProperty('--lead', lead.toFixed(0) + 'px');
      l.el.style.opacity = S.labels; l.el.style.visibility = S.labels < .01 ? 'hidden' : 'visible';
    }
    // процесс: рельса
    if (railFill) { railFill.style.transform = `scaleX(${S.wrist.toFixed(4)})`; railSteps.forEach((li, i) => li.classList.toggle('on', S.steps[i] > .5)); }
    archWords.forEach((w, i) => { const v = [S.fire, S.pink, S.ice][i]; w.style.opacity = v; w.style.transform = `translate(-50%,-50%) scale(${(.9 + v * .1).toFixed(3)}, ${(.3 + .7 * v).toFixed(3)})`; });
    // шапка: часы ночи, шаг, громкость
    const c = clockAt(p); if (c !== lastClock && clk) { clk.textContent = c; lastClock = c; }
    const si = segIndex(p); if (si !== lastStep && stp) { stp.textContent = String(si + 1).padStart(2, '0'); lastStep = si; }
    if (vol) vol.style.transform = `scaleX(${p.toFixed(4)})`;
  }

  // ---------- resize / visibility ----------
  function resize() { renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); grade.uniforms.uAspect.value = innerWidth / innerHeight; }
  addEventListener('resize', resize); resize();
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(rafId); else { lastT = performance.now(); rafId = requestAnimationFrame(frame); } });
  if (SHORT || RM || FIXED_P !== null) { load.frames = 1; load.fonts = 1; shown = 100; startReveal(performance.now()); }
  window.__shum = { get p() { return p; }, renderer, scene, camera };
  if (FIXED_P === null && !location.hash) scrollTo(0, 0);
  // страховка: после раскрытия hero-текст и CTA гарантированно видимы
  document.addEventListener('shum:ready', () => setTimeout(() => { if (p < .03) { const h = document.querySelector('.p-hero'); h.style.opacity = 1; h.style.visibility = 'visible'; h.querySelectorAll('.c').forEach(c => { if (parseFloat(getComputedStyle(c).opacity) < .9) { c.style.opacity = 1; c.style.transform = 'none'; c.style.filter = 'none'; } }); } }, 2600));
  if (CAP) { if (window.gsap) window.gsap.ticker.remove(window.gsap.updateRoot);
    window.__step = dt => { VT += dt * 1000; if (window.gsap) window.gsap.updateRoot(VT / 1000); frame(VT); return { p, pre: preDone, demo: window.__demo || null }; };
    window.__capReady = true; }
}
