/* ODAROO.CO IN VR — what is hidden here, and what answers when you touch it. Every world does something. Seven things are secrets, and seven small
   stars by the logo keep count (in this browser only):
     ooo      the three O of the logo, turned green                 rower    the one from the cover of Jamuary, rowing by: wave
     binky    asleep on the moon of Lunatide                        goggles  the planet that never takes its headset off
     whale    look up for a while, then call her                    throw    a cartridge thrown so hard that it comes back from the other side
     blow     on a cartridge, as one did
     SPACE.eggs.poke(ray)   a tap or a trigger along this line       .over(ray)   would there be anything
     SPACE.eggs.found(name) .hands(dt) .frame(dt, t, eye)
   The rower, the canoe and the diamond are the album's own picture, Binky is Lunatide's own model, the whale is Challenge Mode's.   by Odaroo & Co. */
'use strict';
(function () {
  const T = THREE, LAB = window.LAB, SP = window.SPACE, S = SP.sky, U = SP.U, H = SP.shelf, V = (x, y, z) => new T.Vector3(x, y, z), PI = Math.PI, RAD = PI / 180, OUT = '\n#include <colorspace_fragment>\n';
  const E = (SP.eggs = { less: 0 }), root = new T.Group(), rnd = S.rnd, eye = V(0, 1.6, 0), F = V(0, 0, -1), RT = V(1, 0, 0), _v = V(), _w = V(), _u = V(), _m = new T.Matrix4(), _q = new T.Quaternion(), UPY = V(0, 1, 0), smooth = (k) => { k = LAB.clamp(k, 0, 1); return k * k * (3 - 2 * k); }, calm = matchMedia('(prefers-reduced-motion: reduce)');
  let now = 0;

  // ═══ the count ════════════════════════════════════════════════════════════════════════════════════════════════════════════
  const KEY = 'odaroo.space.secrets', ALL = ['ooo', 'rower', 'binky', 'goggles', 'whale', 'throw', 'blow'], got = (E.got = new Set()); try { for (const k of JSON.parse(localStorage.getItem(KEY) || '[]')) if (ALL.includes(k)) got.add(k); } catch (e) { /* no store here: it counts for this visit */ }
  function row() { const el = document.getElementById('stars'); if (!el) return; if (!el.children.length) el.innerHTML = '<i></i>'.repeat(7); [...el.children].forEach((c, i) => c.classList.toggle('on', i < got.size)); el.classList.toggle('on', got.size > 0); if (seven) { seven.visible = got.size > 0 && LAB.presenting(); seven.material.uniforms.n.value = got.size; } }
  let gold = 0; E.found = function (k) {
    if (got.has(k)) return false; got.add(k); try { localStorage.setItem(KEY, JSON.stringify([...got])); } catch (e) { /* not kept */ } const n = got.size; row(); setTimeout(() => { SP.sound.play('found', _v.copy(eye).addScaledVector(F, 2).toArray(), 1 + n * 0.04); note(n < 7 ? 'Secret ' + n + ' of 7' : 'All seven found'); for (const h of LAB.hands) LAB.haptic(h, 0.5, 120); }, k === 'blow' ? 500 : 900); if (n === 7) setTimeout(finale, 3600); return true;
  };
  function finale() { gold = 14; S.tint('#ffd98a'); shower(54, [[1, 0.82, 0.42], [1, 0.93, 0.72]], 7); SP.sound.play('connect', S.logo.C); for (const i of S.logo.O) S.logo.flip(i, true); if (LAB.presenting()) talk('ALL SEVEN', ['You looked everywhere.', 'Thank you for visiting.'], '#ffd98a', V(S.logo.C.x, S.logo.C.y - 1.5, S.logo.C.z), 9); else LAB.say('You looked everywhere. Thank you for visiting.'); setTimeout(() => S.logo.O.forEach((i) => S.logo.flip(i, false)), 12000); }

  // ═══ words for what you look at or touch: at the foot of the page on a screen, under the thing itself in a headset ════════
  let sign = null, signK = 0, signFor = '', talking = 0, near = null, nearT = 0, awayT = 0, noteT = 0, tag = null;
  const words = (c, w, h, title, lines, col) => { H.shade(c, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; let px = 88; do { c.font = px + "px 'Oda Name', 'Oda Pixel', sans-serif"; px -= 2; } while (c.measureText(title).width > w * 0.94); for (const [s, b] of [['rgba(3,4,12,.95)', 16], [col, 24]]) { c.shadowColor = s; c.shadowBlur = b; c.fillStyle = '#fff'; c.fillText(title, w / 2, h * 0.24); } c.shadowColor = 'rgba(3,4,12,.95)'; c.shadowBlur = 10; lines.forEach((l, i) => { let q = 56; do { c.font = q + "px 'Oda Text', 'Oda Pixel', monospace"; q -= 2; } while (c.measureText(l).width > w * 0.97); c.fillStyle = i ? '#b9c6e4' : '#e9f0ff'; for (let n = 0; n < 2; n++) c.fillText(l, w / 2, h * (0.60 + i * 0.22)); }); };
  // on a screen the words are pinned to what they belong to, and move with it: under the shelf, under a world, under the cartridge in your hand
  const el = document.getElementById('words'), SHELF = V(0, 0.795, -1.55); let was = '', wide = 0, tall = 0;
  function pin(at, r) {
    if (el.textContent !== was) { was = el.textContent; wide = el.offsetWidth / 2; tall = el.offsetHeight; } const w = innerWidth, h = innerHeight; let x = w / 2, y = h * (h < 460 ? 0.60 : 0.66), k = true;
    if (at) { _v.copy(at); if (r) _v.y -= r; _v.project(LAB.camera); x = (_v.x * 0.5 + 0.5) * w; y = (0.5 - _v.y * 0.5) * h; k = _v.z < 1 && Math.abs(_v.x) < 1.1 && _v.y > -1.05 && _v.y < 1.1; if (r) { x = LAB.clamp(x, wide + 10, w - wide - 10); y = LAB.clamp(y, 54, h - tall - 66); } } el.style.transform = 'translate(' + (x - wide).toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; return k;
  }
  let place = null; function show(title, lines, col, at) { place = at; if (!LAB.presenting()) { H.say({ title, col }, title, lines); return; } const sig = title + lines.join(); if (sig !== signFor) { signFor = sig; sign.draw((c, w, h) => words(c, w, h, title, lines, col)); } _v.copy(at).sub(eye); const d = _v.length(), el = Math.asin(_v.y / d), az = Math.atan2(_v.x, -_v.z), e = LAB.clamp(el - Math.asin(Math.min(0.9, (at.hit || 1.2) / d)) - 0.09, -0.75, 0.62); sign.mesh.position.set(eye.x + Math.sin(az) * Math.cos(e) * 2.1, eye.y + Math.sin(e) * 2.1, eye.z - Math.cos(az) * Math.cos(e) * 2.1); sign.mesh.lookAt(eye); }
  function talk(title, lines, col, at, secs) { talking = secs || 4.6; show(title, lines, col, at); }
  function note(t) { if (!LAB.presenting()) { LAB.say(t); return; } noteT = 3.2; tag.draw((c, w, h) => { c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = "74px 'Oda Text', 'Oda Pixel', monospace"; c.shadowColor = 'rgba(3,4,12,.95)'; c.shadowBlur = 14; c.fillStyle = '#ffe9a8'; for (let n = 0; n < 2; n++) c.fillText(t, w / 2, h / 2); }); }
  const gameOf = (slug) => SP.list.find((g) => g.slug === slug), cartOf = (slug) => H.carts.find((c) => c.slug === slug);
  // a world you look at wakes up and says its name; the shelf's own words come back when you turn to it
  function gaze(dt) {
    let best = null, b = -1; if (!H.seated) for (const w of S.worlds) { _v.copy(w.at).sub(eye); const d = _v.length(), c = _v.dot(F) / d; if (c > Math.cos(Math.asin(Math.min(0.9, w.hit / d)) + 0.02) && c > b) { b = c; best = w; } }
    if (best !== near) { near = best; nearT = 0; } else nearT += dt; talking = Math.max(0, talking - dt); const vr = LAB.presenting(), onShelf = Math.abs(Math.atan2(F.x, -F.z)) < 0.56 && F.y > -0.75 && F.y < 0.62; let on = talking > 0;
    if (!on && near && nearT > 0.3 && !H.show) { const g = gameOf(near.slug); if (g) { near.at.hit = near.hit; show(g.title, g.lines, near.col, near.at); on = true; } } else if (!on && !vr && (onShelf || H.show || H.seated) && !H.carts.some((c) => c.mode === 'auto')) { H.tell(); place = H.show ? null : SHELF; on = true; }
    signK = LAB.damp(signK, vr && (talking > 0 || near && nearT > 0.3) && !H.seated ? 1 : 0, 7, dt); sign.mesh.visible = signK > 0.02; sign.mesh.material.opacity = signK; if (!vr) { if (on) on = pin(place, place && place !== SHELF ? (place.hit || 1.2) * 1.08 : 0); document.body.classList.toggle('nowords', !on); }
    noteT = Math.max(0, noteT - dt); tag.mesh.visible = vr && noteT > 0; if (tag.mesh.visible) { tag.mesh.material.opacity = Math.min(1, noteT * 2); _w.copy(eye).addScaledVector(F, 1.6); _w.y += 0.34; if (noteT > 3.1) tag.mesh.position.copy(_w); tag.mesh.position.lerp(_w, 1 - Math.exp(-3 * dt)); tag.mesh.lookAt(eye); }
    for (const w of S.worlds) w.want = gold > 0 || w === near && nearT > 0.15 || (H.lit && H.lit.slug === w.slug) ? 1 : 0;
  }

  // ═══ falling stars ════════════════════════════════════════════════════════════════════════════════════════════════════════
  const MN = 56; let met = null, metN = 0, metEnd = 0, metNext = 7;
  function meteors() {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const [n, k] of [['a', 3], ['b', 3], ['c', 3], ['k', 2]]) g.setAttribute(n, new T.InstancedBufferAttribute(new Float32Array(MN * k), k)); g.instanceCount = MN;
    met = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { t: U.t }, vertexShader: 'attribute vec3 a, b, c; attribute vec2 k; uniform float t; varying vec3 v; varying vec2 q; void main() { float s = (t - k.x) / k.y, h = clamp(s * 1.3, 0.0, 1.0), l = clamp(s * 1.3 - .3, 0.0, 1.0); vec3 p = mix(a, b, mix(l, h, position.x)), d = normalize(b - a), n = normalize(cross(d, p - cameraPosition)); p += n * position.y * .34; q = position.xy; v = c * sin(clamp(s, 0.0, 1.0) * 3.1416); gl_Position = s <= 0.0 || s >= 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0); }', fragmentShader: 'varying vec3 v; varying vec2 q; void main() { float w = 1.0 - abs(q.y), s = q.x * q.x; gl_FragColor = vec4(v * (s * w * w * .9 + pow(w, 6.0) * s * s * 1.6), 1.0);' + OUT + '}' })); met.frustumCulled = false; met.visible = false; met.renderOrder = -9; root.add(met);
  }
  const far = (az, el, d) => S.at(az, el, d);
  function star(az, el, tone, wait, slow) { const i = metN++ % MN, G = met.geometry.attributes, s = rnd() < 0.5 ? -1 : 1, a = far(az, el, 110), b = far(az + s * (14 + rnd() * 20), el - 22 - rnd() * 26, 100), d = (slow || 1) * (0.8 + rnd() * 0.7); G.a.setXYZ(i, a.x, a.y, a.z); G.b.setXYZ(i, b.x, b.y, b.z); G.c.setXYZ(i, tone[0], tone[1], tone[2]); G.k.setXY(i, now + wait, d); for (const n of 'abck') G[n].needsUpdate = true; metEnd = Math.max(metEnd, now + wait + d); met.visible = true; return a; }
  function shower(n, tones, over) { const y = Math.atan2(F.x, -F.z) / RAD; for (let i = 0; i < n; i++) { const w = (i / n) * (over || 4) + rnd() * 0.2, a = star(y + (rnd() - 0.5) * 96, 26 + rnd() * 40, tones[(rnd() * tones.length) | 0], w); if (i % 3 === 0) setTimeout(() => SP.sound.play('star', a.toArray(), 0.8 + rnd() * 0.6), w * 1000); } }

  // ═══ pictures cut out along their edge: the rower's window, and who sleeps on the moon ════════════════════════════════════
  const ART = { kite: [2, 2, 446, 632], body: [452, 2, 258, 395], arm: [714, 2, 66, 188], paddle: [784, 2, 59, 178], canoe: [452, 402, 568, 178], binky: [2, 640, 300, 348], z: [926, 696, 68, 68] }; let art = null;
  // quads: [picture or null, x, y, w, h, part, pivot x, pivot y] in the picture's own measure, y down
  function quads(list) { const P = [], Q = [], K = [], I = []; list.forEach(([a, x, y, w, h, part, px, py], i) => { const r = a ? ART[a] : [0, 0, 0, 0]; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(x + u * w, y + v * h, 0); Q.push(a ? (r[0] + 0.5 + u * (r[2] - 1)) / 1024 : u, a ? 1 - (r[1] + 0.5 + v * (r[3] - 1)) / 1024 : v, u, v); K.push(part, px || 0, py || 0); } I.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2); }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('q', new T.Float32BufferAttribute(Q, 4)); g.setAttribute('k', new T.Float32BufferAttribute(K, 3)); g.setIndex(I); return g; }
  const cut = (un, vs, fs) => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: Object.assign({ map: { value: art }, t: U.t }, un), vertexShader: 'attribute vec4 q; attribute vec3 k; varying vec4 vQ; varying float vK; uniform float t; vec2 turn(vec2 p, vec2 c, float d) { float a = radians(d), s = sin(a), o = cos(a); p -= c; return c + vec2(p.x * o - p.y * s, p.x * s + p.y * o); }\n' + vs, fragmentShader: 'varying vec4 vQ; varying float vK; uniform sampler2D map; uniform float t; float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' + fs });

  // the rower of Jamuary: his picture's own pieces, moved as on the cover of Challenge Mode, in front of the diamond of light he rows towards
  const boat = { az: -128, wave: 0, k: 0, at: V(), p: { value: 0 }, w: { value: 0 }, show: { value: 0 } }; let oars = 0;
  function rower() {
    const m = new T.Mesh(quads([[null, -120, -300, 1640, 1940, 0], ['kite', 258, 50, 894, 1268, 1], ['paddle', 578.7, 1055.1, 59, 178, 2, 599.2, 1075.1], ['canoe', 227.5, 1098, 985, 308.5, 3, 700, 1300], ['arm', 770.5, 851.5, 65.5, 187.5, 4, 814, 1018.7], ['body', 579.5, 854.5, 258, 395, 5, 700, 1216.7]]), cut({ p: boat.p, w: boat.w, show: boat.show }, `uniform float p, w;
      void main() { vQ = q; vK = k.x; vec2 a = position.xy; float s = sin(p), c = cos(p); if (k.x > 1.5) { if (k.x < 2.5) { a = turn(a, k.yz, 42.85 + 6.0 + 26.0 * s); a += vec2(-6.0 * c, 5.0 * s); } else if (k.x > 4.5) a = turn(a, k.yz, 1.6 * s); else if (k.x > 3.5) { a = turn(a, k.yz, mix(1.0 + 9.0 * s, 16.0 + 26.0 * sin(t * 9.0), w)); a.x += 2.5 * s; } a = turn(a, vec2(700.0, 1300.0), 1.4 * s); a.y += 5.0 * c; }
        gl_Position = projectionMatrix * modelViewMatrix * vec4((a.x - 700.0) * .0075, (700.0 - a.y) * .0075, k.x * .02, 1.0); }`, `uniform float show;
      void main() { vec4 c; if (vK < .5) { vec2 p = (vQ.zw - vec2(.5, .47)) * vec2(1640.0, 1940.0), b = abs(p) / vec2(447.0, 634.0); float d = b.x + b.y - 1.0, g = exp(-max(d, 0.0) * 5.2) * (1.0 - smoothstep(.45, .95, d)); c = vec4(mix(vec3(.55, .78, 1.0), vec3(1.0, .90, .80), .45), g * .42); } else { c = texture2D(map, vQ.xy); if (vK < 1.5) { c.rgb *= 1.18; vec2 g = vQ.zw * vec2(15.0, 21.0) + vec2(sin(t * .3) * .8, -t * .85), i = floor(g), f = fract(g) - .5; float h = hash(i), r = length(f - (vec2(hash(i + 3.1), hash(i + 7.7)) - .5) * .7); c.rgb += vec3(.9) * (1.0 - smoothstep(.03 + .07 * h, .10 + .08 * h, r)) * step(.45, h); } else c.rgb = c.rgb * 1.25 + vec3(.012, .016, .03); }
        gl_FragColor = vec4(c.rgb, c.a * show);${OUT} }`)); m.renderOrder = 1; m.visible = false; boat.m = m; root.add(m);
  }
  function rowing(dt) {
    boat.k += dt; if (boat.k < 5) return; boat.az += dt * (boat.wave > 0 ? 0.3 : 2.1); if (boat.az > 232) boat.az -= 360; const fade = Math.min(1, (boat.k - 5) / 4); boat.show.value = fade; boat.m.visible = true; boat.wave = Math.max(0, boat.wave - dt); boat.w.value = LAB.damp(boat.w.value, boat.wave > 0.3 ? 1 : 0, 8, dt); boat.p.value += dt * 1.15; boat.at.copy(far(boat.az, -8.5 + Math.sin(now * 0.21) * 1.1, 25)); boat.at.y += Math.cos(boat.p.value) * 0.05; boat.m.position.copy(boat.at); boat.m.lookAt(eye);
    const n = Math.floor(boat.p.value / (2 * PI) + 0.5); if (n !== oars) { oars = n; _v.copy(boat.at).sub(eye).normalize(); if (_v.dot(F) > 0.8) SP.sound.play('oar', boat.at, 1, 0.8); }
  }
  function greet() { if (boat.wave > 0.5) return; boat.wave = 3; setTimeout(() => SP.sound.play('hello', boat.at), 260); const c = cartOf('musicovery'); if (c) H.light(c); boat.at.hit = 3.4; talk('JAMUARY', ['31 songs, 31 worlds.', 'Challenge Mode, in Musicovery.'], '#a9d6ff', boat.at, 5.5); E.found('rower'); }

  // who sleeps on the moon
  const bink = { up: 0, at: V(), f: { value: 0 }, z: { value: 1 } };
  function sleeper() {
    const w = S.world('lunatide'); if (!w || !w.moon) return; const m = new T.Mesh(quads([['binky', -150, -300, 300, 348, 0], ['z', 0, 0, 1, 1, 1], ['z', 0, 0, 1, 1, 2], ['z', 0, 0, 1, 1, 3]]), cut({ f: bink.f, z: bink.z }, `uniform float f, z; varying float vA;
      void main() { vQ = q; vK = k.x; vA = 1.0; vec2 a = position.xy; if (k.x < .5) { vQ.x += f * 304.0 / 1024.0; a.y *= 1.0 + .018 * sin(t * 1.7) * z; } else { float u = fract(t * .16 + k.x / 3.0), s = 26.0 + 34.0 * u; a = vec2(78.0 + 90.0 * u + 16.0 * sin(u * 9.0 + k.x), -262.0 - 190.0 * u) + (position.xy - .5) * s; vA = sin(u * 3.1416) * z; } gl_Position = projectionMatrix * modelViewMatrix * vec4(a.x * .0029, -a.y * .0029, 0.0, 1.0); }`, `varying float vA; void main() { vec4 c = texture2D(map, vQ.xy); if (vK > .5) c = vec4(vec3(.80, .86, 1.0), c.a * vA); if (c.a < .01) discard; gl_FragColor = c;${OUT} }`)); m.renderOrder = 1; m.position.set(-0.13, -0.33, 0.34); w.moon.add(m); bink.m = m; bink.w = w;
  }
  function sleeping(dt) { if (!bink.m) return; bink.m.getWorldPosition(bink.at); bink.at.y += 0.36 * bink.w.r; bink.up = Math.max(0, bink.up - dt); const u = bink.up; bink.z.value = LAB.damp(bink.z.value, u > 0 ? 0 : 1, 5, dt); bink.f.value = u <= 0 ? 0 : u > 1.6 ? 1 + (Math.floor(now * 5) & 1) : 1; if (u > 0 && u < 0.05) SP.sound.play('zz', bink.at); }
  function wake() { if (bink.up > 0) return; bink.up = 5.2; SP.sound.play('yawn', bink.at); setTimeout(() => SP.sound.play('hello', bink.at, 1.2), 700); const c = cartOf('lunatide'); if (c) H.light(c); bink.at.hit = 2.2; talk('BINKY', ['Oh. A visitor!', 'Good night again.'], '#a98cff', bink.at, 5); E.found('binky'); }

  // the whale: look up for a moment and she comes
  const wh = { k: -1, up: 0, wait: 0, yaw: 0, at: V(), head: V(), ph: { value: 0 }, show: { value: 0 }, sp: { value: -1 } };
  function whale() {
    const D = SP.WHALE, un = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return Float32Array.from(new Int16Array(a.buffer), (v) => v / 32767 * 0.8); }, geo = (f) => { const n = f.length / 12, g = new T.BufferGeometry(), b = new T.InterleavedBuffer(f, 12), h = new Float32Array(n * 3); for (let i = 0; i < n; i++) { h[i * 3] = f[i * 12]; h[i * 3 + 1] = rnd(); h[i * 3 + 2] = rnd(); } g.setAttribute('position', new T.BufferAttribute(h, 3)); ['kx', 'ky', 'kz'].forEach((k, i) => g.setAttribute(k, new T.InterleavedBufferAttribute(b, 4, i * 4))); return g; };
    const un_ = { t: U.t, px: U.px, ph: wh.ph, show: wh.show, sp: wh.sp, beat: U.beat }, HEAD = 'attribute vec4 kx, ky, kz; uniform float t, px, ph, show, sp, beat; varying vec3 c; vec3 body() { vec4 w = vec4(1.0, cos(ph), sin(ph), cos(2.0 * ph)); return vec3(dot(kx, w), dot(ky, w), dot(kz, w)); }\n', g = new T.Group();
    const pts = new T.Points(geo(un(D.d)), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: un_, vertexShader: HEAD + `void main() { vec3 p = body(); vec2 h = position.yz; float a = 1.0, s = 2.6 + 4.2 * pow(h.y, 5.0); if (h.x < .17) { float u = fract(t * (.05 + .05 * h.y) + h.y * 7.0); p.z -= u * u * .55; p += (vec3(h.y, fract(h.y * 7.3), fract(h.y * 13.1)) - .5) * u * .15; a = (1.0 - u) * smoothstep(0.0, .06, u); } else if (h.x > .90 && sp >= 0.0) { float u = sp - h.y * 1.3; if (u > 0.0) { u /= 1.7; p = vec3((fract(h.y * 9.7) - .5) * .26 * u, .10 + .46 * u - .34 * u * u, .30 - .06 * u + (fract(h.y * 5.3) - .5) * .20 * u); a = max(0.0, 1.0 - u) * 1.8; s *= 1.5; } }
      c = mix(vec3(.46, .70, 1.0), vec3(1.0, .97, .92), h.y * h.y) * a * show * (.55 + .45 * sin(t * (1.0 + h.y * 2.0) + h.x * 40.0) * .6 + .35 * beat); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); gl_PointSize = s * px; }`, fragmentShader: 'varying vec3 c; void main() { float r = length(gl_PointCoord * 2.0 - 1.0), a = max(0.0, 1.0 - r); gl_FragColor = vec4(c * a * a * 2.0, 1.0);' + OUT + '}' }));
    const lin = new T.LineSegments(geo(un(D.w)), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: un_, vertexShader: HEAD + 'void main() { c = vec3(.30, .52, 1.0) * .30 * show; gl_Position = projectionMatrix * modelViewMatrix * vec4(body(), 1.0); }', fragmentShader: 'varying vec3 c; void main() { gl_FragColor = vec4(c, 1.0);' + OUT + '}' })); for (const o of [pts, lin]) { o.frustumCulled = false; o.renderOrder = -8; g.add(o); } g.scale.setScalar(24); g.visible = false; wh.g = g; wh.lines = lin; root.add(g);
  }
  const path = (u, out) => { const az = wh.yaw - 82 + 164 * u, el = 10 + 50 * Math.sin(PI * LAB.clamp(u, 0, 1)); return out.copy(far(az, el, 50)); };
  function swimming(dt) {
    wh.wait -= dt; if (wh.k < 0) { wh.up = F.y > 0.52 ? wh.up + dt : 0; if (wh.up > 0.9 && wh.wait <= 0) { wh.k = 0.06; wh.yaw = Math.atan2(F.x, -F.z) / RAD + 24; SP.sound.play('whale', path(0.2, _v), 1, 0.6); } else return; }
    wh.k += dt / 46; if (wh.k >= 1) { wh.k = -1; wh.wait = 14; wh.g.visible = false; wh.up = 0; return; } wh.g.visible = true; wh.lines.visible = E.less < 2; wh.ph.value += dt * 1.05; if (wh.sp.value >= 0) { wh.sp.value += dt; if (wh.sp.value > 3.6) wh.sp.value = -1; } wh.show.value = smooth((wh.k - 0.06) / 0.07) * smooth((1 - wh.k) / 0.10); path(wh.k, wh.at); path(wh.k + 0.02, _w); wh.g.position.copy(wh.at); _w.sub(wh.at).normalize(); _u.copy(UPY).cross(_w).normalize(); _v.copy(_w).cross(_u); _m.makeBasis(_u, _v, _w); wh.g.quaternion.setFromRotationMatrix(_m); wh.head.copy(wh.at).addScaledVector(_w, 8);
  }
  function call() { if (wh.sp.value >= 0) return; wh.sp.value = 0; SP.sound.play('whale', wh.head); wh.at.hit = 7; talk('A WHALE', ['Made of stars.', 'She heard you.'], '#8fbcff', wh.at, 5); E.found('whale'); }

  // ═══ the logo's tiles ═════════════════════════════════════════════════════════════════════════════════════════════════════
  const green = new Set(); let greenT = 0, turning = 0;
  function tile(i) { const L = S.logo, o = L.O.includes(i); if (turning > 0 && green.size === 3) return; SP.sound.play('tile', L.at(i, _v), Math.pow(2, [0, 2, 4, 5, 7, 9, 11, 12, 14][i] / 12)); L.flip(i, o); if (o) { green.add(i); greenT = 14; if (green.size === 3) { turning = 7; setTimeout(() => { SP.sound.play('connect', L.C); shower(calm.matches ? 10 : 48, [[0.75, 1, 0.86], [1, 1, 1], [0.62, 0.86, 1]], 5); }, 420); if (LAB.presenting()) talk('CONNECTED', ['Three of a kind.', 'You found the switch.'], '#7dffb2', V(L.C.x, L.C.y - 1.5, L.C.z), 5); E.found('ooo'); } } }
  function tiles(dt) { if (!green.size) return; greenT -= dt; turning -= dt; if (greenT <= 0 || (green.size === 3 && turning <= 0)) { for (const i of green) S.logo.flip(i, false); green.clear(); turning = 0; } }

  // ═══ touching the worlds ══════════════════════════════════════════════════════════════════════════════════════════════════
  const bumps = new Map(), NOTE = { musicovery: 1, lusolao: 1.26, inkville: 0.75, lunatide: 1.5, edgework: 0.67, vrlabs: 1.12, chromeanimals: 0.5 }; let last = null, lastT = -9;
  function touch(w) {
    const again = last === w && now - lastT < 6; last = w; lastT = now; bumps.set(w, 0); const c = cartOf(w.slug), g = gameOf(w.slug); if (c) H.light(c); if (again && c && !LAB.presenting()) { H.take(c); return; }
    SP.sound.play(w.slug === 'edgework' ? 'ting' : /inkville|vrlabs/.test(w.slug) ? 'boing' : 'world', w.at, NOTE[w.slug] || 1); if (w.slug === 'inkville') w.happy = 2.6; if (w.slug === 'vrlabs') { w.up = 2.6; E.found('goggles'); }
    if (g) { w.at.hit = w.hit; talk(g.title, LAB.presenting() ? [g.lines[0], 'Its cartridge is lit on the shelf.'] : [g.lines[0], 'Tap again to take its cartridge.'], w.col, w.at, 5); }
  }
  function bump(dt) { for (const [w, t] of bumps) { const n = t + dt; if (n > 1.3) { bumps.delete(w); w.g.scale.setScalar(w.r); continue; } bumps.set(w, n); w.g.scale.setScalar(w.r * (1 + 0.075 * Math.sin(n * 13) * Math.exp(-n * 3.4))); } }

  // ═══ a line from a finger or a hand: what does it meet first ══════════════════════════════════════════════════════════════
  const hits = { k: '', d: 0, at: V(), i: 0, w: null, act: null }, meets = (ray, p, r) => { const d = _u.copy(p).sub(ray.origin).dot(ray.direction); return d > 0 && ray.distanceSqToPoint(p) < r * r ? d : 0; };
  function aim(ray) {
    let d; hits.k = ''; const give = (k, d, p, act) => { hits.k = k; hits.d = d; hits.at.copy(p); hits.act = act; return hits; }; if (bink.m && (d = meets(ray, bink.at, 1.7))) return give('binky', d, bink.at, wake); if (boat.m && boat.m.visible && boat.show.value > 0.5 && (d = meets(ray, boat.at, 3.9))) return give('rower', d, boat.at, greet);
    if (S.logo.up) for (let i = 0; i < 9; i++) { S.logo.at(i, _v); if ((d = meets(ray, _v, S.logo.M * 0.52))) return give('tile' + i, d, _v, () => tile(i)); } let best = null; for (const w of S.worlds) if ((d = meets(ray, w.at, w.hit)) && (!best || d < hits.d)) { best = w; give('world ' + w.slug, d, w.at, () => touch(w)); } if (best) return hits;
    if (wh.g.visible && wh.show.value > 0.4) { _w.copy(wh.head).sub(wh.at); for (const k of [-0.7, 0, 0.7]) { _v.copy(wh.at).addScaledVector(_w, k); if ((d = meets(ray, _v, 4.4))) return give('whale', d, wh.at, call); } } return null;
  }
  // a beam is wide: it catches a cartridge that only hangs beside what you point at. Then what you really point at wins
  const _im = new T.Matrix4(), _ro = V(), _rd = V();
  function beside(it, ray) { _im.copy(it.obj.matrixWorld).invert(); _ro.copy(ray.origin).applyMatrix4(_im); _rd.copy(ray.direction).transformDirection(_im); if (Math.abs(_rd.z) < 1e-4) return true; const k = -_ro.z / _rd.z; return k < 0 || Math.abs(_ro.x + _rd.x * k) > it.half[0] + 0.008 || Math.abs(_ro.y + _rd.y * k) > it.half[1] + 0.008; }
  E.rather = (h, it) => { if (h.held || h.locked || !it || !it.half || it.obj.getWorldPosition(_v).distanceTo(h.pp) < 0.3) return false; LAB.rayOf(h, _r.origin, _r.direction); return !!aim(_r) && beside(it, _r); };
  E.aim = aim; E.over = (ray) => !!aim(ray); E.poke = (ray) => { const h = aim(ray); if (!h) return false; h.act(); return true; };

  // ═══ in the headset: point and pull the trigger; or wave ══════════════════════════════════════════════════════════════════
  let ring = null, onto = ['', '']; const _r = new T.Ray(), WAVE = [0, 1].map(() => ({ x: 0, v: 0, s: 0, n: 0, t: 0 }));
  function waving(h, q, dt) { if (h.held || h.wp.y < eye.y - 0.28) { q.n = 0; q.x = 0; return false; } const x = _v.copy(h.wp).sub(eye).dot(RT), v = (x - q.x) / Math.max(dt, 0.004); q.x = x; q.v += (LAB.clamp(v, -4, 4) - q.v) * 0.4; const s = q.v > 0.4 ? 1 : q.v < -0.4 ? -1 : 0; q.t += dt; if (s && s !== q.s) { q.s = s; q.n++; q.t = 0; } if (q.t > 0.7) q.n = 0; return q.n >= 3; }
  E.hands = function (dt) {
    ring.visible = false; if (H.seated) return; LAB.hands.forEach((h, i) => { if (!h.src) { onto[i] = ''; return; } if (waving(h, WAVE[i], dt)) { _v.copy(boat.at).sub(eye).normalize(); if (boat.m.visible && _v.dot(F) > 0.72) { WAVE[i].n = 0; greet(); } } if (h.held || (h.hover && !E.rather(h, h.hover))) { onto[i] = ''; return; } LAB.rayOf(h, _r.origin, _r.direction); const q = aim(_r), k = q ? q.k : ''; if (k !== onto[i]) { onto[i] = k; if (k) { LAB.haptic(h, 0.16, 14); SP.sound.play('tick', _r.origin, 0.8, 0.5); } } if (!q) return;
      const s = q.d * 0.011; ring.visible = true; ring.position.copy(_r.origin).addScaledVector(_r.direction, Math.max(1, q.d * 0.86)); ring.lookAt(eye); ring.scale.setScalar(s); if (LAB.pressed(h, 0)) { LAB.haptic(h, 0.6, 50); q.act(); } });
  };

  // ═══ all of it ════════════════════════════════════════════════════════════════════════════════════════════════════════════
  let seven = null; E.load = async function () {
    if (art) return; art = await new Promise((r) => new T.TextureLoader().load('img/cast.webp', r, undefined, () => { const c = document.createElement('canvas'); c.width = c.height = 4; r(new T.CanvasTexture(c)); })); art.colorSpace = T.SRGBColorSpace; art.anisotropy = 4; LAB.renderer.initTexture(art);
    meteors(); rower(); sleeper(); whale(); sign = LAB.panel(1.15, 0.27, 1024); tag = LAB.panel(0.62, 0.10, 640); for (const p of [sign, tag]) { p.tex.generateMipmaps = true; p.tex.minFilter = T.LinearMipmapLinearFilter; p.mesh.renderOrder = 30; p.mesh.visible = false; root.add(p.mesh); }
    ring = new T.Mesh(new T.RingGeometry(0.72, 1, 32), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false })); ring.renderOrder = 31; ring.visible = false; root.add(ring);
    const p = new Float32Array(21); for (let i = 0; i < 7; i++) { p[i * 3] = (i - 3) * 0.30; p[i * 3 + 1] = S.logo.C.y + S.logo.M * 1.5 + 0.55 - Math.abs(i - 3) ** 2 * 0.018; p[i * 3 + 2] = S.logo.C.z; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); seven = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { px: U.px, t: U.t, n: { value: 0 } }, vertexShader: 'uniform float px, t, n; varying float on; void main() { on = step(float(gl_VertexID) + .5, n); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = (15.0 + on * (3.0 + 2.0 * sin(t * 2.0 + float(gl_VertexID)))) * px; }', fragmentShader: 'varying float on; void main() { vec2 p = abs(gl_PointCoord * 2.0 - 1.0); float s = max(0.0, 1.0 - (p.x + p.y) * .9 - 6.0 * p.x * p.y); gl_FragColor = vec4(mix(vec3(.10, .12, .18), vec3(1.0, .86, .50), on) * s * 1.6, 1.0);' + OUT + '}' })); seven.frustumCulled = false; root.add(seven); SP.scene.add(root); row();
  };
  E.frame = function (dt, t, at) {
    now = t; eye.copy(at); LAB.camera.getWorldDirection(F); RT.set(1, 0, 0).applyQuaternion(LAB.camera.getWorldQuaternion(_q)); gold = Math.max(0, gold - dt); if (gold > 0 && gold - dt <= 0 && H.lit) S.tint(H.lit.col); gaze(dt); rowing(dt); sleeping(dt); swimming(dt); tiles(dt); bump(dt); if (seven) seven.visible = got.size > 0 && LAB.presenting(); if (!LAB.presenting()) ring.visible = false;
    metNext -= dt; if (metNext < 0 && !calm.matches && !LAB.asleep) { metNext = 8 + rnd() * 13; star(Math.atan2(F.x, -F.z) / RAD + (rnd() - 0.5) * 120, 26 + rnd() * 40, [0.8, 0.9, 1], 0.05); } if (met.visible && now > metEnd) met.visible = false;
  };
  Object.assign(E, { ALL, boat, bink, wh, greet, wake, call, tile, touch, shower, finale, near: () => near });
})();
