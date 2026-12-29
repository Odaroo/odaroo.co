/* ODAROO.CO IN VR — what hangs on the shelf, and who opened us. The front page hands over its own list (its order, its names, its two lines, its
   addresses), so there is one place to change them: play/index.html and SHELF in server/lobby.js. Opened by itself, this copy is used.
   by Odaroo & Co. */
'use strict';
window.SPACE = window.SPACE || {};
(function (SP) {
  const P = (() => { try { return window.parent !== window && window.parent.ODA_SPACE || null; } catch (e) { return null; } })(); SP.host = P; SP.alone = !P; SP.scene = new THREE.Scene(); SP.ART = '../art/'; SP.FROM = 'https://play.odaroo.co/';
  const own = [
    ['musicovery', 'MUSICOVERY', '../musicovery/', 'Move with the music.', 'Two timelines, one song.'], ['lusolao', 'LUSOLAO', '../lusolao/', 'A river of painted tiles.', 'Turn, swap, breathe.'], ['inkville', 'INKVILLE', '../inkville/', 'A rubberhose rumble.', 'Collect, play, battle online.'], ['lunatide', 'LUNATIDE', '/lunatide/', 'A dream-wind platformer', 'under a tidal moon.'],
    ['edgework', 'EDGEWORK', '../edgework/', 'Hold the blades. Press the seal.', 'Never touch an edge.'], ['vrlabs', 'VR ARCADE', '../vrlabs/', 'The arcade, after closing.', 'Nine games in your hands.'], ['chromeanimals', 'CHROME ANIMALS', '../chromeanimals/', 'A neon-noir massacre.', 'One hit kills. Pick a mask.'],
    ['youtube', 'YOUTUBE', 'https://www.youtube.com/@whoisodaroo', 'Visuals and captures.', 'Worlds in motion.', 1], ['twitch', 'TWITCH', 'https://www.twitch.tv/odaroo', 'Odaroo, live.', 'Unscripted.', 1], ['bandcamp', 'BANDCAMP', 'https://odaroo.bandcamp.com/', 'Soundtracks.', 'Concept albums.', 1], ['soundcloud', 'SOUNDCLOUD', 'https://soundcloud.com/odaroo', 'More music by Odaroo.', 'Streaming on SoundCloud.', 1], ['discord', 'DISCORD', 'https://discord.gg/ENY6PbKT7f', 'The Odaroo & Co. community.', 'News, playtests, leaderboards.', 1],
  ].map(([slug, title, href, a, b, s]) => ({ slug, title, href, lines: [a, b], row: s ? 'social' : 'media' }));
  const bare = /^(www\.)?odaroo\.co$/i.test(location.hostname); if (bare) for (const g of own) if (!/^http/.test(g.href)) g.href = SP.FROM + g.href.replace(/^[./]+/, '');
  SP.bare = bare;      // no games beside us there: VR cannot go on into one
  SP.front = !P && !bare && /[?&]from=front\b/.test(location.search);      // somebody with a headset, sent on by the key on odaroo.co (../index.html, skyAway)
  SP.list = P && P.list && P.list().length ? P.list() : own; SP.first = P && P.lit ? P.lit() : SP.list[0].slug;
})(window.SPACE);
