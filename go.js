/* 圍棋：規則（數子法、禁全局同形）與蒙地卡羅樹搜尋棋手 */
(function (root) {
'use strict';
const { Rules, AI } = root, NB = {};
const near = n => NB[n] = NB[n] || Array.from({ length: n * n }, (_, q) => { const r = q / n | 0, c = q % n, o = []; if (r) o.push(q - n); if (r < n - 1) o.push(q + n); if (c) o.push(q - 1); if (c < n - 1) o.push(q + 1); return o; });
function group(b, n, q) { const c = b[q], st = [q], seen = new Set(st), lib = new Set(); for (let i = 0; i < st.length; i++) for (const x of near(n)[st[i]]) if (!b[x]) lib.add(x); else if (b[x] === c && !seen.has(x)) { seen.add(x); st.push(x); } return { st, lib }; }
function put(b, n, q, c) { // 落子；自殺回傳 null
  const a = b.slice(), caps = []; a[q] = c; for (const x of near(n)[q]) if (a[x] === 3 - c) { const g = group(a, n, x); if (!g.lib.size) g.st.forEach(y => { a[y] = 0; caps.push(y); }); } return !caps.length && !group(a, n, q).lib.size ? null : { b: a, caps }; }
const STAR = { 9: [[2, 6], [6, 2], [6, 6], [2, 2], [4, 4]], 13: [[3, 9], [9, 3], [9, 9], [3, 3], [6, 6]], 19: [[3, 15], [15, 3], [15, 15], [3, 3], [9, 9], [3, 9], [9, 3], [9, 15], [15, 9]] };
const COL = 'ABCDEFGHJKLMNOPQRST';
const go = { id: 'go', STAR, group, players: () => 2,
  init(cfg) { const n = cfg && cfg.size || 9, b = Array(n * n).fill(0), hc = cfg && cfg.hc || 0; for (let i = 0; i < hc; i++) b[STAR[n][i][0] * n + STAR[n][i][1]] = 1; return { size: n, b, t: hc ? 1 : 0, n: 0, pass: 0, pris: [0, 0], ko: -1, komi: hc ? .5 : 7.5, last: -1, hist: [b.join('')], end: null }; },
  spots(s) { const o = [], n = s.size, seen = new Set(s.hist); for (let q = 0; q < n * n; q++) { if (s.b[q]) continue; const l = near(n)[q]; if (l.some(x => !s.b[x]) && !l.some(x => s.b[x] === 2 - s.t && group(s.b, n, x).lib.size === 1)) { o.push(q); continue; } const r = put(s.b, n, q, s.t + 1); if (r && !(r.caps.length && seen.has(r.b.join('')))) o.push(q); } return o; },
  legal(s) { return s.end || s.pass > 1 ? [] : [...this.spots(s).map(q => ({ f: q, t: q })), { f: -1, t: -1 }, { f: -2, t: -2 }]; },
  play(s, m) { const x = { ...s, n: s.n + 1, t: s.t ^ 1, pris: [...s.pris], ko: -1 }, ev = { f: m.f, t: m.t, caps: [] };
    if (m.f === -3) { x.t = s.t; x.end = this.score(s, m.dead); return { s: x, ev }; }
    if (m.f === -2) { x.end = { w: s.t ^ 1, why: '對方認輸' }; return { s: x, ev }; }
    if (m.f === -1) { x.pass = s.pass + 1; x.last = -1; return { s: x, ev }; }
    const r = put(s.b, s.size, m.f, s.t + 1); x.b = r.b; x.pass = 0; x.last = m.f; x.pris[s.t] += r.caps.length; x.hist = [...s.hist, r.b.join('')]; ev.caps = r.caps; ev.put = s.t + 1; if (s.cap && x.pris[s.t] >= s.cap) x.end = { w: s.t, why: `先抓到 ${s.cap} 顆` }; if (r.caps.length === 1) { const g = group(r.b, s.size, m.f); if (g.st.length === 1 && g.lib.size === 1) x.ko = r.caps[0]; } return { s: x, ev }; },
  area(s, dead) { const b = s.b.slice(), n = s.size, own = Array(n * n).fill(0), seen = new Set(); dead.forEach(q => { b[q] = 0; }); for (let q = 0; q < n * n; q++) { if (b[q]) { own[q] = b[q]; continue; } if (seen.has(q)) continue; const st = [q]; let c = 0; seen.add(q); for (let i = 0; i < st.length; i++) for (const x of near(n)[st[i]]) if (b[x]) c |= b[x]; else if (!seen.has(x)) { seen.add(x); st.push(x); } if (c < 3) st.forEach(x => { own[x] = c; }); } return own; },
  score(s, dead) { const o = this.area(s, dead), B = o.filter(x => x === 1).length, W = o.filter(x => x === 2).length, d = B - W - s.komi; return { w: d > 0 ? 0 : 1, why: `黑 ${B} 子，白 ${W} 子加貼目 ${s.komi}，${d > 0 ? '黑' : '白'}勝 ${Math.abs(d)}`, dead }; },
  inCheck: () => -1, result: s => s.end ? { w: s.end.w, why: s.end.why } : null,
  note: (s, m) => m.f === -1 ? '虛手' : m.f === -2 ? '認輸' : m.f === -3 ? '計分' : COL[m.f % s.size] + ((m.f / s.size | 0) + 1),
  mask(s) { return { size: s.size, b: s.b, t: s.t, n: s.n, pass: s.pass, ko: s.ko, komi: s.komi, last: s.last, spots: s.pass > 1 ? [] : this.spots(s) }; } };
Rules.go = go;

/* ── 快速棋盤：偽氣計數，叫吃判斷只要 O(1) ── */
class Bd {
  constructor(n) { this.n = n; const W = this.W = n + 2, N = W * W; this.c = new Int8Array(N).fill(3); this.h = new Int16Array(N); this.nx = new Int16Array(N); this.sz = new Int16Array(N); this.lc = new Int16Array(N); this.ls = new Int32Array(N); this.lq = new Int32Array(N); this.em = new Int16Array(n * n); this.ep = new Int16Array(N); this.en = 0; this.ko = -1; this.D = [1, -1, W, -W]; this.G = [W - 1, W + 1, -W - 1, 1 - W]; this.R = [-W - 1, -W, 1 - W, -1, 1, W - 1, W, W + 1]; for (let r = 1; r <= n; r++) for (let k = 1; k <= n; k++) { const p = r * W + k; this.c[p] = 0; this.ep[p] = this.en; this.em[this.en++] = p; } }
  copy(o) { for (const k of ['c', 'h', 'nx', 'sz', 'lc', 'ls', 'lq', 'em', 'ep']) this[k].set(o[k]); this.en = o.en; this.ko = o.ko; return this; }
  atari(g) { return this.lc[g] * this.lq[g] === this.ls[g] * this.ls[g]; }
  legal(p, k) { const c = this.c; if (c[p] || p === this.ko) return false; for (let i = 0; i < 4; i++) { const x = p + this.D[i], q = c[x]; if (!q) return true; if (q === 3) continue; if (q === k ? !this.atari(this.h[x]) : this.atari(this.h[x])) return true; } return false; }
  eye(p, k) { const c = this.c; for (let i = 0; i < 4; i++) { const q = c[p + this.D[i]]; if (q !== k && q !== 3) return false; } let o = 0, e = 0; for (let i = 0; i < 4; i++) { const q = c[p + this.G[i]]; if (q === 3) e = 1; else if (q === 3 - k) o++; } return o + e < 2; }
  play(p, k) { const { c, h, nx, sz, lc, ls, lq, em, ep, D } = this, P2 = p * p; c[p] = k; { const i = ep[p], l = em[--this.en]; em[i] = l; ep[l] = i; }
    h[p] = p; nx[p] = p; sz[p] = 1; lc[p] = ls[p] = lq[p] = 0; for (let i = 0; i < 4; i++) { const x = p + D[i], q = c[x]; if (!q) { lc[p]++; ls[p] += x; lq[p] += x * x; } else if (q < 3) { const g = h[x]; lc[g]--; ls[g] -= p; lq[g] -= P2; } }
    let cap = 0, cp = 0; for (let i = 0; i < 4; i++) { const x = p + D[i], q = c[x]; if (q === k) { let a = h[p], b = h[x]; if (a === b) continue; if (sz[a] < sz[b]) { const t = a; a = b; b = t; } let y = b; do { h[y] = a; y = nx[y]; } while (y !== b); const t = nx[a]; nx[a] = nx[b]; nx[b] = t; sz[a] += sz[b]; lc[a] += lc[b]; ls[a] += ls[b]; lq[a] += lq[b]; } else if (q === 3 - k && !lc[h[x]]) { cap += sz[h[x]]; cp = x; this.kill(h[x]); } }
    this.ko = cap === 1 && sz[h[p]] === 1 && lc[h[p]] === 1 ? cp : -1; return cap; }
  kill(g) { const { c, h, nx, lc, ls, lq, em, ep, D } = this; let y = g; const l = []; do { l.push(y); y = nx[y]; } while (y !== g); for (const s of l) { c[s] = 0; ep[s] = this.en; em[this.en++] = s; } for (const s of l) for (let i = 0; i < 4; i++) { const x = s + D[i]; if (c[x] === 1 || c[x] === 2) { const a = h[x]; lc[a]++; ls[a] += s; lq[a] += s * s; } } }
}
/* 3×3 棋形（MoGo 棋形）：展開成查表 */
const PAT = (() => { const src = ['XOX...???', 'XO....?.?', 'XO?X..x.?', '.O.X.....', 'XO?O.o?o?', 'XO?O.X???', '?X?O.Oooo', 'OX?o.O???', 'X.?O.?   ', 'OX?X.O   ', '?X?x.O   ', '?XOx.x   ', '?OXX.O   '], M = { X: [1], O: [2], '.': [0], ' ': [3], x: [0, 2, 3], o: [0, 1, 3], '?': [0, 1, 2, 3] }, T = new Uint8Array(65536);
  const rot = a => [a[6], a[3], a[0], a[7], a[4], a[1], a[8], a[5], a[2]], fl = a => [a[2], a[1], a[0], a[5], a[4], a[3], a[8], a[7], a[6]];
  for (const s of src) { let a = [...s]; for (let i = 0; i < 8; i++) { for (const sw of [0, 1]) { const l = a.filter((_, j) => j !== 4).map(ch => M[ch].map(v => sw && v && v < 3 ? 3 - v : v)); const go = (j, k) => { if (j === 8) { T[k] = 1; return; } for (const v of l[j]) go(j + 1, k | v << j * 2); }; go(0, 0); } a = rot(a); if (i === 3) a = fl(a); } } return T; })();
const pat = (B, p) => { let k = 0; for (let i = 0; i < 8; i++) k |= B.c[p + B.R[i]] << i * 2; return PAT[k]; };
const rnd = n => Math.random() * n | 0;

function rollout(B, k, last, amaf, own, komi) { // 隨機下到底：先救叫吃，再看棋形，最後亂下
  let ps = 0; const lim = B.n * B.n * 2, buf = [];
  for (let i = 0; i < lim && ps < 2; i++, k = 3 - k) { let mv = 0;
    if (last > 0) { buf.length = 0; const { c, h, ls, lc } = B; const g0 = h[last]; if (c[last] === 3 - k && lc[g0] && B.atari(g0)) buf.push(ls[g0] / lc[g0]); for (let j = 0; j < 4; j++) { const x = last + B.D[j]; if (c[x] === k && B.atari(h[x])) { const l = ls[h[x]] / lc[h[x]]; let e = 0; for (let d = 0; d < 4; d++) { const y = l + B.D[d]; if (!c[y] || c[y] === k && h[y] !== h[x] && !B.atari(h[y]) || c[y] === 3 - k && B.atari(h[y])) e++; } if (e > 1) buf.push(l); } }
      if (buf.length && Math.random() < .9) { const p = buf[rnd(buf.length)]; if (B.legal(p, k)) mv = p; }
      if (!mv && Math.random() < .9) { buf.length = 0; for (let j = 0; j < 8; j++) { const p = last + B.R[j]; if (!c[p] && pat(B, p) && B.legal(p, k) && !B.eye(p, k)) buf.push(p); } if (buf.length) mv = buf[rnd(buf.length)]; } }
    if (!mv) { const n = B.en; if (n) { let j = rnd(n); for (let q = 0; q < n; q++, j = j + 1 === n ? 0 : j + 1) { const p = B.em[j]; if (B.legal(p, k) && !B.eye(p, k)) { mv = p; break; } } } }
    if (!mv) { ps++; last = 0; B.ko = -1; continue; } ps = 0; B.play(mv, k); if (!amaf[mv]) amaf[mv] = k; last = mv; }
  let d = -komi; const { c, W, n } = B; for (let r = 1; r <= n; r++) for (let q = r * W + 1; q <= r * W + n; q++) { let v = c[q]; if (!v) { let a = 0; for (let j = 0; j < 4; j++) { const x = c[q + B.D[j]]; if (x < 3) a |= x; } v = a === 1 || a === 2 ? a : 0; } if (v === 1) { d++; own[q]++; } else if (v === 2) { d--; own[q]--; } } return d; }

function expand(B, k, last) { // 依常識給新節點先驗勝率
  const o = [], { W, n } = B, lr = last / W | 0, lc = last % W; for (let i = 0; i < B.en; i++) { const p = B.em[i]; if (!B.legal(p, k) || B.eye(p, k)) continue; let pv = 10, pw = 5, lib = 0, cap = 0, save = 0; const r = p / W | 0, c = p % W;
    for (let j = 0; j < 4; j++) { const x = p + B.D[j], q = B.c[x]; if (!q) lib++; else if (q === 3 - k && B.atari(B.h[x])) cap += B.sz[B.h[x]]; else if (q === k) { if (B.atari(B.h[x])) save += B.sz[B.h[x]]; else lib++; } }
    if (cap) { const v = cap > 1 ? 30 : 15; pv += v; pw += v; } if (lib < 2 && !cap) pv += 12; else if (save) { pv += 15; pw += 15; } if (pat(B, p)) { pv += 10; pw += 10; }
    if (last > 0) { const d = Math.abs(r - lr) + Math.abs(c - lc); if (d < 5) { const v = [0, 24, 22, 8, 5][d]; pv += v; pw += v; } }
    const e = Math.min(r, c, n + 1 - r, n + 1 - c); if (e < 5) { let empty = true; for (let a = -3; a < 4 && empty; a++) for (let b = -3; b < 4; b++) if (Math.abs(a) + Math.abs(b) < 4) { const y = r + a, z = c + b; if (y > 0 && z > 0 && y <= n && z <= n && B.c[y * W + z]) { empty = false; break; } } if (empty) { if (e < 3) pv += 10; else { pv += 10; pw += 10; } } }
    o.push({ p, v: 0, w: 0, pv, pw, av: 0, aw: 0, k: null }); } return o; }
const urg = c => { const v = c.v + c.pv, e = (c.w + c.pw) / v; if (!c.av) return e; const b = c.av / (c.av + v + v * c.av / 3500); return b * c.aw / c.av + (1 - b) * e; };
function load(s) { const B = new Bd(s.size), W = B.W; s.b.forEach((c, q) => { if (c) B.play(((q / s.size | 0) + 1) * W + q % s.size + 1, c); }); B.ko = s.ko < 0 ? -1 : ((s.ko / s.size | 0) + 1) * W + s.ko % s.size + 1; return B; }
function think(s, lv) {
  const B0 = load(s), n = s.size, W = B0.W, T = new Bd(n), k0 = s.t + 1, IN = q => ((q / n | 0) + 1) * W + q % n + 1, OUT = p => ((p / W | 0) - 1) * n + p % W - 1, own = new Int32Array(W * W), PASS = { f: -1, t: -1 }; let sims = 0;
  if (s.dead || s.pass > 1) { for (; sims < 500; sims++) rollout(T.copy(B0), k0, 0, new Int8Array(W * W), own, 0); const d = [], seen = new Set(); s.b.forEach((c, q) => { if (!c || seen.has(q)) return; const g = group(s.b, n, q); g.st.forEach(x => seen.add(x)); const v = g.st.reduce((a, x) => a + own[IN(x)], 0) / g.st.length / sims; if ((c === 1 ? v : -v) < -.35) d.push(...g.st); }); return { dead: d }; }
  const last = s.last < 0 ? 0 : IN(s.last), okay = new Set(s.spots.map(IN)), root = { v: 0, k: expand(B0, k0, last).filter(c => okay.has(c.p)) }; if (!root.k.length) return PASS;
  const cap = [60, 260, n > 9 ? 1800 : 3000, 1e9][lv], end = performance.now() + [400, 700, 1300, 3400][lv], amaf = new Int8Array(W * W);
  while (sims < cap && performance.now() < end) { T.copy(B0); amaf.fill(0); let nd = root, k = k0, l = last; const path = [root];
    while (nd.k && nd.k.length) { let b = null, bu = -1; for (const c of nd.k) { const u = urg(c) + Math.random() * 1e-3; if (u > bu) { bu = u; b = c; } } T.play(b.p, k); if (!amaf[b.p]) amaf[b.p] = k; l = b.p; k = 3 - k; nd = b; path.push(b); if (!nd.k && nd.v >= 6) nd.k = expand(T, k, l); }
    const d = rollout(T, k, l, amaf, own, s.komi), win = d > 0 ? 1 : 2; let c = k0; for (let i = 0; i < path.length; i++, c = 3 - c) { const x = path[i]; x.v++; if (i && win === 3 - c) x.w++; if (x.k) for (const y of x.k) if (amaf[y.p] === c) { y.av++; if (win === c) y.aw++; } } sims++; }
  root.k.sort((a, b) => b.v - a.v); const best = root.k[0], wr = best.v ? best.w / best.v : .5;
  const late = s.n > n * n * .35 || s.pass; if (late && lv && s.n > n * n * .4 && wr < .03 && best.v > 100) return { f: -2, t: -2 };
  let list = root.k; if (late) { const open = p => Math.abs(own[p]) < sims * .86; list = root.k.filter(c => open(c.p) || B0.D.some(d => { const x = c.p + d; return B0.c[x] < 3 && B0.c[x] && open(x); })); if (!list.length) return PASS; } // 大勢已定的地方就不再下
  let c = list[0]; if (lv === 0 && Math.random() < .5) c = list[rnd(Math.min(list.length, 12))]; else if (lv === 1 && Math.random() < .15) c = list[rnd(Math.min(3, list.length))]; const q = OUT(c.p); return { f: q, t: q, info: { sims, wr: +wr.toFixed(2) } }; }
AI.more.go = think;
})(typeof self !== 'undefined' ? self : globalThis);
