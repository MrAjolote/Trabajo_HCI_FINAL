/* Movikids · Web Padre & Espacio del Niño (30 HU core · 95 CA). Persistencia en localStorage, reloj en tiempo real y control estricto de audio. */
'use strict';
const $ = (s, root = document) => root.querySelector(s), $$ = (s, root = document) => [...root.querySelectorAll(s)];
const h = (t, p = {}, ...k) => {
  const e = document.createElement(t);
  for (const [a, v] of Object.entries(p)) {
    if (a === 'className') e.className = v;
    else if (a.startsWith('on') && typeof v === 'function') e[a] = v;
    else if (a in e && !a.includes('-') && a !== 'list') e[a] = v;
    else e.setAttribute(a, v);
  }
  k.forEach(x => { if (x !== null && x !== undefined && x !== false) e.append(x); });
  return e;
};
const fm = m => { m = Math.max(0, Math.round(m)); return m >= 60 ? `${m / 60 | 0} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`; };
const L = ['L', 'M', 'M', 'J', 'V', 'S', 'D'], mailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const STORAGE_KEY = 'movikids_state_v1';
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const ACT_ICONS = {
  'Dibujar': '🎨',
  'Jugar con la pelota': '⚽',
  'Jugar con juguetes': '🧸',
  'Ayudar en casa': '🧹',
  'Escuchar un cuento': '📖',
  'Jugar con muñecas': '🪆'
};
const actIcon = name => ACT_ICONS[name] || '✨';

/* ---------- Control de Audio (HU-38 · detener al cambiar de interfaz o vista) ---------- */
let audioToken = 0, activeSpeakBtn = null;
function stopAudio() {
  audioToken++;
  if ('speechSynthesis' in window) {
    try { speechSynthesis.cancel(); } catch (_) {}
  }
  if (activeSpeakBtn) {
    activeSpeakBtn.textContent = '♪ Escuchar';
    activeSpeakBtn.setAttribute('aria-pressed', 'false');
    activeSpeakBtn = null;
  }
}
function say(t, btn) {
  const wasSame = btn && activeSpeakBtn === btn;
  stopAudio();
  if (wasSame) return;
  if (!S.voice) {
    if (btn) {
      const note = $('#c-audio-note');
      if (note) note.textContent = 'El audio suave está silenciado en Notificaciones (se mantiene el aviso visual).';
    }
    return;
  }
  if (!('speechSynthesis' in window) || !t) return;
  const tok = audioToken;
  const u = new SpeechSynthesisUtterance(t);
  u.lang = 'es-PE'; u.rate = 0.9; u.pitch = 1.2;
  if (btn) {
    activeSpeakBtn = btn;
    btn.textContent = '■ Detener audio';
    btn.setAttribute('aria-pressed', 'true');
  }
  const done = () => {
    if (tok !== audioToken) return;
    if (activeSpeakBtn) {
      activeSpeakBtn.textContent = '♪ Escuchar';
      activeSpeakBtn.setAttribute('aria-pressed', 'false');
      activeSpeakBtn = null;
    }
  };
  u.onend = done;
  u.onerror = done;
  try { speechSynthesis.speak(u); } catch (_) { done(); }
}

/* ---------- Estado y Datos Demo ---------- */
function makeChild(nick, age, demo = false) {
  const today = localDay();
  if (demo) {
    const cal = Array(31).fill('—');
    [0, 1, 2, 4, 5, 6, 7, 8].forEach(i => cal[i] = '✓');
    cal[3] = '×';
    return {
      nick, age, petName: 'Nube', petNamed: true, linked: true,
      limit: 120, used: 70, usedSec: 0, extra: 0, pending: { min: 10 },
      extraUsedToday: true, extraResponse: null, warn5Dismissed: false,
      paused: false, done: false, streak: 5, points: 120,
      use: [70, 95, 60, 120, 80, 45, 110], prevAvg: 63,
      days: ['✓', '✓', '✓', '✓', '✓', '✗', '—'],
      calendar: cal, todayDay: 10, lastResetDate: today,
      code: null, exp: 0,
      nt: [
        { t: 'terminó su tiempo de hoy', s: 'Dentro del límite', w: 'Ahora' },
        { t: 'terminó su tiempo de hoy', s: 'Con 10 min extra aprobados', w: 'Ayer' }
      ],
      kidPhase: 'active', chosenActivity: null, farewellOption: 'Buenas noches'
    };
  }
  return {
    nick, age, petName: 'Nube', petNamed: false, linked: false,
    limit: 60, used: 0, usedSec: 0, extra: 0, pending: null,
    extraUsedToday: false, extraResponse: null, warn5Dismissed: false,
    paused: false, done: false, streak: 0, points: 0,
    use: [0, 0, 0, 0, 0, 0, 0], prevAvg: null,
    days: Array(7).fill('—'),
    calendar: Array(31).fill('—'), todayDay: 10, lastResetDate: today,
    code: null, exp: 0, nt: [],
    kidPhase: 'active', chosenActivity: null, farewellOption: 'Buenas noches'
  };
}

function defaultState() {
  const demoKid = makeChild('Lucho', 6, true);
  return {
    acct: { mail: 'padre@movikids.app', pw: 'movikids1' },
    accounts: [{ mail: 'padre@movikids.app', pw: 'movikids1' }],
    in: false, saved: true, fresh: false, consent: true,
    mode: 'parent', parentView: 'home', childView: 'mascot', childKidIndex: 0,
    kids: [demoKid], cur: 0, adding: false,
    kid: demoKid,
    ...demoKid,
    voice: true, notify: true,
    night: { on: false, from: '21:00', to: '07:00' },
    rules: { 'Terminar la tarea': 1, 'Terminar de comer': 1, 'Ordenar los juguetes': 0, 'Cepillarse los dientes': 0 },
    acts: { 'Dibujar': 1, 'Jugar con la pelota': 1, 'Jugar con juguetes': 0, 'Ayudar en casa': 0, 'Escuchar un cuento': 0, 'Jugar con muñecas': 1 },
    age: null, draft: 60,
    drafts: { rMail: '', pNick: '', pAge: null, rNew: '', aNew: '', petName: '', pin: ['', '', '', ''] }
  };
}

let S = defaultState();

const T = {
  home: 'Movikids', registro: 'Crear cuenta', login: 'Iniciar sesión',
  consent: 'Aviso de privacidad', perfil: 'Perfil del niño', limite: 'Límite diario',
  inicio: 'Dashboard', control: 'Control de tiempo', informes: 'Informes',
  reglas: 'Reglas del hogar', notif: 'Notificaciones', privacidad: 'Privacidad'
};
const KV = ['inicio', 'control', 'informes', 'notif', 'privacidad'];
const AUTH = ['home', 'registro', 'login', 'consent', 'perfil', 'limite'];
const PER = [
  'limit', 'used', 'usedSec', 'extra', 'pending', 'extraUsedToday', 'extraResponse',
  'warn5Dismissed', 'paused', 'done', 'streak', 'points', 'lastEarned', 'lastBonus',
  'use', 'prevAvg', 'days', 'calendar', 'todayDay', 'lastResetDate', 'code', 'exp',
  'nt', 'petName', 'petNamed', 'linked', 'kidPhase', 'chosenActivity', 'farewellOption'
];

const stash = () => {
  const k = S.kids[S.cur];
  if (k) PER.forEach(p => { k[p] = S[p]; });
};
const load = i => {
  if (!S.kids.length) return;
  S.cur = Math.max(0, Math.min(i, S.kids.length - 1));
  S.kid = S.kids[S.cur];
  PER.forEach(p => { if (p in S.kid) S[p] = S.kid[p]; });
};
const activeChild = () => S.kids[S.childKidIndex] || S.kids[S.cur] || S.kid;

const total = (k = S) => (k.limit || 0) + (k.extra || 0);
const left = (k = S) => Math.max(0, total(k) - (k.used || 0));
const sel = o => Object.keys(o).filter(k => o[k]);
const dup = (n, pool) => pool.some(k => k.nick.toLowerCase() === n.toLowerCase());

/* HU-44 CA-01: exactamente 2 niveles de edad (0 = 4-6 años, 1 = 7-9 años) */
const byAge = a => (a || 6) <= 6 ? 0 : 1;

/* HU-36 CA-01 y HU-44 CA-01: mensajes de <= 12 palabras que explican el motivo del descanso */
const msgs = {
  greet: (n, pet) => [
    `¡Hola ${n}! Soy ${pet}. Hoy jugamos con calma.`,
    `Hola ${n}, soy ${pet}. Estoy aquí para acompañarte hoy.`
  ],
  warnTitle: () => [
    '¡Tus ojos necesitan descansar!',
    '¡Tus ojos necesitan descansar!'
  ],
  warnBody: () => [
    'Quedan 5 minutitos. Tus ojos necesitan descansar del brillo.',
    'Quedan 5 minutos. Tus ojos necesitan descansar de la pantalla.'
  ],
  dimTitle: () => [
    '¡Tus ojos necesitan descansar!',
    'Tus ojos necesitan descansar.'
  ],
  dimBody: () => [
    'Terminó tu tiempo. Descansamos la vista con calma.',
    'Llegaste al límite. Descansar tus ojos ayuda a sentirte bien.'
  ],
  farewellTitle: () => [
    '¡Tus ojos necesitan descansar!',
    'Tus ojos necesitan descansar.'
  ],
  rest: n => [
    `¡Hora de descansar, ${n}! Vamos a jugar sin pantalla.`,
    `Tu tiempo terminó, ${n}. Elige una actividad sin pantalla.`
  ]
};

function isInRestSchedule(now = new Date()) {
  if (!S.night || !S.night.on) return false;
  const toMin = str => { const [a, b] = str.split(':').map(Number); return a * 60 + b; };
  const from = toMin(S.night.from || '21:00');
  const to = toMin(S.night.to || '07:00');
  const cur = now.getHours() * 60 + now.getMinutes();
  if (from === to) return false;
  return from < to ? (cur >= from && cur < to) : (cur >= from || cur < to);
}

/* ---------- Persistencia (localStorage) ---------- */
function readDraftsFromDOM() {
  if (!S.drafts) S.drafts = {};
  if ($('#r-mail')) S.drafts.rMail = $('#r-mail').value;
  if ($('#p-nick')) S.drafts.pNick = $('#p-nick').value;
  S.drafts.pAge = S.age;
  if ($('#r-new')) S.drafts.rNew = $('#r-new').value;
  if ($('#a-new')) S.drafts.aNew = $('#a-new').value;
  if ($('#pet-name')) S.drafts.petName = $('#pet-name').value;
  S.drafts.pin = [1, 2, 3, 4].map(n => ($('#pin-' + n)?.value || ''));
}
function applyDraftsToDOM() {
  const d = S.drafts || {};
  if ($('#r-mail') && d.rMail) $('#r-mail').value = d.rMail;
  if ($('#p-nick') && d.pNick) $('#p-nick').value = d.pNick;
  if (d.pAge) {
    S.age = d.pAge;
    $$('#p-age .chip').forEach(c => c.setAttribute('aria-pressed', String(+c.textContent === d.pAge)));
  }
  if ($('#r-new') && d.rNew) $('#r-new').value = d.rNew;
  if ($('#a-new') && d.aNew) $('#a-new').value = d.aNew;
  if ($('#pet-name') && d.petName) $('#pet-name').value = d.petName;
  if (Array.isArray(d.pin)) d.pin.forEach((v, idx) => { const el = $('#pin-' + (idx + 1)); if (el) el.value = v || ''; });
}
function saveState() {
  stash();
  readDraftsFromDOM();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(S));
  } catch (_) {}
}
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    const base = defaultState();
    S = Object.assign(base, parsed);
    if (!Array.isArray(S.accounts) || !S.accounts.length) S.accounts = [S.acct || base.acct];
    if (!Array.isArray(S.kids) || !S.kids.length) S.kids = [makeChild('Lucho', 6, true)];
    S.kids = S.kids.map(k => Object.assign(makeChild(k.nick || 'Niño', k.age || 6, false), k));
    if (!S.rules || !Object.keys(S.rules).length) S.rules = base.rules;
    if (!S.acts || !Object.keys(S.acts).length) S.acts = base.acts;
    if (!S.night) S.night = base.night;
    if (!S.drafts) S.drafts = base.drafts;
    load(S.cur || 0);
  } catch (_) {}
}

/* ---------- HU-32 CA-01 / CA-02: Renovación diaria automática a las 00:00 (hora local) ---------- */
function applyDailyRenewalToChild(k) {
  k.used = 0;
  k.usedSec = 0;
  k.extra = 0;
  k.pending = null;
  k.extraUsedToday = false;
  k.extraResponse = null;
  k.warn5Dismissed = false;
  k.done = false;
  k.paused = false;
  k.chosenActivity = null;
  k.lastResetDate = localDay();
  k.kidPhase = isInRestSchedule() ? 'rest' : 'active';
}
function checkMidnightRollover() {
  const today = localDay();
  let changed = false;
  stash();
  S.kids.forEach(k => {
    if (k.lastResetDate && k.lastResetDate !== today) {
      applyDailyRenewalToChild(k);
      changed = true;
    } else if (!k.lastResetDate) {
      k.lastResetDate = today;
    }
  });
  if (changed) {
    load(S.cur);
    saveState();
    if (S.mode === 'child') renderChild();
    else render();
  }
}

/* ---------- Temporizadores de sesión en tiempo real, atenuación y 30 s ---------- */
let phaseTimer = null;
let dimStep = 0;       // 0..4 (100% -> 85% -> 70% -> 55% -> 40% en 60s)
let dimSeconds = 0;
let farewellSec = 30;  // HU-14 / HU-26 máx 30s

function clearPhaseTimers() {
  if (phaseTimer) { clearInterval(phaseTimer); phaseTimer = null; }
}
function resetDimAndCountdown() {
  dimStep = 0;
  dimSeconds = 0;
  farewellSec = 30;
}
function startChildTick() {
  clearPhaseTimers();
  if (S.mode !== 'child' || S.childView !== 'mascot') return;
  phaseTimer = setInterval(() => {
    if (S.mode !== 'child' || S.childView !== 'mascot') { clearPhaseTimers(); return; }
    checkMidnightRollover();
    if (S.cur !== S.childKidIndex) load(S.childKidIndex);
    const k = S;

    // Si el horario de descanso terminó mientras estaba en rest tras renovación
    if (k.kidPhase === 'rest' && !isInRestSchedule() && k.used === 0 && !k.done && !k.paused) {
      k.kidPhase = 'active';
      renderChild(); saveState();
      return;
    }

    // Sesión activa o en aviso de 5 min: correr tiempo real
    if ((k.kidPhase === 'active' || k.kidPhase === 'warn5') && !k.paused && left(k) > 0) {
      k.usedSec = (k.usedSec || 0) + 1;
      if (k.usedSec >= 60) {
        k.usedSec = 0;
        k.used = Math.min(total(k), (k.used || 0) + 1);
        const rem = left(k);
        if (rem <= 0) {
          // HU-21 CA-04 y HU-29 CA-04: si no respondió el padre al agotarse el tiempo, se rechaza y continúa el cierre
          if (k.pending) { k.pending = null; k.extraResponse = 'rejected'; }
          k.kidPhase = 'dimmed';
          resetDimAndCountdown();
        } else if (rem <= 5 && !k.warn5Dismissed && k.kidPhase === 'active') {
          k.kidPhase = 'warn5';
        }
        renderChild(); saveState();
      } else {
        const secEl = $('#c-live-sec');
        if (secEl) secEl.textContent = `(${String(59 - (k.usedSec % 60)).padStart(2, '0')} s)`;
      }
      return;
    }

    // HU-13 CA-01: atenuación progresiva por pasos de 100% a 40% en 60 s (cada 15 s)
    // HU-26 CA-02: si es pausa manual del padre, cierre breve máx 30 s
    if (k.kidPhase === 'dimmed') {
      dimSeconds += 1;
      const newStep = Math.min(4, Math.floor(dimSeconds / 15));
      if (newStep !== dimStep) {
        dimStep = newStep;
        $('#child-main').setAttribute('data-dim', String(dimStep));
        const lvl = $('#dim-level');
        if (lvl) lvl.textContent = `Luminosidad de pantalla: ${100 - dimStep * 15}%`;
      }
      if (k.paused) {
        farewellSec = Math.max(0, 30 - dimSeconds);
        const pEl = $('#pause-count');
        if (pEl) pEl.textContent = `Cierre amable automático en ${farewellSec} s`;
        if (farewellSec <= 0) {
          k.kidPhase = 'rest';
          renderChild(); saveState();
        }
      }
      return;
    }

    // HU-14 CA-01: cierre con la mascota máximo 30 segundos (se duerme sola si no hay interacción)
    if (k.kidPhase === 'farewell') {
      farewellSec = Math.max(0, farewellSec - 1);
      const fEl = $('#farewell-count');
      if (fEl) fEl.textContent = `Tu mascota se dormirá sola en ${farewellSec} s`;
      if (farewellSec <= 0) {
        finishFarewellSuccess();
      }
    }
  }, 1000);
}

/* ---------- Navegación Padre ---------- */
function go(v) {
  stopAudio();
  clearPhaseTimers();
  if (!T[v]) v = S.in ? 'inicio' : 'home';
  if (!AUTH.includes(v) && !S.in) v = 'login';
  S.mode = 'parent';
  S.parentView = v;
  document.body.classList.remove('mode-child');
  $('#child-app').hidden = true;
  $$('.view').forEach(e => e.classList.toggle('on', e.id === 'v-' + v));
  document.body.classList.toggle('auth', AUTH.includes(v));
  $$('#side [data-go]').forEach(b => b.dataset.go === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  syncNav(v);
  $('#kids').hidden = !KV.includes(v);
  $('#ttl').textContent = T[v];
  render();
  saveState();
  scrollTo(0, 0);
  const f = v === 'home' ? $('#v-home h2') : $('#ttl');
  if (f) { f.tabIndex = -1; f.focus({ preventScroll: true }); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });

/* ---------- Navegación Niño ---------- */
function enterChildMode(forceLink = false) {
  stopAudio();
  stash();
  S.mode = 'child';
  document.body.classList.add('mode-child');
  document.body.classList.remove('auth');
  $('#child-app').hidden = false;
  const k = activeChild();
  if (forceLink || !k || !k.linked) {
    goChild('link');
  } else {
    load(S.childKidIndex);
    if (!k.petNamed) goChild('pet');
    else goChild(S.childView === 'streak' ? 'streak' : 'mascot');
  }
}
function enterParentMode() {
  stopAudio();
  clearPhaseTimers();
  const target = S.in ? (AUTH.includes(S.parentView) ? 'inicio' : S.parentView || 'inicio') : 'home';
  go(target);
}
function goChild(cv) {
  stopAudio();
  clearPhaseTimers();
  S.mode = 'child';
  S.childView = cv;
  const onboarding = cv === 'link' || cv === 'pet';
  $('#child-auth').hidden = !onboarding;
  $('#child-main').hidden = onboarding;
  if (onboarding) {
    $('#cv-link').hidden = cv !== 'link';
    $('#cv-pet').hidden = cv !== 'pet';
    $('#c-brand-h').textContent = cv === 'link' ? '¡Hola!' : '¡Conoce a tu mascota!';
    $('#c-brand-p').textContent = cv === 'link' ? 'Tu mascota te está esperando.' : 'Un compañero para disfrutar y descansar.';
    renderPinHint();
  } else {
    $$('#c-side [data-cgo]').forEach(b => b.dataset.cgo === cv ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    $('#c-nt-txt').textContent = cv === 'streak' ? 'Mi racha' : 'Mi mascota';
    setCNav(false);
    renderChild();
    startChildTick();
  }
  saveState();
  scrollTo(0, 0);
}

/* ---------- Menús desplegables móviles ---------- */
const side = $('#side'), navT = $('#navtoggle');
function setNav(open, back) {
  side.classList.toggle('open', open); navT.setAttribute('aria-expanded', String(open));
  if (!open && back) navT.focus();
}
function syncNav(v) {
  const cur = $('#side [data-go="' + v + '"]'); setNav(false);
  if (!cur) return;
  $('#nt-txt').textContent = cur.textContent.trim();
  $('#nt-ico').innerHTML = cur.querySelector('svg').outerHTML;
}
navT.addEventListener('click', () => setNav(!side.classList.contains('open')));

const cSide = $('#c-side'), cNavT = $('#c-navtoggle');
function setCNav(open, back) {
  cSide.classList.toggle('open', open); cNavT.setAttribute('aria-expanded', String(open));
  if (!open && back) cNavT.focus();
}
cNavT.addEventListener('click', () => setCNav(!cSide.classList.contains('open')));
$$('#c-side [data-cgo]').forEach(b => b.addEventListener('click', () => goChild(b.dataset.cgo)));

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (side.classList.contains('open')) setNav(false, true);
    if (cSide.classList.contains('open')) setCNav(false, true);
  }
});
document.addEventListener('click', e => {
  if (side.classList.contains('open') && !e.target.closest('#side')) setNav(false);
  if (cSide.classList.contains('open') && !e.target.closest('#c-side')) setCNav(false);
});
matchMedia('(min-width:901px)').addEventListener('change', () => { setNav(false); setCNav(false); });
document.addEventListener('click', e => { const b = e.target.closest('[data-eye]'); if (b) { const i = $('#' + b.dataset.eye); i.type = i.type === 'password' ? 'text' : 'password'; } });

/* ---------- Diálogo accesible reutilizable ---------- */
const dlg = $('#dlg'); let cb = null;
function ask(t, p, ok, fn, solo) {
  $('#d-t').textContent = t; $('#d-p').textContent = p;
  $('#d-ok').textContent = ok; $('#d-cancel').hidden = !!solo;
  cb = fn; dlg.showModal();
}
$('#d-ok').onclick = () => { dlg.close(); if (cb) cb(); };
$('#d-cancel').onclick = () => dlg.close();

/* ---------- Render Padre ---------- */
$('#dash-age').replaceChildren(...[4, 5, 6, 7, 8, 9].map(a => h('option', { value: a, textContent: `${a} años (${a <= 6 ? '4–6' : '7–9'})` })));

function formatExtraStatus() {
  if (S.extra > 0) return `sí (${S.extra} min aprobados)`;
  if (S.pending) return 'sí (pendiente de respuesta)';
  if (S.extraUsedToday) return 'sí (no aprobado)';
  return 'no';
}

function render() {
  renderKids();
  const val = { kid: S.kid.nick, used: S.used, limit: S.limit, left: left(), streak: S.streak, points: S.points };
  $$('[data-b]').forEach(e => {
    const v = val[e.dataset.b], f = e.dataset.f;
    if (e.dataset.b === 'extra') { e.textContent = formatExtraStatus(); return; }
    e.textContent = f === 'min' ? fm(v) : f === 'days' ? `${v} ${v === 1 ? 'día' : 'días'}` : v;
  });

  // HU-10 CA-02: distinguir día sin uso registrado
  const txt = S.used === 0
    ? `Hoy todavía no hay uso registrado · Límite diario: ${fm(total())} · Tiempo restante: ${fm(left())}`
    : `Usaste ${fm(S.used)} de ${fm(total())} · Te quedan ${fm(left())}`;
  $('#rep').textContent = $('#rep2').textContent = txt;
  const pct = total() ? Math.min(100, Math.round(S.used / total() * 100)) : 100;
  $('#pg-i').style.width = pct + '%'; $('#pg').setAttribute('aria-valuenow', pct);
  $('#rep-s').textContent = S.used === 0
    ? 'Estado: sin uso registrado hoy'
    : left() > 0 ? 'Estado: dentro del límite' : 'Estado: terminó el tiempo de hoy';
  $('#rep-done').textContent = S.done ? 'sí' : 'no';
  $('#paused').hidden = !S.paused;
  const r = S.pending;
  $('#req').textContent = r ? `${S.kid.nick} pidió «un ratito más»: ${r.min} min. Le quedan ${left()} min.` : 'Sin solicitudes pendientes.';
  $('#req-y').disabled = $('#req-n').disabled = !r;
  $('#l-v').textContent = S.draft; $('#l-bar').style.width = (S.draft - 30) / 150 * 100 + '%';

  if ($('#dash-age')) $('#dash-age').value = S.kid.age || 6;

  // Estado de vínculo y mascota en Dashboard (HU-03 / HU-07)
  const hasCode = S.code && S.exp > Date.now();
  const remMin = hasCode ? Math.max(1, Math.ceil((S.exp - Date.now()) / 60000)) : 0;
  $('#link-info').textContent = S.linked
    ? `Dispositivo vinculado · Edad: ${S.kid.age} años · Mascota: ${S.petName || 'Nube'}${hasCode ? ` · Código activo: ${S.code} (${remMin} min)` : ''}.`
    : hasCode
      ? `Código pendiente de ingresar en el móvil del niño: ${S.code} (vence en ${remMin} min).`
      : 'Dispositivo aún no vinculado. Genera un código de 4 dígitos para el niño.';

  // Horario de descanso en Control de tiempo (HU-32 CA-02 / HU-15 CA-03)
  if ($('#n-on')) {
    $('#n-on').checked = !!(S.night && S.night.on);
    $('#n-from').value = S.night?.from || '21:00';
    $('#n-to').value = S.night?.to || '07:00';
    $('#n-from').disabled = $('#n-to').disabled = !$('#n-on').checked;
  }

  $('#days-p').replaceChildren(...S.days.map((d, i) => h('p', {}, L[i], h('b', {}, d))));
  const max = Math.max(S.limit, ...S.use, 1) * 1.1;
  const names = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  $('#bars').setAttribute('aria-label', 'Uso diario frente al límite: ' + S.use.map((u, i) => `${names[i]} ${fm(u)}`).join(', ') + `. Límite: ${fm(S.limit)}.`);
  $('#bars').replaceChildren(...S.use.map((u, i) => h('div', { style: `height:${u / max * 100}%` }, h('span', {}, L[i]))), h('hr', { style: `bottom:${S.limit / max * 100}%`, title: 'Límite diario' }));

  // HU-28 CA-03: si no hay días de uso, mostrar solo semana actual y "Aún no hay datos suficientes"
  const activeWeekDays = S.use.filter(u => u > 0).length;
  if (activeWeekDays === 0) {
    $('#wk').replaceChildren(
      h('p', { className: 'stat' }, h('b', {}, 'Aún no hay datos suficientes'), 'Solo semana actual · 0 días registrados')
    );
  } else {
    const avg = S.use.reduce((a, b) => a + b, 0) / 7;
    const hasPrev = typeof S.prevAvg === 'number' && S.prevAvg > 0;
    const diff = hasPrev ? Math.round(avg - S.prevAvg) : 0;
    const fullDays = S.use.filter(u => u >= S.limit).length;
    $('#wk').replaceChildren(...[
      [fm(avg), 'Promedio diario'],
      [hasPrev ? ((diff >= 0 ? 'Subió ' : 'Bajó ') + fm(Math.abs(diff))) : 'Solo semana actual', hasPrev ? 'Frente a la semana anterior' : 'Sin semana previa para comparar'],
      [`${fullDays} ${fullDays === 1 ? 'día' : 'días'}`, 'Con el tiempo completo usado']
    ].map(([a, b]) => h('p', { className: 'stat' }, h('b', {}, a), b)));
  }

  $('#rules').replaceChildren(...Object.keys(S.rules).map(k => h('label', { className: 'chk' }, h('input', { type: 'checkbox', checked: !!S.rules[k], onchange: ev => tog(S.rules, k, ev.target, 3, 0, '#r-m') }), k)));
  $('#acts').replaceChildren(...Object.keys(S.acts).map(k => h('label', { className: 'chk' }, h('input', { type: 'checkbox', checked: !!S.acts[k], onchange: ev => tog(S.acts, k, ev.target, 99, 2, '#a-m') }), `${actIcon(k)} ${k}`)));
  $('#r-prev').textContent = `Hoy: ${fm(S.limit)} · Primero: ${sel(S.rules).join(', ').toLowerCase() || '—'}`;
  $('#nt-end').checked = !!S.notify;
  $('#nt-voice').checked = !!S.voice;
  const nts = S.notify ? S.nt : [];
  $('#nt-list').replaceChildren(...(nts.length ? nts.map(n => h('li', {}, h('span', {}, `${S.kid.nick} ${n.t}`, h('small', {}, n.s)), n.w)) : [h('li', {}, 'Sin avisos todavía.')]));
}

function tog(o, k, box, max, min, msg) {
  const n = sel(o).length + (box.checked ? 1 : -1);
  if (box.checked && n > max) { box.checked = false; $(msg).textContent = `Máximo ${max} condiciones.`; return; }
  if (!box.checked && n < min) { box.checked = true; $(msg).textContent = `Deben quedar al menos ${min} activas.`; return; }
  o[k] = box.checked ? 1 : 0; $(msg).textContent = ''; render(); saveState();
}

/* ---------- HU-01 Registro (con validación de correo duplicado CA-03) · HU-02 Login ---------- */
$('#f-reg').onsubmit = e => {
  e.preventDefault();
  const m = $('#r-mail').value.trim(), p = $('#r-pw').value, er = $('#r-err');
  if (!mailOk(m)) return er.textContent = 'Escribe un correo válido, por ejemplo nombre@gmail.com.';
  if (p.length < 8) return er.textContent = 'La contraseña debe tener al menos 8 caracteres.';
  const exists = (S.accounts || [S.acct]).some(a => a.mail.toLowerCase() === m.toLowerCase());
  if (exists) {
    er.replaceChildren('Este correo ya tiene una cuenta. ', h('button', { type: 'button', className: 'link', 'data-go': 'login' }, 'Inicia sesión'));
    return;
  }
  er.textContent = '';
  const acct = { mail: m, pw: p };
  S.accounts = [...(S.accounts || [S.acct]), acct];
  S.acct = acct; S.in = true; S.saved = false; S.fresh = true; S.consent = false;
  S.drafts.rMail = '';
  go('consent');
};
$('#f-log').onsubmit = e => {
  e.preventDefault();
  const m = $('#l-mail').value.trim(), p = $('#l-pw').value, er = $('#l-err');
  if (!mailOk(m) || !p) return er.textContent = 'Completa tu correo y tu contraseña.';
  const match = (S.accounts || [S.acct]).find(a => a.mail.toLowerCase() === m.toLowerCase() && a.pw === p);
  if (!match) return er.textContent = 'Correo o contraseña incorrectos. Revisa los datos e inténtalo de nuevo.';
  er.textContent = ''; S.acct = match; S.in = true; go(S.saved ? 'inicio' : 'consent');
};

/* ---------- HU-09 Consentimiento y Privacidad (CA-01) ---------- */
$('#c-yes').onclick = () => {
  if (!$('#c-ok').checked) return $('#c-err').textContent = 'Marca la casilla para dar tu consentimiento.';
  $('#c-err').textContent = ''; S.consent = true; go('perfil');
};
$('#c-no').onclick = () => ask('Sin consentimiento no podemos continuar', 'No se crea el perfil del niño ni se guardan sus datos.', 'Entendido', () => go('registro'), true);
$('#pv-aviso').onclick = () => ask(
  'Aviso de privacidad',
  'Datos: apodo, edad (4 a 9 años), tiempos de uso y rachas. Finalidad: gestionar el cierre amigable del tiempo de pantalla. Quién los ve: tú como padre o tutor y, solo si tú lo autorizas expresamente, un psicólogo. Derechos: acceso, rectificación, cancelación y oposición escribiendo a privacidad@movikids.app.',
  'Volver a privacidad', null, true
);

/* ---------- HU-04 Perfil · HU-03 Código ---------- */
$('#p-age').replaceChildren(...[4, 5, 6, 7, 8, 9].map(a => h('button', {
  type: 'button', className: 'chip', textContent: a, 'aria-pressed': 'false',
  onclick: ev => {
    S.age = a;
    $$('#p-age .chip').forEach(c => c.setAttribute('aria-pressed', String(c === ev.currentTarget)));
    saveState();
  }
})));

let timer;
const tick = () => {
  const s = Math.max(0, Math.round((S.exp - Date.now()) / 1000));
  if ($('#code-t')) $('#code-t').textContent = s ? `Vence en ${String(s / 60 | 0).padStart(2, '0')}:${String(s % 60).padStart(2, '0')} (válido 15 minutos)` : 'El código venció. Genera uno nuevo.';
};
const gen = () => {
  S.code = String(1000 + Math.random() * 9000 | 0);
  S.exp = Date.now() + 15 * 60e3;
  $('#code').textContent = S.code.split('').join(' ');
  $('#code').setAttribute('aria-label', 'Código ' + S.code.split('').join(' '));
  clearInterval(timer); tick(); timer = setInterval(tick, 1000);
  saveState();
};

/* ---------- Varios niños: guardar, elegir y añadir ---------- */
let kSig = '';
function renderKids() {
  const sig = S.kids.map(k => k.nick).join('|') + '#' + S.cur;
  if (sig === kSig) return; kSig = sig;
  $('#kids').replaceChildren(
    ...S.kids.map((k, i) => h('button', { type: 'button', className: 'chip' + (i === S.cur ? ' on' : ''), 'aria-pressed': String(i === S.cur), onclick: () => pick(i) }, k.nick)),
    h('button', { type: 'button', className: 'chip add', onclick: () => openProfile(true) }, '+ Añadir niño')
  );
}
function pick(i) {
  if (i === S.cur) return;
  stopAudio();
  stash(); load(i);
  ['#req-m', '#renew-m', '#d-msg', '#a-msg', '#dash-age-msg'].forEach(q => { const e = $(q); if (e) e.textContent = ''; });
  render(); saveState();
  $('#kids-m').textContent = `Mostrando el panel de ${S.kid.nick}.`;
  const on = $('#kids [aria-pressed=true]'); if (on) on.focus();
}
function openProfile(adding) {
  stopAudio();
  if (adding) { stash(); S.code = null; S.exp = 0; }
  S.adding = adding; S.age = null; clearInterval(timer);
  $('#p-nick').value = ''; S.drafts.pNick = ''; S.drafts.pAge = null;
  $$('#p-age .chip').forEach(c => c.setAttribute('aria-pressed', 'false'));
  $('#p-err').textContent = '';
  $('#code').textContent = '– – – –'; $('#code').setAttribute('aria-label', 'Código de vinculación');
  $('#code-t').textContent = 'Guarda el perfil para generar el código.';
  $('#p-cancel').hidden = !adding;
  $('#p-t').textContent = adding ? 'Añade a otro hijo y vincula' : 'Registra a tu hijo y vincula';
  go('perfil'); $('#p-nick').focus();
}
$('#p-cancel').onclick = () => { S.adding = false; clearInterval(timer); load(S.cur); go('inicio'); };
$('#f-per').onsubmit = e => {
  e.preventDefault();
  const n = $('#p-nick').value.trim(), er = $('#p-err');
  if (!n || n.length > 20) return er.textContent = 'Escribe un apodo de 1 a 20 caracteres.';
  if (!S.age) return er.textContent = 'Elige la edad del niño (4 a 9 años).';
  const create = S.adding || S.fresh || !S.kids.length;
  if (dup(n, S.fresh ? [] : create ? S.kids : S.kids.filter(k => k !== S.kid))) return er.textContent = 'Ya tienes un niño con ese apodo. Elige otro para distinguirlos.';
  er.textContent = '';
  if (create) {
    if (S.fresh) { S.kids = []; S.cur = 0; } else if (S.kids.length) stash();
    const nk = makeChild(n, S.age, false);
    S.kid = nk; S.kids.push(nk); S.cur = S.kids.length - 1;
    PER.forEach(p => S[p] = nk[p]);
    S.draft = 60; S.fresh = false; S.adding = false; $('#p-cancel').hidden = true;
    kSig = '';
  } else { S.kid.nick = n; S.kid.age = S.age; }
  S.saved = true; S.drafts.pNick = ''; S.drafts.pAge = null;
  gen(); render();
};
$('#regen').onclick = () => S.saved && !S.adding ? gen() : $('#p-err').textContent = 'Primero guarda el perfil del niño.';
$('#share').onclick = () => S.code ? ask('Código para vincular', `Introduce este código en el Espacio del niño: ${S.code}. Es numérico, de 4 dígitos y válido durante 15 minutos.`, 'Volver al código', null, true) : $('#p-err').textContent = 'Primero guarda el perfil del niño.';
$('#p-next').onclick = () => S.code ? go('limite') : $('#p-err').textContent = 'Guarda el perfil y genera el código antes de continuar.';

/* ---------- HU-06 Límite inicial ---------- */
$('#l-m').onclick = () => { S.draft = Math.max(30, S.draft - 15); render(); saveState(); };
$('#l-p').onclick = () => { S.draft = Math.min(180, S.draft + 15); render(); saveState(); };
$('#l-go').onclick = () => { S.limit = S.draft; go('inicio'); };

/* ---------- HU-10 / HU-26 / HU-29 / HU-44 Dashboard ---------- */
$('#pause').onclick = () => ask('¿Pausar ahora?', 'El niño verá «Mamá/Papá pidió un descanso» y pasará por un cierre amable de máximo 30 segundos. El tiempo restante se conserva.', 'Confirmar pausa', () => {
  S.paused = true; S.kidPhase = 'dimmed'; resetDimAndCountdown(); render(); saveState();
});
$('#resume').onclick = () => { S.paused = false; S.kidPhase = 'active'; resetDimAndCountdown(); render(); saveState(); };
$('#req-y').onclick = () => {
  if (!S.pending) return;
  const add = S.pending.min;
  S.extra += add; S.pending = null; S.extraResponse = 'approved'; S.warn5Dismissed = false;
  $('#req-m').textContent = `Tiempo extra aprobado: se suman ${add} min al día de hoy. No se acumula para mañana.`;
  render(); saveState();
};
$('#req-n').onclick = () => {
  if (!S.pending) return;
  S.pending = null; S.extraResponse = 'rejected';
  $('#req-m').textContent = 'Solicitud respondida: no se añade tiempo extra y el cierre continúa con normalidad.';
  render(); saveState();
};
$('#gen-home-code').onclick = () => {
  gen();
  ask('Código de vinculación generado', `Comparte este código de 4 dígitos con ${S.kid.nick}: ${S.code}. Es válido durante 15 minutos.`, 'Entendido', () => render(), true);
};
$('#dash-age-save').onclick = () => {
  const age = parseInt($('#dash-age').value, 10);
  if (age < 4 || age > 9) return;
  S.kid.age = age;
  render(); saveState();
  $('#dash-age-msg').textContent = `Edad actualizada a ${age} años (nivel de mensajes ${age <= 6 ? '4–6 años' : '7–9 años'}).`;
};

/* ---------- HU-08 Límite (30 min a 3 h en pasos de 15 min) · HU-32 Renovación ---------- */
$$('[data-adj] .chip').forEach(c => c.onclick = () => {
  const wrap = c.parentNode;
  $$('.chip', wrap).forEach(x => x.classList.remove('on'));
  c.classList.add('on');
  const i = wrap.dataset.adj === '1' ? '#a-up' : '#a-dn';
  if (c.dataset.v) $(i).value = c.dataset.v;
});

$('#a-yes').onclick = () => {
  const n = parseInt($('#a-up').value, 10), m = $('#a-msg'); m.hidden = false;
  if (!(n > 0) || n % 15 !== 0) return m.textContent = 'Solo se permiten aumentos en pasos de 15 minutos (15, 30, 45, 60...).';
  if (S.limit + n > 180) return m.textContent = `El límite diario máximo es 3 horas (180 min). Puedes sumar hasta ${180 - S.limit} min.`;
  S.limit += n;
  if (left() > 5) S.warn5Dismissed = false;
  if (left() > 5 && S.kidPhase !== 'rest' && S.kidPhase !== 'celebrate' && S.kidPhase !== 'activities' && S.kidPhase !== 'activity_chosen') S.kidPhase = 'active';
  render(); saveState();
  m.textContent = `Listo: nuevo límite diario ${fm(S.limit)}. Tiempo restante: ${fm(left())}.`;
};
$('#d-yes').onclick = () => {
  const n = parseInt($('#a-dn').value, 10), m = $('#d-msg');
  if (!(n > 0) || n % 15 !== 0) return m.textContent = 'Solo se permiten reducciones en pasos de 15 minutos (15, 30, 45, 60...).';
  if (S.limit - n < 30) return m.textContent = 'El límite diario mínimo es 30 minutos.';
  S.limit -= n;
  if (left() === 0) {
    if (S.pending) { S.pending = null; S.extraResponse = 'rejected'; }
    S.kidPhase = 'dimmed'; resetDimAndCountdown();
  } else if (left() <= 5 && S.kidPhase === 'active' && !S.warn5Dismissed) {
    S.kidPhase = 'warn5';
  }
  render(); saveState();
  m.textContent = S.used > total()
    ? `Límite reducido a ${fm(S.limit)}: el tiempo restante es 0 min y el niño pasa al cierre amable.`
    : `Límite reducido a ${fm(S.limit)}. Tiempo restante: ${fm(left())}.`;
};

$('#n-on').onchange = e => { $('#n-from').disabled = $('#n-to').disabled = !e.target.checked; };
$('#n-save').onclick = () => {
  const from = $('#n-from').value, to = $('#n-to').value;
  if (!from || !to || from === to) return $('#renew-m').textContent = 'Elige horas de inicio y fin distintas.';
  S.night = { on: $('#n-on').checked, from, to };
  saveState();
  $('#renew-m').textContent = S.night.on ? `Horario de descanso guardado (${from} a ${to}).` : 'Horario de descanso desactivado.';
};
$('#renew').onclick = () => {
  applyDailyRenewalToChild(S);
  stash();
  render(); saveState();
  $('#renew-m').textContent = isInRestSchedule()
    ? `Nuevo día: el tiempo se renovó a ${fm(S.limit)}, pero la pantalla de descanso se mantiene hasta que termine el horario (${S.night.to}).`
    : `Nuevo día: el tiempo vuelve a ${fm(S.limit)}.`;
};

/* ---------- HU-10 / HU-28 Informes ---------- */
$$('[data-tab]').forEach(t => t.onclick = () => {
  $$('[data-tab]').forEach(x => x.setAttribute('aria-selected', String(x === t)));
  $$('.tp').forEach(p => p.hidden = p.id !== 't-' + t.dataset.tab);
});

/* ---------- HU-39 Reglas · HU-42 Actividades ---------- */
const addTo = (o, inp, msg, max, draftKey) => {
  const v = $(inp).value.trim(), m = $(msg);
  if (!v || v.length > 30) return m.textContent = 'Escribe un texto de 1 a 30 caracteres.';
  if (Object.keys(o).some(k => k.toLowerCase() === v.toLowerCase())) return m.textContent = 'Ya existe en la lista.';
  o[v] = max && sel(o).length >= max ? 0 : 1;
  $(inp).value = ''; S.drafts[draftKey] = '';
  m.textContent = `Agregado: ${v}.`; render(); saveState();
};
$('#r-add').onclick = () => addTo(S.rules, '#r-new', '#r-m', 3, 'rNew');
$('#a-add').onclick = () => addTo(S.acts, '#a-new', '#a-m', 0, 'aNew');
$('#rl-save').onclick = () => { saveState(); $('#rl-m').textContent = `Reglas guardadas. ${S.kid.nick} las verá en su panel.`; };

/* ---------- HU-27 / HU-38 Notificaciones ---------- */
$('#nt-end').onchange = e => { S.notify = e.target.checked; render(); saveState(); };
$('#nt-voice').onchange = e => {
  S.voice = e.target.checked;
  saveState();
  if (S.voice) say('Hola, soy tu mascota. Te avisaré con calma.');
  else stopAudio();
};

/* ---------- Cerrar sesión / Abrir niño / Demo reset ---------- */
const logout = () => ask('¿Confirmas cerrar sesión?', 'El panel queda protegido. Las reglas y el tiempo del niño se conservan.', 'Sí, cerrar sesión', () => { S.in = false; go('login'); });
$('#logout').onclick = logout;
$('#open-child').onclick = $('#open-child-card').onclick = () => { S.childKidIndex = S.cur; enterChildMode(false); };
$('#home-child').onclick = () => enterChildMode(true);
$('#back-parent').onclick = $('#child-exit-auth').onclick = enterParentMode;
$('#demo-reset').onclick = () => ask('¿Restablecer datos demo?', 'Se borrarán los cambios guardados localmente y se restaurará la cuenta de ejemplo.', 'Restablecer', () => {
  stopAudio();
  clearPhaseTimers();
  localStorage.removeItem(STORAGE_KEY);
  S = defaultState(); kSig = '';
  saveState(); go('home');
});

/* ==================== INTERFAZ DEL NIÑO (15 HU) ==================== */
function renderPinHint() {
  const withCode = S.kids.filter(k => k.code && k.exp > Date.now());
  $('#pin-hint').textContent = withCode.length
    ? `Código activo generado para ${withCode.map(k => `${k.nick}: ${k.code}`).join(' · ')}.`
    : 'Si aún no tienes código, pídele a tu papá o mamá que genere uno en su panel.';
}
const pins = [1, 2, 3, 4].map(n => $('#pin-' + n));
pins.forEach((inp, idx) => {
  inp.addEventListener('input', () => {
    inp.value = inp.value.replace(/\D/g, '').slice(0, 1);
    saveState();
    if (inp.value && idx < 3) pins[idx + 1].focus();
  });
  inp.addEventListener('keydown', e => {
    if (e.key === 'Backspace' && !inp.value && idx > 0) pins[idx - 1].focus();
  });
  inp.addEventListener('paste', e => {
    const txt = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 4);
    if (txt.length === 4) {
      e.preventDefault();
      pins.forEach((p, j) => p.value = txt[j]);
      saveState();
    }
  });
});

$('#f-pin').onsubmit = e => {
  e.preventDefault();
  const code = pins.map(p => p.value).join('');
  if (code.length < 4) {
    $('#pin-err').textContent = '! Escribe los 4 dígitos del código.';
    $('#pin-err').hidden = false; $('#pin-retry').hidden = false;
    return;
  }
  stash();
  const idx = S.kids.findIndex(k => k.code === code && k.exp > Date.now());
  if (idx === -1) {
    $('#pin-err').textContent = '! Código incorrecto o vencido. Pide uno nuevo a mamá o papá.';
    $('#pin-err').hidden = false; $('#pin-retry').hidden = false;
    return;
  }
  $('#pin-err').hidden = true; $('#pin-retry').hidden = true;
  pins.forEach(p => p.value = ''); S.drafts.pin = ['', '', '', ''];
  S.childKidIndex = idx; S.cur = idx; load(idx);
  S.linked = true; S.kid.linked = true;
  saveState();
  goChild(S.petNamed ? 'mascot' : 'pet');
};
$('#pin-retry').onclick = () => {
  pins.forEach(p => p.value = ''); S.drafts.pin = ['', '', '', ''];
  $('#pin-err').hidden = true; $('#pin-retry').hidden = true;
  saveState(); pins[0].focus();
};

$('#f-pet').onsubmit = e => {
  e.preventDefault();
  const raw = $('#pet-name').value.trim();
  const name = raw || 'Nube';
  if (name.length > 12) return $('#pet-err').textContent = 'Máximo 12 letras para el nombre.';
  $('#pet-err').textContent = '';
  S.petName = name; S.petNamed = true; S.kid.petName = name; S.kid.petNamed = true;
  if (!S.kidPhase || S.kidPhase === 'pet') S.kidPhase = 'active';
  S.drafts.petName = '';
  saveState(); goChild('mascot');
};

function setChildPhase(phase) {
  stopAudio();
  S.kidPhase = phase;
  resetDimAndCountdown();
  renderChild();
  startChildTick();
  saveState();
}

function addDayNotification(t, sub) {
  if (S.notify) S.nt.unshift({ t, s: sub, w: 'Ahora' });
}

function finishFarewellSuccess() {
  stopAudio();
  if (!S.done) {
    S.done = true;
    S.used = total();
    S.streak += 1;
    const bonus = S.streak >= 3 ? 5 : 0;
    S.points += 10 + bonus;
    S.lastEarned = 10 + bonus;
    S.lastBonus = bonus;
    S.days[6] = '✓';
    if (Array.isArray(S.calendar) && S.todayDay >= 1 && S.todayDay <= 31) S.calendar[S.todayDay - 1] = '✓';
    S.use[6] = S.used;
    addDayNotification('terminó su tiempo de hoy', S.extra ? `Con ${S.extra} min extra aprobados` : 'Dentro del límite');
  }
  S.kidPhase = 'celebrate';
  resetDimAndCountdown();
  renderChild(); saveState();
}

/* HU-19 + HU-27 CA-04: cuando no se completa el cierre, racha a 0, se conservan puntos y se avisa al padre */
function finishFarewellMissed() {
  stopAudio();
  S.streak = 0;
  S.days[6] = '✗';
  if (Array.isArray(S.calendar) && S.todayDay >= 1 && S.todayDay <= 31) S.calendar[S.todayDay - 1] = '×';
  addDayNotification('no completó el cierre de hoy', 'La mascota le dio ánimo para mañana');
  S.kidPhase = 'encouragement';
  resetDimAndCountdown();
  renderChild(); saveState();
}

/* HU-37 CA-01: siempre proponer 3 actividades con ícono aunque el padre solo tenga 2 activas */
function getThreeActivities() {
  const checked = sel(S.acts);
  const all = Object.keys(S.acts);
  const pool = [...checked];
  for (const a of all) {
    if (pool.length >= 3) break;
    if (!pool.includes(a)) pool.push(a);
  }
  const fallback = ['Dibujar', 'Escuchar un cuento', 'Jugar con la pelota'];
  for (const a of fallback) {
    if (pool.length >= 3) break;
    if (!pool.includes(a)) pool.push(a);
  }
  return pool.slice(0, 3);
}

function renderChild() {
  if (S.cur !== S.childKidIndex) load(S.childKidIndex);
  stash();
  const k = S;
  const pet = k.petName || 'Nube';
  const ageGrp = byAge(k.kid.age || 6);
  const rem = left(k);
  const tot = total(k) || 1;
  const pct = Math.max(0, Math.min(100, Math.round(rem / tot * 100)));
  const activeRules = sel(S.rules);
  const activeActs = getThreeActivities();

  $('#c-who').textContent = `${k.kid.nick}  |  ${pet}`;

  const dimmed = k.kidPhase === 'dimmed' || k.kidPhase === 'farewell';
  $('#child-main').classList.toggle('dimmed', dimmed);
  if (dimmed) $('#child-main').setAttribute('data-dim', String(dimStep));
  else $('#child-main').removeAttribute('data-dim');

  if (S.childView === 'streak') {
    $('#cv-mascot').hidden = true;
    $('#cv-streak').hidden = false;
    $('#c-ttl').textContent = 'Mi racha';
    renderChildStreak(k);
    return;
  }

  $('#cv-mascot').hidden = false;
  $('#cv-streak').hidden = true;

  const titles = {
    active: 'Mi mascota', warn5: 'Mi mascota', dimmed: 'Hora de descansar',
    farewell: 'Hora de dormir', celebrate: '¡Muy bien!', activities: 'Descanso',
    activity_chosen: 'Descanso', rest: 'Descanso', encouragement: 'Mi mascota'
  };
  $('#c-ttl').textContent = titles[k.kidPhase] || 'Mi mascota';

  const makeStatsCol = (includeExtraNote = false) => {
    const low = rem <= 5;
    return h('div', {},
      h('div', { className: 'kid-panel' },
        h('div', { className: 'kid-kpi' },
          h('div', {}, h('b', {}, k.streak), h('span', {}, k.streak === 1 ? 'día' : 'días'), h('div', { className: 'hint' }, 'Racha actual')),
          h('div', {}, h('b', {}, k.points), h('div', { className: 'hint' }, 'Puntos'))
        )
      ),
      k.extraResponse === 'rejected'
        ? h('div', { className: 'kid-panel warn-low' }, h('span', { className: 'kid-badge' }, '🌙 Hora de descansar'), h('h3', {}, 'Solicitud sin tiempo añadido'), h('p', {}, 'Seguimos con el cierre amable.'))
        : h('div', { className: 'kid-panel' + (low ? ' warn-low' : '') },
            low ? h('span', { className: 'kid-badge' }, '⏳ Quedan pocos minutos') : null,
            h('h3', {}, 'Tiempo restante'),
            h('p', { className: 'kid-time' }, rem, h('small', {}, 'min '), h('small', { id: 'c-live-sec' }, `(${String(59 - ((k.usedSec || 0) % 60)).padStart(2, '0')} s)`)),
            h('div', { className: 'kid-bar' + (low ? ' warn-low' : ''), role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': 'Tiempo restante' }, h('i', { style: `width:${pct}%` }))
          ),
      h('div', { className: 'kid-panel' },
        h('h3', {}, 'Reglas de hoy'),
        h('ul', { className: 'kid-rules' },
          h('li', {}, `Límite diario: ${fm(k.limit)}`),
          ...(activeRules.length ? activeRules.map(r => h('li', {}, `✓ ${r}`)) : [h('li', {}, 'Sin condiciones previas')])
        )
      ),
      includeExtraNote
        ? h('p', { className: 'hint' }, 'Una solicitud de tiempo extra al día. El tiempo no se detiene al pedirla.')
        : h('button', { className: 'btn sec block', type: 'button', onclick: () => goChild('streak') }, 'Ver mi racha')
    );
  };

  // Fase 3: Despedida con la mascota (HU-14 CA-01 máx 30s, CA-02 un único final, HU-36, HU-38, HU-44)
  if (k.kidPhase === 'farewell') {
    const isYoung = ageGrp === 0;
    const title = msgs.farewellTitle()[ageGrp];
    const audioMsg = isYoung
      ? `Tus ojos necesitan descansar. Llevemos a ${pet} a dormir.`
      : `Tus ojos necesitan descansar. Despidámonos de ${pet} para mañana.`;
    const listenBtn = h('button', { className: 'btn sec', type: 'button', 'aria-pressed': 'false', onclick: ev => say(audioMsg, ev.currentTarget) }, '♪ Escuchar');
    const leftCard = h('section', { className: 'kid-hero' },
      h('span', { className: 'kid-msg-icon', 'aria-hidden': 'true' }, '🌙'),
      h('h2', {}, title),
      h('img', { className: 'mascot', src: '../assets/images/mascota-aviso.svg', alt: `${pet} con sueño`, width: 220, height: 257 }),
      listenBtn,
      h('p', { className: 'hint', id: 'farewell-count', role: 'status' }, `Tu mascota se dormirá sola en ${farewellSec} s`),
      h('p', { className: 'hint', id: 'c-audio-note', role: 'status' })
    );
    const rightCard = isYoung
      ? h('section', { className: 'kid-panel white' },
          h('h3', {}, `Llevemos a ${pet} a dormir`),
          h('p', {}, 'Un clic y a descansar.'),
          h('button', { className: 'btn block', type: 'button', onclick: finishFarewellSuccess }, 'Llevar a dormir'),
          h('p', { className: 'hint' }, '4–6 años · Cierre en un toque.')
        )
      : h('section', { className: 'kid-panel white' },
          h('h3', {}, '¿Cómo quieres despedirte de tu mascota?'),
          h('p', {}, 'Mañana seguiremos juntos.'),
          h('div', { className: 'kid-opts' },
            ...['Arrullar', 'Cantar', 'Buenas noches'].map(opt => h('button', {
              className: 'btn sec' + (k.farewellOption === opt ? ' picked' : ''),
              type: 'button',
              onclick: () => { k.farewellOption = opt; renderChild(); saveState(); }
            }, opt))
          ),
          h('p', { className: 'hint' }, `Elección: ${k.farewellOption || 'Buenas noches'}`),
          h('button', { className: 'btn block', type: 'button', onclick: finishFarewellSuccess }, 'Llevar a dormir')
        );
    $('#cv-mascot').replaceChildren(h('div', { className: 'kid-grid' }, leftCard, rightCard));
    return;
  }

  // Fase 2: Atenuación progresiva por pasos de 100% a 40% en 60s (HU-13, HU-26 CA-02, HU-36 CA-01/02)
  if (k.kidPhase === 'dimmed') {
    const title = k.paused ? 'Mamá/Papá pidió un descanso' : msgs.dimTitle()[ageGrp];
    const body = k.paused ? 'Tus ojos necesitan descansar. Tu tiempo se conserva.' : msgs.dimBody()[ageGrp];
    const audioMsg = `${title} ${body}`;
    const leftCard = h('section', { className: 'kid-hero' },
      h('span', { className: 'kid-msg-icon', 'aria-hidden': 'true' }, '😴'),
      h('h2', {}, title),
      h('button', { className: 'btn sec', type: 'button', 'aria-pressed': 'false', onclick: ev => say(audioMsg, ev.currentTarget) }, '♪ Escuchar'),
      h('img', { className: 'mascot', src: '../assets/images/mascota-aviso.svg', alt: `${pet} somnoliento`, width: 220, height: 257 }),
      h('p', { className: 'kid-sub' }, `${body} · Restante: ${rem} min`),
      h('p', { className: 'hint', id: 'dim-level' }, `Luminosidad de pantalla: ${100 - dimStep * 15}%`),
      k.paused ? h('p', { className: 'hint', id: 'pause-count', role: 'status' }, `Cierre amable automático en ${farewellSec} s`) : null,
      h('p', { className: 'hint', id: 'c-audio-note', role: 'status' }),
      h('button', { className: 'btn', type: 'button', onclick: () => setChildPhase('farewell') }, `Despedirme de ${pet}`)
    );
    const rightCard = h('section', { className: 'kid-panel white' },
      h('h3', {}, 'Es momento de descansar'),
      h('p', {}, k.paused ? 'Mamá o papá pidió un descanso breve. Tu mascota te acompaña con calma.' : 'Tu mascota te acompaña. Podemos despedirnos con calma.'),
      h('h3', {}, 'Reglas de hoy'),
      h('ul', { className: 'kid-rules' },
        h('li', {}, `${fm(k.limit)} de pantalla`),
        ...activeRules.map(r => h('li', {}, `✓ ${r}`))
      )
    );
    $('#cv-mascot').replaceChildren(h('div', { className: 'kid-grid' }, leftCard, rightCard));
    return;
  }

  // Celebración día cumplido (HU-17 / HU-18)
  if (k.kidPhase === 'celebrate') {
    const pts = k.lastEarned || 10;
    const bonus = k.lastBonus || 0;
    const cel = h('section', { className: 'kid-celebrate' },
      h('img', { className: 'mascot', src: '../assets/images/mascota-activa.svg', alt: `${pet} celebrando`, width: 220, height: 257 }),
      h('div', {},
        h('h2', {}, '¡Muy bien!'),
        h('p', { className: 'big', style: 'text-align:left;margin:12px 0' }, `+${pts} puntos`),
        bonus ? h('p', {}, `Incluye +${bonus} puntos de bonus · Desde el tercer día consecutivo`) : null,
        h('p', {}, '✓ Día cumplido en tu calendario'),
        h('button', { className: 'btn', type: 'button', onclick: () => setChildPhase('activities') }, 'Continuar')
      )
    );
    $('#cv-mascot').replaceChildren(cel);
    return;
  }

  // Elegir actividad sin pantalla (HU-15 / HU-37 CA-01: 3 actividades con ícono)
  if (k.kidPhase === 'activities') {
    const leftCard = h('section', { className: 'kid-hero' },
      h('h2', {}, '¿Qué quieres hacer ahora?'),
      h('div', { className: 'zzz-wrap' },
        h('img', { className: 'mascot', src: '../assets/images/mascota-descanso.svg', alt: `${pet} descansando`, width: 220, height: 257 }),
        h('span', { className: 'zzz lg', 'aria-hidden': 'true' }, 'Zzz')
      ),
      h('p', { className: 'kid-sub' }, 'Elige una actividad sin pantalla con tu mascota.')
    );
    const rightCard = h('section', { className: 'kid-panel white' },
      h('h3', {}, 'Fuera de la pantalla'),
      h('p', {}, 'Elige lo que te apetezca.'),
      h('div', { className: 'kid-opts' },
        ...activeActs.map(act => h('button', {
          className: 'btn sec', type: 'button',
          onclick: () => { k.chosenActivity = act; setChildPhase('activity_chosen'); }
        }, `${actIcon(act)} ${act}`)),
        h('button', { className: 'btn mint', type: 'button', onclick: () => setChildPhase('rest') }, '🌙 Descansar sin elegir')
      )
    );
    $('#cv-mascot').replaceChildren(h('div', { className: 'kid-grid' }, leftCard, rightCard));
    return;
  }

  // Actividad sin pantalla elegida (HU-37 CA-02)
  if (k.kidPhase === 'activity_chosen') {
    const act = k.chosenActivity || activeActs[0] || 'Dibujar';
    const leftCard = h('section', { className: 'kid-hero' },
      h('span', { className: 'kid-msg-icon', 'aria-hidden': 'true' }, actIcon(act)),
      h('h2', {}, act === 'Dibujar' ? '¡Dibuja a tu mascota!' : `¡Hora de ${act.toLowerCase()}!`),
      h('img', { className: 'mascot', src: '../assets/images/mascota-activa.svg', alt: `${pet} feliz`, width: 220, height: 257 }),
      h('p', { className: 'kid-sub' }, 'Esta actividad no usa la pantalla.')
    );
    const rightCard = h('section', { className: 'kid-panel white' },
      h('h3', {}, `${actIcon(act)} ${act}`),
      h('p', {}, 'Tu mascota celebra tu elección. No tienes que completar nada aquí.'),
      h('div', { className: 'kid-opts' },
        h('button', { className: 'btn sec', type: 'button', onclick: () => setChildPhase('activities') }, 'Elegir otra actividad'),
        h('button', { className: 'btn', type: 'button', onclick: () => setChildPhase('rest') }, `Dejar a ${pet} descansar`)
      )
    );
    $('#cv-mascot').replaceChildren(h('div', { className: 'kid-grid' }, leftCard, rightCard));
    return;
  }

  // Pantalla de descanso final (HU-15 CA-01/02/03: sin juegos, con acceso a HU-37 y se mantiene hasta renovación/fin horario)
  if (k.kidPhase === 'rest') {
    const restMsg = isInRestSchedule()
      ? `Horario de descanso activo hasta las ${S.night.to}.`
      : 'Tu tiempo vuelve a estar disponible cuando se renueve el día.';
    const restCard = h('section', { className: 'kid-rest' },
      h('h2', {}, '¡Hasta mañana! Hora de descansar'),
      h('div', { className: 'zzz-wrap' },
        h('img', { className: 'mascot', src: '../assets/images/mascota-descanso.svg', alt: `${pet} durmiendo`, width: 220, height: 257 }),
        h('span', { className: 'zzz lg', 'aria-hidden': 'true' }, 'Zzz')
      ),
      h('p', { className: 'kid-sub' }, `${pet} está durmiendo. Tú también puedes descansar de la pantalla.`),
      h('p', { className: 'hint' }, restMsg),
      h('button', { className: 'btn sec', type: 'button', onclick: () => setChildPhase('activities') }, '🎨 Elegir una actividad sin pantalla')
    );
    $('#cv-mascot').replaceChildren(restCard);
    return;
  }

  // Mensaje de ánimo al no lograr la racha (HU-19)
  if (k.kidPhase === 'encouragement') {
    const leftCard = h('section', { className: 'kid-hero' },
      h('h2', {}, 'Mañana lo intentamos juntos'),
      h('img', { className: 'mascot', src: '../assets/images/mascota-activa.svg', alt: `${pet} animando`, width: 220, height: 257 }),
      h('p', { className: 'kid-sub' }, 'Tus días cumplidos siguen aquí. Tus puntos también.'),
      h('button', { className: 'btn sec', type: 'button', onclick: () => goChild('streak') }, 'Ver mis días cumplidos')
    );
    const rightCol = h('div', {},
      h('div', { className: 'kid-stats-split' },
        h('section', { className: 'kid-stat-box' },
          h('div', { className: 'kid-stat-num' }, h('b', {}, k.streak), h('span', {}, k.streak === 1 ? 'día' : 'días')),
          h('p', { className: 'kid-stat-lbl' }, 'Racha actual')
        ),
        h('section', { className: 'kid-stat-box' },
          h('div', { className: 'kid-stat-num' }, h('b', {}, k.points)),
          h('p', { className: 'kid-stat-lbl' }, 'Puntos conservados')
        )
      ),
      h('section', { className: 'kid-panel white kid-note-card' },
        h('p', {}, 'No se quitan puntos ni accesorios.'),
        h('button', { className: 'btn sec block', type: 'button', onclick: () => setChildPhase('rest') }, 'Ir a descansar')
      )
    );
    $('#cv-mascot').replaceChildren(h('div', { className: 'kid-grid' }, leftCard, rightCol));
    return;
  }

  // Fase 1: Aviso de 5 minutos + Solicitud «un ratito más» (HU-12 CA-01/02/03, HU-21, HU-36, HU-38, HU-44)
  if (k.kidPhase === 'warn5') {
    let title = msgs.warnTitle()[ageGrp];
    let body = msgs.warnBody()[ageGrp];
    let imgSrc = '../assets/images/mascota-aviso.svg';
    let mainAction;

    if (k.pending) {
      title = 'Esperando la respuesta de mamá o papá';
      body = 'Tu tiempo sigue corriendo mientras esperamos.';
      mainAction = h('button', { className: 'btn mint', type: 'button', disabled: true }, 'Solicitud enviada · esperando…');
    } else if (k.extraResponse === 'approved') {
      title = '¡Tienes 10 minutos más!';
      body = 'Mamá o papá aprobó tu solicitud. Después descansamos.';
      imgSrc = '../assets/images/mascota-activa.svg';
      mainAction = h('button', { className: 'btn', type: 'button', onclick: () => { k.extraResponse = null; setChildPhase('active'); } }, 'Continuar');
    } else if (k.extraResponse === 'rejected') {
      title = 'Hoy seguimos con el cierre';
      body = 'Tus ojos necesitan descansar. Seguimos con el cierre.';
      mainAction = h('button', { className: 'btn sec', type: 'button', onclick: () => { k.extraResponse = null; k.used = total(k); setChildPhase('dimmed'); } }, 'Continuar con el cierre');
    } else if (k.extraUsedToday) {
      mainAction = h('button', { className: 'btn mint', type: 'button', disabled: true }, 'Hoy ya pediste un ratito más');
    } else {
      mainAction = h('button', {
        className: 'btn sec', type: 'button',
        onclick: () => { k.pending = { min: 10 }; k.extraUsedToday = true; renderChild(); saveState(); }
      }, 'Pedir un ratito más');
    }

    const showEntendido = !k.pending && k.extraResponse !== 'approved' && k.extraResponse !== 'rejected';
    const leftCard = h('section', { className: 'kid-hero' },
      h('span', { className: 'kid-msg-icon', 'aria-hidden': 'true' }, '👀'),
      h('h2', {}, title),
      h('button', { className: 'btn sec', type: 'button', 'aria-pressed': 'false', onclick: ev => say(body, ev.currentTarget) }, '♪ Escuchar'),
      h('img', { className: 'mascot', src: imgSrc, alt: `${pet} dando aviso`, width: 220, height: 257 }),
      h('p', { className: 'kid-sub' }, body),
      h('p', { className: 'hint', id: 'c-audio-note', role: 'status' }),
      h('div', { className: 'row' },
        showEntendido ? h('button', { className: 'btn', type: 'button', onclick: () => { k.warn5Dismissed = true; setChildPhase('active'); } }, 'Entendido') : null,
        mainAction
      )
    );
    $('#cv-mascot').replaceChildren(h('div', { className: 'kid-grid' }, leftCard, makeStatsCol(true)));
    return;
  }

  // Estado Activo normal (HU-07, HU-11, HU-39, HU-44)
  const greetMsg = msgs.greet(k.kid.nick, pet)[ageGrp];
  const leftCard = h('section', { className: 'kid-hero' },
    h('h2', {}, `¡Hola! Soy ${pet}.`),
    h('img', { className: 'mascot', src: '../assets/images/mascota-activa.svg', alt: `${pet} feliz`, width: 220, height: 257 }),
    h('p', { className: 'kid-sub' }, greetMsg),
    h('div', { className: 'row' },
      h('button', { className: 'btn sec', type: 'button', 'aria-pressed': 'false', onclick: ev => say(greetMsg, ev.currentTarget) }, '♪ Escuchar'),
      h('button', { className: 'btn sec', type: 'button', onclick: () => { $('#pet-name').value = pet; goChild('pet'); } }, 'Cambiar nombre'),
      h('button', { className: 'btn', type: 'button', onclick: () => setChildPhase('farewell') }, 'Despedirme')
    ),
    h('p', { className: 'hint', id: 'c-audio-note', role: 'status' }),
    h('div', { className: 'kid-sim', 'aria-label': 'Controles de simulación de tiempo' },
      h('button', {
        className: 'chip', type: 'button',
        onclick: () => {
          k.used = Math.min(total(k), k.used + 5);
          if (left(k) === 0) {
            if (k.pending) { k.pending = null; k.extraResponse = 'rejected'; }
            setChildPhase('dimmed');
          } else if (left(k) <= 5 && !k.warn5Dismissed) setChildPhase('warn5');
          else { renderChild(); saveState(); }
        }
      }, 'Simular −5 min'),
      h('button', {
        className: 'chip', type: 'button',
        onclick: () => { k.used = Math.max(k.used, total(k) - 5); k.warn5Dismissed = false; setChildPhase('warn5'); }
      }, 'Ir a 5 min (Fase 1)'),
      h('button', {
        className: 'chip', type: 'button',
        onclick: () => { k.used = total(k); if (k.pending) { k.pending = null; k.extraResponse = 'rejected'; } setChildPhase('dimmed'); }
      }, 'Agotar tiempo (Fase 2)'),
      h('button', {
        className: 'chip', type: 'button',
        onclick: finishFarewellMissed
      }, 'Simular día no cumplido')
    )
  );
  $('#cv-mascot').replaceChildren(h('div', { className: 'kid-grid' }, leftCard, makeStatsCol(false)));
}

function renderChildStreak(k) {
  const cal = Array.isArray(k.calendar) ? k.calendar : Array(31).fill('—');
  const offset = 3; // Octubre 2026 empieza jueves
  const cells = [];
  for (let e = 0; e < offset; e++) cells.push(h('div', { 'aria-hidden': 'true' }));
  for (let d = 1; d <= 31; d++) {
    const st = cal[d - 1] || '—';
    const cls = 'cal-day' + (st === '✓' ? ' ok' : st === '×' ? ' miss' : '') + (d === k.todayDay ? ' today' : '');
    cells.push(h('div', { className: cls }, h('b', {}, d), h('span', {}, st)));
  }
  const calCard = h('section', { className: 'kid-panel white' },
    h('h3', {}, `Calendario de ${k.kid.nick} · Octubre 2026`),
    h('div', { className: 'cal-head' }, ...L.map(d => h('span', {}, d))),
    h('div', { className: 'cal-grid' }, ...cells),
    h('div', { className: 'cal-legend' },
      h('span', {}, '✓ Cumplido'),
      h('span', {}, '× No cumplido'),
      h('span', {}, '— Sin registro')
    )
  );
  const progCol = h('div', {},
    h('div', { className: 'kid-stats-split' },
      h('section', { className: 'kid-stat-box' },
        h('div', { className: 'kid-stat-num' }, h('b', {}, k.streak), h('span', {}, k.streak === 1 ? 'día' : 'días')),
        h('p', { className: 'kid-stat-lbl' }, 'Racha actual')
      ),
      h('section', { className: 'kid-stat-box' },
        h('div', { className: 'kid-stat-num' }, h('b', {}, k.points)),
        h('p', { className: 'kid-stat-lbl' }, 'Puntos')
      )
    ),
    h('section', { className: 'kid-panel white kid-note-card' },
      h('p', {}, 'Cada día es una nueva oportunidad.'),
      h('button', { className: 'btn sec block', type: 'button', onclick: () => goChild('mascot') }, 'Volver a mi mascota')
    )
  );
  $('#cv-streak').replaceChildren(h('div', { className: 'kid-grid' }, calCard, progCol));
}

/* ---------- Listeners de borradores, visibilidad y sincronización ---------- */
['#r-mail', '#p-nick', '#r-new', '#a-new', '#pet-name'].forEach(selStr => {
  const el = $(selStr);
  if (el) el.addEventListener('input', saveState);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopAudio(); saveState(); }
});
window.addEventListener('pagehide', () => { stopAudio(); saveState(); });
window.addEventListener('storage', ev => {
  if (ev.key === STORAGE_KEY) {
    loadState();
    if (S.mode === 'child') renderChild();
    else render();
  }
});

// Verificar cada 15s cambio de día local (00:00) para HU-32 CA-01
setInterval(checkMidnightRollover, 15000);

/* ---------- Inicialización ---------- */
loadState();
checkMidnightRollover();
applyDraftsToDOM();
if (location.hash === '#nino') enterChildMode(false);
else if (S.mode === 'child') enterChildMode(false);
else go(S.in ? (S.parentView || 'inicio') : (AUTH.includes(S.parentView) ? S.parentView : 'home'));

if (S.code && S.exp > Date.now() && $('#code')) {
  $('#code').textContent = S.code.split('').join(' ');
  $('#code').setAttribute('aria-label', 'Código ' + S.code.split('').join(' '));
  tick(); timer = setInterval(tick, 1000);
}
