/* THE HAND — one hand for every game's VR, dressed by each game.
   Master copy: tools/vr-kit/vr-hand.js. tools/vr-kit/sync.cjs copies it into the games; change it only there.

   Why it is built this way: a hand made of one skin tears and stretches when fingers move on their own.
   So here every finger is a closed shape of its own, plugged into a ball in the palm. A finger bends along
   an arc at each joint; the inside of a bend folds into a crease, it can never turn inside out; nothing is
   shared between two fingers, so nothing can stretch from one to the next. Where a finger leaves the palm,
   both sides swell a little towards each other and take the same light: it reads as one skin.

   Right hand, metres: the middle of the palm is 0, fingers point to -Z, the back of the hand is +Y, the
   thumb is on the -X side. For the left hand set mesh.scale.x = -1.

     const H = VRHAND.make(THREE, { ...what differs from VRHAND.SOFT });
     const mesh = new THREE.Mesh(H.geo, yourMaterial);              // one geometry per hand
     H.drive({ trigger, grip, touch, point, hold, hook, open }, dt);      // every frame: all that is needed
     H.tip(1, vector3)                                              // where the index finger ends

   What a shader gets: position, normal, uv (round the finger, along it) and
     aPart  0 thumb, 1 index … 4 little finger, 5 palm          aAlong 0 at the knuckle … 1 at the tip (palm: 0 wrist … 1 knuckles)
     aBand  1 on the ring of a finger (only with spec.band)
     aSide  1 on the back of the hand … -1 on the palm side      aAO    soft shade, 1 = open, darker in creases and under closed fingers */
(function () {
  'use strict';
  const D = Math.PI / 180, MM = .001, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
  const ease = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, hyp = Math.hypot;
  const norm = v => { const l = hyp(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  /* ---- the shape, in millimetres ---- */
  const SOFT = {
    fingers: [      // knuckle, three lengths, thickness at the knuckle / middle joint / end joint, how far it fans out, how its plane leans
      { at: [-27.5, 1.5, -39], len: [39, 25, 23], r: [10.6, 10, 9.2], fan: -5, lean: -7 },
      { at: [-9, 3.6, -44], len: [43, 28, 24], r: [10.9, 10.3, 9.4], fan: -1, lean: -2 },
      { at: [10, 2.6, -41], len: [40, 26, 24], r: [10.5, 9.9, 9], fan: 4, lean: 5 },
      { at: [27, -1, -34], len: [31, 20, 21], r: [9.6, 9, 8.2], fan: 10, lean: 12 }],
    thumb: { at: [-15.5, -4.6, 20], len: [38, 26, 25], r: [14.6, 12.6, 11.3, 10.4] },
    palm: { w: 38, front: 40, top: 12, wrist: [24.5, 14.5], end: 64, hollow: 1 },
    bend: 14,          // length of the arc a joint bends along
    bump: .10,         // how much a bent joint stands out on the back
    tip: 1.12,         // how long the round end is
    seg: 12,           // points round a finger
    rigid: false,      // true: every part of a finger is a stiff bead (porcelain, metal)
    melt: 8,           // how far a finger and the palm run into each other (0 = they stand side by side, as beads do)
    band: null,        // a ring on every finger: { at, thumb (0 knuckle … 1 tip, on a straight part), w, h (mm) }. aBand is 1 on it
    spring: null,      // [stiffness, damping]: the fingers swing a little too far and come back, like rubber
    extra: null,       // a still geometry that belongs to the hand (a cuff, a ring): drawn with it in one go, aPart = 6
    hook: { bend: [6, 84, 24], thumb: [-14, -38, -33] },      // round the edge of something flat: the three bends of a finger, and where the thumb lies on its face
    rest: [0, .17, .22, .27, .32]
  };

  /* the ways a thumb can lie round a thing (its five angles), and the place kept for where each of them has it. One list for all hands of the same build */
  const LIBS = new Map(), libOf = (S) => { const key = JSON.stringify([S.thumb, S.bend, S.tip, S.rigid, S.band]); let l = LIBS.get(key); if (l) return l; l = []; for (const a of [-5, 15, 35, 55, 75]) for (const b of [-86, -72, -56, -40, -24, -8]) for (const w of [20, 60, 90, 118]) for (const d of [0, 25, 50]) for (const f of [0, 30, 62]) l.push([a, b, w, d, f]); l.at = new Float32Array(l.length * 24); l.n = 0; LIBS.set(key, l); return l; };

  function make(T, spec) {
    const S = Object.assign({}, SOFT, spec || {}); S.thumb = Object.assign({}, SOFT.thumb, spec && spec.thumb); S.palm = Object.assign({}, SOFT.palm, spec && spec.palm);
    const K = S.rigid ? 0 : S.melt, NF = S.fingers.length, SEG = S.seg, parts = [], UV = [], PART = [], ALONG = [], SIDE = [], BAND = [], IX = [], COS = [], SIN = []; let P = [], N = [], AO = []; for (let m = 0; m <= SEG; m++) { COS.push(Math.cos(m / SEG * Math.PI * 2)); SIN.push(Math.sin(m / SEG * Math.PI * 2)); }

    /* ---- one finger: rings along its length ---- */
    function plan(len, r, part) {      // where the rings lie: thick on the arcs, thin on the straight parts
      const L = len[0] + len[1] + len[2], j1 = len[0], j2 = len[0] + len[1], rings = [], tipR = r[r.length - 1], tipL = tipR * S.tip;
      const rad = s => { const k = r.length === 4 ? [r[0], r[1], r[2], r[3]] : [r[0], r[1], r[2], r[2] * .97];
        return s < j1 ? mix(k[0], k[1], ease(0, j1, s)) : s < j2 ? mix(k[1], k[2], ease(j1, j2, s)) : mix(k[2], k[3], ease(j2, L, s)); };
      const at = (s, bone) => { let q = 1; if (s > L - tipL) { const u = clamp((s - (L - tipL)) / tipL, 0, 1); q = Math.sqrt(Math.max(0, 1 - u * u)); } rings.push({ s, r: rad(Math.min(s, L - tipL)) * q, bone }); };
      const w1 = Math.min(S.bend, len[1] * .8, len[0] * .8), w2 = Math.min(S.bend * .92, len[1] * .75, (len[2] - tipL * .6) * 1.1);
      const a = j1 - w1 / 2, b = j1 + w1 / 2, c = j2 - w2 / 2, d = j2 + w2 / 2, e = L - tipL;
      [1, .9, .66, .34].forEach(u => rings.push({ s: -r[0] * u, r: r[0] * Math.sqrt(Math.max(0, 1 - u * u)) })); [0, a * .36, a * .7].forEach(s => at(s)); for (let i = 0; i <= 5; i++) at(mix(a, b, i / 5)); at((b + c) / 2); for (let i = 0; i <= 4; i++) at(mix(c, d, i / 4)); if (e - d > 2) at((d + e) / 2);
      [0, .34, .6, .8, .93, 1].forEach(u => { if (e + u * tipL > d + .3) at(e + u * tipL); });
      const Q = S.band; if (Q) { const s0 = (part ? Q.at : Q.thumb || Q.at) * L, w = Q.w / 2, h = Q.h; for (let i = rings.length; i--;) if (rings[i].s > s0 - w - 1.2 && rings[i].s < s0 + w + 1.2) rings.splice(i, 1); [[-w - .5, 0, 0], [-w, .15, 1], [-w * .8, .75, 1], [-w * .3, 1, 1], [w * .3, 1, 1], [w * .8, .75, 1], [w, .15, 1], [w + .5, 0, 0]].forEach(([o, k, b]) => rings.push({ s: s0 + o, r: rad(s0 + o) + h * k, band: b })); rings.sort((a, b) => a.s - b.s); }
      return { L, j1, j2, w1, w2, rings, part, tipR };
    }
    function beads(len, r, part) {      // stiff parts: each one a bead with round ends that share their middle with the next one's
      const L = len[0] + len[1] + len[2], R = r.length === 4 ? r : [r[0], r[1], r[2], r[2] * .96], rings = [], j = [0, len[0], len[0] + len[1], L - R[3] * S.tip];
      for (let b = 0; b < 3; b++) { const A = j[b], B = j[b + 1], ra = R[b], rb = R[b + 1] * (b < 2 ? .985 : 1), tl = b === 2 ? S.tip : 1;
        [1, .92, .72, .4].forEach(u => rings.push({ s: A - ra * u, r: ra * Math.sqrt(Math.max(0, 1 - u * u)), bone: b }));
        for (let i = 0; i <= 4; i++) { const t = i / 4; rings.push({ s: mix(A, B, t), r: mix(ra, rb, ease(0, 1, t)), bone: b, t }); }
        [.4, .72, .92, 1].forEach(u => rings.push({ s: B + rb * tl * u, r: rb * Math.sqrt(Math.max(0, 1 - u * u)), bone: b })); }
      return { L, j1: len[0], j2: len[0] + len[1], w1: 0, w2: 0, rings, part, tipR: R[3], stiff: true };
    }
    function addTube(F) {
      F.v0 = P.length / 3; const n = F.rings.length;
      F.rings.forEach((q, k) => { q.slope = 0; for (let m = 0; m <= SEG; m++) { P.push(0, 0, 0); N.push(0, 1, 0); UV.push(m / SEG, clamp(q.s / F.L, 0, 1)); PART.push(F.part); ALONG.push(clamp(q.s / F.L, 0, 1)); SIDE.push(-Math.cos(m / SEG * Math.PI * 2)); BAND.push(q.band || 0); AO.push(1); } });
      for (let k = 0; k < n; k++) { const a = F.rings[Math.max(0, k - 1)], b = F.rings[Math.min(n - 1, k + 1)], me = F.rings[k], up = a.bone === me.bone ? a : me, dn = b.bone === me.bone ? b : me; me.slope = dn.s > up.s ? (dn.r - up.r) / (dn.s - up.s) : 0; if (me.r < .02 * F.tipR) me.pole = me.s < F.L / 2 && !(k && F.rings[k - 1].bone === me.bone) ? 1 : -1; }
      for (let k = 0; k + 1 < n; k++) { if (F.rings[k].bone !== F.rings[k + 1].bone) continue; for (let m = 0; m < SEG; m++) { const a = F.v0 + k * (SEG + 1) + m, b = a + 1, c = a + SEG + 1, d = c + 1; IX.push(a, c, b, b, c, d); } }
      F.r0 = F.rings.find(q => q.s >= 0).r; F.r1 = F.rings.reduce((a, q) => Math.abs(q.s - F.j1) < Math.abs(a.s - F.j1) ? q : a).r; F.melt = K ? (F.part ? F.r0 * 1.2 + K + 5 : F.j1 + 6) : -1e9; parts.push(F); return F;
    }
    const mk = S.rigid ? beads : plan;
    const TH = addTube(mk(S.thumb.len, S.thumb.r, 0)); TH.at = S.thumb.at;
    S.fingers.forEach((f, i) => { const F = addTube(mk(f.len, f.r, i + 1)); F.at = f.at; F.fan = f.fan; F.lean = f.lean; });

    /* a finger's own directions: forward, up, across */
    function frameTo(o, fan, lean) { const f = o.f, u = o.u, l = o.l, cf = Math.cos(fan * D), sf = Math.sin(fan * D), c = Math.cos(lean * D), s = Math.sin(lean * D); f[0] = sf; f[1] = 0; f[2] = -cf; u[0] = cf * s; u[1] = c; u[2] = sf * s; l[0] = f[1] * u[2] - f[2] * u[1]; l[1] = f[2] * u[0] - f[0] * u[2]; l[2] = f[0] * u[1] - f[1] * u[0]; return o; }
    function frame(fan, lean) { const f = [Math.sin(fan * D), 0, -Math.cos(fan * D)], c = Math.cos(lean * D), s = Math.sin(lean * D), r0 = [Math.cos(fan * D), 0, Math.sin(fan * D)]; const u = [r0[0] * s, c, r0[2] * s]; return { f, u, l: cross(f, u) }; }
    /* write one finger: base point, directions, three bends (rad) */
    const cur = { x: 0, y: 0, z: 0 }, tips = [], pads = []; for (let i = 0; i <= NF; i++) { tips.push([0, 0, 0]); pads.push([0, 0, 0]); }
    function theta(F, s, a1, a2, a3) { return a1 + (F.w1 ? clamp((s - F.j1) / F.w1 + .5, 0, 1) : s > F.j1 ? 1 : 0) * a2 + (F.w2 ? clamp((s - F.j2) / F.w2 + .5, 0, 1) : s > F.j2 ? 1 : 0) * a3; }
    function centre(F, B, f, u, a1, a2, a3, s, out) {      // the middle line, exact (arcs of one circle between straight parts)
      let x = 0, y = 0, at = 0, t0 = a1; const go = to => { if (to <= at) return; const t1 = theta(F, to, a1, a2, a3), dt = t1 - t0, ds = to - at; if (Math.abs(dt) > 1e-4) { x += ds * (Math.sin(t1) - Math.sin(t0)) / dt; y += ds * (Math.cos(t0) - Math.cos(t1)) / dt; } else { x += ds * Math.cos(t0); y += ds * Math.sin(t0); } at = to; t0 = t1; };
      if (s < 0) { x = s * Math.cos(a1); y = s * Math.sin(a1); t0 = a1; }
      else if (F.stiff) { const p1 = Math.min(s, F.j1); x = p1 * Math.cos(a1); y = p1 * Math.sin(a1); if (s > F.j1) { const p2 = Math.min(s, F.j2) - F.j1; x += p2 * Math.cos(a1 + a2); y += p2 * Math.sin(a1 + a2); } if (s > F.j2) { x += (s - F.j2) * Math.cos(a1 + a2 + a3); y += (s - F.j2) * Math.sin(a1 + a2 + a3); } t0 = theta(F, s, a1, a2, a3); }
      else { for (const k of [F.j1 - F.w1 / 2, F.j1 + F.w1 / 2, F.j2 - F.w2 / 2, F.j2 + F.w2 / 2]) go(Math.min(s, k)); go(s); }
      out[0] = B[0] + x * f[0] - y * u[0]; out[1] = B[1] + x * f[1] - y * u[1]; out[2] = B[2] + x * f[2] - y * u[2]; return t0; }
    const C = [0, 0, 0], UP = [0, 1, 0];
    const FV = new Float64Array([0, 0, 1, 0, 0, 0, 0]);      // what `feel` finds at a point (how far inside the palm's shape, and its way out), and that point. A typed array: shared plain numbers would be thrown away by the thousand
    function write(F, B, fr, a1, a2, a3, shut) {      // one walk along the finger; nothing is allocated here
      const g0 = F.part ? UP : fr.u;
      const f = fr.f, u = fr.u, l = fr.l, fx = f[0], fy = f[1], fz = f[2], ux = u[0], uy = u[1], uz = u[2], lx = l[0], ly = l[1], lz = l[2]; let v = F.v0 * 3, q = F.v0, x = 0, y = 0, sAt = 0, tAt = a1, bone = -1, jx = 0, jy = 0, j = 0;
      for (let n = 0; n < F.rings.length; n++) {
        const R = F.rings[n], s = R.s; let t, k = 0, big = 0;
        if (F.stiff) { if (R.bone !== bone) { bone = R.bone; const a = bone === 1 ? a1 : bone === 2 ? a1 + a2 : 0, d = bone === 1 ? F.j1 : bone === 2 ? F.j2 - F.j1 : 0; jx += d * Math.cos(a); jy += d * Math.sin(a); j = bone === 1 ? F.j1 : bone === 2 ? F.j2 : 0; } t = bone === 0 ? a1 : bone === 1 ? a1 + a2 : a1 + a2 + a3; x = jx + (s - j) * Math.cos(t); y = jy + (s - j) * Math.sin(t); }
        else { const e1 = (s - F.j1) / F.w1, e2 = (s - F.j2) / F.w2; t = a1 + clamp(e1 + .5, 0, 1) * a2 + clamp(e2 + .5, 0, 1) * a3; const ds = s - sAt, dt = t - tAt; if (dt > 1e-4 || dt < -1e-4) { x += ds * (Math.sin(t) - Math.sin(tAt)) / dt; y += ds * (Math.cos(tAt) - Math.cos(t)) / dt; } else { x += ds * Math.cos(t); y += ds * Math.sin(t); } sAt = s; tAt = t;
          if (e1 > -.501 && e1 < .501) { k = a2 / F.w1; big = S.bump * Math.sin(a2 / 2) * Math.cos(e1 * Math.PI); } else if (e2 > -.501 && e2 < .501) { k = a3 / F.w2; big = S.bump * Math.sin(a3 / 2) * Math.cos(e2 * Math.PI); } }
        const cx = B[0] + x * fx - y * ux, cy = B[1] + x * fy - y * uy, cz = B[2] + x * fz - y * uz, c = Math.cos(t), sn = Math.sin(t), tx = c * fx - sn * ux, ty = c * fy - sn * uy, tz = c * fz - sn * uz, nx = sn * fx + c * ux, ny = sn * fy + c * uy, nz = sn * fz + c * uz;
        const root = K || R.bone ? 0 : .38 * (1 - ease(-.75, .9, s / F.rings[4].r)), melts = s < F.melt, far = ease(.25, .8, s / F.L), low = k > 0 ? -.93 / k : -1e9, dent = .5 * clamp(k * R.r * .9, 0, 1);
        for (let m = 0; m <= SEG; m++, v += 3, q++) {
          const co = -COS[m], si = SIN[m]; let up = R.r * co * (co > 0 ? .95 + big : .98); if (up < low) up = low; const ac = R.r * si;
          let px = cx + up * nx + ac * lx, py = cy + up * ny + ac * ly, pz = cz + up * nz + ac * lz, fold = 1;
          let a, b, d; if (R.pole) { a = -R.pole * tx; b = -R.pole * ty; d = -R.pole * tz; } else { const g = R.slope / Math.max(.25, 1 + k * R.r * co); a = co * nx + si * lx - g * tx; b = co * ny + si * ly - g * ty; d = co * nz + si * lz - g * tz; const h = 1 / Math.sqrt(a * a + b * b + d * d || 1); a *= h; b *= h; d *= h; }
          if (melts) { FV[4] = px; FV[5] = py; FV[6] = pz; feel(); const FD = FV[0], FX = FV[1], FY = FV[2], FZ = FV[3]; let h = 1 - Math.abs(FD) / K; if (h > 0) { const o = h * h * (F.part ? 1 : 1 - clamp(a * FX + b * FY + d * FZ, 0, 1)); px += a * o * K * .25; py += b * o * K * .25; pz += d * o * K * .25; fold = 1 - .2 * o; } h = clamp(.5 + .5 * FD / K, 0, 1); if (h < 1) { a = FX + (a - FX) * h; b = FY + (b - FY) * h; d = FZ + (d - FZ) * h; h = 1 / Math.sqrt(a * a + b * b + d * d || 1); a *= h; b *= h; d *= h; } }
          P[v] = px * MM; P[v + 1] = py * MM; P[v + 2] = pz * MM; N[v] = a; N[v + 1] = b; N[v + 2] = d;
          const inn = co < 0 ? -co : 0; AO[q] = fold * (1 - root * (1 - ease(-.35, .55, a * g0[0] + b * g0[1] + d * g0[2]))) * (1 - inn * dent) * (1 - .42 * shut * inn * far) * (1 - .12 * Math.abs(si) * shut);
        } }
      const e = F.L - F.tipR * S.tip, o = tips[F.part]; centre(F, B, f, u, a1, a2, a3, F.L, C); o[0] = C[0]; o[1] = C[1]; o[2] = C[2]; const t2 = centre(F, B, f, u, a1, a2, a3, e, C), g = pads[F.part]; for (let i = 0; i < 3; i++) g[i] = C[i] - F.tipR * .9 * (Math.sin(t2) * f[i] + Math.cos(t2) * u[i]);
    }

    /* ---- the palm: worked out from soft shapes, then drawn as one closed skin seen from its own middle ---- */
    const M = S.palm, smin = (a, b, k) => { const h = clamp(.5 + .5 * (b - a) / k, 0, 1); return mix(b, a, h) - k * h * (1 - h); }, egg = (x, y, z, c, r) => (hyp((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]) - 1) * Math.min(r[0], r[1], r[2]);
    const bones = S.fingers.map(f => ({ a: f.at, b: [f.at[0] * .46 + 1, -1.5, 33], ra: f.r[0] - (K ? .7 : 2.4), rb: 13 }));
    function sd(x, y, z) {      // four bones from the knuckles to the wrist, melted together, the two cushions of the palm, the wrist, and the hollow
      let d = egg(x, y, z, [0, -1.5, -2], [M.w * .78, M.top - 1, 37]);
      for (const b of bones) { const ax = b.b[0] - b.a[0], ay = b.b[1] - b.a[1], az = b.b[2] - b.a[2], px = x - b.a[0], py = y - b.a[1], pz = z - b.a[2], h = clamp((px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az), 0, 1); d = smin(d, hyp(px - h * ax, py - h * ay, pz - h * az) - mix(b.ra, b.rb, h), mix(3.5, 11, ease(0, .4, h))); }
      d = smin(d, egg(x, y, z, [M.w * .5, -7, 14], [13.5, 11.5, 27]), 10); d = smin(d, egg(x, y, z, [-M.w * .4, -8, 15], [15, 12.5, 23]), 10);
      const re = (hyp(x / M.wrist[0], (y + 1.5) / M.wrist[1]) - 1) * M.wrist[1]; d = smin(d, z < 38 ? hyp(Math.max(0, re + 8), 38 - z) - 8 : z > M.end - 14 ? hyp(Math.max(0, re + 12), z - M.end + 14) - 12 : re, 15);
      if (M.hollow) { const h = -egg(x, y, z, [1, -M.top - 11, -5], [18, 11 + M.hollow, 22]), k = 11, q = clamp(.5 - .5 * (h - d) / k, 0, 1); d = mix(h, d, q) + k * q * (1 - q); }
      return d; }
    /* the palm as the fingers feel it: a small box of distances and directions, read between its points */
    let feel = () => { FV[0] = 1e3; };
    if (K) { const st = 4, X0 = -M.w - 14, Y0 = -36, Z0 = -M.front - 22, gx = Math.ceil((-X0 * 2) / st) + 1, gy = 17, gz = Math.ceil((M.end * .8 - Z0) / st) + 1, d = new Float32Array(gx * gy * gz), g = new Float32Array(gx * gy * gz * 3);
      for (let k = 0, n = 0; k < gz; k++) for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++, n++) d[n] = sd(X0 + i * st, Y0 + j * st, Z0 + k * st);
      for (let k = 0, n = 0; k < gz; k++) for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++, n++) { const a = d[n + (i + 1 < gx ? 1 : 0)] - d[n - (i ? 1 : 0)], b = d[n + (j + 1 < gy ? gx : 0)] - d[n - (j ? gx : 0)], c = d[n + (k + 1 < gz ? gx * gy : 0)] - d[n - (k ? gx * gy : 0)], h = 1 / (hyp(a, b, c) || 1); g[n * 3] = a * h; g[n * 3 + 1] = b * h; g[n * 3 + 2] = c * h; }
      feel = () => { let x = clamp((FV[4] - X0) / st, 0, gx - 1.001), y = clamp((FV[5] - Y0) / st, 0, gy - 1.001), z = clamp((FV[6] - Z0) / st, 0, gz - 1.001), FD = 0, FX = 0, FY = 0, FZ = 0; const i = x | 0, j = y | 0, k = z | 0; x -= i; y -= j; z -= k; const n = i + (j + k * gy) * gx;
        for (let q = 0; q < 8; q++) { const m = n + (q & 1) + (q & 2 ? gx : 0) + (q & 4 ? gx * gy : 0), w = (q & 1 ? x : 1 - x) * (q & 2 ? y : 1 - y) * (q & 4 ? z : 1 - z); FD += d[m] * w; FX += g[m * 3] * w; FY += g[m * 3 + 1] * w; FZ += g[m * 3 + 2] * w; } FV[0] = FD; FV[1] = FX; FV[2] = FY; FV[3] = FZ; }; }
    const PV0 = P.length / 3, palmOcc = [];
    (function () {
      const nx = 24, ny = 5, nz = 14, md = [M.w - 14, 1.5, (M.front + M.end) / 2 - 13], mz = (M.end - M.front) / 2, key = new Map(), edge = u => u * u * u * u * u;
      const vert = (i, j, k) => { const id = i + j * 64 + k * 4096; if (key.has(id)) return key.get(id); const cx = i / nx * 2 - 1, cy = j / ny * 2 - 1, cz = 2 * Math.pow(k / nz, 1.55) - 1, q = [cx * md[0], cy * md[1], mz + cz * md[2]], d = norm([edge(cx), edge(cy) * 1.0001, edge(cz)]);
        let far = 46, x = 0, y = 0, z = 0; for (let n = 0; n < 60; n++) { x = q[0] + d[0] * far; y = q[1] + d[1] * far; z = q[2] + d[2] * far; const s = sd(x, y, z); if (s < .02 || far < .5) break; far -= s * .8; }
        const h = .6, g = norm([sd(x + h, y, z) - sd(x - h, y, z), sd(x, y + h, z) - sd(x, y - h, z), sd(x, y, z + h) - sd(x, y, z - h)]), n = P.length / 3;
        P.push(x * MM, y * MM, z * MM); N.push(g[0], g[1], g[2]); UV.push(.5 + x / (2 * M.w + 12), .5 - z / (M.front + M.end)); PART.push(5); ALONG.push(clamp((M.end - z) / (M.end + M.front + 12), 0, 1)); SIDE.push(clamp(g[1] * 1.4, -1, 1)); BAND.push(0); AO.push(1); key.set(id, n); return n; };
      const quad = (a, b, c, d) => IX.push(a, b, c, a, c, d);
      for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { quad(vert(i, ny, k), vert(i, ny, k + 1), vert(i + 1, ny, k + 1), vert(i + 1, ny, k)); quad(vert(i, 0, k), vert(i + 1, 0, k), vert(i + 1, 0, k + 1), vert(i, 0, k + 1)); }
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { quad(vert(0, j, k), vert(0, j, k + 1), vert(0, j + 1, k + 1), vert(0, j + 1, k)); quad(vert(nx, j, k), vert(nx, j + 1, k), vert(nx, j + 1, k + 1), vert(nx, j, k + 1)); }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { quad(vert(i, j, 0), vert(i, j + 1, 0), vert(i + 1, j + 1, 0), vert(i + 1, j, 0)); quad(vert(i, j, nz), vert(i + 1, j, nz), vert(i + 1, j + 1, nz), vert(i, j + 1, nz)); }
    })();
    const PV1 = P.length / 3;
    if (S.extra) { const a = S.extra.attributes, b = PV1, q = S.extra.index; for (let i = 0; i < a.position.count; i++) { P.push(a.position.getX(i), a.position.getY(i), a.position.getZ(i)); N.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i)); if (a.uv) UV.push(a.uv.getX(i), a.uv.getY(i)); else UV.push(0, 0); PART.push(6); ALONG.push(0); SIDE.push(clamp(a.normal.getY(i), -1, 1)); BAND.push(0); AO.push(a.aAO ? a.aAO.getX(i) : 1); } for (let i = 0; i < (q ? q.count : a.position.count); i++) IX.push(b + (q ? q.getX(i) : i)); }

    /* ---- bends: from "how far shut" (0…1) to three angles ---- */
    const B1 = S.close || [82, 100, 56], B0 = S.open || [-5, 5, 4], ang = (c, j) => mix(B0[j], B1[j], j === 0 ? ease(-.12, 1.02, c) * .5 + c * .5 : c) * D;
    const frames = parts.map(F => F.part ? frame(F.fan, F.lean) : null), fr2 = 0;
    function probe(F, fr, a, s, out, side) { const t = centre(F, F.at, fr.f, fr.u, a[0], a[1], a[2], s, C); const ca = Math.cos(t), sa = Math.sin(t); for (let i = 0; i < 3; i++) out[i] = C[i] + (side || 0) * (sa * fr.f[i] + ca * fr.u[i]); return out; }

    /* ---- the thumb: looks for its own way to the place where it belongs in each hold ---- */
    function thumbFrame(g, out) { const f = norm([-Math.cos(g[1] * D) * Math.sin(g[0] * D), Math.sin(g[1] * D), -Math.cos(g[1] * D) * Math.cos(g[0] * D)]); let r = norm(cross(f, [0, 1, 0])); const u0 = cross(r, f), c = Math.cos(g[2] * D), s = Math.sin(g[2] * D), u = [u0[0] * c - r[0] * s, u0[1] * c - r[1] * s, u0[2] * c - r[2] * s]; out.f = f; out.u = norm(u); out.l = cross(out.f, out.u); return out; }
    function reach(goal, face, start, lim) {      // five numbers: turn, tilt, roll, two bends; walk downhill until the pad of the thumb lies on the goal
      const g = start.slice(), step = [8, 8, 8, 8, 8], pad = [0, 0, 0], fr = { f: 0, u: 0, l: 0 }, F = TH; const cost = q => { thumbFrame(q, fr); const a = [0, q[3] * D, q[4] * D], t = centre(F, F.at, fr.f, fr.u, 0, a[1], a[2], F.L - F.tipR * S.tip * .8, C), ca = Math.cos(t), sa = Math.sin(t); let e = 0, w = 0; for (let i = 0; i < 3; i++) { const n = sa * fr.f[i] + ca * fr.u[i]; pad[i] = C[i] - F.tipR * .92 * n; e += (pad[i] - goal[i]) * (pad[i] - goal[i]); w += -n * face[i]; } for (let i = 0; i < 5; i++) e += (q[i] - start[i]) * (q[i] - start[i]) * .0035; return e + (1 - w) * 14; };
      let best = cost(g); for (let n = 0; n < 90; n++) { let moved = false; for (let i = 0; i < 5; i++) for (const d of [step[i], -step[i]]) { const o = g[i]; g[i] = clamp(o + d, lim[i][0], lim[i][1]); const c = cost(g); if (c < best - 1e-4) { best = c; moved = true; } else g[i] = o; } if (!moved) for (let i = 0; i < 5; i++) step[i] *= .6; if (step[0] < .05) break; } return g; }
    const LIM = [[-20, 85], [-75, 40], [-20, 120], [-8, 70], [-12, 80]], THP = Object.assign({ rest: [36, -14, 42, 12, 16], up: [50, 9, 30, -4, -12] }, S.thumb.poses);
    const one = parts[1], two = parts[2], pt = [0, 0, 0], q0 = [0, 0, 0], q1 = [0, 0, 0];
    const PINCH = S.pinch || .66; { const a = [ang(PINCH, 0), ang(PINCH, 1), ang(PINCH, 2)], fr = frames[1]; probe(one, fr, a, one.L - one.tipR * .9, q0, 0); probe(one, fr, a, one.L - one.tipR * .9, q1, -one.tipR * .95); THP.pinch = THP.pinch || reach(q1, norm([q0[0] - q1[0], q0[1] - q1[1], q0[2] - q1[2]]), [30, -34, 62, 20, 22], LIM); }
    { const mid = (F, i, o, o2, d) => { const a = [ang(1, 0), ang(1, 1), ang(1, 2)], fr = frames[i], s = F.j1 + (F.j2 - F.j1) * .55; probe(F, fr, a, s, o, 0); probe(F, fr, a, s, o2, F.tipR * d); }; const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], d = [0, 0, 0]; mid(one, 1, a, b, 1.1); mid(two, 2, c, d, 1.1); const g = [mix(b[0], d[0], .62), mix(b[1], d[1], .62), mix(b[2], d[2], .62)], n = norm([a[0] - b[0], a[1] - b[1], a[2] - b[2]]); THP.fist = THP.fist || reach(g, n, [12, -46, 84, 34, 40], LIM); }
    THP.side = THP.side || (() => { const a = [ang(.06, 0), ang(.1, 1), ang(.1, 2)], fr = frames[1]; void a; void fr; const b = [ang(.92, 0), ang(.92, 1), ang(.92, 2)], f2 = frames[2]; probe(two, f2, b, two.j1 * .8, q0, 0); probe(two, f2, b, two.j1 + 6, q1, two.tipR * 1.1); return reach(q1, norm([q0[0] - q1[0], q0[1] - q1[1], q0[2] - q1[2]]), [16, -40, 78, 28, 34], LIM); })();

    THP.hold = THP.fist; THP.hook = THP.hook || reach(S.hook.thumb, [0, 0, -1], [18, -52, 62, 22, 26], LIM); const HK = S.hook.bend.map(v => v * D);

    /* shade that closed fingers throw on the palm */
    { const caps = []; for (let i = 1; i <= NF; i++) { const F = parts[i], a = [ang(1, 0), ang(1, 1), ang(1, 2)], list = []; for (const s of [F.j1, F.j2, F.L - F.tipR]) list.push(probe(F, frames[i], a, s, [0, 0, 0], 0).slice()); caps.push(list); }
      const seg = (p, a, b) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = clamp(((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / dot(ab, ab), 0, 1); return hyp(p[0] - a[0] - ab[0] * t, p[1] - a[1] - ab[1] * t, p[2] - a[2] - ab[2] * t); };
      for (let v = PV0; v < PV1; v++) { const p = [P[v * 3] / MM, P[v * 3 + 1] / MM, P[v * 3 + 2] / MM], n = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]], o = []; for (let i = 1; i <= NF; i++) { const F = parts[i], d = Math.min(seg(p, caps[i - 1][0], caps[i - 1][1]), seg(p, caps[i - 1][1], caps[i - 1][2])) - F.tipR; o.push(n[1] < .3 ? .62 * (1 - ease(1, 17, d)) : 0); }
        let root = 1; for (const F of parts) if (F.part) { const fr = frames[F.part], h = [p[0] - F.at[0], p[1] - F.at[1], p[2] - F.at[2]], al = dot(h, fr.f), of = hyp(h[0] - al * fr.f[0], h[1] - al * fr.f[1], h[2] - al * fr.f[2]); if (al > 2 && !K) root = Math.min(root, mix(.66, 1, ease(F.tipR * .9, F.tipR * 2, of))); } palmOcc.push(root, ...o); } }

    P = new Float32Array(P); N = new Float32Array(N); AO = new Float32Array(AO);      // from here on the geometry's own arrays
    const JO = [], JP = [], JN = [], JF = new Float32Array(PV1 - PV0).fill(1); if (K) for (let v = PV0; v < PV1; v++) { const p = [P[v * 3] / MM, P[v * 3 + 1] / MM, P[v * 3 + 2] / MM]; if (parts.some(F => hyp(p[0] - F.at[0], p[1] - F.at[1], p[2] - F.at[2]) < (F.part ? F.r0 * 1.5 : F.j1 * .8 + F.r0) + K)) { JO.push(v); JP.push(p[0], p[1], p[2]); JN.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); } }
    const dirs = parts.map(F => ({ x: 0, y: 0, z: -1, l: F.j1 * .92, far: (F.part ? F.r0 * 1.7 : F.j1 + F.r0) + K }));
    function swell() {      // only the skin round the joints; everything starts again from the still palm
      for (let i = 0; i < parts.length; i++) { const f = frs[i].f, u = frs[i].u, t = i ? was[i][2] : 0, c = Math.cos(t), s = Math.sin(t), D1 = dirs[i]; D1.x = c * f[0] - s * u[0]; D1.y = c * f[1] - s * u[1]; D1.z = c * f[2] - s * u[2]; }
      for (let n = 0; n < JO.length; n++) { const x = JP[n * 3], y = JP[n * 3 + 1], z = JP[n * 3 + 2], ax = JN[n * 3], ay = JN[n * 3 + 1], az = JN[n * 3 + 2]; let o = 0, a = ax, b = ay, c = az, fold = 1;
        for (let i = 0; i < parts.length; i++) { const F = parts[i], D1 = dirs[i], px = x - F.at[0], py = y - F.at[1], pz = z - F.at[2]; if (px * px + py * py + pz * pz > D1.far * D1.far) continue; const t = clamp(px * D1.x + py * D1.y + pz * D1.z, 0, D1.l), ex = px - t * D1.x, ey = py - t * D1.y, ez = pz - t * D1.z, l = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1e-3, d = l - mix(F.r0, F.r1, ease(0, F.j1, t));
          let h = 1 - Math.abs(d) / K; if (h > 0) { o += K * .25 * h * h; fold *= 1 - .2 * h * h; } h = clamp(.5 + .5 * d / K, 0, 1); if (h < 1) { a = ex / l + (a - ex / l) * h; b = ey / l + (b - ey / l) * h; c = ez / l + (c - ez / l) * h; } }
        const v = JO[n] * 3, h = 1 / Math.sqrt(a * a + b * b + c * c || 1); P[v] = (x + ax * o) * MM; P[v + 1] = (y + ay * o) * MM; P[v + 2] = (z + az * o) * MM; N[v] = a * h; N[v + 1] = b * h; N[v + 2] = c * h; JF[JO[n] - PV0] = fold; } }
    const geo = new T.BufferGeometry(), dyn = (a, n) => new T.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), n);
    /* ---- the hand's state ---- */
    const H = { spec: S, geo, parts, tips, THP, count: P.length / 3, tris: IX.length / 3, curl: S.rest.slice(), th: { rest: 1, up: 0, pinch: 0, fist: 0, side: 0, hook: 0, hold: 0 }, hook: 0 };
    while (H.curl.length < NF + 1) H.curl.push(.3); H.curl.length = NF + 1;
    /* set a pose at once: how far each finger is shut (index first), the thumb's mix, how far the fingers fan out */
    const was = [], g5 = [0, 0, 0, 0, 0], KEYS = Object.keys(THP), frs = parts.map(() => ({ f: [0, 0, 0], u: [0, 0, 0], l: [0, 0, 0] })), Q = 1 / 400, near = (a, b) => a - b < Q && b - a < Q;
    H.pose = function (c, th, fan) {      // only the fingers that moved are worked out again
      let moved = false, any = false, sum = 0; for (let i = 0; i < 5; i++) g5[i] = 0; for (let n = 0; n < KEYS.length; n++) { const w = th[KEYS[n]] || 0, p = THP[KEYS[n]]; sum += w; for (let i = 0; i < 5; i++) g5[i] += p[i] * w; } for (let i = 0; i < 5; i++) g5[i] = sum > 1e-5 ? g5[i] / sum : THP.rest[i];
      const W0 = was[0] || (was[0] = [1e9, 0, 0, 0, 0]); for (let i = 0; i < 5; i++) if (Math.abs(W0[i] - g5[i]) > .12) any = true;
      if (any) { for (let i = 0; i < 5; i++) W0[i] = g5[i]; thumbFrame(g5, frs[0]); write(TH, TH.at, frs[0], 0, g5[3] * D, g5[4] * D, th.fist || 0); moved = true; }
      let palm = false; for (let i = 1; i <= NF; i++) { const F = parts[i], x = c[i - 1], k = H.hook, w = was[i] || (was[i] = [1e9, 1e9, 0, 0]); if (near(w[0], x) && Math.abs(w[1] - fan) < .015 && near(w[3], k)) continue; w[0] = x; w[1] = fan; w[2] = mix(ang(x, 0), HK[0], k); w[3] = k; const b = mix(x, .5, k); frameTo(frs[i], F.fan * fan * (1 - .75 * b), F.lean * (1 + .3 * b)); write(F, F.at, frs[i], w[2], mix(ang(x, 1), HK[1], k), mix(ang(x, 2), HK[2], k), b); moved = palm = true; }
      if (K && moved) { swell(); palm = true; }
      if (palm) for (let v = PV0, o = 0; v < PV1; v++, o += NF + 1) { let a = palmOcc[o]; for (let i = 1; i <= NF; i++) { const x = was[i][0] * (1 - .7 * was[i][3]); a *= 1 - palmOcc[o + i] * x * x; } AO[v] = (a < .3 ? .3 : a) * JF[v - PV0]; }
      const A = geo.attributes; if (moved && A.position) A.position.needsUpdate = A.normal.needsUpdate = A.aAO.needsUpdate = true; return moved; };
    H.again = () => { was.length = 0; };
    /* where every point lies on the flat, open hand (metres): for patterns, seams and marks that must stay on their place */
    H.still = () => { H.again(); H.pose(new Array(NF).fill(0), { up: 1 }, 1); const a = P.slice(); H.again(); H.pose(H.curl.slice(1), H.th, 1); return a; };
    const five = []; for (let i = 0; i < NF; i++) five.push(H.curl[i + 1]); H.pose(five, H.th, 1);
    geo.setAttribute('position', dyn(P, 3)); geo.setAttribute('normal', dyn(N, 3)); geo.setAttribute('uv', dyn(UV, 2)); geo.setAttribute('aPart', dyn(PART, 1)); geo.setAttribute('aAlong', dyn(ALONG, 1)); geo.setAttribute('aSide', dyn(SIDE, 1)); geo.setAttribute('aAO', dyn(AO, 1)); if (S.band) geo.setAttribute('aBand', dyn(BAND, 1)); geo.setIndex(P.length / 3 > 65535 ? new T.Uint32BufferAttribute(IX, 1) : new T.Uint16BufferAttribute(IX, 1));
    geo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, -.02), .16); for (const k of ['position', 'normal', 'aAO']) geo.attributes[k].setUsage(T.DynamicDrawUsage || 35048); if (!K) for (const k of ['position', 'normal']) if (geo.attributes[k].updateRange) geo.attributes[k].updateRange.count = PV0 * 3;      // a palm of beads never moves

    /* how far the fingers shut round something as thick as this (radius in metres), lying in the palm */
    const tab = []; for (let c = 0; c <= 1.001; c += .05) { const F = two, a = [ang(c, 0), ang(c, 1), ang(c, 2)], o = probe(F, frames[2], a, F.L - F.tipR * 1.2, [0, 0, 0], -F.tipR), m = [0, -M.top, -8]; tab.push([c, hyp(o[1] - m[1], o[2] - m[2]) / 2 * MM]); }
    H.shutFor = r => { for (let i = 1; i < tab.length; i++) if (tab[i][1] <= r) return clamp(mix(tab[i - 1][0], tab[i][0], (tab[i - 1][1] - r) / Math.max(1e-6, tab[i - 1][1] - tab[i][1])), .1, 1); return 1; };
    /* where a thing belongs in this hand (metres, the hand's own space; a left hand mirrors x):
         'palm', radius   the middle of something round, or of a handle, that lies in the palm
         'pinch'          between the thumb and the index finger
         'side'           between the thumb and the side of the shut index finger: the rim of a plate or a hat, a key
         'edge'           the edge of something flat held upright: under the knuckle of the index finger (that is hook: 1) */
    const spots = {}; H.place = (kind, R, out) => { let q = spots[kind];
      if (kind === 'palm') { const r = (R || .02) / MM; q = [0, -(M.top * .9 + r), -(M.front - 5) + .466 * r - clamp((r - 26.5) * 1.3, 0, 27)]; }      // (a bottle lies further out, in the fingers: only there the thumb gets round its other side)
      else if (kind === 'edge') q = [one.at[0] + one.r0 * .6, one.at[1] - one.r0 - 1, one.at[2] - 2];
      else if (!q) { const keep = H.curl.slice(1), th = Object.assign({}, H.th), f = H.fanNow, hk = H.hook; H.hook = 0; H.pose(kind === 'pinch' ? [PINCH, .5, .55, .6] : [.92, .95, .95, .95], kind === 'pinch' ? { pinch: 1 } : { side: 1 }, 1); const a = pads[0], b = kind === 'pinch' ? pads[1] : null; q = spots[kind] = b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] : a.slice(); H.hook = hk; H.again(); H.pose(keep, th, f); }
      return out ? out.set(q[0] * MM, q[1] * MM, q[2] * MM) : q.map(v => v * MM); };
    /* every finger shuts until it touches the thing: something round with its middle at x, y, z (metres), or with rod a handle that runs across the palm. The thumb goes to its other side */
    const grasps = new Map(); H.wrap = (R, at, rod) => { const r = R / MM, x = (at ? at.x : 0) / MM, q = at ? [x, at.y / MM, at.z / MM] : H.place('palm', R).map(v => v / MM), key = [r, ...q, rod ? 1 : 0].map(v => v.toFixed(1)).join(); let G = grasps.get(key); if (!G) { G = { c: [0, 0, 0, 0, 0], hold: null }; if (grasps.size > 40) grasps.clear(); grasps.set(key, G);
      for (let i = 1; i <= NF; i++) { const F = parts[i], fr = frames[i], need = r + F.tipR * .95; let c = 0; for (; c < 1; c += .02) { const a = [ang(c, 0), ang(c, 1), ang(c, 2)]; let near = 1e9; for (let u = .35; u <= 1.001; u += .13) { probe(F, fr, a, Math.min(F.L - F.tipR, F.L * u), pt, 0); near = Math.min(near, rod ? hyp(pt[1] - q[1], pt[2] - q[2]) : hyp(pt[0] - q[0], pt[1] - q[1], pt[2] - q[2])); } if (near < need) break; } G.c[i - 1] = Math.min(1, c); }
      const big = rod ? Math.max(0, r - 68.5) : 0; G.hold = thumbTo(big ? [q[0], q[1] + big, q[2] - .466 * big] : q, r - big, rod, G.c); }      // (round a pole thicker than the hand can span the thumb lies as it does on the thickest it can)
      if (THP.hold !== G.hold) { THP.hold = G.hold; was[0] = null; } return G.c; };
    /* the thumb shuts from the other side: its pad on the thing or on the finger that is in its way, as far round as it reaches, and no part of it inside either. First the best of
       many ways it can lie (worked out once), then a few steps downhill from there */
    const way = { f: 0, u: 0, l: 0 }, SPOT = [.5, .75, 1, 1.25, 1.5, 1.75, 2], spine = new Float32Array(24), solid = [], lib = libOf(S);
    function lay(g, o, n) {      // seven places along the middle of the thumb, then which way its pad looks
      thumbFrame(g, way); const F = TH, a2 = g[3] * D, a3 = g[4] * D; let t = 0; for (let k = 0; k < 7; k++) { const u = SPOT[k], s = u <= 1 ? F.j1 * u : u <= 1.5 ? mix(F.j1, F.j2, (u - 1) * 2) : mix(F.j2, F.L - F.tipR, (u - 1.5) * 2); t = centre(F, F.at, way.f, way.u, 0, a2, a3, s, C); o[n + k * 3] = C[0]; o[n + k * 3 + 1] = C[1]; o[n + k * 3 + 2] = C[2]; }
      const c = Math.cos(t), s = Math.sin(t); for (let i = 0; i < 3; i++) o[n + 21 + i] = -(s * way.f[i] + c * way.u[i]); }
    function price(o, n, g, q, r, rod) {
      let e = 0, gap = 1e9, look = 0; for (let k = 0; k < 7; k++) { const x = o[n + k * 3], y = o[n + k * 3 + 1], z = o[n + k * 3 + 2], w = k < 2 ? mix(TH.r0, TH.r1, SPOT[k]) : k < 4 ? TH.r1 : TH.tipR; let dx = rod ? 0 : x - q[0], dy = y - q[1], dz = z - q[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-3, h = d - r - w * .94; if (h < 0) e += h * h * 2;
        if (k === 6) { gap = Math.abs(h); look = -(o[n + 21] * dx + o[n + 22] * dy + o[n + 23] * dz) / d; }
        for (const b of solid) { dx = x - b[0]; dy = y - b[1]; dz = z - b[2]; const t = clamp((dx * b[3] + dy * b[4] + dz * b[5]) / b[6], 0, 1); dx -= t * b[3]; dy -= t * b[4]; dz -= t * b[5]; d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-3; h = d - b[7] - w * .94; if (h < 0) e += h * h * 2; if (k === 6 && Math.abs(h) < gap) { gap = Math.abs(h); look = -(o[n + 21] * dx + o[n + 22] * dy + o[n + 23] * dz) / d; } } }
      const u = Math.atan2(q[1] - o[n + 19], o[n + 20] - q[2]) / D, m = [18, -46, 60, 22, 26]; for (let i = 0; i < 5; i++) e += (g[i] - m[i]) * (g[i] - m[i]) * .004; return e + gap * gap + (1 - look) * 16 + Math.max(0, 150 - (u < -140 ? u + 360 : u)) * .3; }
    const learn = (n) => { for (n = Math.min(lib.length, lib.n + n); lib.n < n; lib.n++) lay(lib[lib.n], lib.at, lib.n * 24); return lib.n < lib.length; }, more = () => { if (learn(150)) setTimeout(more, 0); }; if (lib.n < lib.length) setTimeout(more, 0);
    function thumbTo(q, r, rod, c) {
      learn(1e9);
      solid.length = 0; for (let i = 1; i <= 2; i++) { const F = parts[i], fr = frames[i], a = [ang(c[i - 1], 0), ang(c[i - 1], 1), ang(c[i - 1], 2)], P3 = [0, F.j1, F.j2, F.L - F.tipR].map(s => probe(F, fr, a, s, [0, 0, 0], 0)); for (let k = 0; k < 3; k++) { const A = P3[k], B = P3[k + 1], v = [B[0] - A[0], B[1] - A[1], B[2] - A[2]]; solid.push([A[0], A[1], A[2], v[0], v[1], v[2], dot(v, v) || 1, k ? F.tipR : F.r1]); } }
      const top = [[1e9, 0], [1e9, 0]]; for (let i = 0; i < lib.length; i++) { const e = price(lib.at, i * 24, lib[i], q, r, rod); if (e < top[1][0]) { top[1] = [e, i]; if (e < top[0][0]) top.reverse(); } }
      let out = null, low = 1e9; for (const [e0, i0] of top) { const g = lib[i0].slice(), step = [8, 7, 12, 10, 12]; let best = e0; for (let n = 0; n < 40; n++) { let moved = false; for (let i = 0; i < 5; i++) for (const d of [step[i], -step[i]]) { const o = g[i], v = clamp(o + d, i === 1 ? -88 : LIM[i][0], LIM[i][1]); if (v === o) continue; g[i] = v; lay(g, spine, 0); const e = price(spine, 0, g, q, r, rod); if (e < best - 1e-3) { best = e; moved = true; } else g[i] = o; } if (!moved) for (let i = 0; i < 5; i++) step[i] *= .5; if (step[0] < .3) break; } if (best < low) { low = best; out = g; } } H.thumbCost = low; return out; }
    H.tip = (i, out) => { const t = tips[i]; return out ? out.set(t[0] * MM, t[1] * MM, t[2] * MM) : t; };

    /* ---- every frame: what the fingers of the player do, softly ----
       trigger, grip 0…1 · touch: the thumb rests on a key or the stick · point 0…1: something to press is near (both keys together still make a fist) ·
       hold: radius in metres of what is in the hand (0 = nothing); with at {x, y, z}, its middle in the hand's space (H.place says where it lies well), every finger shuts until it touches it; rod: it is a handle ·
       side 0…1: a fist with the thumb on the side of the index finger, a rim between them · hook 0…1: round the edge of something flat · open 0…1: a flat, open hand ·
       curls [index … little finger] 0…1: a game that reads the joints of a bare hand itself says how far each finger is shut */
    const want = [0, 0, 0, 0, 0], sway = [0, 0, 0, 0, 0], wt = { rest: 1, up: 0, pinch: 0, fist: 0, side: 0, hook: 0, hold: 0 }; H.fanNow = 1;
    H.drive = function (i, dt) {
      const nobody = !!(window.VRWINDOW && VRWINDOW.on); if (nobody !== !!H.nobody) { H.nobody = nobody; H.geo.setDrawRange(0, nobody ? 0 : Infinity); }      // VR on the screen, without a headset (vr-window.js): there are no hands to show
      const t = clamp(i.trigger || 0, 0, 1), g = clamp(i.grip || 0, 0, 1), p = clamp(i.point || 0, 0, 1) * (1 - Math.min(t, g)), o = clamp(i.open || 0, 0, 1), R = S.rest, touch = i.touch === undefined ? 1 : i.touch ? 1 : 0;
      want[0] = mix(R[1], mix(PINCH, 1, g), t); for (let k = 1; k < NF; k++) want[k] = Math.max(mix(R[k + 1], 1, g), R[k + 1] + t * (k === 1 ? .16 : .08));
      wt.pinch = t * (1 - g); wt.fist = g * Math.max(t, touch); wt.up = g * (1 - t) * (1 - touch); wt.side = wt.hook = 0; wt.rest = clamp(1 - wt.pinch - wt.fist - wt.up, 0, 1); let fan = 1 - .5 * g; if (i.curls) for (let k = 0; k < NF; k++) want[k] = i.curls[NF < 4 && k === NF - 1 ? 3 : k];
      if (p > 0) { want[0] = mix(want[0], .04 + t * .2, p); for (let k = 1; k < NF; k++) want[k] = mix(want[k], .93, p); for (const k in wt) wt[k] *= 1 - p; wt.side += p; }
      const sd1 = clamp(i.side || 0, 0, 1); if (sd1 > 0) { for (let k = 0; k < NF; k++) want[k] = mix(want[k], k ? .95 : .92, sd1); for (const k in wt) wt[k] *= 1 - sd1; wt.side += sd1; fan = mix(fan, .5, sd1); }
      if (o > 0) { for (let k = 0; k < NF; k++) want[k] = mix(want[k], .02, o); for (const k in wt) wt[k] *= 1 - o; wt.up += o; fan = mix(fan, 1.5, o); }
      wt.hold = 0; if (i.hold > 0 && i.at) { const c = H.wrap(i.hold, i.at, i.rod); for (let k = 0; k < NF; k++) want[k] = c[k]; for (const k in wt) wt[k] = 0; wt.hold = 1; fan = 1; }
      else if (i.hold > 0) { const c = H.shutFor(i.hold); for (let k = 0; k < NF; k++) want[k] = clamp(c + (k === 0 ? -.02 : k * .015), .08, 1); const f = ease(.45, .95, c); wt.rest = (1 - f) * .35; wt.pinch = (1 - f) * .65; wt.fist = f; wt.up = wt.side = 0; fan = mix(1.1, .5, f); }
      const hk = clamp(i.hook || 0, 0, 1), e = d => 1 - Math.exp(-(dt || .011) * d); if (hk > 0) { for (const k in wt) wt[k] *= 1 - hk; wt.hook = hk; fan = mix(fan, .6, hk); } H.hook += (hk - H.hook) * e(20); if (Math.abs(hk - H.hook) < .002) H.hook = hk;
      if (S.spring && dt < 1) { const n = Math.ceil(dt / .01), q = dt / n; for (let j = 0; j < n; j++) for (let k = 0; k < NF; k++) { sway[k] += ((want[k] - H.curl[k + 1]) * S.spring[0] - sway[k] * S.spring[1]) * q; H.curl[k + 1] = clamp(H.curl[k + 1] + sway[k] * q, -.12, 1.03); } }
      else for (let k = 0; k < NF; k++) H.curl[k + 1] += (want[k] - H.curl[k + 1]) * e(27 - k * 2.2);
      for (const k in wt) H.th[k] += (wt[k] - H.th[k]) * e(23); H.fanNow += (fan - H.fanNow) * e(16);
      for (let k = 0; k < NF; k++) five[k] = H.curl[k + 1]; return H.pose(five, H.th, H.fanNow); };
    /* a bare hand the headset sees: at(k) gives joint k of WebXR (0 wrist, 1-4 thumb, 5-9 index … 20-24 little finger) as {x,y,z} or null. The hand keeps its own shape and
       only bends as far as the real one, so nothing is ever pulled long. Puts mesh (a child of the room, no parent turned) where the hand is; left: true for the left one */
    const v0 = new T.Vector3(), v1 = new T.Vector3(), v2 = new T.Vector3(), vx = new T.Vector3(), vy = new T.Vector3(), vz = new T.Vector3(), mm = new T.Matrix4(), J = [], tw = { rest: 1, up: 0, pinch: 0, fist: 0, side: 0, hook: 0, hold: 0 }, turn = (a, b, c) => { v0.subVectors(b, a).normalize(); v1.subVectors(c, b).normalize(); return Math.acos(clamp(v0.dot(v1), -1, 1)); };
    H.follow = function (at, mesh, left, dt) {
      for (let k = 0; k < 25; k++) { const p = at(k); if (!p) return false; (J[k] = J[k] || new T.Vector3()).copy(p); }
      vz.subVectors(J[0], J[11]).normalize(); vx.subVectors(J[21], J[6]); if (left) vx.negate(); vx.addScaledVector(vz, -vx.dot(vz)).normalize(); vy.crossVectors(vz, vx); mm.makeBasis(vx, vy, vz); mesh.quaternion.setFromRotationMatrix(mm); mesh.position.copy(J[11]).addScaledVector(vz, S.fingers[1].at[2] * -MM).addScaledVector(vy, -S.fingers[1].at[1] * MM); mesh.scale.set(left ? -1 : 1, 1, 1);
      const e = 1 - Math.exp(-(dt || .011) * 30), most = (B1[0] + B1[1] + B1[2]) * D * .94, five2 = [0, 0, 0, 0]; for (let f = 0; f < 4; f++) { const o = 5 + f * 5; five2[f] = clamp((turn(J[o], J[o + 1], J[o + 2]) + turn(J[o + 1], J[o + 2], J[o + 3]) + turn(J[o + 2], J[o + 3], J[o + 4]) - .12) / most, 0, 1); }
      for (let k = 0; k < NF; k++) H.curl[k + 1] += (five2[NF < 4 && k === NF - 1 ? 3 : k] - H.curl[k + 1]) * e;
      const gap = v2.subVectors(J[4], J[9]).length(), pin = clamp((.062 - gap) / .045, 0, 1) * (1 - ease(.75, 1, five2[1])), across = v2.subVectors(J[4], J[16]).length(), fi = clamp((.075 - across) / .045, 0, 1) * ease(.45, .8, five2[1]), out = clamp((v2.subVectors(J[4], J[6]).length() - .045) / .04, 0, 1) * (1 - pin) * (1 - fi); tw.pinch = pin * (1 - fi); tw.fist = fi; tw.up = out; tw.rest = clamp(1 - tw.pinch - fi - out, 0, 1); tw.side = 0;
      for (const k in tw) H.th[k] += (tw[k] - H.th[k]) * e; for (let k = 0; k < NF; k++) five[k] = H.curl[k + 1]; H.hook = 0; H.pose(five, H.th, 1); return true; };
    return H;
  }
  window.VRHAND = { make, SOFT };
})();
