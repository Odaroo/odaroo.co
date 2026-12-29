/* ODAROO.CO IN VR — the place itself. Not a room: you stand on a record in the middle of a sky, with the page's cartridges hung round you.
   It opens over the front page, in a frame of its own (../index.html, ENTER VR MODE), so the page and its song go on underneath, and it
   works by itself at /space/ too. The headset, the hands, the menu and the light are the VR Arcade's (../vrlabs/js/), the sky is js/sky.js,
   the shelf and the handheld js/shelf.js, the sounds js/sound.js, and what is hidden here js/eggs.js.
     SPACE.enter()     into the headset (the page calls it from its own button)
     SPACE.close()     back to the page           by Odaroo & Co. */
'use strict';
(function () {
  const T = THREE, LAB = window.LAB, SP = window.SPACE, S = SP.sky, H = SP.shelf, D = SP.sound, $ = (id) => document.getElementById(id), V = (x, y, z) => new T.Vector3(x, y, z), eye = V(0, 1.6, 0), _p = V();
  const cv = LAB.renderer.domElement, calm = matchMedia('(prefers-reduced-motion: reduce)'); const PITCH = -0.05; let still = 0, near = 0, begun = false, lift = 0, lowY = 0, lowT = 0, floorAt = 0, warp = 0, over = null, away = false;
  SP.scene.add(S.root, H.root); LAB.light.set({ sky: 0xc9d2f0, side: 0x8f98bd, ground: 0x3a4066, front: 0x6a739c, back: 0xf0f3ff }); LAB.lit.envK.value.setScalar(1.7);

  // whoever sits is lifted to where the shelf hangs, behind closed eyes (the arcade's rule, ../../vrlabs/js/hub.js)
  function height(dt) { const y = LAB.camera.position.y, now = LAB.foot.n < 4; if (Math.abs(y - lowY) > 0.06 || LAB.camera.matrixWorld.elements[9] > 0.6) { lowY = y; lowT = 0; } else lowT += dt; if (y > 0.3) { const up = y >= (LAB.prefs.seat ? 1.5 : 1.34) + (lift > 0 ? 0.1 : 0), want = up ? 0 : Math.max(0, 1.55 - y); if (now || up || (Math.abs(want - lift) > 0.12 && lowT > 4)) { if (!now && Math.abs(want - lift) > 0.02) LAB.blink(); lift = want; } } LAB.rig.position.y = lift; }
  /* the record is all the ground there is (../../vrlabs/js/arcade-walk.js, only in a headset): ahead as far as an arm from the shelf, behind you nearly to its rim, never over it; and the handheld is not walked through */
  let walk = null; const RIM = Array.from({ length: 48 }, (_, i) => { const a = i * Math.PI / 24, k = LAB.clamp((Math.min(a, 2 * Math.PI - a) - 1.3) / 0.6, 0, 1), r = 1.38 + 0.67 * k * k * (3 - 2 * k); return [Math.sin(a) * r, -Math.cos(a) * r]; });
  function stroll(dt) { if (!walk && LAB.walker) walk = SP.walk = LAB.walker({ exp: HUB, scene: SP.scene, outline: RIM, blocks: [{ x: 0, z: -1.02, w: 0.24, d: 0.76 }], ink: '#ffe9a8', high: 1.05, look: { color: '#ffe08a', edge: '#0b0820' }, ok: () => !H.seated, step(foot, k, x, z) { D.play('tick', [x, 0.05, z], 0.5 + foot * 0.06, 0.25 * k); } }); if (walk) walk.frame(dt); }

  // ═══ on a flat screen ═════════════════════════════════════════════════════════════════════════════════════════════════════
  /* The eye stands back from the middle, so that tiles, shelf and handheld are in one picture, and goes round as you turn. Holding a
     cartridge, it steps up to the handheld */
  function eyeOnScreen(dt) {
    const w = innerWidth, h = innerHeight, a = w / h, want = H.seated || H.carts.some((c) => c.mode === 'auto' || c.mode === 'seat') ? 1 : 0; if (want && near < 0.001) { LAB.look.yawTo = 0; LAB.look.pitchTo = -0.42; } near = LAB.damp(near, want, 2.6, dt); const fov = LAB.clamp(a < 0.75 ? 2 * Math.atan(0.262 / a) * 180 / Math.PI : 58, 54, 74) - near * 6; if (Math.abs(LAB.camera.fov - fov) > 0.01) { LAB.camera.fov = fov; LAB.camera.updateProjectionMatrix(); }
    const y = LAB.look.yaw, back = (a < 0.75 ? 1.15 : 0.80) * (1 - near) + near * 0.42; LAB.flatCamera(LAB.camera, dt, Math.sin(y) * back, 1.56 + near * 0.05, Math.cos(y) * back); H.showAt = a < 0.75 ? 0.80 : 0.70; H.showUp = 0.0; H.sink(a < 0.75 ? -0.20 : -0.178); S.logo.sink(a < 0.75 ? -0.6 : 0);
  }
  const flat = () => !LAB.presenting() && !H.seated && begun, under = (e) => { const hit = LAB.tapHit(e, LAB.camera, H.carts.map((c) => c.obj)); return hit && H.carts.find((c) => c.obj === hit.object) || null; };
  const rayAt = (e) => { const r = new T.Raycaster(), b = cv.getBoundingClientRect(); r.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), LAB.camera); return r.ray; };
  // press and hold the cartridge you took: you blow on it. Swipe it: you throw it
  let down = null; cv.addEventListener('pointerdown', (e) => { still = 0; tease(); const it = flat() && H.show && under(e); down = it && it === H.show ? { x: e.clientX, y: e.clientY, t: e.timeStamp, it } : null; if (down) { down.hold = setTimeout(() => { if (down && down.it === H.show) { H.puff(down.it); down.blown = true; } }, 620); } });
  addEventListener('pointermove', (e) => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) clearTimeout(down.hold); if (!flat() || e.pointerType !== 'mouse' || e.target !== cv) return; const it = under(e); if (it !== over) { over = it; cv.style.cursor = it || SP.eggs.over(rayAt(e)) ? 'pointer' : ''; if (it && !H.show) { H.light(it); D.play('tick', it.obj); } } else if (!it) cv.style.cursor = SP.eggs.over(rayAt(e)) ? 'pointer' : ''; if (it) still = 0; });
  cv.addEventListener('pointerup', (e) => {
    const d = down; down = null; if (d) { clearTimeout(d.hold); if (d.blown) return; const dx = e.clientX - d.x, dy = e.clientY - d.y, l = Math.hypot(dx, dy), v = l / Math.max(16, e.timeStamp - d.t); if (l > 46 && v > 0.45) { H.toss(d.it, dx / l, -dy / l, 2 + v * 2.4); return; } if (l > 18) return; }
    if (!flat() || LAB.look.moved > 10) return; const it = under(e); if (it && it.mode === 'show') H.toBay(it); else if (it) H.take(it); else if (SP.eggs.poke(rayAt(e))) return; else H.putBack();
  });
  // dragging: the sky stays under your finger, and rolls on a little when you let go
  let turn = null, rollY = 0, rollX = 0; const L = LAB.look, NEARER = 1.5;
  cv.addEventListener('pointerdown', (e) => { if (LAB.presenting()) return; L.drag = null; L.moved = 0; rollY = rollX = 0; turn = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp, on: !down }; });
  addEventListener('pointermove', (e) => { if (!turn || e.pointerId !== turn.id) return; L.moved = Math.max(L.moved, Math.hypot(e.clientX - turn.x0, e.clientY - turn.y0)); if (!turn.on || L.moved < 4) return; const k = 2 * Math.tan(LAB.camera.fov * Math.PI / 360) / innerHeight * NEARER, dx = (e.clientX - turn.x) * k, dy = (e.clientY - turn.y) * k, s = Math.max(4, e.timeStamp - turn.t) / 1000; L.yawTo = null; L.yaw += dx; L.pitch = LAB.clamp(L.pitch + dy, -1.3, 1.36); rollY += (LAB.clamp(dx / s, -7, 7) - rollY) * 0.4; rollX += (LAB.clamp(dy / s, -5, 5) - rollX) * 0.4; turn.x = e.clientX; turn.y = e.clientY; turn.t = e.timeStamp; still = 0; });
  const letGo = (e) => { if (!turn || e.pointerId !== turn.id) return; if (e.timeStamp - turn.t > 90 || L.moved < 4 || calm.matches) rollY = rollX = 0; turn = null; }; addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);
  function roll(dt) { if (turn || L.yawTo != null || Math.abs(rollY) + Math.abs(rollX) < 0.01) return; L.yaw += rollY * dt; L.pitch = LAB.clamp(L.pitch + rollX * dt, -1.3, 1.36); const k = Math.exp(-3.4 * dt); rollY *= k; rollX *= k; }
  // with nobody at it the sky turns by itself, slowly; a hand on it, and it waits
  function drift(dt) { still += dt; if (H.show || H.seated || LAB.pick.on || calm.matches || tilted) return; const k = LAB.clamp((still - 16) / 5, 0, 1); if (k > 0) { LAB.look.yaw -= dt * 0.035 * k; LAB.look.pitch += (PITCH - LAB.look.pitch) * Math.min(1, dt * 0.3 * k); } }
  // a phone held up is a window: turn it and you look round. Its turning is added to what your finger did
  let tilted = false, lastTilt = null; const _e = new T.Euler(), _q = new T.Quaternion(), _s = new T.Quaternion(), _b = new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), _z = V(0, 0, 1), _f = V(), rad = Math.PI / 180;
  addEventListener('deviceorientation', (e) => {
    if (e.alpha == null || e.gamma == null || LAB.presenting() || !begun) return; const so = (screen.orientation && screen.orientation.angle || 0) * rad; _q.setFromEuler(_e.set(e.beta * rad, e.alpha * rad, -e.gamma * rad, 'YXZ')).multiply(_b).multiply(_s.setFromAxisAngle(_z, -so)); _f.set(0, 0, -1).applyQuaternion(_q); const yaw = Math.atan2(-_f.x, -_f.z), pitch = Math.asin(LAB.clamp(_f.y, -1, 1)), l = lastTilt; lastTilt = { yaw, pitch }; if (!l || Math.abs(_f.y) > 0.97) return;
    let dy = yaw - l.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const dp = pitch - l.pitch; if (Math.abs(dy) > 0.6 || Math.abs(dp) > 0.6) return; if (Math.abs(dy) + Math.abs(dp) > 0.004) { if (LAB.look.yawTo == null) { LAB.look.yaw += dy; LAB.look.pitch = LAB.clamp(LAB.look.pitch + dp, -1.3, 1.2); } if (Math.abs(dy) + Math.abs(dp) > 0.02) tilted = true; still = Math.min(still, 10); }
  });

  // ═══ the few keys of the page ═════════════════════════════════════════════════════════════════════════════════════════════
  function tease() { const h = $('hint'); if (h && !h.classList.contains('off')) h.classList.add('off'); }
  function keys() { const b = document.body.classList; b.toggle('look-away', begun && !LAB.presenting() && Math.abs(Math.atan2(Math.sin(LAB.look.yaw), Math.cos(LAB.look.yaw))) > 0.95); b.toggle('holds', !!H.show); b.toggle('gone', !!H.seated); }
  /* the front page may fetch us before anybody asked (it does when there is a headset): then all is loaded and warm behind its curtain, and nothing
     moves or sounds until it calls show(). rest() is the way back behind the curtain */
  let shown = false, dusk = 0; const run = (on) => LAB.renderer.setAnimationLoop(on ? LAB.debug.frame : null);
  SP.show = function () {
    clearTimeout(dusk); if (shown) return; shown = true; run(true); if (SP.host && SP.host.lit) SP.first = SP.host.lit() || SP.first; H.enter(SP.first); warp = near = still = 0; away = false; LAB.look.yaw = 0; LAB.look.yawTo = null; LAB.look.pitch = PITCH;
    S.logo.shut(); setTimeout(() => S.logo.boot(() => D.play('coin', S.logo.C), () => { D.play('connect', S.logo.C); }), SP.quick ? 0 : 700); D.begin(); document.body.classList.add('ready'); if (S.video.src) { const p = S.video.play(); if (p) p.catch(() => {}); }
  };
  SP.rest = function () { shown = false; if (LAB.presenting()) LAB.exitVR(); D.end(); S.video.pause(); document.body.classList.remove('ready'); clearTimeout(dusk); dusk = setTimeout(() => { if (!shown) run(false); }, 1200); };
  // straight from the page's button, the end of VR is the way back to the page; from the key in here you stay under this sky
  SP.enter = function (fromPage) { SP.stayHere = !fromPage; const u = navigator.userActivation; if (fromPage && u && !u.isActive) { SP.stayHere = true; document.body.classList.add('pressvr'); return; } document.body.classList.remove('pressvr'); LAB.enterVR(); };
  SP.close = function () { if (away) return; SP.stayHere = false; if (LAB.presenting()) { LAB.exitVR(); return; } if (SP.host && SP.host.close) SP.host.close(); else location.href = SP.front && /^play\.odaroo\.co$/i.test(location.hostname) ? 'https://odaroo.co/' : '../'; };
  // off to a game or a page. With the front page underneath it is the page that goes, so its own rules hold (keeping the game on the phone, one place for the saves)
  SP.leave = function (it) { if (away) return; away = true; SP.left = it.slug; if (SP.stay) return; const vr = LAB.presenting() || LAB.headset; if (SP.passes(it)) return VRPASS.open((it.slug === 'lunatide' && /\/play\/space\//.test(location.pathname) ? '../../' : '../') + it.slug + '/?vr&from=space', { name: it.title, picture: SP.ART + 'cart-' + it.slug + '.png' }).then((ok) => { if (!ok) { away = false; SP.old = true; SP.leave(it); SP.old = false; } }); if (SP.host && SP.host.leave) return SP.host.leave(it.slug, vr); const g = SP.list.find((x) => x.slug === it.slug); location.href = g.href + (vr && it.game ? (g.href.includes('?') ? '&' : '?') + 'vr' : ''); };
  // VR goes on in the game's page (../vrlabs/js/vr-pass.js); a page of somebody else's never can
  SP.passes = (it) => !!it.game && !SP.old && !SP.bare && LAB.presenting() && LAB.canPass('../' + it.slug + '/');
  const again = () => { if (away) { away = false; if (walk) walk.reset(); H.enter(SP.left); S.logo.ready(); warp = 0; } }; addEventListener('pageshow', (e) => { if (e.persisted) again(); });

  // ═══ the experience, as the headset's core wants it ═══════════════════════════════════════════════════════════════════════
  const HUB = (SP.hub = {
    id: 'hub', title: 'Odaroo & Co.', place: 'the stars', scene: SP.scene, ui: 'ui', pitch0: PITCH, loud: -2.5,
    async prepare() { await S.load(); await H.load(); await SP.eggs.load(); },
    enter() { LAB.rig.position.set(0, 0, 0); LAB.rig.rotation.set(0, 0, 0); H.enter(SP.first); begun = true; if (SP.host && SP.host.ready) { S.logo.shut(); dusk = setTimeout(() => { if (!shown) run(false); }, 1500); SP.host.ready(); } else SP.show(); },
    exit() { H.exit(); if (walk) walk.end(); }, pause() {}, sleep(on) { D.sleep(on); if (on) S.video.pause(); else if (S.video.src) { const p = S.video.play(); if (p) p.catch(() => {}); } },
    detail(n) { S.still = n >= 1; S.motes.visible = n < 2; SP.eggs.less = n; }, enterVR() { floorAt = -1; if (walk) walk.reset(); H.sink(0); S.logo.sink(0.75); D.begin(); }, exitVR() { if (walk) walk.end(); D.volume(); LAB.rig.position.set(0, 0, 0); LAB.rig.rotation.set(0, 0, 0); if (shown && !SP.stayHere && (SP.host || SP.front) && !(window.VRPASS && VRPASS.passing)) SP.close(); }, again,
    frame(dt, t) {
      const vr = LAB.presenting(); if (vr) { if (floorAt !== LAB.foot.moved) { floorAt = LAB.foot.moved; LAB.rig.position.set(0, 0, 0); LAB.rig.rotation.set(0, 0, 0); LAB.rig.updateMatrixWorld(true); } height(dt); } else { roll(dt); drift(dt); LAB.rig.position.set(0, 0, 0); LAB.rig.rotation.set(0, 0, 0); eyeOnScreen(dt); }
      LAB.camera.updateWorldMatrix(true, false); LAB.camera.getWorldPosition(eye); D.frame(dt); H.frame(dt, t, eye); if (vr) SP.eggs.hands(dt); SP.eggs.frame(dt, t, eye); S.gaze = null; S.frame(dt, t, eye); warp = LAB.damp(warp, H.gone && H.seated ? 1 : 0, H.gone ? 1.4 : 4, dt); SP.U.warp.value = warp; keys(); if (vr) stroll(dt);
    },
    menu: () => [{ label: 'Back to odaroo.co', act() { SP.close(); } }], picks: () => (H.seated ? [] : H.show ? [{ obj: H.show.obj, r: 0.16, act() { H.toBay(H.show); } }] : H.carts.filter((c) => c.mode === 'rest').map((c) => ({ obj: c.obj, r: 0.17, act() { H.take(c); }, focus(on) { if (on) H.light(c); } }))), back() { if (!H.putBack()) SP.close(); },
  });
  $('home').addEventListener('click', () => SP.close()); $('shelfBtn').addEventListener('click', () => { LAB.look.yawTo = 0; LAB.look.pitchTo = PITCH; still = 0; }); $('vr').addEventListener('click', () => { LAB.audioWake(); SP.enter(false); });
  LAB.onXR = (ok) => { document.body.classList.toggle('canvr', ok); if (ok && SP.front && !LAB.presenting()) { document.body.classList.add('pressvr'); $('hint').textContent = 'One more press: Enter VR.'; $('vr').focus({ preventScroll: true }); } }; if (LAB.xrKnown) LAB.onXR(LAB.xrOK);      // the browser may have answered before we were here
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (begun) D.begin(); still = 0; tease(); });
  addEventListener('keydown', (e) => { if (/^Arrow/.test(e.code)) tease(); });
  LAB.pass.media = () => [D.song()]; LAB.add(HUB); LAB.start('hub').then(() => { window.LAB_OK = true; });
})();
