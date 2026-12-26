/* 四種棋的規則。純邏輯、不碰畫面，網頁、Web Worker、Node 都能載入。
   每種棋都提供同一組介面：
     init(cfg)      開局狀態（純 JSON）
     legal(s)       目前輪到的一方所有合法步 [{f,t,p?}]
     play(s, m)     走一步，回傳 {s:新狀態, ev:給動畫用的描述}
     result(s)      null 或 {w:贏家座位, why}；w = -1 為和局
     note(s, m)     棋譜文字
     mask(s)        給電腦看的狀態（暗棋會拿掉未翻開的答案） */
(function (root) {
'use strict';

// 固定種子的亂數，讓主執行緒與 Worker 算出同樣的局面雜湊
let seed = 20231;
const rnd32 = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return (t ^ t >>> 14) | 0; };
const table = n => Int32Array.from({ length: n }, rnd32);
const MV = (f, t, p = 0) => f | t << 7 | p << 14;
const from = m => m & 127, to = m => m >> 7 & 127, promo = m => m >> 14;

/* 西洋棋與象棋共用：雜湊、重複局面、走子堆疊 */
class Engine {
  constructor(s) {
    this.b = Int8Array.from(s.b); this.t = s.t; this.h = s.h;
    this.lo = 0; this.hi = 0; this.K = (s.hist || []).slice(); this.S = [];
    this.mg = 0; this.eg = 0; this.ph = 0; this.kg = [-1, -1];
  }
  put(p, q) { this.b[q] = p; const i = p * this.N + q; this.lo ^= this.Z[0][i]; this.hi ^= this.Z[1][i]; this.mg += this.V[0][i]; this.eg += this.V[1][i]; this.ph += this.PH[p & 7]; if ((p & 7) === this.KT) this.kg[p >> 3] = q; }
  del(q) { const p = this.b[q], i = p * this.N + q; this.b[q] = 0; this.lo ^= this.Z[0][i]; this.hi ^= this.Z[1][i]; this.mg -= this.V[0][i]; this.eg -= this.V[1][i]; this.ph -= this.PH[p & 7]; return p; }
  flip() { this.t ^= 1; this.lo ^= SIDE[0]; this.hi ^= SIDE[1]; }
  inChk() { return this.chk(this.t); }
  // 搜尋中走回先前的局面
  rep() { const K = this.K, n = K.length - 1, a = K[n]; for (let i = n - 2, e = Math.max(0, n - this.h); i >= e; i -= 2) if (K[i][0] === a[0] && K[i][1] === a[1]) return true; return false; }
  legal() { const o = []; for (const m of this.gen(false)) if (this.make(m)) { this.undo(); o.push(m); } return o; }
}
const SIDE = [rnd32(), rnd32()];

/* ───────── 西洋棋：a1=0 … h8=63；1兵 2馬 3象 4車 5后 6王，黑方 +8 ───────── */
const D8 = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const rays = (R, F, dirs, max) => Array.from({ length: R * F }, (_, q) => dirs.map(([dr, df]) => { const o = []; let r = (q / F | 0) + dr, f = q % F + df; while (r >= 0 && r < R && f >= 0 && f < F && o.length < max) { o.push(r * F + f); r += dr; f += df; } return o; }));
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const CR = rays(8, 8, D8, 9), CN = rays(8, 8, KNIGHT, 1).map(a => a.flat()), CK = rays(8, 8, D8, 1).map(a => a.flat());
const CZ = [table(16 * 64), table(16 * 64)], CC = [table(16), table(16)], CE = [table(65), table(65)];
const CMASK = new Uint8Array(64).fill(15); CMASK[0] = 13; CMASK[4] = 12; CMASK[7] = 14; CMASK[56] = 7; CMASK[60] = 3; CMASK[63] = 11;
const CV = (() => { // 位置分，由白方視角的第 8 橫排寫到第 1 橫排
  const T = { 1: '0 0 0 0 0 0 0 0 50 50 50 50 50 50 50 50 10 10 20 30 30 20 10 10 5 5 10 25 25 10 5 5 0 0 0 20 20 0 0 0 5 -5 -10 0 0 -10 -5 5 5 10 10 -20 -20 10 10 5 0 0 0 0 0 0 0 0',
    2: '-50 -40 -30 -30 -30 -30 -40 -50 -40 -20 0 0 0 0 -20 -40 -30 0 10 15 15 10 0 -30 -30 5 15 20 20 15 5 -30 -30 0 15 20 20 15 0 -30 -30 5 10 15 15 10 5 -30 -40 -20 0 5 5 0 -20 -40 -50 -40 -30 -30 -30 -30 -40 -50',
    3: '-20 -10 -10 -10 -10 -10 -10 -20 -10 0 0 0 0 0 0 -10 -10 0 5 10 10 5 0 -10 -10 5 5 10 10 5 5 -10 -10 0 10 10 10 10 0 -10 -10 10 10 10 10 10 10 -10 -10 5 0 0 0 0 5 -10 -20 -10 -10 -10 -10 -10 -10 -20',
    4: '0 0 0 0 0 0 0 0 5 10 10 10 10 10 10 5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 0 0 0 5 5 0 0 0',
    5: '-20 -10 -10 -5 -5 -10 -10 -20 -10 0 0 0 0 0 0 -10 -10 0 5 5 5 5 0 -10 -5 0 5 5 5 5 0 -5 0 0 5 5 5 5 0 -5 -10 5 5 5 5 5 0 -10 -10 0 5 0 0 0 0 -10 -20 -10 -10 -5 -5 -10 -10 -20',
    6: '-30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -20 -30 -30 -40 -40 -30 -30 -20 -10 -20 -20 -20 -20 -20 -20 -10 20 20 0 0 0 0 20 20 20 30 10 0 0 10 30 20' };
  const M = [0, 100, 320, 330, 500, 900, 0], mg = new Int16Array(1024), eg = new Int16Array(1024);
  for (let p = 1; p < 7; p++) { const t = T[p].split(' ').map(Number); for (let q = 0; q < 64; q++) {
    const r = q >> 3, f = q & 7, c = Math.max(Math.abs(r - 3.5), Math.abs(f - 3.5)) - .5;
    const a = M[p] + t[(7 - r) * 8 + f], e = p === 6 ? 30 - c * 20 : p === 1 ? 110 + [0, 0, 5, 15, 35, 65, 110, 0][r] : a;
    mg[p * 64 + q] = a; eg[p * 64 + q] = e; mg[(p + 8) * 64 + (q ^ 56)] = -a; eg[(p + 8) * 64 + (q ^ 56)] = -e; } }
  return [mg, eg]; })();
class ChessE extends Engine {
  constructor(s) { super(s); this.c = s.c; this.e = s.e; const b = this.b; for (let q = 0; q < 64; q++) if (b[q]) this.put(b[q], q); if (this.t) { this.lo ^= SIDE[0]; this.hi ^= SIDE[1]; } this.ce(); if (!this.K.length) this.K.push([this.lo, this.hi]); }
  ce() { this.lo ^= CC[0][this.c] ^ CE[0][this.e + 1]; this.hi ^= CC[1][this.c] ^ CE[1][this.e + 1]; }
  att(q, s) { // q 是否被 s 方攻擊
    const b = this.b, o = s << 3, f = q & 7, d = s ? 8 : -8;
    if (f > 0 && b[q + d - 1] === (o | 1)) return true; if (f < 7 && b[q + d + 1] === (o | 1)) return true;
    for (const x of CN[q]) if (b[x] === (o | 2)) return true;
    for (const x of CK[q]) if (b[x] === (o | 6)) return true;
    const R = CR[q]; for (let i = 0; i < 8; i++) for (const x of R[i]) { const p = b[x]; if (p) { if (p === (o | 5) || p === (o | (i < 4 ? 4 : 3))) return true; break; } }
    return false; }
  chk(s) { return this.kg[s] >= 0 && this.att(this.kg[s], s ^ 1); } // 教學關卡的棋盤上可能沒有王
  gen(cap) {
    const b = this.b, s = this.t, o = [], fw = s ? -8 : 8;
    for (let q = 0; q < 64; q++) { const p = b[q]; if (!p || p >> 3 !== s) continue; const k = p & 7;
      if (k === 1) { const r = q >> 3, last = r === (s ? 1 : 6), f = q & 7, add = x => { if (last) { o.push(MV(q, x, 5), MV(q, x, 2), MV(q, x, 4), MV(q, x, 3)); } else o.push(MV(q, x)); };
        if (!b[q + fw]) { if (!cap || last) add(q + fw); if (!cap && r === (s ? 6 : 1) && !b[q + 2 * fw]) o.push(MV(q, q + 2 * fw)); }
        for (const d of [-1, 1]) { if (f + d < 0 || f + d > 7) continue; const x = q + fw + d; if (b[x] ? b[x] >> 3 !== s : x === this.e) add(x); }
      } else if (k === 2 || k === 6) { for (const x of (k === 2 ? CN : CK)[q]) if (b[x] ? b[x] >> 3 !== s : !cap) o.push(MV(q, x));
        if (k === 6 && !cap) { const c = this.c >> (s * 2) & 3;
          if (c && !this.att(q, s ^ 1)) { if (c & 1 && !b[q + 1] && !b[q + 2] && !this.att(q + 1, s ^ 1)) o.push(MV(q, q + 2)); if (c & 2 && !b[q - 1] && !b[q - 2] && !b[q - 3] && !this.att(q - 1, s ^ 1)) o.push(MV(q, q - 2)); } }
      } else { const R = CR[q]; for (let i = k === 3 ? 4 : 0, e = k === 4 ? 4 : 8; i < e; i++) for (const x of R[i]) { if (b[x]) { if (b[x] >> 3 !== s) o.push(MV(q, x)); break; } if (!cap) o.push(MV(q, x)); } } }
    return o; }
  make(m) {
    const f = from(m), x = to(m), b = this.b, s = this.t, p = b[f], k = p & 7; let cq = x;
    if (k === 1 && x === this.e) cq = x + (s ? 8 : -8);
    const u = { m, cp: b[cq], cq, c: this.c, e: this.e, h: this.h, lo: this.lo, hi: this.hi }; this.S.push(u);
    this.ce(); if (u.cp) this.del(cq); this.del(f); this.put(promo(m) ? s << 3 | promo(m) : p, x);
    if (k === 6 && Math.abs(x - f) === 2) { const r = x > f ? [f + 3, f + 1] : [f - 4, f - 1]; this.put(this.del(r[0]), r[1]); }
    this.e = -1; this.c &= CMASK[f] & CMASK[x]; this.h = u.cp || k === 1 ? 0 : this.h + 1;
    if (k === 1 && Math.abs(x - f) === 16) { const g = x & 7, w = (s ^ 1) << 3 | 1; if (g > 0 && b[x - 1] === w || g < 7 && b[x + 1] === w) this.e = (f + x) / 2; }
    this.ce(); this.flip(); this.K.push([this.lo, this.hi]);
    if (this.chk(s)) { this.undo(); return false; } return true; }
  undo() {
    const u = this.S.pop(), f = from(u.m), x = to(u.m); this.K.pop(); this.t ^= 1;
    let p = this.del(x); if (promo(u.m)) p = this.t << 3 | 1; this.put(p, f); if (u.cp) this.put(u.cp, u.cq);
    if ((p & 7) === 6 && Math.abs(x - f) === 2) { const r = x > f ? [f + 3, f + 1] : [f - 4, f - 1]; this.put(this.del(r[1]), r[0]); }
    this.c = u.c; this.e = u.e; this.h = u.h; this.lo = u.lo; this.hi = u.hi; }
  nul() { this.S.push({ e: this.e, h: this.h, lo: this.lo, hi: this.hi }); this.ce(); this.e = -1; this.ce(); this.flip(); this.h = 0; this.K.push([this.lo, this.hi]); }
  unnul() { const u = this.S.pop(); this.K.pop(); this.t ^= 1; this.e = u.e; this.h = u.h; this.lo = u.lo; this.hi = u.hi; }
  canNull() { const b = this.b, o = this.t << 3; for (let q = 0; q < 64; q++) { const k = b[q] - o; if (k > 1 && k < 6) return true; } return false; }
  repScore() { return 0; }
  eval() {
    const ph = Math.min(24, this.ph); let v = (this.mg * ph + this.eg * (24 - ph)) / 24;
    if (ph < 10 && Math.abs(this.eg) > 300) { // 殘局把對方的王逼到邊上
      const w = this.eg > 0 ? 0 : 1, l = this.kg[w ^ 1], k = this.kg[w], lr = l >> 3, lf = l & 7;
      const e = Math.abs(lr - 3.5) + Math.abs(lf - 3.5), d = Math.abs(lr - (k >> 3)) + Math.abs(lf - (k & 7)); v += (w ? -1 : 1) * (e * 12 + (14 - d) * 6); }
    return (this.t ? -v : v) + 8 | 0; }
}
Object.assign(ChessE.prototype, { N: 64, Z: CZ, V: CV, PH: [0, 0, 1, 1, 2, 4, 0, 0], KT: 6, PAWN: 100, STALE: false });

/* ───────── 象棋：紅方底線左起 0 … 黑方底線 89；1帥 2仕 3相 4俥 5傌 6炮 7兵，黑方 +8 ───────── */
const XR = rays(10, 9, [[1, 0], [-1, 0], [0, 1], [0, -1]], 10);
const at9 = (r, f) => r >= 0 && r < 10 && f >= 0 && f < 9 ? r * 9 + f : -1;
const XH = [], XHR = Array.from({ length: 90 }, () => []), XE = [], XA = [], XK = [], XP = [[], []];
for (let q = 0; q < 90; q++) { const r = q / 9 | 0, f = q % 9, pal = (a, g) => g > 2 && g < 6 && (a < 3 || a > 6);
  XH[q] = KNIGHT.map(([a, g]) => [at9(r + a, f + g), at9(r + (a / 2 | 0), f + (g / 2 | 0))]).filter(x => x[0] >= 0);
  for (const [x, l] of XH[q]) XHR[x].push([q, l]);
  XE[q] = [[2, 2], [2, -2], [-2, 2], [-2, -2]].map(([a, g]) => [at9(r + a, f + g), at9(r + a / 2, f + g / 2)]).filter(x => x[0] >= 0 && (x[0] / 9 < 5) === r < 5);
  XA[q] = [[1, 1], [1, -1], [-1, 1], [-1, -1]].filter(([a, g]) => pal(r + a, f + g)).map(([a, g]) => at9(r + a, f + g)).filter(x => x >= 0);
  XK[q] = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, g]) => pal(r + a, f + g)).map(([a, g]) => at9(r + a, f + g)).filter(x => x >= 0);
  for (const s of [0, 1]) XP[s][q] = [at9(r + (s ? -1 : 1), f), ...((s ? r < 5 : r > 4) ? [at9(r, f - 1), at9(r, f + 1)] : [])].filter(x => x >= 0); }
const XZ = [table(16 * 90), table(16 * 90)];
const XV = (() => { // 由黑方底線寫到紅方底線
  const z = n => Array(n).fill(0), row = (...a) => a.flat();
  const T = { 1: [...z(63), 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 2, 2, 2, 0, 0, 0, 0, 0, 0, 11, 15, 11, 0, 0, 0],
    2: [...z(63), 0, 0, 0, 20, 0, 20, 0, 0, 0, 0, 0, 0, 0, 23, 0, 0, 0, 0, 0, 0, 0, 20, 0, 20, 0, 0, 0],
    3: [...z(45), 0, 0, 20, 0, 0, 0, 20, 0, 0, ...z(9), 18, 0, 0, 0, 23, 0, 0, 0, 18, ...z(9), 0, 0, 20, 0, 0, 0, 20, 0, 0],
    4: [206, 208, 207, 213, 214, 213, 207, 208, 206, 206, 212, 209, 216, 233, 216, 209, 212, 206, 206, 208, 207, 214, 216, 214, 207, 208, 206, 206, 213, 213, 216, 216, 216, 213, 213, 206, 208, 211, 211, 214, 215, 214, 211, 211, 208, 208, 212, 212, 214, 215, 214, 212, 212, 208, 204, 209, 204, 212, 214, 212, 204, 209, 204, 198, 208, 204, 212, 212, 212, 204, 208, 198, 200, 208, 206, 212, 200, 212, 206, 208, 200, 194, 206, 204, 212, 200, 212, 204, 206, 194],
    5: [90, 90, 90, 96, 90, 96, 90, 90, 90, 90, 96, 103, 97, 94, 97, 103, 96, 90, 92, 98, 99, 103, 99, 103, 99, 98, 92, 93, 108, 100, 107, 100, 107, 100, 108, 93, 90, 100, 99, 103, 104, 103, 99, 100, 90, 90, 98, 101, 102, 103, 102, 101, 98, 90, 92, 94, 98, 95, 98, 95, 98, 94, 92, 93, 92, 94, 95, 92, 95, 94, 92, 93, 85, 90, 92, 93, 78, 93, 92, 90, 85, 88, 85, 90, 88, 90, 88, 90, 85, 88],
    6: [100, 100, 96, 91, 90, 91, 96, 100, 100, 98, 98, 96, 92, 89, 92, 96, 98, 98, 97, 97, 96, 91, 92, 91, 96, 97, 97, 96, 99, 99, 98, 100, 98, 99, 99, 96, 96, 96, 96, 96, 100, 96, 96, 96, 96, 95, 96, 99, 96, 100, 96, 99, 96, 95, 96, 96, 96, 96, 96, 96, 96, 96, 96, 97, 96, 100, 99, 101, 99, 100, 96, 97, 96, 97, 98, 98, 98, 98, 98, 97, 96, 96, 96, 97, 99, 99, 99, 97, 96, 96],
    7: [9, 9, 9, 11, 13, 11, 9, 9, 9, 19, 24, 34, 42, 44, 42, 34, 24, 19, 19, 24, 32, 37, 37, 37, 32, 24, 19, 19, 23, 27, 29, 30, 29, 27, 23, 19, 14, 18, 20, 27, 29, 27, 20, 18, 14, 7, 0, 13, 0, 16, 0, 13, 0, 7, 7, 0, 7, 0, 15, 0, 7, 0, 7, ...z(27)] };
  const v = new Int16Array(16 * 90); for (let p = 1; p < 8; p++) for (let q = 0; q < 90; q++) { const a = T[p][(9 - (q / 9 | 0)) * 9 + q % 9]; v[p * 90 + q] = a; v[(p + 8) * 90 + (9 - (q / 9 | 0)) * 9 + q % 9] = -a; } return [v, v]; })();
class XiangqiE extends Engine {
  constructor(s) { super(s); const b = this.b; for (let q = 0; q < 90; q++) if (b[q]) this.put(b[q], q); if (this.t) { this.lo ^= SIDE[0]; this.hi ^= SIDE[1]; } if (!this.K.length) this.K.push([this.lo, this.hi, 0]); }
  chk(s) {
    const b = this.b, q = this.kg[s], o = (s ^ 1) << 3, R = XR[q]; if (q < 0) return false;
    for (let i = 0; i < 4; i++) { let n = 0; const y = R[i]; for (let j = 0; j < y.length; j++) { const p = b[y[j]]; if (!p) continue; if (!n) { if (p === (o | 4) || p === (o | 1)) return true; if (!j && p === (o | 7) && i !== (s ? 0 : 1)) return true; n = 1; } else { if (p === (o | 6)) return true; break; } } }
    for (const x of XHR[q]) if (b[x[0]] === (o | 5) && !b[x[1]]) return true;
    return false; }
  gen(cap) {
    const b = this.b, s = this.t, o = [], ok = x => b[x] ? b[x] >> 3 !== s : !cap;
    for (let q = 0; q < 90; q++) { const p = b[q]; if (!p || p >> 3 !== s) continue; const k = p & 7;
      if (k === 4 || k === 6) { const R = XR[q]; for (let i = 0; i < 4; i++) { let n = 0; for (const x of R[i]) { const c = b[x]; if (k === 4) { if (c) { if (c >> 3 !== s) o.push(MV(q, x)); break; } if (!cap) o.push(MV(q, x)); } else if (!n) { if (c) n = 1; else if (!cap) o.push(MV(q, x)); } else if (c) { if (c >> 3 !== s) o.push(MV(q, x)); break; } } } }
      else if (k === 5 || k === 3) { for (const x of (k === 5 ? XH : XE)[q]) if (!b[x[1]] && ok(x[0])) o.push(MV(q, x[0])); }
      else for (const x of k === 1 ? XK[q] : k === 2 ? XA[q] : XP[s][q]) if (ok(x)) o.push(MV(q, x)); }
    return o; }
  make(m) {
    const f = from(m), x = to(m), s = this.t, u = { m, cp: this.b[x], h: this.h, lo: this.lo, hi: this.hi }; this.S.push(u);
    if (u.cp) this.del(x); this.put(this.del(f), x); this.h = u.cp ? 0 : this.h + 1; this.flip(); this.K.push([this.lo, this.hi]);
    if (this.chk(s)) { this.undo(); return false; } return true; }
  undo() { const u = this.S.pop(), f = from(u.m), x = to(u.m); this.K.pop(); this.t ^= 1; this.put(this.del(x), f); if (u.cp) this.put(u.cp, x); this.h = u.h; this.lo = u.lo; this.hi = u.hi; }
  nul() { this.S.push({ h: this.h, lo: this.lo, hi: this.hi }); this.flip(); this.h = 0; this.K.push([this.lo, this.hi]); }
  unnul() { const u = this.S.pop(); this.K.pop(); this.t ^= 1; this.h = u.h; this.lo = u.lo; this.hi = u.hi; }
  canNull() { const b = this.b, o = this.t << 3; let n = 0; for (let q = 0; q < 90; q++) { const k = b[q] - o; if (k > 3 && k < 7) n++; } return n > 1; }
  repScore(chk) { return chk ? 250 : 0; } // 被長將的一方有利
  eval() { return (this.t ? -this.mg : this.mg) + 3; }
}
Object.assign(XiangqiE.prototype, { N: 90, Z: XZ, V: XV, PH: [0, 0, 0, 0, 0, 0, 0, 0], KT: 1, PAWN: 10, STALE: true });

const obj = m => { const o = { f: from(m), t: to(m) }; if (promo(m)) o.p = promo(m); return o; };
const int = o => MV(o.f, o.t, o.p || 0);
const base = { mask: s => s, players: () => 2 };

const FENC = '.PNBRQK', files = 'abcdefgh', sq = q => files[q & 7] + ((q >> 3) + 1);
const chess = { ...base, id: 'chess', E: ChessE,
  init() { const k = [4, 2, 3, 5, 6, 3, 2, 4], b = Array(64).fill(0); for (let f = 0; f < 8; f++) { b[f] = k[f]; b[8 + f] = 1; b[48 + f] = 9; b[56 + f] = k[f] + 8; } const s = { b, t: 0, c: 15, e: -1, h: 0, n: 0 }; s.hist = new ChessE(s).K; return s; },
  legal: s => new ChessE(s).legal().map(obj),
  play(s, m) { const e = new ChessE(s), p = s.b[m.f]; e.make(int(m)); const u = e.S[0], ev = { f: m.f, t: m.t };
    if (u.cp) { ev.cap = u.cq; ev.capP = u.cp; } if (m.p) ev.pr = s.t << 3 | m.p; if ((p & 7) === 6 && Math.abs(m.t - m.f) === 2) ev.rook = m.t > m.f ? [m.f + 3, m.f + 1] : [m.f - 4, m.f - 1];
    return { s: { b: [...e.b], t: e.t, c: e.c, e: e.e, h: e.h, n: s.n + 1, hist: e.h ? e.K : e.K.slice(-1) }, ev }; },
  inCheck: s => { const e = new ChessE(s); return e.inChk() ? e.kg[s.t] : -1; },
  result(s) { const e = new ChessE(s); if (!e.legal().length) return e.inChk() ? { w: s.t ^ 1, why: '將死' } : { w: -1, why: '無子可動（逼和）' };
    if (s.h >= 100) return { w: -1, why: '五十回合沒有吃子或動兵' };
    const L = s.hist[s.hist.length - 1]; if (s.hist.filter(k => k[0] === L[0] && k[1] === L[1]).length > 2) return { w: -1, why: '同一局面出現三次' };
    const m = []; s.b.forEach((p, q) => { if (p && (p & 7) !== 6) m.push([p & 7, (q >> 3) + q & 1]); });
    if (!m.length || m.length === 1 && (m[0][0] === 2 || m[0][0] === 3) || m.every(x => x[0] === 3 && x[1] === m[0][1])) return { w: -1, why: '雙方子力都不足以將死' }; return null; },
  note(s, m) { const p = s.b[m.f] & 7, cap = s.b[m.t] || p === 1 && (m.f & 7) !== (m.t & 7); let o;
    if (p === 6 && Math.abs(m.t - m.f) === 2) o = m.t > m.f ? 'O-O' : 'O-O-O';
    else if (p === 1) o = (cap ? files[m.f & 7] + 'x' : '') + sq(m.t) + (m.p ? '=' + FENC[m.p] : '');
    else { const r = this.legal(s).filter(x => x.t === m.t && x.f !== m.f && (s.b[x.f] & 7) === p); let d = ''; if (r.length) d = r.every(x => (x.f & 7) !== (m.f & 7)) ? files[m.f & 7] : r.every(x => x.f >> 3 !== m.f >> 3) ? (m.f >> 3) + 1 + '' : sq(m.f); o = FENC[p] + d + (cap ? 'x' : '') + sq(m.t); }
    const n = new ChessE(this.play(s, m).s); return o + (n.inChk() ? n.legal().length ? '+' : '#' : ''); } };

const XN = ['', '帥仕相俥傌炮兵', '將士象車馬包卒'], glyph = p => XN[(p >> 3) + 1][(p & 7) - 1];
const CNUM = '〇一二三四五六七八九';
const xiangqi = { ...base, id: 'xiangqi', E: XiangqiE,
  init() { const b = Array(90).fill(0), k = [4, 5, 3, 2, 1, 2, 3, 5, 4]; for (let f = 0; f < 9; f++) { b[f] = k[f]; b[81 + f] = k[f] + 8; if (f % 2 === 0) { b[27 + f] = 7; b[54 + f] = 15; } } b[19] = b[25] = 6; b[64] = b[70] = 14; const s = { b, t: 0, h: 0, n: 0 }; s.hist = new XiangqiE(s).K; return s; },
  legal: s => new XiangqiE(s).legal().map(obj),
  play(s, m) { const e = new XiangqiE(s); e.make(int(m)); const u = e.S[0], ev = { f: m.f, t: m.t }; if (u.cp) { ev.cap = m.t; ev.capP = u.cp; }
    e.K[e.K.length - 1][2] = e.inChk() ? 1 : 0; return { s: { b: [...e.b], t: e.t, h: e.h, n: s.n + 1, hist: e.h ? e.K : e.K.slice(-1) }, ev }; },
  inCheck: s => { const e = new XiangqiE(s); return e.inChk() ? e.kg[s.t] : -1; },
  result(s) { const e = new XiangqiE(s); if (!e.legal().length) return { w: s.t ^ 1, why: e.inChk() ? '將死' : '困斃（無子可動）' };
    const H = s.hist, n = H.length - 1, same = []; for (let i = 0; i <= n; i++) if (H[i][0] === H[n][0] && H[i][1] === H[n][1]) same.push(i);
    if (same.length > 2) { let a = true, b = true; for (let i = same[same.length - 3] + 1; i <= n; i++) if (!H[i][2]) (n - i) % 2 ? b = false : a = false; // a：剛走的一方步步將軍
      if (a && !b) return { w: s.t, why: '對方長將不變' }; if (b && !a) return { w: s.t ^ 1, why: '對方長將不變' }; return { w: -1, why: '同一局面出現三次' }; }
    if (s.h >= 120) return { w: -1, why: '六十回合沒有吃子' };
    if (!s.b.some(p => (p & 7) > 3)) return { w: -1, why: '雙方都沒有能過河的子' }; return null; },
  note(s, m) { const p = s.b[m.f], bl = p >> 3, k = p & 7, r = m.f / 9 | 0, f = m.f % 9, r2 = m.t / 9 | 0, f2 = m.t % 9, num = n => bl ? String(n) : CNUM[n], file = g => num(bl ? g + 1 : 9 - g);
    const mates = []; for (let i = 0; i < 10; i++) if (s.b[i * 9 + f] === p) mates.push(i); if (!bl) mates.reverse(); // 由前到後
    let head = glyph(p) + file(f); if (mates.length > 1 && k > 3) { const i = mates.indexOf(r); head = (mates.length === 2 ? '前後'[i] : mates.length === 3 ? '前中後'[i] : CNUM[i + 1]) + glyph(p); }
    const d = (r2 - r) * (bl ? -1 : 1); return head + (d ? d > 0 ? '進' : '退' : '平') + (d && (k === 4 || k === 6 || k === 7 || k === 1) ? num(Math.abs(d)) : file(f2)); } };


/* ───────── 鬥獸棋：7 行 × 9 列，紅方底線左起 0；1鼠 2貓 3狗 4狼 5豹 6虎 7獅 8象，藍方 +16 ───────── */
const JNAME = '　鼠貓狗狼豹虎獅象', JT = new Uint8Array(63), DEN = [3, 59]; // 地形：1 河 2 紅方陷阱 3 藍方陷阱 4 獸穴
for (const r of [3, 4, 5]) for (const c of [1, 2, 4, 5]) JT[r * 7 + c] = 1;
[2, 4, 10].forEach(q => { JT[q] = 2; JT[62 - q] = 3; }); DEN.forEach(q => { JT[q] = 4; });
const JR = rays(9, 7, [[1, 0], [-1, 0], [0, 1], [0, -1]], 9);
const JJ = JR.map(y => y.map(l => { let i = 0; while (i < l.length && JT[l[i]] === 1) i++; return i && i < l.length ? [l[i], l.slice(0, i)] : null; })); // 獅虎跳河
const jBeat = (b, q, x) => { const p = b[q], d = b[x], s = p >> 4, k = p & 15, e = d & 15; if (d >> 4 === s) return false; if ((JT[q] === 1) !== (JT[x] === 1)) return false; if (JT[x] === 2 + s) return true; return k === 1 ? e === 8 || e === 1 : k === 8 ? e !== 1 : k >= e; };
const JZ = [table(32 * 63), table(32 * 63)], JV = (() => { const v = new Int16Array(32 * 63), B = [0, 500, 200, 300, 400, 500, 800, 900, 1000], G = [0, 14, 5, 6, 8, 12, 14, 14, 10]; for (let k = 1; k < 9; k++) for (let q = 0; q < 63; q++) { const d = 8 - (q / 7 | 0) + Math.abs(q % 7 - 3), a = B[k] + (11 - d) * G[k]; v[k * 63 + q] = a; v[(k + 16) * 63 + 62 - q] = -a; } return v; })();
class JungleE extends Engine {
  constructor(s) { super(s); for (let q = 0; q < 63; q++) if (this.b[q]) this.put(this.b[q], q); if (this.t) { this.lo ^= SIDE[0]; this.hi ^= SIDE[1]; } if (!this.K.length) this.K.push([this.lo, this.hi]); }
  put(p, q) { this.b[q] = p; const i = p * 63 + q; this.lo ^= JZ[0][i]; this.hi ^= JZ[1][i]; this.mg += JV[i]; }
  del(q) { const p = this.b[q], i = p * 63 + q; this.b[q] = 0; this.lo ^= JZ[0][i]; this.hi ^= JZ[1][i]; this.mg -= JV[i]; return p; }
  chk() { return false; }
  lost() { const p = this.b[DEN[this.t]]; return p && p >> 4 !== this.t; }
  gen(cap) { const b = this.b, s = this.t, o = []; for (let q = 0; q < 63; q++) { const p = b[q]; if (!p || p >> 4 !== s) continue; const k = p & 15;
    for (let d = 0; d < 4; d++) { let x = JR[q][d][0]; if (x === undefined) continue; if (JT[x] === 1 && k !== 1) { const j = k === 6 || k === 7 ? JJ[q][d] : null; if (!j || j[1].some(w => b[w])) continue; x = j[0]; } if (x === DEN[s]) continue; if (b[x] ? jBeat(b, q, x) : !cap || x === DEN[s ^ 1]) o.push(MV(q, x)); } } return o; }
  make(m) { const f = from(m), x = to(m), u = { m, cp: this.b[x], h: this.h, lo: this.lo, hi: this.hi }; this.S.push(u); if (u.cp) this.del(x); this.put(this.del(f), x); this.h = u.cp ? 0 : this.h + 1; this.flip(); this.K.push([this.lo, this.hi]); return true; }
  undo() { const u = this.S.pop(), f = from(u.m), x = to(u.m); this.K.pop(); this.t ^= 1; this.put(this.del(x), f); if (u.cp) this.put(u.cp, x); this.h = u.h; this.lo = u.lo; this.hi = u.hi; }
  nul() { this.S.push({ h: this.h, lo: this.lo, hi: this.hi }); this.flip(); this.h = 0; this.K.push([this.lo, this.hi]); }
  unnul() { const u = this.S.pop(); this.K.pop(); this.t ^= 1; this.h = u.h; this.lo = u.lo; this.hi = u.hi; }
  canNull() { return true; }
  repScore() { return 0; }
  eval() { return (this.t ? -this.mg : this.mg) + 10; }
}
Object.assign(JungleE.prototype, { PAWN: 100, STALE: true, KM: 15 });
const jungle = { ...base, id: 'jungle', E: JungleE, JT, JNAME,
  init() { const b = Array(63).fill(0), P = { 0: 6, 6: 7, 8: 2, 12: 3, 14: 8, 16: 4, 18: 5, 20: 1 }; for (const q in P) { b[q] = P[q]; b[62 - q] = P[q] + 16; } const s = { b, t: 0, h: 0, n: 0 }; s.hist = new JungleE(s).K; return s; },
  legal(s) { const e = new JungleE(s); return e.lost() ? [] : e.gen(false).map(obj); },
  play(s, m) { const e = new JungleE(s); e.make(int(m)); const u = e.S[0], ev = { f: m.f, t: m.t }; if (u.cp) { ev.cap = m.t; ev.capP = u.cp; } if (Math.abs(m.t - m.f) > 7 || (Math.abs(m.t - m.f) > 1 && Math.abs(m.t - m.f) < 7)) ev.leap = 1; return { s: { b: [...e.b], t: e.t, h: e.h, n: s.n + 1, hist: e.h ? e.K : e.K.slice(-1) }, ev }; },
  inCheck: () => -1,
  result(s) { const e = new JungleE(s); if (e.lost()) return { w: s.t ^ 1, why: '走進對方的獸穴' }; if (!s.b.some(p => p && p >> 4 === s.t)) return { w: s.t ^ 1, why: '對方動物全被吃光' }; if (!e.gen(false).length) return { w: s.t ^ 1, why: '對方無路可走' };
    const L = s.hist[s.hist.length - 1]; if (s.hist.filter(k => k[0] === L[0] && k[1] === L[1]).length > 2) return { w: -1, why: '同一局面出現三次' }; if (s.h >= 100) return { w: -1, why: '五十回合沒有吃子' }; return null; },
  note(s, m) { const a = JNAME[s.b[m.f] & 15], d = s.b[m.t], x = Math.abs(m.t - m.f), up = (m.t > m.f) !== !!s.t, leap = x > 7 || x > 1 && x < 7; return a + (leap ? ' 跳河' : '') + (d ? ' 吃 ' + JNAME[d & 15] : leap ? '' : x === 7 ? up ? ' 前進' : ' 後退' : ' 橫走') + (m.t === DEN[s.t ^ 1] ? ' 入穴' : ''); } };

/* ───────── 暗棋（台灣規則）：8 行 × 4 列；-1 為未翻開 ───────── */
const BR = rays(4, 8, [[1, 0], [-1, 0], [0, 1], [0, -1]], 8);
const RANK = [0, 7, 6, 5, 4, 3, 2, 1];
const beats = (a, d) => { a &= 7; d &= 7; return a === 6 ? false : a === 1 ? d !== 7 : a === 7 ? d === 7 || d === 1 : RANK[a] >= RANK[d]; };
const SET = [0, 1, 2, 2, 2, 2, 2, 5]; // 每方各兵種數量
function bqGen(b, c, cap) { const o = []; for (let q = 0; q < 32; q++) { const p = b[q]; if (p <= 0 || p >> 3 !== c) continue;
  for (const y of BR[q]) { if (!y.length) continue; const d = b[y[0]]; if (!d) { if (!cap) o.push(MV(q, y[0])); } else if (d > 0 && d >> 3 !== c && beats(p, d)) o.push(MV(q, y[0]));
    if ((p & 7) === 6) { let n = 0; for (const x of y) if (b[x]) { if (n++) { if (b[x] > 0 && b[x] >> 3 !== c) o.push(MV(q, x)); break; } } } } } return o; }
const banqi = { ...base, id: 'banqi', gen: bqGen, beats,
  init() { const a = []; for (const s of [0, 8]) SET.forEach((n, k) => { for (let i = 0; i < n; i++) a.push(s | k); }); for (let i = 31; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return { b: Array(32).fill(-1), hid: a, t: 0, c0: -1, h: 0, n: 0, hist: [] }; },
  color: s => s.c0 < 0 ? -1 : s.c0 ^ s.t,
  legal(s) { const o = []; s.b.forEach((p, q) => { if (p === -1) o.push({ f: q, t: q }); }); if (s.c0 >= 0) for (const m of bqGen(s.b, s.c0 ^ s.t)) o.push(obj(m)); return o; },
  play(s, m) { const n = { ...s, b: [...s.b], hid: [...s.hid], hist: [...s.hist], t: s.t ^ 1, n: s.n + 1, h: s.h + 1 }, ev = { f: m.f, t: m.t };
    if (m.f === m.t) { ev.flip = n.b[m.f] = n.hid[m.f]; n.hid[m.f] = 0; if (n.c0 < 0) n.c0 = (ev.flip >> 3) ^ s.t; n.h = 0; }
    else { if (n.b[m.t]) { ev.cap = m.t; ev.capP = n.b[m.t]; n.h = 0; } n.b[m.t] = n.b[m.f]; n.b[m.f] = 0; }
    if (!n.h) n.hist = []; n.hist.push(n.b.join() + n.t); return { s: n, ev }; },
  inCheck: () => -1,
  result(s) { if (s.c0 < 0) return null; const c = s.c0 ^ s.t, own = s.b.some((p, i) => p > 0 ? p >> 3 === c : p < 0 && s.hid[i] >> 3 === c); if (!own) return { w: s.t ^ 1, why: '對方棋子全被吃光' };
    if (!this.legal(s).length) return { w: s.t ^ 1, why: '對方無子可動' }; if (s.h >= 50) return { w: -1, why: '連續五十步沒有翻棋或吃子' }; return null; },
  note(s, m) { if (m.f === m.t) return '翻出 ' + glyph(s.hid[m.f]); const a = glyph(s.b[m.f]), d = s.b[m.t]; if (d) return a + ' 吃 ' + glyph(d); const x = m.t - m.f; return a + ' ' + (x === 1 ? '向右' : x === -1 ? '向左' : x > 0 ? '向下' : '向上'); },
  mask(s) { const bag = Array(16).fill(0); s.b.forEach((p, i) => { if (p < 0) bag[s.hid[i]]++; }); return { b: s.b, bag, t: s.t, c0: s.c0, h: s.h, n: s.n, hist: s.hist }; } };

/* ───────── 跳棋：121 孔星形棋盤，立方座標 x+y+z=0 ───────── */
const HC = [], HI = {}; for (let x = -8; x <= 8; x++) for (let y = -8; y <= 8; y++) { const z = -x - y; if (Math.max(x, y, z) <= 4 || Math.min(x, y, z) >= -4) { HI[x + ',' + y] = HC.length; HC.push([x, y, z]); } }
const HD = [[1, -1], [-1, 1], [1, 0], [-1, 0], [0, 1], [0, -1]], hidx = (x, y) => HI[x + ',' + y] ?? -1;
const HN = HC.map(([x, y]) => HD.map(([a, b]) => hidx(x + a, y + b))), HJ = HC.map(([x, y]) => HD.map(([a, b]) => hidx(x + 2 * a, y + 2 * b)));
const TIPF = [c => c[0] > 4, c => c[1] < -4, c => c[2] > 4, c => c[0] < -4, c => c[1] > 4, c => c[2] < -4]; // 順時針六個角
const TIP = HC.map(c => TIPF.findIndex(f => f(c))), TIPC = TIPF.map((_, t) => HC.map((_, i) => i).filter(i => TIP[i] === t));
const hdist = (a, b) => Math.max(Math.abs(HC[a][0] - HC[b][0]), Math.abs(HC[a][1] - HC[b][1]), Math.abs(HC[a][2] - HC[b][2]));
const APEX = TIPC.map(l => l.reduce((a, i) => Math.max(...HC[i].map(Math.abs)) > Math.max(...HC[a].map(Math.abs)) ? i : a));
const SEATS = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 6: [0, 1, 2, 3, 4, 5] };
function hopGen(b, q, home, goal) { // 回傳 {終點: 前一格}
  const pre = new Map([[q, -1]]), Q = [q]; b[q] = -1; while (Q.length) { const a = Q.shift(); for (let d = 0; d < 6; d++) { const j = HJ[a][d]; if (j >= 0 && HN[a][d] >= 0 && b[HN[a][d]] >= 0 && b[j] < 0 && !pre.has(j)) { pre.set(j, a); Q.push(j); } } }
  for (const n of HN[q]) if (n >= 0 && b[n] < 0 && !pre.has(n)) pre.set(n, q);
  return pre; }
function hopMoves(s, p, b = s.b) { const home = s.seats[p], goal = (home + 3) % 6, o = []; for (let q = 0; q < 121; q++) { if (b[q] !== p) continue; const pre = hopGen(b, q); b[q] = p; for (const t of pre.keys()) if (t !== q && (TIP[t] < 0 || TIP[t] === home || TIP[t] === goal) && (TIP[q] !== goal || TIP[t] === goal)) o.push({ f: q, t }); } return o; }
const arrived = (s, p, b = s.b) => { if (s.few) return b.every((x, q) => x !== p || TIP[q] === (s.seats[p] + 3) % 6); const g = TIPC[(s.seats[p] + 3) % 6]; let n = 0; for (const q of g) { if (b[q] < 0) return false; if (b[q] === p) n++; } return n >= 7; };
const HOPN = ['紅', '黃', '綠', '藍', '紫', '白'];
const halma = { ...base, id: 'halma', moves: hopMoves, arrived, HC, TIP, TIPC, APEX, hdist,
  players: s => s.seats.length,
  init(cfg) { const seats = SEATS[cfg && cfg.n || 2], b = Array(121).fill(-1); seats.forEach((t, p) => TIPC[t].forEach(q => { b[q] = p; })); return { b, seats, t: 0, n: 0, done: [], prev: seats.map(() => null) }; },
  legal: s => hopMoves(s, s.t, [...s.b]),
  play(s, m) { const b = [...s.b], pre = hopGen(b, m.f), path = []; for (let q = m.t; q !== -1; q = pre.get(q)) path.unshift(q); b[m.f] = -1; b[m.t] = s.t;
    const n = { ...s, b, n: s.n + 1, done: [...s.done], prev: [...s.prev] }; n.prev[s.t] = { f: m.f, t: m.t }; if (arrived(n, s.t)) n.done.push(s.t);
    const c = s.seats.length; let t = s.t; for (let i = 0; i < c; i++) { t = (t + 1) % c; if (!n.done.includes(t) && hopMoves(n, t, [...b]).length) break; } n.t = t; return { s: n, ev: { f: m.f, t: m.t, path } }; },
  inCheck: () => -1,
  result: s => s.done.length && s.done.length >= s.seats.length - 1 ? { w: s.done[0], why: (s.few ? '' : '十顆') + '棋子全部進入對面營地' } : null,
  note(s, m) { const { ev } = this.play(s, m), step = ev.path.length === 2 && hdist(m.f, m.t) === 1; return HOPN[s.seats[s.t]] + (step ? ' 走一步' : ev.path.length === 2 ? ' 跳一下' : ' 連跳 ' + (ev.path.length - 1) + ' 下'); } };

root.Rules = { jungle, chess, xiangqi, banqi, halma, glyph, HOPN, MV, from, to, promo, obj, int, TIP };
})(typeof self !== 'undefined' ? self : globalThis);
