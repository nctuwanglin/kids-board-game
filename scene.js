/* 3D 棋桌：棋盤、棋子、鏡頭、動畫。只負責畫面，不懂規則。 */
(function () {
'use strict';
const T = THREE, { halma, glyph, TIP } = Rules, PI = Math.PI;
const KAI = '"LXGW WenKai TC","BiauKai","DFKai-SB","Kaiti TC",serif';
const MARBLE = ['#d3141f', '#f5b800', '#11954a', '#1557d6', '#7b2fc4', '#f4f4f0'];
const TH = .34; // 棋盤厚度
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const mix = (a, b, t) => a + (b - a) * t, ease = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;

/* ── 畫布材質 ── */
const cv = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
function wood(g, x, y, w, h, base, dark, n = 60, vert) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = base; g.fillRect(x, y, w, h); g.strokeStyle = dark; const L = vert ? h : w, S = vert ? w : h;
  for (let i = 0; i < n; i++) { const p = Math.random() * S, a = 2 + Math.random() * 7, f = .002 + Math.random() * .006, o = Math.random() * 9; g.globalAlpha = .04 + Math.random() * .13; g.lineWidth = .6 + Math.random() * 3; g.beginPath(); for (let l = 0; l <= L; l += 16) { const q = p + Math.sin(l * f + o) * a; vert ? g.lineTo(x + q, y + l) : g.lineTo(x + l, y + q); } g.stroke(); }
  g.restore(); }

const TEX = {
  xiangqi: () => cv(1152, 1272, (g, w, h) => { // 每格 120px，盤面 9.6 × 10.6
    wood(g, 0, 0, w, h, '#e3b36b', '#8a4f1c', 130, true); const P = 120, X = f => 96 + f * P, Y = r => 96 + (9 - r) * P; g.strokeStyle = g.fillStyle = '#3a1608'; g.lineWidth = 4;
    const L = (a, b, c, d) => { g.beginPath(); g.moveTo(X(a), Y(b)); g.lineTo(X(c), Y(d)); g.stroke(); };
    for (let r = 0; r < 10; r++) L(0, r, 8, r); for (let f = 0; f < 9; f++) if (f % 8) { L(f, 0, f, 4); L(f, 5, f, 9); } else L(f, 0, f, 9);
    for (const r of [0, 7]) { L(3, r, 5, r + 2); L(5, r, 3, r + 2); }
    g.lineWidth = 9; g.strokeRect(X(0) - 15, Y(9) - 15, P * 8 + 30, P * 9 + 30); g.lineWidth = 3.5;
    const tick = (f, r) => { for (const a of [-1, 1]) for (const b of [-1, 1]) { if (f + a < 0 || f + a > 8) continue; const x = X(f) + a * 11, y = Y(r) + b * 11; g.beginPath(); g.moveTo(x + a * 22, y); g.lineTo(x, y); g.lineTo(x, y + b * 22); g.stroke(); } };
    for (const r of [2, 7]) { tick(1, r); tick(7, r); } for (const r of [3, 6]) for (let f = 0; f < 9; f += 2) tick(f, r);
    g.font = '700 82px ' + KAI; g.textAlign = 'center'; g.textBaseline = 'middle'; const y = (Y(4) + Y(5)) / 2;
    const put = (s, f, rot) => { g.save(); g.translate(X(f), y); g.rotate(rot); g.fillText(s, 0, 5); g.restore(); }; put('楚', 1, 0); put('河', 2.4, 0); put('界', 5.6, PI); put('漢', 7, PI); }),
  banqi: () => cv(1248, 672, (g, w, h) => { wood(g, 0, 0, w, h, '#d9a35c', '#7c4318', 110); g.strokeStyle = '#3a1608'; g.lineWidth = 5; const P = 144, o = 48;
    for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(o + i * P, o); g.lineTo(o + i * P, o + 4 * P); g.stroke(); } for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(o, o + i * P); g.lineTo(o + 8 * P, o + i * P); g.stroke(); }
    g.lineWidth = 10; g.strokeRect(o - 14, o - 14, 8 * P + 28, 4 * P + 28); }),
  chess: () => cv(1152, 1152, (g, w) => { wood(g, 0, 0, w, w, '#4b2413', '#1c0a04', 90); const P = 128, o = 64; for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) (r + f) % 2 ? wood(g, o + f * P, o + r * P, P, P, '#8a4b26', '#3b1808', 14) : wood(g, o + f * P, o + r * P, P, P, '#efd09a', '#a86c33', 14);
    g.strokeStyle = '#e8c078'; g.lineWidth = 4; g.strokeRect(o - 5, o - 5, 8 * P + 10, 8 * P + 10); g.fillStyle = '#f0d5a0'; g.font = '600 32px "Noto Sans TC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) { g.fillText('abcdefgh'[i], o + (i + .5) * P, w - 28); g.fillText(8 - i, 28, o + (i + .5) * P); } }),
  halma: () => cv(1400, 1400, (g, w) => { const c = w / 2, u = 100; g.beginPath(); g.arc(c, c, c, 0, 7); g.clip(); wood(g, 0, 0, w, w, '#f0d9ae', '#b07a3a', 120);
    const p = i => { const [x, z] = LAY.halma.pos(i); return [c + x * u, c + z * u]; };
    for (let t = 0; t < 6; t++) { const cs = halma.TIPC[t], far = cs.map(i => [halma.hdist(i, halma.APEX[t]), i]).filter(x => x[0] === 3).map(x => x[1]); let A = far[0], B = far[1], m = 0; for (const a of far) for (const b of far) { const d = halma.hdist(a, b); if (d > m) { m = d; A = a; B = b; } }
      const tri = [halma.APEX[t], A, B].map(p), G = tri.reduce((s, q) => [s[0] + q[0] / 3, s[1] + q[1] / 3], [0, 0]); g.beginPath(); tri.forEach(q => { const k = 1.52; g.lineTo(G[0] + (q[0] - G[0]) * k, G[1] + (q[1] - G[1]) * k); }); g.closePath(); g.fillStyle = MARBLE[t]; g.globalAlpha = .82; g.lineJoin = 'round'; g.fill(); g.globalAlpha = 1; g.strokeStyle = '#6b3d17'; g.lineWidth = 5; g.stroke(); }
    g.strokeStyle = '#6b3d1766'; g.lineWidth = 4; for (let i = 0; i < 121; i++) for (let j = 0; j < i; j++) if (halma.hdist(i, j) === 1) { const a = p(i), b = p(j); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
    for (let i = 0; i < 121; i++) { const [x, y] = p(i), r = g.createRadialGradient(x, y + 9, 4, x, y, 33); r.addColorStop(0, '#a4703a'); r.addColorStop(.75, '#5c3212'); r.addColorStop(1, '#3a1c08'); g.fillStyle = r; g.beginPath(); g.arc(x, y, 32, 0, 7); g.fill(); g.strokeStyle = '#fff3d8aa'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 32, .3, 2.8); g.stroke(); } })
,
  go: () => { const N = LAY.go.N, P = { 9: 120, 13: 92, 19: 72 }[N], m = P * .75, S = (N - 1) * P + 2 * m; return cv(S, S, g => { wood(g, 0, 0, S, S, '#e6b664', '#9a6425', 120, true); g.strokeStyle = g.fillStyle = '#2a1507'; for (let i = 0; i < N; i++) { g.lineWidth = i % (N - 1) ? P / 46 : P / 26; g.beginPath(); g.moveTo(m + i * P, m); g.lineTo(m + i * P, S - m); g.moveTo(m, m + i * P); g.lineTo(S - m, m + i * P); g.stroke(); } Rules.go.STAR[N].forEach(([r, c]) => { g.beginPath(); g.arc(m + c * P, m + r * P, P * .075, 0, 7); g.fill(); });
    g.font = `500 ${P * .22}px "Noto Sans TC",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = .75; for (let i = 0; i < N; i++) { g.fillText('ABCDEFGHJKLMNOPQRST'[i], m + i * P, S - m * .2); g.fillText(N - i, m * .2, m + i * P); } }); },
  jungle: () => cv(1024, 1280, (g, w, h) => { const P = 128, o = 64, X = q => o + (q % 7) * P, Y = q => o + (8 - (q / 7 | 0)) * P; wood(g, 0, 0, w, h, '#8a5a2b', '#3f2208', 80);
    for (let q = 0; q < 63; q++) { const t = Rules.jungle.JT[q], x = X(q), y = Y(q); g.fillStyle = t === 1 ? '#2c8fd8' : t === 4 ? '#4b3a33' : t ? '#d8a04a' : (q + (q / 7 | 0)) % 2 ? '#7cc04a' : '#8fd05a'; g.fillRect(x, y, P, P);
      if (t === 1) { g.strokeStyle = '#a9dcff'; g.lineWidth = 5; for (const d of [36, 84]) { g.beginPath(); for (let i = 0; i <= P; i += 8) g.lineTo(x + i, y + d + Math.sin(i / P * PI * 4) * 7); g.stroke(); } } else if (!t) { g.strokeStyle = '#4f8f2a'; g.lineWidth = 4; for (let i = 0; i < 3; i++) { const a = x + 22 + Math.random() * 84, b = y + 30 + Math.random() * 84; g.beginPath(); g.moveTo(a - 7, b - 13); g.lineTo(a, b); g.lineTo(a + 1, b - 17); g.moveTo(a, b); g.lineTo(a + 9, b - 11); g.stroke(); } }
      else { g.save(); g.translate(x + 64, y + 64); if (q > 31) g.rotate(PI); g.textAlign = 'center'; g.textBaseline = 'middle'; const c = q > 31 ? '#1d5fd0' : '#d0251b'; if (t === 4) { g.fillStyle = c; g.beginPath(); g.arc(0, 0, 56, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '700 46px ' + KAI; g.fillText('獸穴', 0, 3); } else { g.strokeStyle = c; g.lineWidth = 8; g.strokeRect(-50, -50, 100, 100); g.fillStyle = '#5a2c08'; g.font = '700 42px ' + KAI; g.fillText('陷阱', 0, 3); } g.restore(); }
      g.strokeStyle = t === 1 ? '#1c6fae' : '#3c6d1e'; g.lineWidth = 3; g.strokeRect(x, y, P, P); } })
};

/* ── 各棋盤的座標 ── 盤面高度 y=0，座位 0 在 +z（靠近鏡頭） ── */
const row = (n, gap, z, sc) => (s, i) => { const per = n, r = i / per | 0, c = i % per, k = s ? -1 : 1; return [k * (c - (per - 1) / 2) * gap, k * (z + r * gap), sc]; };
const LAY = {
  xiangqi: { n: 90, pos: q => [q % 9 - 4, 4.5 - (q / 9 | 0)], w: 9.6, d: 10.6, h: .3, tray: row(16, .585, 6.0, .6), box: [4.8, 6.3] },
  banqi: { n: 32, pos: q => [q % 8 - 3.5, (q >> 3) - 1.5], w: 1248 / 144, d: 672 / 144, h: .27, tray: row(16, .53, 2.98, .54), box: [4.35, 3.25] },
  chess: { n: 64, pos: q => [(q & 7) - 3.5, 3.5 - (q >> 3)], w: 9, d: 9, h: .9, tray: row(16, .55, 5.25, .62), box: [4.5, 5.5] },
  halma: { n: 121, pos: q => { const c = halma.HC[q], k = .86 / Math.sqrt(3), a = Math.sqrt(3) / 2; return [(c[1] - c[2]) * a * k, (c[0] - (c[1] + c[2]) / 2) * k]; }, w: 14, d: 14, h: .5, box: [6.5, 6.5], round: true },
  jungle: { n: 63, pos: q => [q % 7 - 3, 4 - (q / 7 | 0)], w: 8, d: 10, h: .75, tray: row(8, .95, 5.62, .7), box: [4, 6.1] },
  go: { N: 9, n: 81, h: .2, size(N) { this.N = N; this.n = N * N; this.w = this.d = N + .5; this.box = [N / 2 + .3, N / 2 + .3]; }, pos: q => { const N = LAY.go.N; return [q % N - (N - 1) / 2, (N - 1) / 2 - (q / N | 0)]; } }
};

/* ── 棋子 ── */
const lathe = (pts, seg = 48) => { const g = new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), seg); g.computeVertexNormals(); return g; };
const curve = (pts, n = 40) => new T.SplineCurve(pts.map(p => new T.Vector2(p[0], p[1]))).getPoints(n).map(v => [Math.max(0, v.x), v.y]);
const DH = .26, DISC = lathe([[0, 0], ...curve([[.385, 0], [.435, .03], [.47, .1], [.47, .16], [.435, .23], [.385, .26]], 20), [0, DH]], 56), FACE = new T.CircleGeometry(.4, 48), BALL = new T.SphereGeometry(.36, 36, 24);
const BASE = (r, h) => [[0, 0], [r, 0], [r, .07], [r * .96, .11], [r * .84, .14], [r * .86, .18], [r * .7, .24], [r * .5, .32]];
const MEN = (() => {
  const G = {}, prof = (r, body, seg) => lathe([...BASE(r), ...body], seg), M = (g, x, y, z) => { g.translate(x, y, z); return g; };
  G[1] = [prof(.29, [[.11, .42], [.09, .56], [.17, .6], [.17, .64], [.1, .67], [0, .68]]), M(new T.SphereGeometry(.165, 28, 20), 0, .8, 0)];
  G[4] = [prof(.33, [[.19, .42], [.17, .72], [.26, .8], [.27, .98], [.17, .98], [.17, .9], [0, .9]])]; for (let i = 0; i < 6; i++) { const g = new T.BoxGeometry(.11, .11, .13); g.translate(.215, 1.02, 0); g.rotateY(i * PI / 3); G[4].push(g); }
  G[3] = [prof(.32, [[.14, .44], [.1, .74], [.2, .79], [.2, .83], [.11, .87], [0, .88]]), lathe(curve([[.08, .86], [.17, .96], [.155, 1.1], [.06, 1.24], [0, 1.27]], 24)), M(new T.SphereGeometry(.05, 16, 12), 0, 1.29, 0)];
  { const b = new T.TorusGeometry(.13, .018, 8, 32); b.rotateX(PI / 2 - .5); b.translate(0, 1.06, 0); G[3].push(b); }
  G[5] = [prof(.35, [[.17, .46], [.115, .9], [.22, .98], [.22, 1.03], [.13, 1.07], [.14, 1.12], [.25, 1.34], [.2, 1.34], [.12, 1.3], [0, 1.36]]), M(new T.SphereGeometry(.07, 18, 14), 0, 1.41, 0)]; for (let i = 0; i < 9; i++) { const g = new T.SphereGeometry(.042, 12, 9), a = i * PI * 2 / 9; g.translate(Math.cos(a) * .23, 1.36, Math.sin(a) * .23); G[5].push(g); }
  G[6] = [prof(.36, [[.18, .48], [.125, .98], [.23, 1.06], [.23, 1.11], [.14, 1.15], [.15, 1.2], [.23, 1.42], [.2, 1.46], [.06, 1.52], [0, 1.53]]), M(new T.BoxGeometry(.075, .28, .07), 0, 1.65, 0), M(new T.BoxGeometry(.21, .075, .07), 0, 1.68, 0)];
  const s = new T.Shape(); s.moveTo(-.2, .22); s.bezierCurveTo(-.3, .5, -.27, .84, -.06, 1.06); s.lineTo(-.03, 1.2); s.lineTo(.06, 1.08); s.bezierCurveTo(.15, 1.04, .22, .92, .34, .82); s.bezierCurveTo(.4, .77, .37, .66, .29, .65); s.bezierCurveTo(.22, .65, .18, .72, .09, .72); s.bezierCurveTo(.15, .58, .25, .46, .21, .22); s.closePath();
  const h = new T.ExtrudeGeometry(s, { depth: .16, bevelEnabled: true, bevelThickness: .06, bevelSize: .035, bevelSegments: 4, curveSegments: 14 }); h.translate(0, 0, -.08); G[2] = [lathe([...BASE(.33), [0, .32]]), h];
  for (const z of [-.145, .145]) G[2].push(M(new T.SphereGeometry(.028, 10, 8), .1, .92, z));
  return G; })();

/* 把多個零件併成一個帶頂點顏色的模型，減少繪製次數 */
function merge(parts) { const P = [], N = [], C = [], c = new T.Color(); for (let [g, col] of parts) { if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, n = g.attributes.normal; c.set(col); for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b); } } const o = new T.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', C]]) o.setAttribute(k, new T.Float32BufferAttribute(a, 3)); return o; }
/* 鬥獸棋的動物頭：用橢球和圓錐捏出來 */
const ZOO = []; function animal(k) { if (ZOO[k]) return ZOO[k]; const A = [], put = (g, c, x, y, z, r = [0, 0, 0]) => { g.rotateX(r[0]); g.rotateY(r[1]); g.rotateZ(r[2]); g.translate(x, y, z); A.push([g, c]); }, B = (c, x, y, z, a, b = a, d = a, r) => { const g = new T.SphereGeometry(1, 20, 14); g.scale(a, b, d); put(g, c, x, y, z, r); }, K = (c, x, y, z, a, h, r) => put(new T.ConeGeometry(a, h, 16), c, x, y, z, r), two = f => { f(-1); f(1); };
  const eyes = (x, y, z, r = .036) => two(s => { B('#17110d', s * x, y, z, r); B('#ffffff', s * x + r * .35, y + r * .45, z + r * .72, r * .36); }), nose = (y, z, c = '#2a1712', r = .04) => B(c, 0, y, z, r * 1.25, r, r * .8);
  if (k === 8) { const c = '#8fa0b3'; B(c, 0, 0, 0, .27, .27, .25); two(s => { B(c, s * .34, .03, -.05, .2, .25, .05, [0, s * .35, 0]); B('#e7a7ae', s * .345, .03, -.015, .14, .185, .04, [0, s * .35, 0]); K('#fffbe8', s * .12, -.2, .25, .035, .2, [PI - .7, 0, 0]); }); for (let i = 0; i < 9; i++) B(c, 0, -.06 - i * .034, .24 + Math.sin(i * .36) * .12, .088 - i * .005); eyes(.12, .08, .225); }
  if (k === 7) { for (let i = 0; i < 14; i++) { const a = i * PI / 7; B(i % 2 ? '#8a3f12' : '#a85218', Math.cos(a) * .27, Math.sin(a) * .27, -.05, .115, .115, .11); } B('#8a3f12', 0, 0, -.1, .29, .29, .18); B('#f4b63c', 0, 0, .02, .24, .23, .22); two(s => { B('#f4b63c', s * .17, .2, .02, .065); B('#ffe3a6', s * .06, -.09, .2, .08, .065, .07); }); nose(-.03, .255); eyes(.1, .06, .2); }
  if (k === 6) { const c = '#f5861b'; B(c, 0, 0, 0, .28, .26, .25); two(s => { B(c, s * .2, .22, -.02, .085); B('#ffffff', s * .2, .22, .03, .05); B('#ffffff', s * .07, -.1, .2, .09, .07, .08); B('#1d120c', s * .26, .0, .08, .03, .018, .1); B('#1d120c', s * .255, -.07, .08, .03, .016, .09); B('#1d120c', s * .1, .19, .15, .017, .055, .05, [-.6, 0, 0]); }); B('#1d120c', 0, .2, .155, .02, .07, .05, [-.6, 0, 0]); nose(-.04, .27, '#d9596a'); eyes(.11, .05, .215); }
  if (k === 5) { const c = '#f7cf4a'; B(c, 0, 0, 0, .265, .25, .24); two(s => { B(c, s * .19, .21, -.02, .075); B('#4a2c10', s * .19, .21, .03, .04); B('#fff4cf', s * .06, -.09, .19, .08, .062, .075); [[.2, .08, .13], [.22, -.04, .12], [.12, .17, .15], [.05, .21, .12], [.17, -.13, .13]].forEach(([x, y, z]) => B('#4a2c10', s * x, y, z, .034, .03, .034)); }); nose(-.035, .255); eyes(.1, .045, .205); }
  if (k === 4) { const c = '#5f6b7a'; B(c, 0, 0, 0, .25, .24, .24); two(s => { K(c, s * .15, .26, -.02, .085, .22, [0, 0, -s * .15]); K('#2f3742', s * .15, .25, .025, .05, .15, [0, 0, -s * .15]); B('#c9d2dc', s * .15, -.08, .12, .1, .1, .1); }); B('#c9d2dc', 0, -.08, .24, .085, .07, .16); nose(-.05, .39); eyes(.105, .065, .2, .034); two(s => K('#ffffff', s * .045, -.15, .33, .018, .06, [PI, 0, 0])); }
  if (k === 3) { const c = '#c98645'; B(c, 0, 0, 0, .26, .25, .24); two(s => { B('#6e3d17', s * .27, .0, .0, .07, .19, .1, [0, 0, s * .2]); B('#fff6e6', s * .055, -.09, .21, .08, .07, .09); }); nose(-.03, .29, '#1c120d', .05); B('#f0697a', 0, -.18, .24, .045, .07, .02); eyes(.1, .06, .205, .04); }
  if (k === 2) { const c = '#f6efe4'; B(c, 0, 0, 0, .26, .235, .23); two(s => { K(s < 0 ? '#f0913a' : c, s * .16, .23, 0, .09, .2, [0, 0, -s * .2]); K('#f5a9b4', s * .16, .22, .04, .05, .13, [0, 0, -s * .2]); B('#ffffff', s * .045, -.07, .2, .06, .05, .06); for (const d of [-1, 1]) { const g = new T.BoxGeometry(.2, .01, .01); put(g, '#51443a', s * .21, -.07 + d * .025, .19, [0, 0, s * d * .16]); } }); B('#f0913a', -.12, .12, .08, .13, .12, .13); nose(-.035, .25, '#ee7f92', .03); eyes(.1, .04, .2, .042); }
  if (k === 1) { const c = '#a994b8'; B(c, 0, -.03, 0, .21, .2, .22); two(s => { B(c, s * .2, .17, -.04, .14, .14, .04); B('#f6b3c0', s * .2, .17, -.01, .1, .1, .035); }); B(c, 0, -.07, .19, .1, .09, .13); nose(-.06, .32, '#ee6f86', .04); eyes(.09, .03, .17, .036); two(s => { const g = new T.BoxGeometry(.17, .01, .01); put(g, '#51443a', s * .16, -.08, .22); }); }
  const g = merge(A); g.rotateX(-.5); g.translate(0, .47, -.1); return ZOO[k] = g; }
const STAR = (() => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = PI / 2 + i * PI / 5, r = i % 2 ? .15 : .33; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: .07, bevelEnabled: true, bevelThickness: .035, bevelSize: .035, bevelSegments: 3 }); g.translate(0, 0, -.035); return g; })();
const STONE = lathe([...curve([[0, 0], [.26, .015], [.42, .075], [.465, .14], [.42, .205], [.26, .265], [0, .28]], 36)], 40);

const MORE = {}; // 其他檔案加進來的棋：{ side, make, move, props? }，見 kidscene.js
window.Table3D = class {
  constructor(canvas) {
    this.cv = canvas; const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    this.sc = new T.Scene(); this.cam = new T.PerspectiveCamera(32, 1, .5, 200); this.inset = { t: 0, r: 0, b: 0, l: 0 };
    const room = new T.Scene(), box = (c, i, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
    room.background = new T.Color('#4a3d34'); box('#fff2dc', 6, 5, 5, -4, 8, 3); box('#dfe9ff', 4, 3, 7, 9, 4, 1); box('#ffd9ae', 2.5, 8, 3, 0, 4, -9); const pm = new T.PMREMGenerator(r); this.sc.environment = pm.fromScene(room, .03).texture; pm.dispose();
    const sun = this.sun = new T.DirectionalLight('#fff1da', 1.75); sun.position.set(-7, 15, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 }); this.sc.add(sun, new T.HemisphereLight('#fff6ea', '#7b5b46', .3));
    const fl = this.floor = new T.Mesh(new T.PlaneGeometry(90, 90), new T.ShadowMaterial({ color: '#150500', opacity: .42 })); fl.rotation.x = -PI / 2; fl.receiveShadow = true; this.sc.add(fl);
    this.set = new T.Group(); this.men = new T.Group(); this.mk = new T.Group(); this.st = new T.Group(); this.sc.add(this.set, this.men, this.mk, this.st); this.at = new Map(); this.az = 0; this.pol = .7; this.zoom = 1; this.tw = new Set(); this.ray = new T.Raycaster();
    const S = (c, x = {}) => new T.MeshStandardMaterial({ color: c, roughness: .42, metalness: 0, ...x });
    this.M = { light: S('#f3dfb8', { roughness: .34 }), dark: S('#2a1a14', { roughness: .3, envMapIntensity: 1.5 }), disc: S('#e9bd77', { roughness: .45 }), back: S('#c98f4b', { roughness: .4 }), bs: S('#15171a', { roughness: .5 }), ws: S('#f6f3ea', { roughness: .16 }), star: S('#ffc400', { roughness: .3, emissive: '#c77700', emissiveIntensity: .55 }), zoo: S('#ffffff', { roughness: .62, vertexColors: true }), red: S('#d0251b'), blue: S('#1d5fd0'), cream: S('#fff3d6'), marble: MARBLE.map(c => new T.MeshPhysicalMaterial({ color: c, roughness: .08, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.25 })) };
    this.faces = {}; this.controls(); this.loop = this.loop.bind(this); new ResizeObserver(() => this.resize()).observe(canvas); this.dirty = true; requestAnimationFrame(this.loop);
  }
  face(p) { return this.faces[p] = this.faces[p] || new T.MeshStandardMaterial({ roughness: .85, envMapIntensity: .6, map: cv(256, 256, (g, w) => { wood(g, 0, 0, w, w, p ? '#f1cd8d' : '#c08544', '#8f5a22', 22); const c = !p ? '#7d4a1c' : p < 8 ? '#b3080c' : '#12201a'; g.strokeStyle = g.fillStyle = c; g.lineWidth = p ? 9 : 6; g.beginPath(); g.arc(128, 128, 117, 0, 7); g.stroke();
      if (p) { g.font = '700 182px ' + KAI; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const s = glyph(p), m = g.measureText(s); g.lineWidth = 6; const y = 128 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; g.fillText(s, 128, y); g.strokeText(s, 128, y); }
      else for (let i = 0; i < 4; i++) { g.save(); g.translate(128, 128); g.rotate(i * PI / 2); g.beginPath(); g.ellipse(0, -44, 22, 40, 0, 0, 7); g.stroke(); g.restore(); } }) }); }
  badge(p) { const k = 'z' + p; return this.faces[k] = this.faces[k] || new T.MeshStandardMaterial({ roughness: .7, envMapIntensity: .4, side: 2, map: cv(248, 124, (g, w, h) => { g.fillStyle = p > 15 ? '#1850b4' : '#c01c13'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = '700 108px ' + KAI; g.fillText(Rules.jungle.JNAME[p & 15], 84, 66); g.font = '700 78px "Noto Sans TC",sans-serif'; g.fillText(p & 15, 190, 68); }) }); }
  refont() { for (const k in this.faces) { this.faces[k].map.dispose(); this.faces[k].dispose(); } this.faces = {}; }

  /* 擺好棋盤與桌上小物 */
  game(id, size) {
    if (LAY[id] && LAY[id].size) LAY[id].size(size || LAY[id].N); const X = MORE[id]; const cards = this.cards = id === 'mahjong' || id === 'big2'; this.id = id; const L = this.L = LAY[id]; this.men.clear(); this.at.clear(); { const k = Math.max(12, (L.w || 10) * .85), c = this.sun.shadow.camera; c.left = c.bottom = -k; c.right = c.top = k; c.updateProjectionMatrix(); this.sun.position.set(-7, 15, 6).multiplyScalar(k / 12); c.far = 40 * k / 12; } this.floor.position.y = -TH; this.set.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.set.clear(); this.mk.clear(); this.st.clear(); if (cards) { this.table(id); this.yaw = 0; return; } const top = new T.MeshStandardMaterial({ map: TEX[id](), roughness: .5 }), side = new T.MeshStandardMaterial({ color: X ? X.side : id === 'chess' ? '#4a2312' : id === 'halma' ? '#9a5f2a' : id === 'jungle' ? '#7a4a20' : id === 'go' ? '#c08a3e' : '#a8682c', roughness: .42 }); const H = TH;
    const b = L.round ? new T.Mesh(new T.CylinderGeometry(7, 6.8, H, 96), side) : new T.Mesh(new T.BoxGeometry(L.w, H, L.d), [side, side, top, side, side, side]);
    if (L.round) { const rim = new T.Mesh(new T.TorusGeometry(7, .13, 14, 120), side); rim.rotation.x = PI / 2; rim.castShadow = rim.receiveShadow = true; this.set.add(rim); const f = new T.Mesh(new T.CircleGeometry(7, 96), top); f.rotation.x = -PI / 2; f.position.y = .004; f.receiveShadow = true; this.set.add(f); }
    b.position.y = -H / 2; b.castShadow = b.receiveShadow = true; this.set.add(b); this.floor.position.y = -H; this.props(id, H); this.yaw = 0; }
  // 桌上小物
  props(id, H) {
    const box = this.deco = new T.Group(); this.set.add(box); const add = (g, m, x, y, z) => { const o = new T.Mesh(g, m); o.position.set(x, y - H, z); o.castShadow = o.receiveShadow = true; box.add(o); return o; }, S = (c, r = .2) => new T.MeshPhysicalMaterial({ color: c, roughness: r, clearcoat: .6, side: 2 });
    const cup = (c, x, z, tea) => { const m = S(c); add(lathe(curve([[0, .05], [.7, .06], [1.15, .1], [1.38, .2], [1.36, .23], [1.1, .15], [.6, .11], [0, .11]], 60), 72), m, x, 0, z); add(lathe(curve([[.4, .1], [.44, .2], [.68, .42], [.82, .75], [.88, 1.08], [.85, 1.1], [.78, .78], [.62, .46], [.3, .32], [0, .3]], 70), 72), m, x, 0, z).receiveShadow = false; const t = add(new T.CircleGeometry(.795, 48), new T.MeshStandardMaterial({ color: tea, roughness: .5, envMapIntensity: .4 }), x, .9, z); t.rotation.x = -PI / 2; t.castShadow = false; };
    if (MORE[id]) { if (MORE[id].props) MORE[id].props(this, (g, m, x, y, z) => { const o = add(g, m, x, y, z); this.set.add(o); return o; }); return; }
    if (id === 'chess') { cup('#f3f0e8', -7.4, -2.4, '#2b1206'); const h = add(new T.TorusGeometry(.3, .075, 12, 32, PI * 1.2), S('#f3f0e8'), -8.25, .66, -2.4); h.rotation.z = PI * .4; }
    else if (id === 'halma') { const m = S('#ffffff'); const bx = -7.3, bz = -5; add(lathe([[0, .05], [.7, .05], [1.2, .5], [1.5, 1], [1.43, 1], [1.1, .5], [0, .16]]), m, bx, 0, bz); [[0, 0], [1, 1], [-.4, 3], [.5, 2], [-.5, 4], [.1, 5], [.62, 0]].forEach(([, c], i) => { const a = i * 1.05, r = i ? .62 : 0; add(BALL.clone(), this.M.marble[c], bx + Math.cos(a) * r, i ? .72 : .52, bz + Math.sin(a) * r); }); }
    else if (id === 'go') { const N = LAY.go.N, b = (x, z, m) => { add(lathe(curve([[.5, 0], [1.05, .2], [1.3, .62], [1.2, 1.02], [1.05, 1.1], [1.02, 1.02], [1.12, .62], [.9, .3], [0, .2]], 50), 56), S('#7a3f18', .35), x, 0, z); for (let i = 0; i < 15; i++) { const a = i * 2.4, r = Math.sqrt(i / 15) * .82; const o = add(STONE.clone(), m, x + Math.cos(a) * r, .62 + (1 - r) * .22, z + Math.sin(a) * r); o.rotation.set(Math.sin(i) * .3, 0, Math.cos(i * 2) * .3); o.scale.setScalar(.8); } }; b(N / 2 + 2.1, N / 4, this.M.bs); b(-N / 2 - 2.1, -N / 4, this.M.ws); }
    else if (id === 'jungle') { const tree = (x, z, s) => { const t = add(new T.CylinderGeometry(.16 * s, .22 * s, .9 * s, 12), S('#7a4a20', .8), x, .45 * s, z); [[1, 1.2, '#2f8f3a'], [.8, 1.8, '#3aa447'], [.55, 2.35, '#4cbc57']].forEach(([r, y, c]) => add(new T.ConeGeometry(r * s, 1.05 * s, 18), S(c, .8), x, y * s, z)); }; tree(-5.9, -3.4, 1.15); tree(-7.3, -2.2, .85); tree(6, 3, 1); }
    else { id === 'banqi' ? cup('#f7f4ec', -5.2, -4.7, '#8a4a16') : cup('#f7f4ec', -7.5, -2.6, '#8a4a16'); } }

  /* 依狀態重新擺子 */
  make(p) {
    const g = new T.Group(), add = (geo, mat) => { const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; }; g.userData.p = p;
    if (MORE[this.id]) g.add(...MORE[this.id].make(this, p, add, g));
    else if (this.id === 'halma') { const m = add(BALL, this.M.marble[p]); m.position.y = .25; g.add(m); }
    else if (this.id === 'go') g.add(add(STONE, p === 1 ? this.M.bs : this.M.ws));
    else if (this.id === 'jungle') { const b = add(new T.CylinderGeometry(.45, .47, .13, 44), p > 15 ? this.M.blue : this.M.red); b.position.y = .065; const a = add(animal(p & 15), this.M.zoo), f = new T.Mesh(new T.PlaneGeometry(.78, .37), this.badge(p)); f.position.set(0, .22, .39); f.rotation.x = -.72; f.castShadow = true; g.add(b, a, f); }
    else if (this.id === 'chess') { const mat = p > 7 ? this.M.dark : this.M.light; for (const x of MEN[p & 7]) g.add(add(x, mat)); if ((p & 7) === 2) { g.rotation.y = p > 7 ? -.42 : .42; g.userData.fix = true; } }
    else { const k = new T.Group(), d = add(DISC, this.M.disc), f = new T.Mesh(FACE, this.face(p < 0 ? 0 : p)); d.position.y = -DH / 2; f.rotation.x = -PI / 2; f.position.y = DH / 2 + .002; f.receiveShadow = true; const b = new T.Mesh(FACE, this.face(0)); b.rotation.x = PI / 2; b.position.y = -DH / 2 - .002; b.receiveShadow = true; k.add(d, f, b); k.position.y = DH / 2; if (p < 0) k.rotation.x = PI; g.add(k); g.userData.k = k; g.userData.f = f; }
    return g; }
  turn(g) { if (!g.userData.fix && this.id !== 'halma') g.rotation.y = this.id === 'chess' ? 0 : this.yaw; }
  trayAt(s, i) { let [x, z, c] = this.L.tray(s, i); if (this.id === 'banqi' && this.tall) { const k = s ? -1 : 1, r = i / 8 | 0; x = k * (4.95 + r * .53); z = -k * (i % 8 - 3.5) * .53; } return [x, z, c]; }
  sync(b, caps, seats) {
    if (seats && this.id === 'halma') b = b.map(p => p < 0 ? p : seats[p]); // 跳棋：玩家編號換成營地顏色
    this.finish(); this.men.clear(); this.at.clear(); this.nc = [0, 0];
    b.forEach((p, q) => { if (this.id === 'halma' ? p < 0 : !p) return; const g = this.make(p), [x, z] = this.L.pos(q); g.position.set(x, 0, z); g.userData.q = q; this.turn(g); this.men.add(g); this.at.set(q, g); });
    caps.forEach((l, s) => l.forEach(p => { const g = this.make(p); this.turn(g); const [x, z, c] = this.trayAt(s, this.nc[s]++); g.position.set(x, -TH, z); g.scale.setScalar(c); this.men.add(g); })); this.dirty = true; }

  /* 走子動畫 */
  tween(ms, fn) { return new Promise(res => { if (calm.matches) ms = 1; const o = { t0: 0, ms, fn, res }; this.tw.add(o); this.dirty = true; }); }
  finish() { for (const o of [...this.tw]) { o.fn(1); this.tw.delete(o); o.res(); } }
  async hop(g, a, b, ms, h) { const [x, z] = this.L.pos(a), [X, Z] = this.L.pos(b); await this.tween(ms, t => { const e = ease(t); g.position.set(mix(x, X, e), Math.sin(t * PI) * h, mix(z, Z, e)); }); }
  async move(ev, by, snd) {
    if (MORE[this.id] && await MORE[this.id].move(this, ev, by, snd)) return;
    if (this.id === 'go') { if (ev.f < 0) return; const g = this.make(ev.put), [x, z] = this.L.pos(ev.f), dead = ev.caps.map(q => { const d = this.at.get(q); this.at.delete(q); delete d.userData.q; return d; }); g.userData.q = ev.f; this.men.add(g); this.at.set(ev.f, g); await this.tween(190, t => g.position.set(x, (1 - t * t) * 2.2, z)); snd('wood'); if (dead.length) { snd('glass'); await this.tween(320, t => dead.forEach((d, i) => { d.position.y = ease(t) * (2 + i % 3 * .3); d.scale.setScalar(1 - t * .95); })); dead.forEach(d => this.men.remove(d)); } this.dirty = true; return; }
    const L = this.L, g = this.at.get(ev.f); if (!g) return;
    if (ev.flip) { const u = g.userData; u.f.material = this.face(ev.flip); u.p = ev.flip; snd('lift'); await this.tween(420, t => { u.k.rotation.x = PI * (1 - ease(t)); g.position.y = Math.sin(t * PI) * .9; }); snd('wood'); return; }
    this.at.delete(ev.f); const dead = ev.cap !== undefined ? this.at.get(ev.cap) : null; if (dead) this.at.delete(ev.cap); this.at.set(ev.t, g); g.userData.q = ev.t;
    if (this.id === 'halma') { const P = ev.path; for (let i = 1; i < P.length; i++) { const step = halma.hdist(P[i - 1], P[i]) === 1; await this.hop(g, P[i - 1], P[i], step ? 230 : 290, step ? .3 : .95); snd('glass'); } g.position.y = 0; return; }
    const [x, z] = L.pos(ev.f), [X, Z] = L.pos(ev.t), d = Math.hypot(X - x, Z - z), high = this.id === 'chess' ? ((g.userData.p & 7) === 2 || dead ? 1.5 : .28) : ev.leap ? 1.6 : dead ? 1.1 : .42; const job = [this.hop(g, ev.f, ev.t, 260 + d * 38, high)];
    if (ev.rook) { const k = this.at.get(ev.rook[0]); this.at.delete(ev.rook[0]); this.at.set(ev.rook[1], k); k.userData.q = ev.rook[1]; job.push(this.hop(k, ev.rook[0], ev.rook[1], 420, .2)); }
    await Promise.all(job); snd(dead ? 'take' : 'wood');
    if (ev.pr) { const n = this.make(ev.pr); n.position.copy(g.position); n.position.y = 0; n.userData.q = ev.t; this.men.remove(g); this.men.add(n); this.at.set(ev.t, n); }
    if (dead) { delete dead.userData.q; const [tx, tz, c] = this.trayAt(by, this.nc[by]++), sx = dead.position.x, sz = dead.position.z; await this.tween(330, t => { const e = ease(t); dead.position.set(mix(sx, tx, e), mix(0, -TH, e) + Math.sin(t * PI) * 1.6, mix(sz, tz, e)); dead.scale.setScalar(mix(1, c, e)); }); }
    this.dirty = true; }

  /* 標記：可走、可吃、選取、上一步、將軍、提示 */
  marks(o) {
    this.mk.clear(); const A = this.id === 'halma', R = this.L.ring || (this.id === 'chess' ? .43 : .485), add = (q, geo, c, op, y = .012) => { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false, toneMapped: false })); m.rotation.x = -PI / 2; const [x, z] = this.L.pos(q); m.position.set(x, y, z); m.renderOrder = 2; this.mk.add(m); return m; };
    const ring = (q, c, op = 1) => add(q, new T.RingGeometry(A ? .36 : R, A ? .45 : R + .075, 40), c, op, .016);
    if (this.id !== 'go') (o.last || []).forEach(q => ring(q, '#ffffff', .75)); if (o.check >= 0) add(o.check, new T.CircleGeometry(.56, 40), '#ff2a1a', .75); (o.hint || []).forEach(q => ring(q, '#00a2ff')); if (o.sel >= 0) ring(o.sel, '#19c25f');
    if (this.id === 'go') { if (o.last && o.last.length) add(o.last[0], new T.CircleGeometry(.15, 24), '#ff3b25', 1, .295).renderOrder = 4; if (o.ghost >= 0) { const g = this.make(o.t + 1), [x, z] = this.L.pos(o.ghost); g.children[0].material = g.children[0].material.clone(); Object.assign(g.children[0].material, { transparent: true, opacity: .62 }); g.position.set(x, 0, z); this.mk.add(g); ring(o.ghost, '#19c25f'); }
      if (o.own) o.own.forEach((c, q) => { const d = o.dead.has(q); if (this.at.has(q)) this.at.get(q).scale.setScalar(d ? .55 : 1); if (c && (d || !this.at.has(q))) add(q, new T.PlaneGeometry(.3, .3), c === 1 ? '#0c0c0c' : '#ffffff', 1, d ? .3 : .02).renderOrder = 4; }); }
    (o.to || []).forEach(q => this.at.has(q) ? ring(q, this.L.take || '#ff2a1a') : add(q, new T.CircleGeometry(this.L.dotr || (A ? .2 : .15), 28), this.L.dot || '#19c25f', .95)); if (o.cur >= 0) add(o.cur, new T.RingGeometry(.5, .56, 4, 1, PI / 4), '#ffffff', 1, .02); this.dirty = true;
    if (this.id !== 'go') for (const [q, g] of this.at) { const y = q === o.sel ? .22 : 0; if (Math.abs(g.position.y - y) > .01 && !this.tw.size) { const a = g.position.y; this.tween(110, t => { g.position.y = mix(a, y, t); }); } } }

  /* 教學用：星星、鎖住鏡頭並對準棋盤的一部分 */
  stars(qs) { this.st.clear(); this.starAt = new Map(); for (const q of qs) { const [x, z] = this.L.pos(q), m = new T.Mesh(STAR, this.M.star), g = new T.Mesh(new T.CircleGeometry(.36, 32), new T.MeshBasicMaterial({ color: '#ffd400', transparent: true, opacity: .55, depthWrite: false, toneMapped: false })), o = new T.Group(); m.position.y = .42; m.rotation.set(-.75, 0, 0); m.castShadow = true; g.rotation.x = -PI / 2; g.position.y = .018; o.add(m, g); o.position.set(x, 0, z); o.rotation.y = this.home; this.st.add(o); this.starAt.set(q, o); } this.dirty = true; }
  async collect(q) { const o = this.starAt && this.starAt.get(q); if (!o) return; this.starAt.delete(q); await this.tween(480, t => { o.position.y = ease(t) * 1.8; o.rotation.y = this.home + t * PI * 2; o.scale.setScalar(Math.max(.01, t < .4 ? 1 + t : 1.4 * (1 - t) / .6)); }); this.st.remove(o); this.dirty = true; }
  lesson(qs) { // qs：要看清楚的格子；null 代表看整個棋盤；undefined 代表離開教學
    this.lock = qs !== undefined; if (!qs) { this.focus = null; return; } const P = qs.map(q => this.L.pos(q)), X = P.map(p => p[0]), Z = P.map(p => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z); this.focus = [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2 + .75, (z1 - z0) / 2 + .75]; }

  /* 鏡頭 */
  view(top, seat = 0) {
    const w = this.cv.clientWidth - this.inset.l - this.inset.r, h = this.cv.clientHeight - this.inset.t - this.inset.b, tall = this.isTall(w, h); this.top = top; this.seat = seat;
    if ((this.id === 'banqi' || this.cards) && tall !== this.tall) { this.tall = tall; this.onlayout && this.onlayout(); } this.tall = tall;
    let a; if (this.cards) a = 0; else if (this.id === 'halma') { const [x, z] = LAY.halma.pos(halma.APEX[seat]); a = Math.atan2(x, z); } else a = (seat ? PI : 0) + (this.id === 'banqi' && tall ? PI / 2 : 0);
    this.home = a; this.yaw = a; if (!this.cards) this.men.children.forEach(g => this.turn(g)); while (a - this.az > PI) a -= 2 * PI; while (a - this.az < -PI) a += 2 * PI; this.deco.visible = !tall; const pol = top ? .02 : this.cards ? tall ? .16 : .56 : tall ? .4 : .74, z0 = this.zoom, a0 = this.az, p0 = this.pol; this.cancel = false;
    this.tween(520, t => { if (this.cancel) return; const e = ease(t); this.az = mix(a0, a, e); this.pol = mix(p0, pol, e); this.zoom = mix(z0, 1, e); }); }
  fit() { // 找出能把整個棋盤放進可視範圍的距離
    const [bx, bz] = this.L.box || [0, 0], w = this.cv.clientWidth, h = this.cv.clientHeight, i = this.inset, sw = Math.max(60, w - i.l - i.r), sh = Math.max(60, h - i.t - i.b), c = this.cam; c.aspect = sw / sh; c.setViewOffset(sw, sh, -i.l, -i.t, w, h); const side = this.id === 'banqi' && this.tall, X = side ? bx + 1.2 : bx, Z = side ? 2.5 : bz;
    const ty = Math.tan(c.fov * PI / 360), tx = ty * c.aspect, sp = Math.sin(this.pol), cp = Math.cos(this.pol), sa = Math.sin(this.az), ca = Math.cos(this.az), [cx, cz, fx, fz] = this.focus || [0, 0]; let D = 0, mn = 0; const pts = [];
    const MX = this.cards && this.tall ? .99 : .965; if (this.cards) pts.push(...this.cardPts()); else if (this.focus) for (const x of [-fx, fx]) for (const z of [-fz, fz]) for (const y of [-.1, this.L.h]) pts.push([x, y, z]); else if (this.L.round) for (let k = 0; k < 24; k++) pts.push([Math.sin(k * PI / 12) * 7.1, 0, Math.cos(k * PI / 12) * 7.1]); else for (const x of [-X, X]) for (const z of [-Z, Z]) for (const y of [-.4, this.L.h]) pts.push([x, y, z]);
    const shift = (d) => { let lo = 9, hi = -9, mx = 0; for (const [x, y, z] of pts) { const f = x * sa + z * ca, r = x * ca - z * sa, dep = d - (y * cp + f * sp), u = y * sp - f * cp; lo = Math.min(lo, u / dep / ty); hi = Math.max(hi, u / dep / ty); mx = Math.max(mx, Math.abs(r / dep / tx)); } return [lo, hi, mx]; };
    let a = this.focus ? 3 : 8, b = 90; for (let k = 0; k < 26; k++) { const d = (a + b) / 2, [lo, hi, mx] = shift(d); if (hi - lo > 1.93 || mx > MX) a = d; else b = d; } D = b; const [lo, hi] = shift(D); mn = (lo + hi) / 2;
    c.setViewOffset(sw, sh, -i.l, -i.t - mn * sh / 2 * this.zoom ** -1, w, h); const d = D * this.zoom; c.position.set(cx + sa * sp * d, cp * d, cz + ca * sp * d); c.up.set(-sa, sp + .001, -ca).normalize(); if (this.pol > .1) c.up.set(0, 1, 0); c.lookAt(cx, 0, cz); c.updateProjectionMatrix(); c.updateMatrixWorld(); }
  resize() { const w = this.cv.clientWidth, h = this.cv.clientHeight; if (!w || !h) return; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.r.setSize(w, h, false); const i = this.inset, tall = this.isTall(w - i.l - i.r, h - i.t - i.b); if (this.L && tall !== this.tall) this.view(this.top, this.seat); else if (this.cards && this.laid && this.stale()) this.onlayout && this.onlayout(); this.dirty = true; }
  isTall(w, h) { return this.cards && this.cv.clientWidth < 700 ? this.cv.clientHeight > this.cv.clientWidth : w < h; } // 手機直拿時，牌桌一律用直式排法
  loop(t) { requestAnimationFrame(this.loop); if (this.tw.size) { this.dirty = true; for (const o of [...this.tw]) { o.t0 = o.t0 || t; const k = Math.min(1, (t - o.t0) / o.ms); o.fn(k); if (k === 1) { this.tw.delete(o); o.res(); } } } if (this.dirty && this.L) { this.dirty = false; this.fit(); this.r.render(this.sc, this.cam); if (this.onframe) this.onframe(); } }

  /* 觸控與滑鼠：點一下選子、拖曳轉視角、滾輪或雙指縮放 */
  controls() {
    const P = new Map(), c = this.cv; let moved = 0, pinch = 0, hold = null, start = null; const cl = (v, a, b) => Math.max(a, Math.min(b, v)), zoom = k => { if (this.lock) return; this.cancel = true; this.zoom = cl(this.zoom * k, .4, 1.6); this.dirty = true; };
    c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) moved = 0; else moved = 99; pinch = 0; const b = c.getBoundingClientRect(); start = [e.clientX, e.clientY]; hold = this.cards && P.size === 1 && (this.tall || this.handAt(e.clientX - b.left, e.clientY - b.top) >= 0) ? [e.clientX, e.clientY] : null; });
    c.addEventListener('pointermove', e => { const o = P.get(e.pointerId); if (!o || hold || this.lock || this.cards && this.tall) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; if (P.size === 1) { moved += Math.hypot(dx, dy); if (moved > 9) { this.cancel = true; this.az -= dx * .007; this.pol = cl(this.pol - dy * .006, .02, 1.35); this.dirty = true; } } P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; } });
    const at = (x, y) => { const b = c.getBoundingClientRect(); return this.pick((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2); };
    const up = e => { if (this.lock) { if (P.delete(e.pointerId) && !P.size && moved < 99 && e.type === 'pointerup') { const drag = Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 30; this.ontap && this.ontap(at(...start), drag ? at(e.clientX, e.clientY) : null); } return; } if (hold) { const [x, y] = hold; if (P.delete(e.pointerId) && e.type === 'pointerup' && Math.hypot(e.clientX - x, e.clientY - y) < 32) this.tapAt(x, y); hold = null; return; } if (P.delete(e.pointerId) && !P.size && moved <= 9 && e.type === 'pointerup') { const b = c.getBoundingClientRect(); this.ontap && this.ontap(this.pick((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2)); } }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .001)); }, { passive: false }); }
  tapAt(x, y) { const b = this.cv.getBoundingClientRect(), p = this.pick((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2), own = q => (this.hand || []).some(h => h.k === q); if (this.tall || !own(p.man)) p.man = this.handAt(x - b.left, y - b.top); this.ontap && this.ontap(p); } // 點手牌：以手指按下的位置為準，稍微滑動也算
  pick(x, y) {
    this.ray.setFromCamera({ x, y }, this.cam); let man = -1, cell = -1; for (const h of this.ray.intersectObjects(this.men.children, true)) { let o = h.object; while (o && o.userData.q === undefined && o !== this.men) o = o.parent; if (o && o.userData.q !== undefined) { man = o.userData.q; break; } }
    const r = this.ray.ray, t = -r.origin.y / r.direction.y, X = r.origin.x + r.direction.x * t, Z = r.origin.z + r.direction.z * t; let bd = this.L.reach || .56; for (let q = 0; q < this.L.n; q++) { const [a, b] = this.L.pos(q), d = Math.hypot(a - X, b - Z); if (d < bd) { bd = d; cell = q; } } return { man, cell }; }
  step(q, dx, dy) { // 鍵盤方向鍵：往畫面上的方向找最近的格子
    const [x, z] = this.L.pos(q), s = Math.sin(this.az), c = Math.cos(this.az); let b = q, bs = 1e9; for (let i = 0; i < this.L.n; i++) { const [a, d] = this.L.pos(i), X = (a - x) * c - (d - z) * s, Y = (a - x) * s + (d - z) * c, f = X * dx + Y * dy, l = Math.abs(X * dy) + Math.abs(Y * dx); if (f > .2 && f + l * 2.2 < bs) { bs = f + l * 2.2; b = i; } } return b; }
  project(q) { const [x, z] = this.L.pos(q), v = new T.Vector3(x, .05, z).project(this.cam); return [(v.x + 1) / 2 * this.cv.clientWidth, (1 - v.y) / 2 * this.cv.clientHeight]; }
  async party(cols) { // 勝利彩帶
    if (calm.matches) return; const n = 140, m = new T.InstancedMesh(new T.PlaneGeometry(.2, .32), new T.MeshBasicMaterial({ side: 2, toneMapped: false }), n), o = new T.Object3D(), A = Array.from({ length: n }, () => [Math.random() * 16 - 8, 7 + Math.random() * 7, Math.random() * 14 - 7, Math.random() * 6, Math.random() * 6]); A.forEach((_, i) => m.setColorAt(i, new T.Color(cols[i % cols.length]))); this.sc.add(m);
    await this.tween(3400, t => { A.forEach(([x, y, z, r, s], i) => { o.position.set(x + Math.sin(t * 9 + r) * .5, y - t * 17, z); o.rotation.set(t * 14 + r, t * 9 + s, r); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; }); this.sc.remove(m); m.geometry.dispose(); m.dispose(); this.dirty = true; }
};
window.MARBLE = MARBLE; window.Kit3D = { TEX, MORE, STAR, LAY, cv, wood, merge, mix, ease, KAI, TH };
})();
