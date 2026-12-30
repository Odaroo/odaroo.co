/* MOVING ABOUT in the arcade: a circle on the floor shows where one will stand (js/vr-walk.js does the work). This is what it has to know of the places here: the room, the record
   under the stars, the fair's stall and the lake's deck. Only a headset fetches this file (LAB_VR in the page, LAB.vrKit in labs.js).
     const walk = LAB.walker({ exp, scene, outline, blocks, look, ok(), step(foot, strength, x, z), ink, high, quiet() })     what a VRWALK is given, and:
     walk.frame(dt)      once a picture, last of all. It also shows the one sign: which stick does what, until somebody has chosen a place
   look = { color, edge } of the circle; ok() = false while nobody may go or turn (a cartridge sits in the machine; an open menu does that by itself).
   Whose stick chooses the place: as ever the hand that is not the main hand. The row Sticks in Settings (LAB.prefs.sticks: 0 the left, 1 the right) turns that round.
   One controller alone does both: forward chooses, sideways turns.                                                                      by Odaroo & Co. */
'use strict';
(function () {
  const T = THREE, LAB = window.LAB, prefs = LAB.prefs, calm = matchMedia('(prefers-reduced-motion: reduce)'), NONE = [0, 0], _p = new T.Vector3(), _d = new T.Vector3();
  const walks = () => (prefs.sticks == null ? prefs.left : prefs.sticks) ? 1 : 0, keep = () => { try { localStorage.setItem('vrlabs.prefs', JSON.stringify(prefs)); } catch (e) { /* a private window */ } }, open = () => !!(LAB.menu && LAB.menu.isOpen);
  function sticks(side) { const L = LAB.hand('left'), R = LAB.hand('right'), h = L && R ? (side ? R : L) : L || R; return h ? h.axes : NONE; }      // one controller only: the kit is told the same stick twice, and knows what to make of it
  const row = { label: 'Sticks', options: ['Left walks', 'Right walks'], get: walks, set(i) { prefs.sticks = i; } };

  LAB.walker = function (o) {
    const buzz = (side, k, ms) => LAB.haptic(LAB.hand(side ? 'right' : 'left') || LAB.main(), k, ms); let foot = 0, tread = 0;
    const W = window.VRWALK({ renderer: LAB.renderer, scene: o.scene, rig: LAB.rig, floor: 0, outline: o.outline, blocks: o.blocks, sticks, look: Object.assign({ veil: '#05040a', get calm() { return calm.matches; } }, o.look), ok: () => !open() && !!(LAB.hand('left') || LAB.hand('right')) && (!o.ok || o.ok()),      // the only controller goes to sleep: that is no letting go
      onStep(f, k) { foot = f; tread = k; }, onTurn(dir, side) { buzz(side, 0.14, 10); }, onAim(side, what) { if (what === 'on') buzz(side, 0.10, 10); else if (what === 'turn') buzz(side, 0.12, 8); else if (what === 'go' && !prefs.stood) { prefs.stood = 1; keep(); } } });
    if (o.exp) o.exp.settings = [row, ...(o.exp.settings || []).filter((r) => r.label !== row.label)];
    const go = W.frame, end = W.end; let seen = 0, shown = 0, k = 0, on = false, hop = false;

    // ── the sign ──
    const sign = LAB.panel(0.87, 0.0545, 1310); sign.mesh.renderOrder = 61; sign.mesh.visible = false; o.scene.add(sign.mesh);
    const words = () => { const L = LAB.hand('left'), R = LAB.hand('right'); return LAB.screen.flat() ? 'Press and hold the floor to walk there.' : !L !== !R ? 'Stick forward: choose where to stand. Sideways: turn.' : walks() ? 'Right stick: choose where to stand. Left stick: turn.' : 'Left stick: choose where to stand. Right stick: turn.'; };
    const paint = () => { const t = words(); sign.drawIf(t, (c, w, h) => { c.font = '46px ' + LAB.font; c.textAlign = 'center'; c.textBaseline = 'middle'; for (const s of ['rgba(5,4,14,.95)', o.ink || '#ffd9a0']) { c.shadowColor = s; c.shadowBlur = s[0] === 'r' ? 14 : 8; c.fillStyle = '#fff'; c.fillText(t, w / 2, h / 2, w * 0.97); } }); }; paint();
    function tell(dt) {
      const cam = LAB.camera; let hands = 0; for (const h of LAB.hands) if (h.src && !h.bare && h.src.gamepad) hands++;
      on = !prefs.stood && hands > 0 && shown < 20 && !open() && LAB.debug.fade < 0.1 && !(o.quiet && o.quiet()); if (on) shown += dt; k = LAB.damp(k, on ? 1 : 0, on ? 5 : 8, dt); const m = sign.mesh, was = m.visible && !hop; m.visible = k > 0.02; if (!m.visible) return; paint(); m.material.opacity = k;
      /* just beyond arm's length: a hand, or what it holds, lies over it. o.high metres above the floor (without it: a little below the eyes) it is over the furniture and under what there is to
         look at. It comes along when you turn, slowly, and goes down only with somebody who bends down. After a hop it is simply there. It waits while o.quiet() says so: in the
         arcade a cartridge that has come up out of the console stands just there */
      cam.getWorldPosition(_p); cam.getWorldDirection(_d); _d.y = 0; if (_d.lengthSq() < 0.05) return; _d.normalize(); _d.multiplyScalar(0.92).add(_p); _d.y = o.high ? Math.min(o.high, _p.y - 0.35) : _p.y - 0.205; if (was) m.position.lerp(_d, 1 - Math.exp(-3 * dt)); else m.position.copy(_d); m.lookAt(_p);
    }

    W.frame = function (dt) {
      const O = W.opt; O.swap = !!walks(); O.turn = prefs.turn === 1 ? 45 : 30; O.smooth = prefs.turn === 2 && !calm.matches; tell(dt); const r = go(dt);
      /* what the hands were doing before a hop is no throw (LAB.hop, labs.js); turning evenly is no flick of the wrist either */
      hop = W.jumps !== seen; seen = W.jumps; if (hop) LAB.hop(); else if (O.smooth && Math.abs(sticks(1 - walks())[0]) > 0.2) for (const h of LAB.hands) h.arc.n = 0;
      if (tread && o.step) o.step(foot, tread, W.x, W.z); tread = 0; const by = W.aim.on ? LAB.hand(O.swap ? 'right' : 'left') || LAB.main() : null; for (const h of LAB.hands) h.aims = h === by; return r;
    };
    W.end = function () { sign.mesh.visible = false; k = shown = 0; for (const h of LAB.hands) h.aims = false; end(); }; W.sign = sign.mesh; return W;
  };
})();
