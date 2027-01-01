/* What the page does: language, the clock in Montréal, messages, the worked examples, the films, and the walk down the street. */
(() => {
  'use strict';
  const UPWORK = 'https://www.upwork.com/freelancers/~01a023feb74bdee6af';      // the address of the Upwork profile goes between the quotes: every button then opens it
  const HOURS = { from: 9, to: 17 };      // work hours in Montréal, Monday to Friday
  const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)], H = document.documentElement, Q = new URLSearchParams(location.search), calm = matchMedia('(prefers-reduced-motion: reduce)');
  H.classList.add('js');
  const still = () => calm.matches || Q.has('still'), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, fr = () => H.lang === 'fr', say = (en, f) => (fr() ? f : en);

  /* ---------- language ---------- */
  const TITLES = { en: 'Jeffrey Loureiro | AI and automation for small businesses', fr: 'Jeffrey Loureiro | IA et automatisation pour petites entreprises' };
  const speak = (l, keep) => { H.lang = l; document.title = TITLES[l]; $$('.lang button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.l === l)); if (keep) try { localStorage.setItem('jl.lang', l); } catch (e) { /* private window */ } clock(); if (ready) layout(); };
  let ready = false, drawn = false, saved = null; try { saved = localStorage.getItem('jl.lang'); } catch (e) { /* private window */ }
  $$('.lang button').forEach((b) => b.addEventListener('click', () => speak(b.dataset.l, true)));

  /* ---------- the time in Montréal, and whether I am at my desk ---------- */
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], here = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Toronto', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
  const montreal = (d = new Date()) => { const p = Object.fromEntries(here.formatToParts(d).map((x) => [x.type, x.value])); return { day: DAYS.indexOf(p.weekday), h: +p.hour % 24, m: +p.minute }; };
  const status = ({ day, h, m }) => {
    const work = day > 0 && day < 6, on = work && h >= HOURS.from && h < HOURS.to, mm = String(m).padStart(2, '0');
    const time = say((h % 12 || 12) + ':' + mm + (h < 12 ? ' AM' : ' PM') + ' in Montréal, Eastern Time', h + ' h ' + mm + ' à Montréal, heure de l’Est');
    const back = work && h < HOURS.from ? say('back at 9:00 AM', 'de retour à\u00a09\u00a0h') : day >= 5 || (day === 0) ? (day === 0 ? say('back tomorrow at 9:00 AM', 'de retour demain à\u00a09\u00a0h') : say('back Monday at 9:00 AM', 'de retour lundi à\u00a09\u00a0h')) : say('back tomorrow at 9:00 AM', 'de retour demain à\u00a09\u00a0h');
    return { on, time, state: on ? say('Available now', 'Disponible maintenant') : say('Away now, ' + back, 'Absent pour l’instant, ' + back) };
  };
  const clock = () => { const s = status(montreal()); $$('[data-now]').forEach((li) => { li.classList.toggle('on', s.on); for (const [k, v] of [['[data-state]', s.state], ['[data-time]', s.time]]) { const e = $(k, li); if (e.textContent !== v) e.textContent = v; } }); };
  setInterval(clock, 5000); document.addEventListener('visibilitychange', clock);

  /* ---------- hire me, and send me a message: both go through Upwork ---------- */
  const toast = $('#toast'), box = $('#msg'), text = $('#msgt'), who = $('#msgn'), told = $('#told'); let toastT = 0, pick = 0, mine = '';
  $$('[data-hire]').forEach((a) => { if (UPWORK) { a.href = UPWORK; a.target = '_blank'; a.rel = 'noopener'; return; } a.addEventListener('click', (e) => { e.preventDefault(); toast.textContent = say('My Upwork profile is coming soon.\nThis button will open it.', 'Mon profil Upwork arrive bientôt.\nCe bouton y mènera.'); toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('on'), 3500); }); });
  const OPENERS = [['I lose too much time following up with people.', 'Je perds trop de temps à relancer les gens.'], ['I lose too much time copying from one form to another.', 'Je perds trop de temps à recopier d’un formulaire à l’autre.'], ['I answer the same questions again and again.', 'Je réponds toujours aux mêmes questions.'], ['I never get around to posting online.', 'Je n’arrive jamais à publier en ligne.'], ['Honestly, my whole week gets eaten up.', 'Honnêtement, toute ma semaine y passe.']];
  $$('[data-msg]').forEach((b) => b.addEventListener('click', () => { const start = b.dataset.msg === 'pick' ? OPENERS[pick][+fr()] + '\n' : ''; if (start && (!text.value.trim() || text.value === mine)) text.value = mine = start; told.textContent = ''; $('#msgcopy').textContent = UPWORK ? say('Copy and open Upwork', 'Copier et ouvrir Upwork') : say('Copy my message', 'Copier mon message'); box.showModal(); text.focus(); text.setSelectionRange(text.value.length, text.value.length); }));
  box.addEventListener('click', (e) => { if (e.target === box) { const r = box.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) box.close(); } });
  const copy = async (t) => { try { await navigator.clipboard.writeText(t); return true; } catch (e) { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; box.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { /* no copying here */ } a.remove(); return ok; } };
  $('#msgcopy').addEventListener('click', async () => {
    const t = text.value.trim(), n = who.value.trim(); told.className = 'told'; if (!t) { told.classList.add('no'); told.textContent = say('Write a few words first.', 'Écrivez d’abord quelques mots.'); return text.focus(); }
    const ok = await copy(say('Hi Jeffrey' + (n ? ', this is ' + n : '') + '. ', 'Bonjour Jeffrey' + (n ? ', ici ' + n : '') + '. ') + t); if (!ok) { told.classList.add('no'); told.textContent = say('I could not copy it.\nSelect the text and copy it yourself.', 'Impossible de copier.\nSélectionnez le texte et copiez-le vous-même.'); return text.select(); }
    told.textContent = UPWORK ? say('Copied.\nPaste it into your message on Upwork.', 'Copié.\nCollez-le dans votre message sur Upwork.') : say('Copied, but not sent yet.\nMy Upwork profile opens here soon.', 'Copié, mais pas encore envoyé.\nMon profil Upwork s’ouvrira bientôt ici.'); if (UPWORK) window.open(UPWORK, '_blank', 'noopener');
  });

  /* ---------- one worked example at a time ---------- */
  $('#menu').addEventListener('change', (e) => { pick = +e.target.value; $$('#plans>article').forEach((d, i) => d.classList.toggle('on', i === pick)); });

  /* ---------- the films play only while you can see them ---------- */
  const films = new IntersectionObserver((L) => L.forEach(({ target: v, isIntersecting: on }) => { if (on && !still()) v.play().catch(() => {}); else v.pause(); }), { threshold: 0.35 }); $$('video').forEach((v) => films.observe(v));

  /* ---------- the stills slide past as you scroll ---------- */
  const soon = new IntersectionObserver((L) => L.forEach((x) => { if (x.isIntersecting) { $$('img', x.target).forEach((i) => { i.loading = 'eager'; }); soon.unobserve(x.target); } }), { rootMargin: '1200px 0px' }); $$('.reel').forEach((r) => soon.observe(r));
  const reels = $$('.reel'), slide = () => { const h = innerHeight; for (const r of reels) { const b = r.getBoundingClientRect(); if (b.bottom < -80 || b.top > h + 80) continue; const p = clamp((h - b.top) / (h + b.height), 0, 1), k = r.firstElementChild, far = k.scrollWidth - r.clientWidth; k.style.transform = 'translate3d(' + -Math.round(far * (r.classList.contains('back') ? 1 - p : p)) + 'px,0,0)'; } };

  /* ---------- the street ---------- */
  const { R } = World, hero = new World.View($('#hero')), walk = new World.View($('#street')), stage = $('#stage'), tell = $('#tell'), road = $('#walk'), says = $$('.says article'), heads = $$('.heads h2'), LAST = says.length - 1;
  const PLACE = [178, 588, 1120, 1690, 1930, 2300, 2300, 2436, 2436]; let stop = -1, seen = { hero: true, walk: false };
  // my face, as the street draws it
  const face = () => { const f = World.figure(World.JEFF), g = $('#face').getContext('2d'), sky = World.SKY.winter; for (let y = 0; y < 40; y++) R(g, World.mix(sky[1], sky[4], y / 40), 0, y, 40, 1); for (let i = 0; i < 9; i++) R(g, '#ffffff', (i * 17) % 40, (i * 23) % 36, 1, 1); g.drawImage(f, -12, -8); };
  const layout = () => {
    const w = innerWidth, h = innerHeight, set = (k, v) => H.style.setProperty(k, v); hero.resize(); walk.resize(); const S = hero.S, bar = $('#bar').offsetHeight, U = clamp(Math.floor(Math.min(h / 215, w / 180)), 2, 7); set('--S', S); set('--d', (w < 700 ? 2 : 3) + 'px'); set('--t2', w < 420 ? 2.5 : w < 700 ? 3 : U >= 5 ? 5 : 4);
    const top = (el) => el.getBoundingClientRect(), under = (v, b, area) => { v.under = Math.ceil((top(area).bottom - top(b).top) / v.S) + 19; return v.VH - v.under; };
    let gy = under(hero, $('#herobox'), $('#top')); const right = (154 - hero.cam) * S, roomy = w - right >= 500; set('--tower', roomy ? right + 'px' : '0px'); hero.clear = walk.clear = Math.ceil(bar / S);
    // the title takes the largest size that clears the roofs
    const h1 = $('h1'), foot = () => (top(h1).bottom - top($('#top')).top) / S, roof = gy - 146; for (const t of [U + 1, U, 4, 3.5, 3, 2.5]) { if (t > U + 1) continue; set('--t1', t); const end = h1.getBoundingClientRect().right / S + hero.cam, tower = end > 524 && foot() > gy - 206; if (foot() <= roof + Math.max(4, 22 / S) && !tower && h1.scrollWidth <= h1.clientWidth && h1.offsetHeight <= 3.3 * parseFloat(getComputedStyle(h1).lineHeight)) break; }
    // the far towers stay under the title; on a low screen, a strip of night sky goes behind it
    hero.sink = clamp(Math.ceil(foot() + 203 - gy), 0, 90); $('#top').classList.toggle('low', foot() > roof + Math.max(4, 22 / S)); set('--foot', Math.round(foot() * S) + 'px');
    hero.cloudTop = Math.ceil(foot()) - 8; walk.cloudTop = walk.clear + 6; const F = (g, t) => clamp(Math.floor((g - 92 - t) / World.FL), 1, 14); hero.floors = F(gy, roomy ? bar / S : foot()); gy = under(walk, tell, stage); walk.floors = F(gy, bar / S); walk.night = null; PLACE[7] = PLACE[8] = walk.VW > 430 ? 2436 : 2646;
    if (drawn) trees(S); edge(S); reels.forEach((r) => { const go = !still(); r.classList.toggle('moves', go); if (!go) r.firstElementChild.style.transform = ''; r.tabIndex = go ? -1 : 0; }); onScroll(); if (!drawn) return; hero.draw(performance.now(), true); if (seen.walk) walk.draw(performance.now(), true);
  };
  // the seam between the forest and the winter sky, and the trees that stand on the snow
  const edge = (S) => { const c = $('#edge'), h = 90; c.width = 1; c.height = h; c.style.height = h * S + 'px'; const g = c.getContext('2d'); for (let y = 0; y < h; y++) R(g, World.mix('#0d3a3a', World.SKY.winter[0], smooth(y / (h - 1))), 0, y, 1, 1); };
  const trees = (S) => { const c = $('#trees'), w = Math.ceil(innerWidth / S) + 1, h = 78; if (c.width === w && c.dataset.s === '' + S) return; c.dataset.s = S; const g = World.sheet(w, h), q = World.rnd(11); for (let row = 0; row < 3; row++) for (let x = -6; x < w + 12; x += 9 + q() * [22, 17, 13][row]) World.spruce(g, Math.round(x), h + [0, 3, 6][row], Math.round([48 + q() * 26, 34 + q() * 20, 22 + q() * 14][row]), 1, row ? 1 : 0); R(g, '#0d3a3a', 0, h - 4, w, 4); c.width = w; c.height = h; c.style.height = h * S + 'px'; c.style.width = w * S + 'px'; c.getContext('2d').drawImage(g.ink(), 0, 0); };
  const onScroll = () => {
    $('#bar').classList.toggle('solid', scrollY > innerHeight * 0.5); if (!still()) slide();
    const r = road.getBoundingClientRect(), len = r.height - stage.offsetHeight, p = clamp(-r.top / len, 0, 1) * LAST, i = Math.min(LAST - 1, Math.floor(p)), e = smooth((p - i - 0.18) / 0.64), at = Math.round(p);
    walk.to = still() ? PLACE[at] : PLACE[i] + (PLACE[i + 1] - PLACE[i]) * e; walk.step = p > 6.5 ? 2 : p > 5.5 ? 1 : p > 3.6 ? 0 : -1; walk.eve = still() ? (at === LAST ? 1 : 0) : smooth((p - 7.3) / 0.55);
    if (at !== stop) { stop = at; says.forEach((a, n) => a.classList.toggle('on', n === at)); heads.forEach((a) => a.classList.toggle('on', at >= +a.dataset.from && at <= +a.dataset.to)); $('#count').textContent = at + 1 + ' / ' + (LAST + 1); tell.classList.toggle('last', at === LAST); $('#back').disabled = !at; $('#next').disabled = at === LAST; }
  };
  const go = (n) => { const r = road.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + ((r.height - stage.offsetHeight) * clamp(n, 0, LAST)) / LAST, behavior: still() ? 'auto' : 'smooth' }); };
  $('#next').addEventListener('click', () => go(stop + 1)); $('#back').addEventListener('click', () => go(stop - 1));
  $$('a[href="#story"],a[href="#grow"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(+$(a.getAttribute('href')).dataset.stop); history.replaceState(null, '', a.getAttribute('href')); }));
  new IntersectionObserver((L) => L.forEach((x) => { seen.walk = x.isIntersecting; })).observe(road); new IntersectionObserver((L) => L.forEach((x) => { seen.hero = x.isIntersecting; })).observe($('#top'));
  let lastT = 0; const loop = (now) => { requestAnimationFrame(loop); if (!drawn || document.hidden || now - lastT < 15) return; if (still() && now - lastT < 120) return; lastT = now; if (seen.hero) hero.draw(now, still()); if (seen.walk) walk.draw(now, still()); };
  const first = Q.get('lang') || saved; ready = true; face(); speak(first === 'fr' ? 'fr' : 'en'); addEventListener('scroll', onScroll, { passive: true }); let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layout, 120); }); document.fonts.ready.then(layout);
  // the words come first; the street is drawn right after they are on the screen
  requestAnimationFrame(() => setTimeout(() => { drawn = true; layout(); H.classList.add('drawn'); requestAnimationFrame(loop); }, 30));
  if (/^#(story|grow|hire)$/.test(location.hash)) setTimeout(() => go(+$(location.hash).dataset.stop), 60);
  window.__page = { hero, walk, go, status, get drawn() { return drawn; } };
})();
