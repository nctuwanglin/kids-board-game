/* 電腦棋手。think(遊戲, 狀態, 程度) → 一步棋。程度：0 小小孩、1 初學、2 普通、3 高手 */
(function (root) {
'use strict';
const R = root.Rules, { MV, from, to, promo, obj } = R;
const pick = a => a[Math.random() * a.length | 0], now = () => performance.now();
const STOP = { stop: 1 };
let end = 0, nodes = 0;
const tick = () => { if (!(++nodes & 511) && now() > end) throw STOP; };

/* ── 西洋棋、象棋：迭代加深 + PVS + 置換表 + 空著裁剪 + 靜態搜尋 ── */
const TN = 1 << 19, MATE = 30000;
let tLo, tHi, tMv, tSc, tDp, tFl, hist, kill;
const VAL = { chess: [0, 1, 3, 3, 5, 9, 20], xiangqi: [0, 30, 2, 2, 9, 4, 4, 1], jungle: [0, 5, 2, 3, 4, 5, 8, 9, 10] };
let W;
function fresh(id) { tLo = tLo || new Int32Array(TN); tHi = tHi || new Int32Array(TN); tMv = tMv || new Int32Array(TN); tSc = tSc || new Int32Array(TN); tDp = tDp || new Int8Array(TN); tFl = tFl || new Uint8Array(TN); tFl.fill(0); hist = new Int32Array(32 * 128); kill = Array.from({ length: 80 }, () => [0, 0]); W = VAL[id]; }
function order(E, ms, tt, ply) {
  const k = kill[ply], b = E.b, KM = E.KM || 7;
  return ms.map(m => { const c = b[to(m)] & KM; return [m === tt ? 1e9 : c ? 1e8 + W[c] * 100 - W[b[from(m)] & KM] : promo(m) === 5 ? 9e7 : m === k[0] ? 8e7 : m === k[1] ? 7e7 : hist[b[from(m)] * 128 + to(m)], m]; }).sort((x, y) => y[0] - x[0]); }
function quiet(E, a, b, ply) {
  tick(); if (E.lost && E.lost()) return -MATE + ply; const e = E.eval(); if (e >= b || ply > 70) return e; if (e > a) a = e;
  for (const [, m] of order(E, E.gen(true), 0, ply)) { if (e + (W[E.b[to(m)] & (E.KM || 7)] + 2) * E.PAWN * (E.STALE ? 2.4 : 1) < a && !promo(m)) continue; if (!E.make(m)) continue; const v = -quiet(E, -b, -a, ply + 1); E.undo(); if (v >= b) return v; if (v > a) a = v; }
  return a; }
function ab(E, a, b, d, ply, nul) {
  tick(); if (E.lost && E.lost()) return -MATE + ply; const chk = E.inChk(); if (E.rep()) return E.repScore(chk); if (chk) d++; if (d <= 0 || ply > 60) return quiet(E, a, b, ply);
  const i = E.lo & TN - 1; let tt = 0;
  if (tFl[i] && tLo[i] === E.lo && tHi[i] === E.hi) { tt = tMv[i]; if (tDp[i] >= d && b - a === 1) { let s = tSc[i]; if (s > 29000) s -= ply; else if (s < -29000) s += ply; if (tFl[i] === 1 || tFl[i] === 2 && s >= b || tFl[i] === 3 && s <= a) return s; } }
  if (nul && !chk && d > 2 && b - a === 1 && E.canNull() && E.eval() >= b) { E.nul(); let v; v = -ab(E, -b, -b + 1, d - 3 - (d > 6), ply + 1, false); E.unnul(); if (v >= b) return v > 29000 ? b : v; }
  let best = -MATE, bm = 0, n = 0, a0 = a;
  for (const [, m] of order(E, E.gen(false), tt, ply)) {
    const cap = E.b[to(m)] || promo(m), pc = E.b[from(m)]; if (!E.make(m)) continue; n++; let v;
    if (n === 1) v = -ab(E, -b, -a, d - 1, ply + 1, true);
    else { const r = d > 2 && n > 4 && !cap && !chk ? n > 14 ? 2 : 1 : 0; v = -ab(E, -a - 1, -a, d - 1 - r, ply + 1, true); if (v > a && r) v = -ab(E, -a - 1, -a, d - 1, ply + 1, true); if (v > a && v < b) v = -ab(E, -b, -a, d - 1, ply + 1, true); }
    E.undo(); if (v > best) { best = v; bm = m; } if (v > a) a = v;
    if (a >= b) { if (!cap) { const k = kill[ply]; if (k[0] !== m) { k[1] = k[0]; k[0] = m; } hist[pc * 128 + to(m)] += d * d; } break; } }
  if (!n) return chk || E.STALE ? -MATE + ply : 0;
  tLo[i] = E.lo; tHi[i] = E.hi; tMv[i] = bm; tSc[i] = best > 29000 ? best + ply : best < -29000 ? best - ply : best; tDp[i] = d; tFl[i] = best >= b ? 2 : best > a0 ? 1 : 3;
  return best; }
const BOOK = { jungle: {}, chess: { 0: [[12, 28], [11, 27], [6, 21], [10, 26]], e: [[52, 36], [50, 34], [52, 44], [50, 42]], d: [[51, 35], [62, 45]] }, xiangqi: { 0: [[25, 22], [19, 22], [1, 20], [7, 24], [33, 42], [29, 38]] } };
function engine(id, s, lv) {
  const E = new R[id].E(s), all = E.legal(); if (all.length === 1) return obj(all[0]);
  if (lv === 0 && Math.random() < .55) return obj(pick(all));
  if (lv > 0) { const B = BOOK[id]; let c = s.n === 0 ? B[0] : id === 'chess' && s.n === 1 ? s.b[28] === 1 ? B.e : B.d : null; if (c) { c = c.map(x => MV(...x)).filter(m => all.includes(m)); if (c.length) return obj(pick(c)); } }
  fresh(id); const base = E.S.length, u = E.PAWN;
  if (lv < 2) { end = now() + 1500; let best = all[0], bs = -1e9; // 每一步都完整估分再加雜訊，程度低的才會像人一樣失誤
    for (const m of all) { let v; try { E.make(m); v = -ab(E, -MATE, MATE, lv, 1, true); } catch (e) { if (e !== STOP) throw e; while (E.S.length > base) E.undo(); break; } E.undo(); v += (Math.random() - .5) * u * (lv ? 1.1 : 3); if (v > bs) { bs = v; best = m; } } return obj(best); }
  end = now() + (lv === 2 ? 700 : 2600); const max = lv === 2 ? id === 'jungle' ? 7 : 4 : 40; let list = all.map(m => [Math.random(), m]), best = list[0][1], depth = 0, score = 0;
  try { for (let d = 1; d <= max; d++) { let a = -MATE, bm = 0; const ord = [];
    for (let i = 0; i < list.length; i++) { const m = list[i][1]; E.make(m); let v = i ? -ab(E, -a - 1, -a, d - 1, 1, true) : -ab(E, -MATE, MATE, d - 1, 1, true); if (i && v > a) v = -ab(E, -MATE, -a, d - 1, 1, true); E.undo(); ord.push([v > a ? 1e6 + v : -i, m]); if (v > a) { a = v; bm = m; best = m; } }
    best = bm; depth = d; score = a; list = ord.sort((x, y) => y[0] - x[0]); if (Math.abs(a) > 29000) break; } }
  catch (e) { if (e !== STOP) throw e; while (E.S.length > base) E.undo(); }
  const o = obj(best); o.info = { depth, score, nodes }; return o; }

/* ── 暗棋：翻棋以剩餘棋子的機率取期望值，不會偷看答案 ── */
const BV = [0, 60, 30, 14, 9, 6, 17, 4], beats = R.banqi.beats, gen = R.banqi.gen;
function bqEval(b, bag, c) {
  const own = [], opp = [], cnt = new Int8Array(16); let hidden = 0, v = 0;
  for (let k = 0; k < 16; k++) { cnt[k] += bag[k]; hidden += bag[k]; }
  for (let q = 0; q < 32; q++) { const p = b[q]; if (p > 0) { cnt[p]++; (p >> 3 === c ? own : opp).push(q); } }
  for (const s of [0, 8]) { const e = s ^ 8, g = s >> 3 === c ? 1 : -1; for (let k = 1; k < 8; k++) if (cnt[s | k]) { let w = BV[k]; if (k === 7 && cnt[e | 1]) w += 4; if (k === 1) w -= cnt[e | 7] * 4; v += g * w * cnt[s | k]; } }
  if (hidden < 10) for (const x of own) for (const y of opp) { const d = Math.abs((x >> 3) - (y >> 3)) + Math.abs((x & 7) - (y & 7)); if (beats(b[x], b[y])) v += (10 - d) * .06; if (beats(b[y], b[x])) v -= (10 - d) * .06; }
  return v; }
function bqAB(b, bag, c, a, z, d, ply, hid) {
  tick(); const caps = d <= 0; let ms = gen(b, c, caps);
  if (caps) { const e = bqEval(b, bag, c); if (e >= z || ply > 24) return e; if (e > a) a = e; }
  else { if (!ms.length && !hid) return -1000 + ply; if (hid) { const v = -bqAB(b, bag, c ^ 1, -z, -a, d - 1, ply + 1, hid); if (v >= z) return v; if (v > a) a = v; } }
  if (ms.length > 1) ms = ms.map(m => [b[to(m)] > 0 ? BV[b[to(m)] & 7] * 10 - BV[b[from(m)] & 7] + 100 : 0, m]).sort((x, y) => y[0] - x[0]).map(x => x[1]);
  for (const m of ms) { const f = from(m), t = to(m), p = b[f], x = b[t]; b[t] = p; b[f] = 0; let v; try { v = -bqAB(b, bag, c ^ 1, -z, -a, d - 1, ply + 1, hid); } finally { b[f] = p; b[t] = x; } if (v > a) a = v; if (a >= z) break; }
  return a; }
function banqi(s, lv) {
  const all = []; s.b.forEach((p, q) => { if (p === -1) all.push(MV(q, q)); }); const flips = all.slice(); if (s.c0 < 0) return obj(pick(flips));
  const c = s.c0 ^ s.t, b = Int8Array.from(s.b), bag = s.bag.slice(), hid = flips.length, mv = gen(b, c); all.push(...mv);
  if (lv === 0 && Math.random() < .5) return obj(pick(all));
  end = now() + [150, 250, 700, 2200][lv]; const max = [1, 1, 4, 30][lv], noise = [14, 5, .4, .05][lv]; let best = pick(all);
  let order = all.map(m => [Math.random(), m]);
  try { for (let d = 1; d <= max; d++) { const r = [];
    for (const [, m] of order) { const f = from(m), t = to(m); let v = 0;
      if (f === t) { for (let k = 1; k < 16; k++) if (bag[k]) { const pr = bag[k] / hid; b[f] = k; bag[k]--; try { v -= pr * bqAB(b, bag, c ^ 1, -1e4, 1e4, Math.min(d - 1, hid > 20 ? 1 : 3), 1, hid - 1); } finally { b[f] = -1; bag[k]++; } } }
      else { const p = b[f], x = b[t]; b[t] = p; b[f] = 0; try { v = -bqAB(b, bag, c ^ 1, -1e4, 1e4, d - 1, 1, hid); if (v > 0 && s.hist.includes(b.join() + (s.t ^ 1))) v *= .5; } finally { b[f] = p; b[t] = x; } }
      r.push([v, m]); }
    r.sort((x, y) => y[0] - x[0]); order = r; let bs = -1e9; for (const [v, m] of r) { const w = v + Math.random() * noise; if (w > bs) { bs = w; best = m; } } if (Math.abs(r[0][0]) > 900) break; } }
  catch (e) { if (e !== STOP) throw e; }
  return obj(best); }

/* ── 跳棋：離目標頂點的距離，加重處罰落後的棋子 ── */
const { TIP, TIPC, APEX, HC, hdist, moves, arrived } = R.halma;
const HD = Int8Array.from({ length: 121 * 121 }, (_, i) => hdist(i / 121 | 0, i % 121));
const HCOST = APEX.map((a, t) => HC.map((_, q) => { const d = hdist(q, a), h = APEX[(t + 3) % 6], dev = Math.abs(hdist(q, a) + hdist(q, h) - 16); const p = HC[q], ax = [0, 1, 2, 0, 1, 2][t], o = [0, 1, 2].filter(i => i !== ax), side = Math.abs(p[o[0]] - p[o[1]]); return d * 4 + d * d * .35 + side * .35 + dev * .5; }));
function hCost(b, s, p) {
  const g = (s.seats[p] + 3) % 6, C = HCOST[g]; let v = 0, inn = 0, out = []; for (let q = 0; q < 121; q++) if (b[q] === p) { v += C[q]; if (TIP[q] === g) inn++; else out.push(q); }
  if ((s.few || inn > 6) && arrived(s, p, b)) return -500;
  { const free = TIPC[g].filter(q => b[q] < 0); for (const q of out) { let m = 99; for (const f of free) m = Math.min(m, HD[q * 121 + f]); v += m * 5; } }
  return v + out.length * 3; }
const topMoves = (b, s, p, n) => { const r = moves(s, p, b).map(m => { b[m.f] = -1; b[m.t] = p; const c = hCost(b, s, p); b[m.t] = -1; b[m.f] = p; return [c, m]; }).sort((x, y) => x[0] - y[0]); return n ? r.slice(0, n) : r; };
function solo(b, s, p, k, w) { const l = topMoves(b, s, p, w); if (!l.length) return hCost(b, s, p); if (k === 1 || l[0][0] < -400) return l[0][0]; let v = 1e9; for (const [c, m] of l) { b[m.f] = -1; b[m.t] = p; v = Math.min(v, solo(b, s, p, k - 1, w) + c * .02); b[m.t] = -1; b[m.f] = p; tick(); } return v; }
function duel(b, s, p, d, a, z) { const l = topMoves(b, s, p, d > 1 ? 10 : 1), o = p ^ 1; if (!l.length) return hCost(b, s, o) - hCost(b, s, p); if (d === 1) return hCost(b, s, o) - l[0][0]; if (l[0][0] < -400) return 400;
  for (const [, m] of l) { b[m.f] = -1; b[m.t] = p; let v; try { tick(); v = -duel(b, s, o, d - 1, -z, -a); } finally { b[m.t] = -1; b[m.f] = p; } if (v > a) a = v; if (a >= z) break; } return a; }
function halma(s, lv) {
  const b = [...s.b], p = s.t, l = topMoves(b, s, p), pv = s.prev[p], back = m => pv && m.f === pv.t && m.t === pv.f ? 8 : 0; if (l[0][0] < -400) return l[0][1];
  const inn = TIPC[(s.seats[p] + 3) % 6].filter(q => b[q] === p).length; // 收尾時一定要多看一步，不然會困在死角繞圈
  if (inn > 4 && lv < 2 && (lv || Math.random() < .6)) lv = 2;
  if (lv === 0) { const good = l.slice(0, Math.max(3, l.length / 2 | 0)); return pick(Math.random() < .6 ? good : l.slice(0, 3))[1]; }
  if (lv === 1) return l.map(([c, m]) => [c + back(m) + Math.random() * 5, m]).sort((x, y) => x[0] - y[0])[0][1];
  end = now() + (lv === 2 ? 700 : 2400); let best = l[0][1], ord = l.slice(0, lv === 2 ? 14 : 22).map(x => [-x[0], x[1]]);
  const two = lv === 3 && s.seats.length === 2, ks = lv === 2 ? [2] : two ? [2, 3, 4, 5, 6] : [2, 3];
  for (const k of ks) { const r = []; try { for (const [, m] of ord) { b[m.f] = -1; b[m.t] = p; let v; try { v = two ? -duel(b, s, p ^ 1, k - 1, -1e9, 1e9) : -solo(b, s, p, k - 1, 12); } finally { b[m.t] = -1; b[m.f] = p; } r.push([v - back(m) + Math.random() * .3, m]); } } catch (e) { if (e !== STOP) throw e; break; } r.sort((x, y) => y[0] - x[0]); ord = r; best = r[0][1]; }
  return best; }

root.AI = { more: {}, think(id, s, lv) { nodes = 0; return AI.more[id] ? AI.more[id](s, lv) : id === 'banqi' ? banqi(s, lv) : id === 'halma' ? halma(s, lv) : engine(id, s, lv); } };
})(typeof self !== 'undefined' ? self : globalThis);
