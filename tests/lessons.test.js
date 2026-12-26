/* 每一關都要解得開，小小對戰都要下得完。執行：npm test */
const test = require('node:test'), assert = require('node:assert');
for (const f of ['rules', 'ai', 'go', 'kidgames', 'lessons']) require('../' + f + '.js');
const { Lessons: T, Rules, AI } = globalThis;

for (const [g, list] of Object.entries(T.list)) {
  for (const [i, l] of list.entries()) {
    if (l.mini) continue;
    test(`${g} 第 ${i + 1} 關「${l.name}」每一步都解得開`, () => {
      let s = null;
      for (const st of l.steps) {
        if (st.set) s = T.board(g, st.set, st.hid);
        assert.ok(s, '第一步要先擺棋盤');
        for (const k of [...(st.stars || []), ...(st.eat || []), ...(st.show || []), ...(st.who || []), ...(l.focus || [])]) assert.ok(T.at(g, k) >= 0 && T.at(g, k) < s.b.length, '座標 ' + k);
        for (const k of st.eat || []) { const p = s.b[T.at(g, k)]; assert.ok(p > 0 && !T.mine(g, p), k + ' 應該是對方的棋子'); }
        if (st.find) { const p = T.piece(g, st.find); assert.ok(T.mine(g, p) && s.b.includes(p), '盤面上要有 ' + st.find); }
        let x = T.begin(g, st, s), n = 0;
        while (T.isTask(x)) { const m = T.solve(x); assert.ok(m, `解不開：${st.say}`); x = T.step(x, m).x; assert.ok(++n < 15, '走太多步'); }
        s = x.s;
      }
    });
  }
  test(`${g} 小小對戰下得完`, () => {
    const G = Rules[g], mini = list.find(l => l.mini).mini;
    for (let k = 0; k < 2; k++) { let s = mini(), n = 0; while (!G.result(s) && n < 400) { if (s.pass > 1) break; s = G.play(s, AI.think(g, G.mask(s), s.t ? 0 : 1)).s; n++; } assert.ok(n > 2 && n < 400, n + ' 步'); }
  });
}

test('吃子圍棋先抓到三顆就結束', () => {
  const s = { ...T.board('go', { e5: 'o', e6: 'x', d5: 'x', f5: 'x' }), cap: 3, pris: [2, 0] };
  assert.deepStrictEqual(Rules.go.result(Rules.go.play(s, { f: T.at('go', 'e4'), t: T.at('go', 'e4') }).s).w, 0);
});

/* ── 三子棋、葡萄棋、黑白棋的規則 ── */
const run = (G, s, ...l) => l.reduce((x, [f, t = f]) => G.play(x, { f, t }).s, s);
test('三子棋：三顆放完才能走，連成一線就贏', () => {
  const G = Rules.morris, s = run(G, G.init(), [0], [3], [1], [4], [8], [6]);
  assert.strictEqual(G.result(s), null);
  assert.ok(G.legal(s).every(m => m.f !== m.t && s.b[m.f] === 1 && !s.b[m.t] && G.NEXT[m.f].includes(m.t)));
  assert.strictEqual(G.result(run(G, G.init(), [0], [3], [1], [4], [2])).w, 0);
});
test('葡萄棋：只能摘連成直線的一到三顆，摘最後一顆的人輸', () => {
  const G = Rules.grape, s = G.init(), n = m => G.run(m.f, m.t).length;
  assert.ok(G.legal(s).every(m => n(m) >= 1 && n(m) <= 3));
  assert.ok(!G.legal(run(G, s, [1])).some(m => m.f === 0 && m.t === 2), '中間有空格不能一起摘');
  const last = { b: s.b.map((_, q) => +(q === 7)), t: 0, n: 0 };
  assert.strictEqual(G.result(run(G, last, [7])).w, 1);
});
test('黑白棋：三種大小都能夾、能跳過、數子正確', () => {
  const G = Rules.reversi;
  for (const size of [4, 6, 8]) { const s = G.init({ size }); assert.strictEqual(G.legal(s).length, 4); const { ev } = G.play(s, G.legal(s)[0]); assert.strictEqual(ev.flips.length, 1); }
  const b = Array(16).fill(0); b[0] = 1; b[1] = 2; b[8] = 1; b[9] = 2; b[10] = 1; // 白棋沒地方下，黑棋連下
  const o = G.play({ size: 4, b, t: 0, n: 0 }, { f: 2, t: 2 }); assert.deepStrictEqual(o.ev.flips, [1]); assert.strictEqual(o.s.t, o.ev.skip ? 0 : 1);
});
test('三種新棋：高手很少輸給小小孩，每一步都合法', () => {
  for (const g of ['morris', 'grape', 'reversi']) { const G = Rules[g]; let win = 0;
    for (let k = 0; k < 10; k++) { let s = G.init({ size: 4 }); while (!G.result(s)) { const m = AI.think(g, s, s.t === k % 2 ? 3 : 0); assert.ok(G.legal(s).some(x => x.f === m.f && x.t === m.t)); s = G.play(s, m).s; } win += G.result(s).w === k % 2; }
    assert.ok(win >= 7, g + ' 高手只贏 ' + win); }
});
