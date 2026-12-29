/* VR-WALK: the left stick points at a place on the floor, let go and you stand there; the right stick turns.      by Odaroo & Co.
   One plain script, one global (VRWALK), no other file needed. The master lies in tools/vr-kit/, the games carry copies.

     const walk = VRWALK({
       renderer, scene,                   // the game's THREE.WebGLRenderer, and the scene the circle is drawn in
       outline: [[-2,-2],[2,-2],[2,2],[-2,2]],   // the floor one may stand on: x,z in metres, either way round, corners may point inwards
       blocks: [{ x, z, w, d, yaw }, { x, z, r }],   // furniture: turned boxes and circles. With y (middle) and h (height) a lamp above the head or a rug does not count
       height: (x, z) => 0,               // only for steps and islands: how high the floor is there; null = nothing to stand on. A flat floor that is not at 0: floor: -1.2
       look: { color, edge, no, veil, lift, calm },   // the circle: its colour, the thin dark line round it, its colour where nobody can stand, the dark of the blink, metres above the floor, true = nothing in it moves
       ok: (what) => true,                // 'walk' or 'turn': false while the game needs that stick itself (a menu, a book)
       onStep(foot, strength), onTurn(dir, side), onAim(side, what),    // two quiet steps on arriving; a tiny buzz at each turn; what = 'on', 'turn' (the arrow), 'snap' (it has caught a good place), 'off' (nothing chosen), 'go'
       snap: (x, z) => null,              // where the arc comes down: the game may answer with the good place that is meant there, { x, z, yaw }: the circle lies on it, and one arrives looking that way (without yaw: as one looks)
     });
     walk.frame(dt)          once a picture, as the LAST thing of the game's own update (dt in seconds)
     walk.place(x, z, yaw)   puts the player there at once, looking that way (yaw 0 looks along -z, positive turns left; leave it out to keep looking where they look)
     walk.jump(x, z, yaw)    the same with the short blink, as if the player had chosen it
     walk.reset()            back to where the game itself puts the player (or to `start`, if given)
     walk.x  walk.z  walk.y  walk.yaw   where the head is in the room, how high the floor is there, which way the head looks
     walk.aim (on, ok, x, z, y, yaw: the circle)  walk.dark (0…1, the blink)  walk.edge (0…1, see `shade`)  walk.base (the game's own space)  walk.jumps (counts turn steps and places)
     walk.set({ outline, blocks, height, floor })   another room        walk.end()   gives the game its own space back
     walk.still()            the sticks count only after they have been in their middle (a menu closes)        walk.free(x, z), walk.gap(x, z)   is there room?
     walk.lift               metres to lift somebody who sits           walk.shade(scene)   a soft dark edge while turning evenly or gliding (off unless called)

   THE CIRCLE. Push the stick forward: a dotted arc runs from the hand to a circle on the floor. It only ever lies where a player has room: beside a table, not on it; at the
   wall, not behind it. Let go: the picture is dark for a tenth of a second, and you stand in it. Nothing glides, so nobody gets dizzy. Kept forward you go on looking the way
   you look; turned aside while it is pushed (more than 40 degrees) the arrow on the circle turns with it, and you arrive looking that way. Pull no stick, and nothing moves.

   More options: throw 6.5 (how far the arc carries, metres a second), turn 30 (degrees a flick), smooth false (true = turn evenly, 90 degrees a second, or a number), swap
   false (hands the other way round), radius 0.22 (how wide a player is), step 0.35 (the highest step while gliding), start [x, z, yaw], glide false (true = the stick carries
   the player evenly, speed 1.6 metres a second), frame's second value: the XRFrame, if the game keeps its own; sticks(side) => [x, y], if the game reads them itself;
   point(side) => { o: [x, y, z], d: [x, y, z] } in metres of the room, if it knows the hands better; rig: camera.parent, if the camera hangs in something that is moved, turned
   or scaled; room: the Object3D in whose metres outline, blocks and place() are written (without it: the world).

   HOW IT WORKS. The headset tells every pose from a "reference space". The game puts that space where it wants the player (its own centring).
   This file lays one more step on top of it, base.getOffsetReferenceSpace(…), so the head, both hands and their rays move together and nothing in the
   room has to. The step is kept as three plain numbers and always made afresh from the game's own space: nothing adds up, nothing drifts.
   When the game centres the player again (any renderer.xr.setReferenceSpace of its own), that is noticed and the walk starts anew from there.

   WHAT IT NEVER DOES: move or turn the view without the stick. Somebody may really step into a wall; the circle then only leads out of it. */
(function () {
  'use strict';
  const PI = Math.PI, clamp = (v, l, h) => (v < l ? l : v > h ? h : v), SIDES = ['left', 'right'];

  function VRWALK(o) {
    const xr = o.renderer.xr;
    const J = { on: false, ok: false, x: 0, z: 0, y: 0, yaw: 0, turn: 0, show: 0, snap: null }, W = { x: 0, z: 0, y: 0, yaw: 0, moving: 0, edge: 0, dark: 0, aim: J, jumps: 0, base: null, on: false, lift: 0, opt: null };
    const P = (W.opt = Object.assign({ speed: 1.6, turn: 30, smooth: false, swap: false, radius: 0.22, step: 0.35, soft: 0.12, dead: 0.18, start: null, ok: null, onStep: null, onTurn: null, onAim: null, snap: null, sticks: null, point: null, rig: null, room: null, scene: null, floor: null, look: null, throw: 6.5, glide: false }, o));

    // ── the step from the game's own space to where the player stands: turned by a, then moved by px, py, pz ──
    let a = 0, px = 0, py = 0, pz = 0, floorY = 0, mine = null, ses = null, want = null, first = true;
    // the head in the game's own space
    let bx = 0, bz = 0, by = 0, bq = 0;
    // from the headset's metres to the room's: turned by A, k times as large, moved by ax, ay, az
    let A = 0, k = 1, ax = 0, ay = 0, az = 0;
    // the sticks
    let sx = 0, sy = 0, vx = 0, vy = 0, armed = true, spentW = false, spentT = false, gone = 0.4, foot = 0;

    // ══ the room ══════════════════════════════════════════════════════════════════════════════════════════════════
    let line = new Float64Array(0), n = 0, inner = 1, blocks = [], height = null, lim = new Float64Array(1), gx = 0, gz = 0;
    W.set = function (r) {
      if (r.outline !== undefined) {
        const l = r.outline || []; n = l.length > 2 ? l.length : 0; line = new Float64Array(n * 2); let s = 0;
        for (let i = 0; i < n; i++) { const p = l[i]; line[i * 2] = p.x !== undefined ? p.x : p[0]; line[i * 2 + 1] = p.z !== undefined ? p.z : p[1]; }
        for (let i = 0, j = n - 1; i < n; j = i++) s += line[j * 2] * line[i * 2 + 1] - line[i * 2] * line[j * 2 + 1];
        inner = s > 0 ? 1 : -1;
      }
      if (r.blocks !== undefined) {
        blocks = [];
        for (const b of r.blocks || []) {
          if (b.h !== undefined && b.y !== undefined) { const f = b.floor || 0; if (b.y - b.h / 2 > f + 1.75 || b.y + b.h / 2 < f + 0.12) continue; }      // a lamp above the head, a rug
          if (b.r !== undefined && b.w === undefined) blocks.push({ x: b.x, z: b.z, r: b.r, w: 0, d: 0, c: 1, s: 0, ref: b });
          else { const y = b.yaw || 0; blocks.push({ x: b.x, z: b.z, r: 0, w: b.w / 2, d: b.d / 2, c: Math.cos(y), s: Math.sin(y), ref: b }); }
        }
      }
      if (r.height !== undefined) height = r.height || null; if (r.floor !== undefined) P.floor = r.floor;
      lim = new Float64Array(blocks.length + 1); return W;
    };
    /* how far a point is from the outline (i = 0) or from block i - 1; below nothing = outside the room, or inside the furniture. gx, gz = the way out */
    function far(i, x, z) {
      if (i === 0) {
        if (!n) { gx = 0; gz = 0; return 1e9; } let best = 1e18, qx = 0, qz = 0, e = 0, ins = false;
        for (let u = 0, v = n - 1; u < n; v = u++) {
          const x0 = line[v * 2], z0 = line[v * 2 + 1], x1 = line[u * 2], z1 = line[u * 2 + 1], dx = x1 - x0, dz = z1 - z0, l = dx * dx + dz * dz, t = l > 0 ? clamp(((x - x0) * dx + (z - z0) * dz) / l, 0, 1) : 0;
          const cx = x0 + dx * t, cz = z0 + dz * t, q = (x - cx) * (x - cx) + (z - cz) * (z - cz); if (q < best) { best = q; qx = cx; qz = cz; e = u; }
          if (z1 > z !== z0 > z && x < (x0 - x1) * (z - z1) / (z0 - z1) + x1) ins = !ins;
        }
        const d = Math.sqrt(best);
        if (d < 1e-7) { const v = (e + n - 1) % n, dx = line[e * 2] - line[v * 2], dz = line[e * 2 + 1] - line[v * 2 + 1], l = Math.hypot(dx, dz) || 1; gx = -dz / l * inner; gz = dx / l * inner; return 0; }
        const s = ins ? 1 : -1; gx = (x - qx) / d * s; gz = (z - qz) / d * s; return d * s;
      }
      const b = blocks[i - 1], dx = x - b.x, dz = z - b.z;
      if (b.r) { const d = Math.hypot(dx, dz); if (d < 1e-7) { gx = 1; gz = 0; } else { gx = dx / d; gz = dz / d; } return d - b.r; }
      const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, ux = lx < 0 ? -1 : 1, uz = lz < 0 ? -1 : 1, qx = lx * ux - b.w, qz = lz * uz - b.d; let mx, mz, d;
      if (qx > 0 && qz > 0) { d = Math.hypot(qx, qz); mx = qx / d * ux; mz = qz / d * uz; } else if (qx > qz) { d = qx; mx = ux; mz = 0; } else { d = qz; mx = 0; mz = uz; }
      gx = mx * b.c + mz * b.s; gz = -mx * b.s + mz * b.c; return d;
    }
    /* moves a point out of everything it is too near to; false = there is no room for it there */
    let tx = 0, tz = 0;
    function fit() {
      const m = blocks.length + 1;
      for (let r = 0; r < 14; r++) { let worst = 0; for (let i = 0; i < m; i++) { const v = lim[i] - far(i, tx, tz); if (v > 1e-6) { tx += gx * v; tz += gz * v; if (v > worst) worst = v; } } if (worst < 1e-5) return true; }
      for (let i = 0; i < m; i++) if (lim[i] - far(i, tx, tz) > 1e-4) return false; return true;
    }
    const floorAt = (x, z) => { const h = height(x, z); return typeof h === 'number' && h > -1e6 && h < 1e6 ? h : NaN; };
    const LOOK = [0, 0.55, -0.55, 1.1, -1.1];
    /* a way of dx, dz through the room from x, z: slides along walls and furniture. The place it leads to is left in x1, z1 */
    let x1 = 0, z1 = 0;
    function go(x, z, dx, dz) {
      const R = P.radius * k, m = blocks.length + 1, l = Math.hypot(dx, dz); x1 = x; z1 = z; if (l < 1e-9) return; const c = Math.ceil(l / (R * 0.22)), ux = dx / c, uz = dz / c;
      /* whoever already stands nearer to a wall than a body is wide (they really stepped there) is not pushed: but not one step deeper either */
      for (let i = 0; i < m; i++) lim[i] = Math.min(R, far(i, x, z));
      for (let q = 0; q < c; q++) {
        let done = false;
        for (let w = 0; w < (height ? 5 : 1) && !done; w++) {
          const ca = Math.cos(LOOK[w]), sa = Math.sin(LOOK[w]), vx1 = (ux * ca + uz * sa) * ca, vz1 = (-ux * sa + uz * ca) * ca; tx = x1 + vx1; tz = z1 + vz1; if (!fit()) continue;
          if (height) { const h = floorAt(tx, tz), g = floorAt(x1, z1); if (h !== h && g === g) continue; if (g === g && Math.abs(h - floorY) > P.step * k && Math.abs(h - floorY) >= Math.abs(g - floorY)) continue; if (h === h) floorY = h; }
          done = true;
        }
        if (!done) return; x1 = tx; z1 = tz; for (let i = 0; i < m; i++) if (lim[i] < R) lim[i] = Math.max(lim[i], Math.min(R, far(i, x1, z1)));
      }
    }
    /* is there room for a player at x, z? How far are they from the next wall? */
    W.free = (x, z) => { for (let i = 0; i <= blocks.length; i++) if (far(i, x, z) < P.radius * k - 1e-3) return false; return !height || floorAt(x, z) === floorAt(x, z); };
    W.gap = (x, z) => { let d = 1e9; for (let i = 0; i <= blocks.length; i++) d = Math.min(d, far(i, x, z)); return d; };

    // ══ the arithmetic ════════════════════════════════════════════════════════════════════════════════════════════
    function frameOfRoom() {      // the camera may hang in something moved, turned or scaled, and the room may be written in metres of its own
      const g = P.rig || (o.camera && o.camera.parent), r = P.room; if (!g && !r) return; let q = 0, s = 1, x = 0, y = 0, z = 0;
      if (g) { if (g.updateWorldMatrix) g.updateWorldMatrix(true, false); const e = g.matrixWorld.elements; s = Math.hypot(e[0], e[2]) || 1; q = Math.atan2(-e[2], e[0]); x = e[12]; y = e[13]; z = e[14]; }
      if (r) { if (r.updateWorldMatrix) r.updateWorldMatrix(true, false); const e = r.matrixWorld.elements, s1 = Math.hypot(e[0], e[2]) || 1, q1 = Math.atan2(-e[2], e[0]), dx = x - e[12], dz = z - e[14], c = Math.cos(q1), w = Math.sin(q1); x = (dx * c - dz * w) / s1; z = (dx * w + dz * c) / s1; y = (y - e[13]) / s1; q -= q1; s /= s1; }
      A = q; k = s; ax = x; ay = y; az = z;
    }
    /* where the head is, and which way it looks, also when it looks at its feet or at the ceiling */
    function readHead(m) {
      bx = m[12]; by = m[13]; bz = m[14]; const fx = -m[8], fy = -m[9], fz = -m[10], w = clamp((Math.abs(fy) - 0.8) / 0.15, 0, 1), l = Math.hypot(fx, fz) || 1, r = Math.hypot(m[0], m[2]) || 1;
      bq = Math.atan2(-(fx / l * (1 - w) + m[2] / r * w), -(fz / l * (1 - w) - m[0] / r * w));
    }
    const near0 = (q) => Math.atan2(Math.sin(q), Math.cos(q));
    function tell() {      // the head in the room
      const c = Math.cos(a), s = Math.sin(a), hx = bx * c + bz * s + px, hz = -bx * s + bz * c + pz, C = Math.cos(A), S = Math.sin(A);
      W.x = (hx * C + hz * S) * k + ax; W.z = (-hx * S + hz * C) * k + az; W.yaw = near0(A + a + bq); W.y = height ? floorY : ay + py * k;
    }
    function put() {      // the new space, always made from the game's own one
      if (Math.abs(a) < 1e-12 && !px && !pz && !(py + W.lift)) { mine = W.base; xr.setReferenceSpace(mine); return; }
      const c = Math.cos(a), s = Math.sin(a);
      try { mine = W.base.getOffsetReferenceSpace(new XRRigidTransform({ x: -(px * c - pz * s), y: -(py + W.lift), z: -(px * s + pz * c) }, { x: 0, y: -Math.sin(a / 2), z: 0, w: Math.cos(a / 2) })); xr.setReferenceSpace(mine); } catch (e) { mine = xr.getReferenceSpace(); }
    }
    function turnBy(q) { const c = Math.cos(a), s = Math.sin(a), hx = bx * c + bz * s + px, hz = -bx * s + bz * c + pz; a = near0(a + q); px = hx - (bx * Math.cos(a) + bz * Math.sin(a)); pz = hz - (-bx * Math.sin(a) + bz * Math.cos(a)); }      // about the player's own head
    function stand(x, z, yaw) {
      const C = Math.cos(A), S = Math.sin(A), dx = (x - ax) / k, dz = (z - az) / k, hx = dx * C - dz * S, hz = dx * S + dz * C; if (yaw !== undefined && yaw !== null) a = near0(yaw - A - bq);
      px = hx - (bx * Math.cos(a) + bz * Math.sin(a)); pz = hz - (-bx * Math.sin(a) + bz * Math.cos(a));
    }
    function level(x, z) { if (!height) return; const h = floorAt(x, z); if (h === h) { floorY = h; py = (h - ay) / k; } }

    // ══ the sticks ════════════════════════════════════════════════════════════════════════════════════════════════
    function stick(side) {
      sx = sy = 0; if (P.sticks) { const s = P.sticks(side); if (s) { sx = +(s.x !== undefined ? s.x : s[0]) || 0; sy = +(s.y !== undefined ? s.y : s[1]) || 0; } return; }
      const l = ses.inputSources; if (!l) return;
      for (let i = 0; i < l.length; i++) { const q = l[i], g = q.gamepad, v = g && g.axes; if (!v || q.handedness !== SIDES[side] || v.length < 2) continue; const two = v.length > 3 && Math.abs(v[2]) + Math.abs(v[3]) >= Math.abs(v[0]) + Math.abs(v[1]); sx = (two ? v[2] : v[0]) || 0; sy = (two ? v[3] : v[1]) || 0; return; }
    }
    const may = (what) => !P.ok || P.ok(what) !== false, held = (side) => { const l = ses.inputSources; for (let i = 0; l && i < l.length; i++) if (l[i].gamepad && l[i].handedness === SIDES[side]) return true; return false; };
    let heard = null, had = false;
    function rest() { vx = vy = 0; W.moving = 0; armed = false; spentW = spentT = true; if (J.on) { J.on = false; tellAim('off'); } }

    // ══ the circle ════════════════════════════════════════════════════════════════════════════════════════════════
    const O = [0, 0, 0], V = [0, 0, 0], B = { step: 0, t: 0, to: null }, tellAim = (what) => { if (P.onAim) P.onAim(P.swap ? 1 : 0, what); }; let G = 0, T1 = 0, tock = 0, late = 0;
    const level0 = (x, z) => (height ? floorAt(x, z) : typeof P.floor === 'number' ? P.floor : ay + py * k);
    /* where hand `side` is and which way it points, in the room. With one controller only, that one */
    function pointer(fr, side) {
      if (P.point) { const q = P.point(side); if (!q) return false; for (let i = 0; i < 3; i++) { O[i] = q.o[i] !== undefined ? q.o[i] : [q.o.x, q.o.y, q.o.z][i]; V[i] = q.d[i] !== undefined ? q.d[i] : [q.d.x, q.d.y, q.d.z][i]; } return true; }
      const l = ses.inputSources; let q = null; for (let i = 0; l && i < l.length; i++) { const u = l[i]; if (!u.gamepad || !u.targetRaySpace) continue; if (u.handedness === SIDES[side]) { q = u; break; } if (!q) q = u; }
      const p = q && fr.getPose(q.targetRaySpace, W.base); if (!p) return false; const m = p.transform.matrix, c = Math.cos(a), s = Math.sin(a), C = Math.cos(A), S = Math.sin(A);
      const x = m[12] * c + m[14] * s + px, z = -m[12] * s + m[14] * c + pz, u = -m[8] * c - m[10] * s, w = m[8] * s - m[10] * c;
      O[0] = (x * C + z * S) * k + ax; O[1] = (m[13] + py + W.lift) * k + ay; O[2] = (-x * S + z * C) * k + az; V[0] = u * C + w * S; V[1] = -m[9]; V[2] = -u * S + w * C; return true;
    }
    /* the arc from the hand to the floor, and the nearest place there where a player has room */
    function seek(dt, fresh) {
      const v = P.throw * k; G = 9.8 * k; let t = 0, x = O[0], y = O[1], z = O[2], hit = false; const X = (q) => O[0] + V[0] * v * q, Y = (q) => O[1] + V[1] * v * q - 0.5 * G * q * q, Z = (q) => O[2] + V[2] * v * q;
      for (t = 0.03; t < 2.4; t += 0.03) { x = X(t); y = Y(t); z = Z(t); const f = level0(x, z); if (f === f && y <= f) { const y0 = Y(t - 0.03), q = y0 > y ? clamp((y0 - f) / (y0 - y), 0, 1) : 1; t += (q - 1) * 0.03; x = X(t); z = Z(t); hit = true; break; } if (height && f !== f && y < W.y - 3 * k) break; }
      T1 = Math.max(0.12, t); const R = P.radius * k, m = blocks.length + 1, q = (P.snap && P.snap(x, z)) || null, was = J.snap;
      const inside = (u, w) => far(0, u, w) >= R - 1e-6 && (!height || floorAt(u, w) === floorAt(u, w)), room = (u, w) => { tx = u; tz = w; for (let i = 0; i < m; i++) lim[i] = R; return fit() && W.free(tx, tz); };
      let ok = !!q && inside(q.x, q.z) && room(q.x, q.z); J.snap = ok ? q : null; const good = (u, w) => inside(u, w) && W.free(u, w);
      if (!ok && good(x, z)) { tx = x; tz = z; ok = true; }
      /* something stands there, or a wall, or there is no floor: then the best of the places along the way back to the player, each pushed out of what stands in it. As near as can be to where one
         points, to the side of it counting double (whoever points at a counter wants to stand before it, not beside it), and rather where the circle lies already: a hand is never quite still */
      if (!ok) { let hx = W.x, hz = W.z; for (let i = 0; i < 3; i++) { const d = far(0, hx, hz); if (d >= R) break; hx += gx * (R - d + 1e-4); hz += gz * (R - d + 1e-4); }      // (they may have stepped over the rim on their own feet: then back to the nearest place inside)
        const l = Math.hypot(hx - x, hz - z), ex = l > 1e-6 ? (hx - x) / l : 0, ez = l > 1e-6 ? (hz - z) / l : 0, s = Math.max(0.05 * k, l / 90), keep = J.ok && !fresh; let best = 1e9, bx = 0, bz = 0;
        const price = () => { const u = tx - x, w = tz - z; return Math.hypot(u, w) + 1.1 * Math.abs(u * ez - w * ex) + (keep ? 0.3 * Math.min(0.6 * k, Math.hypot(tx - J.gx, tz - J.gz)) : 0); };
        for (let d = 0; d <= l && d < best; d += s) { const u = x + ex * d, w = z + ez * d; if (!inside(u, w)) continue; const free = W.free(u, w);
          if (free) { let lo = Math.max(0, d - s), hi = d; for (let i = 0; i < 6; i++) { const e = (lo + hi) / 2; if (good(x + ex * e, z + ez * e)) hi = e; else lo = e; } tx = x + ex * hi; tz = z + ez * hi; } else if (!room(u, w)) continue;
          const c = price(); if (c < best) { best = c; bx = tx; bz = tz; ok = true; } if (free) break; }
        if (ok) { tx = bx; tz = bz; } }
      if (J.snap && !fresh && !(was && was.x === q.x && was.z === q.z)) tellAim('snap');
      if (!ok) { tx = x; tz = z; } const f = level0(tx, tz), e = fresh || ok !== J.ok ? 1 : 1 - Math.exp(-dt / 0.045);
      J.ok = ok; J.gx = tx; J.gz = tz; J.x += (tx - J.x) * e; J.z += (tz - J.z) * e; J.y += ((f === f ? f : hit ? y : W.y) - J.y) * e; void hit;
    }
    /* once a picture: is somebody choosing, do they let go, and the blink. True = the player stands somewhere else now */
    function choose(dt, fr, side) {
      stick(side); const l = Math.hypot(sx, sy), can = may('walk') && (!ses.visibilityState || ses.visibilityState === 'visible'); let went = false; if (!can) spentW = true; else if (spentW && l < 0.25) spentW = false;
      if (J.on && had && !held(side)) spentW = true;      // its controller has gone to sleep, or the headset's own menu took it: that is no letting go
      if (late > 0 && (late -= dt) <= 0 && P.onStep) P.onStep(foot ^= 1, 0.7);
      if (J.on) {
        if (!can || spentW) { J.on = false; tellAim('off'); }
        else if (l < 0.3) { J.on = false; const d = Math.hypot(J.gx - W.x, J.gz - W.z) / k, q = J.turn ? W.yaw - J.turn : J.snap ? J.snap.yaw : undefined; if (J.ok && (d > 0.1 || (q !== undefined && Math.abs(near0(q - W.yaw)) > 0.3)) && !B.to) { W.jump(J.gx, J.gz, q); tellAim('go'); } else tellAim('off'); }
        else if (l > 0.6 && pointer(fr, side)) {
          if (l > 0.8) { const q = Math.atan2(sx, -sy), u = Math.abs(q) < 40 * PI / 180 ? 0 : Math.round(q / (PI / 6)) * PI / 6; if (Math.abs(u - J.turn) > 0.1 && (!J.turn || !u || Math.abs(near0(q - J.turn)) > 20 * PI / 180)) { J.turn = u; tellAim('turn'); } } seek(dt, false);
        }
      } else if (can && !spentW && !B.to && sy < -0.6 && -sy > Math.abs(sx) * 1.1 && pointer(fr, side)) { J.on = true; J.turn = 0; J.show = 0; had = held(side); seek(dt, true); tellAim('on'); }
      J.yaw = !J.turn && J.snap && J.snap.yaw !== undefined ? J.snap.yaw : W.yaw - J.turn; J.show = clamp(J.show + (J.on ? dt / 0.10 : -dt / 0.08), 0, 1);
      /* dark, then the step, then light again: the view never moves while there is something to see */
      if (B.to && B.step === 1) { stand(B.to[0], B.to[1], B.to[2]); level(B.to[0], B.to[1]); B.to = null; B.step = 2; B.t = 0; W.jumps++; went = true; if (P.onStep) P.onStep(foot ^= 1, 1); late = 0.16; }
      else if (B.to) { B.t += dt; W.dark = Math.min(1, B.t / 0.07); if (W.dark >= 1) B.step = 1; }
      else if (B.step === 2) { B.t += dt; const u = Math.min(1, B.t / 0.16); W.dark = 1 - u * u * (3 - 2 * u); if (u >= 1) { B.step = 0; W.dark = 0; } }
      return went;
    }
    W.jump = function (x, z, yaw) { B.to = [x, z, yaw]; B.step = 0; B.t = W.dark * 0.07; };
    const calm = () => { B.to = null; if (W.dark > 0) { B.step = 2; B.t = 0.08; } if (J.on) { J.on = false; tellAim('off'); } };

    /* what is seen of it: the circle (one square on the floor), the dots of the arc, the dark. Three small meshes, unseen while nobody chooses; made when VR begins, and drawn
       unseen for a moment then, so that the first circle does not have to wait for its shaders */
    let show = null, warm = 0;
    function draw(dt) {
      const scene = P.scene; if (!scene || !window.THREE) return; const T = window.THREE, L = P.look || {};
      if (!show) {
        const col = (c, d) => { const q = new T.Color(); q.setStyle ? q.set(c || d) : 0; const h = q.getHex ? q.getHex() : 0; return new T.Vector3((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255); };
        const u = { uC: { value: col(L.color, '#ffd27a') }, uE: { value: col(L.edge, '#1a1420') }, uN: { value: col(L.no, '#9aa0a8') }, uD: { value: col(L.veil, '#000000') }, uShow: { value: 0 }, uOk: { value: 1 }, uTime: { value: 0 }, uDark: { value: 0 }, uO: { value: new T.Vector3() }, uV: { value: new T.Vector3() }, uG: { value: 9.8 }, uT: { value: 1 }, uK: { value: 1 } };
        const mat = (v, f, more) => new T.ShaderMaterial(Object.assign({ uniforms: u, vertexShader: v, fragmentShader: f, transparent: true, depthWrite: false, fog: false, toneMapped: false }, more)), root = new T.Group(); root.name = 'walk-circle'; root.matrixAutoUpdate = false;
        /* a ring with a dark line on both sides, a breath of light in it, and the arrow that says which way one will look (towards -z of the square) */
        const FS = `uniform vec3 uC, uE, uN; uniform float uShow, uOk, uTime, uFaint; varying vec2 vP; varying float vB;
          float tri(vec2 p) { p.x = abs(p.x); return max(p.y - .455, max(dot(p - vec2(0., .455), vec2(.78, .626)), .345 - p.y + p.x * .42)); }
          void main() {
            float r = length(vP), w = fwidth(r) * 1.1 + .0006, R = mix(.17, .26, uShow), ring = abs(r - R) - .0125 * vB, d = uOk > .5 ? min(ring, tri(vP) - .005 * (min(vB, 2.2) - 1.)) : min(ring, max(abs(vP.x + vP.y) * .7071 - .010, r - R));
            float on = 1. - smoothstep(-w, w, d), rim = 1. - smoothstep(-w, w, d - .0095 * min(vB, 2.2)), wave = fract(uTime * .8), ripple = (1. - smoothstep(0., .02 + w, abs(r - R * wave))) * (1. - wave) * .30 * uOk;
            float glow = (1. - smoothstep(R * .2, R, r)) * .05 + smoothstep(R * .45, R, r) * step(r, R) * .22; vec3 c = mix(uN, uC, uOk); float a = max(max(on, rim * .75), max(glow, ripple));
            gl_FragColor = vec4(mix(uE, c, max(on, 1. - step(.001, rim))), a * uShow * uFaint); if (gl_FragColor.a < .004) discard; }`, VS = 'varying vec2 vP; varying float vB; void main() { vP = vec2(position.x, -position.z); vB = clamp(length((modelViewMatrix * vec4(0., 0., 0., 1.)).xyz) / 1.9, 1., 3.); /* far away the ring is drawn wider, so that it stays as easy to see */ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
        const sq = new T.PlaneGeometry(1, 1).rotateX(-PI / 2), full = mat(VS, FS, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, side: T.DoubleSide }), faint = mat(VS, FS, { depthTest: false, side: T.DoubleSide }); full.uniforms = Object.assign({ uFaint: { value: 1 } }, u); faint.uniforms = Object.assign({ uFaint: { value: 0.22 } }, u);
        const A1 = new T.Mesh(sq, faint), A2 = new T.Mesh(sq, full), g = new T.InstancedBufferGeometry(), oct = new T.OctahedronGeometry(1, 1); g.setAttribute('position', oct.attributes.position); g.setAttribute('normal', oct.attributes.normal); g.instanceCount = 22; g.setAttribute('aI', new T.InstancedBufferAttribute(new Float32Array(22).map((q, i) => i / 22), 1));
        const dots = new T.Mesh(g, mat(`attribute float aI; uniform vec3 uO, uV; uniform float uG, uT, uK, uTime, uShow; varying float vA; varying float vL; void main() { float s = fract(aI + uTime * .045), t = s * uT; vec3 p = uO + uV * t - vec3(0., .5 * uG * t * t, 0.);
          vA = smoothstep(.03, .14, s) * (1. - smoothstep(.94, 1., s)) * smoothstep(s - .25, s + .05, uShow * 1.3 - .05); vL = .62 + .38 * normal.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p + position * uK * mix(.0050, .0088, s) * clamp(length((modelViewMatrix * vec4(p, 1.)).xyz) / 1.9, 1., 2.4) * vA, 1.); }`,
          'uniform vec3 uC, uN, uE; uniform float uOk; varying float vA; varying float vL; void main() { gl_FragColor = vec4(mix(uE, mix(uN, uC, uOk), clamp(vL, 0., 1.)), step(.01, vA)); }'));
        const veil = new T.Mesh(new T.PlaneGeometry(2, 2), mat('void main() { gl_Position = vec4(position.xy, 0., 1.); }', 'uniform vec3 uD; uniform float uDark; void main() { gl_FragColor = vec4(uD, uDark); }', { depthTest: false })); veil.name = 'walk-dark';
        let i = 0; for (const e of [A1, A2, dots, veil]) { e.frustumCulled = false; e.renderOrder = [99990, 99991, 99992, 1e5][i++]; e.matrixAutoUpdate = false; } root.add(A1, A2, dots); scene.add(root, veil); show = { root, veil, rings: [A1, A2], dots, u, bin: [sq, g, oct, veil.geometry, full, faint, dots.material, veil.material] }; warm = 3;
      }
      const u = show.u, on = J.show > 0.001; if (warm > 0) warm--; show.root.visible = on || warm > 0; show.veil.visible = W.dark > 0.001 || warm > 0; u.uDark.value = W.dark; u.uShow.value = J.show; if (!on) return;
      if (!L.calm) u.uTime.value = (tock += dt) % 1000; u.uOk.value = J.ok ? 1 : 0; const v = P.throw * k, up = (L.lift === undefined ? 0.012 : L.lift) * k;
      if (P.room) show.root.matrix.copy(P.room.matrixWorld); show.root.matrixWorldNeedsUpdate = true;
      const c = Math.cos(J.yaw) * k, s = Math.sin(J.yaw) * k; for (const m of show.rings) { m.matrix.set(c, 0, s, J.x, 0, k, 0, J.y + up, -s, 0, c, J.z, 0, 0, 0, 1); m.matrixWorldNeedsUpdate = true; }
      /* the arc ends in the circle, wherever that was moved to */
      const t = T1; u.uO.value.set(O[0], O[1], O[2]); u.uV.value.set((J.x - O[0]) / t, (J.y + up - O[1] + 0.5 * G * t * t) / t, (J.z - O[2]) / t); u.uG.value = G; u.uT.value = t; u.uK.value = k; void v;
    }
    function hide() { J.on = false; J.show = 0; W.dark = 0; B.to = null; B.step = 0; late = 0; if (!show) return; show.root.removeFromParent(); show.veil.removeFromParent(); for (const e of show.bin) e.dispose(); show = null; }

    // ══ once a picture ════════════════════════════════════════════════════════════════════════════════════════════
    W.frame = function (dt, fr) {
      const s = xr.getSession && xr.getSession(); if (!s) { if (ses) forget(); W.on = false; return false; }
      if (s !== ses) { ses = s; first = true; mine = null; if (s !== heard && s.addEventListener) { heard = s; s.addEventListener('visibilitychange', () => { if (s === ses) rest(); }); } }
      fr = fr || (xr.getFrame && xr.getFrame()); const now = xr.getReferenceSpace(); if (!fr || !now) return false; dt = clamp(+dt || 0, 0, 0.25);
      /* a space that is not ours: the game has just put the player somewhere. It has the say, and the walk starts anew from there */
      if (now !== mine) { W.base = mine = now; a = px = py = pz = 0; vx = vy = 0; W.jumps++; if (P.start && !want) want = P.start.slice(); first = true; }
      const p = fr.getViewerPose(W.base); if (!p) return false; W.on = true; readHead(p.transform.matrix); frameOfRoom(); let moved = false;
      if (want) { stand(want[0], want[1], want[2]); level(want[0], want[1]); want = null; first = false; moved = true; W.jumps++; } tell();
      if (first) { first = false; if (height) { const h = floorAt(W.x, W.z); if (h === h) { floorY = h; const y = (h - ay) / k; if (Math.abs(y - py) > 1e-6) { py = y; moved = true; } } else floorY = ay; } }

      const walkHand = P.swap ? 1 : 0, turnHand = 1 - walkHand; let v = 0; if (!P.glide) { if (choose(dt, fr, walkHand)) moved = true; W.moving = 0; } else {
      /* walking. A stick that is held over while the game takes it back (a menu closes) must come to its middle once before it counts */
      stick(walkHand); const l = Math.hypot(sx, sy); let wx = 0, wy = 0; if (!may('walk')) { spentW = true; vx = vy = 0; } else if (spentW && l < 0.25) spentW = false;
      if (!spentW && l > P.dead) { const g = Math.min(1, (l - P.dead) / (0.94 - P.dead)); wx = sx / l * g; wy = -sy / l * g; }
      { const dx = wx - vx, dy = wy - vy, d = Math.hypot(dx, dy), m = P.soft > 0 ? dt / P.soft : 9; if (d <= m) { vx = wx; vy = wy; } else { vx += dx * m / d; vy += dy * m / d; } }
      v = Math.hypot(vx, vy); W.moving = v;
      if (v > 1e-4 && dt > 0) {
        const q = W.yaw, c = Math.cos(q), i = Math.sin(q), len = P.speed * k * dt; go(W.x, W.z, (-i * vy + c * vx) * len, (-c * vy - i * vx) * len);
        const dx = x1 - W.x, dz = z1 - W.z, d = Math.hypot(dx, dz) / k;
        if (d > 1e-7) { const C = Math.cos(A), S = Math.sin(A); px += (dx * C - dz * S) / k; pz += (dx * S + dz * C) / k; moved = true; gone += d; if (gone > 0.72) { gone = 0; foot ^= 1; if (P.onStep) P.onStep(foot, Math.min(1, d / dt / P.speed)); } }
      } else gone = Math.max(gone, 0.4); }
      if (height) { const y = (floorY - ay) / k, d = y - py; if (Math.abs(d) > 1e-5) { py = Math.abs(d) < 5e-4 ? y : py + d * (1 - Math.exp(-dt / 0.07)); moved = true; } }

      /* turning */
      const fx = sx, fy = sy; stick(turnHand); const one = J.on && sx === fx && sy === fy; let l = Math.abs(sx), spin = 0; if (one) armed = false; else if (!may('turn')) { spentT = true; armed = false; } else if (spentT && l < 0.3) spentT = false;
      if (!spentT && !one) {
        if (P.smooth) { if (l > 0.2 && l > Math.abs(sy) * 0.6) { spin = Math.min(1, (l - 0.2) / 0.72); turnBy(-Math.sign(sx) * spin * (P.smooth === true ? 90 : P.smooth) * PI / 180 * dt); moved = true; } }
        else if (l < 0.3) armed = true; else if (armed && l > 0.62 && l > Math.abs(sy)) { armed = false; turnBy(-Math.sign(sx) * P.turn * PI / 180); moved = true; W.jumps++; if (P.onTurn) P.onTurn(sx > 0 ? 1 : -1, turnHand); }
      }
      W.edge += (Math.max(v, spin) - W.edge) * (1 - Math.exp(-dt / 0.12)); if (W.edge < 1e-3) W.edge = 0;
      if (moved || W.lift !== lifted) { lifted = W.lift; tell(); put(); } if (shades.length) for (const m of shades) { m.material.uniforms.k.value = W.edge * m.userData.k; m.visible = W.edge > 0.01; }
      if (!P.glide) draw(dt); return moved;
    };
    let lifted = 0; const shades = [];

    W.place = function (x, z, yaw) { calm(); want = [x, z, yaw]; vx = vy = 0; };
    W.reset = function () { calm(); vx = vy = 0; if (P.start) { want = P.start.slice(); return; } want = null; a = px = py = pz = 0; first = true; W.jumps++; if (W.base && ses && xr.getReferenceSpace() === mine) { mine = W.base; xr.setReferenceSpace(mine); } };
    /* the sticks do nothing until they have been in their middle once: call it when a book, a menu or another room opens */
    W.still = rest;
    function forget() { hide(); ses = null; mine = null; W.base = null; a = px = py = pz = 0; first = true; want = null; rest(); W.edge = 0; for (const m of shades) m.visible = false; }
    W.end = function () { const b = W.base, on = ses && xr.getSession && xr.getSession() === ses && xr.getReferenceSpace() === mine; forget(); if (on && b) xr.setReferenceSpace(b); };

    /* somebody whom walking makes dizzy may ask for this: the edge of the view darkens softly while the stick moves them. Off unless called; strength 0 takes it away again.
       One small mesh for each scene, unseen while nobody walks. It stays for the next visit: once is enough */
    W.shade = function (scene, strength) {
      for (let i = shades.length; i--;) { const m = shades[i]; if (m.parent && m.parent !== scene) continue; if (m.parent) m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); shades.splice(i, 1); } if (!scene || strength === 0) return null;
      const T = window.THREE, g = new T.RingGeometry(0.7, 4, 40, 6), m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { k: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false, fog: false, side: T.DoubleSide,
        vertexShader: 'varying float r; void main() { r = length(position.xy); gl_Position = projectionMatrix * vec4(position.xy, -1., 1.); }', fragmentShader: 'uniform float k; varying float r; void main() { gl_FragColor = vec4(0., 0., 0., smoothstep(.7, 1.5, r) * k); }' }));
      m.frustumCulled = false; m.renderOrder = 99999; m.visible = false; m.name = 'walk-shade'; m.userData.k = strength === undefined ? 0.8 : strength; scene.add(m); shades.push(m); return m;
    };
    /* the step as it stands, for tests and for whoever has to do arithmetic of their own: turned by a, then moved by x, y, z */
    W.state = () => ({ a, x: px, y: py + W.lift, z: pz });
    W.set({ outline: o.outline || null, blocks: o.blocks || null, height: o.height || null });
    return W;
  }
  window.VRWALK = VRWALK;
})();
