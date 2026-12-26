/* 給 5、6 歲小朋友的教學關卡。純資料與規則推演，不碰畫面，Node 也能載入測試。
   關卡 = { name, focus?, steps } 或 { name, mini, say }（小小對戰：直接跟電腦下一盤簡化的棋）
   一個步驟：
     say      要唸出來的話（也會顯示成大字）
     set      重新擺棋盤，例如 { e4: 'R' }；沒寫就沿用上一步的棋盤
     find     找出這種棋子（點對就過關）
     stars    走到（或下在）這些格子收集星星
     eat      把這些格子上的對方棋子吃掉
     win      一步獲勝
     flip     翻開幾顆暗棋
     who      只能動這幾顆；沒寫就都可以動
     strict   只接受直接達成目標的走法（小兵不能回頭，走錯會卡住）
     show     用圈圈標出這些格子
     rank     顯示大小順序
     area     顯示圍到的地盤（圍棋）
     pick     一次剛好摘幾顆（葡萄棋）
     leave    摘到只剩幾顆（葡萄棋）
   以上目標都沒有的步驟，按「下一步」繼續。 */
(function (root) {
'use strict';
const R = root.Rules;

/* ── 座標與棋子的寫法：直欄用字母、橫排用數字，左下角是 a1 ── */
const COLS = { chess: 8, xiangqi: 9, jungle: 7, go: 9, morris: 3, reversi: 6 };
const size = g => g === 'go' ? 9 : 6; // 教學用的棋盤大小
const at = (g, s) => {
  if (g === 'halma') { const [x, y] = s.split(',').map(Number); return R.halma.HC.findIndex(c => c[0] === x && c[1] === y); }
  const c = s.charCodeAt(0) - 97, r = +s.slice(1) - 1;
  if (g === 'grape') return R.grape.AT.findIndex(x => x[0] === r && x[1] === c); // 1 是最上面一排
  return g === 'banqi' ? (3 - r) * 8 + c : r * COLS[g] + c;
};
const GLYPH = {}; for (let k = 1; k < 8; k++) for (const s of [0, 8]) GLYPH[R.glyph(s | k)] = s | k;
const CHESS = '.PNBRQK..pnbrqk';
const piece = (g, c) => g === 'chess' ? CHESS.indexOf(c) : g === 'jungle' ? R.jungle.JNAME.indexOf(c[1]) + (c[0] === '-' ? 16 : 0) : g === 'go' || g === 'reversi' || g === 'morris' ? (c === 'x' ? 1 : 2) : g === 'grape' ? 1 : g === 'halma' ? +c : c === '?' ? -1 : GLYPH[c];
const mine = (g, p) => g === 'halma' ? p === 0 : g === 'go' || g === 'reversi' || g === 'morris' ? p === 1 : g === 'grape' ? false : g === 'jungle' ? p > 0 && p < 16 : p > 0 && p < 8;

/* 由簡寫擺出一個輪到小朋友（座位 0）的局面 */
function board(g, set, hid = {}) {
  const G = R[g], { _: left = 0, ...men } = typeof set === 'string' ? {} : set; // 三子棋的 _ 是每人還有幾顆沒放
  if (set === 'all') return G.init({ size: 9, n: 2 });
  const n = { chess: 64, xiangqi: 90, jungle: 63, go: 81, banqi: 32, halma: 121, morris: 9, grape: 15, reversi: 36 }[g], b = Array(n).fill(g === 'halma' ? -1 : 0);
  for (const k in men) b[at(g, k)] = piece(g, men[k]);
  if (g === 'go') return { ...G.init({ size: 9 }), b, hist: [b.join('')] };
  if (g === 'halma') return { ...G.init({ n: 2 }), b };
  if (g === 'morris') return { ...G.init(), b, left: [left, left] };
  if (g === 'grape' || g === 'reversi') return { ...G.init({ size: 6 }), b };
  if (g === 'banqi') { const h = Array(32).fill(0); for (const k in hid) h[at(g, k)] = GLYPH[hid[k]]; return { b, hid: h, t: 0, c0: 0, h: 0, n: 0, hist: [] }; }
  const s = { b, t: 0, h: 0, n: 0, c: 0, e: -1 }; s.hist = new G.E(s).K; return s;
}
/* 教學裡對手不動，走完一步又輪回小朋友 */
const again = s => ({ ...s, t: 0, hist: [], e: -1, pass: 0, done: s.done && [] });

/* ── 一個步驟的進度：純函式，畫面和測試共用 ── */
const goals = (g, st) => ({ stars: (st.stars || []).map(k => at(g, k)), eat: (st.eat || []).map(k => at(g, k)), flip: st.flip || 0, win: !!st.win, pick: st.pick || 0, leave: st.leave || 0 });
const begin = (g, st, s) => ({ g, st, s, ...goals(g, st), who: st.who ? st.who.map(k => at(g, k)) : null });
const isTask = x => !!(x.stars.length || x.eat.length || x.flip || x.win || x.pick || x.leave);
const flat = x => !!(x.g === 'go' || x.g === 'reversi' || x.flip || x.g === 'morris' && x.s.left[0]); // 點一下就完成的走法，不用先選棋子
function allowed(x) { // 小朋友現在能走的步
  const l = R[x.g].legal(x.s).filter(m => m.f >= 0 && (!x.who || x.who.includes(m.f)));
  return x.flip ? l.filter(m => m.f === m.t) : l.filter(m => !m.p || m.p === 5); // 升變一律變皇后
}
function step(x, m) { // 走一步；good 表示這步有進展
  const G = R[x.g], { s, ev } = G.play(x.s, m), gone = ev.caps || ev.flips || (ev.cap === undefined ? [] : [ev.cap]);
  const stars = x.stars.filter(q => q !== m.t), eat = x.eat.filter(q => !gone.includes(q)), flip = x.flip - (ev.flip ? 1 : 0), won = x.win && (G.result(s) || {}).w === 0, pick = x.pick && gone.length !== x.pick ? x.pick : 0, leave = x.leave && s.b.filter(Boolean).length !== x.leave ? x.leave : 0;
  const good = x.pick ? !pick && !eat.length : stars.length < x.stars.length || eat.length < x.eat.length || flip < x.flip || won || pick < x.pick || leave < x.leave, y = { ...x, s: again(s), stars, eat, flip: Math.max(0, flip), win: x.win && !won, pick, leave, who: x.who && x.who.map(q => q === m.f ? m.t : q) };
  return { x: y, ev, good, won, done: !isTask(y) };
}
const strict = x => x.win || x.st.strict || x.pick || x.leave || flat(x) && !x.flip;
function solve(x) { // 找出最快有進展的走法，給小手指示用
  const seen = new Set([x.s.b.join()]); let Q = [[x, null]], n = 0;
  for (let d = 0; d < 4; d++) { const N = [];
    for (const [y, m0] of Q) for (const m of allowed(y)) { const r = step(y, m); if (r.good) return m0 || m; if (strict(x) || ++n > 4000) continue; const k = r.x.s.b.join(); if (!seen.has(k)) { seen.add(k); N.push([r.x, m0 || m]); } }
    Q = N; if (!Q.length) break; }
  return null;
}

/* ───────── 關卡內容 ───────── */
const L = {};
L.xiangqi = [
  { name: '認識棋子', steps: [
    { set: 'all', say: '歡迎來玩象棋！紅色的棋子是你的，黑色的是對手的。' },
    { find: '帥', say: '帥是老大，要好好保護他。點一點「帥」。' },
    { find: '俥', say: '俥跑得最快。它站在最旁邊的角落，點一點「俥」。' },
    { find: '傌', say: '傌會跳來跳去。它站在俥的旁邊，點一點「傌」。' },
    { find: '炮', say: '炮會跳過棋子去吃人。點一點「炮」。' },
    { find: '兵', say: '兵有五個，站在最前面。點一點「兵」。' }] },
  { name: '俥直直走', steps: [
    { set: { a1: '俥' }, stars: ['a6'], say: '俥會走直線，想走多遠都可以。先點俥，再點星星！' },
    { stars: ['g6', 'g2'], say: '也可以往旁邊走。把兩顆星星都收集起來！' },
    { set: { d2: '俥', d8: '卒' }, eat: ['d8'], say: '走到黑棋的位置，就能吃掉它。用俥吃掉黑色的卒！' },
    { set: { b2: '俥', b7: '馬', h7: '包' }, eat: ['b7', 'h7'], say: '這次有兩顆黑棋，一顆一顆吃掉吧！' }] },
  { name: '炮要跳過去', steps: [
    { set: { b3: '炮' }, stars: ['b7', 'f7'], say: '炮走路和俥一樣，走直線。去拿星星吧！' },
    { set: { b3: '炮', b5: '兵', b9: '馬' }, who: ['b3'], eat: ['b9'], strict: true, say: '炮要吃棋子的時候，中間一定要隔一顆棋子。跳過兵，吃掉黑馬！' },
    { set: { e2: '炮', e6: '卒', e9: '象' }, eat: ['e9'], strict: true, say: '隔著對手的棋子也可以跳。跳過卒，吃掉後面的象！' }] },
  { name: '傌會轉彎', steps: [
    { set: { b1: '傌' }, stars: ['c3'], strict: true, say: '傌先直走一格，再斜斜走一格。點傌，看看它能去哪裡！' },
    { stars: ['d5', 'f6'], say: '再跳幾下，把星星都拿到！' },
    { set: { e3: '傌', e4: '兵' }, who: ['e3'], stars: ['g4'], strict: true, say: '傌的正前方被兵擋住，就不能往前跳了。從旁邊繞過去！' },
    { set: { c4: '傌', d6: '卒' }, eat: ['d6'], strict: true, say: '跳到黑棋上面，把它吃掉！' }] },
  { name: '兵、帥、仕、相', steps: [
    { set: { e4: '兵' }, stars: ['e5', 'e6'], strict: true, say: '兵一次走一格，只能往前走。走過河去！' },
    { stars: ['f6'], strict: true, say: '過了河的兵比較厲害，可以往旁邊走囉！' },
    { set: { e1: '帥' }, stars: ['e2', 'f2'], say: '帥一次走一格，不能走出畫叉叉的房子。' },
    { set: { d1: '仕' }, stars: ['e2', 'f3'], say: '仕是保鑣，在房子裡斜斜地走。' },
    { set: { c1: '相' }, stars: ['e3', 'g5'], say: '相一次斜斜走兩格，但是不能過河。' }] },
  { name: '抓住老大', steps: [
    { set: { e10: '將', d1: '帥', a9: '俥', b1: '俥' }, show: ['e10'], say: '黑色的將是對手的老大。讓他沒有地方逃，你就贏了！' },
    { win: true, say: '一個俥已經守住一條路。用另一個俥，走一步抓住將！' },
    { set: { f10: '將', d1: '帥', e2: '俥', a3: '俥' }, win: true, say: '再來一題！走一步，讓將逃不掉。' }] },
  { name: '小小對戰', mini: () => board('xiangqi', { e1: '帥', d1: '仕', f1: '仕', a1: '俥', i1: '俥', b3: '炮', c4: '兵', e4: '兵', g4: '兵', e10: '將', d10: '士', f10: '士', b10: '馬', c7: '卒', e7: '卒', g7: '卒' }), say: '換你跟電腦下棋了！抓住黑色的將就贏。想不到的時候，按「提示」。' }];

L.chess = [
  { name: '認識棋子', steps: [
    { set: 'all', say: '歡迎來玩西洋棋！白色的棋子是你的，黑色的是對手的。' },
    { find: 'K', say: '國王頭上有一個十字架，他最重要。點一點國王。' },
    { find: 'Q', say: '皇后站在國王旁邊，戴著皇冠，她最厲害。點一點皇后。' },
    { find: 'R', say: '城堡像一座高塔，站在最旁邊。點一點城堡。' },
    { find: 'N', say: '騎士長得像一匹馬。點一點騎士。' },
    { find: 'P', say: '士兵小小的，排成一排。點一點士兵。' }] },
  { name: '城堡直直走', steps: [
    { set: { a1: 'R' }, stars: ['a5'], say: '城堡走直線，想走多遠都可以。先點城堡，再點星星！' },
    { stars: ['f5', 'f2'], say: '也可以往旁邊走。把星星都收集起來！' },
    { set: { c2: 'R', c7: 'p', g7: 'n' }, eat: ['c7', 'g7'], say: '走到黑棋的位置，就能吃掉它。把兩顆都吃掉！' }] },
  { name: '主教和皇后', steps: [
    { set: { c1: 'B' }, stars: ['g5', 'e7'], say: '主教走斜線，想走多遠都可以。去拿星星！' },
    { set: { d1: 'Q' }, stars: ['d6', 'g3'], say: '皇后最厲害，直線和斜線都可以走！' },
    { set: { b2: 'Q', b6: 'r', f6: 'n' }, eat: ['b6', 'f6'], say: '用皇后把兩顆黑棋吃掉！' }] },
  { name: '騎士會跳', steps: [
    { set: { b1: 'N' }, stars: ['c3'], strict: true, say: '騎士先直走兩格，再轉彎走一格。點騎士，看看能去哪裡！' },
    { stars: ['e4', 'f6'], say: '再跳幾下，把星星都拿到！' },
    { set: { d3: 'N', c3: 'P', d4: 'P', e3: 'P', e5: 'p' }, who: ['d3'], eat: ['e5'], strict: true, say: '騎士可以跳過別的棋子。跳過去吃掉黑色的士兵！' }] },
  { name: '小士兵', steps: [
    { set: { d2: 'P' }, stars: ['d4'], strict: true, say: '士兵只能往前走。第一次出門可以走兩格！' },
    { stars: ['d5'], strict: true, say: '之後一次只能走一格。' },
    { set: { d4: 'P', e5: 'p' }, eat: ['e5'], strict: true, say: '士兵要吃棋子的時候，是往斜前方吃。吃掉它！' },
    { set: { g7: 'P' }, stars: ['g8'], strict: true, say: '士兵走到最後一排，會變成皇后！快走過去。' }] },
  { name: '抓住國王', steps: [
    { set: { e2: 'K' }, stars: ['e3', 'f4'], say: '國王往哪邊都可以走，但是一次只走一格。' },
    { set: { g1: 'K', a1: 'R', g8: 'k', f7: 'p', g7: 'p', h7: 'p' }, show: ['g8'], say: '讓黑色的國王沒有地方逃，你就贏了！' },
    { win: true, say: '黑色國王被自己的士兵擋住了。用城堡，走一步抓住他！' },
    { set: { f6: 'K', b7: 'Q', g8: 'k' }, win: true, say: '再來一題！把皇后走到國王的正前方，國王就逃不掉了。' }] },
  { name: '小小對戰', mini: () => board('chess', { e1: 'K', d1: 'Q', a1: 'R', h1: 'R', a2: 'P', c2: 'P', d2: 'P', e2: 'P', f2: 'P', h2: 'P', e8: 'k', b8: 'n', g8: 'n', a7: 'p', c7: 'p', d7: 'p', e7: 'p', f7: 'p', h7: 'p' }), say: '換你跟電腦下棋了！抓住黑色的國王就贏。想不到的時候，按「提示」。' }];

const JRANK = ['象', '獅', '虎', '豹', '狼', '狗', '貓', '鼠'];
L.jungle = [
  { name: '認識動物', steps: [
    { set: 'all', say: '歡迎來到動物森林！紅色底座的動物是你的，藍色的是對手的。' },
    { find: '+象', say: '大象有長長的鼻子，力氣最大。點一點你的大象。' },
    { find: '+獅', say: '獅子有一圈毛茸茸的鬃毛。點一點你的獅子。' },
    { find: '+虎', say: '老虎身上有條紋。點一點你的老虎。' },
    { find: '+鼠', say: '老鼠最小，耳朵圓圓的。點一點你的老鼠。' }] },
  { name: '一次走一格', steps: [
    { set: { a2: '+貓' }, stars: ['a3', 'b3'], say: '動物一次走一格，可以走前、後、左、右。帶小貓去拿星星！' },
    { set: { a4: '+貓' }, stars: ['a5', 'a7'], say: '小貓怕水，不能走進河裡。沿著河邊走過去！' }] },
  { name: '大的吃小的', steps: [
    { set: { d3: '+獅', d4: '-狼' }, rank: JRANK, eat: ['d4'], strict: true, say: '大的動物可以吃小的動物。用獅子吃掉狼！' },
    { set: { c3: '+狗', b3: '-貓', d3: '-虎' }, rank: JRANK, eat: ['b3'], strict: true, say: '小狗旁邊有貓和老虎。小狗吃得到誰呢？' },
    { set: { a4: '+鼠', a5: '-象' }, rank: JRANK, eat: ['a5'], strict: true, say: '告訴你一個祕密，小老鼠可以吃大象！試試看。' }] },
  { name: '過河', steps: [
    { set: { b3: '+鼠' }, stars: ['b4', 'b5'], say: '只有老鼠會游泳。帶老鼠跳進河裡！' },
    { set: { b3: '+獅' }, stars: ['b7'], strict: true, say: '獅子和老虎可以一下子跳過河。跳過去拿星星！' },
    { set: { d5: '+虎' }, stars: ['g5'], strict: true, say: '往旁邊也可以跳。老虎，跳！' }] },
  { name: '陷阱和獸穴', steps: [
    { set: { b1: '+貓', c1: '-象' }, eat: ['c1'], strict: true, say: '大象踩到你的陷阱，就沒有力氣了。連小貓都能吃掉牠！' },
    { set: { d7: '+豹' }, show: ['d9'], say: '這裡是對手的家，叫做獸穴。只要走進去，你就贏了！' },
    { stars: ['d8', 'd9'], say: '帶花豹走進對手的家！' }] },
  { name: '小小對戰', mini: () => board('jungle', { a1: '+獅', g1: '+虎', a3: '+象', g3: '+鼠', c3: '+豹', e3: '+狼', g9: '-獅', e7: '-狗', c7: '-狼', a7: '-貓' }), say: '換你跟電腦玩了！走進藍色的獸穴，或把藍色動物吃光就贏。' }];

const BRANK = ['帥', '仕', '相', '俥', '傌', '炮', '兵'];
L.banqi = [
  { name: '翻開棋子', focus: ['c1', 'f4'], steps: [
    { set: { c4: '?', d4: '?', e4: '?', f4: '?', c3: '?', d3: '?', e3: '?', f3: '?' }, hid: { c4: '俥', d4: '馬', e4: '兵', f4: '卒', c3: '相', d3: '包', e3: '士', f3: '傌' }, flip: 1, say: '暗棋的棋子都躲起來了。點一顆，把它翻開！' },
    { flip: 2, say: '再翻開兩顆看看！' },
    { say: '一開始翻到什麼顏色，你就是什麼顏色。翻到紅色，紅色棋子就都是你的！' }] },
  { name: '大的吃小的', focus: ['c1', 'f4'], steps: [
    { set: { c2: '俥' }, stars: ['d2', 'd3'], say: '翻開的棋子，一次可以走一格。帶俥去拿星星！' },
    { set: { d2: '俥', d3: '馬' }, rank: BRANK, eat: ['d3'], strict: true, say: '大的可以吃小的，左邊的比較大。俥比馬大，吃掉它！' },
    { set: { d2: '傌', d3: '象', e2: '包' }, rank: BRANK, eat: ['e2'], strict: true, say: '傌的旁邊有象和包。看看大小順序，傌吃得到誰呢？' }] },
  { name: '兵抓老大', focus: ['c1', 'f4'], steps: [
    { set: { d2: '帥', d3: '士' }, rank: BRANK, eat: ['d3'], strict: true, say: '帥最大，幾乎什麼都能吃。吃掉黑色的士！' },
    { set: { d2: '兵', d3: '將' }, rank: BRANK, eat: ['d3'], strict: true, say: '可是老大最怕小兵！用最小的兵，吃掉最大的將！' }] },
  { name: '炮跳過去', focus: ['b1', 'g4'], steps: [
    { set: { c2: '炮', d2: '兵', e2: '將' }, who: ['c2'], eat: ['e2'], strict: true, say: '炮要隔著一顆棋子，跳過去吃，什麼都吃得到！跳過兵，吃掉將。' },
    { set: { c3: '炮', e3: '?', f3: '車' }, hid: { e3: '卒' }, who: ['c3'], eat: ['f3'], strict: true, say: '隔著沒翻開的棋子也可以跳。試試看！' }] },
  { name: '小小對戰', mini: () => { const s = R.banqi.init(), a = [1, 2, 3, 4, 5, 6, 7, 7, 9, 10, 11, 12, 13, 14, 15, 15]; for (let i = 15; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } s.b = s.b.map((_, q) => q % 8 > 1 && q % 8 < 6 ? -1 : 0); s.hid = s.b.map(p => p ? a.pop() : 0); return s; }, say: '換你跟電腦玩了！先翻一顆，看看你是什麼顏色。把對手吃光就贏。' }];

L.halma = [
  { name: '走一步', focus: ['3,-1', '-1,0', '0,2', '0,-2'], steps: [
    { set: { '2,-1': '0' }, stars: ['1,0'], strict: true, say: '紅色彈珠是你的。它可以走到旁邊的洞。先點彈珠，再點星星！' },
    { stars: ['0,0', '0,1'], say: '繼續走，把星星都拿到！' }] },
  { name: '跳一下', focus: ['3,-1', '-1,0', '0,2', '0,-2'], steps: [
    { set: { '2,-1': '0', '1,0': '0' }, who: ['2,-1'], stars: ['0,1'], strict: true, say: '旁邊有彈珠的時候，可以跳過它！跳到星星那裡。' },
    { set: { '2,-1': '0', '1,-1': '1' }, stars: ['0,-1'], strict: true, say: '對手的彈珠也可以跳過去。跳！' }] },
  { name: '連續跳', focus: ['4,-2', '-2,2', '1,2', '1,-3'], steps: [
    { set: { '4,-2': '0', '3,-1': '1', '1,0': '1' }, stars: ['0,0'], strict: true, say: '跳完還能再跳，就可以一直跳下去！一口氣跳到星星。' },
    { set: { '4,-2': '0', '3,-1': '1', '1,0': '0', '-1,1': '1' }, who: ['4,-2'], stars: ['-2,2'], strict: true, say: '這次要連跳三下。直接點最遠的星星！' }] },
  { name: '搬到對面', focus: ['-3,0', '-3,3', '-8,4'], steps: [
    { set: { '-4,1': '0', '-4,2': '0', '-4,3': '0' }, show: ['-5,1', '-5,2', '-5,3', '-5,4'], say: '對面的三角形，是彈珠的新家。全部搬進去就贏了！' },
    { stars: ['-5,1', '-5,2', '-5,3'], say: '把三顆彈珠搬進新家！' }] },
  { name: '小小對戰', mini: () => { const s = board('halma', { '3,-1': '0', '3,-2': '0', '4,-2': '0', '-3,1': '1', '-3,2': '1', '-4,2': '1' }); s.few = 3; return s; }, say: '換你跟電腦比賽了！先把三顆彈珠都搬進對面的三角形就贏。' }];

L.go = [
  { name: '放棋子', focus: ['c3', 'g7'], steps: [
    { set: {}, stars: ['e5'], say: '你是黑棋。圍棋要放在線和線交叉的地方。點一點星星！' },
    { stars: ['d4', 'f6', 'f4'], say: '再放三顆，把星星都拿到！' }] },
  { name: '抓住白棋', focus: ['c3', 'g7'], steps: [
    { set: { e5: 'o' }, show: ['e6', 'e4', 'd5', 'f5'], say: '這顆白棋的上下左右，有四個出口。' },
    { stars: ['e6', 'e4', 'd5', 'f5'], say: '把四個出口都堵住，白棋就被抓走了！' },
    { set: { e5: 'o', e6: 'x', d5: 'x', f5: 'x' }, eat: ['e5'], say: '白棋只剩一個出口。找到它，把白棋抓走！' }] },
  { name: '角落和邊邊', focus: ['a1', 'e5'], steps: [
    { set: { a1: 'o', a2: 'x' }, eat: ['a1'], say: '角落的棋子出口比較少。白棋只剩一個出口了，在哪裡？' },
    { set: { c1: 'o', b1: 'x', d1: 'x' }, eat: ['c1'], say: '邊邊的棋子有三個出口。找出最後一個！' },
    { set: { c3: 'o', d3: 'o', b3: 'x', c4: 'x', d4: 'x', c2: 'x', e3: 'x' }, eat: ['c3', 'd3'], say: '連在一起的白棋是好朋友，會一起被抓走。找到最後的出口！' }] },
  { name: '快逃跑', focus: ['c2', 'g7'], steps: [
    { set: { e5: 'x', d5: 'o', f5: 'o', e6: 'o' }, stars: ['e4'], say: '糟糕！你的黑棋只剩一個出口。放在星星那裡，讓它逃出去！' },
    { show: ['d4', 'f4', 'e3'], say: '你看，現在變成三個出口，安全了！' }] },
  { name: '圍一個家', focus: ['a1', 'f6'], steps: [
    { set: { a3: 'x', c3: 'x', c2: 'x', e5: 'o', f3: 'o' }, stars: ['b3', 'c1'], say: '用黑棋圍成一道牆，裡面就是你的家。把牆補好！' },
    { area: true, say: '有小方塊的地方，都是你的家。家比較大的人就贏！' }] },
  { name: '小小對戰', mini: () => ({ ...R.go.init({ size: 9 }), cap: 3 }), say: '換你跟電腦玩了！先抓到三顆白棋就贏。' }];

L.morris = [
  { name: '放圈圈', steps: [
    { set: { _: 3 }, stars: ['b2'], say: '你是紅色的圈圈。點一點星星，把圈圈放上去！' },
    { stars: ['a1', 'c3'], say: '再放兩顆。三顆連成一條線，就贏了！' }] },
  { name: '連成一條線', steps: [
    { set: { a1: 'x', b1: 'x', a3: 'o', c2: 'o', _: 1 }, win: true, say: '已經有兩顆圈圈了。第三顆要放哪裡，才會連成一條線呢？' },
    { set: { b1: 'x', b2: 'x', a1: 'o', c3: 'o', _: 1 }, win: true, say: '直直的也可以。找找看！' },
    { set: { a3: 'x', b2: 'x', b1: 'o', c3: 'o', _: 1 }, win: true, say: '斜斜的也可以喔！' }] },
  { name: '擋住三角形', steps: [
    { set: { a1: 'o', b1: 'o', b2: 'x', _: 2 }, stars: ['c1'], say: '糟糕！藍色三角形快要連起來了。放在星星那裡，擋住它！' },
    { set: { c1: 'o', c3: 'o', a2: 'x', _: 2 }, stars: ['c2'], say: '又來了！中間那格不能讓給它，快擋住！' }] },
  { name: '走一步', steps: [
    { set: { b2: 'x' }, stars: ['b3', 'c3'], say: '三顆都放完以後，就換成用走的。先點圈圈，再沿著線走到星星！' },
    { set: { a2: 'x', b2: 'x', c1: 'x', a1: 'o', b3: 'o', c3: 'o' }, win: true, say: '走動一顆圈圈，連成一條線！' },
    { set: { a1: 'x', b2: 'x', b3: 'x', a3: 'o', c2: 'o', b1: 'o' }, win: true, say: '這次是斜斜的線。哪一顆要走呢？' }] },
  { name: '小小對戰', mini: () => R.morris.init(), say: '換我跟你玩了！先放三顆圈圈，連成一條線就贏。' }];

L.grape = [
  { name: '摘葡萄', steps: [
    { set: 'all', say: '好大一串葡萄！我們輪流摘，一次可以摘一顆、兩顆或三顆。' },
    { pick: 1, say: '先摘一顆。點一顆葡萄，再點它一下！' },
    { pick: 2, say: '再摘兩顆。點一顆，再點隔壁那一顆！' },
    { pick: 3, say: '這次摘三顆。點一顆，再點同一排的第三顆！' }] },
  { name: '排成一直線', steps: [
    { set: { b2: 'x', c2: 'x', d2: 'x', b3: 'x' }, eat: ['b2', 'c2', 'd2'], pick: 3, say: '上面三顆排成一直線。從第一顆點到第三顆，一次摘光！' },
    { set: { b1: 'x', b2: 'x', b3: 'x', d1: 'x' }, eat: ['b1', 'b2', 'b3'], pick: 3, say: '斜斜的一排也可以。把斜斜的三顆摘下來！' },
    { set: { b2: 'x', d2: 'x' }, pick: 1, say: '中間空空的，就不能一起摘。這次只能摘一顆！' }] },
  { name: '最後一顆', steps: [
    { set: { b3: 'x' }, show: ['b3'], say: '小心！誰摘到最後一顆葡萄，誰就輸了。' },
    { set: { b2: 'x', c2: 'x' }, leave: 1, say: '剩下兩顆，輪到你。留一顆給對手！' },
    { set: { b2: 'x', c2: 'x', d2: 'x' }, leave: 1, say: '剩下三顆。要摘幾顆，才會只留一顆呢？' },
    { set: { a1: 'x', b1: 'x', c1: 'x', d1: 'x' }, leave: 1, say: '剩下四顆，也要留一顆給對手。想想看！' }] },
  { name: '小小對戰', mini: () => board('grape', { b1: 'x', c1: 'x', d1: 'x', b2: 'x', c2: 'x', b3: 'x' }), say: '換我跟你玩了！輪流摘葡萄，記得，不要摘到最後一顆喔。' }];

L.reversi = [
  { name: '夾住就翻', steps: [
    { set: { c3: 'x', d3: 'o' }, stars: ['e3'], say: '你是黑棋。用兩顆黑棋把白棋夾在中間，放在星星那裡！' },
    { show: ['d3'], say: '你看！白棋翻過來，變成黑棋了！' },
    { set: { b3: 'x', c3: 'o', d3: 'o', e3: 'o' }, stars: ['f3'], say: '中間有好多顆白棋也可以，全部都會翻過來！' }] },
  { name: '上下和斜斜', steps: [
    { set: { c2: 'x', c3: 'o' }, eat: ['c3'], say: '上下也可以夾。黃色的點，就是可以放的地方！' },
    { set: { b2: 'x', c3: 'o', d4: 'o' }, eat: ['c3', 'd4'], say: '斜斜的也可以夾。把兩顆白棋都翻過來！' }] },
  { name: '一次翻兩邊', steps: [
    { set: { b3: 'x', c3: 'o', d1: 'x', d2: 'o' }, stars: ['d3'], say: '放在這裡，兩邊的白棋會一起翻喔。試試看！' },
    { set: { b4: 'x', c4: 'o', d2: 'x', d3: 'o', f4: 'x', e4: 'o' }, eat: ['c4', 'd3', 'e4'], say: '這次一口氣翻三顆！要放在哪裡呢？' }] },
  { name: '角落最棒', steps: [
    { set: { b1: 'o', c1: 'x' }, stars: ['a1'], say: '角落的棋子，永遠不會被翻走。快去佔角落！' },
    { set: { f4: 'x', f5: 'o', c3: 'x', c2: 'o' }, eat: ['f5'], say: '有兩個地方可以放，哪一個是角落呢？' }] },
  { name: '小小對戰', mini: () => R.reversi.init({ size: 4 }), say: '換我跟你玩了！最後黑棋比較多，你就贏。' }];

root.Lessons = { list: L, size, flat, at, piece, mine, board, begin, isTask, allowed, step, strict, solve };
})(typeof self !== 'undefined' ? self : globalThis);
