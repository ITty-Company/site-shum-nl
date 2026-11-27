// SHUM — общее для всех страниц: меню-эквалайзер, шторка «Эквалайзер», курсор «Громкость», «Надув» заголовков, футер, формы.
import { MK } from '../vendor/motion-kit.js';
const I = JSON.parse(document.getElementById('i18n').textContent);
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FINE = matchMedia('(pointer: fine)').matches;
const Q = new URLSearchParams(location.search);
const g = window.gsap, ST = window.ScrollTrigger;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const IS_INDEX = document.body.classList.contains('pg-index');
const STILL = IS_INDEX && (Q.has('p') || Q.get('demo') === '1');
g.registerPlugin(...[ST, window.ScrambleTextPlugin, window.DrawSVGPlugin].filter(Boolean));

// ---------- motion-kit (reveal, marquee, horizontal, stack, tilt, magnetic, count, speed, bg, split) ----------
if (!STILL) MK.init();
const lenis = MK.lenis;
if (IS_INDEX && lenis && document.body.classList.contains('is-locked')) lenis.stop();
document.addEventListener('shum:ready', () => { lenis && lenis.start(); heroInflate(); });

// ---------- «Надув» заголовков ----------
function inflateChars(chars, d = 0) {
  return g.timeline({ delay: d })
    .to(chars, { scaleY: 1, scaleX: 1, opacity: 1, filter: 'blur(0px)', x: 0, duration: 1.15, ease: 'elastic.out(1,.45)', stagger: .032, overwrite: true })
    .to(chars, { keyframes: [{ filter: 'brightness(1.9)', duration: .12 }, { filter: 'brightness(1)', duration: .3 }], stagger: .03 }, .25); // блик бежит по буквам
}
function deflateChars(chars) {
  return g.to(chars, { scaleY: .15, scaleX: .94, opacity: .35, filter: 'blur(6px)', x: () => g.utils.random(-3, 3), duration: .45, ease: 'power2.in', stagger: .015, overwrite: true });
}
if (!RM) $$('[data-inflate]').forEach(el => {
  if (el.closest('.copy')) return;               // на index панели надувает сцена (от скролла)
  const chars = $$('.c', el); g.set(chars, { scaleY: .15, scaleX: .92, opacity: .35, filter: 'blur(8px)' });
  ST.create({ trigger: el, start: 'top 90%', end: 'bottom top', onEnter: () => inflateChars(chars), onEnterBack: () => inflateChars(chars), onLeaveBack: () => deflateChars(chars) });
});
function heroInflate() { if (RM) return; const ch = $$('.p-hero .c'); g.fromTo(ch, { scaleY: .15, scaleX: .92, filter: 'blur(8px)', opacity: .35 }, { scaleY: 1, scaleX: 1, filter: 'blur(0px)', opacity: 1, duration: 1.3, ease: 'elastic.out(1,.45)', stagger: .03, delay: .5, clearProps: 'filter' }); }
if (RM && IS_INDEX) document.addEventListener('DOMContentLoaded', () => {});

// ---------- меню ----------
const btn = $('.hd-menu'), menu = $('#menu');
function setMenu(open) {
  btn.setAttribute('aria-expanded', open); document.body.classList.toggle('menu-open', open);
  if (open) { menu.hidden = false; requestAnimationFrame(() => menu.classList.add('is-open')); lenis && lenis.stop();
    if (!RM) g.fromTo($$('.ml', menu), { scaleY: .15, opacity: 0 }, { scaleY: 1, opacity: 1, duration: .9, ease: 'elastic.out(1,.5)', stagger: .05 });
    $('a', menu).focus(); $('.mono', btn).textContent = I.close; }
  else { menu.classList.remove('is-open'); menu.hidden = true; lenis && !document.body.classList.contains('is-locked') && lenis.start(); $('.mono', btn).textContent = I.menu; btn.focus(); }
}
btn.addEventListener('click', () => setMenu(btn.getAttribute('aria-expanded') !== 'true'));
addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) setMenu(false); });
menu.addEventListener('keydown', e => { if (e.key !== 'Tab') return; const f = $$('a', menu); if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); btn.focus(); } });

// ---------- шторка «Эквалайзер» ----------
const cur = $('.eq-curtain'), bars = $$('.eq-bars i', cur), elogo = $('.eq-logo', cur);
const amp = bars.map((_, i) => .55 + .45 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * .6)));
if (document.documentElement.classList.contains('eq-in')) {
  try { sessionStorage.removeItem('shum-eq'); } catch (e) {}
  if (RM) { g.to(cur, { opacity: 0, duration: .4, onComplete: () => { document.documentElement.classList.remove('eq-in'); g.set(cur, { opacity: 1 }); } }); }
  else {
    g.timeline({ onComplete: () => { document.documentElement.classList.remove('eq-in'); g.set([bars, elogo], { clearProps: 'all' }); } })
      .to(elogo, { scale: 0, duration: .35, ease: 'back.in(2)' }, .05)
      .to(bars, { yPercent: 100, duration: .7, ease: 'power3.in', stagger: { each: .018, from: 'random' } }, .15);
  }
}
function leave(href) {
  try { sessionStorage.setItem('shum-eq', '1'); } catch (e) {}
  cur.style.visibility = 'visible';
  if (RM) { g.fromTo(cur, { opacity: 0 }, { opacity: 1, duration: .25, onComplete: () => location.href = href }); g.set(bars, { scaleY: 1 }); return; }
  const tl = g.timeline({ onComplete: () => { location.href = href; } });
  bars.forEach((b, i) => tl.fromTo(b, { scaleY: 0, yPercent: 0 }, { keyframes: [{ scaleY: amp[i], duration: .32, ease: 'power3.out' }, { scaleY: amp[i] * .55, duration: .12 }, { scaleY: 1, duration: .26, ease: 'power3.inOut' }] }, i * .008 + (i % 3) * .02));
  tl.fromTo(elogo, { scale: 0, y: 40 }, { scale: 1, y: 0, duration: .45, ease: 'back.out(2.2)' }, .4).to(elogo, { y: -14, duration: .12, yoyo: true, repeat: 1 }, .78);
}
document.addEventListener('click', e => {
  const a = e.target.closest('a'); if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  const href = a.getAttribute('href'); if (!href || a.target === '_blank' || href.startsWith('#') || href.startsWith('mailto:') || a.hasAttribute('download')) return;
  const u = new URL(a.href, location.href); if (u.origin !== location.origin) return;
  if (u.pathname === location.pathname && u.hash) return;
  e.preventDefault(); if (!menu.hidden) { menu.classList.remove('is-open'); }
  leave(u.href);
});
addEventListener('pageshow', e => { if (e.persisted) { document.documentElement.classList.remove('eq-in'); cur.style.visibility = ''; g.set([bars, elogo], { clearProps: 'all' }); } });

// ---------- курсор «Громкость» ----------
const c = $('.cur');
if (FINE && c && !RM) {
  const cx = g.quickTo(c, 'x', { duration: .22, ease: 'power3' }), cy = g.quickTo(c, 'y', { duration: .22, ease: 'power3' });
  const cb = $$('.cur-eq i', c), ct = $('.cur-t', c);
  let lx = 0, ly = 0, sp = 0, mode = '';
  addEventListener('pointermove', e => { c.classList.add('on'); cx(e.clientX); cy(e.clientY); sp = Math.min(1, sp + Math.hypot(e.clientX - lx, e.clientY - ly) / 140); lx = e.clientX; ly = e.clientY;
    const t = e.target.closest && e.target.closest('a,button,label.opt,[data-cursor]'); const m = t ? 'link' : document.body.dataset.cursor === 'tkni' ? 'poke' : '';
    if (m !== mode) { mode = m; c.classList.toggle('is-link', m === 'link'); c.classList.toggle('is-poke', m === 'poke'); ct.textContent = m === 'link' ? I.cur_go : m === 'poke' ? I.cur_poke : ''; } }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => c.classList.remove('on')); addEventListener('pointerdown', () => c.classList.add('is-down')); addEventListener('pointerup', () => c.classList.remove('is-down'));
  g.ticker.add(() => { sp *= .92; const t = performance.now() / 1000; cb.forEach((b, i) => { b.style.transform = `scaleY(${(.2 + sp * (.5 + .5 * Math.abs(Math.sin(t * 9 + i * 1.9)))).toFixed(3)})`; });
    if (mode === '' && document.body.dataset.cursor === 'tkni') { mode = 'poke'; c.classList.add('is-poke'); ct.textContent = I.cur_poke; }
    else if (mode === 'poke' && document.body.dataset.cursor !== 'tkni') { mode = ''; c.classList.remove('is-poke'); ct.textContent = ''; } });
}

// ---------- футер: вордмарк надувается/сдувается от скролла ----------
const fw = $('.ft-word');
if (fw && !RM) g.fromTo(fw, { scaleY: .3, scaleX: .94 }, { scaleY: 1, scaleX: 1, ease: 'none', scrollTrigger: { trigger: '.ft', start: 'top bottom', end: 'bottom bottom', scrub: .6 } });
$$('[data-top]').forEach(b => b.addEventListener('click', () => lenis ? lenis.scrollTo(0, { duration: 1.6 }) : scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' })));

// ---------- мелочи страниц ----------
$$('[data-scramble]').forEach(el => { if (RM || !window.ScrambleTextPlugin) return; ST.create({ trigger: el, start: 'top 85%', onEnter: () => g.to(el, { duration: 1.4, scrambleText: { text: el.dataset.scramble, chars: '0123456789.', speed: .5 } }) }); });
$$('.r-line').forEach(p => { if (RM || !window.DrawSVGPlugin) return; g.fromTo(p, { drawSVG: '0%' }, { drawSVG: '100%', ease: 'none', scrollTrigger: { trigger: '.pl-route', start: 'top 75%', end: 'center 45%', scrub: true } });
  g.from('.r-pt', { scale: 0, transformOrigin: '50% 50%', stagger: .3, ease: 'back.out(2)', scrollTrigger: { trigger: '.pl-route', start: 'top 70%' } }); });
$$('[data-copy]').forEach(b => b.addEventListener('click', async () => { const t = b.parentElement.querySelector('.toast'); try { await navigator.clipboard.writeText(b.dataset.copy); t.textContent = I.copied; } catch (e) { t.textContent = I.copy_err; } setTimeout(() => t.textContent = '', 2400); }));
// typing-точки в чате пропадают, когда переписка доехала
const typing = $('.typing'); if (typing && !RM) ST.create({ trigger: '.chat', start: 'bottom 70%', onEnter: () => g.to(typing, { opacity: 0, duration: .3 }), onLeaveBack: () => g.to(typing, { opacity: 1, duration: .3 }) });

// ---------- конструктор браслета ----------
const form = $('#band-form');
if (form) {
  const band = $('#band'), msg = $('.bi-msg', form);
  const upd = () => {
    const city = form.querySelector('[name=city]:checked'), who = form.querySelector('[name=who]:checked');
    $('#b-city').textContent = city ? city.nextElementSibling.querySelector('b').textContent : 'SHUM';
    $('#b-date').textContent = city ? city.dataset.date + ' · ' + (city.dataset.open === '1' ? '23:00' : '…') : '—.—';
    $('#b-who').textContent = who ? '×' + (who.value === '3' ? '3+' : who.value) : '×?';
    band.classList.remove('pop'); void band.offsetWidth; band.classList.add('pop');
    msg.className = 'bi-msg'; msg.textContent = city && city.dataset.open === '0' ? I.bi_soon : '';
  };
  form.addEventListener('change', upd);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const city = form.querySelector('[name=city]:checked'), who = form.querySelector('[name=who]:checked');
    if (!city || !who) { msg.className = 'bi-msg'; msg.textContent = I.bi_err; (form.querySelector(!city ? '[name=city]' : '[name=who]')).focus(); return; }
    if (city.dataset.open === '0') { msg.className = 'bi-msg'; msg.textContent = I.bi_soon; window.open(I.ig, '_blank', 'noopener'); return; }
    msg.className = 'bi-msg ok'; msg.textContent = '→ Weeztix'; window.open(I.tickets, '_blank', 'noopener');
  });
}
// ---------- счётчик до ближайшей ночи (bilety) ----------
const cd = $('[data-cd]');
if (cd) { const end = Date.parse(cd.dataset.cd), el = k => $('.cd-' + k, cd);
  const tick = () => { let s = Math.max(0, Math.floor((end - Date.now()) / 1000)); if (!s) { $('.cd-l', cd).textContent = cd.dataset.done; }
    const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sc = s % 60;
    [['d', d], ['h', h], ['m', m], ['s', sc]].forEach(([k, v]) => { const e = el(k); const t = String(v).padStart(2, '0'); if (e.textContent !== t) { e.textContent = t; if (!RM && k !== 's') g.fromTo(e, { scaleY: .3 }, { scaleY: 1, duration: .8, ease: 'elastic.out(1,.45)' }); } }); };
  tick(); setInterval(tick, 1000); }
// ---------- шаги билета: линия заливается скроллом, шаги загораются ----------
const stl = $('.st-line i');
if (stl) { const lis = $$('.st li'); const vert = matchMedia('(max-width:760px)').matches;
  const upd = p => { stl.style.transform = vert ? `scaleY(${p})` : `scaleX(${p})`; lis.forEach((li, i) => li.classList.toggle('on', p >= (i + .5) / lis.length - .15)); };
  if (RM) upd(1); else ST.create({ trigger: '.bi-steps', start: 'top 70%', end: 'bottom 60%', scrub: true, onUpdate: s => upd(s.progress) }); }
addEventListener('load', () => ST && ST.refresh());
