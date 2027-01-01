/* What the page does: language, the first screen, the paper on the desk, the films, and the walk down the street. */
(() => {
  'use strict';
  const UPWORK = '';      // the address of the Upwork profile goes between the quotes
  const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)], H = document.documentElement, Q = new URLSearchParams(location.search), calm = matchMedia('(prefers-reduced-motion: reduce)');
  H.classList.add('js');
  const still = () => calm.matches || Q.has('still'), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  /* ---------- language ---------- */
  const TITLES = { en: 'Jeffrey Loureiro | AI and automation for small businesses', fr: 'Jeffrey Loureiro | IA et automatisation pour petites entreprises' };
  const speak = (l, keep) => { H.lang = l; document.title = TITLES[l]; $$('.lang button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.l === l)); if (keep) try { localStorage.setItem('jl.lang', l); } catch (e) { /* private window */ } if (ready) { layout(); deskDraw(1); } };
  let ready = false, saved = null; try { saved = localStorage.getItem('jl.lang'); } catch (e) { /* private window */ }
  $$('.lang button').forEach((b) => b.addEventListener('click', () => speak(b.dataset.l, true)));

  /* ---------- the Upwork buttons ---------- */
  const toast = $('#toast'); let toastT = 0;
  $$('[data-hire]').forEach((a) => { if (UPWORK) { a.href = UPWORK; a.target = '_blank'; a.rel = 'noopener'; return; } a.addEventListener('click', (e) => { e.preventDefault(); toast.textContent = H.lang === 'fr' ? "Mon profil Upwork arrive bientôt. Ce bouton y mènera." : 'My Upwork profile is coming soon. This button will open it.'; toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('on'), 3500); }); });

  /* ---------- the paper on the desk ---------- */
  const SHARE = [[8, 2], [7, 3], [7, 3], [6, 4], [0, 0]], desk = $('#desk'), dg = desk.getContext('2d'), { R, tiny, tinyW } = World; let pick = 0, deskAt = 0;
  const page = (x, y, c) => { R(dg, '#b9a988', x, y + 2, 22, 1); R(dg, '#fffaf0', x, y, 22, 2); R(dg, c, x + 3, y, 6, 1); R(dg, '#c8d3e6', x + 11, y, 7, 1); };
  function deskDraw(k) {
    const fr = H.lang === 'fr'; R(dg, '#24407a', 0, 0, 186, 64); for (let y = 3; y < 50; y += 8) for (let x = (y >> 3) & 1 ? 4 : 10; x < 186; x += 12) R(dg, '#2b4a8b', x, y, 2, 2);
    R(dg, '#8a5230', 0, 52, 186, 12); R(dg, '#b9713f', 0, 50, 186, 3); R(dg, '#6f4028', 0, 62, 186, 2); for (let x = 9; x < 186; x += 31) R(dg, '#7a4629', x, 56, 14, 1);
    const tray = (x, name, c, d) => { R(dg, d, x, 41, 34, 9); R(dg, c, x, 41, 34, 2); R(dg, c, x, 41, 2, 9); R(dg, c, x + 32, 41, 2, 9); tiny(dg, name, x + 17 - (tinyW(name) >> 1), 54, '#ffe6a6'); };
    const [ai, you] = SHARE[pick], all = 10, mv = ai + you, col = ['#d8402f', '#3f74c4', '#58ab4c', '#f7c53b']; const at = [82, 15, 137], put = [0, 0, 0], fly = [];
    for (let i = 0; i < all; i++) { const to = i < mv ? ((i * you) % mv < you ? 2 : 1) : 0, t = clamp(k * 1.9 - (i / Math.max(1, mv)) * 0.9, 0, 1), c = col[i % 4]; if (!to || t <= 0) put[0]++; else if (t >= 1) put[to]++; else fly.push([to, t, c]); }
    for (let i = 0; i < put[0]; i++) page(at[0] + [0, 1, -1, 0, 2][i % 5], 47 - i * 3, col[(all - 1 - i) % 4]); for (const s of [1, 2]) for (let i = 0; i < put[s]; i++) page(at[s] - 3 + [0, 1, 0, 2][i % 4], 41 - i * 3, col[i % 4]);
    tray(10, fr ? 'IA' : 'AI', '#8cc4b0', '#4b8a83'); tray(132, fr ? 'VOUS' : 'YOU', '#ffb08a', '#b8432f'); for (const [to, t, c] of fly) { const e = smooth(t), x0 = at[0], x1 = at[to] - 3; page(x0 + (x1 - x0) * e, 22 + (16 * e) - Math.sin(t * Math.PI) * 18, c); }
  }
  const deskRun = (now) => { const k = clamp((now - deskAt) / 1500, 0, 1); deskDraw(k); if (k < 1) requestAnimationFrame(deskRun); };
  $('#menu').addEventListener('change', (e) => { pick = +e.target.value; $$('#plans dl').forEach((d, i) => d.classList.toggle('on', i === pick)); if (still()) return deskDraw(1); const was = deskAt && performance.now() - deskAt < 1500; deskAt = performance.now(); if (!was) requestAnimationFrame(deskRun); });

  /* ---------- the films play only while you can see them ---------- */
  const films = new IntersectionObserver((L) => L.forEach(({ target: v, isIntersecting: on }) => { if (on && !still()) v.play().catch(() => {}); else v.pause(); }), { threshold: 0.35 }); $$('video').forEach((v) => films.observe(v));

  /* ---------- the street ---------- */
  const hero = new World.View($('#hero')), walk = new World.View($('#street')), stage = $('#stage'), tell = $('#tell'), road = $('#walk'), says = $$('.says article'), heads = $$('.heads h2'), LAST = says.length - 1;
  const PLACE = [118, 392, 700, 950, 1190, 1530, 1530, 1620, 1620]; let stop = -1, seen = { hero: true, walk: false };
  const layout = () => {
    const w = innerWidth, h = innerHeight, set = (k, v) => H.style.setProperty(k, v); hero.resize(); walk.resize(); const S = hero.S, bar = $('#bar').offsetHeight; set('--S', S); set('--d', (w < 700 ? 2 : 3) + 'px'); set('--t2', w < 420 ? 2.5 : w < 700 ? 3 : S >= 5 ? 5 : 4);
    const top = (el) => el.getBoundingClientRect(), under = (v, box, area) => { v.under = Math.ceil((top(area).bottom - top(box).top) / v.S) + 13; return v.VH - v.under; };
    let gy = under(hero, $('#herobox'), $('#top')); const right = (100 - hero.cam) * S, roomy = w - right >= 500; set('--tower', roomy ? right + 'px' : '0px'); hero.clear = walk.clear = Math.ceil(bar / S); walk.cloudTop = walk.clear + 3;
    // the title takes the largest size that clears the roofs
    const h1 = $('h1'), foot = () => (top(h1).bottom - top($('#top')).top) / S, roof = gy - (roomy ? 79 : 72); for (const t of [S + 1, S, 4, 3.5, 3, 2.5]) { if (t > S + 1) continue; set('--t1', t); const line = document.createRange(); line.selectNodeContents(h1); const end = line.getBoundingClientRect().right / S + hero.cam, clock = end > 344 && foot() > gy - 112; if (foot() <= roof && !clock && h1.scrollWidth <= h1.clientWidth) break; }
    hero.cloudTop = Math.ceil(foot()) + 3; hero.floors = clamp(Math.floor((gy - 63 - (roomy ? bar / S : foot())) / 9), 2, 14); gy = under(walk, tell, stage); walk.floors = clamp(Math.floor((gy - 63 - bar / S) / 9), 2, 14); walk.night = null; PLACE[7] = PLACE[8] = walk.VW > 300 ? 1620 : 1765; trees(S); edge(S); onScroll(); hero.draw(performance.now(), true); if (seen.walk) walk.draw(performance.now(), true);
  };
  const edge = (S) => { const c = $('#edge'), w = Math.ceil(innerWidth / S), h = 20; c.width = w; c.height = h; c.style.height = h * S + 'px'; const g = c.getContext('2d'); R(g, '#1d4380', 0, 0, w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (World.bay(x, y) >= (y + 0.5) / h) R(g, '#0d3a3a', x, y, 1, 1); };
  const trees = (S) => { const c = $('#trees'), w = Math.ceil(innerWidth / S) + 1, h = 46, g = World.sheet(w, h), q = World.rnd(11); for (let row = 0; row < 2; row++) for (let x = -4; x < w + 8; x += 7 + q() * (row ? 9 : 13)) World.spruce(g, Math.round(x), h + (row ? 3 : 0), Math.round(row ? 17 + q() * 12 : 27 + q() * 17), 1, row ? 1 : 0); R(g, '#0d3a3a', 0, h - 4, w, 4); c.width = w; c.height = h; c.style.height = h * S + 'px'; c.style.width = w * S + 'px'; c.getContext('2d').drawImage(g.ink(), 0, 0); };
  const onScroll = () => {
    $('#bar').classList.toggle('solid', scrollY > innerHeight * 0.5);
    const r = road.getBoundingClientRect(), len = r.height - stage.offsetHeight, p = clamp(-r.top / len, 0, 1) * LAST, i = Math.min(LAST - 1, Math.floor(p)), e = smooth((p - i - 0.18) / 0.64), at = Math.round(p);
    walk.to = still() ? PLACE[at] : PLACE[i] + (PLACE[i + 1] - PLACE[i]) * e; walk.step = p > 6.5 ? 2 : p > 5.5 ? 1 : p > 3.6 ? 0 : -1; walk.eve = still() ? (at === LAST ? 1 : 0) : smooth((p - 7.3) / 0.55);
    if (at !== stop) { stop = at; says.forEach((a, n) => a.classList.toggle('on', n === at)); heads.forEach((a) => a.classList.toggle('on', at >= +a.dataset.from && at <= +a.dataset.to)); $('#count').textContent = at + 1 + ' / ' + (LAST + 1); tell.classList.toggle('last', at === LAST); $('#back').disabled = !at; $('#next').disabled = at === LAST; }
  };
  const go = (n) => { const r = road.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + ((r.height - stage.offsetHeight) * clamp(n, 0, LAST)) / LAST, behavior: still() ? 'auto' : 'smooth' }); };
  $('#next').addEventListener('click', () => go(stop + 1)); $('#back').addEventListener('click', () => go(stop - 1));
  $$('a[href="#story"],a[href="#grow"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(+$(a.getAttribute('href')).dataset.stop); history.replaceState(null, '', a.getAttribute('href')); }));
  new IntersectionObserver((L) => L.forEach((x) => { seen[x.target === road ? 'walk' : 'hero'] = x.isIntersecting; })).observe(road); const io = new IntersectionObserver((L) => L.forEach((x) => { seen.hero = x.isIntersecting; })); io.observe($('#top'));
  let lastT = 0; const loop = (now) => { requestAnimationFrame(loop); if (document.hidden || now - lastT < 15) return; if (still()) { if (now - lastT < 120) return; } lastT = now; if (seen.hero) hero.draw(now, still()); if (seen.walk) walk.draw(now, still()); };
  const first = Q.get('lang') || saved; ready = true; speak(first === 'fr' ? 'fr' : 'en'); addEventListener('scroll', onScroll, { passive: true }); let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layout, 120); }); document.fonts.ready.then(layout); requestAnimationFrame(loop);
  if (/^#(story|grow|hire)$/.test(location.hash)) setTimeout(() => go(+$(location.hash).dataset.stop), 60);
  window.__page = { hero, walk, go };
})();
