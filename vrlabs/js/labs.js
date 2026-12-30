/* THE ODAROO & CO. ARCADE — the core. One renderer, one VR session, one pair of hands, for every place in this page.
   by Odaroo & Co. Classic script, three.js r158 vendored beside it (vendor/three.min.js), no build.

   WHY ONE PAGE: a headset leaves VR every time a web page changes, so the arcade and the games inside it
   live on this one page and share one session. Going from the arcade into a game is a fade, not a
   page load: you never take the headset off.

   An EXPERIENCE is an object handed to LAB.add():
     { id, title, scene, camera, rig,        — what is drawn, and the group the hands ride in
       prepare()?, enter(), exit(), frame(dt, t),   — called by the core (prepare behind the dark, before the first picture)
       draw()?,                              — optional: draw it yourself (Moonrun draws two passes)
       ui?,                                  — the id of its flat-screen overlay, shown while it is on
       pause(on)?, menu()?, settings?,       — the menu is open; extra rows for it, and for its settings (js/arcade-menu.js)
       sleep(on)?,                           — the headset is off, or its own menu lies over the picture: be still and silent
       loud?,                                — in VR so many dB louder than it is made, so that all our places are heard alike (VRPASS.loud)
       detail(n)? }                          — a weak headset: 0 everything, higher numbers leave more out
   LAB.go(id) fades out, swaps, fades in. The arcade itself is the experience 'hub'.

   THE HANDS (Odaroo: "mind-blowing"): cartoon gloves on the controllers, lying where the fist is and pointing
   where it aims (seatHand), whose fingers close with the trigger (or the grip), haptics on every touch, and LAB.Grab — pick things
   up by reaching for them, or point at something far away, hold the trigger and FLICK your wrist back
   to pull it flying into your hand. Anything an experience lists can be
   grabbed, thrown and caught.

   GETTING BACK TO THE ARCADE, from anywhere: B or Y opens the menu (js/arcade-menu.js), or press the red button on
   the back of your LEFT wrist with your right finger, or hold the LEFT stick down for a second.
   On a screen with no headset, the ◂ button top-left. */
'use strict';
(function () {
  const T = THREE;
  const LAB = (window.LAB = {});
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  LAB.clamp = clamp;
  LAB.damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
  LAB.VERSION = 'v0.001';

  /* ⚠ ENTERING VR AND GOING FULL SCREEN BOTH NEED THE SAME TAP, AND FULL SCREEN USES IT UP. js/app-shell.js
     asks for full screen on every press (capture, on the document), and a granted full-screen request
     consumes the press's user activation, so the Enter VR that follows would be refused ("needs a user
     gesture"). A press on anything marked data-xr is stopped at the window, before the document's listeners hear it. */
  addEventListener('pointerdown', (e) => {
    if (e.target && e.target.closest && e.target.closest('[data-xr]')) { e.stopPropagation(); LAB.audioWake && LAB.audioWake(); }
  }, { capture: true });

  // ═══ the renderer ═════════════════════════════════════════════════════
  const canvas = $('gl');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.autoClear = false;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  try { renderer.xr.setFoveation(1); } catch (e) { /* older browsers */ }
  LAB.renderer = renderer;
  LAB.presenting = () => renderer.xr.isPresenting;

  // the shared camera and rig, for experiences that do not bring their own (the Lab, Moonstone Toss)
  const camera = new T.PerspectiveCamera(72, 1, 0.03, 900);
  camera.rotation.order = 'YXZ';
  const rig = new T.Group(); rig.add(camera);
  LAB.camera = camera; LAB.rig = rig;
  function resize() {
    if (renderer.xr.isPresenting) return;            // the headset owns the size while it is on
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();      // the camera the room and most games share
    for (const e of Object.values(LAB.exps)) if (e.camera) { e.camera.aspect = w / h; e.camera.updateProjectionMatrix(); }
  }
  LAB.resize = resize;
  addEventListener('resize', resize);

  // cel shading, the same three bands as Moonrun
  const grad = (() => { const d = new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255]); const t = new T.DataTexture(d, 3, 1, T.RGBAFormat); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; })();
  LAB.toon = (c, o) => new T.MeshToonMaterial(Object.assign({ color: c, gradientMap: grad }, o || {}));
  LAB.basic = (c, o) => new T.MeshBasicMaterial(Object.assign({ color: c }, o || {}));

  // ═══ the pixel face, for every panel in VR ════════════════════════════
  LAB.font = "'Oda Pixel', ui-monospace, monospace";
  LAB.fontReady = (document.fonts && document.fonts.load) ? document.fonts.load("16px 'Oda Pixel'").catch(() => {}) : Promise.resolve();

  /* a flat panel in the world, drawn on a canvas: LAB.panel(widthMetres, heightMetres, pixelsAcross).
     p.draw((ctx, w, h) => …) repaints it; only call it when something changed. */
  LAB.panel = function (wm, hm, px) {
    const cv = document.createElement('canvas'); cv.width = px; cv.height = Math.round(px * hm / wm);
    const ctx = cv.getContext('2d'), tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const mesh = new T.Mesh(new T.PlaneGeometry(wm, hm), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    const p = { mesh, ctx, canvas: cv, tex, sig: '' };
    p.draw = (fn) => { ctx.clearRect(0, 0, cv.width, cv.height); fn(ctx, cv.width, cv.height); tex.needsUpdate = true; };
    // repaint only when the signature changes
    p.drawIf = (sig, fn) => { if (sig === p.sig) return; p.sig = sig; p.draw(fn); };
    LAB.fontReady.then(() => { p.sig = ''; });   // a panel painted before the lettering arrived is painted once more
    return p;
  };
  // a rounded box with the house ink border, for panel backgrounds
  LAB.plate = function (ctx, x, y, w, h, r, fill, line) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = Math.max(2, w / 120); ctx.stroke(); }
  };
  // text that wraps to a width, centred; returns the height used
  LAB.wrap = function (ctx, text, x, y, maxW, lh) {
    const words = String(text).split(' '); let line = '', yy = y;
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, yy); line = w; yy += lh; } else line = t;
    }
    if (line) ctx.fillText(line, x, yy);
    return yy - y + lh;
  };

  // text that must stay inside its panel: wrapped, and set smaller only if it would not fit between y0 and y1
  LAB.fit = function (ctx, text, x, y0, y1, maxW, px) {
    let n, lh;
    for (;; px--) {
      ctx.font = px + 'px ' + LAB.font; lh = px * 1.6; n = 1; let line = '';
      for (const w of String(text).split(' ')) { const t = line ? line + ' ' + w : w; if (line && ctx.measureText(t).width > maxW) { n++; line = w; } else line = t; }
      if (px < 9 || (n - 1) * lh + px <= y1 - y0) break;
    }
    LAB.wrap(ctx, text, x, (y0 + y1) / 2 - (n - 1) * lh / 2, maxW, lh);
  };

  /* ═══ THE CARTRIDGE — the arcade's own pixel shell, as an object you can hold ══════════════
     The shell is tools/make-play-icons.cjs's 40-grid outline (the chipped top-right corner), and the
     mark inside it is drawn on the same grid, white neon on ink. */
  const BODY_OUT = [[4.5, 1.5], [28.5, 1.5], [28.5, 6.5], [35.5, 6.5], [35.5, 38.5], [4.5, 38.5]];
  const BODY_IN = [[7.5, 4.5], [25.5, 4.5], [25.5, 9.5], [32.5, 9.5], [32.5, 35.5], [7.5, 35.5]];
  function inPoly(x, y, pts) { let hit = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit; } return hit; }
  LAB.MARKS = {
    // Moonrun: the crescent, running, with three speed lines behind it
    moonrun(x, y) {
      const a = (x - 22) ** 2 + (y - 20) ** 2, b = (x - 25.3) ** 2 + (y - 17.6) ** 2;
      if (a <= 7.6 * 7.6 && b > 6.6 * 6.6) return true;
      return (y >= 15.5 && y < 17 && x >= 9.5 && x < 13.5) || (y >= 19.5 && y < 21 && x >= 8.5 && x < 13) || (y >= 23.5 && y < 25 && x >= 9.5 && x < 13.5);
    },
    // Moonstone Toss: a stone dropping through a ring
    toss(x, y) {
      const st = Math.abs(x - 20) + Math.abs(y - 13.5) <= 4.2;
      const e = ((x - 20) / 9) ** 2 + ((y - 24.5) / 3) ** 2;
      const ring = e <= 1 && e >= 0.42;
      const drop = Math.abs(x - 20) < 0.8 && y > 18.5 && y < 21.5;
      return st || ring || drop;
    },
    // Glove Range: an open glove, and the star that comes to it
    glove(x, y) {
      const rod = (ax, ay, bx, by, r) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1); return (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2 <= r * r; };
      const sx = x - 26, sy = y - 15.4, a = Math.atan2(sx, -sy), k = Math.cos(Math.PI / 5) / Math.cos(((a + 9 * Math.PI) % (2 * Math.PI / 5)) - Math.PI / 5), q = ((a + 9 * Math.PI) % (2 * Math.PI / 5)) / (Math.PI / 5) - 1; if (Math.hypot(sx, sy) <= 1.9 + 2.9 * Math.abs(q) ** 1.25 && k > 0) return true;
      if (y >= 31.6 && y < 33.4 && x >= 12 && x < 21) return true;                                                              // the cuff
      return (y < 30.8 && ((x - 16.4) / 4.9) ** 2 + ((y - 27) / 4.3) ** 2 <= 1) || rod(12.6, 24.4, 11.2, 20.2, 1.25) || rod(15.5, 23, 15, 17.6, 1.3) || rod(18.5, 23.4, 19, 18.2, 1.3) || rod(20.8, 27.4, 24, 24.4, 1.35);
    },
  };
  LAB.cartTexture = function (mark, tint) {
    const C = 8, cv = document.createElement('canvas'); cv.width = cv.height = 40 * C;
    const g = cv.getContext('2d');
    g.fillStyle = '#0b0920'; g.fillRect(0, 0, cv.width, cv.height);
    const fn = LAB.MARKS[mark] || (() => false);
    const lit = (x, y) => (inPoly(x, y, BODY_OUT) && !inPoly(x, y, BODY_IN)) || fn(x, y);
    for (const pass of [0, 1]) {
      g.shadowColor = tint || 'rgba(191,230,255,.9)'; g.shadowBlur = pass ? 0 : 14;
      g.fillStyle = '#fff';
      for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) if (lit(x + 0.5, y + 0.5)) g.fillRect(x * C, y * C, C, C);
    }
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.magFilter = T.NearestFilter; t.anisotropy = 4;
    return t;
  };
  // a cartridge you can pick up: 14 x 16.6 cm, the chipped corner and all
  const CART_S = 0.0045;
  LAB.cartMesh = function (mark, tint, edge) {
    const sh = new T.Shape();
    BODY_OUT.forEach(([gx, gy], i) => { const x = (gx - 20) * CART_S, y = -(gy - 20) * CART_S; if (i) sh.lineTo(x, y); else sh.moveTo(x, y); });
    const geo = new T.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 1 });
    geo.translate(0, 0, -0.01);
    const tex = LAB.cartTexture(mark, tint);
    tex.repeat.set(1 / (40 * CART_S), 1 / (40 * CART_S)); tex.offset.set(0.5, 0.5);
    const face = new T.MeshBasicMaterial({ map: tex, toneMapped: false });
    const side = LAB.toon(edge || 0x2a2450);
    return new T.Mesh(geo, [face, side]);
  };

  // ═══ the sky every room shares: a gradient dome, stars, a big low moon ═══
  LAB.sky = function (scene, opts) {
    const o = opts || {};
    const sky = new T.Mesh(new T.SphereGeometry(400, 32, 16), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { a: { value: new T.Color(o.top || 0x0e0a33) }, b: { value: new T.Color(o.mid || 0x33236e) }, c: { value: new T.Color(o.low || 0xe58fc9) }, d: { value: new T.Color(o.under || 0x1a1040) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 a,b,c,d; varying vec3 vP; void main(){ float y = vP.y; vec3 col = y > 0.25 ? mix(b, a, smoothstep(0.25, 0.85, y)) : y > 0.0 ? mix(c, b, smoothstep(0.0, 0.25, y)) : mix(c, d, smoothstep(0.0, -0.2, y)); gl_FragColor = vec4(col, 1.0);\n#include <colorspace_fragment>\n}',
    }));
    sky.renderOrder = -10; scene.add(sky);
    let s = 7; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const n = 1100, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const u = rnd() * Math.PI * 2, v = rnd() * 0.92 + 0.06, r = 350; pos[i * 3] = Math.cos(u) * Math.cos(Math.asin(v)) * r; pos[i * 3 + 1] = v * r; pos[i * 3 + 2] = Math.sin(u) * Math.cos(Math.asin(v)) * r; }
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(pos, 3));
    const stars = new T.Points(sg, new T.PointsMaterial({ color: 0xfff6dd, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }));
    scene.add(stars);
    const mc = document.createElement('canvas'); mc.width = mc.height = 256; const g = mc.getContext('2d');
    const rg = g.createRadialGradient(128, 128, 40, 128, 128, 128); rg.addColorStop(0, '#fff6d8'); rg.addColorStop(0.42, '#ffe9b0'); rg.addColorStop(0.45, '#ffd9f088'); rg.addColorStop(1, '#ffd9f000');
    g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#f5d98e55'; [[100, 105, 14], [150, 140, 10], [120, 160, 8], [155, 100, 7]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
    const moon = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(mc), fog: false, depthWrite: false, transparent: true }));
    moon.scale.setScalar(o.moonSize || 90); moon.position.set(o.moonX || -60, o.moonY || 95, o.moonZ || -260); moon.renderOrder = -9; scene.add(moon);
    return { sky, stars, moon };
  };

  // ═══ sound: a few synthesised blips the Lab and its rooms share ════════
  let ac = null, out = null;
  LAB.audioWake = function () {
    try {
      if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ac = new AC(); out = ac.createGain(); out.gain.value = 0.7; const soft = ac.createDynamicsCompressor(); soft.threshold.value = -10; soft.ratio.value = 4; out.connect(soft).connect(ac.destination); }
      if (ac.state === 'suspended' && !LAB.asleep) ac.resume();
    } catch (e) { ac = null; }
  };
  // for sounds of one's own: the clockwork and the way to the ears. Both are null until the first press (LAB.audioWake)
  LAB.audio = { get ctx() { return ac; }, get out() { return out; } };
  function tone(f, t0, dur, type, vol, slide) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(out); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  const SFX = {
    tick: (t) => tone(1800, t, 0.03, 'square', 0.025),
    grab: (t) => { tone(520, t, 0.07, 'triangle', 0.09); tone(780, t + 0.04, 0.08, 'triangle', 0.06); },
    drop: (t) => tone(420, t, 0.09, 'triangle', 0.05, 300),
    pull: (t) => tone(300, t, 0.32, 'sine', 0.1, 1400),
    whoosh: (t) => tone(230, t, 0.18, 'sine', 0.06, 120),
    knock: (t) => tone(160, t, 0.07, 'square', 0.05, 90),
    slot: (t) => { tone(220, t, 0.06, 'square', 0.08); tone(330, t + 0.06, 0.06, 'square', 0.08); },
    boot: (t) => [523, 659, 784, 1047].forEach((f, i) => tone(f, t + 0.1 + i * 0.09, 0.3, 'triangle', 0.08)),
    press: (t) => tone(880, t, 0.06, 'square', 0.05),
    score: (t) => { tone(660, t, 0.25, 'triangle', 0.2); tone(990, t + 0.07, 0.3, 'triangle', 0.16); tone(1320, t + 0.14, 0.45, 'sine', 0.12); },
    start: (t) => [523, 659, 784].forEach((f, i) => tone(f, t + i * 0.1, 0.22, 'square', 0.07)),
    end: (t) => [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * 0.13, 0.3, 'triangle', 0.14)),
    back: (t) => tone(880, t, 0.12, 'sine', 0.05),
  };
  LAB.sfx = function (name, pitch) { if (!ac || !SFX[name]) return; try { SFX[name](ac.currentTime + 0.005, pitch); } catch (e) { /* a busy chip */ } };
  addEventListener('pointerdown', LAB.audioWake);
  addEventListener('keydown', LAB.audioWake);

  // ═══ the hands ════════════════════════════════════════════════════════
  /* The gloves themselves are js/arcade-gloves.js (LAB.glove): one smooth skin a hand. The fingers close with the grip, the index
     finger with the trigger and the thumb when it rests on a button. What a hand holds may say how far they close (it.curl, 0…1),
     and h.near (0…1, set every frame) stretches the index finger out near something to press. */
  // the pointer is a thread of light: nothing at the hand, brightest a third of the way out, almost nothing where it lands
  const beamGeo = (() => { const g = new T.CylinderGeometry(0.0009, 0.0016, 1, 6, 6, true), p = g.attributes.position, c = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 0.5; c.set([1, 1, 1, Math.min(1, y * 5) * (0.62 - 0.42 * y)], i * 4); } g.setAttribute('color', new T.BufferAttribute(c, 4)); return g; })();
  const hands = [], RING = 32;
  // the glove for the side this hand is on (controllers may trade places when one is put down and picked up again)
  function dress(h) {
    const m = LAB.glove && (h.models[h.side] || (h.models[h.side] = LAB.glove(h.side))); if (!m || h.model === m) return;
    if (h.model) h.grip.remove(h.model.root); h.model = m; h.grip.add(m.root); if (h.side < 0 && !h.wrist) LAB.wristButton(h);
    if (LAB.cur) try { renderer.compile(h.grip, LAB.cur.camera || camera, LAB.cur.scene); } catch (e) { console.error(e); }      // the glove and the button on it, before somebody looks at their hands
  }
  for (let i = 0; i < 2; i++) {
    const grip = renderer.xr.getControllerGrip(i), ray = renderer.xr.getController(i);
    const h = { i, grip, ray, src: null, side: 0, name: '', model: null, grip01: 0, trig: 0, thumbOn: 0, held: null,
      buttons: new Array(8).fill(false), prev: new Array(8).fill(false), axes: [0, 0], vel: new T.Vector3(), throwV: new T.Vector3(), wp: new T.Vector3(), pp: new T.Vector3(),      // wp: where the glove hangs (the wrist), pp: the middle of the palm
      connected: false, beam: null, dot: null,
      // where it was in the last eighth of a second: a ring of places, written over and over
      ring: { t: new Float64Array(RING), p: new Float32Array(RING * 3), at: 0, n: 0 }, models: {}, bare: false, away: 0, curls: new Float32Array(4), wrist: null, arc: { t: new Float64Array(16), a: new Float32Array(16), n: 0, yaw: 0 }, two: 0, seat: { p: new T.Vector3(), q: new T.Quaternion() } };
    grip.addEventListener('connected', (e) => {
      h.src = e.data; h.name = e.data.handedness; h.side = h.name === 'left' ? -1 : 1; h.connected = !!e.data.gamepad || e.data.targetRayMode === 'tracked-pointer';
      h.bare = !!e.data.hand && VRPASS.bare(e.data); h.ring.n = 0; h.away = 0; h.two = 0; dress(h);
      LAB.inputProfiles = [...new Set([...(LAB.inputProfiles || []), ...(e.data.profiles || [])])];
    });
    grip.addEventListener('disconnected', () => { h.src = null; h.connected = h.bare = false; h.buttons.fill(false); h.prev.fill(false); h.trig = h.grip01 = h.axes[0] = h.axes[1] = 0; h.beam.visible = h.dot.visible = false; });
    // the pointer: a thin beam and a dot, only drawn while something is pointed at
    const beam = new T.Mesh(beamGeo, new T.MeshBasicMaterial({ color: 0xffe2a6, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
    beam.rotation.x = -Math.PI / 2; beam.visible = false; beam.renderOrder = 8010; ray.add(beam);
    const dot = new T.Mesh(new T.SphereGeometry(0.007, 14, 10), new T.MeshBasicMaterial({ color: 0xfff3d6, transparent: true, depthTest: false, toneMapped: false })); dot.visible = false; dot.renderOrder = 8011; ray.add(dot);
    h.beam = beam; h.dot = dot;
    hands.push(h);
  }
  LAB.hands = hands;
  LAB.hand = (name) => hands.find((h) => h.name === name && h.src) || null;
  LAB.main = () => LAB.hand(LAB.prefs && LAB.prefs.left ? 'left' : 'right') || LAB.hand('right') || LAB.hand('left');      // the hand that does things (Settings: Main hand)

  /* the player stands somewhere else now, or was turned: what the hands did before that is no throw and no flick. LAB.hops counts it, for whoever reckons speeds of their own */
  LAB.hops = 0; LAB.hop = () => { LAB.hops++; for (const h of hands) h.ring.n = h.arc.n = 0; };
  LAB.haptic = function (h, k, ms) {
    try { const a = h && h.src && h.src.gamepad && h.src.gamepad.hapticActuators && h.src.gamepad.hapticActuators[0]; if (a && a.pulse) a.pulse(clamp(k, 0, 1), ms || 30); } catch (e) { /* no rumble here */ }
  };

  /* every frame: buttons, sticks, finger curl, where each hand is and how fast it is moving */
  const _v = new T.Vector3();
  let clock = 0;
  const val = (gp, i) => { const b = gp.buttons[i]; return b ? b.value || (b.pressed ? 1 : 0) : 0; }, laid = (gp, i) => { const b = gp.buttons[i]; return !!b && (b.touched || b.pressed); };
  /* A REAL CONTROLLER SAYS TWO THINGS: where the fist is and how a rod held in it would stand (the grip), and where the hand aims (the ray).
     When you point ahead that rod leans back 40 to 60 degrees, and fingers drawn along it would look at the ceiling. So the hand here has the
     place of the fist and the turn of the aim, and the middle of its palm lies where yours is. Everything that asks h.grip gets this.
     Which kind it is is settled ONCE, in the first picture that shows the controller, and holds until it goes: never a jump in between.
     A device (or a stand-in) that gives one pose for both is left as it is. */
  const _sp = new T.Vector3(), _one = new T.Vector3(1, 1, 1);
  function seatHand(h) {
    const g = h.grip, q = h.ray.quaternion; if (!h.src || h.bare || !g.visible || !h.ray.visible || !LAB.PALM) return;
    if (!h.two) h.two = Math.abs(g.quaternion.dot(q)) < 0.9962 ? 2 : 1; if (h.two === 1) return;      // more than ten degrees apart: two poses
    const s = h.seat; if (g.position.equals(s.p) && g.quaternion.equals(s.q)) return;      // no new pose this picture: it is seated already
    g.quaternion.copy(q); g.position.sub(_sp.copy(LAB.PALM).applyQuaternion(q)); g.matrix.compose(g.position, g.quaternion, _one); g.matrixWorldNeedsUpdate = true; s.p.copy(g.position); s.q.copy(g.quaternion);
  }
  function pollHands(dt) {
    clock += dt; const real = performance.now() / 1000;      // speeds need the real clock: dt stops at a twentieth of a second, and after a late picture a slow hand would seem to be flung
    for (const h of hands) {
      seatHand(h);
      const gp = h.src && h.src.gamepad, now = h.prev; h.prev = h.buttons; h.buttons = now;      // two lists that trade places: nothing new is made
      if (h.bare && bareHand(h)) { /* read from its joints */ } else {
        for (let i = 0; i < now.length; i++) now[i] = !!gp && !!gp.buttons[i] && gp.buttons[i].pressed;
        /* the TOP TRIGGER closes the whole hand and takes things (Odaroo, 2026-12-29: "make sure that it's the top trigger, not the trigger on the side… the one that grasps your fingers completely").
           The key on the side goes on doing the same, for whoever is used to it: whatever asks for "the grip" (button 1, h.grip01) gets both */
        h.trig = gp ? val(gp, 0) : 0; h.grip01 = gp ? Math.max(val(gp, 1), h.trig) : 0; now[1] = now[1] || now[0];
        /* A (on the left hand X) does the same as the trigger: it chooses, takes, holds and lets go. Not in the menu, which has its own use for it, nor where it means something else (Moonrun: takesA false) */
        if (!now[4]) h.aMine = true; else if (LAB.menu && LAB.menu.isOpen) h.aMine = false; if (now[4] && h.aMine && LAB.cur && LAB.cur.takesA !== false) { now[0] = now[1] = true; h.trig = h.grip01 = 1; }
        h.thumbOn = gp && (laid(gp, 3) || laid(gp, 4) || laid(gp, 5)) ? 1 : 0;
        // SteamVR controllers do not always report 'xr-standard': read whichever stick pair is pushed further
        const a = gp && gp.axes; if (a && a.length) { const x0 = a[0] || 0, y0 = a[1] || 0, x1 = a[2] || 0, y1 = a[3] || 0, far = x1 * x1 + y1 * y1 >= x0 * x0 + y0 * y0; h.axes[0] = far ? x1 : x0; h.axes[1] = far ? y1 : y0; } else h.axes[0] = h.axes[1] = 0;
      }
      h.grip.getWorldPosition(h.wp); if (LAB.PALM) h.pp.copy(LAB.PALM).applyMatrix4(h.grip.matrixWorld); else h.pp.copy(h.wp);
      // speed is measured in the PALM: a flick of the wrist throws too
      const R = h.ring, t = R.t, p = R.p; if (R.n === RING) { R.at = (R.at + 1) % RING; R.n--; } const e = (R.at + R.n++) % RING; t[e] = real; p[e * 3] = h.pp.x; p[e * 3 + 1] = h.pp.y; p[e * 3 + 2] = h.pp.z;
      while (R.n > 2 && real - t[R.at] > 0.12) { R.at = (R.at + 1) % RING; R.n--; }
      const a = R.at, span = t[e] - t[a]; if (span > 0.008) h.vel.set((p[e * 3] - p[a * 3]) / span, (p[e * 3 + 1] - p[a * 3 + 1]) / span, (p[e * 3 + 2] - p[a * 3 + 2]) / span); else h.vel.set(0, 0, 0);
      // the THROW speed: the fastest 45 ms stretch in that window. A real arm slows as it lets go, so
      // the average of the window undersells every throw (the feel wanted is "it goes where I swung");
      // a stretch shorter than ~45 ms is mostly tracking jitter.
      h.throwV.copy(h.vel);
      for (let k = 1, j = 0; k < R.n; k++) {
        const qk = (a + k) % RING; while (j < k - 1 && t[qk] - t[(a + j + 1) % RING] >= 0.045) j++;
        const qj = (a + j) % RING, dt2 = t[qk] - t[qj]; if (dt2 < 0.04) continue;
        const sx = (p[qk * 3] - p[qj * 3]) / dt2, sy = (p[qk * 3 + 1] - p[qj * 3 + 1]) / dt2, sz = (p[qk * 3 + 2] - p[qj * 3 + 2]) / dt2;
        if (sx * sx + sy * sy + sz * sz > h.throwV.lengthSq()) h.throwV.set(sx, sy, sz);
      }
      if (h.model) { h.model.pose(h, dt); h.model.light(0.3); }
    }
  }
  /* BARE HANDS, where a headset sees them. Its joints say where the hand is and how far each finger is bent; the glove goes on over it.
     Thumb and index together are the trigger (and take what is within reach), a fist is the grip. There is no B or Y on a hand, so the
     button on the left wrist opens the menu. */
  const JN = ['middle-finger-metacarpal', 'thumb-tip', ...['index', 'middle', 'ring', 'pinky'].flatMap((f) => ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((p) => f + '-finger-' + p))], jm = new Float32Array(JN.length * 16);
  const _jm = new T.Matrix4(), _jq = new T.Quaternion(), _jp = new T.Vector3(), _js = new T.Vector3(), _turn = new T.Quaternion(), ONE = new T.Vector3(1, 1, 1), Z = new T.Vector3(0, 0, 1);
  const gap = (a, b) => Math.hypot(jm[a * 16 + 12] - jm[b * 16 + 12], jm[a * 16 + 13] - jm[b * 16 + 13], jm[a * 16 + 14] - jm[b * 16 + 14]);
  function bareHand(h) {
    const f = renderer.xr.getFrame && renderer.xr.getFrame(), rs = renderer.xr.getReferenceSpace(), H = h.src && h.src.hand; if (!f || !rs || !H || !h.model) return false;
    const L = h.joints && h.joints.of === H ? h.joints : (h.joints = Object.assign(JN.map((n) => H.get(n)), { of: H })); h.axes[0] = h.axes[1] = 0;
    try { if (f.fillPoses) { if (!f.fillPoses(L, rs, jm)) return unseen(h); } else for (let i = 0; i < L.length; i++) { const p = f.getJointPose(L[i], rs); if (!p) return unseen(h); jm.set(p.transform.matrix, i * 16); } } catch (e) { return unseen(h); }
    // the glove's own knuckle comes to lie on the real one, its back on the back of the hand
    _jm.fromArray(jm, 0); _jm.decompose(_jp, _jq, _js); const k = h.model.fingers[1].k.position; _jp.set(k.x * (h.side < 0 ? -1 : 1), k.y, k.z).applyQuaternion(_jq); const q = 6 * 16 + 12; _jp.set(jm[q] - _jp.x, jm[q + 1] - _jp.y, jm[q + 2] - _jp.z); _jq.multiply(_turn.setFromAxisAngle(Z, h.side * 1.15));
    const g = h.grip; g.matrix.compose(_jp, _jq, ONE); g.position.copy(_jp); g.quaternion.copy(_jq); g.matrixWorldNeedsUpdate = true; g.visible = true;
    let fist = 0; for (let i = 0; i < 4; i++) { const n = 2 + i * 4, len = gap(n, n + 1) + gap(n + 1, n + 2) + gap(n + 2, n + 3) || 1, c = clamp((0.94 - gap(n, n + 3) / len) / 0.50, 0, 1); h.curls[i] = c; if (i) fist += c / 3; }
    const pinch = gap(1, 5), b = h.buttons, was = h.prev; h.trig = clamp((0.048 - pinch) / 0.026, 0, 1); h.grip01 = fist; h.thumbOn = 0; for (let i = 2; i < b.length; i++) b[i] = false; b[0] = pinch < (was[0] ? 0.036 : 0.020); b[1] = fist > (was[1] ? 0.42 : 0.66); if (b[0]) h.trig = 1; return true;
  }
  function unseen(h) { h.buttons.fill(false); h.trig = 0; return true; }      // out of sight for a moment: what it holds stays where it is
  LAB.pressed = (h, i) => !!(h && h.buttons[i] && !h.prev[i]);
  LAB.down = (h, i) => !!(h && h.buttons[i]);
  LAB.released = (h, i) => !!(h && !h.buttons[i] && h.prev[i]);
  // the right index fingertip, in the world (it presses the wrist button and the Lab's buttons)
  LAB.fingertip = function (h, out) {
    if (!h || !h.model) return null;
    return h.model.fingers[0].tip.getWorldPosition(out || new T.Vector3());
  };
  // where a hand points: origin and direction of its target ray
  LAB.rayOf = function (h, o, d) {
    h.ray.updateMatrixWorld(true);
    o.setFromMatrixPosition(h.ray.matrixWorld);
    d.set(0, 0, -1).transformDirection(h.ray.matrixWorld);
  };

  /* ═══ LAB.Grab — reach and take, or point and pull ═════════════════════════════════════════
     items: [{ obj, r, mode }] where obj is a mesh already in the experience's scene. The core owns
     an item only while it is HELD or being PULLED; the rest of the time its experience moves it.
       opts.onGrab(it, h), opts.onRelease(it, h, velocity), opts.canGrab(it)?, opts.onCatch(it, h)?, opts.pass? (from hand to hand, and easier to catch)
     mode is set to 'held' / 'pull' here and back to 'free' on release (the experience then decides). */
  const _o = new T.Vector3(), _d = new T.Vector3(), _p = new T.Vector3(), _q = new T.Quaternion(), _w = new T.Vector3();
  const grabs = [];
  // how fast a hand has been turning away from a thing, in radians a second: over a stretch of at least sixty milliseconds, so that no single picture makes a flick. The room turned by the stick begins it anew
  function turning(h, a) {
    const A = h.arc, L = A.t.length, now = performance.now() / 1000; let best = 0; if (A.yaw !== rig.rotation.y) { A.yaw = rig.rotation.y; A.n = 0; }
    for (let k = Math.max(0, A.n - L); k < A.n; k++) { const gap = now - A.t[k % L]; if (gap < 0.16) best = Math.max(best, (a - A.a[k % L]) / Math.max(gap, 0.06)); }
    A.t[A.n % L] = now; A.a[A.n++ % L] = a; return best;
  }
  LAB.Grab = function (scene, items, opts) {
    const G = { items, opts: opts || {}, scene }; grabs.push(G);
    const reach = 0.13, cone = 0.11, pullT = 0.55, gAcc = 9.81;
    const can = (it) => it.mode !== 'held' && (!G.opts.canGrab || G.opts.canGrab(it));
    function take(it, h, snap) {
      for (const o of hands) if (o !== h && o.held === it) o.held = null;
      it.mode = 'held'; h.held = it; it.hand = h;
      if (snap) { it.obj.position.copy(LAB.PALM); it.obj.quaternion.identity(); h.grip.add(it.obj); if (it.holdRot) it.obj.rotation.copy(it.holdRot); }
      else h.grip.attach(it.obj);
      LAB.haptic(h, 0.6, 40); LAB.sfx('grab');
      if (G.opts.onGrab) G.opts.onGrab(it, h);
    }
    G.release = function (h) {
      const it = h.held; if (!it) return;
      h.held = null; it.hand = null; h.shut = -9;
      scene.attach(it.obj);
      it.mode = 'free';
      const v = h.throwV.clone(); const sp = v.length(); if (sp > 14) v.multiplyScalar(14 / sp);   // a glitch, not an arm
      if (sp > 2) LAB.sfx('whoosh');
      LAB.haptic(h, 0.2, 20);
      if (G.opts.onRelease) G.opts.onRelease(it, h, v);
    };
    G.update = function (dt) {
      if (!renderer.xr.isPresenting || LAB.menu && LAB.menu.isOpen) return;      // the menu has the hands
      for (const h of hands) {
        if (!h.src) { h.away += dt; if (h.held && h.away > 0.8 && items.includes(h.held)) { h.throwV.set(0, 0, 0); G.release(h); } continue; }      // switched off, or put away: after a moment it lets go
        h.beam.visible = h.dot.visible = false;
        if (h.held && G.opts.onPick && LAB.pressed(h, 4) && items.includes(h.held)) { const it = h.held; h.throwV.set(0, 0, 0); G.release(h); G.opts.onPick(it, h); continue; }      // A, with a cartridge in the hand: in it goes
        if (h.held) { if (items.includes(h.held) && h.grip01 < 0.35 && !(h.bare && h.trig > 0.45)) G.release(h); continue; }
        // within reach: the nearest grabbable thing glows, the closing hand takes it
        const by = LAB.loose ? LAB.loose.rival(h) : 9; let near = null, nd = Math.min(reach, by);      // a loose thing that lies nearer has the hand (arcade-things.js)
        for (const it of items) { if (!can(it)) continue; it.obj.getWorldPosition(_p); const d = _p.distanceTo(h.pp) - (it.r || 0.05); if (d < nd) { nd = d; near = it; } }
        const shut = LAB.pressed(h, 1) || (h.bare && LAB.pressed(h, 0)); if (shut) h.shut = clock;
        // opts.pass: a thing goes from hand to hand, and what flies past is caught also by a hand that closed a moment too early
        if (shut && G.opts.pass) for (const o of hands) { const it = o !== h && o.held; if (!it || !items.includes(it)) continue; it.obj.getWorldPosition(_p); const d = _p.distanceTo(h.pp) - (it.r || 0.05); if (d < nd) { nd = d; near = it; } }
        const early = near && G.opts.pass && near.mode === 'fly' && LAB.down(h, 1) && clock - (h.shut || -9) < 0.3;
        // further off: what the hand points at, inside a narrow cone (the flick)
        let far = null;
        if (!near && !h.locked && by > reach && !h.aims) {      // h.aims: it points at the floor just now, to say where one will stand (arcade-walk.js)
          LAB.rayOf(h, _o, _d); let best = cone;
          for (const it of items) {
            if (!can(it) || it.mode === 'pull' || it.noPull) continue; it.obj.getWorldPosition(_p);
            _w.copy(_p).sub(_o); const along = _w.dot(_d); if (along < 0.25 || along > 9) continue;
            const off = Math.sqrt(Math.max(0, _w.lengthSq() - along * along)) / along;   // angle-ish: wider far away
            if (off < best) { best = off; far = it; }
          }
        }
        const hov = near || h.locked || far;
        if (hov !== h.hover) { if (h.hover && h.hover.onHover) h.hover.onHover(false, h); h.hover = hov; if (hov) { LAB.haptic(h, 0.15, 12); LAB.sfx('tick'); if (hov.onHover) hov.onHover(true, h); } }
        if (near && (shut || early)) { h.locked = null; take(near, h, false); continue; }
        // pointing at something far: close the hand to lock on, then flick the wrist back to pull it. Where the trigger CHOOSES what one points at (onPick), it does that
        if (far && LAB.pressed(h, 1) && !(G.opts.onPick && LAB.pressed(h, 0))) { h.locked = far; h.lockT = h.arc.n = 0; LAB.haptic(h, 0.3, 30); }
        if (h.locked) {
          const it = h.locked; h.lockT += dt;
          if (!LAB.down(h, 1) || it.mode === 'held') { h.locked = null; continue; }
          it.obj.getWorldPosition(_p); LAB.rayOf(h, _o, _d);
          h.beam.visible = true; const L = _p.distanceTo(_o); h.beam.scale.set(1, L, 1); h.beam.position.set(0, 0, -L / 2);
          h.beam.material.color.setHex(0xffb64a);
          if (it.wiggle != null) it.wiggle = 1;
          // the flick: the hand moving back toward you, or up, fast; or the wrist alone, turning up or aside, with the arm quite still
          _w.copy(_o).sub(_p).normalize();
          const back = h.vel.dot(_w) + Math.max(0, h.vel.y) * 0.7, turned = Math.acos(clamp(-_d.dot(_w), -1, 1)), fast = turning(h, turned);
          if (back > 1.35 || (turned > 0.28 && fast > 3 && _d.y + _w.y > -0.12)) { pull(it, h); h.locked = null; }
          continue;
        }
        if (far && !near) {
          far.obj.getWorldPosition(_p); LAB.rayOf(h, _o, _d);
          const L = _p.distanceTo(_o); h.beam.visible = true; h.beam.scale.set(1, L, 1); h.beam.position.set(0, 0, -L / 2); h.beam.material.color.setHex(0xffe2a6);
          // the trigger, pointed at something, is the quick way: it is "chosen" (an experience may act on it)
          if (LAB.pressed(h, 0) && G.opts.onPick) G.opts.onPick(far, h);
        }
      }
      // things flying to a hand
      for (const it of items) {
        if (it.mode !== 'pull') continue;
        const h = it.hand; it.pullT += dt;
        _p.copy(h.pp);
        const pos = it.obj.position;
        // a homing arc: aim afresh at the hand every frame, so a hand that moves is still caught
        const rem = Math.max(0.12, pullT - it.pullT);
        it.v.set((_p.x - pos.x) / rem, (_p.y - pos.y) / rem + 0.5 * gAcc * rem, (_p.z - pos.z) / rem);
        it.vy = (it.vy == null ? it.v.y : it.vy);
        it.v.y -= gAcc * dt;
        pos.addScaledVector(it.v, dt);
        it.obj.rotation.x += dt * 6; it.obj.rotation.y += dt * 9;
        if (pos.distanceTo(_p) < 0.2 && LAB.down(h, 1)) { take(it, h, true); continue; }
        if (it.pullT > pullT + 0.5 || !LAB.down(h, 1) && pos.distanceTo(_p) < 0.35) {
          // missed the catch: it keeps flying and its experience takes over
          it.mode = 'free'; it.hand = null; if (G.opts.onRelease) G.opts.onRelease(it, null, it.v.clone());
        }
      }
    };
    function pull(it, h) {
      it.mode = 'pull'; it.hand = h; it.pullT = 0; it.v = it.v || new T.Vector3();
      if (it.obj.parent !== scene) scene.attach(it.obj);
      LAB.haptic(h, 0.8, 60); LAB.sfx('pull');
      if (G.opts.onPull) G.opts.onPull(it, h);
    }
    G.dropAll = function () { for (const h of hands) if (h.held && items.includes(h.held)) G.release(h); for (const h of hands) { h.locked = null; h.hover = null; h.beam.visible = h.dot.visible = false; } };
    return G;
  };

  /* simple physics for a thrown thing: gravity, bounces off a floor, round-topped tables, and a round
     wall. Returns true while it is still moving. world: { floor, wall, tables: [{x,z,r,y}] } */
  LAB.fly = function (it, dt, world) {
    const p = it.obj.position, v = it.v, r = it.r || 0.05;
    const n = 4, h = dt / n;
    for (let s = 0; s < n; s++) {
      const py = p.y;
      v.y -= 9.81 * h; p.addScaledVector(v, h);
      if (it.spin) { it.obj.rotation.x += it.spin.x * h; it.obj.rotation.y += it.spin.y * h; it.obj.rotation.z += it.spin.z * h; }
      if (it.onStep && it.onStep(it, py) === false) return false;
      for (const t of world.tables || []) {
        const dx = p.x - t.x, dz = p.z - t.z, top = t.y + r;
        if (dx * dx + dz * dz < t.r * t.r && py >= top - 0.03 && p.y < top && v.y < 0) {
          p.y = top; v.y = -v.y * 0.3; v.x *= 0.6; v.z *= 0.6; if (it.spin) it.spin.multiplyScalar(0.5);
          if (Math.abs(v.y) > 0.6) LAB.sfx('knock');
          if (Math.abs(v.y) < 0.4 && Math.hypot(v.x, v.z) < 0.35) { v.set(0, 0, 0); it.on = t; return false; }
        }
      }
      if (world.wall) { const d = Math.hypot(p.x, p.z), lim = world.wall - r; if (d > lim) { const nx = p.x / d, nz = p.z / d, vn = v.x * nx + v.z * nz; p.x = nx * lim; p.z = nz * lim; if (vn > 0) { v.x -= 1.6 * vn * nx; v.z -= 1.6 * vn * nz; if (vn > 1) LAB.sfx('knock'); } } }
      const fl = (world.floor || 0) + r;
      if (p.y < fl) {
        p.y = fl; if (v.y < 0) { if (v.y < -1.5) LAB.sfx('knock'); v.y = -v.y * 0.35; }
        v.x *= 0.92; v.z *= 0.92; if (it.spin) it.spin.multiplyScalar(0.9);
        if (Math.abs(v.y) < 0.3) v.y = 0;
        if (v.y === 0 && Math.hypot(v.x, v.z) < 0.08) { v.set(0, 0, 0); it.on = null; return false; }
      }
    }
    return true;
  };

  // ═══ looking around on a flat screen: drag (finger or mouse), or the arrow keys ═══
  const look = (LAB.look = { yaw: 0, pitch: -0.12, on: true, drag: null, moved: 0 });
  canvas.addEventListener('pointerdown', (e) => { look.drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; look.moved = 0; });
  addEventListener('pointermove', (e) => {
    const d = look.drag; if (!d || d.id !== e.pointerId || renderer.xr.isPresenting || !look.on) return;
    const k = e.pointerType === 'mouse' ? 0.005 : 0.007;
    look.yawTo = null;
    look.yaw -= (e.clientX - d.x) * k; look.pitch = clamp(look.pitch - (e.clientY - d.y) * k, -1.3, 1.2);
    look.moved += Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y); d.x = e.clientX; d.y = e.clientY;
  });
  addEventListener('pointerup', () => { look.drag = null; });
  addEventListener('pointercancel', () => { look.drag = null; });
  const held = new Set();
  addEventListener('keydown', (e) => held.add(e.code)); addEventListener('keyup', (e) => held.delete(e.code));
  LAB.flatCamera = function (cam, dt, x, y, z) {
    if (!look.on) return;
    const picks = LAB.cur && LAB.cur.picks;   // there, ← → choose a thing (LAB.pick) rather than turn
    if (!picks) { if (held.has('ArrowLeft')) look.yaw += dt * 1.6; if (held.has('ArrowRight')) look.yaw -= dt * 1.6; }
    if (look.yawTo != null) {   // turning to face what the controller picked
      let d = look.yawTo - look.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      look.yaw += d * Math.min(1, dt * 7); look.pitch += (look.pitchTo - look.pitch) * Math.min(1, dt * 7);
      if (Math.abs(d) < 0.002 && Math.abs(look.pitchTo - look.pitch) < 0.002) look.yawTo = null;
    }
    if (held.has('ArrowUp')) look.pitch = clamp(look.pitch + dt * 1.2, -1.3, 1.2); if (held.has('ArrowDown')) look.pitch = clamp(look.pitch - dt * 1.2, -1.3, 1.2);
    cam.position.set(x, y, z); cam.rotation.set(look.pitch, look.yaw, 0);
  };
  /* a tap on a flat screen (not a drag): what it hit, among a list of objects */
  const ray = new T.Raycaster(), _m = new T.Vector2();
  LAB.tapHit = function (e, cam, objs) {
    const r = canvas.getBoundingClientRect();
    _m.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(_m, cam);
    const hits = ray.intersectObjects(objs, true);
    return hits.length ? hits[0] : null;
  };

  // ═══ the experiences ══════════════════════════════════════════════════
  LAB.exps = {};
  LAB.cur = null;
  LAB.add = function (exp) { LAB.exps[exp.id] = exp; if (exp.camera) { exp.camera.aspect = innerWidth / innerHeight; exp.camera.updateProjectionMatrix(); } };

  // the fade: a black sphere round the eyes
  const fade = new T.Mesh(new T.SphereGeometry(0.4, 16, 12), new T.MeshBasicMaterial({ color: 0x05040a, side: T.BackSide, transparent: true, opacity: 1, depthTest: false, depthWrite: false }));
  fade.renderOrder = 9999; fade.frustumCulled = false;
  let fadeK = 1, fadeTo = 0, busy = false;
  function mount(exp) {
    const cam = exp.camera || camera, r = exp.rig || rig;
    cam.add(fade);
    for (const h of hands) { r.add(h.grip); r.add(h.ray); h.held = null; h.locked = null; h.hover = null; }
    if (!exp.rig && rig.parent !== exp.scene) exp.scene.add(rig);
  }

  /* a promise for the next turn of the loop. In a headset the window's own requestAnimationFrame stands still, so anything that
     builds a world in slices waits on this one */
  let ticks = [];
  LAB.nextFrame = () => new Promise((r) => ticks.push(r));
  function tick() { if (!ticks.length) return; const L = ticks; ticks = []; for (const r of L) r(); }

  /* a flat screen: where the arcade's large key is; null when it is not there, and in the headset. And how high its upper edge lies d metres before the eye: what floats there keeps above it */
  LAB.bigKey = () => { const k = $('labVR'), r = k && k.getBoundingClientRect(); return r && r.height && !LAB.presenting() ? r : null; };
  LAB.overKey = (d) => { const r = LAB.bigKey(), half = innerHeight / 2; return r ? (half - r.top) / half * d * Math.tan(camera.fov * Math.PI / 360) : -9; };

  /* THE WAITING ROOM between two places: black, and the outline of a cartridge that fills. The headset keeps getting pictures while
     the next place is fetched and built, so the world never freezes on your eyes. */
  const wait = LAB.panel(0.24, 0.24, 256), limbo = { id: 'limbo', scene: new T.Scene(), t: 0, enter() {}, exit() {},
    frame(dt) {
      limbo.t += dt; wait.mesh.material.opacity = clamp((limbo.t - 0.35) * 2, 0, 1) * (0.75 + 0.25 * Math.sin(limbo.t * 4)); wait.mesh.visible = limbo.t > 0.35;
      if (!limbo.set) { limbo.set = true; const p = camera.getWorldPosition(new T.Vector3()), d = camera.getWorldDirection(new T.Vector3()); d.y = 0; d.normalize(); wait.mesh.position.copy(p).addScaledVector(d, 1.5); wait.mesh.lookAt(p); limbo.y = p.y; }
      wait.mesh.position.y = limbo.y + Math.max(-0.1, LAB.overKey(1.5) + 0.15);
    } };
  limbo.scene.add(wait.mesh);
  wait.draw((c, w) => { const k = w / 40; c.strokeStyle = '#fff'; c.lineWidth = 3 * k; c.lineJoin = 'miter'; c.beginPath(); [[6, 3], [27, 3], [27, 8], [34, 8], [34, 37], [6, 37]].forEach(([x, y], i) => (i ? c.lineTo(x * k, y * k) : c.moveTo(x * k, y * k))); c.closePath(); c.stroke(); });

  /* LAB.go(id): the eyes close, the place left tidies up, the next one is made ready, one picture of it is drawn behind closed eyes
     (every shader and every texture is then on the graphics card), and the eyes open.
       exp.prepare()  may return a promise: fetch, decode, build. Called every time, before enter()
       exp.enter()    may return a promise too: the eyes stay closed until it is kept, and frame() already runs */
  LAB.go = function (id, now) {
    const next = LAB.exps[id]; if (!next || busy) return Promise.resolve(false);
    busy = true; if (LAB.menu) LAB.menu.close(true);
    return travel(next, now).catch((e) => { console.error(e); LAB.lastError = String(e && e.stack || e); }).then(() => { busy = false; fadeTo = 0; return true; });
  };
  // the two keys on a game's own page: back to the arcade, and into the headset again. Whoever took it off inside a game had no way back in but through the arcade
  const keys = () => { const off = !LAB.cur || LAB.cur === limbo || LAB.cur.id === 'hub' || renderer.xr.isPresenting; for (const id of ['backBtn', 'hereVR']) { const k = $(id); if (k) k.classList.toggle('hidden', off); } viewUp(); };
  // the on-screen controller (js/padlink.js) stands above what lies in its corner: the nine cartridges, or the way back
  const viewUp = () => { const hub = !LAB.cur || LAB.cur === limbo || LAB.cur.id === 'hub'; let top = innerHeight; for (const id of hub ? ['shelf'] : ['backBtn', 'hereVR']) { const r = $(id) && $(id).getBoundingClientRect(); if (r && r.height) top = Math.min(top, r.top); } document.documentElement.style.setProperty('--pv-up', Math.max(0, Math.round(innerHeight - top)) + 'px'); }; addEventListener('resize', () => setTimeout(viewUp, 60));
  /* VR WITHOUT A HEADSET (js/vr-window.js; Odaroo, 2026-12-29: "If there's no headset, that's perfectly fine"). The arcade itself stands round the player, seen through the screen. Its three small games are three-
     dimensional on their page already, and made for fingers, mouse and keys there: the window steps aside for them, a phone that is turned still looks round, and the arcade opens in the window again */
  const screen = (LAB.screen = { on: false, aside: false, end: null,
    flat: () => !!(window.VRWINDOW && VRWINDOW.on),
    leave(next) { if (!screen.flat()) return; screen.on = screen.aside = true; document.body.classList.add('onscreen'); VRWINDOW.aside(); screen.aside = false; screen.end = VRWINDOW.tilt((y, p) => { const c = LAB.cur; if (c && c.tilt) c.tilt(y, p); else if (look.on) { look.yaw += y; look.pitch = clamp(look.pitch + p, -1.3, 1.2); } }); },
    back() { if (screen.end) screen.end(); screen.end = null; document.body.classList.remove('onscreen'); LAB.enterVR(); },
    off() { if (screen.aside) return; screen.on = false; document.body.classList.remove('onscreen'); if (screen.end) screen.end(); screen.end = null; } });
  async function travel(next, now) {
    const prev = LAB.cur === limbo ? null : LAB.cur;
    if (prev && !now) { fadeTo = 1; while (fadeK < 0.99) await LAB.nextFrame(); }
    fadeK = fadeTo = 1;
    if (prev) { try { prev.exit(next.id); } catch (e) { console.error(e); LAB.lastError = String(e && e.stack || e); } if (prev.ui) $(prev.ui).classList.add('hidden'); document.body.classList.remove('playing'); }      // 'playing' hides the keys: left standing by a run that was left in the headset, it took the way back from the next game's page
    if (pick.cur && pick.cur.focus) pick.cur.focus(false);
    pick.cur = null; pick.on = false; look.yawTo = null; if (next.id !== 'hub') screen.leave(next); else if (screen.on && !presenting()) screen.back();
    if (next.prepare) {
      LAB.cur = limbo; mount(limbo); limbo.t = 0; limbo.set = false; fadeK = fadeTo = 0; if (!presenting()) rig.position.set(0, 0, 0);
      try { await next.prepare(); } catch (e) { console.error(e); LAB.lastError = String(e && e.stack || e); }
      fadeK = fadeTo = 1;
    }
    LAB.cur = next; mount(next); if (pace.step) pace.tell(next); if (window.VRPASS) VRPASS.loud(next.loud || 0);
    if (next.ui) $(next.ui).classList.remove('hidden');
    document.body.dataset.exp = next.id;
    keys();
    look.on = !next.ownLook; look.yaw = 0; look.pitch = next.pitch0 != null ? next.pitch0 : -0.12;
    resize();
    try { const p = next.enter(prev ? prev.id : null); if (p && p.then) await p; } catch (e) { console.error(e); LAB.lastError = String(e && e.stack || e); }
    await warm(next);
  }
  let aglow = 0; const glow = new T.Group();      // the beam and the dot are drawn along for a few pictures in the dark, or the first time somebody points would build them
  LAB.blink = () => { fadeK = 1.4; };      // dark at once for a few pictures, and open again within half a second: for whatever moves the player without their own legs
  // one picture with nothing left out, behind closed eyes: what is behind you is on the graphics card too when you turn round
  async function warm(exp) {
    aglow = 4; try { renderer.compile(exp.scene, exp.camera || camera); } catch (e) { console.error(e); }      // also what is hidden now and shown later on: a part of the harbour was built in the middle of a run
    const L = []; exp.scene.traverse((o) => { if (o.frustumCulled && o.isMesh) { L.push(o); o.frustumCulled = false; } });
    await LAB.nextFrame(); await LAB.nextFrame();
    for (const o of L) o.frustumCulled = true;
  }
  const presenting = () => renderer.xr.isPresenting;
  LAB.back = () => { const c = LAB.cur; if (!c) return; if (c.id === 'hub') { if (c.back) c.back(); return; } LAB.sfx('back'); LAB.go('hub'); };      // in the arcade itself: the cartridge you hold goes back to its place
  $('backBtn').addEventListener('click', (e) => { e.stopPropagation(); LAB.back(); });
  for (const k of document.querySelectorAll('.hereVR')) k.addEventListener('click', (e) => { e.stopPropagation(); LAB.enterVR(); });
  // ⭐ 2026-10-29 — Escape is back too: it is what a Steam controller's B sends in Steam's desktop layout.
  // (Moonrun keeps Escape for its own pause; Backspace still leaves it.)
  addEventListener('keydown', (e) => {
    if (!LAB.cur || LAB.cur.ownKeys) return;
    if (e.code === 'Backspace' || (e.code === 'Escape' && LAB.cur.picks)) LAB.back();
  });

  /* ═══ A CONTROLLER (OR THE ARROW KEYS) ON A FLAT SCREEN — 2026-10-29 ══════════════════════════
     Odaroo: "make sure that other controls work for every game, especially VR Labs". The Lab, the toss
     and the range were pointer-only off a headset: nothing could be chosen without a mouse or a finger.
     An experience lists what can be chosen as exp.picks() → [{obj, act(), focus?(on)}]; ← → (d-pad,
     stick, arrow keys) walk that list and the camera turns to face the choice, A / Enter does it,
     B / Escape goes back to the Lab, START runs exp.start() if it has one. A gold ring marks the choice.
     Controllers come in through padlink.js (PADLINK events), so any controller, mapped or not. */
  const pick = (LAB.pick = { cur: null, on: false });
  const pickRing = new T.Mesh(new T.TorusGeometry(1, 0.08, 8, 32), new T.MeshBasicMaterial({ color: 0xffd84d, transparent: true, opacity: 0.95, depthTest: false }));
  pickRing.renderOrder = 9000; pickRing.visible = false;
  const pickable = () => LAB.cur && LAB.cur.picks && !renderer.xr.isPresenting && !busy;
  function pickList() { try { return pickable() ? LAB.cur.picks() : []; } catch (e) { return []; } }
  function pickFocus(t) {
    if (pick.cur && pick.cur !== t && pick.cur.focus) pick.cur.focus(false);
    pick.cur = t; pick.on = !!t;
    if (!t) return;
    if (t.focus) t.focus(true);
    const cam = LAB.cur.camera || camera, c = cam.getWorldPosition(new T.Vector3()), p = t.obj.getWorldPosition(new T.Vector3());
    look.yawTo = Math.atan2(-(p.x - c.x), -(p.z - c.z));
    look.pitchTo = clamp(Math.atan2(p.y - c.y, Math.hypot(p.x - c.x, p.z - c.z)), -1.1, 0.9);
  }
  LAB.pickMove = function (d) {
    const L = pickList(); if (!L.length) return;
    let i = pick.cur ? L.findIndex((t) => t.obj === pick.cur.obj) : -1;
    i = i < 0 ? (d > 0 ? 0 : L.length - 1) : (i + d + L.length) % L.length;
    pickFocus(L[i]); LAB.sfx('tick');
  };
  LAB.pickAct = function () {
    if (!pick.on && LAB.xrOK && LAB.cur && LAB.cur.id === 'hub') return LAB.enterVR();      // nothing chosen: the first press goes in
    const L = pickList(); if (!L.length) return;
    const t = (pick.cur && L.find((x) => x.obj === pick.cur.obj)) || null;
    if (!t) { LAB.pickMove(1); return; }   // nothing chosen yet: the first press chooses
    LAB.audioWake(); t.act();
    setTimeout(() => { const L2 = pickList(); if (!L2.some((x) => x.obj === t.obj)) { pickFocus(null); if (L2.length) LAB.pickMove(1); } }, 80);
  };
  function pickFrame() {
    const ok = pickable() && pick.on && pick.cur;
    if (!ok) { pickRing.visible = false; return; }
    const sc = LAB.cur.scene; if (pickRing.parent !== sc) sc.add(pickRing);
    const p = pick.cur.obj.getWorldPosition(new T.Vector3()), cam = LAB.cur.camera || camera;
    const r = (pick.cur.r || 0.16); pickRing.scale.setScalar(r * (1 + Math.sin(performance.now() / 160) * 0.08));
    pickRing.position.copy(p); pickRing.quaternion.copy(cam.getWorldQuaternion(new T.Quaternion())); pickRing.visible = true;
  }
  LAB.pickFrame = pickFrame;
  addEventListener('keydown', (e) => {
    if (!pickable() || S.on || e.repeat || (e.target && e.target.closest && e.target.closest('a, button') && !/^Arrow/.test(e.code))) return;
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { LAB.pickMove(e.code === 'ArrowLeft' ? -1 : 1); e.preventDefault(); }
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') { LAB.pickAct(); e.preventDefault(); }
  });
  if (window.PADLINK) PADLINK.on('press', (k) => {
    if (S.on) { S.press(k); return; } if (k === 'START' && LAB.cur && LAB.cur.id === 'hub' && !presenting()) { S.open(); return; }
    if (!pickable()) return;
    if (k === 'left' || k === 'right') LAB.pickMove(k === 'left' ? -1 : 1);
    else if (k === 'up' || k === 'down') { look.yawTo = null; look.pitch = clamp(look.pitch + (k === 'up' ? 0.18 : -0.18), -1.3, 1.2); }
    else if (k === 'A') LAB.pickAct();
    else if (k === 'B') LAB.back();
    else if (k === 'START' && LAB.cur.start) { LAB.audioWake(); LAB.cur.start(); }
  });

  /* ═══ SETTINGS OF THE PAGE — 2026-12-29: the on-screen controller and the rumble (rows of js/padlink.js), one card for the arcade and its three games. A controller walks it as well. ═══ */
  const card = $('labSet'), S = (LAB.settings = { on: false, till: 0, busy: () => S.on || performance.now() < S.till,
    open() { if (S.on || !card || !window.PADLINK || presenting()) return; S.on = true; card.hidden = false; S.sync = PADLINK.panel($('labSetRows'), { tone: '#ff4d92', ink: '#05040a', done: () => LAB.sfx('tick') }); S.move(0); LAB.sfx('press'); },
    close() { if (!S.on) return; S.on = false; S.till = performance.now() + 250; card.hidden = true; if (document.activeElement) document.activeElement.blur(); LAB.sfx('back'); },
    list: () => [...card.querySelectorAll('input, button')].filter((e) => e.offsetParent),
    move(d) { const L = S.list(), i = L.indexOf(document.activeElement); const t = L[i < 0 ? 0 : LAB.clamp(i + d, 0, L.length - 1)]; if (t) t.focus({ preventScroll: false }); },
    side(d) { const a = document.activeElement; if (a && a.type === 'range') { a.value = +a.value + d * 5; a.dispatchEvent(new Event('input', { bubbles: true })); } else S.move(d); },
    press(k) { if (k === 'up' || k === 'down') S.move(k === 'up' ? -1 : 1); else if (k === 'left' || k === 'right') S.side(k === 'left' ? -1 : 1); else if (k === 'A') { const a = document.activeElement; if (a && card.contains(a)) a.click(); else S.move(0); } else if (k === 'B' || k === 'START') S.close(); } });
  if (card) { $('labSetOk').addEventListener('click', S.close); card.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === card) S.close(); }); for (const t of ['pointerdown', 'wheel', 'touchstart']) card.addEventListener(t, (e) => e.stopPropagation(), { passive: true }); addEventListener('keydown', (e) => { if (S.on && e.code === 'Escape') { e.stopImmediatePropagation(); S.close(); } }, true); }
  /* the controller in your hands shakes with what happens on the flat screen (in a headset its own two do, LAB.haptic) */
  LAB.rumble = (what) => { if (!presenting() && window.PADLINK && PADLINK.rumble) PADLINK.rumble.feel(what); };

  // the way home from anywhere, in a headset: the wrist button, or the left stick held down
  const _t = new T.Vector3(), _b = new T.Vector3();
  let stickHold = 0;
  function homeWays(dt) {
    if (!renderer.xr.isPresenting || !LAB.cur) return;
    const L = LAB.hand('left'), R = LAB.hand('right');
    const away = LAB.cur.id !== 'hub';
    if (L && L.wrist) {
      const on = away || L.bare; L.wrist.g.visible = on;
      if (on && R) {
        const tip = LAB.fingertip(R, _t); L.wrist.cap.getWorldPosition(_b);
        const d = tip ? tip.distanceTo(_b) : 9;
        if (d < 0.09) R.near = Math.max(R.near || 0, 1 - d / 0.09); L.wrist.cap.position.y = LAB.damp(L.wrist.cap.position.y, d < 0.025 ? L.wrist.down : L.wrist.up, 30, dt); LAB.light.on(L.wrist.amb, _b.x, _b.y, _b.z, 0.3);
        if (d < 0.022 && L.wrist.armed && !R.held && !L.held && R.vel.lengthSq() < 1.2) {      // a free, calm hand: a thing handed from left to right comes this near too
          L.wrist.armed = false; LAB.haptic(R, 0.7, 40); LAB.haptic(L, 0.5, 40); LAB.sfx('press'); if (L.bare && LAB.menu) LAB.menu.toggle(); else LAB.back(); }
        if (d > 0.05) L.wrist.armed = true;
      }
    }
    if (away && L && L.buttons[3] && Math.hypot(L.axes[0], L.axes[1]) < 0.35) { stickHold += dt;      // only while the stick stands in the middle: whoever runs pushes it, and often presses it in without meaning to
      if (stickHold > 1) { stickHold = -9; LAB.back(); } } else stickHold = 0;
  }

  // ═══ VR on and off ════════════════════════════════════════════════════
  LAB.xrOK = false;
  LAB.headset = !!(window.VRPASS && VRPASS.headset && VRPASS.headset(() => { LAB.headset = true; }));      // a headset's own browser (the rule is in vr-pass.js)
  /* what only a headset needs is fetched only for one: the page names those files in LAB_VR. They come one after the other, once, as soon as there is a headset */
  let kit = null; LAB.vrKit = () => kit || (kit = (window.LAB_VR || []).reduce((p, src) => p.then(() => new Promise((r) => { const s = document.createElement('script'); s.onload = s.onerror = r; s.src = src; document.head.appendChild(s); })), Promise.resolve()));
  let starting = false;
  LAB.enterVR = async function () {
    if (renderer.xr.isPresenting || starting || !navigator.xr) return;
    starting = true; LAB.audioWake(); LAB.vrKit();
    try {
      const s = await (window.XRG || navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] })); window.XRG = null; if (window.VRPASS) VRPASS.mine(s, LAB.pass);
      try { renderer.xr.setFramebufferScaleFactor(0.95); } catch (e) { /* the browser's own */ }
      const F = s.enabledFeatures, low = F && F.length && ![...F].includes('local-floor'); foot.low = low ? 1.6 : 0; renderer.xr.setReferenceSpaceType(low ? 'local' : 'local-floor');      // a headset that does not know where the floor is
      await renderer.xr.setSession(s);
      foot.begin(renderer.xr.getReferenceSpace(), s); s.addEventListener('end', onEnd); s.addEventListener('visibilitychange', () => { foot.seen(s.visibilityState); sleep(s.visibilityState !== 'visible'); }); try { renderer.xr.setFoveation(1); } catch (e) { /* not on this device */ } pace.begin(s);
      document.body.classList.add('invr'); aglow = 4;
      if (screen.flat() && LAB.cur && LAB.cur !== limbo && LAB.cur.id !== 'hub') { screen.leave(LAB.cur); starting = false; return; }      // begun on a small game's own page: full screen, and the phone looks round
      keys();
      if (LAB.cur && LAB.cur.enterVR) LAB.cur.enterVR();
    } catch (e) { console.warn('VR', e); LAB.say('This browser would not start VR: ' + (e && e.message || e)); }
    starting = false;
  };
  /* THE FLOOR COMES TO THE PLAYER. What a headset calls its middle and its front can be a step away, or behind the player's back: on a PC it
     is wherever its reset key was last pressed, and that may have been another day. So before the first picture of a visit the floor is moved
     and turned under them, and whatever a place wants to show is in front.
     Often the headset still lies on the table then, because Enter VR was pressed on the PC. There it is low, or as still as no head ever is.
     Once it was seen like that, the next calm spot that is somewhere else sets the floor again, behind the dark; and because that may still be
     in somebody's hands, a step further within eight seconds sets it once more. A headset that was taken off and comes back within the first
     minute is asked once, at its first calm spot. Somebody who wears it from the start may look round as much as they like, the room stays:
     only sitting down or standing up moves it. The first press of anything ends all of this, unless the headset is still on its way to the
     head (whoever picks up a controller presses something). After that only the headset's own reset moves the floor. */
  const apart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const foot = (LAB.foot = { base: null, low: 0, todo: false, open: false, table: false, back: false, hands: false, gone: false, late: 0, age: 0, since: 0, calm: 0, still: 0, x: 0, y: 0, z: 0, a: 0, px: 0, py: 0, pz: 0, pa: 0, rx: 0, rz: 0, was: new Float32Array(9), moved: 0, n: 99,      // n: pictures since the floor was moved; a place that lifts a seated player does it at once in the first few, behind the dark
    begin(space, s) { foot.base = space; foot.todo = foot.open = !!space; foot.gone = foot.back = !!s && s.visibilityState === 'hidden'; foot.table = foot.hands = false; foot.late = foot.age = foot.since = foot.calm = foot.still = 0; if (space && space.addEventListener) space.addEventListener('reset', () => { if (foot.base === space) { foot.todo = true; foot.back = false; } }); },
    seen(v) { if (v === 'hidden') foot.gone = true; else if (v === 'visible' && foot.gone) { foot.gone = false; if (foot.base && foot.age < 60) { foot.back = true; foot.calm = foot.still = 0; } } },
    look(p, dt) {       // where the head is over the headset's own floor, which way it looks, and for how long it has not stirred by a millimetre or a tenth of a degree; true = upright, as on a head
      const m = p.transform.matrix, o = p.transform.position, w = foot.was, up = Math.abs(m[9]) > 0.9 ? (m[9] > 0 ? 1 : -1) : 0, fx = up ? m[4] * up : -m[8], fz = up ? m[6] * up : -m[10];
      foot.nx = o.x; foot.ny = o.y; foot.nz = o.z; foot.na = Math.atan2(-fx, -fz);
      if (Math.hypot(m[12] - w[0], m[13] - w[1], m[14] - w[2]) > 0.001 || Math.hypot(m[8] - w[3], m[9] - w[4], m[10] - w[5]) > 0.00175 || Math.hypot(m[4] - w[6], m[5] - w[7], m[6] - w[8]) > 0.00175) { for (let i = 0; i < 3; i++) { w[i] = m[12 + i]; w[3 + i] = m[8 + i]; w[6 + i] = m[4 + i]; } foot.still = 0; } else foot.still += dt;
      return m[5] > 0.8;
    },
    place() {
      foot.todo = false; foot.moved++; foot.calm = foot.since = foot.n = 0; foot.px = foot.nx; foot.py = foot.ny; foot.pz = foot.nz; foot.pa = foot.na;
      try { renderer.xr.setReferenceSpace(foot.base.getOffsetReferenceSpace(new XRRigidTransform({ x: foot.nx, y: -foot.low, z: foot.nz }, { x: 0, y: Math.sin(foot.na / 2), z: 0, w: Math.cos(foot.na / 2) }))); } catch (e) { /* then the headset's own middle has to do */ }
      fadeK = 1;
    },
    plays() {           // a button, a pinch, a stick; or somebody who runs with their arms and is a good way off already
      const at = (LAB.cur && LAB.cur.rig || rig).position; if (foot.since < 1) { foot.rx = at.x; foot.rz = at.z; } else if (Math.hypot(at.x - foot.rx, at.z - foot.rz) > 1.5) return true;      // Moonrun moves a rig of its own
      for (const h of hands) { if (!h.src) continue; if (Math.hypot(h.axes[0], h.axes[1]) > 0.6) return true; for (let i = 0; i < h.buttons.length; i++) if (h.buttons[i] && !h.prev[i]) return true; } return false;
    },
    frame(dt) {         // true = this picture still shows the old floor, so it stays dark
      foot.n++; if (!foot.base) return false; foot.age += dt; if (!foot.todo && !foot.open && !foot.back) return false; foot.since += dt;
      const f = renderer.xr.getFrame && renderer.xr.getFrame(), p = f && f.getViewerPose(foot.base); if (!p) return foot.todo && (foot.late += dt) < 2;
      const upright = foot.look(p, dt), low = !foot.low && foot.ny < 0.95; if (foot.todo) { foot.table = low; foot.place(); return true; }
      if (!upright || Math.hypot(foot.nx - foot.x, foot.ny - foot.y, foot.nz - foot.z) > 0.06 || apart(foot.na, foot.a) > 0.3) { foot.calm = 0; foot.x = foot.nx; foot.y = foot.ny; foot.z = foot.nz; foot.a = foot.na; } else foot.calm += dt;
      if (foot.still >= 1) { foot.table = true; foot.calm = 0; } if (low) foot.table = true; const calm = foot.calm >= 0.6 && foot.still < 0.3, played = foot.plays();      // calm: at one spot, and alive
      if (calm) {
        const fresh = foot.table || foot.back, loose = fresh || (foot.hands && foot.since < 8), high = Math.abs(foot.ny - foot.py), aside = Math.hypot(foot.nx - foot.px, foot.nz - foot.pz);
        if (high > (loose ? 0.15 : 0.35) || (loose && aside > 0.25) || (fresh && apart(foot.na, foot.pa) > 0.7)) { foot.hands = fresh && (!!foot.low || foot.ny < 1.45); foot.table = low; foot.back = false; foot.place(); return true; }      // nobody holds a headset in their hands at the height of standing eyes: there it is on a head, and the first press counts
        foot.back = false; if (foot.calm > 3 && !low) foot.table = false;      // it was on a head all the time
      }
      if (played && (calm || !foot.table) && foot.since > (foot.hands ? 2.5 : 0)) foot.open = foot.table = false;
      return false;
    } });
  /* KEEPING UP. A headset that shows a picture late makes people ill, so the pictures are counted, ninety at a time. Two bad counts in a
     row: the place leaves out some of its small things (exp.detail(1…3)), then the picture gets a little coarser. After half a good
     minute one step comes back, and a step that had to be taken twice is not tried again. */
  const STEPS = [[0, 1], [1, 1], [2, 0.92], [3, 0.85], [3, 0.75]], pace = (LAB.pace = { step: 0, rate: 72, n: 0, late: 0, bad: 0, good: 0, floor: 0, tried: 0, hush: 0, ses: null, scale: 1,
    begin(s) { pace.ses = s; pace.step = pace.floor = pace.bad = pace.good = pace.n = pace.late = 0; pace.scale = 1; pace.hush = performance.now() + 3000; try { const l = s.supportedFrameRates; if (l && l.length && s.updateTargetFrameRate) { let b = l[0]; for (const r of l) if (Math.abs(r - 72) < Math.abs(b - 72)) b = r; pace.rate = b; const p = s.updateTargetFrameRate(b); if (p && p.catch) p.catch(() => {}); } } catch (e) { /* the headset's own rate */ } },
    end() { pace.ses = null; if (pace.step) { pace.step = 0; pace.tell(LAB.cur); } },
    tell(exp) { if (exp && exp.detail) { try { exp.detail(STEPS[pace.step][0]); } catch (e) { console.error(e); LAB.lastError = String(e && e.stack || e); } } },
    set(n) { pace.step = clamp(n | 0, 0, STEPS.length - 1); pace.bad = pace.good = pace.n = pace.late = 0; pace.hush = performance.now() + 1500; pace.tell(LAB.cur); },
    frame(ms, now) {
      const s = pace.ses; if (!s) return; if (busy || ms > 400 || s.visibilityState !== 'visible') { pace.n = pace.late = 0; pace.hush = now + 2000; return; } const k = STEPS[pace.step][1]; if (k !== pace.scale) { const f = renderer.xr.getFrame && renderer.xr.getFrame(), rs = renderer.xr.getReferenceSpace(), p = f && rs && f.getViewerPose(rs); if (p) { pace.scale = k; for (const v of p.views) if (v.requestViewportScale) try { v.requestViewportScale(k); } catch (e) { /* not on this device */ } } }
      if (now < pace.hush) return; pace.n++; if (ms > 1500 / (s.frameRate || pace.rate)) pace.late++; if (pace.n < 90) return; const q = pace.late / pace.n; pace.n = pace.late = 0; if (q > 0.1) { pace.bad++; pace.good = 0; } else { pace.bad = 0; pace.good = q < 0.02 ? pace.good + 1 : 0; }
      if (pace.bad >= 2 && pace.step < STEPS.length - 1) { if (pace.tried && now - pace.tried < 40000) pace.floor = pace.step + 1; pace.set(pace.step + 1); } else if (pace.good >= 24 && pace.step > pace.floor) { pace.tried = now; pace.set(pace.step - 1); }
    } });
  /* NOBODY IS LOOKING: the headset's own menu is open, the headset lies on the table, another tab is in front. Everything stands still and
     is silent until somebody is back. A place hears of it through exp.sleep(on), or else through its own pause(on) */
  LAB.asleep = false; let slept = null;
  function sleep(on) {
    if (LAB.asleep === on) return; LAB.asleep = on; if (ac) { const p = on ? ac.suspend() : ac.resume(); if (p && p.catch) p.catch(() => {}); }
    const x = on ? (slept = LAB.cur) : slept === LAB.cur ? slept : null; if (!x) return;
    try { if (x.sleep) x.sleep(on); if (x.pause && !(LAB.menu && LAB.menu.isOpen)) x.pause(on); } catch (e) { console.error(e); LAB.lastError = String(e && e.stack || e); }
  }
  document.addEventListener('visibilitychange', () => { if (!renderer.xr.isPresenting) sleep(document.hidden); });
  function onEnd() {
    sleep(document.hidden); screen.off();
    document.body.classList.remove('invr'); for (const G of grabs) G.dropAll(); if (LAB.menu) LAB.menu.close(true); pace.end(); foot.base = null;
    for (const h of hands) { h.held = null; h.locked = null; }
    if (LAB.cur) { keys(); if (LAB.cur.exitVR) LAB.cur.exitVR(); }
    resize();
  }
  LAB.exitVR = () => { const s = renderer.xr.getSession(); if (s) s.end(); };
  /* to a game's own page and back without taking VR off (js/vr-pass.js): what it has to know of us. A place hears again() when the player comes back to it,
     or when the way was not open */
  LAB.canPass = (url) => !!(window.VRPASS && VRPASS.to(url));
  LAB.pass = { renderer, loop: frame, font: LAB.font, again() { const c = LAB.cur; if (c && c.again) c.again(); }, take(s) { LAB.pass.again(); window.XRG = Promise.resolve(s); return LAB.enterVR(); } };
  LAB.say = function (t) { const el = $('note'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(LAB.say._t); LAB.say._t = setTimeout(() => el.classList.remove('on'), 4200); };
  if (navigator.xr && navigator.xr.isSessionSupported) {
    const ask = () => navigator.xr.isSessionSupported('immersive-vr').then((ok) => { const news = !LAB.xrKnown || ok !== LAB.xrOK; LAB.xrOK = ok; LAB.xrKnown = true; const none = !!(window.VRWINDOW && VRWINDOW.here()); document.body.classList.toggle('xrok', ok); document.body.classList.toggle('noset', none); if (ok && !none) LAB.vrKit(); if (news && LAB.onXR) LAB.onXR(ok); }).catch(() => {});
    ask(); if (navigator.xr.addEventListener) navigator.xr.addEventListener('devicechange', ask); addEventListener('focus', () => { if (!LAB.xrOK) ask(); });      // a headset that is plugged in, or woken, after the page was opened
  }

  // ═══ the loop ═════════════════════════════════════════════════════════
  LAB.info = { calls: 0, tris: 0 };                // what the last picture cost, for one eye
  // where your ears are: every sound with a place in the world (a PannerNode, HRTF) is heard from here
  const _ep = new T.Vector3(), _ef = new T.Vector3(), _eu = new T.Vector3();
  function ears(cam) {
    const L = ac && ac.listener; if (!L) return; cam.getWorldPosition(_ep); const m = cam.matrixWorld.elements; _ef.set(-m[8], -m[9], -m[10]).normalize(); _eu.set(m[4], m[5], m[6]).normalize();
    if (L.positionX) { L.positionX.value = _ep.x; L.positionY.value = _ep.y; L.positionZ.value = _ep.z; L.forwardX.value = _ef.x; L.forwardY.value = _ef.y; L.forwardZ.value = _ef.z; L.upX.value = _eu.x; L.upY.value = _eu.y; L.upZ.value = _eu.z; }
    else { L.setPosition(_ep.x, _ep.y, _ep.z); L.setOrientation(_ef.x, _ef.y, _ef.z, _eu.x, _eu.y, _eu.z); }
  }
  let last = performance.now();
  function frame() {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); pace.frame(now - last, now); last = now;
    if (renderer.xr.isPresenting && foot.frame(dt)) { renderer.clear(); return; }
    tick();
    pollHands(dt);
    const exp = LAB.cur;
    if (exp) {
      if (LAB.menu) { try { LAB.menu.frame(dt); } catch (e) { console.error(e); LAB.lastError = String(e && e.stack || e); } } const still = LAB.menu && LAB.menu.isOpen && !exp.pause;      // a game without a pause of its own simply stands still
      try { exp.frame(still || LAB.asleep ? 1e-4 : dt, now / 1000); } catch (e) { console.error(e); LAB.lastError = String(e && e.stack || e); }
      pickFrame();
      homeWays(dt);
      fadeK = LAB.damp(fadeK, fadeTo, fadeTo ? 14 : 7, dt); if (Math.abs(fadeK - fadeTo) < 0.004) fadeK = fadeTo;
      fade.material.opacity = fadeK; fade.visible = fadeK > 0.003;
      ears(exp.camera || camera);
      if (aglow > 0 && !exp.draw) { if (!glow.children.length) for (const o of [hands[0].beam, hands[0].dot]) { const m = new T.Mesh(o.geometry, o.material); m.frustumCulled = false; m.scale.setScalar(0.001); glow.add(m); } if (--aglow) exp.scene.add(glow); else glow.removeFromParent(); }
      if (exp.draw) exp.draw();
      else { renderer.clear(); renderer.render(exp.scene, exp.camera || camera); }
      const eyes = renderer.xr.isPresenting ? 2 : 1; LAB.info.calls = renderer.info.render.calls / eyes; LAB.info.tris = renderer.info.render.triangles / eyes;
    }
    LAB.frames = (LAB.frames || 0) + 1;
  }
  LAB.start = function (id) { resize(); renderer.setAnimationLoop(frame); if (window.XRG) LAB.enterVR(); const p = LAB.go(id, true); if (window.VRPASS && VRPASS.inner) p.then(() => VRPASS.ready(LAB.pass)); return p; };      // XRG: a session the browser has handed over already (index.html, the first lines)
  LAB.debug = { hands, get fade() { return fadeK; }, get busy() { return busy; }, get stickHold() { return stickHold; }, frame };
})();
