/* THE GLOVES — your hands, in the arcade and in every game of this page. A cream glove with a rolled hem, a red cuff and a small brass
   cartridge pinned to it. The hand itself is the one of all our games (js/vr-hand.js: every finger a shape of its own, so nothing can
   stretch); here it gets its size, its cream leather, its three darts and its cuff.
   LAB.glove(side) → { root, hand, fingers: [{ k, tip, index }], palm, mesh, mat, place(kind, radius, out), pose(h, dt), light(ease) }
   LAB.fitted(h, it, p, q) → where a thing lies in that hand, by its own word (it.fit)   by Odaroo & Co. */
'use strict';
(function () {
  const T = THREE, LAB = window.LAB;
  // millimetres. Short, plump fingers, a little fuller at the end, like a glove that is stuffed
  const SHAPE = {
    fingers: [{ at: [-29.5, 1, -37], len: [31, 22, 20], r: [12.2, 11.7, 11.6, 11.9], fan: -4, lean: -7 }, { at: [-9.6, 3, -41], len: [33.5, 24, 21], r: [12.5, 12, 11.8, 12.1], fan: -1, lean: -2 }, { at: [10.8, 2.2, -38], len: [31, 22.5, 20.5], r: [12.1, 11.6, 11.4, 11.7], fan: 4, lean: 5 }, { at: [30, -1, -31.5], len: [25, 18, 18.5], r: [11.2, 10.7, 10.5, 10.8], fan: 10, lean: 12 }],
    thumb: { at: [-18, -6.6, 20], len: [31.5, 21.5, 20.5], r: [15, 13.8, 13, 12.6] }, palm: { w: 42, front: 37, top: 14.5, wrist: [30, 23], end: 56, hollow: 1 },
    bend: 16, tip: 1.05, melt: 9, seg: 14, hook: { bend: [4, 86, 26], thumb: [-16, -36, -22] } };
  LAB.PALM = new T.Vector3(0, -0.015, -0.055);        // where a thing pulled to the hand is held, in the grip's own space
  const CREAM = 0xf3f3f8, RED = 0xd8343c, WHITE = 0xfffaf0, INK = 0x3a2430, GOLD = 0xffc256, LINING = 0xb02a3c, PI = Math.PI, cos = Math.cos, sin = Math.sin;

  /* the wrist: a rolled white hem with stitches round it, a red cuff that flares, its turned-over lip, the padded end you see all the time
     from above with a brass button in its middle, and the small brass cartridge. It never bends, so it is one still piece */
  const S = 0.00042, OUT = [[4.5, 1.5], [28.5, 1.5], [28.5, 6.5], [35.5, 6.5], [35.5, 38.5], [4.5, 38.5]], INN = [[8, 5], [25, 5], [25, 10], [32, 10], [32, 35], [8, 35]];
  const slab = (P, k, d) => { const s = new T.Shape(); P.forEach(([x, y], i) => (i ? s.lineTo((x - 20) * k, (20 - y) * k) : s.moveTo((x - 20) * k, (20 - y) * k))); return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).rotateX(-PI / 2); };
  function cuff() {
    const parts = [], oval = new T.Matrix4().makeScale(1, 0.86, 1).setPosition(0, -0.0005, 0), arc = (q, z, r, a, b, m) => Array.from({ length: m + 1 }, (_, i) => { const t = (a + (b - a) * i / m) * PI / 180; return [q + r * cos(t), z + r * sin(t)]; });
    const turned = (P, color, ao, o) => parts.push(Object.assign({ geo: new T.LatheGeometry(P.map(([r, z]) => new T.Vector2(r, z)), 28).rotateX(PI / 2), at: oval, color, ao: (x, y, z) => { const r = Math.hypot(x, y); let best = 1, near = 1e9; P.forEach(([q, k], i) => { const d = (q - r) ** 2 + (k - z) ** 2; if (d < near) { near = d; best = ao[i]; } }); return best; } }, o));
    turned(arc(0.0352, 0.0455, 0.0058, -150, 150, 8), WHITE, [0.5, 0.82, 1, 1, 1, 1, 1, 0.82, 0.5]);
    turned([[0.0350, 0.0500], [0.0370, 0.0512], [0.0386, 0.0590], [0.0408, 0.0712], [0.0438, 0.0810], ...arc(0.0446, 0.0842, 0.0034, -20, 170, 5)], RED, [0.45, 0.66, 0.95, 1, 1, 1, 1, 1, 1, 1, 1]);
    turned([[0.0418, 0.0850], [0.0406, 0.0802], [0.0378, 0.0782], [0.0322, 0.0806], [0.0200, 0.0840], [0.0010, 0.0852]], LINING, [0.9, 0.52, 0.46, 0.86, 1, 1]);
    turned([[0.0062, 0.0842], [0.0060, 0.0858], [0.0044, 0.0866], [0.0010, 0.0860]], GOLD, [0.6, 1, 1, 0.75], { kind: 3, at: null });
    const up = new T.Vector3(0, 1, 0), one = new T.Vector3(1, 1, 1), stitch = (n, q, z, len, r, color) => { const geo = new T.CylinderGeometry(r, r, len, 4, 1, true); for (let i = 0; i < n; i++) { const u = 2 * PI * (i + 0.5) / n; parts.push({ geo, color, at: new T.Matrix4().compose(new T.Vector3(cos(u) * q, sin(u) * q * 0.86 - 0.0005, z), new T.Quaternion().setFromUnitVectors(up, new T.Vector3(-sin(u), cos(u) * 0.86, 0).normalize()), one) }); } };
    stitch(22, 0.0411, 0.0455, 0.0040, 0.0006, 0xc9a77a); stitch(15, 0.0270, 0.0826, 0.0052, 0.00066, 0xf6d9a8);
    const pin = new T.Matrix4().makeRotationX(-0.17).setPosition(0, 0.0338, 0.0655); parts.push({ geo: slab(OUT, S, 0.0024), at: pin, color: GOLD, kind: 3 }, { geo: slab(INN, S, 0.0029), at: pin, color: INK });
    return LAB.lit.merge(parts);
  }

  /* how a thing lies in a hand. it.fit = { palm: radius, rod: 1, axis: [x, y, z], turn: Quaternion }   round, or a handle: axis points from the hand to its far end
                                          { pinch: how far thumb and index close, fold: how far the other three } or { side: 1 }, q: [x, y, z] (its turn), at: [x, y, z] (which place of it is held)
     writes its place to p and its turn to q, in the grip's own space; q stays as it is where the fit has no turn of its own */
  const BOW = -0.5, SLOPE = 0.5, XAXIS = new T.Vector3(1, 0, 0), _e = new T.Euler(), _d = new T.Vector3(), _a = new T.Vector3(), _r = new T.Quaternion();
  LAB.fitted = function (h, it, p, q) {
    const f = it.fit, m = h.model, s = h.side < 0 ? -1 : 1; if (!f || !m) return false; m.place(f.palm ? 'palm' : f.pinch ? 'pinch' : 'side', f.palm, p);
    if (f.rod) { _d.set(-cos(SLOPE) * s, 0, -sin(SLOPE)).applyQuaternion(m.hand.quaternion).applyAxisAngle(XAXIS, BOW); if (f.turn) q.copy(f.turn); else q.identity(); _a.fromArray(f.axis || [0, 1, 0]).applyQuaternion(q); q.premultiply(_r.setFromUnitVectors(_a, _d)); }
    else if (f.q) q.setFromEuler(_e.set(f.q[0], f.q[1] * s, f.q[2] * s));
    if (f.at) p.sub(_a.set(f.at[0] * s, f.at[1], f.at[2]).applyQuaternion(q)); return true;
  };

  LAB.glove = function (side) {
    const root = new T.Group(), hand = new T.Group(); hand.rotation.z = side * -1.15; root.add(hand); if (side < 0) hand.scale.x = -1;
    const still = cuff(), H = window.VRHAND.make(T, Object.assign({ extra: still }, SHAPE)), n = H.count, from = n - still.attributes.position.count, cream = new T.Color(CREAM);
    const paint = new Float32Array(n * 4), kind = new Float32Array(n); for (let i = 0; i < from; i++) paint.set([cream.r, cream.g, cream.b, 1], i * 4); paint.set(still.attributes.paint.array, from * 4); kind.set(still.attributes.kind.array, from);
    H.geo.setAttribute('paint', new T.BufferAttribute(paint, 4)); H.geo.setAttribute('kind', new T.BufferAttribute(kind, 1)); H.geo.setAttribute('aRest', new T.BufferAttribute(H.still(), 3));
    const mat = LAB.lit({ gloss: 0.22, hand: true }), mesh = new T.Mesh(H.geo, mat), palm = new T.Object3D(), at = new T.Vector3(); mesh.frustumCulled = false; hand.add(mesh, palm);
    const fingers = SHAPE.fingers.map((f, i) => { const k = new T.Object3D(), tip = new T.Object3D(); k.position.fromArray(f.at).multiplyScalar(0.001); hand.add(k, tip); H.tip(i + 1, tip.position); return { k, tip, index: i === 0 }; }), want = { trigger: 0, grip: 0, touch: 0, point: 0, hook: 0, side: 0, hold: 0, at: new T.Vector3(), rod: false, curls: null }; let lit = false, bow = 0;
    return { root, hand, fingers, palm, mesh, mat, shape: H,
      // where a thing belongs in this hand, in the grip's own space: 'palm' and a radius, 'pinch', 'side' (a rim), 'edge' (js/vr-hand.js: H.place)
      place(kind, r, out) { H.place(kind, r, out); if (side < 0) out.x = -out.x; return out.applyQuaternion(hand.quaternion); },
      /* the pose of this frame: the fingers follow the grip, the index the trigger, the thumb a resting thumb. A thing in the hand says how it is
         held (it.fit, below; it.hug: something flat, by its edge), or only how far they close round it (it.curl, 0…1). Near something to press
         (h.near, 0…1) the index stretches out and the others fold away */
      pose(h, dt) {
        const it = h.held, c = it ? (it.curl != null ? it.curl : Math.max(0.55, h.grip01)) : 0;
        const f = it && it.fit; want.trigger = f && f.pinch ? f.pinch : it ? c : h.trig; want.grip = f && f.pinch ? f.fold || 0.3 : it ? c : h.grip01; want.touch = it ? 1 : h.thumbOn; want.point = it ? 0 : h.near || 0; want.hook = it && it.hug ? 1 : 0; want.side = f && f.side ? 1 : 0; want.curls = h.bare && !it ? h.curls : null;
        want.hold = f && f.palm || 0; if (want.hold) { H.place('palm', want.hold, want.at); want.rod = !!f.rod; }
        // round the handle of a tool the fist bows forward, as yours does; the palm stays where it is
        const to = f && f.rod ? BOW : 0; if (bow !== to) { bow = Math.abs(bow - to) < 0.002 ? to : LAB.damp(bow, to, 16, dt); root.rotation.x = bow; at.set(0, 0, 0); if (bow) { this.place('palm', f && f.palm || 0.015, at); root.position.copy(at).sub(at.applyAxisAngle(XAXIS, bow)); } else root.position.set(0, 0, 0); }
        if (H.drive(want, dt)) for (let i = 0; i < 4; i++) H.tip(i + 1, fingers[i].tip.position); h.near = 0;
      },
      light(ease) { mesh.getWorldPosition(at); LAB.light.on(mat.uniforms.amb.value, at.x, at.y, at.z, lit ? ease : 1); lit = true; } };
  };

  // ═══ the button on the left wrist: the way back to the arcade, from inside a game ═════════════════════════════════════════
  LAB.wristButton = function (h) {
    const g = new T.Group(); g.position.set(0, 0.0325, 0.0665); g.rotation.x = -0.12; h.model.hand.add(g); const cyl = (a, b, y) => new T.CylinderGeometry(a, b, y, 28), S = 0.00052, sh = (p, d) => { const s = new T.Shape(); p.forEach(([x, y], i) => (i ? s.lineTo((x - 20) * S, (20 - y) * S) : s.moveTo((x - 20) * S, (20 - y) * S))); return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).rotateX(-Math.PI / 2); };
    const strap = new T.TorusGeometry(0.0405, 0.0022, 8, 40); strap.scale(1, 0.86, 3.6); const mat = LAB.lit({ gloss: 0.7 }), base = new T.Mesh(LAB.lit.merge([{ geo: cyl(0.0205, 0.0222, 0.008), color: 0xffc256, kind: 3 }, { geo: new T.TorusGeometry(0.0192, 0.0016, 8, 32).rotateX(Math.PI / 2), at: [0, 0.0042, 0], color: 0xffd98a, kind: 3 }, { geo: strap, at: [0, -0.0325, 0], color: 0x2a1c30 }]), mat);
    const out = [[4.5, 1.5], [28.5, 1.5], [28.5, 6.5], [35.5, 6.5], [35.5, 38.5], [4.5, 38.5]], inn = [[8.5, 5.5], [24.5, 5.5], [24.5, 10.5], [31.5, 10.5], [31.5, 34.5], [8.5, 34.5]];
    const cap = new T.Mesh(LAB.lit.merge([{ geo: cyl(0.0168, 0.0176, 0.006), color: 0xe5323c }, { geo: sh(out, 0.0008), at: [0, 0.003, 0], color: 0xfff6e2 }, { geo: sh(inn, 0.0012), at: [0, 0.003, 0], color: 0xe5323c }]), mat); cap.position.y = 0.006; g.add(base, cap); if (h.side < 0) g.scale.x = -1; g.visible = false; h.wrist = { g, cap, armed: true, up: 0.006, down: 0.0025, amb: mat.uniforms.amb.value };
  };
})();
