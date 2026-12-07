(function () {
'use strict';
var DAY = 86400000;
function $(s, e) { return (e || document).querySelector(s); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function fmt(s) { return esc(s).replace(/\n/g, '<br>'); }
function today() { var d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / DAY); }
var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
var DOW = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
var DOWS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
function longDate(n) { var d = new Date(n * DAY); return DOW[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()]; }
function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function mmss(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); var m = Math.floor(s / 60); s = s % 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }

/* ---------- state ---------- */
var KEY = 'loop.v1';
function defaults() { return { cards: {}, custom: [], off: {}, stats: {}, plans: {}, slips: [], settings: { newPerDay: 15, goal: 20, pomo: 25, brk: 5, theme: 'light' }, timer: null }; }
var S = (function () {
  var d = defaults();
  try {
    var j = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (j) { for (var k in j) d[k] = j[k]; d.settings = Object.assign(defaults().settings, j.settings || {}); }
  } catch (e) {}
  return d;
})();
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
function getst(n) { n = n == null ? today() : n; return S.stats[n] || { rev: 0, newc: 0, focus: 0 }; }
function st(n) { n = n == null ? today() : n; return S.stats[n] || (S.stats[n] = { rev: 0, newc: 0, focus: 0 }); }

/* ---------- decks ---------- */
var DK = null;
function allDecks() {
  if (DK) return DK;
  var out = (window.DECKS || []).map(function (d) {
    return { id: d.id, name: d.name, icon: d.icon, group: d.group, speak: !!d.speak, task: !!d.task, custom: false,
      cards: d.cards.map(function (c) { return { id: d.id + '|' + c[0], deck: d.id, front: c[0], back: c[1] || '', extra: c[2] || '' }; }) };
  });
  var by = {};
  S.custom.forEach(function (c, i) {
    var id = 'c:' + c.deck;
    var d = by[id] || (by[id] = { id: id, name: c.deck, icon: '🗂️', group: 'Мои', custom: true, speak: false, cards: [] });
    d.cards.push({ id: id + '|' + c.front, deck: id, front: c.front, back: c.back, extra: c.extra || '', ci: i });
  });
  Object.keys(by).forEach(function (k) { out.push(by[k]); });
  return (DK = out);
}
function deckById(id) { return allDecks().filter(function (d) { return d.id === id; })[0]; }
function deckStats(d) {
  var t = today(), learned = 0, due = 0, nw = 0;
  d.cards.forEach(function (c) { var s = S.cards[c.id]; if (!s) nw++; else { if (s.reps > 0) learned++; if (s.due <= t) due++; } });
  return { total: d.cards.length, learned: learned, due: due, nw: nw };
}

/* ---------- SRS ---------- */
function sched(c, q) {
  var t = today(), s = c ? Object.assign({}, c) : { ef: 2.5, int: 0, reps: 0, due: t, lapses: 0 };
  if (q === 0) { s.lapses++; s.reps = 0; s.int = 0; s.ef = Math.max(1.3, s.ef - 0.2); s.due = t; return s; }
  var n;
  if (s.reps === 0) n = q === 1 ? 1 : q === 2 ? 2 : 4;
  else n = q === 1 ? Math.max(s.int + 1, Math.round(s.int * 1.2))
    : q === 2 ? Math.max(s.int + 1, Math.round(s.int * s.ef))
    : Math.max(s.int + 2, Math.round(s.int * s.ef * 1.3));
  s.ef = Math.max(1.3, s.ef + (q === 1 ? -0.15 : q === 3 ? 0.15 : 0));
  s.int = n; s.reps++; s.due = t + n;
  return s;
}
function ivl(n) { if (n < 30) return n + ' д'; if (n < 365) return Math.round(n / 30) + ' мес'; return (Math.round(n / 36.5) / 10) + ' г'; }

function gather(o) {
  var t = today();
  var decks = allDecks().filter(function (d) { return o.deckId ? d.id === o.deckId : !S.off[d.id]; });
  var due = [], fresh = [];
  decks.forEach(function (d) {
    var nw = [];
    d.cards.forEach(function (c) { var s = S.cards[c.id]; if (!s) nw.push(c); else if (s.due <= t) due.push(c); });
    fresh.push(shuffle(nw));
  });
  var limit = o.ignoreLimit ? (o.count || 20) : Math.max(0, S.settings.newPerDay - getst().newc);
  var nw = [], i = 0;
  while (nw.length < limit) {
    var any = false;
    for (var k = 0; k < fresh.length && nw.length < limit; k++) if (fresh[k][i]) { nw.push(fresh[k][i]); any = true; }
    if (!any) break;
    i++;
  }
  due.sort(function (a, b) { return S.cards[a.id].due - S.cards[b.id].due; });
  return { due: due, nw: nw };
}

/* ---------- session ---------- */
var sess = null, lastOpts = {};
function startSession(o) {
  o = o || {};
  var g = gather(o), q;
  if (o.quick) {
    var d = g.due.slice(0, 12);
    q = shuffle(d.concat(g.nw.slice(0, 25 - d.length)));
  } else q = shuffle(g.due.slice(0, 200).concat(g.nw));
  if (!q.length) { toast(o.deckId ? 'В этой колоде всё повторено 🎉' : 'На сегодня всё! Можно взять ещё новых карточек в колодах.'); return false; }
  lastOpts = o;
  sess = { q: q, total: q.length, done: 0, shown: false, quick: !!o.quick, endTs: o.quick ? Date.now() + 5 * 60000 : 0, over: false, again: 0, good: 0, rated: 0, startTs: Date.now(), finished: false };
  location.hash = '#/study';
  return true;
}
function rate(qv) {
  if (!sess || !sess.shown) return;
  var c = sess.q.shift(), prev = S.cards[c.id];
  var ns = sched(prev, qv);
  S.cards[c.id] = ns;
  var s = st(); s.rev++; if (!prev) s.newc++;
  sess.rated++;
  if (qv === 0) { sess.again++; var pos = Math.min(sess.q.length, 3 + Math.floor(Math.random() * 3)); sess.q.splice(pos, 0, c); }
  else { sess.done++; if (qv >= 2) sess.good++; }
  sess.shown = false;
  save();
  if (!sess.q.length || (sess.quick && sess.over)) sess.finished = true;
  render();
}

/* ---------- timer ---------- */
function tmRemain() { var t = S.timer; if (!t) return 0; return t.running ? Math.max(0, t.end - Date.now()) : t.remain; }
function tmStart() {
  var mins = S.settings.pomo;
  S.timer = { phase: 'focus', dur: mins, running: true, end: Date.now() + mins * 60000, remain: mins * 60000 };
  save(); render();
}
function tmPause() { var t = S.timer; if (!t || !t.running) return; t.remain = tmRemain(); t.running = false; save(); render(); }
function tmResume() { var t = S.timer; if (!t || t.running) return; t.end = Date.now() + t.remain; t.running = true; save(); render(); }
function tmReset() {
  var t = S.timer;
  if (t && t.phase === 'focus') { var el = Math.floor((t.dur * 60000 - tmRemain()) / 60000); if (el >= 1) st().focus += el; }
  S.timer = null; save(); render();
}
function tmTick() {
  var t = S.timer;
  if (t && t.running && Date.now() >= t.end) {
    beep();
    if (t.phase === 'focus') {
      st().focus += t.dur;
      S.timer = { phase: 'break', dur: S.settings.brk, running: true, end: Date.now() + S.settings.brk * 60000, remain: S.settings.brk * 60000 };
      toast('Фокус-сессия завершена. Перерыв ' + S.settings.brk + ' мин ☕');
    } else { S.timer = null; toast('Перерыв окончен. Следующий подход?'); }
    save(); render(); return;
  }
  var e = $('#tm');
  if (e && S.timer) {
    e.textContent = mmss(tmRemain());
    var r = $('#ring'); if (r) { var tot = S.timer.dur * 60000; r.style.strokeDashoffset = String(565 * (1 - (tot - tmRemain()) / tot)); }
  }
  if (sess && sess.quick && !sess.finished) {
    var left = sess.endTs - Date.now(), qt = $('#qt');
    if (left <= 0 && !sess.over) { sess.over = true; if (!sess.shown) { sess.finished = true; render(); return; } }
    if (qt) qt.textContent = mmss(left);
  }
  var chip = $('#chip');
  if (chip) {
    if (S.timer && view() !== 'focus' && view() !== 'study') { chip.hidden = false; chip.textContent = (S.timer.phase === 'focus' ? '⏱ ' : '☕ ') + mmss(tmRemain()); }
    else chip.hidden = true;
  }
  document.title = (S.timer && S.timer.running ? mmss(tmRemain()) + ' · ' : '') + 'Loop';
}
function beep() {
  try {
    var a = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach(function (t) {
      var o = a.createOscillator(), g = a.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(a.destination);
      g.gain.setValueAtTime(0.15, a.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + t + 0.2);
      o.start(a.currentTime + t); o.stop(a.currentTime + t + 0.2);
    });
  } catch (e) {}
}
function speak(text) {
  try { speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 0.9; speechSynthesis.speak(u); } catch (e) {}
}

/* ---------- streak ---------- */
function counted(n) { var s = getst(n); return s.rev >= 10 || s.focus >= 15; }
function streak() {
  var n = today(), c = 0;
  if (!counted(n)) n--;
  while (counted(n)) { c++; n--; }
  return c;
}

/* ---------- views ---------- */
var NAV = [['today', '🏠', 'Сегодня'], ['decks', '📚', 'Колоды'], ['focus', '⏱️', 'Фокус'], ['stats', '📊', 'Статистика'], ['settings', '⚙️', 'Ещё']];
function view() { var h = location.hash.replace('#/', ''); return h || 'today'; }

function vToday() {
  var t = today(), g = gather({}), s = getst(), goal = S.settings.goal;
  var plan = S.plans[t] || (S.plans[t] = [{ t: '', d: false }, { t: '', d: false }, { t: '', d: false }]);
  var pct = Math.min(100, Math.round(s.rev / goal * 100));
  var rows = plan.map(function (p, i) {
    return '<div class="plan"><input type="checkbox" data-plan-d="' + i + '"' + (p.d ? ' checked' : '') + '><input type="text" class="pt' + (p.d ? ' done' : '') + '" data-plan-t="' + i + '" placeholder="Задача ' + (i + 1) + '" value="' + esc(p.t) + '"></div>';
  }).join('');
  return '<h1>Сегодня</h1><p class="muted">' + longDate(t) + '</p>'
    + '<div class="callout"><span class="ci">📚</span><div>К повторению: <b>' + g.due.length + '</b> · новых на сегодня: <b>' + g.nw.length + '</b></div></div>'
    + '<div class="btns"><button class="btn primary" data-act="start">▶ Начать повторение</button>'
    + '<button class="btn" data-act="quick">📱 Хочу полистать → 5 минут полезного</button></div>'
    + '<div class="grid3"><div class="stat"><small>Серия</small><b>🔥 ' + streak() + '</b></div><div class="stat"><small>Карточек сегодня</small><b>' + s.rev + '</b></div><div class="stat"><small>Фокус сегодня</small><b>' + s.focus + ' мин</b></div></div>'
    + '<div class="goal"><div class="bar"><i style="width:' + pct + '%"></i></div><small class="muted">Цель дня: ' + s.rev + ' / ' + goal + ' карточек</small></div>'
    + '<h2>План на день</h2><p class="muted sm">Три задачи. Не больше.</p>' + rows
    + '<div class="sp"></div><button class="btn ghost" data-act="slip">😵 Я залип в ленту</button>';
}

function vDecks() {
  var groups = {}, order = [];
  allDecks().forEach(function (d) { if (!groups[d.group]) { groups[d.group] = []; order.push(d.group); } groups[d.group].push(d); });
  var html = '<h1>Колоды</h1><p class="muted">Нажми на колоду, чтобы учить только её. Переключатель включает её в общее повторение.</p>'
    + '<input id="search" class="inp" type="search" placeholder="🔍 Поиск по всем карточкам (слово, формула…)"><div id="results"></div>';
  order.forEach(function (gname) {
    html += '<h2>' + esc(gname) + '</h2>';
    groups[gname].forEach(function (d) {
      var x = deckStats(d);
      html += '<div class="deck" data-act="deck" data-id="' + esc(d.id) + '"><span class="ic">' + d.icon + '</span><div class="dm"><b>' + esc(d.name) + '</b><small>' + x.total + ' карточек · ' + x.learned + ' изучено · ' + x.due + ' повторить</small></div>'
        + '<label class="sw" data-stop="1"><input type="checkbox" data-toggle="' + esc(d.id) + '"' + (S.off[d.id] ? '' : ' checked') + '><i></i></label></div>';
    });
  });
  var names = Object.keys(allDecks().filter(function (d) { return d.custom; }).reduce(function (a, d) { a[d.name] = 1; return a; }, {}));
  html += '<h2>Добавить своё</h2>'
    + '<details><summary>➕ Новая карточка</summary><div class="box"><input id="nc-deck" class="inp" list="dl" placeholder="Колода (например, Мои слова)" value="Мои карточки"><datalist id="dl">' + names.map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>'
    + '<input id="nc-f" class="inp" placeholder="Вопрос / слово"><input id="nc-b" class="inp" placeholder="Ответ / перевод"><input id="nc-e" class="inp" placeholder="Пример или заметка (необязательно)"><button class="btn primary" data-act="addcard">Добавить</button></div></details>'
    + '<details><summary>📥 Импорт карточек (CSV, Anki, Quizlet)</summary><div class="box"><p class="muted sm">Одна карточка на строку: <code>вопрос ; ответ ; пример</code>. Разделитель — таб, точка с запятой или запятая. Для Anki: «Экспорт → текст».</p><input id="im-deck" class="inp" placeholder="Название колоды" value="Импорт"><textarea id="im-text" class="inp" rows="6" placeholder="apple;яблоко;I eat an apple"></textarea><button class="btn primary" data-act="import">Импортировать</button></div></details>';
  if (S.custom.length) {
    html += '<details><summary>🗑 Мои карточки (' + S.custom.length + ')</summary><div class="box">'
      + S.custom.slice(-40).reverse().map(function (c) { var i = S.custom.indexOf(c); return '<div class="mine"><span><b>' + esc(c.front) + '</b> — ' + esc(c.back) + '<small class="muted"> · ' + esc(c.deck) + '</small></span><button class="x" data-act="delc" data-i="' + i + '">✕</button></div>'; }).join('')
      + '</div></details>';
  }
  return html;
}

function vFocus() {
  var t = S.timer, rem = tmRemain(), phase = t ? t.phase : 'idle';
  var tot = t ? t.dur * 60000 : S.settings.pomo * 60000;
  var off = t ? 565 * (1 - (tot - rem) / tot) : 565;
  var btns;
  if (!t) btns = '<button class="btn primary big" data-act="tm-start">▶ Старт ' + S.settings.pomo + ' мин</button>';
  else btns = (t.running ? '<button class="btn" data-act="tm-pause">⏸ Пауза</button>' : '<button class="btn primary" data-act="tm-resume">▶ Продолжить</button>') + '<button class="btn ghost" data-act="tm-reset">■ Сбросить</button>';
  var modes = [[25, 5], [50, 10], [15, 3]].map(function (m) { return '<button class="chip' + (S.settings.pomo === m[0] ? ' on' : '') + '" data-act="tm-mode" data-p="' + m[0] + '" data-b="' + m[1] + '">' + m[0] + ' / ' + m[1] + '</button>'; }).join('');
  var done = getst().focus;
  return '<h1>Фокус</h1><p class="muted">Один подход — одна задача. Телефон экраном вниз.</p>'
    + '<div class="ringwrap"><svg viewBox="0 0 200 200" class="ring"><circle cx="100" cy="100" r="90" class="rb"/><circle id="ring" cx="100" cy="100" r="90" class="rf ' + phase + '" style="stroke-dashoffset:' + off + '"/></svg><div class="rt"><div id="tm">' + mmss(t ? rem : tot) + '</div><small>' + (phase === 'focus' ? 'фокус' : phase === 'break' ? 'перерыв' : 'готов') + '</small></div></div>'
    + '<div class="btns center">' + btns + '</div>'
    + (!t ? '<div class="center chips">' + modes + '</div>' : '')
    + '<div class="callout"><span class="ci">⏱️</span><div>Сегодня в фокусе: <b>' + done + ' мин</b>. Фокус от 15 мин или 10 карточек засчитывает день в серию.</div></div>';
}

function lastDays(n) {
  var t = today(), out = [];
  for (var i = n - 1; i >= 0; i--) { var d = t - i, s = getst(d); out.push({ d: d, rev: s.rev, focus: s.focus, dow: DOWS[new Date(d * DAY).getUTCDay()] }); }
  return out;
}
function bars(days, key, unit) {
  var max = Math.max.apply(null, days.map(function (x) { return x[key]; }).concat([1]));
  return '<div class="bars">' + days.map(function (x) { return '<div class="col"><span class="v">' + (x[key] || '') + '</span><div class="b"><i style="height:' + Math.round(x[key] / max * 100) + '%"></i></div><small>' + x.dow + '</small></div>'; }).join('') + '</div>';
}
function vStats() {
  var days = lastDays(7), learned = 0, mature = 0, total = 0;
  allDecks().forEach(function (d) { d.cards.forEach(function (c) { total++; var s = S.cards[c.id]; if (s && s.reps > 0) { learned++; if (s.int >= 21) mature++; } }); });
  var sumRev = days.reduce(function (a, x) { return a + x.rev; }, 0), sumF = days.reduce(function (a, x) { return a + x.focus; }, 0);
  var allF = Object.keys(S.stats).reduce(function (a, k) { return a + S.stats[k].focus; }, 0);
  var t = today(), slips = S.slips.filter(function (s) { return s.day > t - 7; });
  var byT = {}; slips.forEach(function (s) { byT[s.trigger] = (byT[s.trigger] || 0) + 1; });
  var top = Object.keys(byT).sort(function (a, b) { return byT[b] - byT[a]; })[0];
  var slipMin = slips.reduce(function (a, s) { return a + (s.min || 0); }, 0);
  return '<h1>Статистика</h1>'
    + '<div class="grid3"><div class="stat"><small>Серия</small><b>🔥 ' + streak() + '</b></div><div class="stat"><small>Изучено карточек</small><b>' + learned + ' <span class="muted sm">/ ' + total + '</span></b></div><div class="stat"><small>Прочно (≥21 д)</small><b>' + mature + '</b></div></div>'
    + '<h2>Карточки за 7 дней <span class="muted sm">· всего ' + sumRev + '</span></h2>' + bars(days, 'rev')
    + '<h2>Фокус, мин <span class="muted sm">· за неделю ' + sumF + ' · всего ' + Math.round(allF / 6) / 10 + ' ч</span></h2>' + bars(days, 'focus')
    + '<h2>Срывы в ленту</h2>'
    + (slips.length ? '<div class="callout"><span class="ci">📝</span><div>За 7 дней: <b>' + slips.length + '</b>' + (slipMin ? ' (≈ ' + slipMin + ' мин)' : '') + '. Чаще всего: <b>' + esc(top) + '</b>.</div></div>' : '<p class="muted">Пока нет записей. Кнопка на главной — без самобичевания, просто чтобы увидеть причины.</p>');
}

function vSettings() {
  var s = S.settings;
  return '<h1>Ещё</h1>'
    + '<h2>Учёба</h2>'
    + '<div class="row"><label>Новых карточек в день: <b id="v-np">' + s.newPerDay + '</b></label><input type="range" min="0" max="60" step="5" value="' + s.newPerDay + '" data-set="newPerDay"></div>'
    + '<div class="row"><label>Цель дня, карточек: <b id="v-goal">' + s.goal + '</b></label><input type="range" min="5" max="100" step="5" value="' + s.goal + '" data-set="goal"></div>'
    + '<div class="row"><label>Тема</label><select class="inp" data-set="theme"><option value="auto"' + (s.theme === 'auto' ? ' selected' : '') + '>Как в системе</option><option value="light"' + (s.theme === 'light' ? ' selected' : '') + '>Светлая</option><option value="dark"' + (s.theme === 'dark' ? ' selected' : '') + '>Тёмная</option></select></div>'
    + '<h2>Данные</h2><p class="muted sm">Прогресс хранится только в этом браузере. Сделай копию, если меняешь телефон.</p>'
    + '<div class="btns"><button class="btn" data-act="export">💾 Скачать копию</button><label class="btn">📂 Загрузить копию<input type="file" id="imp-file" accept=".json" hidden></label></div>'
    + '<div class="sp"></div><button class="btn ghost danger" data-act="reset">Сбросить весь прогресс</button>'
    + '<p class="muted sm">Loop · интервальное повторение (SM-2), всё работает офлайн.</p>';
}

function vStudy() {
  if (!sess) { location.hash = '#/today'; return ''; }
  if (sess.finished || !sess.q.length) return vSummary();
  var c = sess.q[0], d = deckById(c.deck) || { icon: '', name: '', speak: false };
  var pct = Math.round(sess.done / sess.total * 100);
  var spk = '';
  if (d.speak) { var txt = c.deck === 'en-mistakes' ? c.back.split(' / ')[0] : c.front; spk = '<button class="spk" data-act="speak" data-t="' + esc(txt) + '" title="Произношение">🔊</button>'; }
  var back = '';
  if (sess.shown) {
    back = '<hr><div class="back">' + fmt(c.back) + '</div>' + (c.extra ? '<div class="extra">' + fmt(c.extra) + (d.speak && c.deck !== 'en-mistakes' ? ' <button class="spk sm" data-act="speak" data-t="' + esc(c.extra) + '">🔊</button>' : '') + '</div>' : '');
  }
  var ctl;
  if (!sess.shown) ctl = '<button class="btn primary big" data-act="flip">Показать ответ <small>(пробел)</small></button>';
  else {
    var prev = S.cards[c.id], L = ['Снова', 'Трудно', 'Хорошо', 'Легко'];
    ctl = '<div class="rates">' + L.map(function (l, i) { return '<button class="rate r' + i + '" data-act="rate" data-q="' + i + '"><b>' + l + '</b><small>' + (i === 0 ? 'сейчас' : ivl(sched(prev, i).int)) + '</small></button>'; }).join('') + '</div>';
  }
  return '<div class="study"><div class="sbar"><button class="x" data-act="exit">←</button><div class="bar"><i style="width:' + pct + '%"></i></div><small>' + sess.done + '/' + sess.total + '</small>'
    + (sess.quick ? '<span class="qt" id="qt">' + mmss(sess.endTs - Date.now()) + '</span>' : '') + '</div>'
    + '<div class="fc" data-act="' + (sess.shown ? 'none' : 'flip') + '"><div class="tag">' + d.icon + ' ' + esc(d.name) + '</div><div class="front">' + fmt(c.front) + spk + '</div>' + back + '</div>' + ctl + '</div>';
}
function vSummary() {
  var secs = Math.round((Date.now() - sess.startTs) / 1000), acc = sess.rated ? Math.round(sess.good / Math.max(1, sess.rated) * 100) : 0;
  var q = sess.quick;
  return '<div class="study sum"><div class="big-emoji">' + (q ? '🎉' : '✅') + '</div><h1>' + (q ? 'Это лучше ленты' : 'Готово') + '</h1>'
    + '<p class="muted">' + (q ? 'Пять минут вместо скролла: ты повторил ' + sess.rated + ' карточек. Теперь вернись к делу.' : 'Повторено ' + sess.rated + ' карточек за ' + Math.max(1, Math.round(secs / 60)) + ' мин. Точность ответов: ' + acc + '%.') + '</p>'
    + '<div class="btns center">' + (q ? '<button class="btn primary" data-act="tm-go">⏱ К фокусу</button>' : '<button class="btn primary" data-act="more">+10 новых карточек</button>') + '<button class="btn" data-act="home">На главную</button></div></div>';
}

function render() {
  var v = view(), m = $('#main');
  if (!m) return;
  var html;
  try {
    html = v === 'study' ? vStudy() : v === 'decks' ? vDecks() : v === 'focus' ? vFocus() : v === 'stats' ? vStats() : v === 'settings' ? vSettings() : vToday();
  } catch (e) { html = '<p>Ошибка отображения: ' + esc(e.message) + '</p>'; }
  m.innerHTML = html;
  document.body.classList.toggle('studying', v === 'study');
  var cur = v === 'study' ? 'decks' : v;
  document.querySelectorAll('[data-nav]').forEach(function (a) { a.classList.toggle('on', a.dataset.nav === cur); });
  window.scrollTo(0, 0);
  tmTick();
}

/* ---------- ui helpers ---------- */
var toastT;
function toast(msg) {
  var e = $('#toast'); e.textContent = msg; e.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(function () { e.classList.remove('show'); }, 3200);
}
function modal(html) {
  closeModal();
  var m = document.createElement('div'); m.className = 'modal'; m.id = 'modal';
  m.innerHTML = '<div class="sheet">' + html + '</div>';
  m.addEventListener('click', function (e) { if (e.target === m) closeModal(); });
  document.body.appendChild(m);
}
function closeModal() { var m = $('#modal'); if (m) m.remove(); }
function applyTheme() { document.documentElement.dataset.theme = S.settings.theme; }

var TRIG = ['Скука', 'Усталость', 'Тревога / стресс', 'Откладываю сложное', 'Просто привычка'];
function slipModal() {
  modal('<h2>Залип в ленту</h2><p class="muted sm">Без осуждения. Это просто данные.</p><p><b>Что было до этого?</b></p><div class="chips" id="g-t">'
    + TRIG.map(function (t) { return '<button class="chip" data-pick="t" data-v="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>'
    + '<p><b>Сколько примерно?</b></p><div class="chips" id="g-m">' + [5, 15, 30, 60].map(function (m) { return '<button class="chip" data-pick="m" data-v="' + m + '">' + (m === 60 ? '60+' : m) + ' мин</button>'; }).join('') + '</div>'
    + '<div class="btns"><button class="btn primary" data-act="slipsave">Записать</button><button class="btn ghost" data-act="close">Отмена</button></div>');
}

/* ---------- import parsing ---------- */
function parseRows(text) {
  var rows = [];
  text.split(/\r?\n/).forEach(function (line) {
    if (!line.trim()) return;
    line = line.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '');
    var d = line.indexOf('\t') >= 0 ? '\t' : (line.indexOf(';') >= 0 ? ';' : ',');
    var f = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (ch === d && !q) { f.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    f.push(cur.trim());
    if (f.length >= 2 && f[0] && f[1]) rows.push(f);
  });
  return rows;
}

/* ---------- events ---------- */
document.addEventListener('click', function (e) {
  var pick = e.target.closest('[data-pick]');
  if (pick) { var grp = pick.parentNode; grp.querySelectorAll('.chip').forEach(function (c) { c.classList.remove('on'); }); pick.classList.add('on'); return; }
  if (e.target.closest('[data-stop]')) { e.stopPropagation(); return; }
  var el = e.target.closest('[data-act]');
  if (!el) return;
  var a = el.dataset.act;
  switch (a) {
    case 'start': startSession({}); break;
    case 'quick': startSession({ quick: true, ignoreLimit: true, count: 25 }); break;
    case 'deck': startSession({ deckId: el.dataset.id, ignoreLimit: true, count: 20 }); break;
    case 'more': startSession({ deckId: lastOpts.deckId, ignoreLimit: true, count: 10 }); break;
    case 'flip': if (sess && !sess.shown) { sess.shown = true; render(); } break;
    case 'rate': rate(+el.dataset.q); break;
    case 'exit': sess = null; location.hash = '#/today'; break;
    case 'home': sess = null; location.hash = '#/today'; break;
    case 'tm-go': sess = null; location.hash = '#/focus'; break;
    case 'speak': e.stopPropagation(); speak(el.dataset.t); break;
    case 'tm-start': tmStart(); break;
    case 'tm-pause': tmPause(); break;
    case 'tm-resume': tmResume(); break;
    case 'tm-reset': tmReset(); break;
    case 'tm-mode': S.settings.pomo = +el.dataset.p; S.settings.brk = +el.dataset.b; save(); render(); break;
    case 'slip': slipModal(); break;
    case 'close': closeModal(); break;
    case 'slipsave': {
      var t = $('#g-t .on'), m = $('#g-m .on');
      S.slips.push({ ts: Date.now(), day: today(), trigger: t ? t.dataset.v : 'Не указано', min: m ? +m.dataset.v : 0 });
      save();
      modal('<h2>Записано 👍</h2><p class="muted">Это нормально. Не ругай себя, лучше переключись прямо сейчас: 5 минут карточек вместо ленты.</p><div class="btns"><button class="btn primary" data-act="quick2">📱 5 минут полезного</button><button class="btn ghost" data-act="close">Закрыть</button></div>');
      break;
    }
    case 'quick2': closeModal(); startSession({ quick: true, ignoreLimit: true, count: 25 }); break;
    case 'addcard': {
      var f = $('#nc-f').value.trim(), b = $('#nc-b').value.trim(), x = $('#nc-e').value.trim(), dn = $('#nc-deck').value.trim() || 'Мои карточки';
      if (!f || !b) { toast('Заполни вопрос и ответ'); break; }
      S.custom.push({ deck: dn, front: f, back: b, extra: x }); DK = null; save(); toast('Карточка добавлена'); render();
      break;
    }
    case 'import': {
      var rows = parseRows($('#im-text').value), dn2 = $('#im-deck').value.trim() || 'Импорт';
      if (!rows.length) { toast('Не нашёл карточек. Нужно минимум 2 колонки.'); break; }
      var have = {}; S.custom.forEach(function (c) { have[c.deck + '|' + c.front] = 1; });
      var n = 0;
      rows.forEach(function (r) { if (!have[dn2 + '|' + r[0]]) { S.custom.push({ deck: dn2, front: r[0], back: r[1], extra: r[2] || '' }); n++; } });
      DK = null; save(); toast('Импортировано: ' + n); render();
      break;
    }
    case 'delc': S.custom.splice(+el.dataset.i, 1); DK = null; save(); render(); break;
    case 'export': {
      var blob = new Blob([JSON.stringify(S)], { type: 'application/json' }), link = document.createElement('a');
      link.href = URL.createObjectURL(blob); link.download = 'loop-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(link); link.click(); link.remove(); break;
    }
    case 'reset':
      if (confirm('Удалить весь прогресс, статистику и свои карточки? Это нельзя отменить.')) { S = defaults(); DK = null; save(); applyTheme(); sess = null; location.hash = '#/today'; render(); }
      break;
  }
});
document.addEventListener('change', function (e) {
  var t = e.target;
  if (t.dataset.toggle) { if (t.checked) delete S.off[t.dataset.toggle]; else S.off[t.dataset.toggle] = 1; save(); return; }
  if (t.dataset.planD != null) { S.plans[today()][+t.dataset.planD].d = t.checked; save(); var pt = t.parentNode.querySelector('.pt'); if (pt) pt.classList.toggle('done', t.checked); return; }
  if (t.dataset.set) {
    var k = t.dataset.set; S.settings[k] = k === 'theme' ? t.value : +t.value; save(); if (k === 'theme') applyTheme(); return;
  }
  if (t.id === 'imp-file' && t.files[0]) {
    var r = new FileReader();
    r.onload = function () {
      try { var j = JSON.parse(r.result); if (!j.cards) throw 1; S = Object.assign(defaults(), j); S.settings = Object.assign(defaults().settings, j.settings || {}); DK = null; save(); applyTheme(); toast('Копия загружена'); render(); }
      catch (err) { toast('Не получилось прочитать файл'); }
    };
    r.readAsText(t.files[0]);
  }
});
document.addEventListener('input', function (e) {
  var t = e.target;
  if (t.dataset.planT != null) { S.plans[today()][+t.dataset.planT].t = t.value; save(); return; }
  if (t.dataset.set === 'newPerDay') { $('#v-np').textContent = t.value; }
  if (t.dataset.set === 'goal') { $('#v-goal').textContent = t.value; }
  if (t.dataset.set) { S.settings[t.dataset.set] = +t.value; save(); return; }
  if (t.id === 'search') {
    var q = t.value.trim().toLowerCase(), box = $('#results');
    if (q.length < 2) { box.innerHTML = ''; return; }
    var res = [];
    allDecks().forEach(function (d) { d.cards.forEach(function (c) { if (res.length < 40 && (c.front + ' ' + c.back + ' ' + c.extra).toLowerCase().indexOf(q) >= 0) res.push([d, c]); }); });
    box.innerHTML = res.length ? res.map(function (r) { return '<div class="sr"><b>' + esc(r[1].front) + '</b><span>' + esc(r[1].back) + '</span><small class="muted">' + esc(r[0].name) + '</small></div>'; }).join('') : '<p class="muted">Ничего не найдено</p>';
  }
});
document.addEventListener('keydown', function (e) {
  if (!sess || view() !== 'study' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (sess.finished) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!sess.shown) { sess.shown = true; render(); } }
  else if (sess.shown && '1234'.indexOf(e.key) >= 0 && e.key) rate(+e.key - 1);
  else if (e.key === 'Escape') { sess = null; location.hash = '#/today'; }
});
window.addEventListener('hashchange', function () { if (view() !== 'study' && sess && !sess.finished && !sess.rated) sess = null; render(); });

/* ---------- boot ---------- */
function boot() {
  applyTheme();
  var nav = NAV.map(function (n) { return '<a href="#/' + n[0] + '" data-nav="' + n[0] + '"><span>' + n[1] + '</span><em>' + n[2] + '</em></a>'; }).join('');
  document.body.innerHTML = '<div class="app"><nav class="nav"><div class="brand">🔁 Loop</div>' + nav + '</nav><main id="main"></main></div><a id="chip" href="#/focus" hidden></a><div id="toast"></div>';
  render();
  setInterval(tmTick, 500);
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
