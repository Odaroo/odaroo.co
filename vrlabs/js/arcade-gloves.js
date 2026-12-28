/* THE GLOVES — your hands, in the arcade and in every game of this page. A cream glove with a rolled hem, a red cuff and a small brass
   cartridge pinned to it. One skin for each hand (js/arcade-gloves-mesh.js, modelled in Blender by tools/vr-bake/rooms/gloves.py),
   bent by fifteen bones, so a finger curls like a finger and not like two pills.
   LAB.glove(side) → { root, hand, fingers: [{ k, j, e, tip, index }], thumb: { g, j }, palm, pose(h, dt), light(ease) }   by Odaroo & Co. */
'use strict';
(function () {
  const T = THREE, LAB = window.LAB, D = window.ARCADE_GLOVE, B = D.bones;
  const bytes = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  let geo = null;
  function skin() {
    if (geo) return geo; const g = (geo = new T.BufferGeometry()), i16 = (s) => new Int16Array(bytes(s).buffer), n = D.n, p = i16(D.p), c = bytes(D.c), paint = new Float32Array(n * 4), P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = p[i] / 32767 * D.scale;
    for (let i = 0; i < n * 4; i++) { const v = c[i] / 255; paint[i] = i % 4 === 3 ? v : v * v; } g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(i16(D.q), 3, true)); g.setAttribute('paint', new T.BufferAttribute(paint, 4)); g.setAttribute('kind', new T.BufferAttribute(Float32Array.from(bytes(D.k)), 1)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute('joint', new T.BufferAttribute(Float32Array.from(bytes(D.j)), 2)); g.setAttribute('share', new T.BufferAttribute(Float32Array.from(bytes(D.s), (v) => v / 255), 1)); g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(D.f).buffer), 1)); g.boundingSphere = new T.Sphere(new T.Vector3(0, 0, -0.02), 0.2); return g;
  }
  LAB.PALM = new T.Vector3(0, -0.015, -0.055);        // where a thing pulled to the hand is held, in the grip's own space
  /* how far each finger closes: the outer ones a little more, the way a hand does. [at rest, closed] for the three joints */
  const REST = [[0.05, 0.13, 0.09], [0.13, 0.20, 0.13], [0.19, 0.26, 0.17], [0.23, 0.31, 0.20]], SHUT = [[1.22, 1.42, 0.86], [1.30, 1.45, 0.90], [1.33, 1.46, 0.92], [1.36, 1.48, 0.94]], SPREAD = [0.085, 0.020, -0.045, -0.125];
  // round the edge of something flat (it.hug): the fingers straight past it and closed behind, the thumb on its face. Worked out against a cartridge, so that nothing sinks into it
  const HUG = [[0.06, 1.30, 0.30], [0.08, 1.36, 0.32], [0.12, 1.42, 0.38], [0.16, 1.50, 0.45]], HUGT = [-1.25, 0.45, -0.2];
  LAB.glove = function (side) {
    const root = new T.Group(), hand = new T.Group(); hand.rotation.z = side * -1.15; root.add(hand); const fingers = [], bones = [hand];
    for (let i = 0; i < 4; i++) { const L = B.fl[i], k = new T.Group(), j = new T.Group(), e = new T.Group(), tip = new T.Object3D(); k.position.set(B.fx[i], B.ky, B.fz[i]); j.position.z = -B.seg[0] * L; e.position.z = -B.seg[1] * L; tip.position.z = -(B.tip - B.seg[0] - B.seg[1]) * L; hand.add(k); k.add(j); j.add(e); e.add(tip); k.rotation.order = 'YXZ'; fingers.push({ k, j, e, tip, index: i === 0, c: 0, open: 0 }); bones.push(k, j, e); }
    const th = new T.Group(), tj = new T.Group(); th.position.fromArray(B.th); th.rotation.set(...B.tr); tj.position.z = -B.ts; hand.add(th); th.add(tj); bones.push(th, tj); const palm = new T.Object3D(); hand.add(palm);
    const mat = LAB.lit({ gloss: 0.22, bones: bones.length }), M = mat.uniforms.bone.value, mesh = new T.Mesh(skin(), mat); mesh.frustumCulled = false; hand.add(mesh); if (side < 0) hand.scale.x = -1;
    // where every bone hung when the skin was made
    const own = bones.map((b) => { b.updateMatrix(); return new T.Matrix4(); }), inv = []; const chain = () => { for (let n = 1; n < bones.length; n++) { const b = bones[n]; b.updateMatrix(); b.parent === hand ? own[n].copy(b.matrix) : own[n].multiplyMatrices(own[n - 1], b.matrix); } }; chain(); own.forEach((m) => inv.push(m.clone().invert()));
    const set = () => { chain(); for (let n = 1; n < bones.length; n++) M[n].multiplyMatrices(own[n], inv[n]); }; const at = new T.Vector3(); let lit = false;
    const G = { root, hand, fingers, thumb: { g: th, j: tj }, palm, mesh, mat,
      /* the pose of this frame: the fingers follow the grip, the index the trigger, the thumb a resting thumb. A thing in the hand may say how
         far they close round it (it.curl, 0…1); near something to press (h.near, 0…1) the index stretches out and the others fold away */
      pose(h, dt) {
        const it = h.held, near = it ? 0 : LAB.clamp(h.near || 0, 0, 1), hold = it ? (it.curl != null ? it.curl : 0.55) : 0;
        G.hug = LAB.damp(G.hug || 0, it && it.hug ? 1 : 0, 18, dt); const u = G.hug, w = 1 - u;
        for (let i = 0; i < 4; i++) {
          const f = fingers[i], g = HUG[i]; let c = h.bare && !it ? h.curls[i] : it ? (it.curl != null ? it.curl : Math.max(hold, f.index ? h.trig : h.grip01)) : f.index ? h.trig * (1 - near) : Math.max(h.grip01, near * 0.92); f.c = LAB.damp(f.c, c, 26, dt); f.open = LAB.damp(f.open, f.index ? near : 0, 18, dt);
          const r = REST[i], s = SHUT[i], o = 1 - f.open; f.k.rotation.x = -(r[0] * o + (s[0] - r[0]) * f.c) * w - g[0] * u; f.j.rotation.x = -(r[1] * o + (s[1] - r[1]) * f.c) * w - g[1] * u; f.e.rotation.x = -(r[2] * o + (s[2] - r[2]) * f.c) * w - g[2] * u; f.k.rotation.y = SPREAD[i] * (1 - f.c) * w;
        }
        const tc = Math.max(h.thumbOn * 0.55, hold * 0.75, h.grip01 * 0.5, near * 0.7); G.tc = LAB.damp(G.tc || 0, tc, 22, dt); th.rotation.y = (B.tr[1] - G.tc * 0.62) * w + HUGT[1] * u; th.rotation.x = (B.tr[0] - G.tc * 0.22) * w + HUGT[0] * u; tj.rotation.x = (-0.10 - G.tc * 0.80) * w + HUGT[2] * u; set(); h.near = 0;
      },
      light(ease) { mesh.getWorldPosition(at); LAB.light.on(mat.uniforms.amb.value, at.x, at.y, at.z, lit ? ease : 1); lit = true; } };
    set(); return G;
  };

  // ═══ the button on the left wrist: the way back to the arcade, from inside a game ═════════════════════════════════════════
  LAB.wristButton = function (h) {
    const g = new T.Group(); g.position.set(0, 0.0325, 0.0665); g.rotation.x = -0.12; h.model.hand.add(g); const cyl = (a, b, y) => new T.CylinderGeometry(a, b, y, 28), S = 0.00052, sh = (p, d) => { const s = new T.Shape(); p.forEach(([x, y], i) => (i ? s.lineTo((x - 20) * S, (20 - y) * S) : s.moveTo((x - 20) * S, (20 - y) * S))); return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).rotateX(-Math.PI / 2); };
    const strap = new T.TorusGeometry(0.0405, 0.0022, 8, 40); strap.scale(1, 0.86, 3.6); const mat = LAB.lit({ gloss: 0.7 }), base = new T.Mesh(LAB.lit.merge([{ geo: cyl(0.0205, 0.0222, 0.008), color: 0xffc256, kind: 3 }, { geo: new T.TorusGeometry(0.0192, 0.0016, 8, 32).rotateX(Math.PI / 2), at: [0, 0.0042, 0], color: 0xffd98a, kind: 3 }, { geo: strap, at: [0, -0.0325, 0], color: 0x2a1c30 }]), mat);
    const out = [[4.5, 1.5], [28.5, 1.5], [28.5, 6.5], [35.5, 6.5], [35.5, 38.5], [4.5, 38.5]], inn = [[8.5, 5.5], [24.5, 5.5], [24.5, 10.5], [31.5, 10.5], [31.5, 34.5], [8.5, 34.5]];
    const cap = new T.Mesh(LAB.lit.merge([{ geo: cyl(0.0168, 0.0176, 0.006), color: 0xe5323c }, { geo: sh(out, 0.0008), at: [0, 0.003, 0], color: 0xfff6e2 }, { geo: sh(inn, 0.0012), at: [0, 0.003, 0], color: 0xe5323c }]), mat); cap.position.y = 0.006; g.add(base, cap); if (h.side < 0) g.scale.x = -1; g.visible = false; h.wrist = { g, cap, armed: true, up: 0.006, down: 0.0025, amb: mat.uniforms.amb.value };
  };
})();
