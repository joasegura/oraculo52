/* Mesa 3D. Muestra el mazo en el mismo estado que el mazo real del mago:
   abanico en reposo, abierto en el punto de corte cuando hay resultado, y cortado cuando se avisa.
   Solo dibuja mientras algo se mueve, para no gastar batería.
   Unidades: centímetros, eje Z hacia arriba (igual que en Blender). Carta 0 = la de arriba. */
import * as T from './lib/three.js';

const ESP = .046, N = 52; // espesor visual por carta, algo exagerado para que se vea la altura del corte
const suave = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const sale = t => 1 - (1 - t) ** 3;
const tramo = (p, a, b) => suave(Math.min(1, Math.max(0, (p - a) / (b - a))));

export async function crearMesa(caja, { alTocar, alFallar }) {
  const lienzo = document.createElement('canvas'); lienzo.setAttribute('aria-hidden', 'true');
  const R = new T.WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'low-power' });
  R.toneMapping = T.NoToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
  const S = new T.Scene(); S.background = new T.Color('#130207');
  const C = new T.PerspectiveCamera(30, 1, 1, 200); C.up.set(0, 0, 1);
  const cargaT = new T.TextureLoader();
  const textura = async (u, voltear = false) => { const t = await cargaT.loadAsync(u); t.colorSpace = T.SRGBColorSpace; t.flipY = voltear; t.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy()); return t; };
  const [glb, tPano, tRef, tDorso] = await Promise.all([new T.GLTFLoader().loadAsync('modelos/cartas.glb'), textura('modelos/pano.jpg', true), textura('modelos/reflejos.jpg', true), textura('cartas/dorso.webp')]);

  // Paño: la luz ya viene calculada en Blender; encima va una capa que solo recibe sombras.
  const pano = new T.Mesh(new T.PlaneGeometry(52, 52), new T.MeshBasicMaterial({ map: tPano })); pano.position.y = 1; S.add(pano);
  const sombra = new T.Mesh(new T.PlaneGeometry(52, 52), new T.ShadowMaterial({ color: '#0b0003', opacity: .62 })); sombra.position.set(0, 1, .01); sombra.receiveShadow = true; S.add(sombra);
  tRef.mapping = T.EquirectangularReflectionMapping; const pm = new T.PMREMGenerator(R); S.environment = pm.fromEquirectangular(tRef).texture; pm.dispose(); tRef.dispose();
  S.add(new T.HemisphereLight('#fff4ee', '#7a2036', 1.75));
  const foco = new T.SpotLight('#fff0e2', 1.9, 0, .5, .8, 0); foco.position.set(-9, 6, 40); foco.castShadow = true; foco.shadow.mapSize.set(1024, 1024); foco.shadow.camera.near = 20; foco.shadow.camera.far = 60; foco.shadow.radius = 5; foco.shadow.bias = -.0006; S.add(foco, foco.target);

  const mat = o => new T.MeshStandardMaterial({ roughness: .46, envMapIntensity: .55, ...o });
  const mCara = mat({ color: '#fffdfb' }), mDorso = mat({ map: tDorso }), mCanto = mat({ color: '#efe3dc', roughness: .8 });
  const partes = n => { const l = []; glb.scene.getObjectByName(n).traverse(o => o.isMesh && l.push([o.geometry, o.material.name])); return l; };
  const elegirMat = (n, cara) => n === 'cara' ? cara : n === 'dorso' ? mDorso : mCanto;

  const mazo = partes('carta').map(([g, n]) => { const m = new T.InstancedMesh(g, elegirMat(n, mCara), N); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; S.add(m); return m; });
  function cartaSuelta() {
    const g = new T.Group(), cara = mat({ color: '#fff', emissive: '#fff', emissiveIntensity: .42 });
    for (const [geo, n] of partes('carta_curva')) { const m = new T.Mesh(geo, elegirMat(n, cara)); m.castShadow = true; g.add(m); }
    g.visible = false; S.add(g);
    return { g, cara, de: null, a: null };
  }
  const arriba = cartaSuelta(), abajo = cartaSuelta(), pedida = cartaSuelta(), sueltas = [arriba, abajo, pedida];
  const caras = new Map();
  async function poner(s, c) {
    s.pide = c;
    if (!caras.has(c)) caras.set(c, textura(`cartas/${c}.webp`));
    const t = await caras.get(c).catch(() => null);
    if (s.pide === c) { s.cara.map = s.cara.emissiveMap = t; s.cara.needsUpdate = true; pedirCuadro(); }
  }

  // ---------- Movimiento ----------
  const quieto = matchMedia('(prefers-reduced-motion:reduce)');
  const V = { fan: 1, abre: 0, corte: 0, giro: 0, lado: 0, marca: 0 }; let k = 0, marcada = -1, anim = [], reloj = 0;
  function llevar(obj, clave, a, dur, espera = 0, curva = suave, fin = null) {
    anim = anim.filter(x => x.obj !== obj || x.clave !== clave);
    anim.push({ obj, clave, de: obj[clave], a, ini: performance.now() + espera, dur: quieto.matches ? 1 : dur, curva, fin }); pedirCuadro();
  }
  const cancelar = () => { anim = []; };
  const azar = Array.from({ length: N }, (_, i) => [Math.sin(i * 12.9) * .05, Math.sin(i * 78.2) * .05, Math.sin(i * 37.7) * .008]);
  const M4 = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), Eu = new T.Euler(), UNO = new T.Vector3(1, 1, 1);
  function poseMazo(i) {
    const [ax, ay, ar] = azar[i], nA = k, nB = N - k, deA = i < k;
    let x = ax, y = ay + 1.6, z = .04 + (N - 1 - i) * ESP, rz = ar + .06;
    if (deA) { x -= .7 * V.abre; z += 1.5 * V.abre; rz += .16 * V.abre; }
    if (V.corte > 0) {
      const p1 = tramo(V.corte, 0, .42), p2 = tramo(V.corte, .36, .8), p3 = tramo(V.corte, .78, 1), LEJOS = 9.6;
      if (deA) { y += LEJOS * p1 - LEJOS * p3; z += -nB * ESP * p1 + Math.sin(p1 * Math.PI) * 2; }
      else { y += LEJOS * p2 - LEJOS * p3; z += nA * ESP * p2 + Math.sin(p2 * Math.PI) * 3; }
    }
    x += 4.3 * V.lado; if (i === marcada) x += 2.1 * V.marca;
    if (V.fan > 0) {
      const f = V.fan, t = (i / (N - 1) - .5) * 1.3, r = 13.6;
      x += (r * Math.sin(t) - x) * f; y += (-9.4 + r * Math.cos(t) - y) * f; z += (.05 + i * .017 - z) * f; rz += (-t - rz) * f;
    }
    return { x, y, z, rz };
  }
  // Pose de una carta que está adentro del mazo, en la posición i, dorso arriba.
  const enMazo = i => { const p = poseMazo(i); return { p: new T.Vector3(p.x, p.y, p.z), q: new T.Quaternion().setFromEuler(new T.Euler(0, Math.PI, p.rz)) }; };
  const deFrente = (x, y, z, rz = 0, ry = 0) => ({ p: new T.Vector3(x, y, z), q: new T.Quaternion().setFromEuler(new T.Euler(.82, ry, rz, 'ZXY')) });
  function volar(s, de, a, dur, espera = 0, alLlegar) { s.de = de; s.a = a; s.t = 0; s.arco = 2.2; s.g.visible = false; s.desde = performance.now() + espera; llevar(s, 't', 1, dur, espera, sale, alLlegar); }
  function guardarEnMazo(s, i, dur) { if (!s.g.visible) return; volar(s, { p: s.g.position.clone(), q: s.g.quaternion.clone() }, enMazo(i), dur, 0, () => ocultar(s)); }
  function ocultar(s) { s.g.visible = false; s.de = null; anim = anim.filter(x => x.obj !== s); }

  let pendiente = false, activa = true, ancho = 0, alto = 0;
  function pedirCuadro() { if (!pendiente && activa) { pendiente = true; requestAnimationFrame(cuadro); } }
  function cuadro() {
    pendiente = false; if (!activa) return; const ahora = performance.now();
    for (const x of anim) { const t = Math.min(1, Math.max(0, (ahora - x.ini) / x.dur)); if (ahora >= x.ini) x.obj[x.clave] = x.de + (x.a - x.de) * x.curva(t); x.listo = t >= 1; }
    const listas = anim.filter(x => x.listo); anim = anim.filter(x => !x.listo);
    for (const s of sueltas) if (s.de && ahora >= s.desde) {
      s.g.visible = true; s.g.position.lerpVectors(s.de.p, s.a.p, s.t); s.g.position.z += Math.sin(s.t * Math.PI) * s.arco; s.g.quaternion.slerpQuaternions(s.de.q, s.a.q, s.t);
    }
    for (const x of listas) x.fin?.();
    for (let i = 0; i < N; i++) { const p = poseMazo(i); M4.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(Eu.set(0, Math.PI, p.rz)), UNO); for (const m of mazo) m.setMatrixAt(i, M4); }
    for (const m of mazo) m.instanceMatrix.needsUpdate = true;
    const d = Math.max(26.6 / (2 * Math.tan(C.fov * Math.PI / 360) * C.aspect), 31), el = .82, g = V.giro;
    C.position.set(Math.sin(g) * d * Math.sin(el), -Math.cos(g) * d * Math.sin(el) - .4, d * Math.cos(el) + 1); C.lookAt(0, -.3, 1.7);
    R.render(S, C);
    if (anim.length) pedirCuadro();
  }
  function medir() {
    const r = caja.getBoundingClientRect(); if (!r.width || !r.height || (r.width === ancho && r.height === alto)) return;
    ancho = r.width; alto = r.height; R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.setSize(ancho, alto, false); C.aspect = ancho / alto; C.updateProjectionMatrix(); pedirCuadro();
  }
  const mide = new ResizeObserver(medir); mide.observe(caja);

  // ---------- Estados ----------
  let clave = '';
  /* e: { arriba, abajo, mover, carta, lugar, numero, corto } — null en lo que no se sabe todavía */
  function mostrar(e) {
    const nueva = JSON.stringify(e); if (nueva === clave) return; const previa = clave ? JSON.parse(clave) : {}; clave = nueva;
    if (e.corto) { // se completa el corte y la carta elegida sale desde su posición
      const i = k || 26; cancelar(); V.fan = 0; k = i; marcada = -1;
      guardarEnMazo(arriba, i, 260); guardarEnMazo(abajo, i - 1, 260); ocultar(pedida);
      llevar(V, 'abre', 0, 260);
      if (previa.mover !== 0) llevar(V, 'corte', 1, 1150, 200, suave, () => { V.corte = 0; k = 0; }); // desde acá el orden de las cartas ya es el nuevo
      const fin = previa.mover === 0 ? 300 : 1400; llevar(V, 'lado', 1, 420, fin);
      poner(pedida, e.carta); const n = e.numero - 1; V.marca = 0; setTimeout(() => { if (clave === nueva) { marcada = n; llevar(V, 'marca', 1, 380); } }, fin + 380); const z = .04 + (N - 1 - n) * ESP;
      volar(pedida, { p: new T.Vector3(0, 1.6, z), q: new T.Quaternion().setFromEuler(new T.Euler(0, Math.PI, .06)) }, deFrente(-4.7, -1.9, 4.6, 0, .06), 620, fin);
      return;
    }
    cancelar(); V.corte = 0; V.lado = V.marca = 0; marcada = -1;
    if (e.arriba) { // hay resultado: el mazo se cierra y se abre justo en el corte
      const conocido = e.mover !== null; k = conocido ? e.mover : 0; V.abre = 0; ocultar(pedida);
      const espera = V.fan > 0 ? 300 : 60; llevar(V, 'fan', 0, 330);
      if (k) llevar(V, 'abre', 1, 420, espera);
      poner(arriba, e.arriba); poner(abajo, e.abajo);
      const f = V.fan; V.fan = 0; const dA = enMazo(k % N), dB = enMazo((k + N - 1) % N); V.fan = f;
      volar(arriba, dA, deFrente(-8.15, -1.7, 4.4, 0, .1), 560, espera + 120); volar(abajo, dB, deFrente(8.15, -1.7, 4.4, 0, -.1), 560, espera + 200);
      return;
    }
    ocultar(arriba); ocultar(abajo);
    k = 0; V.abre = 0; llevar(V, 'fan', 1, 520);
    if (e.carta) { poner(pedida, e.carta); const f = V.fan; V.fan = 1; const d = enMazo(e.lugar); V.fan = f; volar(pedida, d, deFrente(0, -4.2, 4.6), 480, V.fan < 1 ? 380 : 0); }
    else { ocultar(pedida); }
  }

  // Arrastrar gira la mesa un poco y vuelve; tocar repite la carta.
  let ini = null;
  caja.addEventListener('pointerdown', e => { ini = { x: e.clientX, y: e.clientY, m: 0 }; });
  caja.addEventListener('pointermove', e => { if (!ini) return; const dx = e.clientX - ini.x; ini.m = Math.max(ini.m, Math.hypot(dx, e.clientY - ini.y)); if (ini.m > 8) { anim = anim.filter(x => x.clave !== 'giro'); V.giro = Math.max(-.6, Math.min(.6, -dx / 260)); pedirCuadro(); } });
  const suelta = e => { if (!ini) return; const m = ini.m; ini = null; if (m > 8) llevar(V, 'giro', 0, 600, 0, sale); else if (e.type === 'pointerup') alTocar(); };
  caja.addEventListener('pointerup', suelta); caja.addEventListener('pointercancel', suelta); caja.addEventListener('pointerleave', suelta);
  lienzo.addEventListener('webglcontextlost', e => { e.preventDefault(); destruir(); alFallar(); });
  function destruir() { activa = false; mide.disconnect(); lienzo.remove(); R.dispose(); }

  caja.append(lienzo); medir(); await R.compileAsync(S, C);
  return { mostrar, medir, destruir, pausar(si) { activa = !si; if (!si) { medir(); pedirCuadro(); } }, estado: () => ({ ...V, k, marcada, moviendo: anim.length, sueltas: sueltas.map(x => x.g.visible) }) };
}
