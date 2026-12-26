/* 教學模式：動物嚮導用講的、小手指示範、收集星星。關卡內容在 lessons.js。 */
(function () {
'use strict';
const voiceOn = () => window.Kids.voice, rate = () => window.Kids.rate;
const $ = id => document.getElementById(id), T = window.Lessons, KEY = 'table3d.learn';
const YAY = ['好棒！', '答對了！', '你好厲害！', '太棒了！', '就是這樣！'], OOPS = ['再想想看喔！', '差一點點，再試一次！', '不是這裡，再試試看！'];
const any = a => a[Math.random() * a.length | 0], calm = matchMedia('(prefers-reduced-motion: reduce)');
let app, done = {}, n = 0, L = null; // L：進行中的關卡
try { done = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* 無痕模式 */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(done)); } catch (e) { /* 無痕模式 */ } };

/* ── 說話：用裝置內建的中文語音 ── */
const synth = window.speechSynthesis; let words = null, timer = 0;
const voices = () => synth ? synth.getVoices() : [];
const voice = () => { const v = voices(), tag = x => x.lang.replace('_', '-').toLowerCase(); return v.find(x => /^(zh-tw|zh-hant-tw|cmn-tw|cmn-hant-tw)/.test(tag(x))) || v.find(x => /^(zh|cmn)/.test(tag(x)) && !/hk|yue/.test(tag(x))); };
const mute = () => !synth || voices().length > 0 && !voice(); // 有語音清單但沒有中文
/* 棋子的字，語音常常唸錯，換成同音字 */
const spoken = (t, g) => { if (g === 'xiangqi' || g === 'banqi') t = t.replace(/[俥車]/g, '居').replace(/傌/g, '馬').replace(/仕/g, '士').replace(/相/g, '向').replace(/將(?!軍)/g, '醬').replace(/包/g, '炮'); return t.replace(/[「」]/g, ''); };
function hush() { clearTimeout(timer); words = null; if (synth) synth.cancel(); document.body.classList.remove('talk'); }
function speak(text) { // 說完（或說不出來）就完成
  hush(); const guess = 500 + text.length * 60; if (!app.sound || !voiceOn() || mute()) return new Promise(f => setTimeout(f, guess));
  return new Promise(res => { const u = words = new SpeechSynthesisUtterance(spoken(text, app.id)), v = voice(), end = () => { clearTimeout(cap); if (words === u) { words = null; document.body.classList.remove('talk'); } res(); }, cap = setTimeout(end, 2500 + text.length * 330);
    u.lang = 'zh-TW'; if (v) u.voice = v; u.rate = rate(); u.pitch = 1.15; let on = false; u.onstart = () => { on = true; if (words === u) document.body.classList.add('talk'); }; setTimeout(() => { if (!on) end(); }, Math.max(1800, guess)); // 有些裝置列不出語音也不會出聲，別一直等
    u.onend = u.onerror = end; if (synth.paused) synth.resume();
    if (synth.speaking || synth.pending) timer = setTimeout(() => synth.speak(u), 90); else synth.speak(u); }); }
const say = t => { $('lsay').textContent = t; return speak(t); };

/* ── 小手指 ── */
let hand = null, idle = 0;
function unpoint() { clearTimeout(idle); if (hand) hand.cancel(); hand = null; $('hand').hidden = true; }
function point(a, b) {
  unpoint(); const V = app.V, el = $('hand'), at = q => { const [x, y] = V.project(q); return `translate(${x - 14}px,${y - 4}px)`; }; el.hidden = false; const A = at(a), B = at(b), low = ' scale(.82)';
  hand = a === b ? el.animate([{ transform: A }, { transform: A + low, offset: .5 }, { transform: A }], { duration: 900, iterations: Infinity, easing: 'ease-in-out' })
    : el.animate([{ transform: A, opacity: 0 }, { transform: A, opacity: 1, offset: .12 }, { transform: A + low, opacity: 1, offset: .24 }, { transform: A, opacity: 1, offset: .34, easing: calm.matches ? 'step-end' : 'ease-in-out' }, { transform: B, opacity: 1, offset: .66 }, { transform: B + low, opacity: 1, offset: .78 }, { transform: B, opacity: 1, offset: .9 }, { transform: B, opacity: 0 }], { duration: 2800, iterations: Infinity }); }
function guide(ms) { // 過一會兒還沒動，就用小手指示範
  clearTimeout(idle); const l = L; idle = setTimeout(() => { if (l !== L || !L || L.busy) return; const [a, b] = aim(); if (a >= 0) point(a, b); }, ms); }
function aim() { const { x, st } = L; if (st.find) { const q = x.s.b.indexOf(T.piece(L.g, st.find)); return [q, q]; } if (!T.isTask(x)) return [-1, -1]; const m = T.solve(x); return !m ? [-1, -1] : L.sel === m.f ? [m.t, m.t] : [m.f, m.t]; }

/* ── 畫面 ── */
const goalsLeft = () => [...L.x.stars];
function rings() { const { x, st } = L, can = L.sel < 0 ? [] : T.allowed(x).filter(m => m.f === L.sel && m.t !== m.f), task = T.isTask(x);
  const movers = task && L.sel < 0 && !T.flat(x) ? [...new Set(T.allowed(x).map(m => m.f))] : [];
  app.V.marks({ sel: L.sel, to: L.g === 'reversi' && task ? T.allowed(x).map(m => m.t) : [...new Set(can.map(m => m.t))], hint: [...(st.show || []).map(k => T.at(L.g, k)), ...movers], last: [], check: -1, cur: -1, ghost: -1, t: 0, dead: new Set(), own: st.area ? Rules.go.area(x.s, []) : null }); }
function draw() { const V = app.V, { g, x } = L; V.sync(x.s.b, [[], []], x.s.seats); V.stars(goalsLeft()); rings(); }
function buttons(...l) { $('lbtns').replaceChildren(...l.map(([t, fn, main]) => { const b = document.createElement('button'); b.textContent = t; if (main) b.className = 'main'; b.onclick = fn; return b; })); }
function dots() { $('ldots').replaceChildren(...L.steps.map((_, i) => { const e = document.createElement('li'); e.className = i < L.i ? 'ok' : i === L.i ? 'on' : ''; return e; })); }
function camera() { const V = app.V, f = L.def.focus; V.lesson(f ? f.map(k => T.at(L.g, k)) : null); V.view(false, 0); }

/* ── 進行關卡 ── */
function play(i) {
  const g = app.id, def = T.list[g][i]; $('map').close(); n++;
  if (def.mini) { L = null; unpoint(); $('hand').hidden = true; const mini = () => def.mini(); mini.end = win => { if (win) finish(g, i); speak(win ? '你贏了！好厲害！' : '沒關係，再玩一次！'); }; app.leave(mini); speak(def.say); return; }
  L = { g, no: i, def, steps: def.steps, i: 0, sel: -1, busy: false, miss: 0, tap, point: onpoint, redraw }; $('lsay').textContent = ''; $('lrank').hidden = true; buttons(); app.enter(L); app.V.game(g, T.size(g)); app.insets(); camera(); load(0); }
function load(i, again) { // 進入第 i 步
  const st = L.steps[i], k = ++n; unpoint(); L.i = i; L.st = st; L.sel = -1; L.miss = 0; L.busy = false;
  if (!again) L.from = st.set ? T.board(L.g, st.set, st.hid) : L.x.s; L.x = T.begin(L.g, st, L.from);
  const task = T.isTask(L.x) || st.find; $('lredo').hidden = !T.isTask(L.x); $('lrank').hidden = !st.rank; if (st.rank) $('lrank').innerHTML = st.rank.map(c => `<b>${c}</b>`).join('›');
  buttons(...(task ? [] : [['下一步', next, true]])); $('lsay').textContent = st.say; app.insets(); draw(); dots(); say(st.say).then(() => { if (k === n && L) guide(task ? i < 2 ? 700 : 3500 : 1e9); }); }
function next() { if (!L) return; if (L.i + 1 < L.steps.length) load(L.i + 1); else pass(); }
async function good() { // 這一步完成
  const k = n; L.busy = true; unpoint(); app.snd('win'); await say(any(YAY)); if (k === n && L) next(); }
function finish(g, i) { const l = done[g] = done[g] || []; const first = !l.includes(i); if (first) l.push(i); save(); badge(g); if (first) window.Kids.prize(g); }
function pass() { // 整關完成
  const { g, no } = L, k = ++n, more = no + 1 < T.list[g].length; L.busy = true; unpoint(); finish(g, no); L.i = L.steps.length; dots(); $('lredo').hidden = $('lrank').hidden = true; app.V.marks({ last: [], dead: new Set() }); app.snd('win'); app.V.party(['#ffd23c', '#ffffff', '#ff5a3c', '#35c36b', '#3f8cff']);
  buttons(['選關卡', () => quit(true)], ...(more ? [['下一關', () => { if (k === n) play(no + 1); }, true]] : [])); say('過關了！你得到一顆大星星！'); app.insets(); }
function quit(map) { n++; L = null; hush(); unpoint(); app.leave(); if (map === true) openMap(); else if (window.Kids.mode) window.Kids.home(); }

/* ── 小朋友點棋盤 ── */
const has = q => L.x.s.b[q] !== 0 && (L.g !== 'halma' || L.x.s.b[q] >= 0), movable = q => T.allowed(L.x).some(m => m.f === q);
function onpoint(man, cell, drop) { // drop 有值：小朋友用拖的
  if (L.busy) return; const own = man >= 0 && movable(man), go = q => L.sel >= 0 && T.allowed(L.x).some(m => m.f === L.sel && m.t === q);
  if (!drop) return tap(L.st.find ? man >= 0 ? man : cell : go(cell) ? cell : go(man) ? man : own ? man : cell >= 0 && (movable(cell) || man < 0) ? cell : man);
  const a = own ? man : cell; if (L.st.find || T.flat(L.x) || !movable(a)) return tap(a); L.sel = a; const b = go(drop.cell) ? drop.cell : go(drop.man) ? drop.man : -1; if (b >= 0 && b !== a) tap(b); else rings(); }
function wrong(t) { app.snd('lift'); L.sel = -1; rings(); L.miss++; const k = n; say(t || any(OOPS)).then(() => { if (k === n && L && !L.busy) { $('lsay').textContent = L.st.say; } }); guide(L.miss > 1 ? 300 : 4000); }
async function tap(q) {
  if (!L || L.busy || q < 0) return; const { g, st, x } = L;
  if (st.find) { const p = x.s.b[q], want = T.piece(g, st.find); if (p === want) { L.busy = true; app.V.marks({ hint: [q], last: [], dead: new Set() }); good(); } else if (has(q)) wrong(T.mine(g, p) ? '這是別的棋子，再找找看！' : '這是對手的棋子，找找看你的！'); return; }
  if (!T.isTask(x)) return; const all = T.allowed(x), flat = T.flat(x);
  if (!flat && L.sel < 0) { if (movable(q)) { L.sel = q; app.snd('lift'); unpoint(); rings(); guide(3500); } else if (has(q)) wrong('要動有藍色圈圈的棋子喔！'); return; }
  const m = all.find(m => m.t === q && (flat ? m.f === q : m.f === L.sel));
  if (!m) { if (!flat && movable(q)) { L.sel = q === L.sel ? -1 : q; app.snd('lift'); rings(); return; } if (flat && has(q) && !x.flip) return wrong('這裡已經有棋子了！'); return wrong(); }
  const r = T.step(x, m); if (T.strict(x) && !r.good) return wrong();
  const k = n; L.busy = true; unpoint(); L.sel = -1; app.V.marks({ last: [], dead: new Set() });
  const got = x.stars.includes(m.t); if (got && flat) app.V.collect(m.t); await app.V.move(r.ev, 0, app.snd); if (k !== n || !L) return;
  L.x = r.x; if (got) { app.snd('glass'); if (!flat) await app.V.collect(m.t); if (k !== n || !L) return; }
  if (r.done) { rings(); good(); return; }
  L.busy = false; rings(); if (!T.solve(L.x)) { L.busy = true; await say('走不過去了，我們再來一次！'); if (k === n && L) load(L.i, true); return; } guide(r.good ? 3500 : 6000); }
function redraw() { if (!L) return; const pt = !$('hand').hidden; unpoint(); app.insets(); camera(); if (!L.busy) { L.x && draw(); if (pt) guide(700); } }

/* ── 選關 ── */
const stars = (g, i) => (done[g] || []).includes(i);
function badge(g) { const l = T.list[g]; $('teach').hidden = !l; $('teach').classList.toggle('fresh', !!l && !(done[g] || []).length); }
let back = null; // 沒選關卡就關掉時要做的事
const shut = () => { hush(); $('map').close(); const f = back; back = null; if (f) f(); };
function openMap(f) { back = typeof f === 'function' ? f : null; const g = app.id, l = T.list[g]; let now = l.findIndex((_, i) => !stars(g, i)); $('mt').textContent = '跟' + window.Kids.who(g) + '學' + app.name(g); $('mvoice').hidden = !mute(); $('mvoice').textContent = '這台裝置沒有中文語音，請大人幫忙唸給小朋友聽。';
  $('mlist').replaceChildren(...l.map((d, i) => { const b = document.createElement('button'), ok = stars(g, i); b.className = (ok ? 'ok' : '') + (i === now ? ' now' : ''); b.innerHTML = `<i>${i + 1}</i><span>${d.name}</span>`; b.firstChild.after(window.Kids.pic(g, i)); b.setAttribute('aria-label', `第 ${i + 1} 關，${d.name}${ok ? '，已過關' : ''}`); b.onclick = () => play(i); return b; })); $('map').showModal(); speak(now < 0 ? '你全部都學會了！想再玩哪一關呢？' : '點一點跳動的圖，我們開始吧！'); }

window.Teach = { speak, hush, done: g => done[g] || [], reset() { done = {}; save(); }, badge: g => badge(g), map: openMap, get now() { return L; }, aim: () => aim(),
  init(a) { app = a; if (synth) synth.getVoices(); badge(a.id); $('teach').onclick = () => openMap(); $('mclose').onclick = shut; $('map').addEventListener('cancel', e => { e.preventDefault(); shut(); }); $('lquit').onclick = () => quit(); $('lredo').onclick = () => { if (L) load(L.i, true); };
    $('bunny').onclick = () => { if (L && !L.busy) { say(L.st.say); guide(1500); } }; document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); }); addEventListener('resize', () => { if (L) { clearTimeout(this.rt); this.rt = setTimeout(redraw, 200); } }); } };
})();
