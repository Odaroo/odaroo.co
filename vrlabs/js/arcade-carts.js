/* THE ARCADE — the nine cartridges: their shells, their pictures, one draw each. The front is the arcade's own cartridge picture
   (play/art/cart-*.png), the back has a serial line, the shell is thick and moulded, with gold contacts underneath.
     LAB.carts.GAMES   the nine games, in the order they stand in the shelves
     LAB.carts.load(env, box, boxAt)   nine meshes, lit by LAB.light (js/arcade-light.js)
     LAB.carts.shell(far)   the shell alone; .sheet(list, columns, width, height)   the pictures of any other list (../space/js/shelf.js)      by Odaroo & Co. */
'use strict';
(function () {
  const T = THREE, LAB = window.LAB;

  // ═══ the shell of a cartridge ═════════════════════════════════════════════════════════════════════════════════════════════
  /* The outline is the arcade's own, on its grid of 40 (the chipped corner and all). It is worked out at 4.2 mm a square and then made half as
     large again (BIG): 19.5 by 23.3 cm and 3.3 thick, a thing for two hands that one can hold. It is turned out of rings: the outline again and again, each a little further in and at another depth, so every edge is truly round. */
  const S = 0.0042, OUT = [[4.5, 1.5], [28.5, 1.5], [28.5, 6.5], [35.5, 6.5], [35.5, 38.5], [4.5, 38.5]].map(([x, y]) => [(x - 20) * S, (20 - y) * S]), CONCAVE = 2; let STEP = 5;
  const BIG = 1.5, THICK = 0.022; LAB.CART = { w: 31 * S * BIG, h: 37 * S * BIG, d: THICK * BIG, s: S * BIG };
  function ring(d, R) {
    const P = []; for (let i = 0; i < 6; i++) {
      const p = OUT[i], a = OUT[(i + 5) % 6], b = OUT[(i + 1) % 6], l0 = Math.hypot(p[0] - a[0], p[1] - a[1]), l1 = Math.hypot(b[0] - p[0], b[1] - p[1]), n0 = [(p[1] - a[1]) / l0, -(p[0] - a[0]) / l0], n1 = [(b[1] - p[1]) / l1, -(b[0] - p[0]) / l1];      // the outline runs clockwise: these point inward
      const sg = i === CONCAVE ? -1 : 1, rr = i === CONCAVE ? R + d : Math.max(0.0004, R - d), cx = p[0] + (n0[0] + n1[0]) * (d + sg * rr), cy = p[1] + (n0[1] + n1[1]) * (d + sg * rr);
      for (let k = 0; k <= STEP; k++) { const t = k / STEP * Math.PI / 2, x = n0[0] * Math.cos(t) + n1[0] * Math.sin(t), y = n0[1] * Math.cos(t) + n1[1] * Math.sin(t); P.push([cx - sg * x * rr, cy - sg * y * rr, -x, -y]); }
    } return P;
  }
  /* two shells: the fine one for your hand, and a plainer one (a quarter of the triangles, the same outline) for a cartridge that stands in its niche across the room */
  function shellGeometry(far) {
    STEP = far ? 2 : 5;
    const pos = [], nor = [], uv = [], paint = [], kind = [], idx = [], R = 0.0042, D = THICK / 2, b = 0.0032; const lin = (h) => { const c = new T.Color(h); return [c.r, c.g, c.b]; };
    const WHITE = lin(0xf4efe6), PLAIN = [1, 1, 1], GOLD = lin(0xffc861), INK = lin(0x14122a), DARK = lin(0x0c0a16);
    const put = (x, y, z, nx, ny, nz, u, v, c, a, k) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(u, v); paint.push(c[0], c[1], c[2], a); kind.push(k); return pos.length / 3 - 1; };
    const U = (x) => (x / S + 20) / 40, W = (y) => (20 - y / S) / 40;
    // P = [how far in, depth, the slope of the skin (out, forward), colour, openness, kind]
    function skin(P, mirror) { let last = null; for (const [d, z, no, nz, c, a, k] of P) { if (d == null) { last = null; continue; } const r = ring(d, R), at = pos.length / 3; for (const [x, y, ox, oy] of r) put(x, y, z, ox * no, oy * no, nz, mirror ? 1 - U(x) : U(x), W(y), c, a, k); if (last != null) for (let i = 0, n = r.length; i < n; i++) { const j = (i + 1) % n; idx.push(last + i, last + j, at + j, last + i, at + j, at + i); } last = at; } }
    function lid(d, z, nz, c, a, k, mirror) { const r = ring(d, R), at = pos.length / 3, tri = T.ShapeUtils.triangulateShape(r.map((p) => new T.Vector2(p[0], p[1])), []); for (const [x, y] of r) put(x, y, z, 0, 0, nz, mirror ? 1 - U(x) : U(x), W(y), c, a, k); for (const t of tri) nz > 0 ? idx.push(at + t[0], at + t[1], at + t[2]) : idx.push(at + t[0], at + t[2], at + t[1]); }
    const arc = (d0, z0, r, from, to, n, c, a, k) => { n = far ? 2 : n; return Array.from({ length: n + 1 }, (_, i) => { const t = (from + (to - from) * i / n) * Math.PI / 180; return [d0 + r - r * Math.cos(t), z0 + r * Math.sin(t), Math.cos(t), Math.sin(t), c, a, k]; }); };
    const rim = 3 * S, deep = 0.0013;
    // front: the coloured side, the round shoulder, the white rim, a step down, the picture
    skin([[0.0006, -0.002, 1, 0, PLAIN, 0.5, 1], [0.0006, -0.0012, 1, 0, PLAIN, 0.5, 1], [0, -0.0010, 0.8, -0.6, PLAIN, 0.8, 1], [0, -0.0004, 1, 0, PLAIN, 1, 1], ...arc(0, D - b, b, 0, 90, 5, PLAIN, 1, 1)]);
    skin([[b * 0.42, D - 0.0009, 1, 0, WHITE, 0.8, 0], [b * 0.55, D + 0.0002, 0.7, 0.7, WHITE, 1, 0], [b * 0.8, D + 0.0006, 0.12, 0.99, WHITE, 1, 0], [rim - 0.0009, D + 0.0006, 0, 1, WHITE, 1, 0], [rim - 0.0002, D + 0.0003, -0.6, 0.8, WHITE, 0.9, 0], [rim, D - 0.0004, -1, 0.1, WHITE, 0.62, 0], [rim + 0.0002, D - deep, -0.9, 0.43, WHITE, 0.45, 0]]);
    skin([[rim, D - deep, 0, 1, DARK, 0.45, 2], [rim + 0.0035, D - deep, 0, 1, DARK, 1, 2]]); lid(rim + 0.0035, D - deep, 1, DARK, 1, 2);
    // the seam round the middle, and the back
    skin([[0.0006, -0.002, 1, 0, PLAIN, 0.5, 1], [0.0006, -0.0034, 1, 0, PLAIN, 0.5, 1], [0, -0.0036, 0.8, 0.6, PLAIN, 0.8, 1], [0, -0.0042, 1, 0, PLAIN, 1, 1], ...arc(0, -(D - b), b, 0, -90, 5, PLAIN, 1, 1), [rim * 0.9, -D, 0, -1, PLAIN, 1, 1], [rim * 0.9 + 0.0007, -D + 0.0002, -0.5, -0.86, PLAIN, 0.85, 1], [rim * 0.9 + 0.001, -D + 0.001, -0.8, -0.6, PLAIN, 0.6, 1], [null], [rim * 0.9 + 0.001, -D + 0.001, 0, -1, PLAIN, 0.6, 4], [rim * 0.9 + 0.004, -D + 0.001, 0, -1, PLAIN, 1, 4]]); lid(rim * 0.9 + 0.004, -D + 0.001, -1, PLAIN, 1, 4, false);
    // small parts, from three's own shapes: the board with its gold contacts, five ribs for the thumb on each side, two screws
    const add = (g, m, c, a, k) => { g.applyMatrix4(m); const at = pos.length / 3, p = g.attributes.position, q = g.attributes.normal; for (let i = 0; i < p.count; i++) put(p.getX(i), p.getY(i), p.getZ(i), q.getX(i), q.getY(i), q.getZ(i), 0, 0, c, a, k); const x = g.index; for (let i = 0; i < x.count; i++) idx.push(at + x.getX(i)); }, M = (x, y, z) => new T.Matrix4().makeTranslation(x, y, z);
    const y0 = -18.5 * S; add(new T.BoxGeometry(24 * S, 0.012, 0.0022), M(0, y0 - 0.002, 0), INK, 0.9, 0); for (let i = 0; i < 12; i++) for (const s of far ? [1] : [1, -1]) add(new T.BoxGeometry(1.25 * S, 0.0062, 0.0004), M((i - 5.5) * 1.9 * S, y0 - 0.0042, s * 0.0013), GOLD, 1, 3);
    const rib = (x, y) => { const g = new T.CapsuleGeometry(0.0011, THICK * 0.52, 2, 6); g.rotateX(Math.PI / 2); add(g, M(x, y, 0), PLAIN, 0.95, 1); }; if (!far) for (let i = 0; i < 6; i++) { rib(-15.5 * S, (4 - i * 1.15) * S); rib(15.5 * S, (4 - i * 1.15) * S); }
    const STEEL = lin(0xb9bcc6); if (!far) for (const x of [-9.5, 9.5]) { const g = new T.CylinderGeometry(0.0034, 0.0038, 0.0012, 18); g.rotateX(-Math.PI / 2); add(g, M(x * S, -14.2 * S, -D + 0.0005), STEEL, 1, 3); add(new T.BoxGeometry(0.0046, 0.0009, 0.0003), M(x * S, -14.2 * S, -D - 0.00015), DARK, 0.7, 0); }
    // every triangle turned the way its skin faces
    const at3 = (i) => new T.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); for (let i = 0; i < idx.length; i += 3) { const a = at3(idx[i]), f = at3(idx[i + 1]).sub(a).cross(at3(idx[i + 2]).sub(a)); let d = 0; for (let k = 0; k < 3; k++) { const q = idx[i + k] * 3; d += f.x * nor[q] + f.y * nor[q + 1] + f.z * nor[q + 2]; } if (d < 0) { const q = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = q; } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('paint', new T.Float32BufferAttribute(paint, 4)); g.setAttribute('kind', new T.Float32BufferAttribute(kind, 1)); g.setIndex(idx); g.scale(BIG, BIG, BIG); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }

  // ═══ the nine pictures, on one sheet ══════════════════════════════════════════════════════════════════════════════════════
  /* red = the arcade's picture, sharp; green = its halo; blue = what is printed on the back. One texture for all nine */
  const CELL = 341, SHEET = 1024;
  async function sheet(list, cols = 3, SW = SHEET, SH = SHEET) {
    await LAB.fontReady; const mk = () => { const c = document.createElement('canvas'); c.width = SW; c.height = SH; return [c, c.getContext('2d', { willReadFrequently: true })]; }, [, g] = mk(), [hc, h] = mk(), [, p] = mk(); for (const q of [g, h, p]) { q.fillStyle = '#000'; q.fillRect(0, 0, SW, SH); }
    for (let i = 0; i < list.length; i++) {
      const m = list[i], x0 = (i % cols) * CELL, y0 = Math.floor(i / cols) * CELL, k = CELL / 40; g.save(); g.beginPath(); g.rect(x0, y0, CELL, CELL); g.clip();
      if (m.pic) { const im = new Image(); im.src = m.pic; try { await im.decode(); g.imageSmoothingQuality = 'high'; g.drawImage(im, 21.3, 20.7, 219.4, 221.6, x0, y0, CELL, CELL); } catch (e) { console.warn('no picture for ' + m.slug); } }
      else { const f = LAB.MARKS[m.mark]; g.fillStyle = '#fff'; for (let y = 0; y < 80; y++) for (let x = 0; x < 80; x++) if (f(x / 2 + 0.25, y / 2 + 0.25)) g.fillRect(x0 + x * k / 2, y0 + y * k / 2, k / 2 + 0.5, k / 2 + 0.5); }
      g.restore();
      // the back: a serial line, the name, the maker, and a piece of advice
      p.save(); p.translate(x0 + CELL, y0); p.scale(-1, 1); p.fillStyle = '#fff'; p.textAlign = 'center'; const T_ = (s, y, px) => { do { p.font = px + 'px ' + LAB.font; px--; } while (p.measureText(s).width > CELL * 0.60 && px > 7); p.fillText(s, CELL * 0.5, y * k); };
      T_(m.title, 14.5, 26); p.fillRect(9.5 * k, 16 * k, 21 * k, 2); T_('ODAROO & CO.', 19.6, 17); T_('SERIAL OC-' + String(i + 1).padStart(2, '0'), 23, 15); T_('NO BATTERY INSIDE', 26.4, 11); T_('IF IT STUTTERS, BLOW', 28.4, 11);
      for (let q = 0, x = 10; x < 30; q++) { const w = [0.35, 0.2, 0.55, 0.2, 0.35, 0.8, 0.2][(q * 3 + i * 5) % 7]; p.fillRect(x * k, 30 * k, w * k, 2.6 * k); x += w + [0.3, 0.5, 0.25][(q + i) % 3]; } p.restore();
    }
    h.filter = 'blur(9px)'; h.globalCompositeOperation = 'lighter'; h.drawImage(g.canvas, 0, 0); h.filter = 'blur(22px)'; h.drawImage(g.canvas, 0, 0); h.filter = 'none';
    const a = g.getImageData(0, 0, SW, SH), b = h.getImageData(0, 0, SW, SH).data, c = p.getImageData(0, 0, SW, SH).data, d = a.data; for (let i = 0; i < d.length; i += 4) { const v = (d[i] / 255 - 0.42) / 0.24, s = v < 0 ? 0 : v > 1 ? 1 : v * v * (3 - 2 * v); d[i] = s * 255; d[i + 1] = b[i] * 0.8; d[i + 2] = c[i]; d[i + 3] = 255; }
    g.putImageData(a, 0, 0); hc.width = 1; const t = new T.CanvasTexture(g.canvas); t.flipY = false; t.colorSpace = T.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t;
  }

  // ═══ the games ════════════════════════════════════════════════════════════════════════════════════════════════════════════
  const ART = '../art/cart-';
  const GAMES = [
    { slug: 'inkville', title: 'INKVILLE', col: '#ffb23a', shell: 0xd9962a, line: 'A rubberhose rumble. Collect, battle, play.', tv: 0 },
    { slug: 'lunatide', title: 'LUNATIDE', col: '#a98cff', shell: 0x5b3fd0, line: 'A dream-wind platformer under a tidal moon.', tv: 1 },
    { slug: 'lusolao', title: 'LUSOLAO', col: '#5b9dff', shell: 0xe8ecf2, line: 'A river of painted tiles. Turn, swap, breathe.', tv: 2 },
    { id: 'moonrun', title: 'MOONRUN', mark: 'moonrun', col: '#ffdc62', shell: 0x3a3f9a, line: 'Run the rooftops of the harbour by moonlight.', here: true },
    { id: 'toss', title: 'MOONSTONE TOSS', mark: 'toss', col: '#4fe0f2', shell: 0x1f9fc4, line: 'Throw glowing stones through the gold hoop.', here: true },
    { id: 'range', title: 'GLOVE RANGE', mark: 'glove', col: '#ff83bd', shell: 0xe0567f, line: 'Call the stars to your hand. Light the lanterns.', here: true },
    { slug: 'edgework', title: 'EDGEWORK', col: '#ff3a3f', shell: 0x1a171d, line: "Don't get cut :>", tv: 3 },
    { slug: 'chromeanimals', title: 'CHROME ANIMALS', col: '#ff2fa0', shell: 0xe22566, line: 'Neon streets. One hit. Pick a mask.', tv: 4 },
    { slug: 'musicovery', title: 'MUSICOVERY', col: '#35eeb8', shell: 0x129c86, line: 'A world that moves with the song.', tv: 5 },
  ];
  GAMES.forEach((g, i) => { g.i = i; g.id = g.id || g.slug; if (g.slug) g.pic = ART + g.slug + '.png'; });
  const C = (LAB.carts = { GAMES, geo: null, far: null, map: null, shell: shellGeometry, sheet, CELL });
  C.load = async function (env, box, boxAt) {
    if (!C.geo) { C.geo = shellGeometry(); C.far = shellGeometry(true); } if (!C.map) { C.map = await sheet(GAMES); LAB.renderer.initTexture(C.map); }
    return GAMES.map((g) => { const m = LAB.lit({ color: g.shell, map: C.map, env, box, boxAt, gloss: 0.62 }); m.uniforms.cell.value.set((g.i % 3) * CELL / SHEET, Math.floor(g.i / 3) * CELL / SHEET, CELL / SHEET, CELL / SHEET); const o = new T.Mesh(C.geo, m); o.name = 'cartridge ' + g.id; return o; });
  };
})();
