/* Motor de Oráculo 52: cálculo del corte, órdenes de mazo, intérprete de voz y código de vibración.
   No toca la pantalla ni la red. Se prueba con: node test/motor.test.js
   Convención: mazo cara abajo, posición 1 = carta de arriba, posición 52 = carta de abajo. */
const Motor = (() => {
  const VALORES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const PALOS = ['P', 'C', 'T', 'D'];
  const NOMBRE_VALOR = { A: 'As', 2: 'Dos', 3: 'Tres', 4: 'Cuatro', 5: 'Cinco', 6: 'Seis', 7: 'Siete', 8: 'Ocho', 9: 'Nueve', 10: 'Diez', J: 'Jota', Q: 'Reina', K: 'Rey' };
  const NOMBRE_PALO = { P: 'picas', C: 'corazones', T: 'tréboles', D: 'diamantes' };
  const TODAS = PALOS.flatMap(p => VALORES.map(v => v + p));

  const valor = c => c.slice(0, -1);
  const palo = c => c.slice(-1);
  const nombre = c => `${NOMBRE_VALOR[valor(c)]} de ${NOMBRE_PALO[palo(c)]}`;
  const mod52 = n => ((n % 52) + 52) % 52;

  function esOrdenValido(orden) {
    return Array.isArray(orden) && orden.length === 52 && new Set(orden).size === 52 && orden.every(c => TODAS.includes(c));
  }

  /* Devuelve qué carta queda arriba y abajo para que `carta` esté en la posición `numero`.
     `fondoActual` es opcional: con ese dato también dice cuántas cartas mover. */
  function calcular(orden, carta, numero, fondoActual = null) {
    if (!esOrdenValido(orden)) throw new Error('El orden no tiene las 52 cartas');
    if (!Number.isInteger(numero) || numero < 1 || numero > 52) throw new Error('El número va de 1 a 52');
    const i = orden.indexOf(carta);
    if (i < 0) throw new Error('Carta desconocida');
    const iArriba = mod52(i - (numero - 1));
    const iAbajo = mod52(iArriba - 1);
    const r = { arriba: orden[iArriba], abajo: orden[iAbajo], mover: null };
    if (fondoActual) {
      const f = orden.indexOf(fondoActual);
      if (f < 0) throw new Error('Carta de abajo desconocida');
      r.mover = mod52(iAbajo - f); // de arriba hacia abajo, en un solo paquete
    }
    return r;
  }

  /* Mazo real después del corte, de arriba hacia abajo. */
  function mazoDesde(orden, arriba) {
    const i = orden.indexOf(arriba);
    return [...orden.slice(i), ...orden.slice(0, i)];
  }

  // ---------- Órdenes incluidos ----------
  function rotatorio(valores) { // palos en ciclo tréboles, corazones, picas, diamantes
    const ciclo = ['T', 'C', 'P', 'D'];
    return Array.from({ length: 52 }, (_, i) => valores[i % 13] + ciclo[i % 4]);
  }
  const leer = s => s.trim().split(/\s+/);
  const ORDENES = [
    { id: 'stebbins', nombre: 'Si Stebbins', orden: rotatorio(Array.from({ length: 13 }, (_, i) => VALORES[(i * 3) % 13])) },
    { id: 'ochoreyes', nombre: 'Ocho reyes', orden: rotatorio(['8', 'K', '3', '10', '2', '7', '9', '5', 'Q', '4', 'A', '6', 'J']) },
    { id: 'mnemonica', nombre: 'Mnemónica (Tamariz)', orden: leer('4T 2C 7D 3T 4C 6D AP 5C 9P 2P QC 3D QT 8C 6P 5P 9C KT 2D JC 3P 8P 6C 10T 5D KD 2T 3C 8D 5T KP JD 8T 10P KC JT 7P 10C AD 4P 7C 4D AT 9T JP QD 7T QP 10D 6T AC 9D') },
    { id: 'aronson', nombre: 'Aronson', orden: leer('JP KT 5T 2C 9P AP 3C 6T 8D AT 10P 5C 2D KD 7D 8T 3P AD 7P 5P QD AC 8P 3D 7C QC 5D 7T 4C KC 4D 10D JT JC 10T JD 4P 10C 6C 3T 2P 9C KP 6P 4T 8C 9T QP 6D QT 2T 9D') },
  ];

  /* Lee una lista pegada: "4T 2C 7D", "4♣, 2♥" o una carta por línea. P picas, C corazones, T tréboles, D diamantes. */
  function leerOrden(texto) {
    const t = texto.toUpperCase().replace(/[\uFE0E\uFE0F]/g, '').replace(/[♠♤]/g, 'P').replace(/[♥♡]/g, 'C').replace(/[♣♧]/g, 'T').replace(/[♦♢]/g, 'D');
    const orden = (t.match(/[A-Z0-9]+/g) || []);
    const malas = orden.filter(c => !TODAS.includes(c));
    const repetidas = [...new Set(orden.filter((c, i) => TODAS.includes(c) && orden.indexOf(c) !== i))];
    const faltan = TODAS.filter(c => !orden.includes(c));
    return { orden, malas, repetidas, faltan, ok: esOrdenValido(orden) };
  }

  // ---------- Voz ----------
  const UNIDADES = { un: 1, uno: 1, una: 1, primero: 1, primera: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9 };
  const NUMEROS = { ...UNIDADES, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50 };
  const VALOR_VOZ = { as: 'A', has: 'A', haz: 'A', az: 'A', a: 'A', ace: 'A', jota: 'J', j: 'J', jack: 'J', reina: 'Q', dama: 'Q', q: 'Q', cu: 'Q', rey: 'K', k: 'K', ka: 'K' };
  const PALO_VOZ = { pica: 'P', picas: 'P', pique: 'P', piques: 'P', '♠': 'P', corazon: 'C', corazones: 'C', '♥': 'C', trebol: 'T', treboles: 'T', '♣': 'T', diamante: 'D', diamantes: 'D', '♦': 'D' };

  function interpretar(texto) {
    const t = texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\uFE0E\uFE0F]/g, '')
      .replace(/([♠♥♣♦])/g, ' $1 ').replace(/[^a-z0-9♠♥♣♦]+/g, ' ').trim();
    const w = t ? t.split(' ') : [];
    const ip = w.findIndex(x => x in PALO_VOZ);
    const r = { palo: ip >= 0 ? PALO_VOZ[w[ip]] : null, valor: null, numero: null };
    const usados = new Set();
    if (ip >= 0) {
      let j = ip - 1;
      while (j >= 0 && ['de', 'del', 'e'].includes(w[j])) j--;
      if (j >= 0) {
        const x = w[j], n = /^\d+$/.test(x) ? +x : NUMEROS[x];
        if (x in VALOR_VOZ) r.valor = VALOR_VOZ[x];
        else if (n >= 1 && n <= 13) r.valor = VALORES[n - 1];
        if (r.valor) for (let k = j; k <= ip; k++) usados.add(k);
      }
    }
    const hallados = [];
    for (let i = 0; i < w.length; i++) {
      if (usados.has(i)) continue;
      if (/^\d+$/.test(w[i])) { hallados.push(+w[i]); continue; }
      let n = NUMEROS[w[i]];
      if (n === undefined) continue;
      if (n >= 20 && n % 10 === 0 && w[i + 1] === 'y' && UNIDADES[w[i + 2]]) { n += UNIDADES[w[i + 2]]; i += 2; }
      hallados.push(n);
    }
    // Dos números distintos sin aclarar es ambiguo: mejor pedir de nuevo que adivinar.
    const unicos = [...new Set(hallados)];
    if (unicos.length === 1 && unicos[0] >= 1 && unicos[0] <= 52) r.numero = unicos[0];
    r.carta = r.valor && r.palo ? r.valor + r.palo : null;
    r.ok = !!(r.carta && r.numero);
    return r;
  }

  // ---------- Vibración ----------
  /* Palo: 1 a 4 toques cortos (picas, corazones, tréboles, diamantes). Pausa.
     Valor: cada toque largo vale 5 y cada corto vale 1 (As 1, J 11, Q 12, K 13). */
  function pulsos(carta) {
    const v = VALORES.indexOf(valor(carta)) + 1;
    return { palo: PALOS.indexOf(palo(carta)) + 1, largos: Math.floor(v / 5), cortos: v % 5 };
  }
  function vibracion(carta) {
    const { palo: p, largos, cortos } = pulsos(carta), CORTO = 110, LARGO = 420, HUECO = 190, PAUSA = 800;
    const out = [];
    const grupo = d => d.forEach((x, i) => { if (i) out.push(HUECO); out.push(x); });
    grupo(Array(p).fill(CORTO));
    out.push(PAUSA);
    grupo([...Array(largos).fill(LARGO), ...Array(cortos).fill(CORTO)]);
    return out;
  }

  return { VALORES, PALOS, NOMBRE_VALOR, NOMBRE_PALO, TODAS, ORDENES, valor, palo, nombre, esOrdenValido, calcular, mazoDesde, leerOrden, interpretar, pulsos, vibracion };
})();
if (typeof module !== 'undefined') module.exports = Motor;
