/* ============================================================================
   PADLINK — every controller, in every Odaroo & Co. game (Odaroo, 2026-10-29).

   "make sure that every game… works with the Steam controllers… regardless of any type of controller
   that is connected… the B button should correspond to the B button on the screen… whenever you press
   these, you get to see your button being pressed on the screen with a gamepad HUD."

   ⚠ ONE FILE, COPIED UNCHANGED into each game (like app-shell.js): play/js/ (the arcade ring),
   js/ (Inkville), lunatide/js/, play/chromeanimals/js/, play/vrlabs/js/, play/ringfall/js/.
   Edit play/js/padlink.js, then copy it to the rest. Configure it BEFORE it loads with
   window.PADLINK_CFG = { keys, dpadToStick, tone, place, caps, font, hush, use, menu, rumble } — every field optional.

   FOUR THINGS IT DOES:
   1. ANY CONTROLLER READS AS A STANDARD ONE. navigator.getGamepads() is wrapped: every pad comes back
      shaped like the W3C "standard" layout (A=0 B=1 X=2 Y=3 LB=4 RB=5 LT=6 RT=7 SELECT=8 START=9
      L3=10 R3=11, d-pad 12-15, sticks on axes 0-3), whatever the browser made of it. A pad the browser
      could not map ('' mapping — a Steam Input virtual pad on Linux, an odd Bluetooth pad) is translated:
      its d-pad may be a HAT — axes 6/7 (Linux) or a single POV axis 9 (Windows DirectInput) — and its
      Back/Start sit at 6/7. So the games' own controller code works unchanged. VR controllers
      ('xr-standard') are passed through untouched and sorted last, so "the first pad" is a hand-held one.
   2. A PRESS IS AN EVENT. PADLINK.on('press'|'release', fn(k)) with k one of
      up down left right A B X Y L R START SELECT — for pages that had no controller code at all.
      cfg.keys turns presses into keyboard events too (d-pad → arrows, A → Enter, B → Escape…), for a
      page that already speaks keyboard. cfg.keys may be a function, asked on every press.
   3. THE VIEW (drawn again 2026-12-29: "make it look nicer… whatever is input is pressed directly… toggle this
      on and off… adjust the opacity and all that, but in the settings only… all games"). A small controller in a
      corner of the screen: every button lights as it goes down, the sticks lean and the triggers fill as far as
      they are pushed. Whoever plays on the keyboard sees the keys instead; it changes over by itself.
      ⚠ HIDDEN UNTIL IT IS SWITCHED ON, and only a game's own Settings page may switch it: PADLINK.view.get(k),
      .set(k, v) with k one of on, alpha (0.2-1), size (0.75 | 1 | 1.35), place (left | middle | right). One choice
      for all the games of an address (localStorage 'odaroo.padview'). PADLINK.face(el) puts a live controller into
      a page (a "Controller" screen). cfg.tone = the colour of a pressed button, cfg.place = its corner in this game,
      It is the controller that is really there (2026-12-29: "keep the actual buttons, colors, and designations"): PlayStation's
      symbols, Xbox's coloured letters, Nintendo's own letters in their own places, by the maker's number in its id; without a
      maker's logo. cfg.use = { A: 'Jump', X: 'Ring', move: 'Walk', keys: [['SPACE', 'Jump']] } (or a function that hands out
      one such object per situation): only these stand out and say what they do, the others step back. cfg.menu() = true while
      a menu is open: there Nintendo's A and B count by their letter. PADLINK.name('A'), .key('A') and .kind() for a game's own
      lines ("press ✕").
      cfg.caps = two more keys of this game for the board ([code, label]), cfg.font, cfg.hush() = true while what is
      typed is nobody's business (a PIN); a text field is never shown.
   4. THE RUMBLE (2026-12-29: "if you're able to detect that the controller has a rumbling feature, please add those
      in… when you get hurt, you feel the vibrating controller"). PADLINK.rumble.play(strong, weak, ms) with 0-1 for the
      heavy and the light motor, or .feel('hurt' | 'hit' | 'land' | 'tick' | 'boom' | 'win'). It asks the controller
      itself whether it has motors (.can()), shakes only the one somebody is playing with (not one that lies on the table
      while the keyboard is used), a small tremble never cuts a big one short, and nothing happens without one. The switch:
      .get() / .set(true | false), kept per game; a game with a switch of its own passes cfg.rumble = () => true | false.
   ⚠ The Steam button itself belongs to Steam: no web page ever receives it.
   ============================================================================ */
(function () {
  'use strict';
  if (window.PADLINK) return;
  const CFG = window.PADLINK_CFG || {};
  const nav = navigator;
  const nGP = nav.getGamepads ? nav.getGamepads.bind(nav) : () => [];
  const KEYS = ['up', 'down', 'left', 'right', 'A', 'B', 'X', 'Y', 'L', 'R', 'START', 'SELECT'];

  /* ── 1. the translation ── */
  const btn = (b) => (b == null ? { pressed: false, touched: false, value: 0 } : typeof b === 'object' ? { pressed: !!b.pressed, touched: !!(b.touched || b.pressed), value: +b.value || (b.pressed ? 1 : 0) } : { pressed: b > 0.5, touched: b > 0.5, value: +b });
  const on = (b) => b.pressed || b.value > 0.5;
  function hat(p) {
    const a = p.axes || [];
    // a POV hat on one axis (DirectInput): -1 = up, then clockwise in sevenths; at rest it reads > 1
    if (a.length >= 10 && Math.abs(a[9]) <= 1.01) {
      const i = Math.round((a[9] + 1) * 3.5) % 8;
      return { up: i === 7 || i === 0 || i === 1, right: i >= 1 && i <= 3, down: i >= 3 && i <= 5, left: i >= 5 && i <= 7 };
    }
    // a hat as two axes (Linux evdev, ABS_HAT0X/Y): exactly -1, 0 or 1
    if (a.length >= 8) {
      const x = a[6], y = a[7], ex = (v) => v === -1 || v === 0 || v === 1;
      if (ex(x) && ex(y)) return { up: y < 0, down: y > 0, left: x < 0, right: x > 0 };
    }
    return null;
  }
  const turned = {};
  function norm(p) {
    if (!p || !p.connected) return null;
    if (p.mapping === 'xr-standard') return p;           // a VR hand: the VR code reads it as it is
    const B = p.buttons || [], A = p.axes || [];
    const out = Array.from({ length: 17 }, (_, i) => btn(null));
    let axes;
    if (p.mapping === 'standard') {
      for (let i = 0; i < Math.min(17, B.length); i++) out[i] = btn(B[i]);
      axes = [A[0] || 0, A[1] || 0, A[2] || 0, A[3] || 0];
    } else {
      // the common raw layout (Linux xpad / Steam virtual pad / most Bluetooth pads): A B X Y LB RB, then
      // Back Start (Guide) L3 R3 when there are few buttons; a pad with 16+ buttons keeps the standard order
      const few = B.length < 16;
      const map = few ? { 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 8, 7: 9, 9: 10, 10: 11 } : null;
      for (let i = 0; i < B.length && i < 17; i++) { const to = map ? map[i] : i; if (to != null) out[to] = btn(B[i]); }
      // the triggers on such a pad are axes 2 and 5, resting at -1
      if (few && A.length >= 6) { out[6] = btn(Math.max(0, (A[2] + 1) / 2)); out[7] = btn(Math.max(0, (A[5] + 1) / 2)); }
      axes = few && A.length >= 5 ? [A[0] || 0, A[1] || 0, A[3] || 0, A[4] || 0] : [A[0] || 0, A[1] || 0, A[2] || 0, A[3] || 0];
      const h = hat(p);
      if (h) { if (h.up) out[12] = btn(1); if (h.down) out[13] = btn(1); if (h.left) out[14] = btn(1); if (h.right) out[15] = btn(1); }
    }
    const real = axes.slice();                            // what the view shows: the sticks as they really stand
    // a game that only steers with the stick moves with the d-pad too
    if (CFG.dpadToStick && Math.abs(axes[0]) < 0.3 && Math.abs(axes[1]) < 0.3) {
      if (on(out[14])) axes[0] = -1; else if (on(out[15])) axes[0] = 1;
      if (on(out[12])) axes[1] = -1; else if (on(out[13])) axes[1] = 1;
    }
    // Nintendo's A means yes and its B means no, and they sit the other way round. A game that says when a menu is open (cfg.menu)
    // gets them by their letter there, by their place in play; a button keeps the meaning it was pressed with until it is let go
    let use = out;
    if (CFG.menu && /^(switch|joy)$/.test(kindOf(p.id))) {
      const h = turned[p.index] || (turned[p.index] = [false, false]); let m = false; try { m = !!CFG.menu(); } catch (e) { /* not yet */ }
      use = out.slice(); use[0] = use[1] = btn(null); for (let i = 0; i < 2; i++) { if (!on(out[i])) h[i] = m; else use[h[i] ? 1 - i : i] = out[i]; }
    }
    return { id: p.id, index: p.index, connected: true, mapping: 'standard', timestamp: p.timestamp, axes, real, buttons: use, own: out,
      vibrationActuator: p.vibrationActuator || null, hapticActuators: p.hapticActuators || [], raw: p };
  }
  function split() {
    let list = [];
    try { list = Array.from(nGP() || []); } catch (e) { return []; }
    const out = [];
    for (const p of list) { const n = norm(p); if (n) out.push(n); }
    out.sort((a, b) => (a.mapping === 'xr-standard') - (b.mapping === 'xr-standard'));
    return out;
  }
  function pads() {
    const out = split();
    // TWO HALVES ARE ONE CONTROLLER (2026-10-29). A Steam Frame's left and right controllers (and a pair of
    // Joy-Cons) can reach the browser as TWO pads, each with half the buttons — and most games read only the
    // first pad, so one hand did nothing. Every hand-held pad is folded into ONE standard pad: a button is
    // down if it is down on any of them, and each stick axis takes whichever pad pushes it further.
    const hand = out.filter((p) => p.mapping !== 'xr-standard');
    if (hand.length < 2) return out;
    const one = { id: hand.map((p) => p.id).join(' + '), index: 0, connected: true, mapping: 'standard',
      timestamp: Math.max(...hand.map((p) => p.timestamp || 0)), axes: [0, 0, 0, 0], real: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, i) => { let v = 0, t = false; for (const p of hand) { const b = p.buttons[i]; if (b) { v = Math.max(v, b.value); t = t || b.touched; } } return { pressed: v > 0.5, touched: t, value: v }; }),
      vibrationActuator: (hand.find((p) => p.vibrationActuator) || {}).vibrationActuator || null, hapticActuators: [], parts: hand };
    one.own = one.buttons.map((b, i) => hand.map((p) => (p.own || p.buttons)[i]).filter(Boolean).sort((x, y) => y.value - x.value)[0] || b);
    for (let i = 0; i < 4; i++) for (const p of hand) if (Math.abs(p.axes[i] || 0) > Math.abs(one.axes[i])) one.axes[i] = p.axes[i];
    for (let i = 0; i < 4; i++) for (const p of hand) if (Math.abs((p.real || p.axes)[i] || 0) > Math.abs(one.real[i])) one.real[i] = (p.real || p.axes)[i];
    return [one].concat(out.filter((p) => p.mapping === 'xr-standard'));
  }
  try { nav.getGamepads = function () { return pads(); }; } catch (e) { /* read-only here: the games read pads as before */ }

  /* ── 2. presses as events ── */
  const subs = { press: [], release: [] };
  const P = (window.PADLINK = {
    pads, split, norm, hat,
    held: {},
    on(t, fn) { (subs[t] || (subs[t] = [])).push(fn); },
    emit(t, k) { for (const f of subs[t] || []) { try { f(k); } catch (e) { console.error(e); } } },
  });
  function stateOf(p) {
    const b = p.buttons, a = p.axes, s = {};
    const lx = a[0] || 0, ly = a[1] || 0, dead = 0.55;
    s.up = on(b[12]) || ly < -dead; s.down = on(b[13]) || ly > dead; s.left = on(b[14]) || lx < -dead; s.right = on(b[15]) || lx > dead;
    s.A = on(b[0]); s.B = on(b[1]); s.X = on(b[2]); s.Y = on(b[3]); s.L = on(b[4]); s.R = on(b[5]); s.SELECT = on(b[8]); s.START = on(b[9]);
    return s;
  }
  const KEYOF = { up: ['ArrowUp', 'ArrowUp'], down: ['ArrowDown', 'ArrowDown'], left: ['ArrowLeft', 'ArrowLeft'], right: ['ArrowRight', 'ArrowRight'],
    A: ['Enter', 'Enter'], B: ['Escape', 'Escape'], START: ['Enter', 'Enter'], SELECT: ['Tab', 'Tab'], Y: [' ', 'Space'] };
  function keyOut(type, k) {
    const want = typeof CFG.keys === 'function' ? CFG.keys(k) : CFG.keys;
    if (!want || !KEYOF[k]) return;
    const [key, code] = KEYOF[k];
    try { (document.activeElement || document.body || document).dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true })); } catch (e) {}
  }
  let raf = 0, used = -1e9;                                // used = when somebody last touched a controller
  function tick() {
    raf = 0;
    const list = pads().filter((p) => p.mapping !== 'xr-standard');
    if (busy(list[0])) used = performance.now();
    const now = {};
    for (const p of list) { const s = stateOf(p); for (const k of KEYS) if (s[k]) now[k] = true; }
    for (const k of KEYS) {
      if (now[k] && !P.held[k]) { P.held[k] = true; P.emit('press', k); keyOut('keydown', k); }
      else if (!now[k] && P.held[k]) { P.held[k] = false; P.emit('release', k); keyOut('keyup', k); }
    }
    if (faces.size || (box && V.on)) seen(list[0] || null);
    if (list.length) raf = requestAnimationFrame(tick);
  }
  function wake() { if (!raf) raf = requestAnimationFrame(tick); }
  addEventListener('gamepadconnected', wake);
  // a pad paired before the page loaded fires no event until a button is pressed — look every second, always
  setInterval(() => { try { if (!raf && Array.from(nGP() || []).some((p) => p && p.connected && p.mapping !== 'xr-standard')) wake(); } catch (e) {} }, 1000);
  addEventListener('blur', () => { for (const k of KEYS) if (P.held[k]) { P.held[k] = false; P.emit('release', k); } });

  /* ── 3. the view ── */
  const KEEP = 'odaroo.padview', V = { on: false, alpha: 0.85, size: 1, place: CFG.place || 'left' };
  const load = () => { try { const o = JSON.parse(localStorage.getItem(KEEP) || '{}'); if (typeof o.on === 'boolean') V.on = o.on; if (o.alpha >= 0.2 && o.alpha <= 1) V.alpha = o.alpha; if ([0.75, 1, 1.35].includes(o.size)) V.size = o.size; if (['left', 'middle', 'right'].includes(o.place)) V.place = o.place; return o; } catch (e) { return {}; } };
  load();
  P.view = {
    get: (k) => V[k],
    set(k, v) { const o = load(); V[k] = o[k] = k === 'alpha' ? Math.max(0.2, Math.min(1, Math.round(v * 100) / 100)) : v; try { localStorage.setItem(KEEP, JSON.stringify(o)); } catch (e) { /* private window: for this visit */ } show(); },
  };
  addEventListener('storage', (e) => { if (e.key === KEEP) { load(); show(); } });

  const CSS = '#padlinkHud{position:fixed;z-index:2147483000;pointer-events:none;contain:layout style;bottom:calc(max(12px,env(safe-area-inset-bottom)) + var(--pv-up,0px));' +
    'width:calc(var(--s,1)*max(min(18.5vw,33vh),min(44vw,20vh)));opacity:var(--o,.85)}#padlinkHud[hidden],#padlinkHud [hidden]{display:none}' +
    '#intro.show~#padlinkHud{visibility:hidden}#padlinkHud [data-face=keys]{width:118%}#padlinkHud[data-place=right] [data-face=keys]{margin-left:-18%}#padlinkHud[data-place=middle] [data-face=keys]{margin-left:-9%}#padlinkHud[data-place=left]{left:max(12px,env(safe-area-inset-left))}#padlinkHud[data-place=right]{right:max(12px,env(safe-area-inset-right))}#padlinkHud[data-place=middle]{left:50%;translate:-50% 0}' +
    '.odv{--a:#ffd45e;display:block;width:100%;height:auto;overflow:visible;font-family:var(--pv-font,system-ui,"Segoe UI",Roboto,sans-serif);font-weight:700;-webkit-user-select:none;user-select:none}' +
    '.odv .bd{stroke:#fff;stroke-opacity:.36;stroke-width:1.5}.odv .w{fill:#050508;fill-opacity:.8}.odv .cap{stroke:#62626f;stroke-width:1.1}.odv .top{fill:#fff;opacity:.1}' +
    '.odv text{fill:#f3f0e6;text-anchor:middle;dominant-baseline:central}.odv .gl{fill:#f3f0e6}.odv .fl{fill:var(--a);opacity:0}.odv .halo{fill:var(--a);opacity:0}.odv .led{fill:#4a4a56}.odv.live .led{fill:var(--a)}.odv .off{opacity:.34}' +
    '.odv .c{transition:transform .14s ease-out}.odv .fl,.odv .halo,.odv text,.odv .gl{transition:fill .16s ease-out,opacity .16s ease-out}' +
    '.odv .stk{stroke:#62626f;stroke-width:1.1}.odv .sy{fill:none;stroke:var(--c);stroke-linecap:round;stroke-linejoin:round}.odv .mk{fill:none;stroke:#f3f0e6;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.odv .rb text{fill:var(--c,#f3f0e6)}.odv .rb .fl,.odv .rb .halo{fill:var(--c,var(--a))}.odv path.led{fill:none;stroke:#8d8fa0}.odv.live path.led{fill:none;stroke:#3f86ff}' +
    '.odv.lt .cap{stroke:#b4b6c3}.odv.lt .shd{stroke:#50515e}.odv .sh text{paint-order:stroke;stroke:#1c1c23;stroke-width:2.6px;stroke-linejoin:round}.odv .sh.lit text{stroke:none}.odv.lt .rb text{fill:#5a5b69}.odv.lt .gl{fill:#8a8c9a}.odv.lt .w{fill:#8f91a2;fill-opacity:.34}.odv.lt .st .w{fill:#050508;fill-opacity:.8}.odv.lt .bd{stroke:#7d7f8f;stroke-opacity:.5}.odv .no{opacity:.3}.odv .no.lit{opacity:1}.odv .rb.no{--c:#9a9ba8!important}.odv.lt .no{opacity:.42}' +
    '.odv .lit .c{transform:translateY(2px)}.odv .lit .fl{opacity:1}.odv .lit .halo{opacity:.38}.odv .lit text,.odv .lit .gl{fill:#0e0e16}.odv .lit .mk{stroke:#0e0e16}.odv .rb.lit .sy{stroke:#fff}.odv[data-kind=xbox] .rb.lit text{fill:#fff}.odv .lit,.odv .lit *{transition:none}' +
    '.odc{display:flex;flex-wrap:wrap;justify-content:center;gap:.3em .9em;margin:.45em auto 0;width:max-content;max-width:100%;box-sizing:border-box;padding:.3em .8em;border-radius:1.2em;background:rgba(14,14,20,.82);color:#f3f0e6;font:700 5.4cqw/1.25 var(--pv-font,system-ui,"Segoe UI",Roboto,sans-serif)}.odc:empty{display:none}.odc span{display:inline-flex;align-items:center;gap:.35em;white-space:nowrap}#padlinkHud{container-type:inline-size}' +
    '.odk{display:inline-block;height:1.5em;width:auto;vertical-align:-.36em;overflow:visible}.odk .kc{fill:#2f2f3a;stroke:#6b6c7a;stroke-width:1.2}.odk.lt .kc{fill:#f6f6fa;stroke:#b4b6c3}.odk text{fill:var(--c,#f3f0e6);text-anchor:middle;dominant-baseline:central;font:700 16px var(--pv-font,system-ui,"Segoe UI",Roboto,sans-serif)}.odk.lt text{fill:#5a5b69}.odk .sy{fill:none;stroke:var(--c);stroke-linecap:round;stroke-linejoin:round}.odk .ka{fill:#a9aab8}' +
    '@media (prefers-reduced-motion:reduce){.odv *{transition:none!important}}@media print{#padlinkHud{display:none}}';
  let num = 0;
  const G = (k, inner, c, st) => '<g data-k="' + k + '"' + (c ? ' class="' + c + '"' : '') + (st ? ' style="' + st + '"' : '') + '>' + inner + '</g>';
  const GRAD = (id, l) => '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' + l.map((c, i) => '<stop offset="' + (l.length > 2 ? [0, .45, 1][i] : i) + '" stop-color="' + c + '"/>').join('') + '</linearGradient>';
  const DEFS = (u, lt) => '<defs>' + GRAD(u + 'b', lt ? ['#fbfbfd', '#e9eaf0', '#c6c8d3'] : ['#33333f', '#1c1c25', '#101016']) + GRAD(u + 'c', lt ? ['#ffffff', '#dcdde6'] : ['#53535f', '#2b2b35']) + GRAD(u + 't', lt ? ['#3c3c47', '#1c1c23'] : ['#53535f', '#2b2b35']) +
    '<radialGradient id="' + u + 's" cx=".5" cy=".62" r=".6"><stop offset="0" stop-color="#2a2a33"/><stop offset=".72" stop-color="#3f3f4b"/><stop offset="1" stop-color="#5c5c69"/></radialGradient></defs>';
  const TRI = (x, y, dx, dy, t) => 'M' + (dx ? (x + dx * t) + ' ' + y + 'L' + (x - dx * t * 0.7) + ' ' + (y - t) + 'V' + (y + t) : x + ' ' + (y + dy * t) + 'L' + (x - t) + ' ' + (y - dy * t * 0.7) + 'H' + (x + t)) + 'z';

  /* ── which controller is it? (2026-12-29: "try to keep the actual buttons, colors, and designations") ── by the maker's
     number in its id (Chrome: "… Vendor: 054c Product: 0ce6", Firefox and Safari: "054c-0ce6-…"), else by its name. One
     that hides behind another (a PS5 controller sent through a tool as an Xbox one) shows as what it says it is */
  function kindOf(id) {
    id = String(id || ''); const m = /vendor:?\s*([0-9a-f]{4})\W+product:?\s*([0-9a-f]{4})/i.exec(id) || /^([0-9a-f]{4})-([0-9a-f]{4})-/i.exec(id), v = m ? m[1].toLowerCase() : '', d = m ? m[2].toLowerCase() : '';
    if (v === '28de') return 'plain';
    if (v === '054c' || /dualsense|dualshock|playstation/i.test(id)) return d === '0ce6' || d === '0df2' || /dualsense/i.test(id) ? 'ps5' : 'ps4';
    if (v === '057e' || /nintendo|joy-?con|switch|^pro controller/i.test(id)) return d === '200e' || d === '2068' || /joy-?con.*(\+|joy-?con)/i.test(id) ? 'joy' : 'switch';
    return v === '045e' || /x-?box|xinput/i.test(id) ? 'xbox' : 'plain';
  }
  /* its words, in the order of the standard layout (bottom, right, left, top, …), the colours of the four, and where everything
     sits: f = the four [x, y, apart, radius], d = the d-pad [x, y], s = the two sticks, m = the two small ones. ⚠ No maker's
     logo is ever drawn: symbols, letters, colours and places only */
  const WORDS = { plain: 'A,B,X,Y,L1,R1,L2,R2,Select,Start,L3,R3', ps5: '✕,○,□,△,L1,R1,L2,R2,Create,Options,L3,R3', ps4: '✕,○,□,△,L1,R1,L2,R2,Share,Options,L3,R3', xbox: 'A,B,X,Y,LB,RB,LT,RT,View,Menu,LS,RS', switch: 'B,A,Y,X,L,R,ZL,ZR,−,+,L stick,R stick' }; WORDS.joy = WORDS.switch;
  const PSC = ['#7fa9f7', '#f4636f', '#e893d2', '#47caa3'], HUES = { ps5: PSC, ps4: PSC, xbox: ['#7fce57', '#f0544c', '#4aa3f0', '#f7c52b'] };
  const PLACES = {
    plain: { f: [269, 97, 28.4, 16], d: [91, 97, 1], s: [146, 141, 214, 141], m: [150, 66, 212, 66] },
    ps5: { f: [289, 95, 22.8, 12.4], d: [71, 95, 4, .96], s: [127, 146, 233, 146], m: [104, 63, 256, 63] }, xbox: { f: [268, 90, 25, 14], d: [139, 128, 1, .82], s: [91, 90, 221, 130], m: [157, 90, 203, 90] },
    switch: { f: [272, 91, 25, 14], d: [133, 129, 1, .8], s: [87, 91, 228, 131], m: [140, 66, 220, 66] }, joy: { f: [302, 90, 19.6, 11.2], d: [58, 142, 4, .92], s: [58, 88, 302, 148], m: [83, 57, 277, 57] },
  }; PLACES.ps4 = PLACES.ps5;
  const SHELL = {
    plain: 'M180 45H112C86 45 68 47 55 57C34 73 22 109 16 147C11 179 21 205 44 205C62 205 72 191 85 178C94 168 104 166 117 166H243C256 166 266 168 275 178C288 191 298 205 316 205C339 205 349 179 344 147C338 109 326 73 305 57C292 47 274 45 248 45z',
    ps5: 'M180 45H124C98 42 66 42 49 55C31 71 20 107 13 142C6 177 7 198 23 206C39 213 56 200 68 184C76 173 84 165 94 164C101 170 110 173 122 173C137 173 146 168 156 167H204C214 168 223 173 238 173C250 173 259 170 266 164C276 165 284 173 292 184C304 200 321 213 337 206C353 198 354 177 347 142C340 107 329 71 311 55C294 42 262 42 236 45z',
    xbox: 'M180 42C166 42 156 46 142 46C122 45 86 41 64 55C44 70 28 108 19 146C11 182 18 207 41 207C60 207 74 190 88 177C98 168 110 165 124 165H236C250 165 262 168 272 177C286 190 300 207 319 207C342 207 349 182 341 146C332 108 316 70 296 55C274 41 238 45 218 46C204 46 194 42 180 42z',
    switch: 'M180 46H116C90 45 70 48 57 60C38 78 26 112 20 146C13 183 24 206 46 206C64 206 75 192 89 179C99 170 111 167 126 167H234C249 167 261 170 271 179C285 192 296 206 314 206C336 206 347 183 340 146C334 112 322 78 303 60C290 48 270 45 244 46z',
    joy: 'M180 45H60C36 45 24 60 22 84L16 150C14 184 24 205 45 205C62 205 72 196 84 186C96 178 108 176 122 176H238C252 176 264 178 276 186C288 196 298 205 315 205C336 205 346 184 344 150L338 84C336 60 324 45 300 45z',
  }; SHELL.ps4 = SHELL.ps5;
  // a button's own sign: the four symbols are drawn, everything else is lettered
  const SIGN = { '✕': 'M-1 -1L1 1M1 -1L-1 1', '□': 'M-.94 -.94H.94V.94H-.94z', '△': 'M0 -1.12L1.12 .82H-1.12z', '○': 'M0 -1.06A1.06 1.06 0 1 1 -.01 -1.06z' };
  const MARK = { View: 'M-4.6 -3.6H1.6V1.2H-4.6zM-1.4 1.2V3.8H4.6V-1H1.6', Menu: 'M-4.4 -3.4H4.4M-4.4 0H4.4M-4.4 3.4H4.4', '−': 'M-4 0H4', '+': 'M-4 0H4M0 -4V4', Create: 'M-3.4 2.8L-4.6 -2.4M0 2.2V-3.4M3.4 2.8L4.6 -2.4', Options: 'M-4.4 -3.4H4.4M-4.4 0H4.4M-4.4 3.4H4.4' };      // the marks that are printed on the two small keys
  const sign = (t, x, y, r, fs) => SIGN[t] ? '<path class="sy" stroke-width="' + (2.5 / r).toFixed(3) + '" transform="translate(' + x + ' ' + y + ') scale(' + r + ')" d="' + SIGN[t] + '"/>' : '<text x="' + x + '" y="' + y + '" font-size="' + fs + '" data-w="' + (fs * 1.3) + '">' + t + '</text>';

  // the controller: 360 x 212
  function drawPad(kind) {
    kind = WORDS[kind] ? kind : 'plain'; const W = WORDS[kind].split(','), H = HUES[kind] || [], L = PLACES[kind], lt = kind === 'ps5', u = 'odv' + (++num), C = 'fill="url(#' + u + 'c)"', K = ['A', 'B', 'X', 'Y'];
    const x = L.d[0], y = L.d[1], a = 12.5, l = 33, r = 4.5, m = 2 * a - 2 * r, [fx, fy, fa, fr] = L.f;
    const round = (i, X, Y) => G(K[i], '<circle class="w" cx="' + X + '" cy="' + Y + '" r="' + (fr + 2.6) + '"/><circle class="halo" cx="' + X + '" cy="' + Y + '" r="' + (fr + 8) + '"/><g class="c"><circle class="cap" ' + C + ' cx="' + X + '" cy="' + (Y - 1) + '" r="' + fr + '"/><circle class="fl" cx="' + X + '" cy="' + (Y - 1) + '" r="' + fr + '"/>' +
      '<ellipse class="top" cx="' + X + '" cy="' + (Y - 1 - fr * .48) + '" rx="' + fr * .66 + '" ry="' + fr * .33 + '"/>' + sign(W[i], X, Y - (SIGN[W[i]] ? 1 : .4), fr * .46, fr * 1.2) + '</g>', 'rb', H[i] ? '--c:' + H[i] : '');
    const q = 'q' + r + ' 0 ' + r + ' ' + r, cross = 'M' + (x - a + r) + ' ' + (y - l) + 'h' + m + q + 'V' + (y - a) + 'H' + (x + l - r) + q + 'v' + m + 'q0 ' + r + ' ' + -r + ' ' + r + 'H' + (x + a) + 'V' + (y + l - r) + 'q0 ' + r + ' ' + -r + ' ' + r + 'h' + -m +
      'q' + -r + ' 0 ' + -r + ' ' + -r + 'V' + (y + a) + 'H' + (x - l + r) + 'q' + -r + ' 0 ' + -r + ' ' + -r + 'v' + -m + 'q0 ' + -r + ' ' + r + ' ' + -r + 'H' + (x - a) + 'V' + (y - l + r) + 'q0 ' + -r + ' ' + r + ' ' + -r + 'z';
    const arm = (k, dx, dy) => G(k, '<rect class="fl" x="' + (dx > 0 ? x + a - 4 : dx < 0 ? x - l : x - a) + '" y="' + (dy > 0 ? y + a - 4 : dy < 0 ? y - l : y - a) + '" width="' + (dx ? l - a + 4 : 2 * a) + '" height="' + (dy ? l - a + 4 : 2 * a) + '" rx="' + r + '"/><path class="gl" d="' + TRI(x + dx * 23.5, y + dy * 23.5, dx, dy, 5) + '"/>', 'dp');
    // four keys of their own (PlayStation's point at each other, a Joy-Con's are round)
    const own = (k, dx, dy, t) => { const R = kind === 'joy' ? '<circle class="NN" cx="' + (x + dx * 19) + '" cy="' + (y + dy * 19) + '" r="9.5"/>' : '<path class="NN" transform="translate(' + x + ' ' + y + ') rotate(' + t + ')" d="M-9.5 -28.5Q-9.5 -32 -6 -32H6Q9.5 -32 9.5 -28.5V-16.5L1.6 -8.2Q0 -6.6 -1.6 -8.2L-9.5 -16.5z"/>'; return G(k, '<g class="c">' + R.replace('NN', 'cap').replace('/>', ' ' + C + '/>') + R.replace('NN', 'fl') + '<path class="gl" d="' + TRI(x + dx * (kind === 'joy' ? 19 : 23.5), y + dy * (kind === 'joy' ? 19 : 23.5), dx, dy, 3.9) + '"/></g>', 'dp'); };
    const ring = (X, Y, R) => '<circle class="w" cx="' + X + '" cy="' + Y + '" r="' + R + '"/><circle cx="' + X + '" cy="' + Y + '" r="' + R + '" fill="none" stroke="#fff" stroke-opacity=".12"/>';
    const stick = (k, X, Y) => G(k, ring(X, Y, 22) + '<circle class="halo" cx="' + X + '" cy="' + Y + '" r="25"/><g data-s="' + k + '"><circle class="stk" fill="url(#' + u + 's)" cx="' + X + '" cy="' + Y + '" r="15.5"/><circle class="fl" cx="' + X + '" cy="' + Y + '" r="15.5"/><circle cx="' + X + '" cy="' + Y + '" r="10" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="2"/></g>', 'st');
    const trig = (k, R, t) => { const p = R ? 'M301 29C299 12 291 4 277 4H259C251 4 247 9 247 17V29z' : 'M59 29C61 12 69 4 83 4H101C109 4 113 9 113 17V29z'; return '<clipPath id="' + u + k + '"><path d="' + p + '"/></clipPath>' + G(k, '<path class="cap shd" fill="url(#' + u + 't)" d="' + p + '"/><g clip-path="url(#' + u + k + ')"><rect data-t="' + k + '" x="' + (R ? 240 : 52) + '" y="29" width="68" height="0" fill="var(--a)"/></g><text x="' + (R ? 273 : 87) + '" y="17" font-size="13" data-w="40">' + t + '</text>', 'sh'); };
    const bump = (k, R, t) => { const p = R ? 'M308 50C303 34 294 27 280 27H252C245 27 241 31 241 37V50z' : 'M52 50C57 34 66 27 80 27H108C115 27 119 31 119 37V50z'; return G(k, '<g class="c"><path class="cap shd" fill="url(#' + u + 't)" d="' + p + '"/><path class="fl" d="' + p + '"/><text x="' + (R ? 269 : 91) + '" y="36" font-size="12.5" data-w="40">' + t + '</text></g>', 'sh'); };
    // the two small ones: words on the neutral one, slim keys beside the touch pad, round with their sign elsewhere
    const pill = (k, X, Y) => G(k, '<rect class="w" x="' + (X - 29) + '" y="' + (Y - 12) + '" width="58" height="24" rx="12"/><g class="c"><rect class="cap" ' + C + ' x="' + (X - 26.5) + '" y="' + (Y - 10.2) + '" width="53" height="19" rx="9.5"/><rect class="fl" x="' + (X - 26.5) + '" y="' + (Y - 10.2) + '" width="53" height="19" rx="9.5"/><text x="' + X + '" y="' + (Y - 0.4) + '" font-size="12" data-w="43">' + k + '</text></g>');
    const slim = (k, X, Y, t) => G(k, '<g transform="rotate(' + t + ' ' + X + ' ' + Y + ')"><rect class="halo" x="' + (X - 8) + '" y="' + (Y - 14) + '" width="16" height="28" rx="8"/><g class="c"><rect class="cap" ' + C + ' x="' + (X - 4.2) + '" y="' + (Y - 9.5) + '" width="8.4" height="19" rx="4.2"/><rect class="fl" x="' + (X - 4.2) + '" y="' + (Y - 9.5) + '" width="8.4" height="19" rx="4.2"/></g></g>');
    const dot = (k, X, Y, t) => G(k, '<circle class="halo" cx="' + X + '" cy="' + Y + '" r="14"/><g class="c"><circle class="cap" ' + C + ' cx="' + X + '" cy="' + Y + '" r="8.6"/><circle class="fl" cx="' + X + '" cy="' + Y + '" r="8.6"/><path class="mk" transform="translate(' + X + ' ' + Y + ')" d="' + MARK[t] + '"/></g>');
    const small = kind === 'plain' ? pill('SELECT', L.m[0], L.m[1]) + pill('START', L.m[2], L.m[3]) : /^ps/.test(kind) ? slim('SELECT', L.m[0], L.m[1], -9) + slim('START', L.m[2], L.m[3], 9) : dot('SELECT', L.m[0], L.m[1], W[8]) + dot('START', L.m[2], L.m[3], W[9]);
    const body = 'd="' + SHELL[kind] + '"', B = '<path class="bd" fill="url(#' + u + 'b)" fill-opacity="' + (lt ? 1 : .96) + '" ' + body + '/>';
    const PADP = 'M122 43H238C242.5 43 245 46 244.5 50.500L240.500 92C239.600 99.500 235 103 228 103H132C125 103 120.400 99.500 119.500 92L115.500 50.500C115 46 117.500 43 122 43z';
    const inside = /^ps/.test(kind) ? '<path d="M118 97C104 107 97 124 97 146C97 158 100 164 106 168.500C111 171.500 116 172.500 122 172.500C137 172.500 146 167.500 156 166.500H204C214 167.500 223 172.500 238 172.500C244 172.500 249 171.500 254 168.500C260 164 263 158 263 146C263 124 256 107 242 97z" fill="' + (lt ? '#17171d' : '#0f0f14') + '"/><path d="' + PADP + '" fill="' + (lt ? '#f5f5f9' : '#24242d') + '" stroke="' + (lt ? '#c3c4ce' : '#3f3f4b') + '"/>' +
        '<path class="led" fill="none" stroke-width="2.600" stroke-linecap="round" d="M112.200 54L116 91M247.800 54L244 91"/><rect x="172" y="118" width="16" height="9" rx="4.500" fill="#33343d"/><rect x="172" y="134" width="16" height="4" rx="2" fill="#33343d"/>'
      : kind === 'xbox' ? '<circle cx="180" cy="62" r="10" fill="#3a3b44" stroke="#5a5b66"/><circle class="led" cx="180" cy="62" r="3.400"/><rect x="172.500" y="106" width="15" height="7" rx="3.500" fill="#3a3b44"/>'
      : kind === 'switch' ? '<path d="M57 60C38 78 26 112 20 146C13 183 24 206 46 206C64 206 75 192 89 179C78 150 62 110 57 60zM303 60C322 78 334 112 340 146C347 183 336 206 314 206C296 206 285 192 271 179C282 150 298 110 303 60z" fill="#0b0b10" opacity=".45"/><rect x="152" y="83" width="10" height="10" rx="2.500" fill="#3a3b44"/><circle cx="203" cy="88" r="5.600" fill="#3a3b44"/><g class="led"><rect x="166" y="154" width="5" height="4" rx="1"/><rect x="174" y="154" width="5" height="4" rx="1"/><rect x="182" y="154" width="5" height="4" rx="1"/><rect x="190" y="154" width="5" height="4" rx="1"/></g>'
      : kind === 'joy' ? '<path d="M98 46H60C38 46 23 61 23 84V146C23 168 38 181 60 181H98z" fill="#12b5d8"/><path d="M262 46H300C322 46 337 61 337 84V146C337 168 322 181 300 181H262z" fill="#fb5a4f"/><g class="led"><rect x="166" y="104" width="5" height="4" rx="1"/><rect x="174" y="104" width="5" height="4" rx="1"/><rect x="182" y="104" width="5" height="4" rx="1"/><rect x="190" y="104" width="5" height="4" rx="1"/></g>'
      : '<circle class="led" cx="180" cy="94" r="3"/>';
    const fold = (t) => L.d[3] ? '<g transform="translate(' + x * (1 - L.d[3]) + ' ' + y * (1 - L.d[3]) + ') scale(' + L.d[3] + ')">' + t + '</g>' : t;
    const dpad = fold(L.d[2] === 4 ? own('up', 0, -1, 0) + own('down', 0, 1, 180) + own('left', -1, 0, -90) + own('right', 1, 0, 90) : ring(x, y, 38.5) + '<path class="cap dcap" ' + C + ' d="' + cross + '"/>' + arm('up', 0, -1) + arm('down', 0, 1) + arm('left', -1, 0) + arm('right', 1, 0) + '<circle cx="' + x + '" cy="' + y + '" r="5" fill="#000" opacity=".3"/>');
    return '<svg class="odv' + (lt ? ' lt' : '') + '" data-face="pad" data-kind="' + kind + '" viewBox="0 0 360 212">' + DEFS(u, lt) + trig('L2', 0, W[6]) + trig('R2', 1, W[7]) + bump('L1', 0, W[4]) + bump('R1', 1, W[5]) + B + inside +
      dpad + round(3, fx, fy - fa) + round(2, fx - fa, fy) + round(1, fx + fa, fy) + round(0, fx, fy + fa) + small + stick('L3', L.s[0], L.s[1]) + stick('R3', L.s[2], L.s[3]) + '</svg>';
  }
  // the keyboard: 360 x 134; the two keys in the middle are the game's own, and any other key that is pressed takes the older one's place
  function drawKeys() {
    const u = 'odv' + (++num), C = 'fill="url(#' + u + 'c)"', own = CFG.caps || [];
    const cap = (k, x, y, w, t, fs) => G(k, '<rect class="w" x="' + (x - 1.5) + '" y="' + (y - 1) + '" width="' + (w + 3) + '" height="36.5" rx="8"/><g class="c"><rect class="cap" ' + C + ' x="' + x + '" y="' + y + '" width="' + w + '" height="32" rx="6.5"/><rect class="fl" x="' + x + '" y="' + y + '" width="' + w + '" height="32" rx="6.5"/>' +
      '<rect class="top" x="' + (x + 3) + '" y="' + (y + 2.5) + '" width="' + (w - 6) + '" height="10" rx="4.5"/>' + (Array.isArray(t) ? '<path class="gl" d="' + TRI(x + w / 2, y + 16, t[0], t[1], 5.6) + '"/>' : '<text x="' + (x + w / 2) + '" y="' + (y + 16.5) + '" font-size="' + (fs || 14) + '" data-w="' + (w - 8) + '">' + t + '</text>') + '</g>', !t ? 'off' : '');
    return '<svg class="odv" data-face="keys" viewBox="0 0 360 134">' + DEFS(u) + '<rect class="bd" fill="url(#' + u + 'b)" fill-opacity=".96" x="2" y="2" width="356" height="130" rx="17"/>' +
      cap('KeyQ', 12, 12, 33, 'Q') + cap('KeyW', 49, 12, 33, 'W') + cap('KeyE', 86, 12, 33, 'E') + cap('Escape', 130, 12, 45, 'Esc', 12) + cap('Tab', 179, 12, 45, 'Tab', 12) + cap('ArrowUp', 275, 12, 33, [0, -1]) +
      cap('KeyA', 12, 50, 33, 'A') + cap('KeyS', 49, 50, 33, 'S') + cap('KeyD', 86, 50, 33, 'D') + cap('*0', 130, 50, 45, own[0] ? own[0][1] : '', 13) + cap('*1', 179, 50, 45, own[1] ? own[1][1] : '', 13) + cap('ArrowLeft', 238, 50, 33, [-1, 0]) + cap('ArrowDown', 275, 50, 33, [0, 1]) + cap('ArrowRight', 312, 50, 33, [1, 0]) +
      cap('Shift', 12, 88, 70, 'Shift', 12) + cap('Space', 86, 88, 138, 'Space', 12) + cap('Enter', 238, 88, 107, 'Enter', 12) + '</svg>';
  }
  // a word that is wider than its key in this font is set smaller
  function fit(el) { for (const t of el.querySelectorAll('text[data-w]')) { try { const w = t.getComputedTextLength(), m = +t.dataset.w, f = +t.getAttribute('font-size'); if (w > m) t.setAttribute('font-size', (f * m / w).toFixed(2)); } catch (e) { /* not on the page yet */ } } }
  function styled() { if (document.getElementById('padlinkCss')) return; const st = document.createElement('style'); st.id = 'padlinkCss'; st.textContent = CSS + (CFG.tone ? '.odv{--a:' + CFG.tone + '}' : '') + ((f) => (f ? ':root{--pv-font:' + f + '}' : ''))(CFG.font || (document.body && getComputedStyle(document.body).fontFamily)); document.head.appendChild(st); }

  const BTN = ['A', 'B', 'X', 'Y', 'L1', 'R1', 'L2', 'R2', 'SELECT', 'START', 'L3', 'R3', 'up', 'down', 'left', 'right'];
  let mine = '', mineAt = -1e9;                            // the kind somebody played with last
  P.kind = () => {
    const now = performance.now(); if (now - mineAt < 250) return mine || 'plain'; mineAt = now;
    const l = split().filter((p) => p.mapping !== 'xr-standard'); if (!l.length) return mine || 'plain';
    const b = l.find(busy); if (b) mine = kindOf(b.id); else if (!l.some((p) => kindOf(p.id) === mine)) mine = kindOf(l[0].id);
    if (mine === 'switch' && l.filter((p) => /joy-?con|20[06][67]/i.test(p.id)).length > 1) mine = 'joy';      // two halves are a pair
    return mine;
  };
  // what is printed on a button of the controller in use: PADLINK.name('A') is ✕ on a PlayStation's, A on an Xbox's, B on Nintendo's
  P.name = (k, kind) => { const i = BTN.indexOf(k === 'L' ? 'L1' : k === 'R' ? 'R1' : k); return i < 0 || i > 11 ? k : WORDS[WORDS[kind] ? kind : P.kind()].split(',')[i]; };
  const wide = (t) => { try { const c = wide.c || (wide.c = document.createElement('canvas').getContext('2d')); c.font = '700 16px ' + (CFG.font ? '"' + CFG.font + '"' : (document.body && getComputedStyle(document.body).fontFamily) || 'system-ui'); return c.measureText(t).width; } catch (e) { return 0; } };      // some games' letters are twice as broad as others'
  // the same as a small picture, for a line of text (HTML)
  P.key = (k, kind) => {
    styled(); kind = WORDS[kind] ? kind : P.kind(); const t = P.name(k, kind), i = BTN.indexOf(k), lt = kind === 'ps5' ? ' lt' : '';
    if (k === 'move' || k === 'look') return '<svg class="odk" viewBox="0 0 30 30" role="img" aria-label="stick"><circle class="kc" cx="15" cy="15" r="13.6"/><circle cx="15" cy="15" r="6.2" fill="#8e8f9e"/><path class="ka" d="M15 2.8l2.5 3h-5zM15 27.200l2.500 -3h-5zM2.800 15l3 2.500v-5zM27.200 15l-3 2.500v-5z"/></svg>';
    if (i >= 0 && i < 4) { const c = (HUES[kind] || [])[i]; return '<svg class="odk' + lt + '" viewBox="0 0 30 30" role="img" aria-label="' + t + '"' + (c ? ' style="--c:' + c + '"' : '') + '><circle class="kc" cx="15" cy="15" r="13.6"/>' + sign(t, 15, 15, 6.4, 17) + '</svg>'; }
    if ((i === 8 || i === 9) && MARK[t] && kind !== 'ps4') return '<svg class="odk" viewBox="0 0 36 30" role="img" aria-label="' + t + '"><rect class="kc" x="1.4" y="4" width="33.2" height="22" rx="11"/><path d="' + MARK[t] + '" transform="translate(18 15) scale(1.45)" fill="none" stroke="#f3f0e6" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const w = Math.max(30, 14 + Math.max(9.5 * t.length, wide(t))); return '<svg class="odk" viewBox="0 0 ' + w + ' 30" role="img" aria-label="' + t + '"><rect class="kc" x="1.4" y="1.4" width="' + (w - 2.8) + '" height="27.200" rx="8"/><text x="' + w / 2 + '" y="15.500">' + t + '</text></svg>';
  };
  // what the game uses at this moment: the rest of the controller steps back, and the used ones say what they do (2026-12-29: "two buttons only… people might be confused and be overwhelmed")
  const useOf = () => { try { return (typeof CFG.use === 'function' ? CFG.use() : CFG.use) || null; } catch (e) { return null; } };
  function dress(svg, use) { const w = svg._w || (svg._w = {}); if (w.use === use) return; w.use = use; for (const g of svg.querySelectorAll('[data-k]')) { const k = g.dataset.k; g.classList.toggle('no', !!use && !(use[k] || k === 'START' || (/^(up|down|left|right|L3)$/.test(k) && use.move !== false) || (k === 'R3' && use.look))); } }
  function chips(kind, use) {
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), one = (g, t) => '<span>' + g + esc(t) + '</span>'; if (!use) return ['', ''];
    return [Object.keys(use).filter((k) => typeof use[k] === 'string').map((k) => one(P.key(k, kind), use[k])).join(''), (use.keys || []).map((q) => one(P.key(q[0], 'plain'), q[1])).join('')];
  }
  const faces = new Set();
  let box = null, padF = null, keyF = null, padC = null, keyC = null;
  const light = (svg, k, lit) => { const g = svg.querySelector('[data-k="' + k + '"]'); if (g) g.classList.toggle('lit', lit); };
  function paint(svg, p) {                                 // only what has changed since the last frame is touched
    const w = svg._w || (svg._w = {}), put = (k, v, fn) => { if (w[k] !== v) { w[k] = v; fn(v); } };
    put('live', !!p, (v) => svg.classList.toggle('live', v));
    BTN.forEach((k, i) => { const b = p && (p.own || p.buttons)[i]; if (k === 'L2' || k === 'R2') { const v = b ? Math.round(Math.max(b.value || 0, b.pressed ? 0.12 : 0) * 20) / 20 : 0; put(k, v, (n) => { const t = svg.querySelector('[data-t="' + k + '"]'); t.setAttribute('y', 29 - 26 * n); t.setAttribute('height', 26 * n); light(svg, k, n > 0.55); }); } else put(k, !!(b && on(b)), (v) => light(svg, k, v)); });
    const a = p ? p.real || p.axes : [0, 0, 0, 0];
    ['L3', 'R3'].forEach((k, i) => { let X = a[i * 2] || 0, Y = a[i * 2 + 1] || 0; const d = Math.hypot(X, Y), n = d < 0.08 ? 0 : 7.5 / Math.max(1, d); X = Math.round(X * n * 4) / 4; Y = Math.round(Y * n * 4) / 4; put(k + 's', X + ' ' + Y, (v) => svg.querySelector('[data-s="' + k + '"]').setAttribute('transform', 'translate(' + v + ')')); });
  }
  const busy = (p) => p && (p.buttons.some((b, i) => i < 16 && (on(b) || b.value > 0.3)) || (p.real || p.axes).some((v) => Math.abs(v) > 0.35));
  function face(k) { if (box && box.dataset.face !== k) { box.dataset.face = k; padF.style.display = padC.style.display = k === 'pad' ? '' : 'none'; keyF.style.display = keyC.style.display = k === 'keys' ? '' : 'none'; } }
  function redraw(old, kind) { const t = document.createElement('div'); t.innerHTML = drawPad(kind); const n = t.firstChild; n.style.display = old.style.display; old.replaceWith(n); fit(n); return n; }
  function seen(p) {
    const kind = P.kind(), use = useOf();
    for (const f of [...faces]) { if (!f.isConnected) { faces.delete(f); continue; } let g = f; if (f.dataset.kind !== kind) { g = redraw(f, kind); faces.delete(f); faces.add(g); } dress(g, use); paint(g, p); }
    if (!box || !V.on) return;
    if (padF.dataset.kind !== kind) { padF.style.display = ''; padF = redraw(padF, kind); padF.style.display = box.dataset.face === 'pad' ? '' : 'none'; box._u = 0; }
    if (box._u !== use) { box._u = use; const c = chips(kind, use); padC.innerHTML = c[0]; keyC.innerHTML = c[1]; }
    dress(padF, use); if (busy(p)) face('pad'); paint(padF, p);
  }
  function show() {
    if (!V.on) { if (box) box.hidden = true; return; }
    if (!document.body) { addEventListener('DOMContentLoaded', show, { once: true }); return; }
    if (!box) {
      styled(); box = document.createElement('div'); box.id = 'padlinkHud'; box.setAttribute('aria-hidden', 'true'); box.innerHTML = drawPad(P.kind()) + drawKeys() + '<div class="odc"></div><div class="odc"></div>'; [padF, keyF, padC, keyC] = box.children; document.body.appendChild(box); box._u = 0;
      face('pad'); fit(padF); keyF.style.display = ''; fit(keyF); keyF.style.display = 'none'; if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { const k = box.dataset.face; padF.style.display = keyF.style.display = ''; fit(padF); fit(keyF); box.dataset.face = ''; face(k); });
    }
    box.hidden = false; box.dataset.place = V.place; box.style.setProperty('--o', V.alpha); box.style.setProperty('--s', V.size); seen(pads().find((p) => p.mapping !== 'xr-standard') || null); wake();
  }
  // a live controller inside a page of the game (Lunatide's "Controller")
  P.draw = drawPad;
  P.face = (el) => { styled(); el.innerHTML = drawPad(P.kind()); const f = el.firstChild; faces.add(f); fit(f); paint(f, pads().find((p) => p.mapping !== 'xr-standard') || null); wake(); return f; };

  /* ── 4. the rumble ── */
  const RKEY = 'odaroo.rumble.' + ((/^\/([a-z0-9-]+)\//.exec(location.pathname) || [])[1] || 'home'), FEEL = { tick: [0, 0.35, 35], land: [0.3, 0.45, 80], hit: [0.5, 0.8, 110], hurt: [1, 0.7, 260], boom: [1, 1, 420], win: [0.35, 0.7, 180] };
  let rOn = true, rPow = 0, rEnd = 0; try { rOn = localStorage.getItem(RKEY) !== 'off'; } catch (e) { /* private window */ }
  function motors() {
    let l = []; try { l = Array.from(nGP() || []); } catch (e) { return []; }
    const out = [];
    for (const p of l) { if (!p || !p.connected || p.mapping === 'xr-standard') continue; const v = p.vibrationActuator, h = p.hapticActuators && p.hapticActuators[0]; if (v && v.playEffect && !(v.effects && v.effects.length && !v.effects.includes('dual-rumble'))) out.push(v); else if (h && h.pulse) out.push(h); }
    return out;
  }
  P.rumble = {
    can: () => motors().length > 0,
    get: () => (CFG.rumble ? !!CFG.rumble() : rOn),
    set(v) { rOn = !!v; try { localStorage.setItem(RKEY, rOn ? 'on' : 'off'); } catch (e) { /* for this visit */ } if (rOn) { used = performance.now(); P.rumble.feel('hit'); } },
    feel(name, k) { const f = FEEL[name]; return f ? P.rumble.play(f[0] * (k || 1), f[1] * (k || 1), f[2]) : false; },
    play(strong, weak, ms) {
      const now = performance.now(), one = (v) => Math.max(0, Math.min(1, v || 0)), s = one(strong), w = one(weak), pow = s + w * 0.5;
      if (!P.rumble.get() || document.hidden || now - used > 20000 || !(pow > 0) || (now < rEnd && pow < rPow)) return false;
      const m = motors(); if (!m.length) return false;
      ms = Math.max(20, Math.min(1500, ms || 100)); rPow = pow; rEnd = now + ms;
      for (const a of m) { try { const q = a.playEffect ? a.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: s, weakMagnitude: w }) : a.pulse(Math.max(s, w), ms); if (q && q.catch) q.catch(() => {}); } catch (e) { /* it says it can and cannot */ } }
      return true;
    },
  };

  /* ── 5. the settings: PADLINK.panel(el) fills el with the rows of 3 and 4, in the game's own letters and with cfg.tone. A game that draws its Settings itself uses .view and .rumble ── */
  const PCSS = '.odp{display:grid;gap:.15em;text-align:left;font:inherit;color:inherit}.odp [hidden]{display:none!important}.odr{display:flex;align-items:center;justify-content:space-between;gap:1em;min-height:2.9em;margin:0;padding:.2em 0;cursor:pointer;text-transform:none;letter-spacing:normal}.odr>span:first-child{flex:1 1 8em;min-width:0}.odr small{display:block;opacity:.72;font-size:.8em;line-height:1.3}div.odr{cursor:default}' +
    '.odp input{appearance:none;-webkit-appearance:none;margin:0;flex:none;cursor:pointer;font-size:1em}.odp input[type=checkbox]{box-sizing:border-box;width:3.1em;height:1.75em;border-radius:1em;border:.13em solid currentColor;background:radial-gradient(circle at .8em 50%,currentColor .5em,transparent .55em);opacity:.8;transition:background-position .15s}' +
    '.odp input[type=checkbox]:checked{opacity:1;border-color:var(--a);background:radial-gradient(circle at calc(100% - .75em) 50%,var(--k,#0e0e16) .5em,transparent .55em) var(--a)}.odp input[type=range]{width:min(11em,46%);height:1.9em;background:linear-gradient(var(--a),var(--a)) 0 50%/var(--p,50%) .36em no-repeat,linear-gradient(currentColor,currentColor) 0 50%/100% .13em no-repeat}' +
    '.odp input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:1.35em;height:1.35em;border-radius:50%;background:var(--a);border:.14em solid var(--k,#0e0e16)}.odp input[type=range]::-moz-range-thumb{width:1.1em;height:1.1em;border-radius:50%;background:var(--a);border:.14em solid var(--k,#0e0e16)}' +
    '.ods{display:flex;gap:.3em;flex:none;max-width:100%}.odp .ods button{all:unset;box-sizing:border-box;cursor:pointer;min-height:2.3em;padding:.2em .8em;border-radius:.7em;border:.1em solid currentColor;opacity:.75;font:inherit;font-size:.92em;text-align:center}.odp .ods button[aria-pressed=true]{background:var(--a);color:var(--k,#0e0e16);border-color:var(--a);opacity:1}.odp :focus-visible{outline:.18em solid var(--a);outline-offset:.16em}@media (max-width:430px){.odm .odr{flex-wrap:wrap;gap:.2em .8em}}';
  P.panel = (el, o) => {
    styled(); o = o || {}; if (!document.getElementById('padlinkPanelCss')) { const st = document.createElement('style'); st.id = 'padlinkPanelCss'; st.textContent = PCSS + ':root{--a:' + (CFG.tone || '#ffd45e') + '}'; document.head.appendChild(st); }
    const seg = (k, l) => '<div class="odr"><span>' + (k === 'size' ? 'Size' : 'Place') + '</span><span class="ods" data-k="' + k + '">' + l.map((q) => '<button type="button" data-v="' + q[0] + '">' + q[1] + '</button>').join('') + '</span></div>';
    el.innerHTML = '<div class="odp"><label class="odr"><span>On-screen controller<small>Shows what you press, on a controller or the keyboard.</small></span><input type="checkbox" role="switch" data-k="on"></label><div class="odm" hidden><label class="odr"><span>Opacity</span><input type="range" min="20" max="100" step="5" data-k="alpha"></label>' +
      seg('size', [[0.75, 'Small'], [1, 'Medium'], [1.35, 'Large']]) + seg('place', [['left', 'Left'], ['middle', 'Middle'], ['right', 'Right']]) + '</div><label class="odr"><span>Rumble<small>On controllers that can.</small></span><input type="checkbox" role="switch" data-k="rumble"></label></div>';
    const box = el.firstChild, q = (s) => box.querySelector(s), on1 = q('[data-k=on]'), al = q('[data-k=alpha]'), ru = q('[data-k=rumble]');
    const sync = () => { on1.checked = V.on; q('.odm').hidden = !V.on; al.value = Math.round(V.alpha * 100); al.style.setProperty('--p', (al.value - 20) / 0.8 + '%'); ru.checked = P.rumble.get(); for (const s of box.querySelectorAll('.ods')) for (const b of s.children) b.setAttribute('aria-pressed', String(V[s.dataset.k]) === b.dataset.v); };
    box.addEventListener('input', (e) => { const k = e.target.dataset.k; if (k === 'on') P.view.set('on', on1.checked); else if (k === 'alpha') P.view.set('alpha', al.value / 100); else if (k === 'rumble') P.rumble.set(ru.checked); sync(); if (o.done) o.done(k); });
    box.addEventListener('click', (e) => { const b = e.target.closest('.ods button'); if (!b) return; const k = b.parentNode.dataset.k; P.view.set(k, k === 'size' ? +b.dataset.v : b.dataset.v); sync(); if (o.done) o.done(k); });
    al.addEventListener('keydown', (e) => { const d = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); al.value = +al.value + d; al.dispatchEvent(new Event('input', { bubbles: true })); });      // a controller's arrows are not trusted ones: the browser would not move the slider by itself
    if (o.tone) box.style.setProperty('--a', o.tone); if (o.ink) box.style.setProperty('--k', o.ink); sync(); return sync;
  };

  /* the keys: trusted ones only (a page's own synthetic keys, cfg.keys included, come from the pad and show there), never what goes into a text field */
  const ONE = { ShiftLeft: 'Shift', ShiftRight: 'Shift', NumpadEnter: 'Enter' }, SHORT = { Backspace: 'Back', Delete: 'Del', Control: 'Ctrl', PageUp: 'PgUp', PageDown: 'PgDn', CapsLock: 'Caps', Insert: 'Ins' };
  const spare = [{ code: CFG.caps && CFG.caps[0] ? CFG.caps[0][0] : '', t: 0, down: false }, { code: CFG.caps && CFG.caps[1] ? CFG.caps[1][0] : '', t: 0, down: false }], held = new Set();
  const priv = (e) => { const t = (e.composedPath && e.composedPath()[0]) || e.target; return !!(t && (t.isContentEditable || /^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && !/^(range|checkbox|radio|button|submit|color)$/.test(t.type)))) || !!document.querySelector('#intro.show') || !!(CFG.hush && CFG.hush()); };      // (and nothing during the opening: a PIN is typed there)
  function word(g, t) { const x = g.querySelector('text'); if (!x || x.textContent === t) return; x.textContent = t; x.setAttribute('font-size', t.length > 1 ? 11.5 : 14); g.classList.remove('off'); fit(g); }
  addEventListener('keydown', (e) => {
    if (!box || !V.on || !e.isTrusted || e.repeat || !e.code || priv(e)) return;
    const c = ONE[e.code] || e.code; let g = keyF.querySelector('[data-k="' + c + '"]'); const t = e.key.length === 1 ? e.key.toUpperCase() : SHORT[e.key] || e.key;
    if (!g) { if (/^(Meta|OS)/.test(e.code) || t.length > 9) return; let s = spare.find((o) => o.code === c); if (!s) { s = spare.slice().sort((a, b) => a.down - b.down || a.t - b.t)[0]; if (s.down) light(keyF, '*' + spare.indexOf(s), false); s.code = c; } s.t = performance.now(); s.down = true; g = keyF.querySelector('[data-k="*' + spare.indexOf(s) + '"]'); word(g, t); }
    else if (/^Key/.test(c) && /^[^\s]$/.test(t)) word(g, t);              // a French keyboard has its A where ours has its Q
    held.add(g); g.classList.add('lit'); face('keys');
  }, true);
  addEventListener('keyup', (e) => { if (!box || !e.isTrusted) return; const c = ONE[e.code] || e.code, s = spare.find((o) => o.code === c), g = keyF.querySelector('[data-k="' + (s ? '*' + spare.indexOf(s) : c) + '"]'); if (s) s.down = false; if (g) { held.delete(g); g.classList.remove('lit'); } }, true);
  const loose = () => { for (const g of held) g.classList.remove('lit'); held.clear(); for (const s of spare) s.down = false; };
  addEventListener('blur', loose); document.addEventListener('visibilitychange', loose);
  show();
})();
