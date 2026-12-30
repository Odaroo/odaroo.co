/* ODAROO & CO. — KEPT ON THE DEVICE (Odaroo, 2026-12-29: "make all games offline ready, don't write offline ready on any of the games").
   One copy beside vr-pass.js in every game of the arcade; the master is tools/vr-kit/keep.js (node tools/vr-kit/sync.cjs copies it). Nothing is shown and nothing is asked.
   The worker (sw.js) keeps what the page names, and whatever is fetched after that. What a game would fetch only later (the next rivers, the rooms of its VR view, the songs) stands in
   files.json (node tools/keep-files.cjs writes it). Once somebody has stayed a while it is asked for here, one file after the other, and the worker keeps it: quickly while nobody plays,
   a file now and then while somebody does, and not at all in a headset, during a song, or with "save data" switched on. Songs wait for a line that is not a mobile one.
   After an update only what has changed comes again: the server answers "still the same" to everything else, and songs lie in a store of their own that no update empties.
     KEEP.still = true   nothing is asked for while somebody plays      KEEP.want = (file) => is this one wanted yet?
     KEEP.now()    everything at once (the tests do that)      KEEP.state   'waiting' | 'keeping' | 'kept' | why not      KEEP.left   files still to come      KEEP.late   which ones did not */
(function (W) {
  'use strict';
  const own = /(^|\.)(localhost|odaroo\.test)$|^play\.odaroo\.co$|^127\.0\.0\.1$/.test(location.hostname);
  if (W.KEEP || !own || !/^https?:$/.test(location.protocol) || !('serviceWorker' in navigator) || !W.caches || /[?&]dev\b/.test(location.search) || (parent !== W && !/\/space\//.test(location.pathname))) return;
  const same = (r, size, tag) => { const e = r.headers.get('etag'); return e ? bare(e) === bare(tag) : +r.headers.get('content-length') === size; };      // songs and films carry no mark
  const nap = (ms) => new Promise((r) => setTimeout(r, ms)), base = location.href.split(/[?#]/)[0].replace(/[^\/]*$/, ''), folder = new URL(base).pathname, line = () => navigator.connection || {};
  const phone = /Android|iPhone|iPad/i.test(navigator.userAgent), bare = (t) => String(t || '').replace(/^W\//, ''), rest = () => document.hidden || !W.VRPASS || !VRPASS.rest || VRPASS.rest(), worn = () => !!(W.VRPASS && VRPASS.busy);
  const K = W.KEEP = { state: 'waiting', left: -1, wait: 45000, still: false, want: null, now: (quick) => K.run || (K.run = keep(quick !== false).then((s) => { K.state = s; K.run = null; return s; }, (e) => { K.state = 'stopped: ' + e.message; K.run = null; return K.state; })) };
  async function keep(quick) {
    if (line().saveData) return 'save data is on'; for (let i = 0; !navigator.serviceWorker.controller; i++) { if (i > 40) return 'no worker'; await nap(500); }
    K.state = 'keeping'; const list = (await (await fetch(base + 'files.json', { cache: 'no-cache' })).json()).files, room = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate().catch(() => null) : null;
    let free = room && room.quota ? room.quota - room.usage : Infinity; const late = K.late = []; const mine = await caches.open('odapp-' + folder), songs = await caches.open('odasong-' + folder), names = new Set(); K.left = list.length;
    for (const [f, size, tag, song] of list) {
      const url = new URL(f, base).href, store = song ? songs : mine, was = await store.match(url); if (song) names.add(url); if ((was && same(was, size, tag)) || (K.want && !was && !K.want(f))) { K.left--; continue; }
      if (song && !was && (line().type === 'cellular' || (phone && !line().type))) { late.push(f); continue; }      // a song that is played is kept in any case
      if (free < size * 2 + 6e7) { late.push(f); continue; }
      if (!quick) for (;;) { if (navigator.onLine !== false && !worn()) { if (rest()) { await nap(250); break; } if (!K.still) { await nap(6000); break; } } await nap(3000); }
      const r = await fetch(url, { cache: 'no-cache' }).catch(() => null); if (r && r.ok && !r.redirected && same(r, size, tag)) await store.put(url, r); else late.push(f); free -= size; K.left--;
    }
    for (const q of await songs.keys()) if (!names.has(q.url)) await songs.delete(q);      // a song that is no longer in the game
    if (navigator.storage && navigator.storage.persist && !/Firefox/.test(navigator.userAgent)) navigator.storage.persist().catch(() => {});      // (Firefox would ask the player)
    if (/^play\.|localhost$/.test(location.hostname) && folder !== '/') navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {});      // and the page with all the games, so that the way back leads somewhere
    return late.length ? late.length + ' files wait for another day' : 'kept';
  }
  const go = () => setTimeout(function again() { K.now(false).then((s) => { if (s !== 'kept') setTimeout(again, 3e5); }); }, K.wait);
  if (document.readyState === 'complete') go(); else W.addEventListener('load', go);
})(window);
