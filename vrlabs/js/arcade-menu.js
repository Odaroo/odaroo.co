/* THE MENU — one for the arcade and every game in this page. B or Y opens and closes it, wherever you are: a dark slab with a few big
   rows, a metre in front of you. Point and pull the trigger, press a row with your finger, or walk it with the stick and A.
     LAB.menu.open() · close(now) · toggle() · isOpen
     a game may add:  exp.menu = () => [{ label, act }]        rows of its own above Settings (Start again, …)
                      exp.settings = [{ id, label, options: ['Slow', 'Fast'], get(), set(i) }]
                      exp.pause(on)                            called when it opens and closes; without it the game's clock simply stops
     LAB.prefs        { left, turn, music, sound, seat }: the arcade's own settings, kept on this device      by Odaroo & Co. */
'use strict';
(function () {
  const T = THREE, LAB = window.LAB, KEY = 'vrlabs.prefs', V = (x, y, z) => new T.Vector3(x, y, z);
  const prefs = (LAB.prefs = { left: 0, turn: 0, music: 3, sound: 3, seat: 0 }); try { Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* a private window */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { /* a private window */ } if (LAB.onPrefs) LAB.onPrefs(prefs); };
  const OWN = [
    { label: 'Main hand', options: ['Right', 'Left'], get: () => prefs.left, set(i) { prefs.left = i; } },
    { label: 'Turning', options: ['30 degrees', '45 degrees', 'Smooth'], get: () => prefs.turn, set(i) { prefs.turn = i; } },
    { label: 'Playing', options: ['As I am', 'Seated'], get: () => prefs.seat, set(i) { prefs.seat = i; } },
    { label: 'Music', options: ['Off', '1', '2', '3'], get: () => prefs.music, set(i) { prefs.music = i; } },
    { label: 'Sounds', options: ['Off', '1', '2', '3'], get: () => prefs.sound, set(i) { prefs.sound = i; } },
  ];

  // ═══ the slab ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
  const W = 0.72, ROW = 0.084, HEAD = 0.115, PX = 1024, MAX = 8, HMAX = HEAD + ROW * MAX + 0.03, grp = new T.Group(); let slab, bar, text, rows = [], page = 'main', at = 0, k = 0, open = false, press = 0, hops = 0, late = 0;
  const round = (w, h, r) => { const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; };
  const top = (m, n) => { m.depthTest = false; m.depthWrite = false; m.transparent = true; m.toneMapped = false; return n ? m : m; };
  function build() {
    if (slab) return; slab = new T.Group(); const mk = (g, c, o) => { const m = new T.Mesh(g, top(new T.MeshBasicMaterial({ color: c, opacity: 1 }))); m.renderOrder = o; m.userData.o = 1; return m; };
    slab.edge = mk(new T.ShapeGeometry(round(1, 1, 0.03), 8), 0xffc256, 8000); slab.face = mk(new T.ShapeGeometry(round(1, 1, 0.03), 8), 0x120e24, 8001); bar = mk(new T.ShapeGeometry(round(W - 0.05, ROW - 0.012, 0.016), 8), 0xe5323c, 8002);
    text = LAB.panel(W, HMAX, PX); top(text.mesh.material); text.mesh.renderOrder = 8003; slab.add(slab.edge, slab.face, bar, text.mesh); grp.add(slab);
  }
  // the plate is drawn again only when its number of rows changes: corners stay round, not stretched
  let shapeOf = 0; function shape(h) { if (Math.abs(h - shapeOf) < 1e-4) return; shapeOf = h; slab.edge.geometry.dispose(); slab.face.geometry.dispose(); slab.edge.geometry = new T.ShapeGeometry(round(W + 0.012, h + 0.012, 0.034), 8); slab.face.geometry = new T.ShapeGeometry(round(W, h, 0.028), 8); }

  function list() {
    const exp = LAB.cur, home = exp && exp.id === 'hub'; if (page !== 'main') { const all = [...(exp && exp.settings || []), ...OWN].filter((r) => !LAB.screen || !LAB.screen.flat() || /^(Music|Sounds)$/.test(r.label)), two = all.length > MAX - 1, more = page === 'more'; return (two ? more ? all.slice(MAX - 2) : all.slice(0, MAX - 2) : all).map((s) => ({ label: s.label, set: s, act(d) { const n = s.options.length; s.set((s.get() + (d || 1) + n) % n); keep(); } })).concat(two ? { label: more ? 'First page' : 'More', act() { go(more ? 'settings' : 'more'); } } : [], { label: 'Back', act() { go('main'); } }); }
    const L = [{ label: home ? 'Back to ' + (exp && exp.place || 'the room') : 'Back to the game', act() { M.close(); } }]; let mine = []; try { mine = exp && exp.menu ? exp.menu() : []; } catch (e) { LAB.lastError = String(e && e.stack || e); }
    for (const r of mine.slice(0, 4)) L.push({ label: r.label, act() { M.close(); r.act(); } }); L.push({ label: 'Settings', act() { go('settings'); } }); if (!home) L.push({ label: 'Main menu: the arcade', act() { M.close(true); LAB.back(); } }); L.push({ label: 'Leave VR', act() { M.close(true); LAB.exitVR(); } }); return L;
  }
  function go(p) { page = p; at = 0; draw(); }
  const yOf = (i) => slab.h / 2 - HEAD - ROW * (i + 0.5);
  function draw() {
    rows = list(); const h = HEAD + ROW * rows.length + 0.03; slab.h = h; shape(h); at = Math.min(at, rows.length - 1); const title = page !== 'main' ? 'SETTINGS' : LAB.cur && LAB.cur.title || 'MENU';
    text.draw((c, w, H) => {
      const q = w / W, y0 = (HMAX - h) / 2; c.textBaseline = 'middle'; c.fillStyle = '#ffd98a'; c.textAlign = 'center'; let px = 44; do { c.font = px + 'px ' + LAB.font; px -= 2; } while (c.measureText(title.toUpperCase()).width > w * 0.86); c.fillText(title.toUpperCase(), w / 2, (y0 + HEAD * 0.55) * q);
      rows.forEach((r, i) => { const y = (y0 + HEAD + ROW * (i + 0.5)) * q + 2; c.fillStyle = '#fff'; c.textAlign = 'left'; let p = 38; do { c.font = p + 'px ' + LAB.font; p--; } while (c.measureText(r.label).width > w * (r.set ? 0.46 : 0.86)); c.fillText(r.label, w * 0.07, y); if (r.set) { c.textAlign = 'right'; c.fillStyle = '#ffe9bd'; c.font = '34px ' + LAB.font; c.fillText(r.set.options[r.set.get()] || '', w * 0.93, y); } });
    });
  }

  // ═══ opening and closing ══════════════════════════════════════════════════════════════════════════════════════════════════
  const _p = V(), _d = V(), _o = V(), _q = new T.Quaternion(), _inv = new T.Quaternion(), _dl = V(), _t = V(), M = (LAB.menu = { get isOpen() { return open; }, prefs,
    open() {
      if (open || !LAB.cur || LAB.debug.busy) return; build(); open = true; page = 'main'; at = 0; draw(); LAB.cur.scene.add(grp); stand(); k = 0; for (const h of LAB.hands) { h.menuAt = -1; h.locked = null; }
      LAB.sfx('press'); if (LAB.cur.pause) { try { LAB.cur.pause(true); } catch (e) { LAB.lastError = String(e && e.stack || e); } }
    },
    close(now) { if (!open) { if (now && grp.parent) grp.parent.remove(grp); return; } open = false; if (now) { k = 0; if (grp.parent) grp.parent.remove(grp); } for (const h of LAB.hands) { h.beam.visible = h.dot.visible = false; } if (LAB.cur && LAB.cur.pause) { try { LAB.cur.pause(false); } catch (e) { LAB.lastError = String(e && e.stack || e); } } },
    toggle() { open ? M.close() : M.open(); if (!open) LAB.sfx('back'); } });
  function stand() {      // before the eyes, wherever they are now
    const cam = LAB.cur.camera || LAB.camera, s = LAB.cur.worldScale || 1; cam.getWorldPosition(_p); cam.getWorldDirection(_d); _d.y = 0; if (_d.lengthSq() < 0.01) _d.set(0, 0, -1); _d.normalize();
    grp.position.copy(_p).addScaledVector(_d, 1.02 * s); grp.position.y -= 0.13 * s; grp.scale.setScalar(s); grp.lookAt(_p.x, _p.y - 0.02, _p.z);
  }
  function focus(i, h) { if (i === at) return; at = i; LAB.sfx('tick'); if (h) LAB.haptic(h, 0.18, 12); }
  function act(h, d) { const r = rows[at]; if (!r) return; LAB.sfx('press'); if (h) LAB.haptic(h, 0.6, 30); press = 1; r.act(d); if (open) draw(); }
  // called by the loop every frame, in a headset
  M.frame = function (dt) {
    if (!LAB.presenting()) { if (open || grp.parent) M.close(true); return; }
    for (const h of LAB.hands) if (LAB.pressed(h, 5)) { M.toggle(); break; }
    /* pressed in the dark of a jump: when the light comes back the player stands somewhere else, and the slab with them. The camera knows the new place one picture after the jump was counted */
    if (LAB.hops !== hops) { hops = LAB.hops; late = 2; } if (late && !--late && open) stand();
    if (!grp.parent) return; k = LAB.damp(k, open ? 1 : 0, open ? 16 : 22, dt); if (!open && k < 0.02) { grp.parent.remove(grp); return; } slab.scale.setScalar(0.9 + 0.1 * k); slab.traverse((o) => { if (o.material) o.material.opacity = k; });
    press = Math.max(0, press - dt * 6); bar.position.y = LAB.damp(bar.position.y, yOf(at), 26, dt); bar.scale.setScalar(1 - press * 0.03); if (!open) return; grp.updateWorldMatrix(true, false); grp.getWorldQuaternion(_q); const inv = _inv.copy(_q).invert(), sc = grp.scale.x;
    for (const h of LAB.hands) {
      if (!h.src) continue; h.beam.visible = h.dot.visible = false; let hit = -1;
      // the finger itself: near the slab it presses what it goes through
      const tip = LAB.fingertip(h, _t); if (tip) { _p.copy(tip).sub(grp.getWorldPosition(_o)).applyQuaternion(inv).divideScalar(sc); if (Math.abs(_p.x) < W / 2 && Math.abs(_p.y) < slab.h / 2 && _p.z < 0.14 && _p.z > -0.06) { h.near = 1; const i = Math.floor((slab.h / 2 - HEAD - _p.y) / ROW); if (i >= 0 && i < rows.length) { focus(i, h); if (_p.z < 0.004 && h.menuArm) { h.menuArm = false; act(h, _p.x > 0 ? 1 : 1); } hit = i; } } if (_p.z > 0.03) h.menuArm = true; }
      if (hit < 0) { LAB.rayOf(h, _o, _d); _p.copy(_o).sub(grp.position).applyQuaternion(inv); const dl = _dl.copy(_d).applyQuaternion(inv), t = -_p.z / dl.z; if (dl.z < 0 && t > 0) { const x = (_p.x + dl.x * t) / sc, y = (_p.y + dl.y * t) / sc; if (Math.abs(x) < W / 2 + 0.03 && Math.abs(y) < slab.h / 2 + 0.03) { h.beam.visible = h.dot.visible = true; const l = t / (LAB.cur.worldScale || 1); h.beam.scale.set(1, l, 1); h.beam.position.set(0, 0, -l / 2); h.dot.position.set(0, 0, -l); const i = Math.floor((slab.h / 2 - HEAD - y) / ROW); if (i >= 0 && i < rows.length) { focus(i, h); if (LAB.pressed(h, 0)) act(h); } } } }
      // the stick walks the rows, and turns a setting; A or X does it
      const y = h.axes[1], x = h.axes[0]; if (Math.abs(y) > 0.6) { if (!h.menuMoved) { h.menuMoved = true; focus((at + (y > 0 ? 1 : -1) + rows.length) % rows.length, h); } } else if (Math.abs(x) > 0.6) { if (!h.menuMoved) { h.menuMoved = true; if (rows[at] && rows[at].set) act(h, x > 0 ? 1 : -1); } } else if (Math.abs(y) < 0.3 && Math.abs(x) < 0.3) h.menuMoved = false; if (LAB.pressed(h, 4)) act(h);
    }
  };
  M.debug = { get rows() { return rows; }, get at() { return at; }, get page() { return page; }, grp };
})();
