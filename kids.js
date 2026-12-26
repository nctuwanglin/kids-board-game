/* 森林模式：給小小孩的首頁、動物嚮導、貼紙樹屋、家長專區。
   棋怎麼下在 app.js，教學在 teach.js；這裡只管「小朋友看到和聽到什麼」。 */
(function () {
'use strict';
const $ = id => document.getElementById(id), B = document.body, KEY = 'table3d.kid', any = a => a[Math.random() * a.length | 0];
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

/* ── 九個小世界，從簡單排到難 ── */
const WORLD = {
  morris: { place: '三子花園', who: '花花兔', how: '你是紅圈圈。先放三顆，連成一條線就贏！' },
  grape: { place: '葡萄小園', who: '葡萄兔', how: '我們輪流摘葡萄。摘到最後一顆的人就輸了！' },
  reversi: { place: '黑白竹谷', who: '熊貓', how: '你是黑棋。放在黃點上，把白棋夾起來！' },
  jungle: { place: '勇者草原', who: '獅子', how: '你是紅色的動物。走進藍色的獸穴就贏！' },
  halma: { place: '彩虹池塘', who: '青蛙', how: '把你的彈珠，全部搬到對面的家！' },
  banqi: { place: '躲貓貓小屋', who: '貓咪', how: '棋子都躲起來了。點一顆，把它翻開！' },
  xiangqi: { place: '將軍竹林', who: '大象', how: '你是紅色的棋子。抓住黑色的將就贏！' },
  chess: { place: '城堡山谷', who: '貓頭鷹', how: '你是白色的棋子。抓住黑色國王就贏！' },
  go: { place: '小狗圍欄', who: '小狗', how: '你是黑棋。圍出比較大的家就贏！' } };
const ORDER = Object.keys(WORLD);

/* ── 貼紙：順序和 art/stickers.webp 的格子一樣，[名字, 哪種棋優先給] ── */
const STICK = [['小老鼠', 'jungle'], ['小貓', 'banqi'], ['小狗', 'go'], ['大野狼', 'jungle'], ['花豹', 'jungle'], ['老虎', 'jungle'], ['獅子', 'jungle'], ['大象', 'jungle'],
  ['士兵', 'chess'], ['城堡', 'chess'], ['騎士', 'chess'], ['主教', 'chess'], ['皇后', 'chess'], ['國王', 'chess'], ['花花兔', 'morris'], ['葡萄兔', 'grape'],
  ['熊貓', 'reversi'], ['獅子朋友', 'jungle'], ['青蛙', 'halma'], ['貓咪朋友', 'banqi'], ['大象朋友', 'xiangqi'], ['貓頭鷹', 'chess'], ['小狗朋友', 'go'], ['紅圈圈', 'morris'],
  ['藍三角', 'morris'], ['葡萄', 'grape'], ['黑白棋', 'reversi'], ['帥', 'xiangqi'], ['俥', 'xiangqi'], ['傌', 'xiangqi'], ['炮', 'xiangqi'], ['兵', 'banqi'],
  ['將', 'banqi'], ['紅彈珠', 'halma'], ['黃彈珠', 'halma'], ['藍彈珠', 'halma'], ['圍棋', 'go'], ['大星星', '']];

/* 選關畫面每一關的圖，用貼紙編號 */
const PIC = { morris: [23, 23, 24, 23, 14], grape: [25, 25, 25, 15], reversi: [26, 26, 26, 26, 16], jungle: [7, 1, 6, 0, 4, 17], halma: [33, 34, 35, 33, 18], banqi: [27, 28, 31, 30, 19], xiangqi: [27, 28, 30, 29, 31, 32, 20], chess: [11, 9, 12, 10, 8, 13, 21], go: [36, 36, 36, 36, 36, 22] };

/* ── 記錄 ── */
const fresh = () => ({ on: 1, own: [], put: [], rec: {}, set: { lv: 'auto', voice: 1, slow: 0, rest: 15 } });
let K = fresh(), app, msg = '', played = 0, idle = 0, tries = 0;
try { const o = JSON.parse(localStorage.getItem(KEY)); if (o) K = { ...K, ...o, set: { ...K.set, ...o.set } }; } catch (e) { /* 無痕模式 */ }
K.own = K.own.filter(i => STICK[i]); K.put = K.put.filter(p => K.own.includes(p.i));
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(K)); } catch (e) { /* 無痕模式 */ } };
const rec = g => K.rec[g] = K.rec[g] || { w: 0, n: 0, lv: 0, run: 0 };
const speak = t => window.Teach.speak(t);
const stick = i => { const e = el('i', 'stk'); e.style.backgroundPosition = `${i % 8 / 7 * 100}% ${(i / 8 | 0) / 4 * 100}%`; return e; };
const learned = g => { const t = window.Lessons.list[g].length, n = window.Teach.done(g).filter(i => i < t).length; return [n, t]; };

/* ── 森林首頁 ── */
function home() {
  clearTimeout(idle); app.pause(); K.on = 1; save(); msg = ''; B.classList.add('kid', 'home'); document.querySelectorAll('dialog[open]').forEach(d => d.close());
  const next = ORDER.find(g => learned(g)[0] < learned(g)[1]);
  $('worlds').replaceChildren(...ORDER.map(g => { const w = WORLD[g], [n, t] = learned(g), b = el('button', 'world' + (g === next ? ' next' : '')); b.dataset.k = g;
    b.innerHTML = `<i class="pic"></i><span><b>${w.place}</b><em>${app.name(g)}</em></span><small aria-hidden="true">${Array.from({ length: t }, (_, i) => `<u${i < n ? ' class="ok"' : ''}></u>`).join('')}</small>`; b.setAttribute('aria-label', `${w.place}，${app.name(g)}，已經拿到 ${n} 顆星星，共 ${t} 顆`); b.onclick = () => door(g); return b; }));
  $('treen').textContent = `${K.own.length}／${STICK.length}`; $('home').hidden = false; $('home').scrollTop = 0; }
function leaveHome() { $('home').hidden = true; B.classList.remove('home'); }

/* 選了一個世界之後：要學、要玩、還是兩個人玩 */
function door(g) {
  const w = WORLD[g], s = app.saved(g), two = s && s.two, go = $('dgo'), [n] = learned(g); $('door').dataset.k = g; $('dt').textContent = w.place; $('ds').textContent = n ? `${w.who}在等你，今天想做什麼？` : `你好，我是${w.who}！要不要先跟我學？`;
  const enter = f => () => { $('door').close(); leaveHome(); f(); };
  $('dlearn').onclick = enter(() => { app.open(g, true); window.Teach.map(home); }); $('dlearn').classList.toggle('main', !n); go.classList.toggle('main', !!n);
  go.querySelector('b').textContent = s ? '繼續玩' : `跟${w.who}玩`; go.onclick = enter(() => { if (s) app.open(g); else fight(g); hello(!!s); });
  $('dnew').hidden = !s; $('dnew').onclick = enter(() => { fight(g); hello(); }); $('dtwo').hidden = !!two; $('dtwo').onclick = enter(() => { app.open(g, true); app.start(g, { lv: 0, hum: [1, 1] }); hello(); });
  $('door').showModal(); speak($('ds').textContent); }
const level = g => K.set.lv === 'auto' ? rec(g).lv : +K.set.lv;
function fight(g) { app.open(g, true); app.start(g, { lv: level(g), hum: [1, 0] }); }

/* ── 下棋時嚮導說的話 ── */
const YUM = ['哇，吃到了！', '好厲害，抓到一顆！', '耶！吃掉它了！'], OUCH = ['哎呀，被吃掉一顆，沒關係！', '換它吃到了，我們再想辦法！'], NICE = ['嗯，這步想得很仔細！', '走得好！', '喔，好主意！'];
function tell(t, voice = true) { msg = t; app.paint(); if (voice) speak(t); }
function wait() { clearTimeout(idle); idle = setTimeout(() => { if (kid() && app.mine()) tell('想不到嗎？按黃色燈泡，我會幫你！'); }, 25000); }
const kid = () => B.classList.contains('kid') && !B.classList.contains('home');
function hello(back) { tries = 0; if (!kid()) return; const g = app.id; tell(app.solo() ? back ? '我們繼續玩！' : WORLD[g].how : '兩個人輪流玩，準備好了嗎？'); wait(); }
function moved(by, ev) { // 每走一步
  if (!kid()) return; msg = ''; clearTimeout(idle); if (!app.solo()) return; const me = app.isMe(by), n = ev.flips ? ev.flips.length : 0, eat = ev.cap !== undefined || !n && app.id !== 'grape' && ev.caps && ev.caps.length;
  if (n) { if (me && n > 1) tell(`一次翻了 ${n} 顆，好棒！`); } else if (eat) tell(any(me ? YUM : OUCH)); else if (me && Math.random() < .2) tell(any(NICE)); }
function turn(check) { if (!kid() || !app.mine()) return; if (check && app.solo()) tell('小心，老大被盯上了！快保護它！'); wait(); }
const text = (state, name) => msg || (state === 'ai' ? `${WORLD[app.id].who}正在想` : state === 'me' ? '換你囉！' : name);
const hinted = () => { if (kid()) { tell('試試看藍色圈圈這裡！'); wait(); } };

/* 下完一盤：記錄輸贏、調整難度、給貼紙 */
function over(w, mini) {
  clearTimeout(idle); if (!kid()) return false; const g = app.id, solo = app.solo(), r = rec(g), win = w >= 0 && solo && app.isMe(w); msg = '';
  if (solo && !mini) { r.n++; if (win) r.w++; if (w >= 0) { r.run = win ? Math.max(1, r.run + 1) : Math.min(-1, r.run - 1); if (r.run > 1) { r.lv = Math.min(3, r.lv + 1); r.run = 0; } if (r.run < -1) { r.lv = Math.max(0, r.lv - 1); r.run = 0; } } save(); }
  const t = !solo ? '你們兩個都下得好棒！' : w < 0 ? '平手！我們一樣厲害！' : win ? '好厲害喔！' : '差一點點！謝謝你陪我玩，再來一次！'; if (!mini) speak(win ? '你贏了！' + t : t); $('okid').textContent = t; return win && !mini && prize(g); }

/* ── 貼紙 ── */
function prize(g) { // 先給這種棋的貼紙，都有了再給別的
  const left = STICK.map((_, i) => i).filter(i => !K.own.includes(i)); if (!left.length) return false; const same = left.filter(i => STICK[i][1] === g), i = same.length ? same[0] : left[0]; K.own.push(i); save();
  const p = $('prize'); p.replaceChildren(stick(i), el('b', '', `得到貼紙<br>${STICK[i][0]}`)); p.hidden = false; p.classList.remove('on'); void p.offsetWidth; p.classList.add('on'); clearTimeout(prize.t); prize.t = setTimeout(() => { p.hidden = true; }, 2600); return true; }

/* ── 我的樹屋：把貼紙拖到樹上 ── */
let drag = null;
function tree() { const T = $('tree'); if (!T.open) { T.showModal(); speak(K.own.length ? '把貼紙拖到樹屋上，拖回下面就能收起來。' : '這裡還空空的。學一關或贏一盤，就會得到貼紙！'); }
  const out = K.own.filter(i => !K.put.some(p => p.i === i)); $('yard').querySelectorAll('.stk').forEach(e => e.remove()); K.put.forEach(p => { const e = grab(p.i); e.style.left = p.x + '%'; e.style.top = p.y + '%'; $('yard').append(e); });
  $('tray').replaceChildren(...out.map(grab)); if (!out.length) $('tray').append(el('p', '', K.own.length ? '貼紙都貼上去了！再去拿新的吧。' : '學一關或贏一盤，就會得到貼紙。')); }
function grab(i) { const b = stick(i); b.tabIndex = 0; b.setAttribute('role', 'button'); b.setAttribute('aria-label', '貼紙，' + STICK[i][0]);
  b.addEventListener('pointerdown', e => { if (drag) return; e.preventDefault(); const r = b.getBoundingClientRect(), g = stick(i); g.classList.add('fly'); $('tree').append(g); b.style.opacity = .25; app.snd('lift'); drag = { id: e.pointerId, g, b, i, x: e.clientX, y: e.clientY, far: 0, from: K.put.some(p => p.i === i), mid: [r.left + r.width / 2, r.top + r.height / 2] }; fly(e); });
  b.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); toggle(i); }); return b; }
const fly = e => { drag.far = Math.max(drag.far, Math.hypot(e.clientX - drag.x, e.clientY - drag.y)); drag.g.style.left = e.clientX + 'px'; drag.g.style.top = e.clientY + 'px'; };
function toggle(i) { if (K.put.some(p => p.i === i)) K.put = K.put.filter(p => p.i !== i); else K.put.push({ i, x: 22 + Math.random() * 56, y: 22 + Math.random() * 55 }); save(); app.snd('glass'); tree(); }
function drop(e) { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; d.g.remove(); if (e.type === 'pointercancel') { d.b.style.opacity = ''; return; }
  if (d.far < 10) { if (d.from) { speak(STICK[d.i][0]); return tree(); } speak(STICK[d.i][0]); return toggle(d.i); } // 點一下：貼上去，或唸出名字
  const r = $('yard').getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 100, y = (e.clientY - r.top) / r.height * 100; K.put = K.put.filter(p => p.i !== d.i); if (x > 0 && x < 100 && y > 0 && y < 100) { K.put.push({ i: d.i, x: Math.min(95, Math.max(5, x)), y: Math.min(93, Math.max(7, y)) }); app.snd('glass'); } save(); tree(); }

/* ── 家長專區 ── */
function gate(b, fn) { // 按住三秒才會打開
  let t = 0; const off = () => { clearTimeout(t); t = 0; b.classList.remove('hold'); }, on = () => { if (t) return; b.classList.add('hold'); t = setTimeout(() => { off(); fn(); }, 3000); };
  b.addEventListener('pointerdown', on); for (const x of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(x, off); b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') on(); }); b.addEventListener('keyup', off); }
function adult() {
  $('ab').innerHTML = `<table><tr><th>棋</th><th>學會的關卡</th><th>贏／玩過</th></tr>${ORDER.map(g => { const [n, t] = learned(g), r = K.rec[g] || { w: 0, n: 0 }; return `<tr><td>${app.name(g)}</td><td>${n}／${t}</td><td>${r.w}／${r.n}</td></tr>`; }).join('')}</table>`
    + app.seg('klv', '對手程度', [['auto', '自動調整'], [0, '小小孩'], [1, '初學'], [2, '普通']], K.set.lv) + '<p class="note">自動調整：連贏兩盤變強一點，連輸兩盤變簡單一點。</p>' + app.seg('kvoice', '唸給小朋友聽', [[1, '要'], [0, '不要']], K.set.voice) + app.seg('kslow', '說話速度', [[0, '一般'], [1, '慢一點']], K.set.slow) + app.seg('krest', '玩多久提醒休息', [[0, '不提醒'], [10, '10 分鐘'], [15, '15 分鐘'], [20, '20 分鐘']], K.set.rest);
  $('areset').textContent = '清除所有紀錄'; tries = 0; if (!$('adult').open) $('adult').showModal(); $('adult').scrollTop = 0; }
function wire() {
  $('ab').onchange = e => { const k = e.target.name.slice(1), v = e.target.value; K.set[k] = v === 'auto' ? v : +v; if (k === 'rest') played = 0; save(); };
  $('areset').onclick = () => { if (!tries++) { $('areset').textContent = '星星和貼紙都會不見，再按一次清除'; return; } const set = K.set; K = { ...fresh(), set }; save(); window.Teach.reset(); adult(); home(); };
  $('aok').onclick = () => { $('adult').close(); }; $('atable').onclick = () => { $('adult').close(); full(); };
  $('homeb').onclick = home; $('treeb').onclick = tree; $('tok').onclick = () => { $('tree').close(); home(); }; $('dok').onclick = () => $('door').close(); gate($('adultb'), adult);
  addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) fly(e); }); addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  $('buddy').onclick = () => speak($('say').textContent); $('hello').onclick = () => speak('你好！今天想找誰玩？點一點牠！'); $('rok2').onclick = () => { $('rest').close(); played = 0; };
  setInterval(() => { if (document.hidden || !B.classList.contains('kid') || !K.set.rest) return; played += 10; if (played >= K.set.rest * 60 && !document.querySelector('dialog[open]') && !drag) { $('rest').showModal(); speak('玩得很專心，我們讓眼睛休息一下吧！'); } }, 10000); }
function full() { K.on = 0; save(); clearTimeout(idle); msg = ''; leaveHome(); B.classList.remove('kid'); app.open(app.id); } // 大人用的完整棋桌

if (K.on) { B.classList.add('kid', 'home'); $('home').hidden = false; } // 3D 還在載入時就先看到森林
window.Kids = { WORLD, pic: (g, i) => stick(PIC[g][i]), fail() { leaveHome(); B.classList.remove('kid'); }, home, hello, moved, turn, text, hinted, over, prize, get on() { return kid(); }, get mode() { return B.classList.contains('kid'); }, get voice() { return !!K.set.voice; }, get rate() { return K.set.slow ? .72 : .88; }, who: g => WORLD[g].who, lose: () => { msg = ''; clearTimeout(idle); },
  boot(a) { app = a; wire(); if (K.on) home(); } };
})();
