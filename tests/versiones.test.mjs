import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aniosDeVersion, caja, combustible, cruzarLinea, nombrarVersion, pisoHibrido, rangoAnios, traccion } from '../scripts/cruzar-versiones.mjs';
import { mediana, relaciones } from '../scripts/calibrar-mercado.mjs';
import { agruparPorMotor, aniosDe, datosTecnicos, versionesDe } from '../js/catalogo.js';
import { analizarOferta, calcularMercado, validarFormulario } from '../js/calc.js';

const leer = (n) => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const config = leer('config');

describe('leer el nombre oficial', () => {
  test('caja y tracción', () => {
    assert.equal(caja('TOURING 2.0 AT'), 'automática');
    assert.equal(caja('XEI CVT'), 'automática');
    assert.equal(caja('DYNAMIQUE MT 2000CC'), 'manual');
    assert.equal(caja('TOURING'), null);
    assert.equal(traccion('XDRIVE 20D'), '4x4');
    assert.equal(traccion('DYNAMIQUE 4X2'), '4x2');
    assert.equal(traccion('LS'), null);
  });
  test('combustible: por nombre, por tabla y sin confirmar cuando el motor existió con los dos', () => {
    assert.equal(combustible('Toyota|Hilux', 'DOBLE CABINA', 2755, 'camionetas'), 'diésel');
    assert.equal(combustible('Mazda|3', 'TOURING', 1998, 'hib'), 'híbrido');
    assert.equal(combustible('Volkswagen|Golf', 'TDI', 1968, 'autos'), 'diésel');
    assert.equal(combustible('Nissan|Frontier', 'S', 2488, 'doble'), 'sin confirmar');
    assert.equal(combustible('Mazda|3', 'TOURING', 1998, 'autos'), 'gasolina');
  });
  test('nombre: comercial, litros, tracción y caja', () => {
    assert.equal(nombrarVersion('GRAND TOURING AT 4X4', 2488, 'carros'), 'Grand Touring 2.5 4x4 AT');
    assert.equal(nombrarVersion('', 199, 'motos'), 'Estándar');
  });
});

describe('años en que llegó cada versión', () => {
  test('descarta años sueltos y lejanos', () => {
    assert.deepEqual(rangoAnios(new Map([[2007, 1], [2015, 30], [2016, 50], [2018, 40]])), { desde: 2015, hasta: 2018, total: 121 });
    assert.equal(rangoAnios(new Map()), null);
  });
  test('usa las matrículas de esa versión, y si no las del motor', () => {
    const m = (nombre, anio, n) => ({ palabras: new Set(nombre.split(' ')), cc: 1998, anio, n });
    const registros = [m('TOURING', 2015, 20), m('TOURING', 2016, 20), m('PRIME', 2018, 20), m('PRIME', 2019, 20)];
    assert.deepEqual(aniosDeVersion(['PRIME'], 2000, registros), { desde: 2018, hasta: 2019, vistas: 40, precision: 'version' });
    assert.deepEqual(aniosDeVersion(['SPORT'], 2000, registros), { desde: 2015, hasta: 2019, vistas: 0, precision: 'motor' });
    assert.equal(aniosDeVersion(['PRIME'], 1600, registros), null);
  });
  test('un híbrido no sale antes de existir ni presume matrículas del de gasolina', () => {
    assert.equal(pisoHibrido('Jeep|Wrangler', '4XE'), 2021);
    assert.equal(pisoHibrido('Toyota|Yaris', 'XS'), 2019);
    const v = Object.fromEntries([2015, 2019, 2020, 2021].map((a) => [a, 50e6]));
    const { lista: [r] } = cruzarLinea({ modo: 'carros', marca: 'Mazda', linea: '3', tipo: 'sedán', oficial: '3' },
      [{ linea: '3 TOURING', cc: 1998, t: 'hib', v }],
      [2015, 2019, 2020, 2021].map((anio) => ({ nombre: '3 TOURING', cc: 1998, anio, n: 50 })));
    assert.deepEqual([Object.keys(r.valores), r.vistas, r.precision], [['2020', '2021'], 0, 'estimado']);
  });
  test('en los datos entregados ningún híbrido es anterior a 2013', () => {
    for (const r of leer('carros').filter((x) => x.combustible === 'híbrido')) assert.ok(Object.keys(r.valores_cop)[0] >= 2013, r.id);
  });
});

describe('versiones en la ficha', () => {
  const ref = (version, cc, valores_cop, extra) => ({ marca: 'Mazda', linea: '3', version, cilindraje_cc: cc, combustible: 'gasolina', valores_cop, ...extra });
  const refs = [
    ref('Touring 2.0 AT', 1998, { 2018: 40e6, 2019: 45e6 }, { caja: 'automática' }),
    ref('Prime 1.6 MT', 1598, { 2015: 25e6 }, { caja: 'manual' }),
    ref('Sport 2.0', 1999, { 2019: 44e6 }, { combustible: 'sin confirmar' }),
  ];
  const de = (f) => versionesDe(refs, { marca: 'Mazda', linea: '3', ...f }).map((r) => r.version);
  test('filtra por año y por palabras, sin tildes', () => {
    assert.equal(de({}).length, 3);
    assert.deepEqual(de({ anio: 2019 }), ['Touring 2.0 AT', 'Sport 2.0']);
    assert.deepEqual(de({ texto: 'automatica' }), ['Touring 2.0 AT']);
    assert.deepEqual(de({ anio: 2015, texto: 'touring' }), []);
  });
  test('años de la línea, del más nuevo al más viejo', () => assert.deepEqual(aniosDe(refs), [2019, 2018, 2015]));
  test('agrupa por motor y combustible', () => {
    assert.deepEqual(agruparPorMotor(refs, 'carros').map((g) => [g.nombre, g.lista.length]), [['2,0 L, gasolina', 1], ['1,6 L, gasolina', 1], ['2,0 L, combustible sin confirmar', 1]]);
    assert.deepEqual(agruparPorMotor([ref('X', 199, {})], 'motos')[0].nombre, '199 cc, gasolina');
  });
  test('datos técnicos', () => assert.deepEqual(datosTecnicos(refs[0], 'carros'), ['2,0 L', 'gasolina', 'automática']));
});

describe('del avalúo al precio de mercado', () => {
  test('orden: anuncios, ejemplo tal cual, avalúo por factor', () => {
    assert.deepEqual(calcularMercado({ avaluo: 40e6, factor: 1.25 }), { valor: 50e6, origen: 'avaluo', factor: 1.25 });
    assert.deepEqual(calcularMercado({ avaluo: 40e6, anuncios: 60e6, factor: 1.25 }), { valor: 60e6, origen: 'anuncios', factor: null });
    assert.deepEqual(calcularMercado({ avaluo: 5e6, esEjemplo: true, factor: 1.34 }), { valor: 5e6, origen: 'ejemplo', factor: null });
    assert.equal(calcularMercado({ avaluo: null, factor: 1.25 }).valor, null);
  });
  const referencia = { id: 'x', marca: 'A', linea: 'B', version: 'C', tipo: 'sedán', cilindraje_cc: 1600, combustible: 'gasolina', valores_cop: { 2020: 40e6 }, es_ejemplo: false };
  const papeles = { soat: 'si', revision: 'si', impuestos: 'no', traspaso: 'si', multas: 'no', prenda: 'no' };
  const analizar = (c) => analizarOferta({ modo: 'carros', referencia, config, anioActual: 2026, entrada: { anio: 2020, km: 90000, color: 'Blanco', precio: 50e6, papeles, ...c } });
  test('el veredicto usa el mercado, y el impuesto sigue usando el avalúo', () => {
    const r = analizar();
    assert.equal(r.valorAjustado, 40e6 * config.factor_avaluo_mercado.valor.carros);
    assert.equal(r.veredicto.codigo, 'justo');
    assert.equal(r.costos.impuestos, analizar({ anuncios: 60e6 }).costos.impuestos);
  });
  test('con anuncios hay veredicto aunque falte el avalúo de ese año', () => {
    assert.equal(analizar({ anio: 2010 }).veredicto, null);
    const r = analizar({ anio: 2010, km: 240000, anuncios: 50e6 });
    assert.deepEqual([r.valorAjustado, r.veredicto.codigo, r.costos.impuestos], [50e6, 'justo', null]);
  });
  test('valida el precio de los anuncios', () => {
    const f = { id: 'x', anio: 2020, km: 1000, precio: null };
    const limites = config.limites_formulario.valor;
    assert.deepEqual(validarFormulario({ ...f, anuncios: null }, limites, 2026), {});
    assert.ok(validarFormulario({ ...f, anuncios: 45000 }, limites, 2026).anuncios);
  });
  test('la calibración usa medianas y no acepta versiones sin avalúo', () => {
    assert.equal(mediana([3, 1, 2]), 2);
    assert.equal(mediana([4, 1, 2, 3]), 2.5);
    assert.equal(relaciones([{ ids: ['x'], anio: 2020, precio: 50e6 }], [referencia], () => 0)[0].relacion, 1.25);
    assert.throws(() => relaciones([{ ids: ['x'], anio: 1999, precio: 1 }], [referencia], () => 0), /Sin avalúo/);
  });
  test('la muestra solo usa versiones que existen', () => {
    const m = leer('muestra_mercado');
    for (const modo of ['carros', 'motos']) {
      const ids = new Set(leer(modo).map((r) => r.id));
      for (const a of m[modo]) for (const id of a.ids) assert.ok(ids.has(id), id);
    }
  });
});

test('ninguna línea repite una versión que quien compra no pueda distinguir', () => {
  for (const modo of ['carros', 'motos']) {
    const vistas = new Set();
    for (const r of leer(modo)) {
      const clave = [r.marca, r.linea, r.version, r.combustible, r.caja, r.traccion, (r.cilindraje_cc / 1000).toFixed(1)].join('|');
      assert.ok(!vistas.has(clave), clave);
      vistas.add(clave);
    }
  }
});
