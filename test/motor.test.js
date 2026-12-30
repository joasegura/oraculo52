// Correr con: node test/motor.test.js
const assert = require('assert'), M = require('../motor.js');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

for (const { nombre, orden } of M.ORDENES) {
  ok(M.esOrdenValido(orden), nombre);
  for (const carta of M.TODAS) for (let num = 1; num <= 52; num++) {
    const r = M.calcular(orden, carta, num), mazo = M.mazoDesde(orden, r.arriba);
    ok(mazo[num - 1] === carta && mazo[51] === r.abajo, `${nombre} ${carta} ${num}`);
  }
}
// Cantidad de cartas a mover, simulando el corte físico desde cualquier fondo.
const o = M.ORDENES[2].orden;
for (const fondo of M.TODAS) for (const carta of ['AP', '7C', 'QD', '10T']) for (let num = 1; num <= 52; num++) {
  const i = o.indexOf(fondo), antes = [...o.slice(i + 1), ...o.slice(0, i + 1)];
  const { mover } = M.calcular(o, carta, num, fondo);
  const despues = [...antes.slice(mover), ...antes.slice(0, mover)];
  ok(mover >= 0 && mover < 52 && despues[num - 1] === carta, `${fondo} ${carta} ${num}`);
}
for (const x of [0, 53, 1.5, NaN]) { assert.throws(() => M.calcular(o, 'AP', x)); n++; }

const voz = {
  'Siete de corazones al veintitrés': ['7C', 23], 'Reina de diamantes al cuarenta y dos': ['QD', 42], 'As de picas al quince': ['AP', 15],
  '7 de corazones al 23': ['7C', 23], 'haz de picas al 15': ['AP', 15], 'la jota de trébol a la 1': ['JT', 1], 'al 52 el diez de tréboles': ['10T', 52],
  'diez de diamantes al diez': ['10D', 10], 'rey de corazones al treinta y uno': ['KC', 31], 'dos de picas al dos': ['2P', 2], 'Q de ♦️ al 9': ['QD', 9],
  'cinco de tréboles al cincuenta y dos': ['5T', 52], '10♠ al 7': ['10P', 7], 'veintidós, tres de picas': ['3P', 22],
};
for (const [t, [c, num]] of Object.entries(voz)) { const r = M.interpretar(t); ok(r.ok && r.carta === c && r.numero === num, `${t} -> ${JSON.stringify(r)}`); }
for (const t of ['', 'siete de corazones', 'siete al veinte', 'siete de corazones al sesenta', '7 de corazones al 53', '7 de corazones al 20 al 21', 'catorce de picas al 3', 'hola qué tal'])
  ok(!M.interpretar(t).ok, 'debería rechazar: ' + t);
// Las 2704 combinaciones escritas como las dice una persona.
const U = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'], B = ['diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const dicho = k => k < 10 ? U[k] : k < 30 ? B[k - 10] : ({ 3: 'treinta', 4: 'cuarenta', 5: 'cincuenta' })[Math.floor(k / 10)] + (k % 10 ? ' y ' + U[k % 10] : '');
for (const c of M.TODAS) for (let k = 1; k <= 52; k++) { const r = M.interpretar(`${M.nombre(c)} al ${dicho(k)}`); ok(r.carta === c && r.numero === k, `${c} ${k}`); }

ok(new Set(M.TODAS.map(c => M.vibracion(c).join())).size === 52, 'vibraciones distintas');
ok(M.leerOrden(o.join(', ')).ok && !M.leerOrden(o.slice(1).join(' ')).ok, 'lectura de orden');
console.log(`${n} comprobaciones correctas`);
