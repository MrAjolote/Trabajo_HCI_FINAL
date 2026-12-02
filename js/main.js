/* Movikids · Panel Familiar y Espacio del Niño.
   Persistencia local con tiempo real, navegación History API, moderación léxica,
   chat seguro con Gemini Interactions API, voz ElevenLabs por género y flujo de Descanso Creativo. */
'use strict';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const h = (t, p = {}, ...k) => {
  const e = document.createElement(t);
  for (const [a, v] of Object.entries(p)) {
    if (v === null || v === undefined || v === false) continue;
    if (a === 'className') e.className = v;
    else if (a.startsWith('on') && typeof v === 'function') e[a] = v;
    else if (a in e && !a.includes('-') && a !== 'list') e[a] = v;
    else e.setAttribute(a, v);
  }
  k.forEach(x => { if (x !== null && x !== undefined && x !== false) e.append(x); });
  return e;
};

const fm = m => { m = Math.max(0, Math.round(m)); return m >= 60 ? `${m / 60 | 0} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`; };
const L = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const mailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const STORAGE_KEY = 'movikids_state_v1';
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shortDateLabel = (d = new Date()) => d.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

/* ---------- Configuración de APIs (Gemini + ElevenLabs) ---------- */
const GEMINI_KEY = 'AQ.Ab8RN6IJg2je8T36VQL8DfvFgFEeOqA1CgrSL_dDr9x2cebQwA';
const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-3.8-flash'];
const ELEVEN_KEY = 'sk_1ef39bfbf11b75750ebeef1fc16e78c24124b95cc5a3f08a';
const ELEVEN_VOICES = {
  female: {
    primary: 'nH81SxhcPaX89XdDlp2m',
    freeFallback: 'EXAVITQu4vr4xnSDxMaL' // Voz femenina premade ElevenLabs compatible con plan gratuito
  },
  male: {
    primary: '94zOad0g7T7K4oa7zhDq',
    freeFallback: 'TX3LPaxmHKxFdv7VOQHJ' // Voz masculina premade ElevenLabs compatible con plan gratuito
  }
};

/* ---------- Actividades e Íconos (con etiquetado de Calma Nocturna) ---------- */
const ACT_ICONS = {
  'Dibujar': '🎨',
  'Jugar con la pelota': '⚽',
  'Jugar con juguetes': '🧸',
  'Ayudar en casa': '🧹',
  'Escuchar un cuento': '📖',
  'Jugar con muñecas': '🪆'
};
const CALM_ACTS = new Set(['Dibujar', 'Escuchar un cuento', 'Jugar con muñecas', 'Jugar con juguetes']);
const isSoccerAct = name => /pelota|futbol|fútbol|balon|balón/i.test(String(name || ''));
const actIcon = name => ACT_ICONS[name] || (isSoccerAct(name) ? '⚽' : '✨');
const isCalmAct = name => CALM_ACTS.has(name) || /dibuj|cuento|pint|leer|dormir|armar|muñec|rompecabez/i.test(name);

/* ---------- Filtro de Moderación Léxica Infantil (HU-07 / Evaluación Clínica) ---------- */
const BAD_STEMS = [
  'puta', 'puto', 'mierda', 'carajo', 'pendej', 'cabron', 'cojud', 'huevon', 'weon',
  'conchatumadre', 'concha', 'ctm', 'hdp', 'culer', 'culo', 'verga', 'pinga', 'picha',
  'chucha', 'maric', 'zorra', 'perra', 'idiot', 'estupid', 'imbecil', 'tarad', 'maldit',
  'babos', 'basura', 'fuck', 'shit', 'bitch', 'asshole', 'dick', 'cunt', 'bastard',
  'porno', 'sexo', 'suicid', 'matar'
];
function normalizeLex(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[@4]/g, 'a')
    .replace(/3/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/0/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/7/g, 't')
    .replace(/(.)\1{2,}/g, '$1');
}
function hasProfanity(str) {
  const clean = normalizeLex(str);
  if (!clean) return false;
  const tokens = clean.split(/[^a-z0-9ñ]+/).filter(Boolean);
  const compact = tokens.join('');
  return BAD_STEMS.some(stem =>
    tokens.some(tok => tok === stem || tok.startsWith(stem) || (stem.length >= 4 && tok.includes(stem))) ||
    (stem.length >= 5 && compact.includes(stem))
  );
}

/* ---------- Control de Audio (ElevenLabs TTS + respaldo Web Speech + parada estricta) ---------- */
let audioToken = 0;
let activeSpeakBtn = null;
let audioAbort = null;
const ttsCache = new Map();
const blockedVoiceIds = new Set();
const sharedAudio = new Audio();
const SILENT_WAV = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function unlockSharedAudio() {
  try {
    if (!sharedAudio.paused) return;
    sharedAudio.muted = true;
    sharedAudio.src = SILENT_WAV;
    const p = sharedAudio.play();
    if (p && typeof p.then === 'function') {
      p.then(() => { sharedAudio.pause(); sharedAudio.muted = false; }).catch(() => { sharedAudio.muted = false; });
    } else {
      sharedAudio.muted = false;
    }
  } catch (_) {}
}

function setAudioNote(msg) {
  const n1 = $('#c-audio-note');
  const n2 = $('#pet-voice-note');
  if (n1) n1.textContent = msg;
  if (n2) n2.textContent = msg;
}

function resetSpeakBtn(btn) {
  if (!btn) return;
  btn.textContent = btn.dataset.origLabel || '♪ Escuchar';
  btn.setAttribute('aria-pressed', 'false');
}

function stopAudio() {
  audioToken++;
  if (audioAbort) {
    try { audioAbort.abort(); } catch (_) {}
    audioAbort = null;
  }
  sharedAudio.onended = null;
  sharedAudio.onerror = null;
  try {
    sharedAudio.pause();
    sharedAudio.currentTime = 0;
  } catch (_) {}
  if ('speechSynthesis' in window) {
    try { speechSynthesis.cancel(); } catch (_) {}
  }
  if (activeSpeakBtn) {
    resetSpeakBtn(activeSpeakBtn);
    activeSpeakBtn = null;
  }
}

function speakFallback(t, gender, tok, done) {
  if (!('speechSynthesis' in window) || !t) { done(); return; }
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = 'es-PE';
    u.rate = 0.94;
    u.pitch = gender === 'male' ? 0.92 : 1.2;
    const voices = speechSynthesis.getVoices?.() || [];
    const esVoices = voices.filter(v => /^es/i.test(v.lang));
    if (esVoices.length) {
      const wantMale = gender === 'male';
      const picked = esVoices.find(v => wantMale
        ? /pablo|raul|jorge|diego|carlos|male|hombre|alvaro|mateo/i.test(v.name)
        : /sabina|helena|paulina|laura|monica|lucia|mia|female|mujer|dalia|elena/i.test(v.name));
      if (picked) u.voice = picked;
    }
    u.onend = () => { if (tok === audioToken) done(); };
    u.onerror = () => { if (tok === audioToken) done(); };
    speechSynthesis.speak(u);
  } catch (_) {
    done();
  }
}

async function fetchElevenAudioUrl(text, gender, ctrl) {
  const pair = ELEVEN_VOICES[gender] || ELEVEN_VOICES.female;
  const candidates = [pair.primary, pair.freeFallback].filter((id, i, arr) => id && arr.indexOf(id) === i && !blockedVoiceIds.has(id));
  if (!candidates.length) candidates.push(pair.freeFallback);

  let usedFreeFallback = false;
  for (const voiceId of candidates) {
    const cacheKey = `${voiceId}|${text}`;
    if (ttsCache.has(cacheKey)) {
      return { url: ttsCache.get(cacheKey), voiceId, usedFreeFallback: voiceId === pair.freeFallback };
    }
    const payloads = [
      { text, model_id: 'eleven_flash_v2_5', language_code: 'es', voice_settings: { stability: 0.65, similarity_boost: 0.8 } },
      { text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.65, similarity_boost: 0.8 } }
    ];
    for (let attempt = 0; attempt < payloads.length; attempt++) {
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
        method: 'POST',
        headers: {
          'xi-api-key': ELEVEN_KEY,
          'Content-Type': 'application/json',
          'Accept': 'audio/mpeg'
        },
        body: JSON.stringify(payloads[attempt]),
        signal: ctrl.signal
      });
      if (res.ok) {
        const blob = await res.blob();
        if (blob && blob.size > 0) {
          const url = URL.createObjectURL(blob);
          ttsCache.set(cacheKey, url);
          return { url, voiceId, usedFreeFallback: voiceId === pair.freeFallback };
        }
      }
      if (res.status === 402 || res.status === 404) {
        blockedVoiceIds.add(voiceId);
        usedFreeFallback = true;
        break; // probar inmediatamente la voz gratuita equivalente
      }
      if (res.status === 429) {
        await new Promise(r => setTimeout(r, 550));
        continue;
      }
      if (res.status === 400 || res.status === 422) {
        continue; // probar el otro model_id
      }
      throw new Error('ElevenLabs HTTP ' + res.status);
    }
  }
  throw new Error('ElevenLabs sin voz disponible');
}

async function say(t, btn = null, genderOverride = null) {
  const wasSame = btn && activeSpeakBtn === btn;
  stopAudio();
  if (wasSame || !t) return;

  if (!S.voice && !genderOverride) {
    setAudioNote('El audio suave está silenciado en Notificaciones (se mantiene el aviso visual).');
    return;
  }

  unlockSharedAudio();
  const tok = audioToken;
  const k = activeChild();
  const gender = genderOverride || (S.mode === 'child' ? k?.petGender : S.petGender) || S.petGender || 'female';

  if (btn) {
    if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
    activeSpeakBtn = btn;
    btn.textContent = '⏳ Cargando voz…';
    btn.setAttribute('aria-pressed', 'true');
  }
  setAudioNote('');

  const finish = () => {
    if (tok !== audioToken) return;
    sharedAudio.onended = null;
    sharedAudio.onerror = null;
    if (activeSpeakBtn) {
      resetSpeakBtn(activeSpeakBtn);
      activeSpeakBtn = null;
    }
  };

  try {
    const ctrl = new AbortController();
    audioAbort = ctrl;
    const { url, usedFreeFallback } = await fetchElevenAudioUrl(t, gender, ctrl);
    if (tok !== audioToken) return;
    audioAbort = null;

    if (btn && activeSpeakBtn === btn) btn.textContent = '■ Detener';
    setAudioNote(
      usedFreeFallback
        ? `🔊 Voz ${gender === 'male' ? 'masculina' : 'femenina'} (ElevenLabs estándar activa).`
        : `🔊 Voz ${gender === 'male' ? 'masculina' : 'femenina'} de ElevenLabs activa.`
    );

    sharedAudio.onended = finish;
    sharedAudio.onerror = () => {
      if (tok !== audioToken) return;
      sharedAudio.onended = null;
      sharedAudio.onerror = null;
      if (btn && activeSpeakBtn === btn) btn.textContent = '■ Detener';
      speakFallback(t, gender, tok, finish);
    };
    sharedAudio.muted = false;
    sharedAudio.src = url;
    sharedAudio.currentTime = 0;
    await sharedAudio.play();
  } catch (err) {
    if (tok !== audioToken || err?.name === 'AbortError') return;
    audioAbort = null;
    if (btn && activeSpeakBtn === btn) btn.textContent = '■ Detener';
    setAudioNote('🔊 Voz del navegador activa (respaldo local).');
    speakFallback(t, gender, tok, finish);
  }
}

/* ---------- Chat seguro con Gemini API (Interactions API + respaldo local amable) ---------- */
function extractGeminiText(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data.output_text === 'string' && data.output_text.trim()) return data.output_text.trim();
  if (Array.isArray(data.outputs)) {
    const out = data.outputs
      .map(o => o?.text || (Array.isArray(o?.content) ? o.content.map(c => c?.text || '').join('') : ''))
      .join(' ')
      .trim();
    if (out) return out;
  }
  if (Array.isArray(data.steps)) {
    const modelSteps = data.steps.filter(s => s?.type === 'model_output');
    const st = (modelSteps.length ? modelSteps : data.steps.filter(s => s?.type !== 'thought' && Array.isArray(s?.content)))
      .flatMap(s => s.content || [])
      .filter(c => c?.type === 'text' || typeof c?.text === 'string')
      .map(c => c.text)
      .join(' ')
      .trim();
    if (st) return st;
  }
  const cand = data.candidates?.[0]?.content?.parts?.map(p => p?.text || '').join(' ').trim();
  return cand || '';
}

function localMascotReply(userMsg, pet, nick, ageGrp, rem) {
  const m = normalizeLex(userMsg);
  if (/cuento|historia|habia/.test(m)) {
    return ageGrp === 0
      ? `Había un pingüino llamado ${pet} que miraba las nubes con ${nick} antes de descansar feliz.`
      : `Había una vez un pequeño explorador y ${pet}, que pintaron montañas doradas y descansaron mirando las estrellas.`;
  }
  if (/dibuj|pint|paisaje|color/.test(m)) {
    return `¡Qué linda idea, ${nick}! Podemos imaginar dos montañas verdes, un río azul y un gran sol brillante.`;
  }
  if (/hola|buen|como estas|que tal/.test(m)) {
    return `¡Hola, ${nick}! Estoy muy contento de acompañarte hoy. Nos quedan ${rem} minutos tranquilos.`;
  }
  if (/cansad|sueno|dormir|ojos/.test(m)) {
    return `Cuando los ojitos se cansan, respirar suave y cerrar la pantalla nos hace sentir súper bien.`;
  }
  if (/jugar|juego|pelota|muñec/.test(m)) {
    return `¡Me encanta! Jugar fuera de la pantalla después de nuestro tiempo juntos es muy divertido.`;
  }
  return ageGrp === 0
    ? `¡Qué bonito lo que dices, ${nick}! Me gusta mucho conversar contigo con calma.`
    : `¡Qué genial, ${nick}! Gracias por contármelo; disfruto mucho acompañarte hoy.`;
}

async function askGeminiMascot(userMsg, k) {
  const pet = k.petName || 'Nube';
  const nick = k.kid?.nick || 'amigo';
  const age = k.kid?.age || 6;
  const gender = k.petGender || 'female';
  const rem = left(k);
  const sys = `Eres ${pet}, la mascota pingüino amable de Movikids (${gender === 'male' ? 'masculino' : 'femenina'}). Hablas en español claro y afectuoso con ${nick}, de ${age} años. Responde en máximo 2 oraciones breves (máximo 28 palabras). Fomenta la calma, la imaginación, el dibujo en papel y cuidar los ojos descansando de la pantalla (quedan ${rem} min). Nunca pidas datos personales ni sugieras videojuegos.`;
  const recent = (k.chat || []).slice(-4).map(c => `${c.from === 'kid' ? nick : pet}: ${c.text}`).join('\n');
  const fullInput = recent ? `${recent}\n${nick}: ${userMsg}` : userMsg;

  for (const modelId of GEMINI_MODELS) {
    try {
      const ctrl = new AbortController();
      const tId = setTimeout(() => ctrl.abort(), 7000);
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
        body: JSON.stringify({ model: modelId, system_instruction: sys, input: fullInput, store: false }),
        signal: ctrl.signal
      });
      clearTimeout(tId);
      if (!res.ok) continue;
      const data = await res.json();
      const txt = extractGeminiText(data);
      if (txt && !hasProfanity(txt)) return txt.slice(0, 240);
    } catch (_) {
      break;
    }
  }
  return localMascotReply(userMsg, pet, nick, byAge(age), rem);
}

let chatSending = false;
async function sendPetMessage(rawText) {
  const msg = String(rawText || '').trim();
  if (!msg || chatSending) return;
  if (S.voice) unlockSharedAudio();
  if (S.cur !== S.childKidIndex) load(S.childKidIndex);
  const k = S;
  if (!Array.isArray(k.chat) || !k.chat.length) {
    k.chat = [{ from: 'pet', text: `¡Hola ${k.kid.nick}! ¿Qué me quieres contar hoy?` }];
  }

  if (hasProfanity(msg)) {
    const gentle = 'Prefiero que conversemos con palabras amables 💙 ¿Me cuentas qué te gustaría imaginar o dibujar hoy?';
    k.chat.push({ from: 'pet', text: gentle });
    k.chat = k.chat.slice(-20);
    renderChild(); saveState();
    if (S.voice) say(gentle);
    return;
  }

  k.chat.push({ from: 'kid', text: msg.slice(0, 120) });
  k.chat = k.chat.slice(-20);
  chatSending = true;
  renderChild(); saveState();

  const reply = await askGeminiMascot(msg, k);
  chatSending = false;
  if (S.cur !== S.childKidIndex) load(S.childKidIndex);
  S.chat.push({ from: 'pet', text: reply });
  S.chat = S.chat.slice(-20);
  stash();
  saveState();
  if (S.mode === 'child' && S.childView === 'mascot') {
    renderChild();
    if (S.voice) say(reply);
  }
}

/* ---------- Lienzo y Cámara para Descanso Creativo (Wireframes de Paisaje) ---------- */
let cameraStream = null;
let brushColor = '#1f2933';

function stopCamera() {
  if (cameraStream) {
    try { cameraStream.getTracks().forEach(t => t.stop()); } catch (_) {}
    cameraStream = null;
  }
}

function drawLandscapeTemplate(ctx, w, hgt) {
  ctx.fillStyle = '#fcfffe';
  ctx.fillRect(0, 0, w, hgt);

  // Sol radiante arriba a la derecha
  const sx = w * 0.8, sy = hgt * 0.2, sr = 24;
  ctx.save();
  ctx.strokeStyle = '#4b5563';
  ctx.lineWidth = 2.2;
  ctx.fillStyle = '#fff9db';
  ctx.beginPath();
  ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI * 2 * i) / 8;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(ang) * (sr + 7), sy + Math.sin(ang) * (sr + 7));
    ctx.lineTo(sx + Math.cos(ang) * (sr + 16), sy + Math.sin(ang) * (sr + 16));
    ctx.stroke();
  }

  // Dos montañas suaves al fondo
  ctx.fillStyle = '#eef8f4';
  ctx.beginPath();
  ctx.moveTo(w * 0.14, hgt * 0.58);
  ctx.quadraticCurveTo(w * 0.31, hgt * 0.16, w * 0.48, hgt * 0.58);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e6f4ef';
  ctx.beginPath();
  ctx.moveTo(w * 0.4, hgt * 0.58);
  ctx.quadraticCurveTo(w * 0.56, hgt * 0.2, w * 0.74, hgt * 0.58);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Horizonte
  ctx.beginPath();
  ctx.moveTo(w * 0.08, hgt * 0.58);
  ctx.lineTo(w * 0.92, hgt * 0.58);
  ctx.stroke();

  // Río serpenteante central
  ctx.fillStyle = '#e0f4fc';
  ctx.beginPath();
  ctx.moveTo(w * 0.51, hgt * 0.58);
  ctx.bezierCurveTo(w * 0.42, hgt * 0.68, w * 0.62, hgt * 0.74, w * 0.42, hgt * 0.94);
  ctx.lineTo(w * 0.58, hgt * 0.94);
  ctx.bezierCurveTo(w * 0.75, hgt * 0.74, w * 0.52, hgt * 0.67, w * 0.56, hgt * 0.58);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Árbol frondoso a la izquierda
  ctx.fillStyle = '#efe3d3';
  ctx.fillRect(w * 0.2, hgt * 0.58, 16, 48);
  ctx.strokeRect(w * 0.2, hgt * 0.58, 16, 48);
  ctx.fillStyle = '#e6faf2';
  ctx.beginPath();
  ctx.arc(w * 0.215, hgt * 0.5, 36, 0, Math.PI * 2);
  ctx.arc(w * 0.17, hgt * 0.53, 24, 0, Math.PI * 2);
  ctx.arc(w * 0.26, hgt * 0.53, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pequeñas flores
  [[w * 0.33, hgt * 0.78], [w * 0.74, hgt * 0.76], [w * 0.83, hgt * 0.81]].forEach(([fx, fy]) => {
    ctx.beginPath();
    ctx.moveTo(fx, fy + 6);
    ctx.lineTo(fx, fy + 22);
    ctx.stroke();
    ctx.fillStyle = '#fff0f3';
    ctx.beginPath();
    ctx.arc(fx, fy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
  ctx.restore();
}

function generateDefaultLandscapeDataUrl() {
  const c = document.createElement('canvas');
  c.width = 560; c.height = 350;
  const ctx = c.getContext('2d');
  drawLandscapeTemplate(ctx, c.width, c.height);
  return c.toDataURL('image/png');
}

function initDrawingCanvas(canvas, initialDataUrl) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (initialDataUrl) {
    const img = new Image();
    img.onload = () => {
      ctx.fillStyle = '#fcfffe';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = initialDataUrl;
  } else {
    drawLandscapeTemplate(ctx, canvas.width, canvas.height);
  }

  let drawing = false;
  let lastX = 0, lastY = 0;
  const coords = ev => {
    const r = canvas.getBoundingClientRect();
    const scaleX = canvas.width / (r.width || 1);
    const scaleY = canvas.height / (r.height || 1);
    return [(ev.clientX - r.left) * scaleX, (ev.clientY - r.top) * scaleY];
  };
  canvas.addEventListener('pointerdown', ev => {
    drawing = true;
    [lastX, lastY] = coords(ev);
    ctx.strokeStyle = brushColor;
    ctx.lineWidth = brushColor === '#fcfffe' ? 16 : 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(lastX + 0.1, lastY + 0.1);
    ctx.stroke();
    try { canvas.setPointerCapture(ev.pointerId); } catch (_) {}
  });
  canvas.addEventListener('pointermove', ev => {
    if (!drawing) return;
    const [nx, ny] = coords(ev);
    ctx.strokeStyle = brushColor;
    ctx.lineWidth = brushColor === '#fcfffe' ? 16 : 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(nx, ny);
    ctx.stroke();
    lastX = nx; lastY = ny;
  });
  const endStroke = () => {
    if (!drawing) return;
    drawing = false;
    try { S.draftDrawingUrl = canvas.toDataURL('image/png'); saveState(); } catch (_) {}
  };
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);
}

function scaleImageFileToDataUrl(file, cbFn) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 560; c.height = 350;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      const ratio = Math.min(c.width / img.width, c.height / img.height);
      const dw = img.width * ratio, dh = img.height * ratio;
      ctx.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
      cbFn(c.toDataURL('image/jpeg', 0.84));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

/* ---------- Estado y Datos Demo ---------- */
function makeChild(nick, age, demo = false) {
  const today = localDay();
  const baseChat = [{ from: 'pet', text: `¡Hola ${nick}! Soy Nube. ¿Qué te gustaría contarme o imaginar hoy?` }];
  if (demo) {
    const cal = Array(31).fill('—');
    [0, 1, 2, 4, 5, 6, 7, 8].forEach(i => cal[i] = '✓');
    cal[3] = '×';
    return {
      nick, age, petName: 'Nube', petGender: 'female', petNamed: true, linked: true,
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
      kidPhase: 'active', chosenActivity: null, farewellOption: 'Buenas noches',
      footballSignal: null,
      chat: baseChat, drawings: [], drawStep: 'intro', draftDrawingUrl: '', draftDrawingTitle: 'Mi paisaje'
    };
  }
  return {
    nick, age, petName: 'Nube', petGender: 'female', petNamed: false, linked: false,
    limit: 60, used: 0, usedSec: 0, extra: 0, pending: null,
    extraUsedToday: false, extraResponse: null, warn5Dismissed: false,
    paused: false, done: false, streak: 0, points: 0,
    use: [0, 0, 0, 0, 0, 0, 0], prevAvg: null,
    days: Array(7).fill('—'),
    calendar: Array(31).fill('—'), todayDay: 10, lastResetDate: today,
    code: null, exp: 0, nt: [],
    kidPhase: 'active', chosenActivity: null, farewellOption: 'Buenas noches',
    footballSignal: null,
    chat: baseChat, drawings: [], drawStep: 'intro', draftDrawingUrl: '', draftDrawingTitle: 'Mi paisaje'
  };
}

function defaultState() {
  const demoKid = makeChild('Lucho', 6, true);
  return {
    acct: { mail: 'padre@movikids.app', pw: 'movikids1' },
    accounts: [{ mail: 'padre@movikids.app', pw: 'movikids1' }],
    in: false, saved: true, fresh: false, consent: true,
    mode: 'parent', parentView: 'login', childView: 'mascot', childKidIndex: 0,
    kids: [demoKid], cur: 0, adding: false,
    kid: demoKid,
    ...demoKid,
    voice: true, notify: true, lastTickAt: null,
    night: { on: false, from: '21:00', to: '07:00' },
    rules: { 'Terminar la tarea': 1, 'Terminar de comer': 1, 'Ordenar los juguetes': 0, 'Cepillarse los dientes': 0 },
    acts: { 'Dibujar': 1, 'Jugar con la pelota': 1, 'Escuchar un cuento': 1, 'Jugar con muñecas': 0, 'Jugar con juguetes': 0, 'Ayudar en casa': 0 },
    age: null, draft: 60,
    drafts: { rMail: '', pNick: '', pAge: null, rNew: '', aNew: '', petName: '', pin: ['', '', '', ''] }
  };
}

let S = defaultState();

const T = {
  registro: 'Crear cuenta', login: 'Iniciar sesión',
  consent: 'Aviso de privacidad', perfil: 'Perfil del niño', limite: 'Límite diario',
  inicio: 'Dashboard', control: 'Control de tiempo', informes: 'Informes',
  dibujos: 'Dibujos', reglas: 'Reglas del hogar', notif: 'Notificaciones', privacidad: 'Privacidad'
};
const KV = ['inicio', 'control', 'informes', 'dibujos', 'notif', 'privacidad'];
const AUTH = ['registro', 'login', 'consent', 'perfil', 'limite'];
const PER = [
  'limit', 'used', 'usedSec', 'extra', 'pending', 'extraUsedToday', 'extraResponse',
  'warn5Dismissed', 'paused', 'done', 'streak', 'points', 'lastEarned', 'lastBonus',
  'use', 'prevAvg', 'days', 'calendar', 'todayDay', 'lastResetDate', 'code', 'exp',
  'nt', 'petName', 'petGender', 'petNamed', 'linked', 'kidPhase', 'chosenActivity',
  'farewellOption', 'footballSignal', 'chat', 'drawings', 'drawStep', 'draftDrawingUrl', 'draftDrawingTitle'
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

/* Exactamente 2 niveles de edad (0 = 4-6 años, 1 = 7-9 años) */
const byAge = a => (a || 6) <= 6 ? 0 : 1;

/* Mensajes breves (<= 12 palabras) que explican el motivo del descanso */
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

/* ---------- Persistencia local + descuento de tiempo real al reabrir ---------- */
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
  const ck = activeChild();
  if (ck && S.mode === 'child' && (ck.kidPhase === 'active' || ck.kidPhase === 'warn5') && !ck.paused && left(ck) > 0) {
    S.lastTickAt = Date.now();
  } else {
    S.lastTickAt = null;
  }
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
    if (S.parentView === 'home') S.parentView = 'login';
    if (!Array.isArray(S.accounts) || !S.accounts.length) S.accounts = [S.acct || base.acct];
    if (!Array.isArray(S.kids) || !S.kids.length) S.kids = [makeChild('Lucho', 6, true)];
    S.kids = S.kids.map(k => {
      const merged = Object.assign(makeChild(k.nick || 'Niño', k.age || 6, false), k);
      if (!Array.isArray(merged.drawings)) merged.drawings = [];
      if (!Array.isArray(merged.chat) || !merged.chat.length) {
        merged.chat = [{ from: 'pet', text: `¡Hola ${merged.nick}! Soy ${merged.petName || 'Nube'}. ¿Qué me cuentas hoy?` }];
      }
      if (!merged.petGender) merged.petGender = 'female';
      return merged;
    });
    if (!S.rules || !Object.keys(S.rules).length) S.rules = base.rules;
    if (!S.acts || !Object.keys(S.acts).length) S.acts = base.acts;
    if (!S.night) S.night = base.night;
    if (!S.drafts) S.drafts = base.drafts;

    // Descontar tiempo real transcurrido si cerró la ventana con sesión infantil activa hoy
    const ck = S.kids[S.childKidIndex] || S.kids[0];
    if (S.lastTickAt && ck && ck.lastResetDate === localDay() && (ck.kidPhase === 'active' || ck.kidPhase === 'warn5') && !ck.paused) {
      const elapsedSec = Math.max(0, Math.min(86400, Math.floor((Date.now() - S.lastTickAt) / 1000)));
      if (elapsedSec > 0) {
        const totalSec = (ck.usedSec || 0) + elapsedSec;
        const addMin = Math.floor(totalSec / 60);
        ck.usedSec = totalSec % 60;
        if (addMin > 0) {
          ck.used = Math.min(total(ck), (ck.used || 0) + addMin);
          if (left(ck) <= 0) {
            if (ck.pending) { ck.pending = null; ck.extraResponse = 'rejected'; }
            ck.kidPhase = 'dimmed';
          } else if (left(ck) <= 5 && !ck.warn5Dismissed) {
            ck.kidPhase = 'warn5';
          }
        }
      }
    }
    load(S.cur || 0);
  } catch (_) {}
}

/* ---------- Renovación diaria automática a las 00:00 (hora local) ---------- */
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
  k.footballSignal = null;
  k.drawStep = 'intro';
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
let farewellSec = 30;  // máx 30s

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

    if (k.kidPhase === 'rest' && !isInRestSchedule() && k.used === 0 && !k.done && !k.paused) {
      k.kidPhase = 'active';
      renderChild(); saveState();
      return;
    }

    if ((k.kidPhase === 'active' || k.kidPhase === 'warn5') && !k.paused && left(k) > 0) {
      k.usedSec = (k.usedSec || 0) + 1;
      S.lastTickAt = Date.now();
      if (k.usedSec >= 60) {
        k.usedSec = 0;
        k.used = Math.min(total(k), (k.used || 0) + 1);
        const rem = left(k);
        if (rem <= 0) {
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

/* ---------- Enrutamiento SPA con History API (evita salir del sitio al retroceder) ---------- */
let suppressHistory = false;
function syncHistory(hashStr, replace = false) {
  if (suppressHistory) return;
  try {
    if (replace) history.replaceState({ hash: hashStr }, '', hashStr);
    else if (location.hash !== hashStr) history.pushState({ hash: hashStr }, '', hashStr);
  } catch (_) {}
}

/* ---------- Navegación Padre ---------- */
function go(v, opts = {}) {
  stopAudio();
  stopCamera();
  clearPhaseTimers();
  if (v === 'home' || !T[v]) v = S.in ? 'inicio' : 'login';
  if (!AUTH.includes(v) && !S.in) v = 'login';
  S.mode = 'parent';
  S.parentView = v;
  document.body.classList.remove('mode-child');
  $('#child-app').hidden = true;
  $$('.view').forEach(e => e.classList.toggle('on', e.id === 'v-' + v));
  document.body.classList.toggle('auth', AUTH.includes(v));
  $$('#side [data-go]').forEach(b => b.dataset.go === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $$('#auth-top [data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === v || (v === 'registro' && b.dataset.go === 'login')));
  syncNav(v);
  $('#kids').hidden = !KV.includes(v);
  $('#ttl').textContent = T[v];
  render();
  saveState();
  syncHistory('#padre/' + v, !!opts.replace);
  scrollTo(0, 0);
  const f = AUTH.includes(v) ? $(`#v-${v} h2`) : $('#ttl');
  if (f) { f.tabIndex = -1; f.focus({ preventScroll: true }); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });

/* ---------- Navegación Niño ---------- */
let draftPetGender = 'female';
function syncGenderButtons(g) {
  draftPetGender = g === 'male' ? 'male' : 'female';
  $$('.gender-opt').forEach(btn => {
    const on = btn.dataset.gender === draftPetGender;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-checked', String(on));
  });
}

function enterChildMode(forceLink = false, opts = {}) {
  stopAudio();
  stopCamera();
  stash();
  S.mode = 'child';
  document.body.classList.add('mode-child');
  document.body.classList.remove('auth');
  $('#child-app').hidden = false;
  const k = activeChild();
  if (forceLink || !k || !k.linked) {
    goChild('link', opts);
  } else {
    load(S.childKidIndex);
    if (!k.petNamed) goChild('pet', opts);
    else goChild(['streak', 'drawings'].includes(S.childView) ? S.childView : 'mascot', opts);
  }
}

function enterParentMode() {
  stopAudio();
  stopCamera();
  clearPhaseTimers();
  const target = S.in ? (AUTH.includes(S.parentView) ? 'inicio' : S.parentView || 'inicio') : 'login';
  go(target);
}

function goChild(cv, opts = {}) {
  stopAudio();
  stopCamera();
  clearPhaseTimers();
  S.mode = 'child';
  S.childView = cv;
  document.body.classList.add('mode-child');
  document.body.classList.remove('auth');
  $('#child-app').hidden = false;
  const onboarding = cv === 'link' || cv === 'pet';
  $('#child-auth').hidden = !onboarding;
  $('#child-main').hidden = onboarding;
  if (onboarding) {
    $('#cv-link').hidden = cv !== 'link';
    $('#cv-pet').hidden = cv !== 'pet';
    $('#c-brand-h').textContent = cv === 'link' ? '¡Hola!' : '¡Conoce a tu mascota!';
    $('#c-brand-p').textContent = cv === 'link' ? 'Tu mascota te está esperando.' : 'Elige su nombre y su voz para acompañarte.';
    if (cv === 'pet') {
      const k = activeChild();
      syncGenderButtons(k?.petGender || S.petGender || 'female');
      if ($('#pet-cancel')) $('#pet-cancel').hidden = !(k && k.petNamed);
      $('#pet-err').textContent = '';
    } else {
      renderPinHint();
    }
  } else {
    $$('#c-side [data-cgo]').forEach(b => b.dataset.cgo === cv ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    const navMap = { mascot: 'Mi mascota', streak: 'Mi racha', drawings: 'Mis dibujos' };
    $('#c-nt-txt').textContent = navMap[cv] || 'Mi mascota';
    setCNav(false);
    renderChild();
    startChildTick();
  }
  saveState();
  syncHistory('#nino/' + cv, !!opts.replace);
  scrollTo(0, 0);
}

window.addEventListener('popstate', () => {
  suppressHistory = true;
  try {
    const hash = location.hash || '';
    if (hash === '#nino' || hash.startsWith('#nino/')) {
      const sub = hash.split('/')[1] || '';
      if (['link', 'pet', 'mascot', 'streak', 'drawings'].includes(sub)) {
        if (sub !== 'link') load(S.childKidIndex);
        goChild(sub, { replace: true });
      } else {
        enterChildMode(false, { replace: true });
      }
    } else if (hash.startsWith('#padre/')) {
      const pv = hash.slice(7) || (S.in ? 'inicio' : 'login');
      go(pv, { replace: true });
    } else {
      go(S.in ? 'inicio' : 'login', { replace: true });
    }
  } finally {
    suppressHistory = false;
  }
});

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
document.addEventListener('click', e => {
  const b = e.target.closest('[data-eye]');
  if (b) { const i = $('#' + b.dataset.eye); i.type = i.type === 'password' ? 'text' : 'password'; }
});

/* ---------- Diálogo accesible reutilizable ---------- */
const dlg = $('#dlg'); let cb = null;
function ask(t, p, ok, fn, solo) {
  $('#d-t').textContent = t;
  $('#d-p').textContent = p;
  $('#d-ok').textContent = ok;
  $('#d-cancel').hidden = !!solo;
  cb = fn;
  dlg.showModal();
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

function renderParentDrawings() {
  const grid = $('#p-drawings-grid');
  if (!grid) return;
  const list = Array.isArray(S.drawings) ? S.drawings : [];
  if ($('#dash-draw-count')) $('#dash-draw-count').textContent = String(list.length);
  if (!list.length) {
    grid.replaceChildren(
      h('div', { className: 'empty-drawings' },
        h('h3', {}, 'Todavía no hay dibujos guardados'),
        h('p', {}, `Las capturas que guarde ${S.kid.nick} durante el descanso creativo aparecerán aquí.`)
      )
    );
    return;
  }
  grid.replaceChildren(...list.map(item => h('article', { className: 'drawing-card' },
    h('img', { src: item.dataUrl, alt: `${item.title} por ${S.kid.nick}` }),
    h('h3', {}, item.title || 'Mi paisaje'),
    h('p', { className: 'meta-date' }, `${item.date || 'Hoy'} · ${S.kid.nick}`),
    h('div', { className: 'row' },
      h('a', {
        className: 'btn sec',
        href: item.dataUrl,
        download: `${(item.title || 'paisaje').replace(/\s+/g, '-').toLowerCase()}-${S.kid.nick.toLowerCase()}.png`
      }, '⬇ Descargar'),
      h('button', {
        className: 'btn sec',
        type: 'button',
        onclick: () => ask(
          '¿Eliminar este dibujo?',
          `Se quitará «${item.title || 'Mi paisaje'}» de la galería familiar de ${S.kid.nick}.`,
          'Sí, eliminar',
          () => {
            S.drawings = (S.drawings || []).filter(d => d.id !== item.id);
            stash(); render(); saveState();
          }
        )
      }, 'Eliminar')
    )
  )));
}

function render() {
  renderKids();
  const val = { kid: S.kid.nick, used: S.used, limit: S.limit, left: left(), streak: S.streak, points: S.points };
  $$('[data-b]').forEach(e => {
    const v = val[e.dataset.b], f = e.dataset.f;
    if (e.dataset.b === 'extra') { e.textContent = formatExtraStatus(); return; }
    e.textContent = f === 'min' ? fm(v) : f === 'days' ? `${v} ${v === 1 ? 'día' : 'días'}` : v;
  });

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
  if ($('#play-signal')) {
    $('#play-signal').hidden = !S.footballSignal;
    if (S.footballSignal && $('#play-signal-act')) {
      $('#play-signal-act').textContent = S.footballSignal.act || 'Jugar con la pelota';
    }
  }
  const r = S.pending;
  $('#req').textContent = r ? `${S.kid.nick} pidió «un ratito más»: ${r.min} min. Le quedan ${left()} min.` : 'Sin solicitudes pendientes.';
  $('#req-y').disabled = $('#req-n').disabled = !r;
  $('#l-v').textContent = S.draft; $('#l-bar').style.width = (S.draft - 30) / 150 * 100 + '%';

  if ($('#dash-age')) $('#dash-age').value = S.kid.age || 6;

  const hasCode = S.code && S.exp > Date.now();
  const remMin = hasCode ? Math.max(1, Math.ceil((S.exp - Date.now()) / 60000)) : 0;
  const voiceLbl = (S.petGender || 'female') === 'male' ? 'voz masculina' : 'voz femenina';
  $('#link-info').textContent = S.linked
    ? `Dispositivo vinculado · Edad: ${S.kid.age} años · Mascota: ${S.petName || 'Nube'} (${voiceLbl})${hasCode ? ` · Código activo: ${S.code} (${remMin} min)` : ''}.`
    : hasCode
      ? `Código pendiente de ingresar en el móvil del niño: ${S.code} (vence en ${remMin} min).`
      : 'Dispositivo aún no vinculado. Genera un código de 4 dígitos para el niño.';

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
  $('#acts').replaceChildren(...Object.keys(S.acts).map(k => h('label', { className: 'chk' },
    h('input', { type: 'checkbox', checked: !!S.acts[k], onchange: ev => tog(S.acts, k, ev.target, 99, 2, '#a-m') }),
    h('span', {}, `${actIcon(k)} ${k}`),
    isCalmAct(k) ? h('span', { className: 'calm-tag' }, '🌙 Calma nocturna') : null
  )));
  $('#r-prev').textContent = `Hoy: ${fm(S.limit)} · Primero: ${sel(S.rules).join(', ').toLowerCase() || '—'}`;
  $('#nt-end').checked = !!S.notify;
  $('#nt-voice').checked = !!S.voice;
  const nts = S.notify ? S.nt : (S.nt || []).filter(n => n && n.force);
  $('#nt-list').replaceChildren(...(nts.length ? nts.map(n => h('li', {}, h('span', {}, `${S.kid.nick} ${n.t}`, h('small', {}, n.s)), n.w)) : [h('li', {}, 'Sin avisos todavía.')]));

  renderParentDrawings();
}

function tog(o, k, box, max, min, msg) {
  const n = sel(o).length + (box.checked ? 1 : -1);
  if (box.checked && n > max) { box.checked = false; $(msg).textContent = `Máximo ${max} condiciones.`; return; }
  if (!box.checked && n < min) { box.checked = true; $(msg).textContent = `Deben quedar al menos ${min} activas.`; return; }
  o[k] = box.checked ? 1 : 0; $(msg).textContent = ''; render(); saveState();
}

/* ---------- Registro y Login directo ---------- */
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

if ($('#fill-demo')) {
  $('#fill-demo').onclick = () => {
    $('#l-mail').value = 'padre@movikids.app';
    $('#l-pw').value = 'movikids1';
    $('#l-err').textContent = '';
    const demoAcct = (S.accounts || [S.acct])[0] || { mail: 'padre@movikids.app', pw: 'movikids1' };
    S.acct = demoAcct;
    S.in = true;
    go(S.saved ? 'inicio' : 'consent');
  };
}

/* ---------- Consentimiento y Privacidad ---------- */
$('#c-yes').onclick = () => {
  if (!$('#c-ok').checked) return $('#c-err').textContent = 'Marca la casilla para dar tu consentimiento.';
  $('#c-err').textContent = ''; S.consent = true; go('perfil');
};
$('#c-no').onclick = () => ask('Sin consentimiento no podemos continuar', 'No se crea el perfil del niño ni se guardan sus datos.', 'Entendido', () => go('registro'), true);
$('#pv-aviso').onclick = () => ask(
  'Aviso de privacidad',
  'Datos: apodo, edad (4 a 9 años), tiempos de uso, rachas y dibujos familiares. Finalidad: gestionar el cierre amigable del tiempo de pantalla. Quién los ve: tú como padre o tutor y, solo si tú lo autorizas expresamente, un psicólogo. Derechos: acceso, rectificación, cancelación y oposición escribiendo a privacidad@movikids.app.',
  'Volver a privacidad', null, true
);

/* ---------- Perfil y Código ---------- */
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

/* ---------- Varios niños ---------- */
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
  if (hasProfanity(n)) return er.textContent = 'Elige un apodo respetuoso y adecuado para el perfil infantil.';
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

/* ---------- Límite inicial ---------- */
$('#l-m').onclick = () => { S.draft = Math.max(30, S.draft - 15); render(); saveState(); };
$('#l-p').onclick = () => { S.draft = Math.min(180, S.draft + 15); render(); saveState(); };
$('#l-go').onclick = () => { S.limit = S.draft; go('inicio'); };

/* ---------- Dashboard ---------- */
$('#pause').onclick = () => ask('¿Pausar ahora?', 'El niño verá «Mamá/Papá pidió un descanso» y pasará por un cierre amable de máximo 30 segundos. El tiempo restante se conserva.', 'Confirmar pausa', () => {
  S.paused = true; S.kidPhase = 'dimmed'; resetDimAndCountdown(); render(); saveState();
});
$('#resume').onclick = () => { S.paused = false; S.kidPhase = 'active'; resetDimAndCountdown(); render(); saveState(); };
if ($('#play-ack')) {
  $('#play-ack').onclick = () => {
    S.footballSignal = null;
    stash();
    render();
    saveState();
  };
}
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

/* ---------- Control de tiempo (30 min a 3 h en pasos de 15 min) ---------- */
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
  if (left() > 5 && !['rest', 'celebrate', 'activities', 'activity_chosen'].includes(S.kidPhase)) S.kidPhase = 'active';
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

/* ---------- Informes ---------- */
$$('[data-tab]').forEach(t => t.onclick = () => {
  $$('[data-tab]').forEach(x => x.setAttribute('aria-selected', String(x === t)));
  $$('.tp').forEach(p => p.hidden = p.id !== 't-' + t.dataset.tab);
});

/* ---------- Reglas y Actividades ---------- */
const addTo = (o, inp, msg, max, draftKey) => {
  const v = $(inp).value.trim(), m = $(msg);
  if (!v || v.length > 30) return m.textContent = 'Escribe un texto de 1 a 30 caracteres.';
  if (hasProfanity(v)) return m.textContent = 'Usa palabras amables y apropiadas para el hogar.';
  if (Object.keys(o).some(k => k.toLowerCase() === v.toLowerCase())) return m.textContent = 'Ya existe en la lista.';
  o[v] = max && sel(o).length >= max ? 0 : 1;
  $(inp).value = ''; S.drafts[draftKey] = '';
  m.textContent = `Agregado: ${v}.`; render(); saveState();
};
$('#r-add').onclick = () => addTo(S.rules, '#r-new', '#r-m', 3, 'rNew');
$('#a-add').onclick = () => addTo(S.acts, '#a-new', '#a-m', 0, 'aNew');
$('#rl-save').onclick = () => { saveState(); $('#rl-m').textContent = `Reglas guardadas. ${S.kid.nick} las verá en su panel.`; };

/* ---------- Notificaciones y Voz ---------- */
$('#nt-end').onchange = e => { S.notify = e.target.checked; render(); saveState(); };
$('#nt-voice').onchange = e => {
  S.voice = e.target.checked;
  saveState();
  if (S.voice) say('Hola, soy tu mascota. Te avisaré con calma.');
  else stopAudio();
};

/* ---------- Cerrar sesión / Cambio de Perfil / Demo reset ---------- */
const logout = () => ask('¿Confirmas cerrar sesión?', 'El panel queda protegido. Las reglas y el tiempo del niño se conservan.', 'Sí, cerrar sesión', () => { S.in = false; go('login'); });
$('#logout').onclick = logout;

const openSelectedChild = () => { S.childKidIndex = S.cur; enterChildMode(false); };
$('#open-child').onclick = openSelectedChild;
$('#open-child-card').onclick = openSelectedChild;
if ($('#top-open-child')) $('#top-open-child').onclick = openSelectedChild;
if ($('#auth-child-btn')) $('#auth-child-btn').onclick = () => enterChildMode(false);
$('#home-child').onclick = () => enterChildMode(true);
$('#back-parent').onclick = $('#child-exit-auth').onclick = enterParentMode;

$('#demo-reset').onclick = () => ask('¿Restablecer datos demo?', 'Se borrarán los cambios guardados localmente y se restaurará la cuenta de ejemplo.', 'Restablecer', () => {
  stopAudio();
  stopCamera();
  clearPhaseTimers();
  localStorage.removeItem(STORAGE_KEY);
  S = defaultState(); kSig = '';
  saveState(); go('login');
});

/* ==================== INTERFAZ DEL NIÑO ==================== */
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

/* Selección de género y prueba de voz ElevenLabs */
$$('.gender-opt').forEach(btn => {
  btn.onclick = () => {
    stopAudio();
    syncGenderButtons(btn.dataset.gender);
  };
});
if ($('#pet-voice-test')) {
  $('#pet-voice-test').onclick = ev => {
    const candidateName = ($('#pet-name').value.trim() || S.petName || 'Nube').slice(0, 12);
    if (hasProfanity(candidateName)) {
      $('#pet-err').textContent = 'Elige un nombre cariñoso y respetuoso para escuchar a tu mascota.';
      return;
    }
    $('#pet-err').textContent = '';
    say(`¡Hola! Soy ${candidateName}. Vamos a disfrutar y descansar juntos con calma.`, ev.currentTarget, draftPetGender);
  };
}
if ($('#pet-cancel')) {
  $('#pet-cancel').onclick = () => {
    stopAudio();
    $('#pet-err').textContent = '';
    goChild('mascot');
  };
}

$('#f-pet').onsubmit = e => {
  e.preventDefault();
  const raw = $('#pet-name').value.trim();
  const name = raw || 'Nube';
  if (name.length > 12) return $('#pet-err').textContent = 'Máximo 12 letras para el nombre.';
  if (hasProfanity(name)) {
    return $('#pet-err').textContent = 'Elige un nombre cariñoso y respetuoso para tu mascota (por ejemplo: Nube, Copo o Sol).';
  }
  $('#pet-err').textContent = '';
  S.petName = name;
  S.petGender = draftPetGender;
  S.petNamed = true;
  S.kid.petName = name;
  S.kid.petGender = draftPetGender;
  S.kid.petNamed = true;
  if (!S.kidPhase || S.kidPhase === 'pet') S.kidPhase = 'active';
  S.drafts.petName = '';
  saveState();
  goChild('mascot');
};

function setChildPhase(phase) {
  stopAudio();
  stopCamera();
  S.kidPhase = phase;
  resetDimAndCountdown();
  renderChild();
  startChildTick();
  saveState();
}

function openLandscapeDrawing() {
  stopAudio();
  stopCamera();
  S.chosenActivity = 'Dibujar';
  S.drawStep = 'intro';
  if (!S.draftDrawingTitle) S.draftDrawingTitle = 'Mi paisaje';
  S.kidPhase = 'activity_chosen';
  S.childView = 'mascot';
  renderChild();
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

/* Proponer siempre 3 actividades con ícono y priorizar Calma Nocturna al anochecer */
function getThreeActivities() {
  const checked = sel(S.acts);
  const all = Object.keys(S.acts);
  const pool = [...checked];
  for (const a of all) {
    if (pool.length >= 3) break;
    if (!pool.includes(a)) pool.push(a);
  }
  const fallback = ['Dibujar', 'Jugar con la pelota', 'Escuchar un cuento'];
  for (const a of fallback) {
    if (pool.length >= 3) break;
    if (!pool.includes(a)) pool.push(a);
  }
  const nightCalm = isInRestSchedule() || new Date().getHours() >= 19;
  if (nightCalm) {
    pool.sort((a, b) => Number(isCalmAct(b)) - Number(isCalmAct(a)));
  }
  const top3 = pool.slice(0, 3);
  if (checked.includes('Dibujar') && !top3.includes('Dibujar')) top3[0] = 'Dibujar';
  return top3;
}

function sendFootballSignalToParent(k, act) {
  k.footballSignal = { act, time: shortDateLabel() };
  if (!Array.isArray(k.nt)) k.nt = [];
  if (!k.nt.length || !k.nt[0].t.includes('quiere jugar fútbol')) {
    k.nt.unshift({
      t: 'quiere jugar fútbol contigo ⚽',
      s: `Seleccionó «${act}» al terminar su sesión`,
      w: 'Ahora',
      force: true
    });
  }
  stash();
  saveState();
}

/* ---------- Flujo de 4 pantallas: Descanso Creativo (Dibujar paisaje) ---------- */
function renderCreativeDrawingFlow(k, pet) {
  const step = k.drawStep || 'intro';
  const stepTitles = {
    intro: 'Descanso creativo',
    capture: 'Capturar dibujo',
    review: 'Revisar captura',
    saved: 'Dibujo guardado'
  };
  $('#c-ttl').textContent = stepTitles[step] || 'Descanso creativo';

  // Paso 1: ¡Dibujemos un paisaje!
  if (step === 'intro') {
    const canvas = h('canvas', { className: 'draw-pad', id: 'draw-pad', width: 560, height: 350, 'aria-label': 'Lienzo de boceto para dibujar un paisaje' });
    const palette = [
      ['#1f2933', 'Trazo oscuro'],
      ['#16a34a', 'Verde montaña'],
      ['#0284c7', 'Azul río'],
      ['#eab308', 'Amarillo sol'],
      ['#e11d48', 'Coral flor'],
      ['#92400e', 'Tronco tierra'],
      ['#fcfffe', 'Borrador']
    ];
    const colorBtns = palette.map(([hex, lbl]) => h('button', {
      type: 'button',
      className: 'color-dot' + (brushColor === hex ? ' on' : ''),
      style: `background:${hex}`,
      title: lbl,
      'aria-label': lbl,
      onclick: ev => {
        brushColor = hex;
        $$('.color-dot', ev.currentTarget.parentNode).forEach(d => d.classList.remove('on'));
        ev.currentTarget.classList.add('on');
      }
    }));

    const guideBtn = h('button', {
      type: 'button', className: 'chip',
      onclick: () => {
        drawLandscapeTemplate(canvas.getContext('2d'), canvas.width, canvas.height);
        k.draftDrawingUrl = canvas.toDataURL('image/png');
        saveState();
      }
    }, '🏞 Guía de paisaje');
    const clearBtn = h('button', {
      type: 'button', className: 'chip',
      onclick: () => {
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fcfffe';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        k.draftDrawingUrl = canvas.toDataURL('image/png');
        saveState();
      }
    }, '📄 Hoja en blanco');

    const leftCard = h('section', { className: 'kid-hero' },
      h('img', { className: 'mascot', src: '../assets/images/mascota-activa.svg', alt: `${pet} acompañando tu dibujo`, width: 130, height: 152, style: 'width:120px' }),
      h('h2', {}, '¡Dibujemos un paisaje!'),
      h('p', { className: 'kid-sub' }, `Tu mascota ${pet} te acompaña con una idea: imagina montañas, un río y un gran sol.`),
      h('div', { className: 'draw-box' },
        canvas,
        h('div', { className: 'draw-tools', role: 'toolbar', 'aria-label': 'Colores y herramientas del lienzo' }, ...colorBtns, guideBtn, clearBtn)
      ),
      h('p', { className: 'hint' }, 'Dibuja fuera de la pantalla en papel o colorea aquí tu boceto. No es obligatorio terminar ni guardar tu dibujo.')
    );

    const ideaVoice = `¡Dibujemos un paisaje! Imagina montañas, un río y un gran sol. Busca papel y colores, dibújalo a tu manera y al terminar toma una foto para guardarlo.`;
    const rightCard = h('section', { className: 'kid-panel white' },
      h('h3', {}, `Pasos con ${pet}`),
      h('ol', { className: 'draw-steps' },
        h('li', {}, 'Busca papel y colores (o usa el lienzo de apoyo).'),
        h('li', {}, 'Dibuja el paisaje a tu manera.'),
        h('li', {}, 'Al terminar, toma una foto para guardarlo.')
      ),
      h('div', { className: 'kid-opts' },
        h('button', { className: 'btn sec', type: 'button', 'aria-pressed': 'false', onclick: ev => say(ideaVoice, ev.currentTarget) }, '♪ Escuchar idea'),
        h('button', {
          className: 'btn',
          type: 'button',
          onclick: () => {
            try { k.draftDrawingUrl = canvas.toDataURL('image/png'); } catch (_) {}
            if (!k.draftDrawingUrl) k.draftDrawingUrl = generateDefaultLandscapeDataUrl();
            k.drawStep = 'capture';
            renderChild(); saveState();
          }
        }, 'Ya terminé · Tomar foto'),
        h('button', { className: 'btn sec', type: 'button', onclick: () => setChildPhase('activities') }, 'Elegir otra actividad')
      ),
      h('p', { className: 'hint', id: 'c-audio-note', role: 'status' })
    );

    $('#cv-mascot').replaceChildren(h('div', { className: 'kid-grid' }, leftCard, rightCard));
    initDrawingCanvas(canvas, k.draftDrawingUrl || '');
    return;
  }

  // Paso 2: Capturar dibujo (Muéstrame tu paisaje)
  if (step === 'capture') {
    const previewSrc = k.draftDrawingUrl || generateDefaultLandscapeDataUrl();
    const previewImg = h('img', { src: previewSrc, alt: 'Vista previa del paisaje en el recuadro' });
    const videoEl = h('video', { autoplay: true, playsInline: true, muted: true, hidden: true });
    const camNote = h('p', { className: 'hint', role: 'status' }, 'Prototipo: puedes capturar tu paisaje actual, subir una foto de tu hoja o usar la cámara.');

    const fileInput = h('input', {
      type: 'file', accept: 'image/*', hidden: true,
      onchange: ev => {
        const f = ev.target.files?.[0];
        if (!f) return;
        stopCamera();
        videoEl.hidden = true;
        previewImg.hidden = false;
        scaleImageFileToDataUrl(f, url => {
          k.draftDrawingUrl = url;
          previewImg.src = url;
          camNote.textContent = 'Foto cargada correctamente. Pulsa «Tomar captura» para revisarla.';
          saveState();
        });
      }
    });

    const leftCard = h('section', { className: 'kid-hero' },
      h('h2', {}, 'Muéstrame tu paisaje'),
      h('p', { className: 'kid-sub' }, 'Coloca el papel completo dentro del recuadro, con buena luz. Pide ayuda a un adulto si la necesitas.'),
      h('div', { className: 'capture-frame' }, previewImg, videoEl),
      camNote
    );

    const rightCard = h('section', { className: 'kid-panel white' },
      h('h3', {}, 'Capturar recuerdo'),
      h('p', {}, 'Guarda la foto de tu dibujo para verla con tu familia.'),
      h('div', { className: 'kid-opts' },
        h('button', {
          className: 'btn',
          type: 'button',
          onclick: () => {
            if (cameraStream && !videoEl.hidden && videoEl.videoWidth > 0) {
              const c = document.createElement('canvas');
              c.width = 560; c.height = 350;
              const ctx = c.getContext('2d');
              ctx.fillStyle = '#fff';
              ctx.fillRect(0, 0, c.width, c.height);
              ctx.drawImage(videoEl, 0, 0, c.width, c.height);
              k.draftDrawingUrl = c.toDataURL('image/jpeg', 0.85);
            } else if (!k.draftDrawingUrl) {
              k.draftDrawingUrl = generateDefaultLandscapeDataUrl();
            }
            stopCamera();
            if (!k.draftDrawingTitle) k.draftDrawingTitle = 'Mi paisaje';
            k.drawStep = 'review';
            renderChild(); saveState();
          }
        }, 'Tomar captura'),
        h('button', {
          className: 'btn sec',
          type: 'button',
          onclick: () => fileInput.click()
        }, '📷 Subir foto de mi hoja'),
        h('button', {
          className: 'btn sec',
          type: 'button',
          onclick: async () => {
            if (!navigator.mediaDevices?.getUserMedia) {
              camNote.textContent = 'Cámara no disponible en este navegador; usamos la vista previa simulada o sube una foto.';
              return;
            }
            try {
              stopCamera();
              cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
              videoEl.srcObject = cameraStream;
              previewImg.hidden = true;
              videoEl.hidden = false;
              camNote.textContent = 'Cámara activa. Encuadra tu hoja y pulsa «Tomar captura».';
            } catch (_) {
              camNote.textContent = 'Sin permiso de cámara: puedes continuar con la captura simulada o subir una imagen.';
            }
          }
        }, '🎥 Usar cámara'),
        h('button', {
          className: 'btn sec',
          type: 'button',
          onclick: () => { stopCamera(); k.drawStep = 'intro'; renderChild(); saveState(); }
        }, 'Volver a dibujar')
      ),
      fileInput
    );

    $('#cv-mascot').replaceChildren(h('div', { className: 'kid-grid' }, leftCard, rightCard));
    return;
  }

  // Paso 3: Revisar captura (¿Se ve bien tu dibujo?)
  if (step === 'review') {
    const imgUrl = k.draftDrawingUrl || generateDefaultLandscapeDataUrl();
    const titleInp = h('input', {
      id: 'draw-title',
      maxLength: 30,
      value: k.draftDrawingTitle || 'Mi paisaje',
      placeholder: 'Mi paisaje',
      oninput: ev => { k.draftDrawingTitle = ev.target.value; saveState(); }
    });
    const titleErr = h('p', { className: 'err', role: 'alert' });

    const leftCard = h('section', { className: 'kid-hero' },
      h('h2', {}, '¿Se ve bien tu dibujo?'),
      h('img', { className: 'draw-preview-img', src: imgUrl, alt: 'Captura lista para revisar' }),
      h('p', { className: 'hint' }, 'Solo se guarda la imagen del dibujo. Al repetir, esta captura se descarta.')
    );

    const rightCard = h('section', { className: 'kid-panel white' },
      h('h3', {}, 'Mi paisaje'),
      h('div', { className: 'f' },
        h('label', { htmlFor: 'draw-title' }, 'Nombre de tu dibujo'),
        titleInp
      ),
      titleErr,
      h('p', {}, 'Se guardará en «Mis dibujos» y en el panel de mamá o papá, dentro de tu perfil.'),
      h('div', { className: 'kid-opts' },
        h('button', {
          className: 'btn',
          type: 'button',
          onclick: () => {
            const cleanTitle = (titleInp.value.trim() || 'Mi paisaje').slice(0, 30);
            if (hasProfanity(cleanTitle)) {
              titleErr.textContent = 'Elige un título amable para tu dibujo (por ejemplo: Mi paisaje).';
              return;
            }
            if (!Array.isArray(k.drawings)) k.drawings = [];
            k.drawings.unshift({
              id: 'drw_' + Date.now(),
              title: cleanTitle,
              dataUrl: imgUrl,
              date: shortDateLabel()
            });
            k.drawings = k.drawings.slice(0, 20);
            k.draftDrawingTitle = cleanTitle;
            addDayNotification(`guardó un dibujo nuevo: «${cleanTitle}»`, 'Descanso creativo');
            k.drawStep = 'saved';
            stash();
            renderChild(); saveState();
          }
        }, 'Guardar dibujo'),
        h('button', {
          className: 'btn sec',
          type: 'button',
          onclick: () => { k.draftDrawingUrl = generateDefaultLandscapeDataUrl(); k.drawStep = 'capture'; renderChild(); saveState(); }
        }, 'Repetir captura')
      )
    );

    $('#cv-mascot').replaceChildren(h('div', { className: 'kid-grid' }, leftCard, rightCard));
    return;
  }

  // Paso 4: Dibujo guardado (¡Tu paisaje está guardado!)
  const latest = (k.drawings && k.drawings[0]) || { title: k.draftDrawingTitle || 'Mi paisaje', dataUrl: k.draftDrawingUrl || generateDefaultLandscapeDataUrl() };
  const leftCard = h('section', { className: 'kid-hero' },
    h('img', { className: 'mascot', src: '../assets/images/mascota-activa.svg', alt: `${pet} orgulloso de tu dibujo`, width: 130, height: 152, style: 'width:120px' }),
    h('h2', {}, '¡Tu paisaje está guardado!'),
    h('p', { className: 'kid-sub' }, 'Puedes verlo en «Mis dibujos». Mamá o papá también lo encontrará en su panel.'),
    h('img', { className: 'draw-preview-img', src: latest.dataUrl, alt: latest.title }),
    h('p', { className: 'hint' }, 'Guardado en tu perfil · Sin publicación pública')
  );
  const rightCard = h('section', { className: 'kid-panel white' },
    h('h3', {}, `«${latest.title}»`),
    h('p', {}, `${pet} guardó tu dibujo con mucho cariño para que lo veas cuando quieras.`),
    h('div', { className: 'kid-opts' },
      h('button', { className: 'btn', type: 'button', onclick: () => goChild('drawings') }, 'Ver mis dibujos'),
      h('button', { className: 'btn sec', type: 'button', onclick: () => setChildPhase('rest') }, 'Terminar y descansar')
    )
  );
  $('#cv-mascot').replaceChildren(h('div', { className: 'kid-grid' }, leftCard, rightCard));
}

/* ---------- Galería Infantil: Mis dibujos ---------- */
function renderChildDrawings(k, pet) {
  const list = Array.isArray(k.drawings) ? k.drawings : [];
  const grid = h('div', { className: 'drawings-grid' },
    ...(list.length
      ? list.map(item => h('article', { className: 'drawing-card' },
          h('img', { src: item.dataUrl, alt: item.title || 'Mi paisaje' }),
          h('h3', {}, item.title || 'Mi paisaje'),
          h('p', { className: 'meta-date' }, item.date || 'Guardado hoy')
        ))
      : [h('div', { className: 'empty-drawings' },
          h('h3', {}, 'Tu primer paisaje te espera'),
          h('p', {}, 'Cuando guardes una captura al terminar de dibujar, aparecerá aquí.')
        )])
  );

  const wrap = h('section', { className: 'kid-panel white' },
    h('h2', { style: 'margin-top:0' }, 'Mis paisajes con mi mascota'),
    h('p', {}, `Aquí encontrarás las fotos de tus dibujos con ${pet} para volver a disfrutarlos.`),
    grid,
    h('div', { className: 'row card-actions' },
      h('button', { className: 'btn', type: 'button', onclick: () => goChild('mascot') }, 'Volver a mi mascota'),
      h('button', { className: 'btn sec', type: 'button', onclick: () => { S.kidPhase = 'rest'; goChild('mascot'); } }, 'Seguir descansando')
    )
  );
  $('#cv-drawings').replaceChildren(wrap);
}

/* ---------- Render Principal del Niño ---------- */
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

  const voiceBadge = (k.petGender || 'female') === 'male' ? '🧢 Voz masculina' : '🎀 Voz femenina';
  $('#c-who').textContent = `${k.kid.nick} · ${pet}`;

  const dimmed = k.kidPhase === 'dimmed' || k.kidPhase === 'farewell';
  $('#child-main').classList.toggle('dimmed', dimmed);
  if (dimmed) $('#child-main').setAttribute('data-dim', String(dimStep));
  else $('#child-main').removeAttribute('data-dim');

  if (S.childView === 'streak') {
    $('#cv-mascot').hidden = true;
    $('#cv-streak').hidden = false;
    $('#cv-drawings').hidden = true;
    $('#c-ttl').textContent = 'Mi racha';
    renderChildStreak(k);
    return;
  }

  if (S.childView === 'drawings') {
    $('#cv-mascot').hidden = true;
    $('#cv-streak').hidden = true;
    $('#cv-drawings').hidden = false;
    $('#c-ttl').textContent = 'Mis dibujos';
    renderChildDrawings(k, pet);
    return;
  }

  $('#cv-mascot').hidden = false;
  $('#cv-streak').hidden = true;
  $('#cv-drawings').hidden = true;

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
        : h('div', { className: 'row' },
            h('button', { className: 'btn sec block', type: 'button', onclick: () => goChild('streak') }, 'Ver mi racha'),
            h('button', { className: 'btn sec block', type: 'button', onclick: () => goChild('drawings') }, `Mis dibujos (${(k.drawings || []).length})`)
          )
    );
  };

  // Fase 3: Despedida con la mascota (máx 30s)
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
      h('img', { className: 'mascot', src: '../assets/images/mascota-aviso.svg', alt: `${pet} con sueño`, width: 200, height: 234 }),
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

  // Fase 2: Atenuación progresiva por pasos de 100% a 40% en 60s
  if (k.kidPhase === 'dimmed') {
    const title = k.paused ? 'Mamá/Papá pidió un descanso' : msgs.dimTitle()[ageGrp];
    const body = k.paused ? 'Tus ojos necesitan descansar. Tu tiempo se conserva.' : msgs.dimBody()[ageGrp];
    const audioMsg = `${title} ${body}`;
    const leftCard = h('section', { className: 'kid-hero' },
      h('span', { className: 'kid-msg-icon', 'aria-hidden': 'true' }, '😴'),
      h('h2', {}, title),
      h('button', { className: 'btn sec', type: 'button', 'aria-pressed': 'false', onclick: ev => say(audioMsg, ev.currentTarget) }, '♪ Escuchar'),
      h('img', { className: 'mascot', src: '../assets/images/mascota-aviso.svg', alt: `${pet} somnoliento`, width: 200, height: 234 }),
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

  // Celebración día cumplido
  if (k.kidPhase === 'celebrate') {
    const pts = k.lastEarned || 10;
    const bonus = k.lastBonus || 0;
    const cel = h('section', { className: 'kid-celebrate' },
      h('img', { className: 'mascot', src: '../assets/images/mascota-activa.svg', alt: `${pet} celebrando`, width: 210, height: 245 }),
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

  // Elegir actividad sin pantalla (lista inicial y al pulsar «Elegir otra actividad»)
  if (k.kidPhase === 'activities') {
    const hasDrawOption = activeActs.includes('Dibujar');
    const mascotVisual = h('div', { className: 'zzz-wrap' },
      h('img', { className: 'mascot', src: '../assets/images/mascota-descanso.svg', alt: `${pet} descansando`, width: 200, height: 234 }),
      h('span', { className: 'zzz lg', 'aria-hidden': 'true' }, 'Zzz')
    );
    const leftCard = h('section', { className: 'kid-hero' },
      h('h2', {}, '¿Qué quieres hacer ahora?'),
      hasDrawOption
        ? h('button', {
            type: 'button',
            className: 'mascot-btn',
            'aria-label': `Interactuar con ${pet} para dibujar un paisaje`,
            title: `Toca a ${pet} para dibujar un paisaje`,
            onclick: openLandscapeDrawing
          }, mascotVisual)
        : mascotVisual,
      h('p', { className: 'kid-sub' }, 'Elige una actividad sin pantalla con tu mascota.')
    );
    const rightCard = h('section', { className: 'kid-panel white' },
      h('h3', {}, 'Fuera de la pantalla'),
      h('p', {}, 'Elige una actividad tranquila antes de descansar.'),
      h('div', { className: 'kid-opts' },
        ...activeActs.map(act => h('button', {
          className: 'btn sec', type: 'button',
          onclick: () => {
            if (act === 'Dibujar') {
              openLandscapeDrawing();
            } else {
              k.chosenActivity = act;
              if (isSoccerAct(act)) sendFootballSignalToParent(k, act);
              setChildPhase('activity_chosen');
            }
          }
        }, `${actIcon(act)} ${act}${isCalmAct(act) ? ' · 🌙' : ''}`)),
        h('button', { className: 'btn mint', type: 'button', onclick: () => setChildPhase('rest') }, '🌙 Descansar sin elegir')
      )
    );
    $('#cv-mascot').replaceChildren(h('div', { className: 'kid-grid' }, leftCard, rightCard));
    return;
  }

  // Actividad elegida: si es Dibujar, mostrar el flujo de 4 pasos; en otras actividades NO mostrar el botón de dibujo
  if (k.kidPhase === 'activity_chosen') {
    const act = k.chosenActivity || activeActs[0] || 'Dibujar';
    if (act === 'Dibujar') {
      renderCreativeDrawingFlow(k, pet);
      return;
    }
    const soccerSelected = isSoccerAct(act);
    const leftCard = h('section', { className: 'kid-hero' },
      h('span', { className: 'kid-msg-icon', 'aria-hidden': 'true' }, actIcon(act)),
      h('h2', {}, `¡Hora de ${act.toLowerCase()}!`),
      h('img', { className: 'mascot', src: '../assets/images/mascota-activa.svg', alt: `${pet} feliz`, width: 200, height: 234 }),
      h('p', { className: 'kid-sub' }, soccerSelected
        ? '¡Le avisamos a mamá o papá que quieres jugar fútbol fuera de la pantalla!'
        : 'Esta actividad se disfruta fuera de la pantalla.')
    );
    const rightCard = h('section', { className: 'kid-panel white' },
      h('h3', {}, `${actIcon(act)} ${act}`),
      h('p', {}, 'Tu mascota celebra tu elección. No tienes que completar nada más aquí.'),
      soccerSelected
        ? h('p', { className: 'note', role: 'status' }, '⚽ Señal enviada al panel de mamá o papá indicando que quieres jugar fútbol.')
        : null,
      h('div', { className: 'kid-opts' },
        h('button', { className: 'btn sec', type: 'button', onclick: () => setChildPhase('activities') }, 'Elegir otra actividad'),
        h('button', { className: 'btn', type: 'button', onclick: () => setChildPhase('rest') }, `Dejar a ${pet} descansar`)
      )
    );
    $('#cv-mascot').replaceChildren(h('div', { className: 'kid-grid' }, leftCard, rightCard));
    return;
  }

  // Pantalla de descanso final (acceso a la lista inicial de actividades sin botón fijo de dibujo)
  if (k.kidPhase === 'rest') {
    const restMsg = isInRestSchedule()
      ? `Horario de descanso activo hasta las ${S.night.to}.`
      : 'Tu tiempo vuelve a estar disponible cuando se renueve el día.';
    const restCard = h('section', { className: 'kid-rest' },
      h('h2', {}, '¡Hasta mañana! Hora de descansar'),
      h('div', { className: 'zzz-wrap' },
        h('img', { className: 'mascot', src: '../assets/images/mascota-descanso.svg', alt: `${pet} durmiendo`, width: 200, height: 234 }),
        h('span', { className: 'zzz lg', 'aria-hidden': 'true' }, 'Zzz')
      ),
      h('p', { className: 'kid-sub' }, `${pet} está durmiendo. Tú también puedes descansar de la pantalla.`),
      h('p', { className: 'hint' }, restMsg),
      h('button', { className: 'btn sec', type: 'button', onclick: () => setChildPhase('activities') }, '✨ Elegir una actividad sin pantalla')
    );
    $('#cv-mascot').replaceChildren(restCard);
    return;
  }

  // Mensaje de ánimo al no lograr la racha
  if (k.kidPhase === 'encouragement') {
    const leftCard = h('section', { className: 'kid-hero' },
      h('h2', {}, 'Mañana lo intentamos juntos'),
      h('img', { className: 'mascot', src: '../assets/images/mascota-activa.svg', alt: `${pet} animando`, width: 200, height: 234 }),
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

  // Fase 1: Aviso de 5 minutos + Solicitud «un ratito más»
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
      h('img', { className: 'mascot', src: imgSrc, alt: `${pet} dando aviso`, width: 200, height: 234 }),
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

  // Estado Activo normal + Chat interactivo con Gemini + Voz ElevenLabs
  const greetMsg = msgs.greet(k.kid.nick, pet)[ageGrp];
  const chatHistory = Array.isArray(k.chat) && k.chat.length
    ? k.chat
    : [{ from: 'pet', text: `¡Hola ${k.kid.nick}! ¿Qué te gustaría contarme o imaginar hoy?` }];

  const chatLog = h('div', { className: 'chat-log', role: 'log', 'aria-live': 'polite', 'aria-label': `Conversación con ${pet}` },
    ...chatHistory.map(m => h('div', { className: 'chat-msg ' + (m.from === 'kid' ? 'kid' : 'pet') },
      h('div', {}, m.text),
      m.from === 'pet'
        ? h('div', { className: 'chat-msg-foot' },
            h('button', {
              type: 'button',
              className: 'chat-say',
              'aria-pressed': 'false',
              onclick: ev => say(m.text, ev.currentTarget)
            }, '🔊 Escuchar')
          )
        : null
    )),
    chatSending ? h('div', { className: 'chat-msg pet' }, `${pet} está pensando… ✨`) : null
  );

  const chatInput = h('input', {
    id: 'chat-in',
    type: 'text',
    maxLength: 120,
    placeholder: `Escríbele un mensaje a ${pet}…`,
    'aria-label': `Mensaje para ${pet}`,
    disabled: chatSending
  });

  const chatForm = h('form', {
    className: 'chat-form',
    onsubmit: ev => {
      ev.preventDefault();
      const valTxt = chatInput.value;
      chatInput.value = '';
      sendPetMessage(valTxt);
    }
  },
    chatInput,
    h('button', { className: 'btn', type: 'submit', disabled: chatSending }, chatSending ? 'Enviando…' : 'Enviar')
  );

  const quickPrompts = [
    ['👋 ¡Hola!', `¡Hola ${pet}!`],
    ['📖 Minicuento', 'Cuéntame un minicuento tranquilo'],
    ['🎨 Idea para dibujar', 'Dame una idea bonita para dibujar un paisaje'],
    ['🐧 ¿Cómo estás?', `¿Cómo estás hoy, ${pet}?`]
  ];

  const chatBox = h('section', { className: 'pet-chat', 'aria-label': `Conversar con ${pet}` },
    h('div', { className: 'pet-chat-head' },
      h('h3', {}, `💬 Conversa con ${pet}`),
      h('span', { className: 'voice-pill' }, voiceBadge)
    ),
    chatLog,
    h('div', { className: 'chat-quick' },
      ...quickPrompts.map(([lbl, promptTxt]) => h('button', {
        type: 'button',
        className: 'chip',
        disabled: chatSending,
        onclick: () => sendPetMessage(promptTxt)
      }, lbl))
    ),
    chatForm
  );

  const leftCard = h('section', { className: 'kid-hero' },
    h('h2', {}, `¡Hola! Soy ${pet}.`),
    h('img', { className: 'mascot', src: '../assets/images/mascota-activa.svg', alt: `${pet} feliz`, width: 175, height: 205 }),
    h('p', { className: 'kid-sub' }, greetMsg),
    h('div', { className: 'row' },
      h('button', { className: 'btn sec', type: 'button', 'aria-pressed': 'false', onclick: ev => say(greetMsg, ev.currentTarget) }, '♪ Escuchar saludo'),
      h('button', { className: 'btn sec', type: 'button', onclick: () => { $('#pet-name').value = pet; goChild('pet'); } }, 'Cambiar nombre o voz'),
      h('button', { className: 'btn', type: 'button', onclick: () => setChildPhase('farewell') }, 'Despedirme')
    ),
    h('p', { className: 'hint', id: 'c-audio-note', role: 'status' }),
    chatBox,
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
  chatLog.scrollTop = chatLog.scrollHeight;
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
  if (document.hidden) { stopAudio(); stopCamera(); saveState(); }
});
window.addEventListener('pagehide', () => { stopAudio(); stopCamera(); saveState(); });
window.addEventListener('storage', ev => {
  if (ev.key === STORAGE_KEY) {
    loadState();
    if (S.mode === 'child') renderChild();
    else render();
  }
});

setInterval(checkMidnightRollover, 15000);

/* ---------- Inicialización directa en Login (o estado restaurado) ---------- */
loadState();
checkMidnightRollover();
applyDraftsToDOM();

const initHash = location.hash || '';
if (initHash === '#nino' || initHash.startsWith('#nino/')) {
  const sub = initHash.split('/')[1] || '';
  if (['link', 'pet', 'mascot', 'streak', 'drawings'].includes(sub)) goChild(sub, { replace: true });
  else enterChildMode(false, { replace: true });
} else if (initHash.startsWith('#padre/')) {
  const pv = initHash.slice(7) || (S.in ? 'inicio' : 'login');
  go(pv, { replace: true });
} else if (S.mode === 'child') {
  enterChildMode(false, { replace: true });
} else {
  const startView = S.in ? (S.parentView && !AUTH.includes(S.parentView) ? S.parentView : 'inicio') : 'login';
  go(startView, { replace: true });
}

if (S.code && S.exp > Date.now() && $('#code')) {
  $('#code').textContent = S.code.split('').join(' ');
  $('#code').setAttribute('aria-label', 'Código ' + S.code.split('').join(' '));
  tick(); timer = setInterval(tick, 1000);
}
