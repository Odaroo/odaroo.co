/* THE ARCADE — the light that falls on everything you can move, and the skin such things wear.

   The room's light is baked into its walls; a thing in your hand has no wall to be baked into. So Blender also hung a grid of small
   cubes through the room and wrote down what falls on each from six sides (js/arcade-probes.js): warm by the lamps, rose under the
   sign, blue at the windows.
     LAB.light.on(m.uniforms.amb.value, x, y, z, ease)   the light at that place, given to one thing
     LAB.light.set({ sky, side, ground, left, right, front, back })   in a game's own world, which has no grid: the light in a few colours
     LAB.lit({ map, env, box, boxAt, color, gloss, bones, zones, fuzz, hand })   the material: smooth and soft, one or two texture reads, no lamps of three's own
                        zones: n   one mesh for things that stand in n places, each with the light of its own (m.zones[i] is what LAB.light.on takes)
                        fuzz: 0…1  a soft bright rim: fur, felt
                        hand       for js/vr-hand.js: the soft shade in its folds, and the three darts on its back
     LAB.lit.merge([{ geo, at, color, ao, kind, bone, zone }, …])   three's own shapes made ready for it, joined into one
   The gloves (js/arcade-gloves.js) wear it in every place, so a game says once, in enter(), what its light is like. by Odaroo & Co. */
'use strict';
(function () {
  const T = THREE, LAB = window.LAB;

  // ═══ the light on things that move ════════════════════════════════════════════════════════════════════════════════════════
  const L = (LAB.light = { grid: null, base: 1, lamp: { card: new T.Vector3(), neon: new T.Vector3(), desk: new T.Vector3() } }), _c = new T.Color(), V6 = () => Array.from({ length: 6 }, () => new T.Vector3(0.3, 0.3, 0.3));
  const b64 = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  const free = V6();                                     // the light where there is no grid: a sky, a horizon and a floor
  L.set = (o) => { const f = (k, c) => { _c.set(c); free[k].set(_c.r, _c.g, _c.b); }; const side = o.side == null ? 0x9088a8 : o.side; f(2, o.sky == null ? 0xc8c4dc : o.sky); f(3, o.ground == null ? 0x4a4460 : o.ground); f(0, o.right == null ? side : o.right); f(1, o.left == null ? side : o.left); f(4, o.back == null ? side : o.back); f(5, o.front == null ? side : o.front); };
  L.set({});
  L.use = (on) => { if (!on) { L.grid = null; return; } const D = window.ARCADE_LIGHT; if (!D) return; if (!D.S) { D.S = b64(D.still); D.P = b64(D.lamps); D.fs = Float32Array.from(D.S, (v) => (v / 255) ** 2 * D.top.still); D.fp = new Float32Array(D.P.length); const t = [D.top.card, D.top.neon, D.top.desk]; for (let i = 0; i < D.P.length; i++) D.fp[i] = (D.P[i] / 255) ** 2 * t[i % 3]; } L.grid = D; };
  const acc = new Float32Array(18);
  // amb = six vectors (a uniform); ease 0..1 lets a thing that is carried change its light softly
  L.on = function (amb, x, y, z, ease) {
    const D = L.grid; if (!D) { for (let f = 0; f < 6; f++) amb[f].copy(free[f]); return; }
    const [nx, ny, nz] = D.n, gx = Math.min(nx - 1.001, Math.max(0, (x - D.from[0]) / (D.to[0] - D.from[0]) * (nx - 1))), gy = Math.min(ny - 1.001, Math.max(0, (y - D.from[1]) / (D.to[1] - D.from[1]) * (ny - 1))), gz = Math.min(nz - 1.001, Math.max(0, (z - D.from[2]) / (D.to[2] - D.from[2]) * (nz - 1)));
    const ix = gx | 0, iy = gy | 0, iz = gz | 0, fx = gx - ix, fy = gy - iy, fz = gz - iz, A = L.lamp.card, B = L.lamp.neon, C = L.lamp.desk, S = D.fs, P = D.fp; acc.fill(0);
    for (let c = 0; c < 8; c++) {
      const w = (c & 1 ? fx : 1 - fx) * (c & 2 ? fy : 1 - fy) * (c & 4 ? fz : 1 - fz); if (w < 1e-4) continue; let i = (((iy + (c >> 1 & 1)) * nz + iz + (c >> 2 & 1)) * nx + ix + (c & 1)) * 18;
      for (let f = 0; f < 18; f += 3, i += 3) { const a = P[i] * w, b = P[i + 1] * w, d = P[i + 2] * w, s = L.base * w; acc[f] += S[i] * s + a * A.x + b * B.x + d * C.x; acc[f + 1] += S[i + 1] * s + a * A.y + b * B.y + d * C.y; acc[f + 2] += S[i + 2] * s + a * A.z + b * B.z + d * C.z; }
    }
    const e = ease == null ? 1 : ease; for (let f = 0; f < 6; f++) { const v = amb[f]; v.x += (acc[f * 3] - v.x) * e; v.y += (acc[f * 3 + 1] - v.y) * e; v.z += (acc[f * 3 + 2] - v.z) * e; }
  };

  // ═══ the material ═════════════════════════════════════════════════════════════════════════════════════════════════════════
  /* attributes: position, normal, uv, paint (rgb = its colour in light terms, a = how open the spot is), kind (0 paint, 1 shell colour x paint, 2 the picture, 3 metal, 4 the print on the back) */
  LAB.lit = function (o) {
    o = o || {}; const D = {}, Z = o.zones || 1, U = { amb: { value: [].concat(...Array.from({ length: Z }, V6)) }, shell: { value: new T.Color(o.color == null ? 0xffffff : o.color) }, glow: { value: new T.Color(0) }, gloss: { value: o.gloss == null ? 0.5 : o.gloss } };
    if (o.map) { D.MAP = 1; U.map = { value: o.map }; U.cell = { value: new T.Vector4(0, 0, 1, 1) }; }
    if (o.env) { D.ENV = 1; U.env = { value: o.env }; U.boxA = { value: new T.Vector3().fromArray(o.box[0]) }; U.boxB = { value: new T.Vector3().fromArray(o.box[1]) }; U.boxAt = { value: new T.Vector3().fromArray(o.boxAt) }; U.envK = LAB.lit.envK; }
    if (o.bones) { D.BONES = o.bones; U.bone = { value: Array.from({ length: o.bones }, () => new T.Matrix4()) }; }
    if (Z > 1) D.ZONES = Z; if (o.hand) D.HAND = 1; if (o.fuzz) D.FUZZ = o.fuzz.toFixed(3);
    const M = new T.ShaderMaterial({ defines: D, uniforms: U, transparent: !!o.transparent, side: o.side || T.FrontSide, vertexShader: `
      attribute vec4 paint; attribute float kind; varying vec3 vP; varying vec3 vN; varying vec2 vUv; varying vec4 vC; varying float vK;
      #ifdef BONES
        attribute vec2 joint; attribute float share; uniform mat4 bone[BONES];
      #endif
      #ifdef ZONES
        attribute float zone; uniform vec3 amb[6 * ZONES]; varying vec3 vL;
      #endif
      #ifdef HAND
        attribute float aAO; attribute float aPart; attribute vec3 aRest; varying vec4 vR;
      #endif
      void main() { vUv = uv; vC = paint; vK = kind; vec4 p = vec4(position, 1.0); vec3 n = normal;
        #ifdef BONES
          mat4 m = bone[int(joint.x + .5)] * share + bone[int(joint.y + .5)] * (1.0 - share); p = m * p; n = mat3(m) * n;
        #endif
        #ifdef HAND
          vC.a *= aAO; vR = vec4(aRest, aPart);
        #endif
        vec4 w = modelMatrix * p; vP = w.xyz; vN = mat3(modelMatrix) * n;
        #ifdef ZONES
          int z = int(zone + .5) * 6; vec3 l = normalize(vN); vec3 q = l * l; vL = q.x * (l.x > 0.0 ? amb[z] : amb[z + 1]) + q.y * (l.y > 0.0 ? amb[z + 2] : amb[z + 3]) + q.z * (l.z > 0.0 ? amb[z + 4] : amb[z + 5]);
        #endif
        gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: `
      #ifdef ZONES
        varying vec3 vL;
      #else
        uniform vec3 amb[6];
      #endif
      uniform vec3 shell; uniform vec3 glow; uniform float gloss; varying vec3 vP; varying vec3 vN; varying vec2 vUv; varying vec4 vC; varying float vK;
      #ifdef MAP
        uniform sampler2D map; uniform vec4 cell;
      #endif
      #ifdef HAND
        varying vec4 vR; float dart(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0), e = t * 2.0 - 1.0; return length(p - a - d * t) - .00145 * (1.0 - .7 * e * e * e * e); }
      #endif
      #ifdef ENV
        uniform sampler2D env; uniform vec3 boxA; uniform vec3 boxB; uniform vec3 boxAt; uniform vec3 envK;
      #endif
      #ifdef ZONES
        vec3 light(vec3 n) { return vL; }
      #else
      vec3 light(vec3 n) { vec3 q = n * n; return q.x * (n.x > 0.0 ? amb[0] : amb[1]) + q.y * (n.y > 0.0 ? amb[2] : amb[3]) + q.z * (n.z > 0.0 ? amb[4] : amb[5]); }
      #endif
      void main() {
        vec3 n = normalize(vN), v = normalize(vP - cameraPosition); float k = floor(vK + .5), sh = gloss, metal = 0.0; vec3 c = vC.rgb, em = vec3(0.0);
        if (k == 1.0) c *= shell; else if (k == 3.0) { metal = 1.0; sh = .82; }
        #ifdef MAP
          vec4 t = texture2D(map, cell.xy + vUv * cell.zw);
          if (k == 2.0) { c = mix(vec3(.0035, .003, .014), vec3(.86, .87, .90), t.r); em = glow * t.g * (.62 - .45 * t.r) + min(glow, vec3(1.0)) * t.r * .20; sh = .92; } else if (k == 4.0) { c = mix(c * shell, vec3(.80, .78, .74), t.b * .9); }
        #endif
        #ifdef HAND
          float seam = min(dart(vR.xz, vec2(0.0, .024), vec2(0.0, -.019)), min(dart(vR.xz, vec2(-.0140, .021), vec2(-.0180, -.015)), dart(vR.xz, vec2(.0140, .021), vec2(.0178, -.015)))), wide = fwidth(vR.x) + fwidth(vR.z); if (vR.w > 4.5 && vR.w < 5.5 && vR.y > 0.0) c = mix(vec3(.042, .017, .030), c, smoothstep(-wide * .5, wide * .5, seam));
        #endif
        float ao = vC.a; vec3 r = reflect(v, n); float f = 1.0 - clamp(-dot(v, n), 0.0, 1.0); f *= f * f * f; vec3 lit = light(n) * ao;
        #ifdef ENV
          vec3 s = max((boxB - vP) / r, (boxA - vP) / r); vec3 q = normalize(vP + r * min(min(s.x, s.y), s.z) - boxAt); vec3 m = textureLod(env, vec2(atan(q.z, q.x) * .15915494 + .5, .5 - asin(clamp(q.y, -1.0, 1.0)) * .31830989), (1.0 - sh) * 6.0).rgb * envK;
        #else
          vec3 m = light(r) * .8;
        #endif
        vec3 col = mix(c * lit, c * m * 1.6, metal * .85) + m * ao * (mix(.045 * sh, 0.0, metal) + sh * .55 * f) + em;
        #ifdef FUZZ
          float rim = 1.0 - clamp(-dot(v, n), 0.0, 1.0); col += (c * .6 + .4) * lit * rim * rim * FUZZ;
        #endif
        float top = max(max(col.r, col.g), max(col.b, 1e-4)); if (top > .62) col *= (.62 + .38 * (1.0 - exp((.62 - top) / .38))) / top;      // the same soft shoulder as the baked walls
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }` });
    if (Z > 1) M.zones = Array.from({ length: Z }, (_, i) => U.amb.value.slice(i * 6, i * 6 + 6)); return M;
  };
  LAB.lit.envK = { value: new T.Vector3(1, 1, 1) };

  /* shapes of three's own, joined into one mesh with everything the material asks for. color is what you would type for a page
     (0xff5a5f), at a Matrix4 or [x, y, z], ao how open the spot is, kind 0 paint, 3 metal,
     bone (and share) for a material made with bones: which matrix moves it; zone: whose light it wears; uv [x, y, w, h]: its corner of the picture */
  LAB.lit.merge = function (parts) {
    const bent = parts.some((p) => p.bone != null), many = parts.some((p) => p.zone != null), zone = [], joint = [], share = [], pos = [], nor = [], paint = [], kind = [], uv = [], idx = [], c = new T.Color(), v = new T.Vector3(), nm = new T.Matrix3(), I = new T.Matrix4(), v2 = new T.Vector3();
    for (const p of parts) {
      const g = p.geo, m = Array.isArray(p.at) ? new T.Matrix4().makeTranslation(...p.at) : p.at || I, at = pos.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; nm.getNormalMatrix(m); c.set(p.color == null ? 0xffffff : p.color); const flip = m.determinant() < 0;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); paint.push(c.r, c.g, c.b, typeof p.ao === 'function' ? p.ao(P.getX(i), P.getY(i), P.getZ(i)) : p.ao == null ? 1 : p.ao); kind.push(p.kind || 0); if (many) zone.push(p.zone || 0); if (bent) { joint.push(p.bone || 0, 0); share.push(typeof p.share === 'function' ? p.share(v2.fromBufferAttribute(P, i)) : 1); } { const w = p.uv, a = U ? U.getX(i) : 0, b = U ? U.getY(i) : 0; w ? uv.push(w[0] + a * w[2], w[1] + b * w[3]) : uv.push(a, b); } }
      const x = g.index, n = x ? x.count : P.count; for (let i = 0; i < n; i += 3) { const a = at + (x ? x.getX(i) : i), b = at + (x ? x.getX(i + 1) : i + 1), d = at + (x ? x.getX(i + 2) : i + 2); flip ? idx.push(a, d, b) : idx.push(a, b, d); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('paint', new T.Float32BufferAttribute(paint, 4)); g.setAttribute('kind', new T.Float32BufferAttribute(kind, 1)); if (many) g.setAttribute('zone', new T.Float32BufferAttribute(zone, 1)); if (bent) { g.setAttribute('joint', new T.Float32BufferAttribute(joint, 2)); g.setAttribute('share', new T.Float32BufferAttribute(share, 1)); } g.setIndex(idx); g.computeBoundingSphere(); return g;
  };
})();
