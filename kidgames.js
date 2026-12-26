/* 三種給小小孩的棋：三子棋、葡萄棋、黑白棋。規則與電腦棋手，介面和 rules.js 相同。
   落子類的步是 { f: q, t: q }；葡萄棋的步是一條線的頭尾 { f, t }，頭尾相同就是摘一顆。 */
(function (root) {
'use strict';
const { Rules, AI } = root, pick = a => a[Math.random() * a.length | 0], base = { inCheck: () => -1, mask: s => s, players: () => 2 };
const spot = (n, q) => 'ABCDEFGH'[q % n] + ((q / n | 0) + 1);

/* ── 三子棋：每人三顆，放完後沿線移動；左下角 0 … 右上角 8 ── */
const WIN3 = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const NEXT = Array.from({ length: 9 }, (_, q) => q === 4 ? [0, 1, 2, 3, 5, 6, 7, 8] : [4, ...[1, 3, 5, 7, 0, 2, 6, 8].filter(x => Math.abs(x % 3 - q % 3) + Math.abs((x / 3 | 0) - (q / 3 | 0)) === 1)]);
const line3 = (b, c) => WIN3.find(l => l.every(q => b[q] === c));
const morris = { ...base, id: 'morris', NEXT, line: line3, owner: p => p - 1,
  init: () => ({ b: Array(9).fill(0), t: 0, n: 0, left: [3, 3], hist: [] }),
  legal(s) { const o = []; if (s.left[s.t]) { s.b.forEach((p, q) => { if (!p) o.push({ f: q, t: q }); }); return o; } s.b.forEach((p, q) => { if (p === s.t + 1) for (const x of NEXT[q]) if (!s.b[x]) o.push({ f: q, t: x }); }); return o; },
  play(s, m) { const b = [...s.b], left = [...s.left], ev = { f: m.f, t: m.t }; if (m.f === m.t) { b[m.t] = ev.put = s.t + 1; left[s.t]--; } else { b[m.f] = 0; b[m.t] = s.t + 1; } const x = { b, t: s.t ^ 1, n: s.n + 1, left }; x.hist = [...s.hist, b.join('') + x.t]; return { s: x, ev }; },
  result(s) { for (const w of [0, 1]) if (line3(s.b, w + 1)) return { w, why: '三顆連成一條線' }; if (!this.legal(s).length) return { w: s.t ^ 1, why: '對方動不了' }; const k = s.hist[s.hist.length - 1]; if (s.n >= 100 || !s.left[0] && !s.left[1] && s.hist.filter(x => x === k).length > 2) return { w: -1, why: '一直走一樣的步' }; return null; },
  note: (s, m) => m.f === m.t ? '放 ' + spot(3, m.t) : spot(3, m.f) + ' 走到 ' + spot(3, m.t) };
function morrisV(s, d, a, z) { const r = morris.result(s); if (r) return r.w < 0 ? 0 : -(50 + d); if (!d) return s.b[4] === s.t + 1 ? 1 : s.b[4] ? -1 : 0; for (const m of morris.legal(s)) { const v = -morrisV(morris.play(s, m).s, d - 1, -z, -a); if (v > a) a = v; if (a >= z) break; } return a; }
AI.more.morris = (s, lv) => { const l = morris.legal(s); if (!lv && Math.random() < .65) return pick(l); const d = [0, 1, 3, 5][lv]; return l.map(m => [-morrisV(morris.play(s, m).s, d, -99, 99) + Math.random() * .4, m]).sort((x, y) => y[0] - x[0])[0][1]; };

/* ── 葡萄棋：15 顆排成倒三角形，一次摘相連成直線的一到三顆，摘到最後一顆的人輸 ── */
const GR = []; for (let r = 0; r < 5; r++) for (let c = 0; c < 5 - r; c++) GR.push([r, c]);
const gi = (r, c) => GR.findIndex(x => x[0] === r && x[1] === c), RUN = [];
GR.forEach(([r, c], q) => { RUN.push([q]); for (const [a, b] of [[0, 1], [1, 0], [1, -1]]) { const l = [q]; for (let k = 1; k < 3; k++) { const x = gi(r + a * k, c + b * k); if (x < 0) break; l.push(x); RUN.push([...l]); } } });
const run = (f, t) => RUN.find(l => l[0] === f && l[l.length - 1] === t || l[0] === t && l[l.length - 1] === f), bits = b => b.reduce((a, p, q) => p ? a | 1 << q : a, 0);
const RB = RUN.map(l => l.reduce((a, q) => a | 1 << q, 0)); let table;
const wins = k => { if (!table) { table = new Uint8Array(1 << 15); table[0] = 1; for (let i = 1; i < 1 << 15; i++) for (const r of RB) if ((i & r) === r && !table[i ^ r]) { table[i] = 1; break; } } return table[k]; }; // 輪到的人能不能贏；沒有葡萄代表對方摘了最後一顆
const grape = { ...base, id: 'grape', AT: GR, run, owner: () => -1,
  init: () => ({ b: Array(15).fill(1), t: 0, n: 0 }),
  legal(s) { const o = []; for (const l of RUN) if (l.every(q => s.b[q])) { const f = l[0], t = l[l.length - 1]; o.push({ f, t }); if (f !== t) o.push({ f: t, t: f }); } return o; },
  play(s, m) { const l = run(m.f, m.t), b = s.b.map((p, q) => l.includes(q) ? 0 : p); return { s: { b, t: s.t ^ 1, n: s.n + 1 }, ev: { f: m.f, t: m.t, caps: l } }; },
  result: s => s.b.some(Boolean) ? null : { w: s.t, why: '對方摘到最後一顆' },
  note: (s, m) => '摘 ' + run(m.f, m.t).length + ' 顆' };
AI.more.grape = (s, lv) => { const l = grape.legal(s); if (Math.random() < [.85, .5, .12, 0][lv]) return pick(l); const g = l.filter(m => !wins(bits(grape.play(s, m).s.b))); return pick(g.length ? g : l); };

/* ── 黑白棋：4、6、8 路；1 黑 2 白，左下角 0 ── */
const D8 = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
function flips(b, n, q, c) { if (b[q]) return []; const o = [], r = q / n | 0, f = q % n; for (const [dr, df] of D8) { const l = []; let y = r + dr, x = f + df; while (y >= 0 && y < n && x >= 0 && x < n && b[y * n + x] === 3 - c) { l.push(y * n + x); y += dr; x += df; } if (l.length && y >= 0 && y < n && x >= 0 && x < n && b[y * n + x] === c) o.push(...l); } return o; }
const spots = (b, n, c) => { const o = []; for (let q = 0; q < n * n; q++) if (flips(b, n, q, c).length) o.push(q); return o; };
const reversi = { ...base, id: 'reversi', owner: p => p - 1,
  init(cfg) { const n = cfg && [4, 6, 8].includes(cfg.size) ? cfg.size : 6, b = Array(n * n).fill(0), h = n / 2; b[(h - 1) * n + h - 1] = b[h * n + h] = 1; b[(h - 1) * n + h] = b[h * n + h - 1] = 2; return { size: n, b, t: 0, n: 0 }; },
  legal: s => spots(s.b, s.size, s.t + 1).map(q => ({ f: q, t: q })),
  play(s, m) { const c = s.t + 1, l = flips(s.b, s.size, m.t, c), b = [...s.b]; b[m.t] = c; l.forEach(q => { b[q] = c; }); let t = s.t ^ 1; const skip = !spots(b, s.size, t + 1).length && spots(b, s.size, c).length > 0; if (skip) t = s.t; return { s: { size: s.size, b, t, n: s.n + 1 }, ev: { f: m.t, t: m.t, put: c, flips: l, skip } }; },
  result(s) { if (spots(s.b, s.size, 1).length || spots(s.b, s.size, 2).length) return null; const k = s.b.filter(p => p === 1).length, w = s.b.filter(p => p === 2).length; return { w: k === w ? -1 : k > w ? 0 : 1, why: `黑棋 ${k} 顆，白棋 ${w} 顆` }; },
  note: (s, m) => spot(s.size, m.t) + ' 翻 ' + flips(s.b, s.size, m.t, s.t + 1).length };
function weigh(b, n, c) { let v = 0; for (let q = 0; q < n * n; q++) { if (!b[q]) continue; const r = Math.min(q / n | 0, n - 1 - (q / n | 0)), f = Math.min(q % n, n - 1 - q % n), w = r + f === 0 ? 25 : r === 1 && f === 1 && n > 4 ? -8 : r + f === 1 ? -4 : r === 0 || f === 0 ? 4 : 1; v += b[q] === c ? w : -w; } return v + 2 * (spots(b, n, c).length - spots(b, n, 3 - c).length); }
function deep(s, me, d, a, z) { const r = reversi.result(s); if (r) { const k = s.b.reduce((x, p) => x + (p === me + 1 ? 1 : p ? -1 : 0), 0); return k * 100; } if (!d) return weigh(s.b, s.size, me + 1); const mx = s.t === me; for (const m of reversi.legal(s)) { const v = deep(reversi.play(s, m).s, me, d - 1, a, z); if (mx) a = Math.max(a, v); else z = Math.min(z, v); if (a >= z) break; } return mx ? a : z; }
AI.more.reversi = (s, lv) => { const l = reversi.legal(s); if (!lv && Math.random() < .7) return pick(l); const left = s.b.filter(p => !p).length, d = [0, 1, 3, left < 9 ? 9 : 4][lv]; return l.map(m => [deep(reversi.play(s, m).s, s.t, d, -1e9, 1e9) + Math.random() * [6, 6, 1, .1][lv], m]).sort((x, y) => y[0] - x[0])[0][1]; };

Object.assign(Rules, { morris, grape, reversi });
})(typeof self !== 'undefined' ? self : globalThis);
