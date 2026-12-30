{
const M = Motor, $ = id => document.getElementById(id);
const CLAVE = 'oraculo52', APARTE = window.top !== window; // APARTE: dentro de otra página (vista previa)
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const roja = c => 'CD'.includes(M.palo(c));
const svg = p => `<svg class="p" aria-hidden="true"><use href="#s-${p}"/></svg>`;
const corta = c => M.valor(c) + { P: '♠', C: '♥', T: '♣', D: '♦' }[M.palo(c)] + '\uFE0E';
const min = s => s[0].toLowerCase() + s.slice(1);

// ---------- Estado guardado en el teléfono ----------
const BASE = {
  mazo: 'mnemonica', propios: [], palo: null, valor: null, numero: null, fondo: null, vista: 'efecto', modo: 'corte',
  aj: { audio: true, vibrar: true, decir: 'arriba', etiquetas: 'tenue', mostrar: true, despierto: true, reloj: false, tresD: true }, auricular: null,
};
let E = structuredClone(BASE);
try { const g = JSON.parse(localStorage.getItem(CLAVE)); if (g) E = { ...E, ...g, aj: { ...E.aj, ...g.aj } }; } catch {}
E.propios = (E.propios || []).filter(m => M.esOrdenValido(m.orden));
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(E)); } catch {} };

const mazos = () => [...M.ORDENES, ...E.propios];
const mazo = () => mazos().find(m => m.id === E.mazo) || M.ORDENES[0];
const carta = () => E.valor && E.palo ? E.valor + E.palo : null;
const resultado = () => carta() && E.numero ? M.calcular(mazo().orden, carta(), E.numero, E.fondo) : null;

let tAviso;
function aviso(t, ms = 3200) { $('aviso').textContent = t; $('aviso').hidden = false; clearTimeout(tAviso); tAviso = setTimeout(() => $('aviso').hidden = true, ms); }

// ---------- Audio: 52 archivos en memoria, sin depender de la red ----------
const reproductor = new Audio(), sonidos = {};
let visual = false; // true cuando se perdió el auricular
const cargaAudio = Promise.all(M.TODAS.map(async c => {
  try { const r = await fetch(`audio/${c}.mp3`); if (r.ok) sonidos[c] = URL.createObjectURL(await r.blob()); } catch {}
}));
async function dispositivos() {
  try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind.startsWith('audio') && d.label && !['default', 'communications'].includes(d.deviceId)); } catch { return []; }
}
const auricularPresente = async () => !E.auricular || (await dispositivos()).some(d => d.label === E.auricular);
async function hablar(c, forzar) {
  if (!E.aj.audio && !forzar) return;
  if (!await auricularPresente()) return perdido();
  visual = false;
  try { reproductor.pause(); reproductor.src = sonidos[c] || `audio/${c}.mp3`; await reproductor.play(); }
  catch (e) { if (e.name !== 'AbortError') aviso('El navegador frenó el audio. Tocá Repetir.'); }
}
function perdido() {
  reproductor.pause(); if (visual) return; visual = true;
  if (actuando) { vibrar([60, 60, 60, 60, 60]); susurrar(); } else aviso('Auricular desconectado: sigo solo en pantalla.');
  pintarAuricular();
}
navigator.mediaDevices?.addEventListener?.('devicechange', async () => {
  if (!E.auricular) return;
  if (await auricularPresente()) { visual = false; pintarAuricular(); } else perdido();
});
// Los Bluetooth se duermen y se comen el principio: en actuación queda sonando un tono inaudible.
let ctx, nodo;
function mantenerAudio(si) {
  try {
    nodo?.stop(); nodo = null;
    if (!si || !E.aj.audio || visual) return;
    ctx ||= new AudioContext(); ctx.resume();
    const g = ctx.createGain(); g.gain.value = .0004; nodo = ctx.createOscillator(); nodo.frequency.value = 30; nodo.connect(g).connect(ctx.destination); nodo.start();
  } catch {}
}
const vibrar = p => { if (navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate?.(p); } catch {} };

async function alReloj(c) {
  if (!E.aj.reloj) return;
  try { const r = await navigator.serviceWorker.getRegistration(); await r?.showNotification('Recordatorio', { body: corta(c), tag: 'o52', renotify: true, vibrate: [40], icon: 'icons/icono-192.png' }); } catch {}
}
function comunicar(repite) {
  const r = resultado(); if (!r) return;
  const c = E.aj.decir === 'abajo' ? r.abajo : r.arriba;
  hablar(c); if (E.aj.vibrar) vibrar(M.vibracion(c)); if (!repite) alReloj(c);
}
let tCom;
function alCompletar(espera = 0) { clearTimeout(tCom); if (resultado()) tCom = setTimeout(comunicar, espera); }
function callar() { clearTimeout(tCom); reproductor.pause(); vibrar(0); }

// ---------- Efecto ----------
let corto = false; // ya se hizo el corte de este efecto
const dibujo = (c, t) => `<figure>${c ? `<img class="carta" src="cartas/${c}.webp" alt="" width="512" height="717">` : '<div class="carta vacia"></div>'}<figcaption>${t}<b>${c ? M.nombre(c) : '&nbsp;'}</b></figcaption></figure>`;

// La mesa 3D se carga aparte: si no hay WebGL o falla, quedan las cartas planas.
let mesa3 = null, cargando3 = false;
async function prepararMesa() {
  if (!E.aj.tresD) { mesa3?.destruir(); mesa3 = null; $('escena').hidden = true; return pintarEfecto(); }
  if (mesa3 || cargando3) return; cargando3 = true;
  const fallo = () => { mesa3 = null; $('escena').hidden = true; pintarEfecto(); };
  try {
    const { crearMesa } = await import('./mesa3d.js'); $('escena').hidden = false;
    mesa3 = await crearMesa($('escena'), { alTocar: () => comunicar(true), alFallar: fallo });
    if (!E.aj.tresD) { mesa3.destruir(); fallo(); } else pintarEfecto();
  } catch { $('escena').replaceChildren(); fallo(); }
  cargando3 = false;
}

function pintarEfecto() {
  const r = resultado(), c = carta();
  const pedido = c || E.palo || E.valor || E.numero
    ? `${c ? M.nombre(c) : E.valor ? M.NOMBRE_VALOR[E.valor] + ' de…' : E.palo ? '… de ' + M.NOMBRE_PALO[E.palo] : 'Elegí la carta'} ${E.numero ? 'al ' + E.numero : ''}`
    : 'Elegí carta y número';
  $('pedido').textContent = pedido;
  $('mesa').classList.toggle('tresd', !!mesa3);
  const nombre = (t, x) => `<div>${t}<b>${x}</b></div>`;
  $('leyenda').innerHTML = !mesa3 ? dibujo(r?.arriba, 'Arriba') + dibujo(r?.abajo, 'Abajo')
    : r && corto ? nombre('Posición ' + E.numero, M.nombre(c))
    : r ? nombre('Arriba', M.nombre(r.arriba)) + (r.mover === null ? '<div></div>' : r.mover ? nombre('Cortá', r.mover + (r.mover === 1 ? ' carta' : ' cartas')) : nombre('Ya está', 'No cortes')) + nombre('Abajo', M.nombre(r.abajo)) : '';
  if (mesa3) {
    const o = mazo().orden, f = E.fondo ? o.indexOf(E.fondo) : 51;
    mesa3.mostrar({ arriba: r?.arriba ?? null, abajo: r?.abajo ?? null, mover: r ? r.mover : null, carta: c, lugar: c ? (o.indexOf(c) - f - 1 + 104) % 52 : null, numero: r ? E.numero : null, corto: !!r && corto });
  }
  const mv = $('mover');
  if (r && corto) {
    mv.innerHTML = `Listo. Cuando juntes el mazo, el paquete repartido va:<div class="fila"><button id="b-vuelve-arriba">Arriba</button><button id="b-vuelve-abajo">Abajo</button></div>`;
    $('b-vuelve-arriba').onclick = () => terminar(r.abajo);
    $('b-vuelve-abajo').onclick = () => terminar(c);
  } else mv.textContent = !r || r.mover === null ? '' : r.mover === 0 ? 'No hace falta cortar: ya está en posición.'
    : `Pasá ${r.mover} ${r.mover === 1 ? 'carta' : 'cartas'} de arriba hacia abajo` + (r.mover > 26 ? ` (o ${52 - r.mover} de abajo hacia arriba).` : '.');
  for (const b of $('palos').children) b.setAttribute('aria-pressed', b.dataset.p === E.palo);
  for (const b of $('valores').children) b.setAttribute('aria-pressed', b.dataset.v === E.valor);
  $('b-repetir').disabled = !r; $('b-corte').disabled = !r || corto;
  $('b-fondo').textContent = E.fondo ? `Carta de abajo ahora: ${min(M.nombre(E.fondo))}` : 'Indicar la carta de abajo actual (opcional)';
  guardar();
}
const pintarBoton = () => $('b-fondo').textContent = `Carta de abajo ahora: ${min(M.nombre(E.fondo))}`;
function terminar(fondo) { callar(); Object.assign(E, { palo: null, valor: null, numero: null, fondo }); corto = false; pintarEfecto(); aviso(`Abajo queda ${min(M.nombre(fondo))}. Listo para repetir.`); }
function elegir(cambio, espera) { callar(); corto = false; Object.assign(E, cambio); pintarEfecto(); alCompletar(espera); }

$('palos').innerHTML = M.PALOS.map(p => `<button class="mini ${'CD'.includes(p) ? 'roja' : ''}" data-p="${p}" aria-label="${M.NOMBRE_PALO[p]}">${svg(p)}</button>`).join('');
$('valores').innerHTML = M.VALORES.map(v => `<button data-v="${v}" aria-label="${M.NOMBRE_VALOR[v]}">${v}</button>`).join('');
$('teclas').innerHTML = [1, 2, 3, 4, 5, '⌫', 6, 7, 8, 9, 0, 'OK'].map(t => `<button data-t="${t}" ${t === '⌫' ? 'aria-label="Borrar número"' : ''}>${t}</button>`).join('');
$('palos').onclick = e => { const b = e.target.closest('button'); if (b) elegir({ palo: b.dataset.p }); };
$('valores').onclick = e => { const b = e.target.closest('button'); if (b) elegir({ valor: b.dataset.v }); };
let tecleo = 0; // último dígito: pasado un rato, el siguiente empieza un número nuevo
$('teclas').onclick = e => {
  const t = e.target.closest('button')?.dataset.t; if (!t) return;
  if (t === '⌫') return elegir({ numero: E.numero > 9 ? Math.floor(E.numero / 10) : null }, 1200);
  if (t === 'OK') return alCompletar();
  const sigue = E.numero && E.numero < 6 && Date.now() - tecleo < 4000, junto = sigue ? E.numero * 10 + +t : +t;
  tecleo = Date.now();
  const n = junto <= 52 ? junto : +t; if (!n) return;
  elegir({ numero: n }, n < 6 ? 1200 : 0); // con 1 a 5 espera por si viene otra cifra
};
$('b-repetir').onclick = () => comunicar(true);
$('b-corte').onclick = () => { corto = true; callar(); pintarEfecto(); E.fondo = resultado().abajo; guardar(); pintarBoton(); };
$('b-reiniciar').onclick = () => { callar(); corto = false; Object.assign(E, { palo: null, valor: null, numero: null }); pintarEfecto(); };

// ---------- Diálogos ----------
const dlg = $('dlg');
dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
const abrir = html => { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; };
const cincuentaYDos = (usadas = []) => `<div class="grilla" style="--c:7">${M.PALOS.map(p => M.VALORES.map(v => { const c = v + p; return `<button class="mini ${roja(c) ? 'roja' : ''}" data-c="${c}" aria-label="${M.nombre(c)}" ${usadas.includes(c) ? 'disabled' : ''}>${v}${svg(p)}</button>`; }).join('') + '<span></span>').join('')}</div>`;
$('b-fondo').onclick = () => {
  abrir(`<h2>¿Qué carta está abajo?</h2><div class="fila"><button data-c="">Sin indicar</button><button data-x>Cerrar</button></div>${cincuentaYDos()}`);
  dlg.querySelectorAll('button').forEach(b => b.onclick = () => { if ('c' in b.dataset) { E.fondo = b.dataset.c || null; corto = false; pintarEfecto(); } dlg.close(); });
};

// ---------- Voz ----------
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec, oyendo = false;
function pintarEstadoVoz() {
  if (!Rec) { $('b-voz').hidden = true; $('estado-voz').textContent = 'Este navegador no reconoce voz. Usá Chrome en Android o Safari en iPhone.'; return; }
  $('estado-voz').textContent = E.vozLocal ? 'Español instalado en el teléfono: la voz funciona sin internet.' : 'Reconocimiento por internet: necesita señal.';
  $('b-revisar-voz').hidden = !Rec.available || !!E.vozLocal;
}
// Solo a pedido: hay navegadores donde esta consulta cierra la página.
async function revisarVoz() {
  let e = 'Este teléfono no ofrece español sin internet para el navegador. La voz necesita señal.';
  for (const l of ['es-AR', 'es-US', 'es-ES']) {
    try {
      const s = await Rec.available({ langs: [l], processLocally: true });
      if (s === 'available') { E.vozLocal = l; guardar(); $('b-instalar-voz').hidden = true; return pintarEstadoVoz(); }
      if (s === 'downloadable' && $('b-instalar-voz').hidden) { $('b-instalar-voz').hidden = false; $('b-instalar-voz').dataset.l = l; e = 'Se puede descargar español para usar la voz sin internet.'; }
    } catch { break; }
  }
  $('estado-voz').textContent = e;
}
$('b-revisar-voz').onclick = revisarVoz;
$('b-instalar-voz').onclick = async e => { e.target.disabled = true; $('estado-voz').textContent = 'Descargando…'; try { await Rec.install({ langs: [e.target.dataset.l], processLocally: true }); } catch {} e.target.disabled = false; revisarVoz(); };
function escuchar(alTerminar) {
  if (!Rec) return alTerminar({ error: 'Este navegador no reconoce voz.' });
  if (oyendo) return rec.stop();
  callar(); rec = new Rec(); rec.lang = E.vozLocal || 'es-AR'; rec.maxAlternatives = 5; rec.interimResults = false; if (E.vozLocal) rec.processLocally = true;
  let res = { error: 'No escuché nada. Probá de nuevo.' };
  rec.onresult = ev => {
    const alt = [...ev.results[0]].map(a => ({ texto: a.transcript, ...M.interpretar(a.transcript) }));
    res = alt.find(a => a.ok) || alt[0]; try { rec.stop(); } catch {}
  };
  rec.onerror = ev => { res = { error: { 'not-allowed': 'El micrófono no está permitido acá. Probá la app instalada.', network: 'Sin internet para reconocer la voz. Usá el ingreso táctil.', 'audio-capture': 'No encuentro el micrófono.' }[ev.error] || res.error }; };
  rec.onend = () => { oyendo = false; pintarVoz(); alTerminar(res); };
  try { rec.start(); oyendo = true; } catch { alTerminar({ error: 'No pude abrir el micrófono.' }); }
  pintarVoz();
}
const pintarVoz = () => $('b-voz').textContent = oyendo ? 'Escuchando…' : 'Hablar';
$('b-voz').onclick = () => escuchar(r => {
  if (r.error) return aviso(r.error);
  if (r.ok) return elegir({ palo: r.palo, valor: r.valor, numero: r.numero });
  elegir({ palo: r.palo, valor: r.palo ? r.valor : null, numero: r.numero });
  aviso(`Entendí “${r.texto}”. Falta ${[!r.palo && 'el palo', !r.valor && 'el valor', !r.numero && 'el número'].filter(Boolean).join(' y ')}.`, 5000);
});

// ---------- Actuación ----------
let actuando = false, paso = 0, act = {}, candado, listo = false;
const LUZ = { nada: 0, tenue: .16, visible: .5 };
const PASOS = [
  { col: 2, z: M.PALOS.map(p => [p, svg(p)]) },
  { col: 3, z: M.VALORES.map(v => [v, v]) },
  { col: 2, z: [0, 1, 2, 3, 4, 5].map(d => [d, d + '_']) },
  { col: 3, z: [1, 2, 3, 4, 5, 6, 7, 8, 9, null, 0].map(d => [d, d === null ? '' : '_' + d]) },
];
function zonas() {
  const p = PASOS[paso]; const z = $('zonas');
  if (!p) { z.innerHTML = ''; return; }
  z.style.gridTemplateColumns = `repeat(${p.col},1fr)`; z.style.gridAutoRows = '1fr';
  z.innerHTML = p.z.map(([v, t]) => `<div data-z="${v ?? ''}">${t}</div>`).join('');
}
function susurrar(t) {
  const r = listo && resultado(), a = $('susurro');
  a.textContent = t || (r && (E.aj.mostrar || visual) ? `${corta(r.arriba)} arriba   ${corta(r.abajo)} abajo` + (r.mover !== null ? `   mover ${r.mover}` : '') : '');
  a.style.setProperty('--luz', r && visual ? .5 : Math.max(LUZ[E.aj.etiquetas], r && E.aj.mostrar ? .3 : 0));
}
function empezar() { callar(); paso = 0; act = {}; listo = false; zonas(); susurrar(); }
async function trabar() { if (E.aj.despierto) try { candado = await navigator.wakeLock?.request('screen'); } catch {} }
function entrar() {
  actuando = true; mesa3?.pausar(true); $('actuacion').hidden = false; $('zonas').style.setProperty('--luz', LUZ[E.aj.etiquetas]);
  mantenerAudio(true); trabar(); empezar();
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
}
function salir() {
  if (!actuando) return; actuando = false; callar(); if (oyendo) rec.abort(); mantenerAudio(false); candado?.release?.().catch(() => {}); candado = null;
  $('actuacion').hidden = true; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); mesa3?.pausar(false); pintarEfecto();
}
document.addEventListener('visibilitychange', () => { if (actuando && !document.hidden) trabar(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && actuando) salir(); });
function revelar(cambio) { corto = false; Object.assign(E, cambio); guardar(); paso = 4; listo = true; zonas(); susurrar(); alCompletar(350); }
function tocar(x, y) {
  if (listo) return comunicar(true);
  const v = document.elementsFromPoint(x, y).find(n => n.dataset?.z)?.dataset.z; if (v === undefined) return;
  if (paso === 0) act.palo = v; if (paso === 1) act.valor = v; if (paso === 2) act.dec = +v;
  if (paso === 3) {
    const n = act.dec * 10 + +v;
    if (n < 1 || n > 52) { vibrar([60, 80, 60]); paso = 2; return zonas(); }
    vibrar(25); return revelar({ palo: act.palo, valor: act.valor, numero: n });
  }
  vibrar(25); paso++; zonas();
}
{
  let ini = null, tLargo; const A = $('actuacion');
  A.addEventListener('contextmenu', e => e.preventDefault());
  A.addEventListener('pointerdown', e => {
    if (!e.isPrimary) return; A.setPointerCapture?.(e.pointerId); ini = { x: e.clientX, y: e.clientY };
    clearTimeout(tLargo); tLargo = setTimeout(() => {
      if (!ini) return; ini = null;
      if (listo) E.fondo = resultado().abajo; // se da por hecho el corte y el paquete vuelve arriba
      empezar(); vibrar(200); guardar();
    }, 900);
  });
  A.addEventListener('pointermove', e => { if (ini && e.isPrimary && Math.hypot(e.clientX - ini.x, e.clientY - ini.y) > 25) clearTimeout(tLargo); });
  A.addEventListener('pointercancel', () => { ini = null; clearTimeout(tLargo); });
  A.addEventListener('pointerup', e => {
    if (!ini || !e.isPrimary) return; clearTimeout(tLargo);
    const dx = e.clientX - ini.x, dy = e.clientY - ini.y, { x, y } = ini; ini = null;
    if (dy > 110 && dy > Math.abs(dx)) return salir();
    if (dy < -110 && -dy > Math.abs(dx)) { empezar(); vibrar([25, 60, 25]); return escuchar(r => { if (!actuando) return; if (r.ok) revelar({ palo: r.palo, valor: r.valor, numero: r.numero }); else vibrar([60, 80, 60, 80, 60]); }); }
    if (Math.hypot(dx, dy) < 30) tocar(x, y);
  });
}
$('b-actuar').onclick = () => {
  const G = [['Tocar', 'palo, valor, decena y unidad, en ese orden. Cada toque vibra corto.'], ['Tocar con el resultado listo', 'repite la carta.'], ['Mantener apretado un segundo', 'empieza otro efecto, contando el corte como hecho y el paquete devuelto arriba.'], ['Deslizar hacia arriba', 'escucha la voz.'], ['Deslizar hacia abajo', 'sale.']];
  abrir(`<h2>La pantalla queda negra</h2><div>${G.map(([a, b]) => `<p style="margin-bottom:8px"><b>${a}</b>: ${b}</p>`).join('')}</div><p class="nota">Las etiquetas se ven ${{ nada: 'apagadas del todo', tenue: 'apenas', visible: 'claras' }[E.aj.etiquetas]}. Se cambia en Ajustes.</p><div class="fila"><button data-x>Volver</button><button class="fuerte" data-ok>Empezar</button></div>`);
  dlg.querySelector('[data-x]').onclick = () => dlg.close();
  dlg.querySelector('[data-ok]').onclick = () => { dlg.close(); entrar(); };
};

// ---------- Mazo ----------
let marcada = null, historia = [];
const propio = () => E.propios.find(m => m.id === E.mazo);
function nuevoMazo(nombre, orden) {
  const m = { id: 'p' + Date.now(), nombre, orden: [...orden] }; E.propios.push(m); usar(m.id); return m;
}
function usar(id) { E.mazo = id; marcada = null; historia = []; E.fondo = null; corto = false; callar(); pintarMazo(); pintarEfecto(); }
function pintarMazo() {
  const p = propio(), op = l => l.map(m => `<option value="${m.id}" ${m.id === mazo().id ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('');
  $('sel-mazo').innerHTML = `<optgroup label="Incluidos">${op(M.ORDENES)}</optgroup>` + (E.propios.length ? `<optgroup label="Míos">${op(E.propios)}</optgroup>` : '');
  $('orden').innerHTML = mazo().orden.map((c, i) => `<button class="mini ${roja(c) ? 'roja' : ''}" data-i="${i}" aria-pressed="${i === marcada}" aria-label="Posición ${i + 1}: ${M.nombre(c)}"><small>${i + 1}</small>${M.valor(c)}${svg(M.palo(c))}</button>`).join('');
  $('ayuda-mazo').textContent = p ? marcada === null ? 'Tocá una carta para moverla o cambiarla de lugar.' : `${M.nombre(p.orden[marcada])}: tocá la posición de destino.` : 'Los órdenes incluidos no se modifican. Duplicalo para editarlo.';
  $('b-renombrar').hidden = $('b-borrar').hidden = $('b-deshacer').hidden = !p; $('b-deshacer').disabled = !historia.length;
}
$('sel-mazo').onchange = e => usar(e.target.value);
$('b-copiar-mazo').onclick = () => { nuevoMazo(mazo().nombre + ' (copia)', mazo().orden); aviso('Copia lista para editar.'); };
$('orden').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const p = propio(); if (!p) return aviso('Duplicá este orden para poder editarlo.');
  const i = +b.dataset.i;
  if (marcada === null) { marcada = i; return pintarMazo(); }
  if (marcada === i) { marcada = null; return pintarMazo(); }
  const de = marcada;
  abrir(`<h2>${M.nombre(p.orden[de])} a la posición ${i + 1}</h2><button data-a="i">Intercambiar con ${min(M.nombre(p.orden[i]))}</button><button data-a="m">Insertar ahí y correr las demás</button><button data-a="">Cancelar</button>`);
  dlg.querySelectorAll('button').forEach(x => x.onclick = () => {
    if (x.dataset.a) { historia.push([...p.orden]); if (x.dataset.a === 'i') [p.orden[de], p.orden[i]] = [p.orden[i], p.orden[de]]; else p.orden.splice(i, 0, p.orden.splice(de, 1)[0]); }
    marcada = null; dlg.close(); pintarMazo(); pintarEfecto();
  });
};
$('b-deshacer').onclick = () => { const p = propio(); if (p && historia.length) { p.orden = historia.pop(); marcada = null; pintarMazo(); pintarEfecto(); } };
$('b-cargar').onclick = () => {
  const o = [];
  const ver = () => {
    const arriba = dlg.scrollTop;
    abrir(`<h2>${o.length < 52 ? `Carta ${o.length + 1} de 52` : 'Mazo completo'}</h2><p class="nota">${o.length ? 'Última: ' + min(M.nombre(o.at(-1))) : 'Tocá las cartas en el orden de tu mazo, desde la de arriba.'}</p><div class="fila"><button data-u ${o.length ? '' : 'disabled'}>Deshacer</button><button data-x>Cancelar</button><button data-ok class="fuerte" ${o.length === 52 ? '' : 'disabled'}>Guardar</button></div>${cincuentaYDos(o)}`);
    dlg.scrollTop = arriba;
    dlg.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { o.push(b.dataset.c); ver(); });
    dlg.querySelector('[data-u]').onclick = () => { o.pop(); ver(); };
    dlg.querySelector('[data-x]').onclick = () => dlg.close();
    dlg.querySelector('[data-ok]').onclick = () => { nuevoMazo('Mi mazo', o); dlg.close(); aviso('Mazo guardado y en uso.'); };
  }; ver();
};
$('b-texto').onclick = () => {
  abrir(`<h2>Lista del mazo</h2><p class="nota">De arriba hacia abajo. P picas, C corazones, T tréboles, D diamantes. También sirve para copiar el orden actual como respaldo.</p><textarea id="t-orden" aria-label="Lista de cartas">${mazo().orden.join(' ')}</textarea><p id="t-error" role="status"></p><div class="fila"><button data-x>Cerrar</button><button data-cp>Copiar</button><button class="fuerte" data-ok>Guardar como mazo mío</button></div>`);
  dlg.querySelector('[data-x]').onclick = () => dlg.close();
  dlg.querySelector('[data-cp]').onclick = () => navigator.clipboard.writeText($('t-orden').value).then(() => $('t-error').textContent = 'Copiado.', () => { $('t-orden').select(); $('t-error').textContent = 'Seleccioné el texto: copialo a mano.'; });
  dlg.querySelector('[data-ok]').onclick = () => {
    const r = M.leerOrden($('t-orden').value);
    if (r.ok) { nuevoMazo('Mi mazo', r.orden); dlg.close(); return aviso('Mazo guardado y en uso.'); }
    $('t-error').textContent = [r.malas.length && 'No entiendo: ' + r.malas.slice(0, 6).join(', '), r.repetidas.length && 'Repetidas: ' + r.repetidas.map(corta).join(', '), r.faltan.length && `Faltan ${r.faltan.length}: ` + r.faltan.slice(0, 8).map(corta).join(', ') + (r.faltan.length > 8 ? '…' : '')].filter(Boolean).join('. ');
  };
};
$('b-renombrar').onclick = () => {
  abrir(`<h2>Nombre del mazo</h2><input type="text" id="t-nombre" maxlength="40" aria-label="Nombre" value="${esc(propio().nombre)}"><div class="fila"><button data-x>Cancelar</button><button class="fuerte" data-ok>Guardar</button></div>`);
  dlg.querySelector('[data-x]').onclick = () => dlg.close();
  dlg.querySelector('[data-ok]').onclick = () => { const n = $('t-nombre').value.trim(); if (n) propio().nombre = n; guardar(); dlg.close(); pintarMazo(); };
};
$('b-borrar').onclick = () => {
  abrir(`<h2>¿Borrar “${esc(propio().nombre)}”?</h2><p class="nota">No se puede recuperar.</p><div class="fila"><button data-x>Cancelar</button><button class="fuerte" data-ok>Borrar</button></div>`);
  dlg.querySelector('[data-x]').onclick = () => dlg.close();
  dlg.querySelector('[data-ok]').onclick = () => { E.propios = E.propios.filter(m => m.id !== E.mazo); dlg.close(); usar(M.ORDENES[0].id); };
};

// ---------- Entrenar ----------
const azar = n => Math.floor(Math.random() * n);
let ej = null, puntos = { bien: 0, total: 0 };
function opciones(buena, crear) { const s = new Set([buena]); while (s.size < 4) s.add(crear()); return [...s].sort(() => Math.random() - .5); }
function nuevoEjercicio() {
  const o = mazo().orden, m = E.modo; callar();
  if (m === 'corte') ej = { carta: o[azar(52)], n: 1 + azar(52), t: Date.now() };
  if (m === 'posicion') { const i = azar(52), inv = azar(2); ej = { preg: inv ? `¿Dónde está ${corta(o[i])}?` : `¿Qué carta va en la ${i + 1}?`, buena: inv ? String(i + 1) : corta(o[i]), ops: inv ? opciones(String(i + 1), () => String(1 + Math.max(0, Math.min(51, i - 6 + azar(13))))) : opciones(corta(o[i]), () => corta(o[azar(52)])) }; }
  if (m === 'vibra') { const c = o[azar(52)]; ej = { carta: c, buena: corta(c), ops: opciones(corta(c), () => corta(azar(2) ? M.valor(c) + M.PALOS[azar(4)] : M.VALORES[azar(13)] + M.palo(c))) }; }
  pintarEjercicio();
}
const toques = c => { const p = M.pulsos(c), t = (n, l) => `<span class="t ${l}"></span>`.repeat(n); return `${t(p.palo, '')}<span style="display:inline-block;width:22px"></span>${t(p.largos, 'l')}${t(p.cortos, '')}`; };
function pintarEjercicio() {
  document.querySelectorAll('#modos button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === E.modo));
  const z = $('ejercicio'), marcador = `<p class="nota">${puntos.total ? `${puntos.bien} de ${puntos.total} bien` : `Mazo: ${esc(mazo().nombre)}`}</p>`;
  if (E.modo === 'corte') {
    const r = M.calcular(mazo().orden, ej.carta, ej.n);
    z.innerHTML = ej.seg === undefined
      ? `<p>El espectador pide</p><p class="grande">${M.nombre(ej.carta)} al ${ej.n}</p><p class="nota">Cortá tu mazo y tocá cuando termines.</p><button class="fuerte" id="e-ver">Ya corté</button>`
      : `<p class="grande">${ej.seg} segundos</p><p>${M.nombre(ej.carta)} al ${ej.n}</p><div style="display:flex;gap:18px">${dibujo(r.arriba, 'Arriba')}${dibujo(r.abajo, 'Abajo')}</div><button class="fuerte" id="e-otro">Otro pedido</button>`;
    if ($('e-ver')) $('e-ver').onclick = () => { ej.seg = ((Date.now() - ej.t) / 1000).toFixed(1).replace('.', ','); pintarEjercicio(); };
  } else {
    z.innerHTML = marcador + (E.modo === 'vibra' ? `<p class="grande">¿Qué carta es?</p><button id="e-vibra">Sentir la vibración</button>${ej.eleg || !navigator.vibrate ? `<p aria-label="Patrón">${toques(ej.carta)}</p>` : ''}` : `<p class="grande">${ej.preg}</p>`)
      + `<div class="grilla" style="--c:2">${ej.ops.map(o => `<button data-o="${o}" class="${ej.eleg ? o === ej.buena ? 'bien' : o === ej.eleg ? 'mal' : '' : ''}" ${ej.eleg ? 'disabled' : ''} style="${ej.eleg && (o === ej.buena || o === ej.eleg) ? 'opacity:1' : ''}">${o}</button>`).join('')}</div>`
      + (ej.eleg ? `<p>${ej.eleg === ej.buena ? 'Bien.' : `Era ${ej.buena}.`}</p><button class="fuerte" id="e-otro">Siguiente</button>` : '');
    z.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { ej.eleg = b.dataset.o; puntos.total++; if (ej.eleg === ej.buena) puntos.bien++; callar(); pintarEjercicio(); });
    if ($('e-vibra')) { $('e-vibra').hidden = !navigator.vibrate; $('e-vibra').onclick = () => vibrar(M.vibracion(ej.carta)); }
  }
  if ($('e-otro')) $('e-otro').onclick = nuevoEjercicio;
}
$('modos').onclick = e => { const m = e.target.dataset.m; if (m) { E.modo = m; puntos = { bien: 0, total: 0 }; guardar(); nuevoEjercicio(); } };

// ---------- Ajustes ----------
const AJ = [
  ['audio', 'Decir la carta', 'Suena donde salga el audio del teléfono.'], ['decir', 'Carta que comunica', 'Vale para audio, vibración y reloj.', [['arriba', 'La de arriba'], ['abajo', 'La de abajo']]],
  ['vibrar', 'Vibrar la carta', navigator.vibrate ? 'En la mesa se oye: llevalo encima.' : 'Este teléfono o navegador no lo permite.'],
  ['etiquetas', 'Guías en la pantalla negra', '', [['nada', 'Apagadas'], ['tenue', 'Tenues'], ['visible', 'Visibles']]], ['mostrar', 'Resultado en la pantalla negra', 'Muy tenue, en el borde de abajo.'],
  ['tresD', 'Mesa 3D', 'Apagala si el teléfono anda lento.'],
  ['despierto', 'Mantener pantalla encendida', 'Durante la actuación.'], ['reloj', 'Avisar al reloj (experimental)', 'Manda una notificación que Android puede copiar a un reloj enlazado. También se ve en el teléfono. Requiere la app instalada.'],
];
$('lista-ajustes').innerHTML = AJ.map(([k, t, d, o]) => `<label class="op" for="aj-${k}"><span>${t}${d ? `<small>${d}</small>` : ''}</span>${o ? `<select id="aj-${k}">${o.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select>` : `<input type="checkbox" id="aj-${k}">`}</label>`).join('');
for (const [k, , , o] of AJ) {
  const el = $('aj-' + k); if (o) el.value = E.aj[k]; else el.checked = E.aj[k];
  el.onchange = async () => {
    E.aj[k] = o ? el.value : el.checked;
    if (k === 'reloj' && el.checked) {
      const p = 'Notification' in window && !APARTE ? await Notification.requestPermission().catch(() => 'denied') : 'denied';
      if (p !== 'granted') { E.aj.reloj = el.checked = false; aviso('Hace falta la app instalada y permitir notificaciones.'); }
    }
    guardar(); if (k === 'tresD') prepararMesa();
  };
}
async function pintarAuricular() {
  const s = $('estado-auricular');
  if (!E.auricular) { s.textContent = 'Sin vigilar: el audio sale por donde lo mande el teléfono, parlante incluido.'; return; }
  s.textContent = await auricularPresente() ? `Vigilando “${E.auricular}”: conectado.` : `“${E.auricular}” no está conectado o falta tocar Buscar auricular: audio en silencio.`;
}
$('b-buscar').onclick = async () => {
  try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach(t => t.stop()); }
  catch { $('estado-auricular').textContent = 'No hay permiso de micrófono acá, así que no puedo ver los auriculares. Probalo con la app instalada.'; return; }
  const n = [...new Set((await dispositivos()).map(d => d.label))], s = $('sel-auricular');
  s.innerHTML = '<option value="">No vigilar</option>' + n.map(x => `<option ${x === E.auricular ? 'selected' : ''}>${esc(x)}</option>`).join(''); s.hidden = false;
  if (!n.length) $('estado-auricular').textContent = 'El navegador no informó ningún dispositivo.'; else pintarAuricular();
};
$('sel-auricular').onchange = e => { E.auricular = e.target.value || null; visual = false; guardar(); pintarAuricular(); };
$('b-probar').onclick = () => hablar('8P', true);
$('codigo').innerHTML = M.PALOS.map(p => `<div><span>${M.NOMBRE_PALO[p]}</span><span style="width:auto">${'<span class="t"></span>'.repeat(M.PALOS.indexOf(p) + 1)}</span></div>`).join('')
  + ['A', '4', '5', '8', '10', 'K'].map(v => { const p = M.pulsos(v + 'P'); return `<div><span>${M.NOMBRE_VALOR[v]}</span><span style="width:auto">${'<span class="t l"></span>'.repeat(p.largos)}${'<span class="t"></span>'.repeat(p.cortos)}</span></div>`; }).join('');

// ---------- Navegación e inicio ----------
function ver(v) {
  E.vista = v; guardar(); callar(); mesa3?.pausar(v !== 'efecto');
  document.querySelectorAll('main section').forEach(s => s.hidden = s.id !== 'v-' + v);
  document.querySelectorAll('nav button').forEach(b => b.dataset.v === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  document.querySelector('main').scrollTop = 0;
  if (v === 'mazo') pintarMazo(); if (v === 'entrenar') nuevoEjercicio(); if (v === 'ajustes') { pintarAuricular(); pintarEstadoVoz(); }
}
document.querySelector('nav').onclick = e => { if (e.target.dataset.v) ver(e.target.dataset.v); };
pintarEfecto(); ver(E.vista); pintarEstadoVoz();

if (APARTE || !('serviceWorker' in navigator)) $('estado-offline').textContent = 'Esta es la vista de prueba. Instalá la app desde tu propio enlace para usarla sin internet.';
else {
  $('estado-offline').textContent = 'Guardando la app en el teléfono…';
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => $('estado-offline').textContent = 'Lista: la app, las cartas y los audios ya están en el teléfono.', () => $('estado-offline').textContent = 'No se pudo guardar. Hace falta abrirla con https.');
}
prepararMesa().then(() => { if (mesa3 && E.vista !== 'efecto') mesa3.pausar(true); });
navigator.storage?.persist?.().catch(() => {});
}
