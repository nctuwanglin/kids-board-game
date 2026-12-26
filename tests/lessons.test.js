/* 每一關都要解得開，小小對戰都要下得完。執行：npm test */
const test = require('node:test'), assert = require('node:assert');
for (const f of ['rules', 'ai', 'go', 'lessons']) require('../' + f + '.js');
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
    for (let k = 0; k < 2; k++) { let s = mini(), n = 0; while (!G.result(s) && n < 400) { if (s.pass > 1) break; s = G.play(s, AI.think(g, G.mask(s), s.t ? 0 : 1)).s; n++; } assert.ok(n > 4 && n < 400, n + ' 步'); }
  });
}

test('吃子圍棋先抓到三顆就結束', () => {
  const s = { ...T.board('go', { e5: 'o', e6: 'x', d5: 'x', f5: 'x' }), cap: 3, pris: [2, 0] };
  assert.deepStrictEqual(Rules.go.result(Rules.go.play(s, { f: T.at('go', 'e4'), t: T.at('go', 'e4') }).s).w, 0);
});
