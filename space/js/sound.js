/* ODAROO.CO IN VR — what you hear. The page's song goes on (it is the page's own player; opened by itself the space has one of its
   own), and over it a few small sounds, each from its own place in the sky, made here in numbers. The recipes for cartridge, rails and
   lips are the arcade's (../../vrlabs/js/arcade-sound.js), the two chimes are the page's.
     SPACE.sound.play(name, where, pitch, loud)     where = a thing or [x, y, z]
     SPACE.sound.time()    how far the song is, in seconds, or -1        by Odaroo & Co. */
'use strict';
(function () {
  const T = THREE, LAB = window.LAB, SP = window.SPACE, A = LAB.audio, _v = new T.Vector3(), S = (SP.sound = {}); let bus = null, wet = null, noise = null, hum = null;
  const LOUD = [0, 0.34, 0.66, 1], gain = (v) => { const g = A.ctx.createGain(); g.gain.value = v; return g; }, filt = (type, f, q) => { const b = A.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || 0.7; return b; };
  function spot(x, y, z, ref, roll) { const p = A.ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref || 0.6; p.rolloffFactor = roll == null ? 1 : roll; p.maxDistance = 90; if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); return p; }
  function build() {
    if (bus || !A.ctx) return !!bus; const c = A.ctx, R = c.sampleRate, n = R * 3; bus = gain(LOUD[LAB.prefs.sound]); bus.connect(A.out); noise = c.createBuffer(1, n, R); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // out here a sound has a long, thin tail: three seconds, dark at the end
    const len = R * 2.8 | 0, room = c.createBuffer(2, len, R); for (let ch = 0; ch < 2; ch++) { const e = room.getChannelData(ch); let q = 0; for (let i = 0; i < len; i++) { const k = i / len; q += ((Math.random() * 2 - 1) - q) * (0.55 - 0.47 * k); e[i] = q * (1 - k) ** 2.4; } } const v = c.createConvolver(); v.buffer = room; wet = gain(0.22); wet.connect(v); v.connect(bus);
    // the hum of the cartridge you look at: each its own note
    const g = gain(0), l = filt('lowpass', 900), a = c.createOscillator(), b = c.createOscillator(), q = gain(0.35); a.type = b.type = 'triangle'; a.connect(l); b.connect(q).connect(l); l.connect(g); g.connect(bus); g.connect(wet); a.start(); b.start(); hum = { g, a, b }; return true;
  }
  const HUM = [130.81, 146.83, 164.81, 196, 220, 246.94, 293.66, 329.63, 392, 440, 493.88, 587.33]; S.note = (i) => HUM[i % 12];
  S.hum = (i, k) => { if (!build() || !hum) return; const t = A.ctx.currentTime; hum.a.frequency.setTargetAtTime(HUM[i % 12], t, 0.04); hum.b.frequency.setTargetAtTime(HUM[i % 12] * 1.5, t, 0.04); hum.g.gain.setTargetAtTime(k * 0.05, t, 0.08); };
  function hiss(t, d, f0, f1, q, v, o, type) { const c = A.ctx, s = c.createBufferSource(), b = filt(type || 'bandpass', f0, q), g = c.createGain(); s.buffer = noise; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.02, d * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(b).connect(g).connect(o); s.start(t, Math.random() * 1.5); s.stop(t + d + 0.02); }
  function tone(t, d, f0, f1, v, o, type, at) { const c = A.ctx, s = c.createOscillator(), g = c.createGain(); s.type = type || 'sine'; s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (at || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(g).connect(o); s.start(t); s.stop(t + d + 0.02); }
  const PAGE = { connect: [[1318.5, 0, 0.16, 'triangle', 0.16], [1975.5, 0.075, 0.9, 'triangle', 0.15], [3951, 0.075, 0.6, 'sine', 0.05], [2637, 0.16, 0.7, 'sine', 0.05]], coin: [[783.99, 0, 0.11, 'triangle', 0.14], [1174.66, 0.07, 0.13, 'square', 0.07], [1479.98, 0.14, 0.52, 'triangle', 0.14], [1479.98, 0.14, 0.42, 'square', 0.037], [2959.96, 0.14, 0.34, 'sine', 0.033]] }, page = (k) => (t, o) => PAGE[k].forEach(([f, a, d, y, v]) => tone(t + a, d, f, f, v * 0.41, o, y));
  const ONE = {
    connect: page('connect'), coin: page('coin'),
    take(t, o, p) { hiss(t, 0.05, 2600 * p, 1700 * p, 2.5, 0.5, o); tone(t, 0.05, 420 * p, 300 * p, 0.12, o, 'triangle'); tone(t + 0.05, 0.12, 880 * p, 1180 * p, 0.05, o, 'triangle'); },
    tick(t, o, p) { hiss(t, 0.018, 4200 * p, 3600 * p, 3, 0.16, o); }, rail(t, o, p) { hiss(t, 0.014, 3400 * p, 2800 * p, 5, 0.45, o); },
    clunk(t, o) { hiss(t, 0.03, 1500, 900, 2, 1.0, o); tone(t, 0.16, 118, 58, 0.9, o); hiss(t + 0.055, 0.03, 3400, 2500, 5, 0.8, o); tone(t + 0.055, 0.22, 1730, 1690, 0.05, o, 'triangle'); tone(t + 0.06, 0.12, 190, 120, 0.35, o, 'triangle'); },
    blow(t, o) { hiss(t, 0.42, 900, 2600, 0.8, 0.55, o); hiss(t + 0.02, 0.36, 4200, 6000, 0.7, 0.18, o); }, fly(t, o, p) { hiss(t, 0.5, 380 * p, 1500 * p, 1.4, 0.30, o); }, home(t, o, p) { hiss(t, 0.7, 1200 * p, 420 * p, 1.4, 0.16, o); },
    // a tile that turns over; a star that falls; something found; one world touched
    tile(t, o, p) { hiss(t, 0.02, 2200 * p, 1500 * p, 3, 0.5, o); tone(t, 0.07, 659.25 * p, 659.25 * p, 0.05, o, 'square'); tone(t + 0.03, 0.12, 1318.5 * p, 1318.5 * p, 0.03, o); },
    star(t, o, p) { hiss(t, 0.9, 5200 * p, 1500 * p, 1.2, 0.05, o); tone(t, 0.8, 2093 * p, 1046.5 * p, 0.012, o); }, found(t, o, p) { [523.25, 659.25, 783.99, 987.77, 1318.5].forEach((f, i) => tone(t + i * 0.075, 0.9 - i * 0.08, f * p, f * p, 0.055, o, 'triangle')); },
    world(t, o, p) { tone(t, 0.9, 261.63 * p, 261.63 * p, 0.09, o, 'triangle'); tone(t + 0.02, 0.7, 392 * p, 392 * p, 0.05, o); tone(t + 0.05, 0.5, 784.9 * p, 784.9 * p, 0.02, o); }, ting(t, o) { for (const [f, v, d] of [[2217, 0.06, 1.4], [3322, 0.04, 1.1], [5274, 0.025, 0.7], [7040, 0.012, 0.4]]) tone(t, d, f, f, v, o); hiss(t, 0.05, 6000, 4800, 2, 0.12, o); }, boing(t, o, p) { tone(t, 0.32, 180 * p, 420 * p, 0.16, o, 'triangle'); tone(t + 0.02, 0.26, 360 * p, 830 * p, 0.05, o); },
    // the whale: two long calls that slide, far away and very large. The rower's answer; a small yawn
    whale(t, o) { for (const [a, f0, f1, d, v] of [[0, 148, 262, 1.5, 0.10], [1.35, 262, 196, 1.3, 0.09], [2.7, 175, 330, 1.7, 0.09], [4.1, 330, 220, 1.6, 0.07]]) { tone(t + a, d, f0, f1, v, o, 'sine', 0.35); tone(t + a, d, f0 * 2.01, f1 * 2.0, v * 0.35, o, 'sine', 0.4); tone(t + a, d, f0 * 3.0, f1 * 3.02, v * 0.10, o, 'triangle', 0.5); } },
    oar(t, o, p) { hiss(t, 0.30, 900 * p, 420 * p, 0.8, 0.10, o); hiss(t + 0.12, 0.22, 2300 * p, 1200 * p, 0.7, 0.05, o); }, hello(t, o) { [783.99, 1046.5, 1318.5].forEach((f, i) => tone(t + i * 0.13, 0.5, f, f * 1.004, 0.06, o, 'triangle')); }, yawn(t, o) { tone(t, 0.55, 420, 620, 0.05, o, 'triangle', 0.12); tone(t + 0.45, 0.7, 620, 330, 0.05, o, 'triangle', 0.08); }, zz(t, o) { tone(t, 0.5, 210, 170, 0.03, o, 'triangle', 0.12); },
  };
  const LEVEL = { take: 3.7, tick: 6.7, rail: 7.4, clunk: 1, blow: 1.35, fly: 4.7, home: 3.7, connect: 2.2, coin: 2.2, tile: 2.4, star: 3, found: 2, world: 1.9, ting: 1.8, boing: 2, whale: 2.6, oar: 3, hello: 2.4, yawn: 3, zz: 4 };
  S.play = function (name, where, pitch, loud) {
    S.last = name; (S.count = S.count || {})[name] = (S.count[name] || 0) + 1; if (LAB.asleep || !build() || A.ctx.state !== 'running' || !ONE[name]) return; const c = A.ctx; if (Array.isArray(where)) _v.fromArray(where); else if (where && where.getWorldPosition) where.getWorldPosition(_v); else if (where) _v.copy(where); else LAB.camera.getWorldPosition(_v);
    try { const d = _v.distanceTo(LAB.camera.getWorldPosition(new T.Vector3())), g = gain((loud == null ? 1 : loud) * (LEVEL[name] || 1)), p = spot(_v.x, _v.y, _v.z, d > 4 ? d * 0.55 : 0.55); g.connect(p).connect(bus); g.connect(wet); ONE[name](c.currentTime + 0.004, g, pitch || 1); setTimeout(() => { g.disconnect(); p.disconnect(); }, 7500); } catch (e) { /* a busy chip */ }
  };

  // ═══ the song ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
  let el = null, own = false, was = 1; const H = SP.host;
  S.song = function () { if (el) return el; if (H && H.song) { el = H.song(); was = H.loud || (el ? el.volume : 1); } if (!el) { el = new Audio('../audio/catchphrases-and-misunderstandings.mp3'); el.loop = true; el.preload = 'auto'; own = true; } return el; };
  S.begin = function () { const e = S.song(); if (own && e.paused && LAB.prefs.music) { const p = e.play(); if (p) p.catch(() => {}); } S.volume(); };
  // in VR the song is as loud as all our places (its own player is turned by ../../vrlabs/js/vr-pass.js, the page's player here)
  S.volume = function () { const e = S.song(), P = window.VRPASS; if (e) { if (own) { e.volume = LOUD[LAB.prefs.music]; } else e.volume = Math.min(1, (P && P.on ? P.loud() : was) * LOUD[LAB.prefs.music]); } if (bus) bus.gain.setTargetAtTime(LOUD[LAB.prefs.sound], A.ctx.currentTime, 0.05); }; LAB.onPrefs = S.volume;
  S.end = function () { if (hum) hum.g.gain.setTargetAtTime(0, A.ctx.currentTime, 0.05); if (el && !own) el.volume = was; else if (el) el.pause(); };
  S.sleep = function (on) { if (own && el) { if (on) el.pause(); else S.begin(); } };
  S.time = () => (el && !el.paused && !el.ended ? el.currentTime : -1);
  // the two numbers the sky moves with: read off the song's own list (js/beat.js), so nothing has to listen
  const C64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', B = SP.BEAT, un = (s) => Uint8Array.from(s, (c) => C64.indexOf(c)), low = un(B.low), air = un(B.air); let lo = 0, ai = 0;
  S.frame = function (dt) { const t = S.time(); let a = 0, b = 0; if (t >= 0 && LAB.prefs.music) { const x = t * B.per + 0.6, i = x | 0, f = x - i, n = low.length; a = (low[i % n] * (1 - f) + low[(i + 1) % n] * f) / 63; b = (air[i % n] * (1 - f) + air[(i + 1) % n] * f) / 63; } lo = a > lo ? LAB.damp(lo, a, 38, dt) : LAB.damp(lo, a, 7, dt); ai = b > ai ? LAB.damp(ai, b, 40, dt) : LAB.damp(ai, b, 8, dt); SP.U.beat.value = lo * lo; SP.U.air.value = ai; };
})();
