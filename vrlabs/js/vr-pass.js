/* VR PASS: from one of our games to the next without taking VR off.                                             by Odaroo & Co.
   A browser ends VR together with the page that asked for it. So that page (the HOST) stays open: the next place opens in a frame over it,
   and the host hands the running session to the page in the frame. Only one frame is ever kept, and every page in it asks the host for the
   next change. Going back to the host's own place: its world is still there, it takes the session back and the frame goes.

   Put it FIRST in the head of a page. A page that never goes into VR notices nothing of it.
     VRPASS.mine(session, hooks)     by whoever starts VR, right after the session is there and before three.js gets it. hooks:
                                       renderer   the three.js renderer (or a function that returns it)
                                       loop       the function the renderer's loop calls
                                       take(s)    start VR here with a session that is given; a promise that is kept when the world stands
                                       again()    the way was not open, or the player comes back: put them somewhere sensible (may be left out)
                                       font       the page's own letters
                                       media      sounds that belong to another page but are heard here (a function that returns a list; may be left out)
                                       loud       how many dB louder this place has to be in VR (see VRPASS.loud; may be left out)
     VRPASS.can                      true while a change is possible at all
     VRPASS.open(url, { name, jp, picture })   to another place. A promise: false = not possible, go there in the old way (end VR, open the page)
     VRPASS.to(url)                  true when that address can be reached so, as far as one can know beforehand
     VRPASS.back({ url, name, jp })  to where the player came from; whoever began here goes to the address given. The same promise
     VRPASS.toFront(end)             the key "Back to odaroo.co", which every start screen of ours has (Odaroo, 2026-12-29). In VR it leads to the sky (play/space/), which is odaroo.co in VR, and VR stays on;
                                       on the page, or where the browser cannot do that, VR ends in the page's own way (`end`, a function, may return a promise) and odaroo.co opens
     VRPASS.homeward(url, old)       the ONE key back in a game's menu in VR: whoever came out of the VR arcade goes back to its machine (url), everybody else to odaroo.co. VRPASS.way has its words, VRPASS.arcade says which
                                       of the two it is. old(arcade) ends VR in the page's own way, for browsers that cannot pass it on: with true it goes to the arcade itself, with false it only ends VR
     VRPASS.from                     the path of the place the player came from ('' = began here)
     VRPASS.way                      the words for the key that leads there: [English, Japanese]
     VRPASS.inner                    this page was opened in the frame: no opening, no door, load everything at once and then say
     VRPASS.ready(hooks)             everything is there, the session may come (the same hooks as above)
     VRPASS.step(0…1)                how far the loading is, for the bar (may be left out)
     VRPASS.loud(dB)                 how much louder (or softer) this place has to be in VR in its present state, so that all places are heard alike. It glides
                                       there; outside VR nothing is changed. Without a number: the factor that holds now
     VRPASS.loud(dB, gain)           the same for one part of the sound: a GainNode of the page that is used for nothing else and stands at 1. For places whose music is
                                       much softer than their effects: the whole is turned so that the effects are right, and the music by what it still lacks
     VRPASS.headset(fn)              is this page open in a headset's own browser? true or false, and fn is called as soon as it is known: at once, or a moment later (never when it is none)
     VRPASS.newest({ rest })         this page keeps itself new: it asks now and then for its own number, and opens itself again when a newer build is out and rest() says that nobody
                                       is playing here. Never in VR, never in the frame of another place (mine, file, mark: see there)
     VRPASS.on                       true while this page has VR
     VRPASS.passing                  true while the page is told "VR has ended" although it goes on elsewhere: do not navigate, do not close
   Today's way stays for every browser and page that cannot do it. A browser that once refused is not asked again during the visit. */
'use strict';
(function () {
  const W = window, NO = 'vrpass.no', MARK = 'vrpass', LIMIT = 25000; if (W.VRPASS) return;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => performance.now(), say = (...a) => { P.log.push([Math.round(now()), ...a]); if (P.log.length > 200) P.log.shift(); };
  const refused = () => { try { return !!sessionStorage.getItem(NO); } catch (e) { return !!P.no; } }, remember = () => { P.no = true; try { sessionStorage.setItem(NO, '1'); } catch (e) { /* a private window */ } };
  // a no of the browser is remembered at once; a mistake of a page of ours only when it comes twice, or one game that stumbles would take VR from all the others
  let slips = 0; const no = (e) => { if (Object.prototype.toString.call(e) === '[object DOMException]' || ++slips > 1) remember(); };

  // ═══ two hosts of ours that belong together (…odaroo.co). It cannot be taken back, so a page does it only when a change needs it ═══
  let family = ''; const common = () => { const h = location.hostname.split('.'); return h.length > 2 ? h.slice(1).join('.') : ''; };
  function join(d) { if (family) return family === d; if (!d || d !== common() || W.originAgentCluster) return false; try { document.domain = d; } catch (e) { return false; } family = d; return true; }
  const mark = new URLSearchParams(location.search).get(MARK); if (mark && mark !== '1') join(mark);
  let up = null; try { if (mark && parent !== W && parent.VRPASS && parent.VRPASS.hosts) up = parent.VRPASS; } catch (e) { /* somebody else's page is around this one */ }

  // ═══ what makes a noise or keeps going here, so that it can be put to sleep while the player is elsewhere ═══
  const tones = new Set(), films = new Set(), gls = new Set(), hushed = [];
  // what a page last asked of its sound is written down; while it stands still nothing of that is carried out (the headset was off, the page had put its sound to sleep, and wakes it in the very moment in which it gives VR away)
  const mute = new WeakMap(); function tame(c) { const on = c.resume, off = c.suspend; mute.set(c, { on, off, want: true }); c.resume = function () { mute.get(c).want = true; return held ? Promise.resolve() : on.call(c); }; c.suspend = function () { mute.get(c).want = false; return off.apply(c, arguments); }; return c; }
  for (const k of ['AudioContext', 'webkitAudioContext']) { const C = W[k]; if (C && !C.vrpass) { const D = new Proxy(C, { construct(t, a, n) { const c = Reflect.construct(t, a, n === D ? t : n); tones.add(c); return tame(c); }, get: (t, p) => (p === 'vrpass' ? true : Reflect.get(t, p)) }); W[k] = D; } }
  const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { let known = false; for (const r of films) { const e = r.deref(); if (!e) films.delete(r); else if (e === this) known = true; } if (!known) films.add(new WeakRef(this)); if (cur) beside(this); if (held) { hushed.push(() => play.call(this).catch(() => {})); return Promise.resolve(); } return play.apply(this, arguments); };
  /* ═══ how loud ═══
     Our places were made in different years, some of them ten times as loud as others, and in VR one goes from one to the next with the headset on. So in VR all of them are heard
     at the same loudness, -18 LUFS in play (measured: tools/vr-check/loud.cjs), and each says with loud(dB) what is missing or too much. For that the word "destination" leads
     through a knob of ours: outside VR it stands at 1 and changes no sample. In VR it is turned, and what would go over the top is rounded off (no compressor: no delay, no breathing) */
  const exit = W.BaseAudioContext && Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination'), knobs = new WeakMap(); let dB = 0, curve = null; const parts = new Map(), much = (x) => (cur ? Math.pow(10, (x === undefined ? dB : x) / 20) : 1);
  if (exit) Object.defineProperty(BaseAudioContext.prototype, 'destination', { configurable: true, enumerable: true, get() { return tones.has(this) ? knob(this) : exit.get.call(this); } });
  function knob(c) {
    let k = knobs.get(c); if (k) return k.g; const out = exit.get.call(c); if (c.state === 'closed') return out; knobs.set(c, k = { out, g: c.createGain(), half: c.createGain(), top: c.createWaveShaper(), on: false }); k.half.gain.value = 0.5; k.half.connect(k.top);
    if (!curve) { curve = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const x = i / 1024 - 2, a = Math.abs(x); curve[i] = a < 0.8 ? x : Math.sign(x) * (0.8 + 0.19 * Math.tanh((a - 0.8) / 0.19)); } } k.top.curve = curve; k.top.connect(out); k.g.connect(out); turn(c, true); return k.g;      // up to 0.8 it is a straight line, and it never gets higher than 0.99
  }
  function turn(c, now) { const k = knobs.get(c); if (!k || c.state === 'closed') return; if (k.on !== !!cur) { k.on = !!cur; k.g.disconnect(); k.g.connect(k.on ? k.half : k.out); } if (now) k.g.gain.value = much(); else glide(k.g, much()); }
  // a song that plays beside every mixer (a plain <audio>): its own volume is turned, and the page goes on reading and writing the one it wants. It can only be turned down
  const vol = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume'), inside = new WeakSet(), wish = new WeakMap(), lead = W.AudioContext && W.AudioContext.prototype.createMediaElementSource;
  function beside(e) {
    if (cur && !inside.has(e)) { if (!wish.has(e)) { wish.set(e, vol.get.call(e)); Object.defineProperty(e, 'volume', { configurable: true, get: () => wish.get(e), set(v) { wish.set(e, +v); vol.set.call(e, Math.min(1, v * much())); } }); } vol.set.call(e, Math.min(1, wish.get(e) * much())); }
    else if (wish.has(e)) { const v = wish.get(e); wish.delete(e); delete e.volume; vol.set.call(e, v); }
  }
  if (lead) W.AudioContext.prototype.createMediaElementSource = function (e) { inside.add(e); beside(e); return lead.call(this, e); };
  function glide(g, v) { const p = g.gain, t = g.context.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, 0.15); p.setValueAtTime(v, t + 1.5); }      // half a second long, and in the end exactly there
  function level() { for (const c of tones) turn(c); for (const [g, x] of parts) glide(g, much(x)); for (const r of films) { const e = r.deref(); if (e) beside(e); } }
  // in a frame: its pictures too, because a frame that goes has to give its memory back at once
  if (up) for (const C of [W.HTMLCanvasElement, W.OffscreenCanvas]) if (C) { const get = C.prototype.getContext; C.prototype.getContext = function (kind) { const c = get.apply(this, arguments); if (c && /webgl/.test(kind)) gls.add(c); return c; }; }

  /* the page's own clock. While somebody else has the session this page stands still; and in a frame that loads, a browser that gives no
     pictures to pages while VR runs must not stop the loading: after a tenth of a second without one we go on by ourselves, and from then on at once (Edgework loads
     in more than a hundred steps), until a picture comes after all */
  let held = false, eager = !!up, alone = false, tick = 0, timer = 0, job = 1e9; const jobs = new Map();
  function clock() {
    const raf = W.requestAnimationFrame, caf = W.cancelAnimationFrame; if (raf.vrpass) return;
    const run = (n, t) => { if (n !== tick) return; tick++; clearTimeout(timer); if (held) return; const list = [...jobs.values()]; jobs.clear(); for (const f of list) try { f(t); } catch (e) { setTimeout(() => { throw e; }); } };
    clock.arm = () => { const n = tick; raf.call(W, (t) => { alone = false; run(n, t); }); clearTimeout(timer); if (eager) timer = setTimeout(() => { alone = true; run(n, now()); }, alone ? 8 : 100); };
    W.requestAnimationFrame = function (f) { const id = ++job; jobs.set(id, f); if (jobs.size === 1 && !held) clock.arm(); return id; }; W.requestAnimationFrame.vrpass = true;
    W.cancelAnimationFrame = function (id) { if (!jobs.delete(id)) caf.call(W, id); };
  }
  if (up) clock();
  function still(on, sure) {
    clock(); if (held === on && !sure) return; held = on; tick++; clearTimeout(timer);
    if (on) {
      for (const c of tones) if (c.state === 'closed') tones.delete(c); else { const m = mute.get(c); hushed.push(() => { if (m.want && c.state !== 'closed') m.on.call(c).catch(() => {}); }); m.off.call(c).catch(() => {}); }
      for (const e of new Set([...document.querySelectorAll('video,audio'), ...[...films].map((r) => r.deref()), ...(the(hooks.media) || [])])) if (e && !e.paused) { hushed.push(() => play.call(e).catch(() => {})); e.pause(); }
    } else { for (const f of hushed.splice(0)) f(); if (jobs.size) clock.arm(); }
  }
  function gone() { for (const c of tones) if (c.state !== 'closed') c.close().catch(() => {}); for (const g of gls) { const x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } }

  // ═══ the session, while this page has it: everything that is hung on it is written down, so that it can all be taken off again ═══
  let cur = null, hooks = {}; const OWN = ['addEventListener', 'removeEventListener', 'requestAnimationFrame', 'cancelAnimationFrame', 'updateTargetFrameRate', 'end'];
  const own = (s, k, v) => Object.defineProperty(s, k, { value: v, configurable: true, writable: true }), big = (o) => !!(o && (o === true || o.capture)), call = (s, h, e) => { try { typeof h.fn === 'function' ? h.fn.call(s, e) : h.fn.handleEvent(e); } catch (x) { console.error(x); } };
  function wrap(s, given) {
    if (given) for (const k of OWN) delete s[k];      // what a page left on it that went without a word. (A session fresh from the browser is left as it is: some bring their own functions along)
    const B = {}; for (const k of OWN) B[k] = s[k]; const L = { s, B, heard: [], asked: new Set(), rate: s.frameRate, tell: given, fresh: given };      // fresh: a start that fails says so by ending VR; that must not reach the headset
    own(s, 'addEventListener', (type, fn, o) => { if (fn && !L.heard.some((h) => h.type === type && h.fn === fn && big(h.o) === big(o))) L.heard.push({ type, fn, o }); if (type === 'inputsourceschange' && given && !L.tell) setTimeout(() => { if (cur === L && L.heard.some((h) => h.fn === fn)) call(s, { fn }, hands(L)); }); return B.addEventListener.call(s, type, fn, o); });
    own(s, 'removeEventListener', (type, fn, o) => { L.heard = L.heard.filter((h) => !(h.type === type && h.fn === fn && big(h.o) === big(o))); return B.removeEventListener.call(s, type, fn, o); });
    own(s, 'requestAnimationFrame', (f) => { const id = B.requestAnimationFrame.call(s, (t, frame) => { L.asked.delete(id); if (cur !== L) return; if (L.tell) announce(L); f(t, frame); }); L.asked.add(id); return id; });
    own(s, 'cancelAnimationFrame', (id) => { L.asked.delete(id); B.cancelAnimationFrame.call(s, id); });
    own(s, 'end', () => { if (L.fresh) { L.fresh = 'no'; return Promise.resolve(); } return B.end.call(s); }); if (B.updateTargetFrameRate) own(s, 'updateTargetFrameRate', (r) => { L.rated = true; return B.updateTargetFrameRate.call(s, r); });
    L.over = () => { if (cur === L) { cur = null; rest(); level(); if (anew) setTimeout(anew, 1500, 0); } }; B.addEventListener.call(s, 'end', L.over); cur = L; level();
  }
  // the browser tells of the hands only once, at the very start. Whoever gets the session later hears of them from us, with the first picture
  const hands = (L) => Object.assign(new Event('inputsourceschange'), { session: L.s, added: [...L.s.inputSources], removed: [] });
  function announce(L) { L.tell = false; const e = hands(L); for (const h of [...L.heard]) if (h.type === 'inputsourceschange') call(L.s, h, e); }
  function release() {
    const L = cur; if (!L) return; const { s, B } = L; clock(); held = P.passing = true;      // (from here on nothing of this page runs or sounds any more)
    own(s, 'end', () => Promise.resolve());
    try { const e = Object.assign(new Event('end'), { session: s, passing: true }); for (const h of [...L.heard]) if (h.type === 'end') call(s, h, e); } finally { P.passing = false; }
    for (const id of L.asked) B.cancelAnimationFrame.call(s, id); for (const h of L.heard) B.removeEventListener.call(s, h.type, h.fn, h.o); B.removeEventListener.call(s, 'end', L.over); for (const k of OWN) delete s[k];
    if (L.rated && L.rate && s.frameRate !== L.rate) try { const p = B.updateTargetFrameRate.call(s, L.rate); if (p && p.catch) p.catch(() => {}); } catch (e) { /* the headset's own rate */ }
    cur = null; rest(); level(); letGo(); still(true, true);
  }
  // three.js forgets the picture it drew into without giving its memory back: some hundred megabytes for every visit
  let canvas = null; function letGo() { const R = tapped, t = canvas; canvas = null; if (!R || !t || !t.isXRRenderTarget) return; try { const q = R.properties.get(t); if (!q.__hasExternalTextures) return; R.properties.get(t.texture).__webglTexture = undefined; t.dispose(); } catch (e) { console.warn('VRPASS', e); } }
  // would the browser take this page's picture? Asked before anything is given away
  async function probe(s) { const R = the(hooks.renderer), g = R.getContext(); if (g.isContextLost()) throw new Error('no picture'); if (g.makeXRCompatible) await g.makeXRCompatible(); if (s.renderState.layers !== undefined && W.XRWebGLBinding) new W.XRWebGLBinding(s, g); else new W.XRWebGLLayer(s, g, { framebufferScaleFactor: 0.1, antialias: false, depth: false, stencil: false }); }
  async function take(s) {
    still(false); eager = false; wrap(s, true); tap(); go('first'); let ok; try { ok = await Promise.race([Promise.resolve(hooks.take(s)), sleep(12000).then(() => false)]); } catch (e) { rest(); throw e; }
    const R = tapped, no = cur && cur.fresh === 'no'; if (cur) cur.fresh = false; if (no || ok === false || !R || !R.xr.isPresenting || R.xr.getSession() !== s) { rest(); throw new Error('the session was not taken'); } W.focus(); return fadeIn();
  }

  // ═══ the picture in between: the old world goes dark, a small quiet place with the name of the next one, black, the new world comes up ═══
  let tapped = null, set = null, loop = null, phase = '', since = 0, spun = 0, ran = 0, K = null, card = null, done = null, far = 0, line = 0; const the = (x) => (typeof x === 'function' ? x() : x);
  function tap() { const R = the(hooks.renderer); if (!R || R === tapped) return; tapped = R; const was = R.xr.setAnimationLoop; set = (f) => was.call(R.xr, f); R.xr.setAnimationLoop = (f) => { loop = f; if (!phase) set(f); }; }
  function go(p) { phase = p; since = now(); ran = -1; if (done) { done(); done = null; } if (set) set(spin); }
  function rest() { if (!phase) return; phase = ''; card = null; if (done) { done(); done = null; } if (set) set(loop); }
  const until = (ms) => Promise.race([new Promise((r) => { done = r; }), sleep(ms)]);      // a headset that lies on the table draws nothing: then we do not wait for pictures
  function build() {
    const T = W.THREE, flat = (o) => new T.MeshBasicMaterial(Object.assign({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: T.DoubleSide }, o));
    const mesh = (g, m, n, to) => { const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = n; to.add(o); return o; }; K = { scene: new T.Scene(), cam: new T.PerspectiveCamera(70, 1, 0.05, 100), room: new T.Group(), card: new T.Group() };
    K.dark = mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { k: { value: 0 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform float k; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, k); }' }), 1, K.scene);
    K.ring = mesh(new T.RingGeometry(1.98, 2, 90).rotateX(-Math.PI / 2), flat({ color: 0x7f93b8 }), 2, K.room); const at = []; for (let i = 0; i < 46; i++) { const a = i * 2.39996, y = ((i * 7) % 46) / 46; at.push(Math.cos(a) * (3.2 + (i % 5) * 0.5), 0.15 + y * 3.1, Math.sin(a) * (3.2 + (i % 5) * 0.5)); }
    K.dust = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(at, 3)), new T.PointsMaterial({ color: 0x9fb2d6, size: 0.028, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); K.dust.frustumCulled = false; K.dust.renderOrder = 2; K.room.add(K.dust);
    K.page = document.createElement('canvas'); K.page.width = 1024; K.page.height = 256; K.words = new T.CanvasTexture(K.page); K.words.colorSpace = T.SRGBColorSpace; K.text = mesh(new T.PlaneGeometry(0.96, 0.24), flat({ map: K.words }), 4, K.card); K.pic = mesh(new T.PlaneGeometry(1, 1), flat({}), 3, K.card); K.pic.visible = false;
    K.edge = mesh(new T.PlaneGeometry(0.482, 0.034), flat({ color: 0xdfe8fb }), 3, K.card); K.bed = mesh(new T.PlaneGeometry(0.476, 0.028), flat({ color: 0x0b0f1c }), 4, K.card); K.way = mesh(new T.PlaneGeometry(0.464, 0.016).translate(0.232, 0, 0), flat({ color: 0xdfe8fb }), 5, K.card); K.way.position.x = -0.232; K.edge.position.y = K.bed.position.y = K.way.position.y = -0.15; K.scene.add(K.room, K.card);
  }
  function write(a, b, plate) { const c = K.page.getContext('2d'), F = hooks.font || 'sans-serif'; c.clearRect(0, 0, 1024, 256); if (plate) { c.fillStyle = 'rgba(6, 8, 14, 0.88)'; c.beginPath(); (c.roundRect || c.rect).call(c, 4, b ? 28 : 66, 1016, b ? 206 : 124, 28); c.fill(); } c.textAlign = 'center'; c.textBaseline = 'middle'; const put = (t, y, px, col) => { c.fillStyle = col; do { c.font = px + 'px ' + F; px -= 2; } while (px > 16 && c.measureText(t).width > (plate ? 930 : 980)); c.fillText(t, 512, y); }; if (a) put(a, b ? 92 : 128, 72, '#eef3ff'); if (b) put(b, 184, 44, '#aab8d6'); K.words.needsUpdate = true; }
  function show(o) {
    if (!K) build(); write(o.name || '', o.jp || ''); K.pic.visible = false; K.pic.src = o.picture || ''; if (!o.picture) return; const src = o.picture;
    new W.THREE.TextureLoader().load(src, (t) => { if (!K || K.pic.src !== src || !t.image) return t.dispose(); t.colorSpace = W.THREE.SRGBColorSpace; const a = t.image.width / t.image.height || 1, h = 0.36; if (K.pic.material.map) K.pic.material.map.dispose(); K.pic.material.map = t; K.pic.material.needsUpdate = true; K.pic.scale.set(h * a, h, 1); K.pic.position.y = 0.32; K.pic.visible = true; }, undefined, () => {});
  }
  // the small place stands where the player looks at that moment, and then stays there
  function stand(f, R, high) { const sp = R.xr.getReferenceSpace(), p = f && sp && f.getViewerPose(sp); if (!p) return false; const m = p.transform.matrix, up9 = Math.abs(m[9]) > 0.9, x = up9 ? m[4] * Math.sign(m[9]) : -m[8], z = up9 ? m[6] * Math.sign(m[9]) : -m[10], n = Math.hypot(x, z) || 1, px = m[12], py = m[13], pz = m[14]; K.room.position.set(px, 0, pz); K.card.position.set(px + x / n * 1.5, py + (high || -0.08), pz + z / n * 1.5); K.card.lookAt(px, py + (high || -0.08), pz); return true; }
  function spin(t, f) {
    const R = tapped, T = W.THREE, rt = R.getRenderTarget(), ms = now(), k = (ms - since) / 1000, dt = Math.min(0.05, (ms - spun) / 1000); spun = ms; ran = ran < 0 ? 0 : ran + dt; if (rt && rt.isXRRenderTarget) canvas = rt; if (!K) build(); let world = false, dark = 1, room = 0, words = 0, end = null;
    if (phase === 'out') { world = true; dark = Math.min(1, ran / 0.3); if (dark === 1) end = () => { go('wait'); }; }
    else if (phase === 'wait') { if (!card) card = stand(f, R) ? 1 : 0; room = Math.min(1, Math.max(0, k - (K.quiet ? 0.6 : 0)) / 0.35); words = K.quiet ? 0 : room; }
    else if (phase === 'black') { room = K.quiet ? 0 : Math.max(0, 1 - k / 0.18); words = room; if (k > (K.quiet ? 0.02 : 0.2)) end = () => { if (done) { done(); done = null; } }; }
    else if (phase === 'first') { if (k > 0.6) { if (!card) card = stand(f, R) ? 1 : 0; room = Math.min(1, (k - 0.6) / 0.4); } }      // a start that takes a moment longer: at least the floor
    else if (phase === 'in') { world = true; dark = 1 - Math.min(1, ran / 0.45); if (dark === 0) end = rest; }
    else if (phase === 'sorry') { world = true; dark = 1 - Math.min(1, k / 0.45); if (!line) { line = 1; stand(f, R, -0.02); } words = Math.min(1, k / 0.4, (4 - k) / 0.5); if (k > 4) end = rest; }
    if (world && loop) loop(t, f); const P0 = phase; if (!P0) return;      // the world itself may have ended VR just now
    K.dark.visible = world && dark > 0; K.dark.material.uniforms.k.value = dark; K.room.visible = room > 0; K.ring.material.opacity = 0.30 * room; K.dust.material.opacity = 0.42 * room; K.card.visible = words > 0; K.text.material.opacity = words; K.pic.material.opacity = words;
    K.edge.visible = K.bed.visible = K.way.visible = phase !== 'sorry'; if (K.bed.visible) { far += (P.far - far) * (1 - Math.exp(-4 * dt)); K.edge.material.opacity = K.bed.material.opacity = K.way.material.opacity = words; K.way.scale.x = Math.max(0.015, Math.min(1, far)); } if (phase === 'sorry') { K.pic.visible = false; }
    const keep = R.autoClear, auto = R.xr.cameraAutoUpdate, col = R.getClearColor(new T.Color()), a = R.getClearAlpha(), X = R.xr.getCamera(); R.setRenderTarget(rt); R.xr.cameraAutoUpdate = true; if (!world) { R.setScissorTest(false); R.setClearColor(0, 1); R.clear(true, true, true); } R.autoClear = false;
    if (X.near > 0 && X.far > X.near) { K.cam.near = X.near; K.cam.far = X.far; } if (!world || K.dark.visible || words > 0) R.render(K.scene, K.cam);      // also when it is all black: only a drawn scene reaches the headset, an empty clear does not
    R.setClearColor(col, a); R.autoClear = keep; R.xr.cameraAutoUpdate = auto; if (P.seen) P.seen(phase, dark, k); if (end) end();
  }
  async function fadeOut(o) { tap(); card = null; line = 0; far = 0; P.far = 0; show(o); K.quiet = !!o.quiet; go('out'); await until(1500); if (phase === 'out') go('wait'); }
  async function toBlack() { if (phase !== 'wait') return; const k = K.quiet ? 0 : since + 900 - now(); if (k > 0) await sleep(k); if (phase !== 'wait') return; go('black'); await until(900); await sleep(0); }      // the last black picture has to be on its way before anything is taken apart
  function fadeIn() { if (phase === 'first') go('in'); }
  function sorry(jp) { if (!K) build(); write('It did not open. Try again.', jp ? 'うまくいきませんでした。もう一度どうぞ。' : '', true); line = 0; go('sorry'); if (hooks.again) try { hooks.again(); } catch (e) { console.error(e); } }

  // ═══ the host: it asked for the session, so it stays, and it leads everybody from place to place ═══
  let H = null; const same = (a, b) => { const x = new URL(a, location.href), y = new URL(b, location.href); return x.origin === y.origin && x.pathname.replace(/index\.html$/, '') === y.pathname.replace(/index\.html$/, ''); };
  const me = { release, take, probe, fadeOut, toBlack, sorry, join, gone };
  function mine(s, h) {
    if (s && s.window) { hooks = Object.assign({}, hooks, h); return s; }      // VR on the screen (vr-window.js): there is no headset to hand on, the next place opens as a page
    hooks = Object.assign({}, hooks, h); if (h && h.loop) loop = h.loop; if (h) P.loud(h.loud); tap(); if (cur && cur.s === s) return s;
    if (!up && !(H && H.s === s)) { H = P.hosts = { s, has: me, trail: [{ url: location.href.split('#')[0], home: true }], frame: null, next: null, busy: false }; s.addEventListener('end', ended); }
    wrap(s, false); return s;
  }
  function ended() {      // the player took VR off, or the headset did
    const h = H; if (!h) return; H = P.hosts = null; if (h.next) { drop(h.next); h.next = null; if (h.wake) h.wake('ended'); }
    if (!h.frame) { if (h.busy && hooks.again) setTimeout(() => { try { hooks.again(); } catch (e) { console.error(e); } }); return; }      // on the way out, and VR ended: this place is in use again
    const top = h.trail[h.trail.length - 1];
    say('left VR in', top.page); const u = new URL(top.page, location.href); u.search = u.hash = ''; if (P.stay) return; home(/\/space\/$/.test(u.pathname) && ours() ? front() : u.href);      // (the sky is odaroo.co in VR: whoever takes the headset off there is on that page)
  }
  const front = () => (navigator.onLine === false ? sky().replace(/\/space\/.*$/, '/') : P.FRONT);      // odaroo.co itself; without a line the same page beside the games, which is kept on the device
  const ours = () => /(^|\.)odaroo\.co$/i.test(location.hostname), home = (url) => { try { W.top.location.href = url; } catch (e) { location.href = url; } };
  // the sky stands beside the games, whichever of our hosts this page is on
  const sky = () => location.protocol + '//' + location.host.replace(/^inkville\./, 'play.') + (/\/play\//.test(location.pathname) ? '/play' : '') + '/space/?vr&from=' + ((/([\w-]+)\/(?:index\.html)?$/.exec(location.pathname) || [])[1] || 'inkville');
  function drop(F) { try { F.kit && F.kit.gone(); } catch (e) { /* it is not there any more */ } F.kit = null; F.el.remove(); }
  // a page of a sister host: everybody who has a part in it has to say that they belong together, from the outermost page to the frame
  function sisters(u) { if (u.origin === location.origin) return true; const d = common(); if (!d || u.hostname.split('.').slice(1).join('.') !== d || u.protocol !== location.protocol || W.originAgentCluster) return false; if (family) return family === d; const F = H.frame; try { if (F && F.kit && !F.kit.join(d)) return false; } catch (e) { return false; } let round = null; try { round = parent !== W && (parent.VRPASS || parent.ODA_SPACE); } catch (e) { /* somebody else's page around ours: it takes no part */ } if (round && !(round.join && round.join(d))) return false; return join(d); }
  // play.…/inkville/ is only a window onto inkville.…: in our frame that page is opened itself, and the address the player knows is kept for when VR ends
  function straight(o) { const u = new URL(o.url), m = /^\/inkville\/(index\.html)?$/.test(u.pathname) && /^play\./.test(u.host); if (m && u.host === location.host.replace(/^inkville\./, 'play.')) { o.page = u.origin + '/inkville/'; u.host = u.host.replace(/^play\./, 'inkville.'); u.pathname = '/'; o.url = u.href; } return o; }
  const near = (url) => { const u = new URL(url); return u.origin === location.origin || !W.originAgentCluster && !!common() && u.protocol === location.protocol && u.hostname.split('.').slice(1).join('.') === common(); };
  function mount(u, o) {
    const f = document.createElement('iframe'), F = { el: f, kit: null, page: o.page || u.href }; f.title = o.name || ''; f.allow = 'xr-spatial-tracking; autoplay; fullscreen; gamepad; gyroscope; accelerometer; clipboard-write; web-share; display-capture'; f.allowFullscreen = true; f.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;border:0;margin:0;padding:0;z-index:2147483000;background:#000;opacity:0;pointer-events:none';
    u.searchParams.set(MARK, family || '1'); f.src = u.href; f.addEventListener('load', () => { F.loaded = now(); }); document.documentElement.appendChild(f); return F;      // not into the body: Inkville moves what lies there, and a frame that is moved loads again
  }
  // waiting for the page in the frame: 'ready', or why not
  async function wait(F) {
    const t0 = now(); let n = 0, sign = t0, status = 0, at = null; for (;;) {
      if (!H) return 'ended'; if (F.ready) return 'ready'; if (F.bad) return 'bad'; const t = now(); let ms = 60; try { const w = F.el.contentWindow, q = w.performance.getEntriesByType('resource').length; if (q !== n || F.at !== at) { n = q; at = F.at; sign = t; } status = (w.performance.getEntriesByType('navigation')[0] || {}).responseStatus || status; } catch (e) { /* not a page of ours */ }
      let new1 = false; try { new1 = !!F.el.contentDocument.querySelector('plaintext'); } catch (e) { new1 = !!family && t - F.loaded < 3000; }      // the first visit after an update: that page is about to open itself once more
      if (F.loaded && !F.kit && !new1 && t - Math.max(t0, F.loaded) > 300) return status && status < 400 ? 'stranger' : 'bad'; if (F.trouble && F.loaded && t - sign > 6000) return 'bad'; if (t - t0 > LIMIT && (t - sign > 5000 || t - t0 > 60000)) return 'late';      // a slow headset gets its time as long as the ring still moves on
     
      const k = F.at != null ? 0.35 + 0.6 * F.at : (F.loaded ? 0.5 : 0) + 0.45 * (1 - Math.exp(-(t - t0) / 6000)); try { H.has.far(Math.max(0.04, k)); } catch (e) { /* it draws no ring */ } await Promise.race([sleep(ms), new Promise((r) => { H && (H.wake = r); })]);
    }
  }
  async function travel(to, back) {      // to: { url, name, jp, picture, home }
    if (!H || refused()) return false; if (H.busy) return true; const h = H, was = h.has, u = new URL(to.url, location.href), home = to.home || same(u.href, h.trail[0].url), t0 = now(); if (!home && !sisters(u)) return false; h.busy = true; let F = null, why = 'ready', next = me; const rec = { to: u.pathname, home }; P.trips.push(rec);
    try {
      say('go', u.href); await was.fadeOut(Object.assign({ quiet: home }, to)); rec.dark = Math.round(now() - t0); if (!H) return true;
      // all our pages carry this file: one that stands there without it has lost it on the way (a weak line), so the page is fetched once more before VR is given up
      if (!home) for (let n = 0; n < 2; n++) { F = h.next = mount(u, to); why = await wait(F); next = F.kit; if (why !== 'stranger' || n || !H) break; say('once more', u.href); drop(F); }
      rec.loaded = Math.round(now() - t0); say(why, u.href); if (!H) return true;
      let slip = null; if (why === 'ready') try { await next.probe(h.s); } catch (e) { why = 'refused'; slip = e; say(String(e)); } if (!H) return true;
      if (why !== 'ready') { h.next = null; if (F) drop(F); if (why === 'refused') no(slip); if (why === 'stranger') { was.calm(); return false; } was.sorry(to.jp); return true; }
      await was.toBlack(); if (!H) return true; const t1 = now(); was.release(); const old = h.frame;
      try { h.has = next; if (F) F.el.style.opacity = 1; await next.take(h.s); } catch (e) {      // the browser, or the game, said no after all: everybody back to where they were
        say('refused', String(e)); console.warn('VRPASS', e); no(e); if (!H) return true; try { next.release(); } catch (x) { /* it never had it */ } h.has = was; h.next = null; if (F) drop(F); await was.take(h.s); was.sorry(to.jp); return true;
      }
      rec.gap = Math.round(now() - t1); rec.all = Math.round(now() - t0); if (!H) return true; h.next = null; h.frame = F; if (F) { F.el.style.pointerEvents = ''; try { F.el.focus(); } catch (e) { /* no matter */ } } if (old) drop(old);
      if (back) h.trail.pop(); else h.trail.push({ url: to.url, page: F ? F.page : to.url, name: to.name, jp: to.jp, picture: to.picture }); if (home) h.trail.length = 1; else h.trail[h.trail.length - 1].page = F.page; say('there', u.href); return true;
    } finally { h.busy = false; h.next = null; }
  }
  me.far = (k) => { P.far = Math.max(P.far, k); }; me.calm = () => { if (phase) { phase = ''; go('sorry'); since -= 4000; } };
  // what the pages in the frame ask of the host. (Trouble: a script that did not come is told on the way down only; a missing picture does not matter)
  const door = {
    hello(kit, w) { const F = H && H.next; if (!F || F.el.contentWindow !== w) return false; F.kit = kit; for (const k of ['error', 'unhandledrejection']) w.addEventListener(k, (e) => { const n = e.target && e.target.tagName; if (!n || n === 'SCRIPT') F.trouble = true; }, true); w.addEventListener('pagehide', () => { if (!H || H.frame !== F) return; say('the frame went by itself'); H.frame = null; F.kit = null; F.el.remove(); H.has = me; H.trail.length = 1; me.take(H.s).catch(() => H && H.s.end()); }); return true; },
    ready(kit) { const F = H && H.next; if (F && F.kit === kit) { F.ready = true; if (H.wake) H.wake(); } }, step(kit, k) { const F = H && H.next; if (F && F.kit === kit) F.at = k; }, fail(kit) { const F = H && H.next; if (F && F.kit === kit) { F.bad = true; if (H.wake) H.wake(); } },
    open: (o) => travel(o, false), back(o) { if (!H) return Promise.resolve(false); const t = H.trail; return t.length > 1 ? travel(t[t.length - 2], true) : o && o.url ? travel(o, false) : Promise.resolve(false); }, get can() { return !!H && !refused(); }, get from() { const t = H && H.trail; return t && t.length > 1 ? new URL(t[t.length - 2].url, location.href).pathname : ''; },
  };
  const abs = (o) => { const c = Object.assign({}, o); if (c.url) c.url = new URL(c.url, location.href).href; if (c.picture) c.picture = new URL(c.picture, location.href).href; return c.url ? straight(c) : c; };

  // ═══ every page keeps itself new ═══
  /* A headset or a phone keeps a page open for days, and on a weak line the kept copy stands in for the page: then somebody plays yesterday's game while the new one is out. So a page asks for
     its own number again: a moment after it opens, whenever it comes back into view, after VR and every ten minutes. Is a newer one out, it opens itself again, but only while nobody is playing
     and nothing was pressed in the last seconds; until then it waits. The saves are not touched. The same number is tried again after ten minutes at the earliest: a line that goes on handing
     out the old page must not make it turn in a circle. (Every worker of ours lets a request marked no-store go straight to the server.)
       rest   () => true while nothing is going on here that somebody could lose
       mine   the number of this page. Without it: the one in its own first script, BUILD = '…'
       file, mark   where the newest number stands, and how to find it there. Without them: the page itself */
  let anew = null;
  function newest(o) {
    if (up || anew || !/^https?:$/.test(location.protocol) || !/(^|\.)(odaroo\.(co|test)|localhost)$/.test(location.hostname)) return;
    const mark = o.mark || /\bBUILD = '([\w.]+)'/, find = (t) => (mark.exec(t) || [])[1], mine = o.mine || find([...document.scripts].map((s) => (s.src ? '' : s.textContent)).join('\n')), KEY = 'vrpass.newest:' + location.pathname; if (!mine) return;
    const T = P.newer = { mine, due: '', asked: 0, n: 0 }; let pressed = 0, asking = false; for (const k of ['pointerdown', 'keydown', 'touchstart']) W.addEventListener(k, () => { pressed = Date.now(); }, { capture: true, passive: true });
    P.rest = () => { try { return !cur && !H && !(W.VRWINDOW && VRWINDOW.on) && !!o.rest(); } catch (e) { return false; } };      // nobody plays here just now (js/keep.js asks as well)
    const calm = () => !document.hidden && Date.now() - pressed > 8000 && P.rest();
    const again = () => { if (!T.due || !calm()) return; try { const [n, t] = (sessionStorage.getItem(KEY) || '').split('@'); if (n === T.due && Date.now() - t < 6e5) return; sessionStorage.setItem(KEY, T.due + '@' + Date.now()); if (!sessionStorage.getItem(KEY)) return; } catch (e) { return; } say('a newer build', T.due); location.reload(); };
    anew = async (gap) => {
      if (T.due) return again(); if (asking || document.hidden || cur || H || navigator.onLine === false || Date.now() - T.asked < gap) return; asking = true; T.asked = Date.now(); T.n++;
      try { const r = await fetch(o.file || 'index.html', { cache: 'no-store' }), n = r.ok && !r.redirected && find(await r.text()); if (n && n.localeCompare(mine, undefined, { numeric: true }) > 0) { T.due = n; again(); } } catch (e) { /* no line: the next time */ } asking = false;
    };
    setTimeout(anew, 4000, 0); setInterval(anew, 15000, 6e5); document.addEventListener('visibilitychange', () => anew(2e4)); for (const k of ['focus', 'online', 'pageshow']) W.addEventListener(k, (e) => anew(e.persisted ? 0 : 2e4));
  }

  /* A headset's own browser. Some say so by their name. The Steam Frame's says it is an ordinary Linux computer with an Intel chip, as every browser on Linux does by now: its processor, asked for, gives it away,
     and a browser on Linux that can do VR at all is taken for one too. Once known it is kept, so that the next page knows it before it builds anything */
  const UA = navigator.userAgent, linux = /Linux/i.test(UA) && !/Android/i.test(UA), WORN = 'vrpass.headset', heads = []; let worn = /OculusBrowser|Quest|Pico|Wolvic|MagicLeap|Vive|\bVR\b/i.test(UA) || (linux && /aarch64|\barm/i.test((/Linux [^;)]*/i.exec(UA) || '') + ' ' + (navigator.platform || '')));
  if (linux && !worn) {
    try { worn = localStorage.getItem(WORN) === '1'; } catch (e) { /* a private window */ } const N = navigator, U = N.userAgentData, is = () => { if (worn) return; worn = true; try { localStorage.setItem(WORN, '1'); } catch (e) { /* the same */ } for (const f of heads.splice(0)) f(); };
    if (!worn && U && U.getHighEntropyValues) U.getHighEntropyValues(['architecture']).then((v) => { if (/arm/i.test(v.architecture)) is(); }, () => {}); if (!worn && N.xr && N.xr.isSessionSupported) N.xr.isSessionSupported('immersive-vr').then((ok) => { if (ok) is(); }, () => {});
  }

  const P = (W.VRPASS = {
    headset(fn) { if (fn) { if (worn) fn(); else heads.push(fn); } return worn; },
    /* What a button is called on the controllers in hand. A game sees A, B, X and Y (X and Y on the left hand). The Steam Frame has all four on its RIGHT controller, where B, X and Y arrive as one and the same
       button, B; on its left one there is a D-pad: its lower arm arrives as X, the other three as Y (Valve's page about its input, 2026-12-29). So no place may give B and Y of one hand two different things to do */
    key: (k) => (worn && linux && { X: 'D-pad down', Y: 'D-pad' }[k]) || k,
    FRONT: 'https://odaroo.co/', toFront(end) { const out = () => Promise.resolve().then(end).catch(() => {}).then(() => home(W.VRWINDOW && VRWINDOW.here() && /[?&]from=space\b/.test(location.search) ? sky() : front())); return P.can ? (/\/space\//.test(P.from) ? P.back() : P.open(sky(), { name: 'ODAROO.CO' })).then((ok) => ok || out()) : out(); },
    inner: !!up, passing: false, hosts: null, no: false, log: [], trips: [], far: 0, seen: null, stay: false, door, join, mine, newest, newer: null,
    get busy() { return !!(cur || H); }, get can() { return (up ? up.door : door).can; }, get from() { return (up ? up.door : door).from; }, get arcade() { const f = P.from; return /\/vrlabs\//.test(f) || (!/\/space\//.test(f) && /[?&]from=arcade\b/.test(location.search)); }, get way() { return P.arcade ? ['Back to the arcade', 'アーケードへもどる'] : ['Back to odaroo.co', 'odaroo.co へもどる']; },
    homeward(url, old) { return P.arcade ? (P.can ? P.back({ url, name: 'VR ARCADE' }) : Promise.resolve(false)).then((ok) => ok || old(true)) : P.toFront(() => old(false)); },
    to(url) { try { return P.can && near(abs({ url }).url); } catch (e) { return false; } },
    loud(x, g) { if (g) { if (parts.get(g) !== +x && isFinite(x)) { parts.set(g, +x); glide(g, much(+x)); } return much(+x); } if (x !== undefined && +x !== dB && isFinite(x)) { dB = +x; if (cur) level(); } return much(); },
    wake() { for (const c of tones) if (c.state === 'suspended' && (mute.get(c) || {}).want) mute.get(c).on.call(c).catch(() => {}); },      // a press that never reaches the page (vr-window.js) counts for its sound all the same
    get on() { return !!cur; }, get held() { return held; }, get phase() { return phase; },
    /* A CONTROLLER, OR A BARE HAND? `hand` alone does not tell: in a session that asked for hand tracking SteamVR also reckons the fingers round a held controller, and the source has
       both. A bare hand says so in its name (the standard wants a profile with "hand" in it); one without names is known by having no sticks. Every place asks here, so that a controller
       is a controller whichever way somebody came in (2026-12-29: Edgework, opened from the arcade, saw no controllers; the arcade itself left their sticks and B unread) */
    bare(s) { const l = (s && s.profiles) || [], g = s && s.gamepad; return l.some((n) => /(^|-)hands?(-|$)/.test(n)) || (!!(s && s.hand) && !(g && (l.length || (g.axes && g.axes.length > 1) || (g.buttons && g.buttons.length > 3)))); },
    open(url, o) { try { return (up ? up.door : door).open(abs(Object.assign({}, o, { url }))); } catch (e) { console.warn('VRPASS', e); return Promise.resolve(false); } },
    back(o) { try { return (up ? up.door : door).back(abs(o || {})); } catch (e) { console.warn('VRPASS', e); return Promise.resolve(false); } },
    ready(h) { hooks = Object.assign({}, hooks, h); if (h && h.loop) loop = h.loop; if (h) P.loud(h.loud); if (up) { tap(); up.door.ready(me); } }, step(k) { if (up) up.door.step(me, k); else if (W.VRWINDOW) VRWINDOW.load(k); }, fail() { if (up) up.door.fail(me); },
    test: { announce, get state() { return { cur: !!cur, phase, held, H, jobs: jobs.size, tones: tones.size, gls: gls.size, dB, parts: [...parts].map(([g, x]) => [x, g.gain.value]), knobs: [...tones].filter((c) => c.state !== 'closed').map((c) => knobs.get(c)).filter(Boolean).map((k) => [k.g.gain.value, k.on]) }; } },
  });
  if (up && !up.door.hello(me, W)) { up = null; P.inner = false; }
})();
