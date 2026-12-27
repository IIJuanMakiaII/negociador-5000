import { MOTOS_SIN_AVALUO } from '../scripts/lineas.mjs';
import { tituloVeredicto } from '../js/format.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aniosDeVersion, caja, combustible, cruzarLinea, nombrarVersion, pisoHibrido, rangoAnios, traccion } from '../scripts/cruzar-versiones.mjs';
import { calibrar, factores, mediana, relaciones } from '../scripts/calibrar-mercado.mjs';
import { ajusteMoto, aplicar, sinInversiones, valoresPorAnio } from '../scripts/precios-anuncios.mjs';
import { construirInforme } from '../js/format.js';
import { agruparPorMotor, aniosDe, datosTecnicos, versionesDe } from '../js/catalogo.js';
import { conMercado, factorDe, preciosDe, sinRetrocesos, validarFactores } from '../js/mercado.js';
import { analizarOferta, calcularMercado, validarFormulario } from '../js/calc.js';

const leer = (n) => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const config = leer('config');
// Recorrido fijo para que las cuentas hechas a mano no cambien cuando se recalcula con anuncios nuevos.
const configFija = { ...config, km_esperados_por_anio_carro: { ...config.km_esperados_por_anio_carro, valor: 15000 }, km_esperados_por_anio_moto: { ...config.km_esperados_por_anio_moto, valor: 12000 } };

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
    assert.deepEqual(calcularMercado({ avaluo: 5e6, deAnuncios: true, factor: 1.34 }), { valor: 5e6, origen: 'muestra', factor: null });
    assert.equal(calcularMercado({ avaluo: null, factor: 1.25 }).valor, null);
  });
  const referencia = { id: 'x', marca: 'A', linea: 'B', version: 'C', tipo: 'sedán', cilindraje_cc: 1600, combustible: 'gasolina', valores_cop: { 2020: 40e6 }, es_ejemplo: false };
  const papeles = { soat: 'si', revision: 'si', impuestos: 'no', traspaso: 'si', multas: 'no', prenda: 'no' };
  const analizar = (c, otra) => analizarOferta({ modo: 'carros', referencia, ...otra, config: configFija, anioActual: 2026, entrada: { anio: 2020, km: 90000, color: 'Blanco', precio: 50e6, papeles, ...c } });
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
  test('Mazda MX-5 2011: el precio queda dentro de lo que piden en los anuncios', () => {
    const mx5 = conMercado(leer('carros'), { general: config.factor_avaluo_mercado.valor.carros, propios: leer('factores_mercado').carros, redondeo: 10000 }).filter((r) => r.linea === 'MX-5');
    assert.equal(mx5.length, 3);
    for (const r of mx5) assert.ok(r.precios_cop[2011] > 70e6 && r.precios_cop[2011] < 98e6, `${r.id}: ${r.precios_cop[2011]}`);
  });
  test('sin anuncios de la línea el veredicto es provisional; con anuncios, no', () => {
    const r = analizar();
    assert.match(tituloVeredicto(r, referencia), /^Provisional: /);
    assert.doesNotMatch(tituloVeredicto(r, { ...referencia, factor_anuncios: 3 }), /Provisional/);
    assert.match(tituloVeredicto(r, { ...referencia, factor_anuncios: 3, dudosa: true }), /^Provisional: /);
    assert.doesNotMatch(tituloVeredicto(analizar({ anuncios: 60e6 }), referencia), /Provisional/);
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
  test('precios por anuncios: mediana del año al kilometraje esperado, sin que lo viejo valga más', () => {
    const ajuste = ({ km }) => (km > 50000 ? -0.1 : 0);
    assert.deepEqual(valoresPorAnio([
      { anio: 2020, precio: 4500000, km: 60000 }, { anio: 2020, precio: 6000000, km: 10000 }, { anio: 2020, precio: 5200000, km: null },
    ], ajuste, 10000), { 2020: 5200000 });
    // 2021 (2 anuncios a 6) y 2022 (1 a 3) se juntan en 5; 2020 no cambia
    assert.deepEqual(sinInversiones([{ anio: 2022, valor: 3, n: 1 }, { anio: 2020, valor: 4, n: 1 }, { anio: 2021, valor: 6, n: 2 }]),
      [{ anio: 2020, valor: 4 }, { anio: 2021, valor: 5 }, { anio: 2022, valor: 5 }]);
  });
  test('motos.json coincide con la muestra de anuncios, y ninguna moto exenta queda sin ella', () => {
    const { motos_125: muestra } = leer('muestra_mercado');
    const motos = leer('motos');
    assert.deepEqual(aplicar(motos, muestra, ajusteMoto(config, muestra.fecha), config.redondeo_cop.valor), motos);
    const deAnuncios = motos.filter((r) => r.base_valor === 'anuncios');
    const lineas = new Set(MOTOS_SIN_AVALUO.map(([marca, linea]) => `${marca}|${linea}`));
    const [ingeridas, muestreadas] = [true, false].map((x) => deAnuncios.filter((r) => lineas.has(`${r.marca}|${r.linea}`) === x));
    assert.equal(muestreadas.length, 20);
    assert.equal(muestreadas.reduce((n, r) => n + r.anuncios, 0), muestra.anuncios.length);
    assert.equal(ingeridas.length, lineas.size);
    assert.ok(ingeridas.every((r) => r.anuncios >= 5));
    assert.ok(deAnuncios.every((r) => r.cilindraje_cc <= 125 && !r.es_ejemplo));
  });
  test('una moto con precio de anuncios no recibe el factor del avalúo, y lo dice', () => {
    const moto = leer('motos').find((r) => r.id === 'honda-navi-110-estandar');
    const r = analizar({ anio: 2023, km: 36000 }, { modo: 'motos', referencia: moto });
    assert.equal(r.valorAjustado, moto.valores_cop[2023]);
    assert.equal(r.costos.impuestos, 0);
    assert.equal(r.esEjemplo, false);
    assert.match(construirInforme({ ...r, entrada: { ...r.entrada, ciudad: 'Bogotá' } }, moto, new Date('2026-12-23T15:00:00Z')), new RegExp(`Precio según ${moto.anuncios} anuncios`));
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

describe('precio de mercado por versión y línea', () => {
  const ref = (id, linea, valores, extra) => ({ id, marca: 'A', linea, valores_cop: valores, es_ejemplo: false, ...extra });
  const propios = { versiones: { a: { factor: 1.5, anuncios: 3 } }, lineas: { 'A|X': { factor: 1.2, anuncios: 9 } } };
  test('usa la versión, luego la línea y por último el general', () => {
    assert.deepEqual(factorDe(ref('a', 'X'), { general: 1.25, propios }), { factor: 1.5, anuncios: 3, de: 'version' });
    assert.deepEqual(factorDe(ref('b', 'X'), { general: 1.25, propios }), { factor: 1.2, anuncios: 9, de: 'linea' });
    assert.deepEqual(factorDe(ref('c', 'Y'), { general: 1.25, propios }), { factor: 1.25, anuncios: null, de: 'general' });
    assert.equal(factorDe(ref('a', 'X'), { general: 1.25, propios: null }).factor, 1.25);
    // Un factor dañado se salta solo, sin arrastrar a los demás
    assert.equal(factorDe(ref('a', 'X'), { general: 1.25, propios: { ...propios, versiones: { a: { factor: 90, anuncios: 3 } } } }).de, 'linea');
  });
  test('agrega el precio de mercado sin tocar el avalúo, y no multiplica lo que ya es precio de anuncios', () => {
    const [a, b] = conMercado([ref('a', 'X', { 2020: 10e6 }), ref('m', 'X', { 2020: 5e6 }, { base_valor: 'anuncios' })], { general: 1.25, propios, redondeo: 10000 });
    assert.deepEqual([a.valores_cop[2020], a.precios_cop[2020], a.factor_de], [10e6, 15e6, 'version']);
    assert.deepEqual([b.precios_cop[2020], b.factor_mercado], [5e6, undefined]);
  });
  test('corrige cada año con los anuncios de la línea y no deja la versión fuera de lo que piden', () => {
    const anios = { 'A|X': { 2019: { factor: 1.1 }, 2020: { factor: 1, rango: [11e6, 13e6] } } };
    const con = (r) => preciosDe(r, { general: 1.25, propios: { ...propios, anios } });
    const cerca = (x, y) => assert.ok(Math.abs(x - y) < 1, `${x} y ${y}`);
    cerca(con(ref('b', 'X', { 2018: 5e6, 2019: 8e6 }))[2018], 6e6); // sin corrección ese año
    cerca(con(ref('b', 'X', { 2018: 5e6, 2019: 8e6 }))[2019], 10.56e6);
    cerca(con(ref('a', 'X', { 2020: 10e6 }))[2020], 13e6); // 15 millones baja al tope de los anuncios
    cerca(con(ref('b', 'X', { 2020: 20e6 }))[2020], 24e6); // sin anuncios propios no se recorta: queda como dudosa
  });
  test('un modelo más nuevo de la misma versión nunca vale menos', () => {
    assert.deepEqual(sinRetrocesos([1, 4, 2, 5]), [1, 3, 3, 5]);
    for (const modo of ['carros', 'motos']) {
      for (const r of conMercado(leer(modo), { general: config.factor_avaluo_mercado.valor[modo], propios: leer('factores_mercado')[modo], redondeo: 10000 })) {
        if (r.base_valor === 'anuncios') continue;
        const p = Object.values(r.precios_cop);
        assert.ok(p.every((v, i) => !i || v >= p[i - 1]), r.id);
      }
    }
  });
  test('un Mazda 6 cuesta más que un Mazda 3 del mismo año, como en los anuncios', () => {
    const refs = conMercado(leer('carros'), { general: config.factor_avaluo_mercado.valor.carros, propios: leer('factores_mercado').carros, redondeo: 10000 });
    const centro = (linea, anio) => mediana(refs.filter((r) => r.marca === 'Mazda' && r.linea === linea && r.precios_cop[anio]).map((r) => r.precios_cop[anio]));
    for (let anio = 2010; anio <= 2020; anio++) assert.ok(centro('6', anio) > centro('3', anio), String(anio));
  });
  test('factores: mediana, mínimo de anuncios, versiones dudosas y precios increíbles', () => {
    const x = (linea, ids, relacion) => ({ linea, ids, relacion });
    const r = factores([x('X', ['a'], 1), x('X', ['a', 'b'], 1.2), x('X', ['a'], 1.4), x('X', ['b'], 2), x('X', ['b'], 9), x('Y', ['c'], 3)], { minimoLinea: 4, minimoVersion: 3 });
    assert.deepEqual(r, { general: 1.3, lineas: { X: { factor: 1.3, anuncios: 4 } }, versiones: { a: { factor: 1.2, anuncios: 3 } }, descartados: 1 });
  });
  test('prefiere los anuncios que nombran la versión, y compara con su propio avalúo a la versión de avalúo raro', () => {
    const refs = [ref('a', 'X', { 2020: 20e6 }), ref('b', 'X', { 2020: 20e6 }), ref('raro', 'X', { 2020: 10e6 })];
    const anuncio = (ids, precio) => ({ linea: 'X', ids, anio: 2020, precio });
    const r = relaciones([...Array(3).fill(anuncio(['a'], 30e6)), ...Array(3).fill(anuncio(['a', 'b', 'raro'], 24e6))], refs, () => 0);
    const { versiones } = factores(r);
    assert.deepEqual([versiones.a, versiones.b, versiones.raro].map((x) => x.factor), [1.5, 1.2, 2.4]);
  });
  test('las opciones por presupuesto caben en su tope con el precio de mercado', () => {
    for (const modo of ['carros', 'motos']) {
      const refs = conMercado(leer(modo), { general: config.factor_avaluo_mercado.valor[modo], propios: leer('factores_mercado')[modo], redondeo: config.redondeo_cop.valor });
      for (const e of leer(`enthusiast_${modo}`)) for (const o of e.opciones) assert.ok(refs.find((r) => r.id === o.id).precios_cop[o.anio] <= e.escalon_cop, o.id);
    }
  });
  test('factores_mercado.json y config.json salen de la muestra guardada', () => {
    const [muestra, guardados] = [leer('muestra_mercado'), leer('factores_mercado')];
    for (const modo of ['carros', 'motos']) {
      const r = calibrar({ muestra, config, referencias: leer(modo), modo });
      assert.deepEqual(JSON.parse(JSON.stringify({ lineas: r.lineas, versiones: r.versiones, anios: r.anios, dudosas: r.dudosas })), guardados[modo]);
      assert.equal(r.general, config.factor_avaluo_mercado.valor[modo]);
    }
    assert.deepEqual(validarFactores(guardados, { carros: leer('carros'), motos: leer('motos') }), []);
  });
  test('el recorrido anual de la app es el de los anuncios', () => {
    const muestra = leer('muestra_mercado');
    for (const [modo, clave] of [['carros', 'km_esperados_por_anio_carro'], ['motos', 'km_esperados_por_anio_moto']]) {
      const real = mediana(muestra[modo].filter((a) => a.km >= 500 && a.anio < 2026).map((a) => a.km / (2026 - a.anio)));
      assert.ok(Math.abs(config[clave].valor / real - 1) < 0.1, `${clave}: ${config[clave].valor} frente a ${Math.round(real)}`);
    }
  });
  test('rechaza factores dañados', () => {
    const f = leer('factores_mercado');
    f.carros.lineas['No|Existe'] = { factor: 9, anuncios: 1 };
    assert.equal(validarFactores(f, { carros: leer('carros'), motos: leer('motos') }).length, 3);
  });
  test('la app usa el factor propio y conserva el impuesto sobre el avalúo', () => {
    const papeles = { soat: 'si', revision: 'si', impuestos: 'no', traspaso: 'si', multas: 'no', prenda: 'no' };
    const base = { ...ref('a', 'X', { 2020: 40e6 }), version: 'V', tipo: 'sedán', cilindraje_cc: 1600, combustible: 'gasolina' };
    const analizar = (referencia) => analizarOferta({ modo: 'carros', referencia, config: configFija, anioActual: 2026, entrada: { anio: 2020, km: 90000, color: 'Blanco', precio: 50e6, papeles } });
    const r = analizar(conMercado([base], { general: 1.25, propios, redondeo: 10000 })[0]);
    assert.equal(r.valorAjustado, 60e6);
    assert.equal(r.costos.impuestos, analizar(base).costos.impuestos);
  });
});
