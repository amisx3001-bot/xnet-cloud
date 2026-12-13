'use strict';
/* ============================================================
   Aura OS 0.1 «Dawn» — операционная система виртуального телефона
   PhoneOS · работает локально, без облака и без зависимостей
   ============================================================ */

(() => {

/* ---------- утилиты ---------- */

const $ = (sel, root = document) => (root || document).querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const fmtHM = (d) => d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const fmtDateLong = (d) => d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
const greeting = (h) => (h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер');

function fmtTs(ts) {
  const d = new Date(ts);
  const same = d.toDateString() === new Date().toDateString();
  return same
    ? d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

/* ---------- состояние ---------- */

const KEY = 'auraos.v0.1';

const DEFAULT_STATE = {
  theme: 'dark',
  accent: 'cyan',
  wallpaper: 'aurora',
  sound: true,
  brightness: 100,
  notes: [
    { id: 1, title: 'Добро пожаловать в Aura OS', body: 'Это твои заметки.\nВсё хранится локально — облака нет.', ts: Date.now() },
    { id: 2, title: 'Список дел', body: '1. Потыкать терминал\n2. Позвонить маме\n3. Сменить обои', ts: Date.now() },
  ],
  threads: null,
  unread: { mama: 0, team: 0, ghost: 0 },
};

const SEED_THREADS = {
  mama: [
    { me: false, t: 'Привет, солнышко! Как дела?', ts: Date.now() - 3600e3 },
    { me: true, t: 'Привет! Только собрал новую ОС 😄', ts: Date.now() - 3500e3 },
    { me: false, t: 'Опять собираешь? Поешь сначала!', ts: Date.now() - 3400e3 },
  ],
  team: [
    { me: false, t: 'Ребят, сборка 0.1 готова', ts: Date.now() - 86400e3 },
    { me: true, t: 'Запускаю виртуалку, смотрю как работает', ts: Date.now() - 86000e3 },
  ],
  ghost: [
    { me: false, t: 'ERROR 404: human not found', ts: Date.now() - 7200e3 },
  ],
};

const CONTACTS = [
  { id: 'mama', name: 'Мама', emoji: '💐', num: '+7 900 123-45-67' },
  { id: 'team', name: 'Команда Aura', emoji: '🚀', num: '+7 911 000-01-01' },
  { id: 'ghost', name: '404', emoji: '🤖', num: '404' },
];

const REPLIES = {
  mama: ['Позвони, как освободишься ❤️', 'Не забудь поесть!', 'Я тобой горжусь 😊', 'Опять кодишь до ночи?'],
  team: ['Принято, выкатываем', 'Плюсую к релизу 🚀', 'Баг-трекер закрыт, всё чисто', 'Гоняю тесты на стейдже'],
  ghost: ['beep... boop...', 'I dream in electric sheep.', 'Скоро вернусь. Может быть.', '404: ответ не найден'],
};

const ACCENTS = {
  cyan: '#22d3ee',
  violet: '#a78bfa',
  pink: '#f472b6',
  green: '#34d399',
  orange: '#fb923c',
};

const WALLPAPERS = [
  { id: 'aurora', name: 'Аврора', css: "url('assets/wallpapers/aurora.jpg')" },
  { id: 'dawn', name: 'Рассвет', css: "url('assets/wallpapers/dawn.jpg')" },
  { id: 'cosmos', name: 'Космос', css: 'radial-gradient(120% 90% at 50% 115%, #312e81 0%, #1e1b4b 45%, #030712 100%)' },
  { id: 'mint', name: 'Мята', css: 'linear-gradient(165deg, #a7f3d0 0%, #67e8f9 45%, #818cf8 100%)' },
];

function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return Object.assign({}, DEFAULT_STATE, JSON.parse(raw));
  } catch (e) { /* повреждённые данные — стартуем с нуля */ }
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

let state = loadState();

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* приватный режим */ }
}

/* ---------- DOM ---------- */

const device = $('#device');
const lock = $('#lockScreen');
const appBody = $('#appBody');

/* ---------- применение настроек ---------- */

function applyAll() {
  device.dataset.theme = state.theme;
  device.dataset.accent = state.accent;
  const wp = WALLPAPERS.find((w) => w.id === state.wallpaper) || WALLPAPERS[0];
  $('#wallpaper').style.backgroundImage = wp.css;
  device.style.setProperty('--dim', String(Math.max(0, (100 - state.brightness) / 140)));
}

function setTheme(v) {
  if (v !== 'dark' && v !== 'light') return false;
  state.theme = v; save(); applyAll(); syncCC(); rerenderIfOpen('settings');
  return true;
}

function setAccent(v) {
  if (!ACCENTS[v]) return false;
  state.accent = v; save(); applyAll(); syncCC(); rerenderIfOpen('settings');
  return true;
}

function setWallpaper(v) {
  if (!WALLPAPERS.find((w) => w.id === v)) return false;
  state.wallpaper = v; save(); applyAll(); rerenderIfOpen('gallery');
  return true;
}

function rerenderIfOpen(id) {
  if (currentApp !== id) return;
  const b = $('#appBody');
  if (!b) return;
  b.innerHTML = '';
  APPS[id].render(b);
}

/* ---------- часы, статус-бар, виджет ---------- */

function tickClock() {
  const now = new Date();
  const hm = fmtHM(now);
  $('#sbTime').textContent = hm;
  $('#lockTime').textContent = hm;
  const dl = fmtDateLong(now);
  $('#lockDate').textContent = dl;
  $('#wTime').textContent = hm;
  $('#wDate').textContent = dl;
  $('#wHello').textContent = greeting(now.getHours()) + ', гость ✨';
  if (currentApp === 'clock') {
    const t = $('#clTime');
    if (t) t.textContent = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const d = $('#clDate');
    if (d) d.textContent = now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
}

/* ---------- блокировка ---------- */

function unlock() {
  lock.style.transition = 'transform .42s cubic-bezier(.32,.72,0,1), opacity .42s';
  lock.style.transform = 'translateY(-108%)';
  lock.style.opacity = '0.35';
  lock.style.pointerEvents = 'none';
  lock.setAttribute('aria-hidden', 'true');
}

function relock() {
  lock.style.pointerEvents = '';
  lock.style.transition = 'transform .42s cubic-bezier(.32,.72,0,1), opacity .42s';
  lock.style.transform = 'translateY(0)';
  lock.style.opacity = '1';
  lock.removeAttribute('aria-hidden');
}

function wireLock() {
  let dragging = false, startY = 0, startedAt = 0;

  lock.addEventListener('pointerdown', (e) => {
    if (lock.style.pointerEvents === 'none') return;
    dragging = true; startY = e.clientY; startedAt = Date.now();
    lock.style.transition = 'none';
    try { lock.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  });

  lock.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dy = e.clientY - startY;
    const shift = dy < 0 ? dy : dy * 0.25;
    lock.style.transform = 'translateY(' + shift + 'px)';
    lock.style.opacity = String(Math.max(0.35, 1 + (dy < 0 ? dy / 700 : 0)));
  });

  const finish = (e) => {
    if (!dragging) return;
    dragging = false;
    const dy = e.clientY - startY;
    const quick = Date.now() - startedAt < 400;
    lock.style.transition = 'transform .42s cubic-bezier(.32,.72,0,1), opacity .42s';
    if (dy < -80 || (Math.abs(dy) < 12 && quick)) {
      unlock();
    } else {
      lock.style.transform = 'translateY(0)';
      lock.style.opacity = '1';
    }
  };

  lock.addEventListener('pointerup', finish);
  lock.addEventListener('pointercancel', () => {
    if (!dragging) return;
    dragging = false;
    lock.style.transition = 'transform .42s cubic-bezier(.32,.72,0,1), opacity .42s';
    lock.style.transform = 'translateY(0)';
    lock.style.opacity = '1';
  });
}

/* ---------- приложения: реестр ---------- */

const APPS = {
  phone: { name: 'Телефон', glyph: '📞', grad: 'linear-gradient(160deg,#4ade80,#16a34a)', render: renderPhone },
  messages: { name: 'Сообщения', glyph: '💬', grad: 'linear-gradient(160deg,#60a5fa,#2563eb)', render: renderMessages },
  notes: { name: 'Заметки', glyph: '📝', grad: 'linear-gradient(160deg,#fde047,#f59e0b)', render: renderNotes },
  settings: { name: 'Настройки', glyph: '⚙️', grad: 'linear-gradient(160deg,#cbd5e1,#64748b)', render: renderSettings },
  calc: { name: 'Калькулятор', glyph: '🧮', grad: 'linear-gradient(160deg,#c4b5fd,#7c3aed)', render: renderCalc, bleed: true },
  clock: { name: 'Часы', glyph: '⏰', grad: 'linear-gradient(160deg,#fca5a5,#dc2626)', render: renderClock },
  gallery: { name: 'Галерея', glyph: '🌄', grad: 'linear-gradient(160deg,#f9a8d4,#db2777)', render: renderGallery },
  terminal: { name: 'Терминал', glyph: '⌨️', grad: 'linear-gradient(160deg,#334155,#020617)', render: renderTerminal, bleed: true },
};

const GRID_ORDER = ['phone', 'messages', 'notes', 'settings', 'calc', 'clock', 'gallery', 'terminal'];
const DOCK_ORDER = ['phone', 'messages', 'notes', 'settings'];

let currentApp = null;

function iconBtn(id, withLabel) {
  const a = APPS[id];
  const b = document.createElement('button');
  b.className = 'app-cell';
  b.type = 'button';
  b.setAttribute('aria-label', a.name);
  b.innerHTML =
    '<span class="app-ic" style="background:' + a.grad + '">' +
    '<span>' + a.glyph + '</span>' +
    '<span class="badge" data-badge="' + id + '" hidden>0</span>' +
    '</span>' +
    (withLabel ? '<span class="app-label">' + a.name + '</span>' : '');
  b.addEventListener('click', () => openApp(id));
  return b;
}

function buildHome() {
  const grid = $('#appGrid');
  grid.innerHTML = '';
  GRID_ORDER.forEach((id) => grid.appendChild(iconBtn(id, true)));
  const dock = $('#dock');
  dock.innerHTML = '';
  DOCK_ORDER.forEach((id) => dock.appendChild(iconBtn(id, false)));
}

function refreshBadges() {
  const total = Object.values(state.unread || {}).reduce((a, b) => a + b, 0);
  document.querySelectorAll('[data-badge="messages"]').forEach((el) => {
    el.hidden = total === 0;
    el.textContent = total > 9 ? '9+' : String(total);
  });
}

/* ---------- открытие/закрытие приложения ---------- */

function openApp(id, arg) {
  const app = APPS[id];
  if (!app) return;
  closeCC();
  currentApp = id;
  if (id === 'messages') msgView = { mode: 'list', cid: null };
  if (id === 'notes') noteView = { mode: 'list', id: null };
  if (id === 'gallery') galView = { mode: 'grid', id: null };
  $('#appTitle').textContent = app.name;
  appBody.className = 'app-body' + (app.bleed ? ' bleed' : '');
  appBody.scrollTop = 0;
  appBody.innerHTML = '';
  app.render(appBody, arg);
  $('#appScreen').classList.add('open');
  device.classList.add('in-app');
}

function closeApp() {
  if (!currentApp) return;
  currentApp = null;
  $('#appScreen').classList.remove('open');
  device.classList.remove('in-app');
  setTimeout(() => {
    if (!currentApp) { appBody.innerHTML = ''; appBody.className = 'app-body'; }
  }, 420);
}

/* ---------- уведомления ---------- */

let notifTimer = null;

function showNotif(icon, title, body, onClick) {
  const n = $('#notif');
  $('#notifIcon').textContent = icon;
  $('#notifTitle').textContent = title;
  $('#notifBody').textContent = body;
  n.classList.add('show');
  n.onclick = () => {
    n.classList.remove('show');
    clearTimeout(notifTimer);
    if (onClick) onClick();
  };
  clearTimeout(notifTimer);
  notifTimer = setTimeout(() => n.classList.remove('show'), 4200);
}

/* ============================================================
   ПРИЛОЖЕНИЯ
   ============================================================ */

/* ---------- Телефон ---------- */

const KEYS = [
  ['1', ''], ['2', 'ABC'], ['3', 'DEF'],
  ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'],
  ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'],
  ['*', ''], ['0', '+'], ['#', ''],
];

let dialNum = '';

function renderPhone(body) {
  body.className = 'app-body';
  dialNum = '';
  body.innerHTML =
    '<div class="dial">' +
      '<div class="dial-num">' +
        '<div id="dialVal" class="ph">Введите номер</div>' +
        '<div id="dialWho"></div>' +
      '</div>' +
      '<div class="chips" id="dialChips">' +
        CONTACTS.map((c) => '<button type="button" class="chip" data-num="' + esc(c.num) + '"><span>' + c.emoji + '</span>' + esc(c.name) + '</button>').join('') +
      '</div>' +
      '<div class="dial-pad">' +
        KEYS.map(([k, sub]) => '<button type="button" class="dkey" data-k="' + k + '"><span>' + k + (sub ? '<small>' + sub + '</small>' : '') + '</span></button>').join('') +
      '</div>' +
      '<div class="dial-row">' +
        '<span></span>' +
        '<button type="button" class="dial-call" id="dialCall" aria-label="Позвонить">📞</button>' +
        '<button type="button" class="dial-del" id="dialDel" aria-label="Стереть">⌫</button>' +
      '</div>' +
    '</div>';

  const update = () => {
    const val = $('#dialVal'), who = $('#dialWho');
    if (!dialNum) {
      val.textContent = 'Введите номер';
      val.classList.add('ph');
      who.textContent = '';
    } else {
      val.textContent = dialNum;
      val.classList.remove('ph');
      const c = CONTACTS.find((x) => x.num === dialNum);
      who.textContent = c ? c.name : '';
    }
  };

  $('.dial-pad', body).addEventListener('click', (e) => {
    const k = e.target.closest('[data-k]');
    if (!k || dialNum.length >= 16) return;
    dialNum += k.dataset.k;
    update();
  });

  $('#dialChips', body).addEventListener('click', (e) => {
    const c = e.target.closest('[data-num]');
    if (!c) return;
    dialNum = c.dataset.num;
    update();
  });

  $('#dialDel', body).addEventListener('click', () => { dialNum = dialNum.slice(0, -1); update(); });
  $('#dialCall', body).addEventListener('click', () => { if (dialNum) startCall(dialNum); });
}

/* ---------- Вызов ---------- */

let callOpen = false;
let callTimeout = null;
let callInterval = null;
let callSeconds = 0;

function mmss(sec) {
  return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
}

function startCall(num) {
  const c = CONTACTS.find((x) => x.num === num);
  callOpen = true;
  $('#callName').textContent = c ? c.name : num;
  $('#callNum').textContent = num;
  $('#callStatus').textContent = 'Вызов…';
  $('#callTimer').textContent = '00:00';
  $('#callOverlay').classList.add('show');
  clearTimeout(callTimeout);
  clearInterval(callInterval);
  callTimeout = setTimeout(() => {
    $('#callStatus').textContent = 'Соединение установлено';
    callSeconds = 0;
    callInterval = setInterval(() => {
      callSeconds += 1;
      $('#callTimer').textContent = mmss(callSeconds);
    }, 1000);
  }, 1600);
}

function endCall() {
  clearTimeout(callTimeout);
  clearInterval(callInterval);
  callOpen = false;
  $('#callOverlay').classList.remove('show');
}

function wireCall() {
  $('#callEnd').addEventListener('click', endCall);
  ['callMute', 'callPad', 'callSpk'].forEach((id) => {
    $('#' + id).addEventListener('click', (e) => e.currentTarget.classList.toggle('on'));
  });
}

/* ---------- Сообщения ---------- */

let msgView = { mode: 'list', cid: null };

function renderMessages(body) {
  if (msgView.mode === 'thread' && msgView.cid) drawThread(body, msgView.cid);
  else drawList(body);
}

function drawList(body) {
  body.className = 'app-body';
  const rows = CONTACTS.map((c) => {
    const th = state.threads[c.id] || [];
    const last = th[th.length - 1];
    const un = state.unread[c.id] || 0;
    const prev = last ? (last.me ? 'Вы: ' : '') + last.t : 'Нет сообщений';
    return '<button type="button" class="row mrow" data-cid="' + c.id + '">' +
      '<span class="avatar">' + c.emoji + '</span>' +
      '<span class="thread-meta">' +
        '<span class="t-name">' + esc(c.name) + '</span>' +
        '<span class="t-prev">' + esc(prev) + '</span>' +
      '</span>' +
      '<span class="t-side">' +
        '<span class="t-time">' + (last ? fmtTs(last.ts) : '') + '</span>' +
        (un ? '<span class="mini-badge">' + un + '</span>' : '') +
      '</span>' +
    '</button>';
  }).join('');
  body.innerHTML = rows + '<div class="muted center small" style="margin-top:14px">Сообщения хранятся только на этом устройстве</div>';

  body.addEventListener('click', (e) => {
    const r = e.target.closest('[data-cid]');
    if (r) openThread(r.dataset.cid);
  });
}

function openThread(cid) {
  msgView = { mode: 'thread', cid };
  state.unread[cid] = 0;
  save();
  refreshBadges();
  rerenderMessages();
}

function rerenderMessages() {
  if (currentApp !== 'messages') return;
  const b = $('#appBody');
  b.innerHTML = '';
  renderMessages(b);
}

function paintBubbles() {
  const wrap = $('#bubbles');
  if (!wrap || !msgView.cid) return;
  const th = state.threads[msgView.cid] || [];
  wrap.innerHTML = th.map((m) => '<div class="bub ' + (m.me ? 'me' : 'them') + '">' + esc(m.t) + '</div>').join('');
  wrap.scrollTop = wrap.scrollHeight;
}

function drawThread(body, cid) {
  body.className = 'app-body fill';
  const c = CONTACTS.find((x) => x.id === cid);
  body.innerHTML =
    '<div class="thread">' +
      '<div class="th-head">' +
        '<button type="button" class="back" aria-label="Назад">‹</button>' +
        '<span class="avatar sm">' + c.emoji + '</span>' +
        '<span><b>' + esc(c.name) + '</b><small>' + esc(c.num) + '</small></span>' +
      '</div>' +
      '<div class="bubbles" id="bubbles"></div>' +
      '<div class="chat-in">' +
        '<input id="chatIn" type="text" placeholder="Сообщение" autocomplete="off" maxlength="4000">' +
        '<button type="button" class="send" id="chatSend" aria-label="Отправить">➤</button>' +
      '</div>' +
    '</div>';
  paintBubbles();

  $('.back', body).addEventListener('click', () => {
    msgView = { mode: 'list', cid: null };
    rerenderMessages();
  });

  const input = $('#chatIn', body);
  const send = () => {
    const t = input.value.trim();
    if (!t) return;
    (state.threads[cid] = state.threads[cid] || []).push({ me: true, t, ts: Date.now() });
    input.value = '';
    save();
    paintBubbles();
    setTimeout(() => autoReply(cid), 800 + Math.random() * 1000);
  };
  $('#chatSend', body).addEventListener('click', send);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
}

function autoReply(cid) {
  const pool = REPLIES[cid];
  const t = pool[Math.floor(Math.random() * pool.length)];
  (state.threads[cid] = state.threads[cid] || []).push({ me: false, t, ts: Date.now() });

  const viewing = currentApp === 'messages' && msgView.mode === 'thread' && msgView.cid === cid;
  if (viewing) {
    paintBubbles();
  } else {
    state.unread[cid] = (state.unread[cid] || 0) + 1;
    const c = CONTACTS.find((x) => x.id === cid);
    showNotif(c.emoji, c.name, t, () => { openApp('messages'); openThread(cid); });
    if (currentApp === 'messages' && msgView.mode === 'list') rerenderMessages();
  }
  save();
  refreshBadges();
}

/* ---------- Калькулятор ---------- */

let cCur = '0', cPrev = null, cOp = null, cFresh = true;

function calcEval() {
  const a = cPrev, b = parseFloat(cCur);
  if (a === null || isNaN(a) || isNaN(b)) return NaN;
  let r;
  if (cOp === '+') r = a + b;
  else if (cOp === '-') r = a - b;
  else if (cOp === '×') r = a * b;
  else if (cOp === '÷') r = b === 0 ? NaN : a / b;
  else return b;
  if (!isFinite(r)) return NaN;
  return parseFloat(r.toPrecision(12));
}

function calcShow() {
  const el = $('#calcDisp');
  if (!el) return;
  el.textContent = cCur;
  el.className = 'calc-disp' + (cCur.length > 11 ? ' sm' : cCur.length > 8 ? ' mid' : '');
}

function calcPress(k) {
  const isDigit = (k >= '0' && k <= '9') || k === '.';
  if (isDigit) {
    if (k === '.') {
      if (cFresh) { cCur = '0.'; cFresh = false; }
      else if (!cCur.includes('.')) cCur += '.';
    } else if (cFresh) {
      cCur = k; cFresh = false;
    } else {
      if (cCur.replace(/[-.]/g, '').length >= 10) return;
      cCur = cCur === '0' ? k : cCur + k;
    }
  } else if (k === '+' || k === '-' || k === '×' || k === '÷') {
    if (cOp && !cFresh) {
      const r = calcEval();
      cCur = isNaN(r) ? 'Ошибка' : String(r);
    }
    cPrev = cCur === 'Ошибка' ? null : parseFloat(cCur);
    cOp = k;
    cFresh = true;
  } else if (k === '=') {
    if (cOp) {
      const r = calcEval();
      cCur = isNaN(r) ? 'Ошибка' : String(r);
      cOp = null; cPrev = null; cFresh = true;
    }
  } else if (k === 'C') {
    cCur = '0'; cPrev = null; cOp = null; cFresh = true;
  } else if (k === '±') {
    if (cCur !== '0' && cCur !== 'Ошибка') cCur = cCur.startsWith('-') ? cCur.slice(1) : '-' + cCur;
  } else if (k === '%') {
    if (cCur !== 'Ошибка') cCur = String(parseFloat(cCur) / 100);
  }
  calcShow();
}

function renderCalc(body) {
  body.className = 'app-body bleed';
  cCur = '0'; cPrev = null; cOp = null; cFresh = true;
  const pad = [
    ['C', 'fn'], ['±', 'fn'], ['%', 'fn'], ['÷', 'op'],
    ['7', ''], ['8', ''], ['9', ''], ['×', 'op'],
    ['4', ''], ['5', ''], ['6', ''], ['-', 'op'],
    ['1', ''], ['2', ''], ['3', ''], ['+', 'op'],
    ['0', 'zero'], ['.', ''], ['=', 'op'],
  ];
  body.innerHTML =
    '<div class="calc">' +
      '<div class="calc-disp" id="calcDisp">0</div>' +
      '<div class="calc-pad">' +
        pad.map(([k, cls]) => '<button type="button" class="cb ' + cls + '" data-k="' + k + '">' + k + '</button>').join('') +
      '</div>' +
    '</div>';
  $('.calc-pad', body).addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]');
    if (b) calcPress(b.dataset.k);
  });
}

/* ---------- Часы / секундомер ---------- */

const sw = { run: false, base: 0, acc: 0, timer: null, laps: [] };
const swTotal = () => sw.acc + (sw.run ? Date.now() - sw.base : 0);

function fmtSw(ms) {
  const m = Math.floor(ms / 60000);
  const s = Math.floor(ms / 1000) % 60;
  const t = Math.floor(ms / 100) % 10;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + t;
}

function swPaint() {
  const el = $('#swTime');
  if (el) el.textContent = fmtSw(swTotal());
  const laps = $('#swLaps');
  if (laps) {
    laps.innerHTML = sw.laps.map((v, i) =>
      '<div class="lap"><span>Круг ' + (sw.laps.length - i) + '</span><span>' + fmtSw(v) + '</span></div>'
    ).join('');
  }
}

function renderClock(body) {
  body.className = 'app-body';
  const now = new Date();
  body.innerHTML =
    '<div class="clock-wrap">' +
      '<div class="clock-big" id="clTime">' + now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '</div>' +
      '<div class="clock-date" id="clDate">' + now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + '</div>' +
      '<div class="sw-card">' +
        '<div class="sec-title">Секундомер</div>' +
        '<div class="sw-time" id="swTime">' + fmtSw(swTotal()) + '</div>' +
        '<div class="sw-btns">' +
          '<button type="button" class="btn ghost sm" id="swLap">Круг</button>' +
          '<button type="button" class="btn sm" id="swStart">' + (sw.run ? 'Стоп' : 'Старт') + '</button>' +
          '<button type="button" class="btn ghost sm" id="swReset">Сброс</button>' +
        '</div>' +
        '<div class="laps" id="swLaps"></div>' +
      '</div>' +
    '</div>';
  swPaint();

  $('#swStart', body).addEventListener('click', (e) => {
    if (sw.run) {
      sw.acc += Date.now() - sw.base;
      sw.run = false;
      clearInterval(sw.timer);
      e.target.textContent = 'Старт';
    } else {
      sw.run = true;
      sw.base = Date.now();
      sw.timer = setInterval(swPaint, 80);
      e.target.textContent = 'Стоп';
    }
  });
  $('#swLap', body).addEventListener('click', () => {
    if (!sw.run) return;
    sw.laps.unshift(swTotal());
    swPaint();
  });
  $('#swReset', body).addEventListener('click', () => {
    clearInterval(sw.timer);
    sw.run = false; sw.acc = 0; sw.laps = [];
    const st = $('#swStart');
    if (st) st.textContent = 'Старт';
    swPaint();
  });
}

/* ---------- Заметки ---------- */

let noteView = { mode: 'list', id: null };
let noteSaveTimer = null;

function renderNotes(body) {
  if (noteView.mode === 'edit' && noteView.id !== null) drawNoteEditor(body, noteView.id);
  else drawNotesList(body);
}

function drawNotesList(body) {
  body.className = 'app-body';
  const items = (state.notes || []).slice().sort((a, b) => b.ts - a.ts);
  const head =
    '<div style="display:flex;align-items:center;justify-content:space-between;margin:2px 2px 12px">' +
      '<span class="muted">' + items.length + ' шт.</span>' +
      '<button type="button" class="btn sm" id="noteNew">＋ Новая</button>' +
    '</div>';
  const list = items.length
    ? items.map((n) =>
        '<button type="button" class="row note-item" data-id="' + n.id + '">' +
          '<span class="grow">' +
            '<b>' + esc(n.title || 'Без названия') + '</b>' +
            '<span class="t-prev muted">' + esc((n.body || '').split('\n')[0] || 'Пустая заметка') + '</span>' +
          '</span>' +
          '<span class="t-time">' + new Date(n.ts).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' }) + '</span>' +
        '</button>'
      ).join('')
    : '<div class="empty">Пока заметок нет.<br>Создай первую — она останется на устройстве.</div>';

  body.innerHTML = head + list;

  $('#noteNew', body).addEventListener('click', () => {
    const n = { id: Date.now(), title: '', body: '', ts: Date.now() };
    state.notes = state.notes || [];
    state.notes.push(n);
    save();
    noteView = { mode: 'edit', id: n.id };
    rerenderNotes();
  });
  body.addEventListener('click', (e) => {
    const r = e.target.closest('[data-id]');
    if (r) { noteView = { mode: 'edit', id: Number(r.dataset.id) }; rerenderNotes(); }
  });
}

function rerenderNotes() {
  if (currentApp !== 'notes') return;
  const b = $('#appBody');
  b.innerHTML = '';
  renderNotes(b);
}

function drawNoteEditor(body, id) {
  body.className = 'app-body fill';
  const n = (state.notes || []).find((x) => x.id === id);
  if (!n) { noteView = { mode: 'list', id: null }; drawNotesList(body); return; }

  body.innerHTML =
    '<div class="note-ed">' +
      '<div class="ed-top">' +
        '<button type="button" class="back" aria-label="Назад">‹</button>' +
        '<span class="spacer"></span>' +
        '<button type="button" class="btn danger sm" id="noteDel">Удалить</button>' +
      '</div>' +
      '<input class="note-title" id="noteTitle" placeholder="Заголовок" maxlength="80" value="' + esc(n.title) + '">' +
      '<textarea class="note-body" id="noteText" placeholder="Текст заметки…" maxlength="8000">' + esc(n.body) + '</textarea>' +
      '<div class="note-meta" id="noteMeta">Изменено: ' + new Date(n.ts).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '</div>' +
    '</div>';

  const persist = () => {
    n.title = $('#noteTitle', body).value;
    n.body = $('#noteText', body).value;
    n.ts = Date.now();
    save();
    const meta = $('#noteMeta', body);
    if (meta) meta.textContent = 'Изменено: ' + new Date(n.ts).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };
  const schedule = () => { clearTimeout(noteSaveTimer); noteSaveTimer = setTimeout(persist, 400); };

  $('#noteTitle', body).addEventListener('input', schedule);
  $('#noteText', body).addEventListener('input', schedule);
  $('.back', body).addEventListener('click', () => { persist(); noteView = { mode: 'list', id: null }; rerenderNotes(); });
  $('#noteDel', body).addEventListener('click', () => {
    state.notes = (state.notes || []).filter((x) => x.id !== id);
    save();
    noteView = { mode: 'list', id: null };
    rerenderNotes();
  });
}

/* ---------- Галерея ---------- */

let galView = { mode: 'grid', id: null };

function renderGallery(body) {
  if (galView.mode === 'prev' && galView.id) drawGalPrev(body, galView.id);
  else drawGalGrid(body);
}

function drawGalGrid(body) {
  body.className = 'app-body';
  body.innerHTML =
    '<div class="gal-grid">' +
      WALLPAPERS.map((w) =>
        '<button type="button" class="gal-t" data-w="' + w.id + '" style="background:' + w.css + '">' +
          (state.wallpaper === w.id ? '<span class="gal-cur">Активные</span>' : '') +
          '<span class="gal-name">' + w.name + '</span>' +
        '</button>'
      ).join('') +
    '</div>' +
    '<div class="muted center small" style="margin-top:14px">Обои и градиенты · офлайн</div>';

  body.addEventListener('click', (e) => {
    const t = e.target.closest('[data-w]');
    if (t) { galView = { mode: 'prev', id: t.dataset.w }; rerenderGallery(); }
  });
}

function rerenderGallery() {
  if (currentApp !== 'gallery') return;
  const b = $('#appBody');
  b.innerHTML = '';
  renderGallery(b);
}

function drawGalPrev(body, id) {
  body.className = 'app-body fill';
  const w = WALLPAPERS.find((x) => x.id === id) || WALLPAPERS[0];
  body.innerHTML =
    '<div class="gal-prev">' +
      '<div class="gal-img" style="background:' + w.css + '"></div>' +
      '<button type="button" class="back" aria-label="Назад">‹</button>' +
      '<div class="gal-bar">' +
        '<span class="grow"><b>' + w.name + '</b><small>' + (state.wallpaper === w.id ? 'Сейчас используются' : 'Обои экрана') + '</small></span>' +
        '<button type="button" class="btn sm" id="galSet">' + (state.wallpaper === w.id ? '✓ Установлены' : 'Установить') + '</button>' +
      '</div>' +
    '</div>';

  $('.back', body).addEventListener('click', () => { galView = { mode: 'grid', id: null }; rerenderGallery(); });
  $('#galSet', body).addEventListener('click', () => {
    setWallpaper(w.id);
    showNotif('🖼️', 'Aura OS', 'Обои «' + w.name + '» установлены', null);
  });
}

/* ---------- Терминал ---------- */

function printLine(out, text, cls) {
  const div = document.createElement('div');
  if (cls) div.className = cls;
  div.textContent = text;
  out.appendChild(div);
}

function printHTML(out, html) {
  const div = document.createElement('div');
  div.innerHTML = html;
  out.appendChild(div);
}

function neofetchHTML() {
  return '<div class="neofetch"><img src="assets/icon.png" alt=""><div class="info">' +
    '<b>guest</b>@<b>aura-one</b><br>' +
    '──────────────────<br>' +
    '<b>ОС:</b> Aura OS 0.1 (Dawn)<br>' +
    '<b>Ядро:</b> WebKernel 1.0<br>' +
    '<b>Оболочка:</b> aura-sh<br>' +
    '<b>Устройство:</b> Aura One (виртуальное)<br>' +
    '<b>Тема:</b> ' + state.theme + ' / ' + state.accent + '<br>' +
    '<b>Память:</b> 42MiB / 128MiB<br>' +
    '</div></div>';
}

const HELP_TEXT =
  'Доступные команды:\n' +
  '  help                 — эта справка\n' +
  '  about / neofetch     — о системе\n' +
  '  apps                 — список приложений\n' +
  '  open <id>            — открыть приложение\n' +
  '  theme <dark|light>   — сменить тему\n' +
  '  accent <цвет>        — cyan violet pink green orange\n' +
  '  wallpaper <имя>      — aurora dawn cosmos mint\n' +
  '  date                 — текущая дата и время\n' +
  '  whoami               — текущий пользователь\n' +
  '  uname                — о ядре\n' +
  '  echo <текст>         — повторить текст\n' +
  '  clear                — очистить экран\n' +
  '  exit                 — закрыть терминал';

function runCmd(out, raw) {
  const parts = raw.split(/\s+/).filter(Boolean);
  const cmd = (parts[0] || '').toLowerCase();
  const arg = parts.slice(1).join(' ');
  if (!cmd) return;

  switch (cmd) {
    case 'help':
      printLine(out, HELP_TEXT, 't-ok');
      break;
    case 'about':
    case 'neofetch':
      printHTML(out, neofetchHTML());
      break;
    case 'apps':
      printLine(out, GRID_ORDER.map((id) => '  ' + id.padEnd(10) + ' — ' + APPS[id].name).join('\n'), 't-acc');
      break;
    case 'open': {
      const id = arg.toLowerCase();
      if (!APPS[id]) printLine(out, 'приложение не найдено: ' + (arg || '?'), 't-err');
      else if (id === 'terminal') printLine(out, 'терминал уже открыт', 't-dim');
      else { printLine(out, 'открываю ' + APPS[id].name + '…', 't-dim'); openApp(id); }
      break;
    }
    case 'theme':
      printLine(out, setTheme(arg) ? 'тема: ' + arg : 'используй: theme dark | theme light', setTheme(arg) ? 't-ok' : 't-err');
      break;
    case 'accent':
      printLine(out, setAccent(arg) ? 'акцент: ' + arg : 'цвета: ' + Object.keys(ACCENTS).join(', '), ACCENTS[arg] ? 't-ok' : 't-err');
      break;
    case 'wallpaper':
      printLine(out, setWallpaper(arg) ? 'обои: ' + arg : 'варианты: ' + WALLPAPERS.map((w) => w.id).join(', '), WALLPAPERS.find((w) => w.id === arg) ? 't-ok' : 't-err');
      break;
    case 'date':
      printLine(out, new Date().toLocaleString('ru-RU'), 't-ok');
      break;
    case 'whoami':
      printLine(out, 'guest@aura', 't-ok');
      break;
    case 'uname':
      printLine(out, 'AuraOS aura 0.1-Dawn WebKernel 1.0 x86_64', 't-ok');
      break;
    case 'echo':
      printLine(out, arg, 't-ok');
      break;
    case 'sudo':
      printLine(out, 'у тебя нет прав. и не будет.', 't-err');
      break;
    case 'rm':
      printLine(out, 'отказ. данные локальные и ценные.', 't-err');
      break;
    case 'clear':
      out.innerHTML = '';
      break;
    case 'exit':
      printLine(out, 'до встречи 👋', 't-dim');
      closeApp();
      break;
    default:
      printLine(out, 'команда не найдена: ' + cmd + ' — попробуй help', 't-err');
  }
}

function renderTerminal(body) {
  body.className = 'app-body bleed';
  body.innerHTML =
    '<div class="term">' +
      '<div class="term-out" id="termOut"></div>' +
      '<div class="term-in">' +
        '<span class="term-prompt">aura:$</span>' +
        '<input id="termIn" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="">' +
      '</div>' +
    '</div>';

  const out = $('#termOut', body);
  const input = $('#termIn', body);
  printLine(out, 'Aura OS 0.1 (Dawn) · aura-sh', 't-ok');
  printLine(out, 'введи help, чтобы увидеть команды', 't-dim');

  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const raw = input.value;
    input.value = '';
    printLine(out, 'aura:$ ' + raw, 't-cmd');
    runCmd(out, raw.trim());
    out.scrollTop = out.scrollHeight;
  });

  body.addEventListener('click', (e) => {
    if (window.getSelection && String(window.getSelection())) return;
    if (e.target === input) return;
    input.focus();
  });
}

/* ---------- Настройки ---------- */

let resetArmedAt = 0;

function swatchesHTML(active) {
  return Object.keys(ACCENTS).map((id) =>
    '<button type="button" class="sw ' + (id === active ? 'on' : '') + '" data-acc="' + id + '" style="background:' + ACCENTS[id] + '" aria-label="' + id + '"></button>'
  ).join('');
}

function wallsHTML(active) {
  return WALLPAPERS.map((w) =>
    '<button type="button" class="mini-w ' + (w.id === active ? 'on' : '') + '" data-wall="' + w.id + '" style="background:' + w.css + '" aria-label="' + w.name + '"></button>'
  ).join('');
}

function renderSettings(body) {
  body.className = 'app-body';
  body.innerHTML =
    '<div class="sec-title">Экран</div>' +
    '<div class="seg" id="setTheme">' +
      '<button type="button" data-v="dark" class="' + (state.theme === 'dark' ? 'on' : '') + '">🌙 Тёмная</button>' +
      '<button type="button" data-v="light" class="' + (state.theme === 'light' ? 'on' : '') + '">☀️ Светлая</button>' +
    '</div>' +
    '<div class="row static"><span class="grow">Акцент</span><span class="swatches" id="setAcc">' + swatchesHTML(state.accent) + '</span></div>' +
    '<div class="row static"><span class="grow">Обои</span><span class="mini-walls" id="setWalls">' + wallsHTML(state.wallpaper) + '</span></div>' +

    '<div class="sec-title">Звук</div>' +
    '<div class="row static"><span class="grow">Звуковые эффекты</span><span class="switch ' + (state.sound ? 'on' : '') + '" id="setSound" role="switch"></span></div>' +

    '<div class="sec-title">О системе</div>' +
    '<div class="card about">' +
      '<img src="assets/icon.png" alt="">' +
      '<span><b>Aura OS</b><span class="muted">Версия 0.1 «Dawn» · сборка 2026.12</span></span>' +
    '</div>' +
    '<div class="card" style="margin-top:10px">' +
      '<div class="kv"><span>Устройство</span><b>Aura One (виртуальное)</b></div>' +
      '<div class="kv"><span>Ядро</span><b>WebKernel 1.0</b></div>' +
      '<div class="kv"><span>Пользователь</span><b>guest</b></div>' +
      '<div class="kv"><span>Хранилище</span><b>15,4 из 128 ГБ</b></div>' +
    '</div>' +
    '<div class="bar"><i></i></div>' +
    '<button type="button" class="btn danger wide" id="setReset">Сбросить данные ОС</button>' +
    '<div class="muted center small" style="margin-top:12px">PhoneOS · всё локально, облака нет</div>';

  $('#setTheme', body).addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (b) setTheme(b.dataset.v);
  });
  $('#setAcc', body).addEventListener('click', (e) => {
    const b = e.target.closest('[data-acc]');
    if (b) setAccent(b.dataset.acc);
  });
  $('#setWalls', body).addEventListener('click', (e) => {
    const b = e.target.closest('[data-wall]');
    if (b) setWallpaper(b.dataset.wall);
  });
  $('#setSound', body).addEventListener('click', (e) => {
    state.sound = !state.sound;
    e.target.classList.toggle('on', state.sound);
    save();
    syncCC();
  });
  $('#setReset', body).addEventListener('click', (e) => {
    const btn = e.target;
    if (Date.now() - resetArmedAt < 3000) {
      try { localStorage.removeItem(KEY); } catch (err) { /* noop */ }
      location.reload();
      return;
    }
    resetArmedAt = Date.now();
    btn.textContent = 'Точно? Нажми ещё раз';
    setTimeout(() => {
      if (btn.isConnected) btn.textContent = 'Сбросить данные ОС';
    }, 3000);
  });
}

/* ============================================================
   ОБОЛОЧКА: док, вызовы, центр управления, горячие клавиши
   ============================================================ */

function wireChrome() {
  $('#appClose').addEventListener('click', closeApp);
  $('#homeIndicator').addEventListener('click', () => {
    if ($('#cc').classList.contains('show')) { closeCC(); return; }
    if (callOpen) return;
    if (currentApp) closeApp();
  });
  $('#statusbar').addEventListener('click', () => {
    if (callOpen) return;
    if ($('#cc').classList.contains('show')) closeCC();
    else openCC();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if ($('#cc').classList.contains('show')) { closeCC(); return; }
    if (callOpen) return;
    if (currentApp) closeApp();
  });
}

/* ---------- центр управления ---------- */

function openCC() {
  syncCC();
  $('#ccBackdrop').classList.add('show');
  $('#cc').classList.add('show');
}

function closeCC() {
  $('#ccBackdrop').classList.remove('show');
  $('#cc').classList.remove('show');
}

function syncCC() {
  const dark = state.theme === 'dark';
  $('#ccThemeI').textContent = dark ? '🌙' : '☀️';
  $('#ccThemeL').textContent = dark ? 'Тёмная' : 'Светлая';
  $('#ccSoundI').textContent = state.sound ? '🔔' : '🔕';
  $('#ccSound').classList.toggle('off', !state.sound);
  const bright = $('#ccBright');
  if (bright && document.activeElement !== bright) bright.value = String(state.brightness);
  const acc = $('#ccAccents');
  if (acc) acc.innerHTML = swatchesHTML(state.accent);
}

function wireCC() {
  $('#ccBackdrop').addEventListener('click', closeCC);
  $('#ccTheme').addEventListener('click', () => setTheme(state.theme === 'dark' ? 'light' : 'dark'));
  $('#ccSound').addEventListener('click', () => { state.sound = !state.sound; save(); syncCC(); rerenderIfOpen('settings'); });
  $('#ccWall').addEventListener('click', () => { closeCC(); openApp('gallery'); });
  $('#ccLock').addEventListener('click', () => { closeCC(); relock(); });
  $('#ccBright').addEventListener('input', (e) => {
    state.brightness = Number(e.target.value);
    device.style.setProperty('--dim', String(Math.max(0, (100 - state.brightness) / 140)));
    save();
  });
  $('#ccAccents').addEventListener('click', (e) => {
    const b = e.target.closest('[data-acc]');
    if (b) setAccent(b.dataset.acc);
  });
}

/* ---------- старт ---------- */

function init() {
  if (!state.threads) state.threads = JSON.parse(JSON.stringify(SEED_THREADS));
  if (!state.unread) state.unread = { mama: 0, team: 0, ghost: 0 };

  applyAll();
  buildHome();
  refreshBadges();
  syncCC();
  tickClock();
  setInterval(tickClock, 1000);

  wireLock();
  wireChrome();
  wireCC();
  wireCall();
}

init();

})();
