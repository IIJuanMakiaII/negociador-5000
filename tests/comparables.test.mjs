import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as k from '../js/comparables.js';
import * as c from '../js/calc.js';
import * as f from '../js/format.js';
import { completarFactores, conMercado } from '../js/mercado.js';
import { fotoDeAnuncio } from '../js/data.js';
import { leerAnuncio, prepararLineas, reconocerLinea } from '../js/reconocer.js';
import { acortarFoto, kmCreible, limpiar } from '../scripts/ingerir-anuncios.mjs';

const leer = (n) => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url)));
const cerca = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const ajuste = { anioActual: 2026, kmPorAnio: 10000, ajustePorKm: 0.003, tope: 0.15 };
const auto = (o) => ({ tipo: 'carros', marca: 'X', linea: 'Y', anio: 2020, km: 60000, precio: 50e6, ...o });

describe('estadística', () => {
  test('percentiles como en una hoja de cálculo', () => {
    assert.deepEqual(k.resumirPrecios([40, 10, 30, 20]), { n: 4, min: 10, p25: 17.5, mediana: 25, p75: 32.5, max: 40 });
    assert.equal(k.resumirPrecios([0, -1]), null);
  });
  test('un anuncio se lleva al kilometraje pedido', () => {
    // 2020 en 2026: normal 60.000 km. Con 100.000 el precio ya trae −12 %; a kilometraje normal vale 44/0,88 = 50.
    cerca(k.precioEquivalente({ precio: 44e6, anio: 2020, km: 100000 }, { anio: 2020, km: null, caida: 0.1, ajuste }), 50e6, 1);
    cerca(k.precioEquivalente({ precio: 50e6, anio: 2020, km: null }, { anio: 2021, km: null, caida: 0.1, ajuste }), 55e6, 1);
  });
  test('amplía a los años vecinos solo si faltan anuncios', () => {
    const busca = (lista) => { const r = k.buscarComparables(lista, { tipo: 'carros', marca: 'X', linea: 'Y', anio: 2020 }, { caida: 0, ajuste }); return [r.ventana, r.anuncios.length]; };
    const de = (n, anio) => Array.from({ length: n }, () => auto({ anio }));
    assert.deepEqual(busca([...de(8, 2020), ...de(5, 2021)]), [0, 8]);
    assert.deepEqual(busca([...de(5, 2020), ...de(5, 2021)]), [1, 10]);
    assert.deepEqual(busca([...de(3, 2020), ...de(3, 2018), ...de(3, 2023)]), [2, 6]);
  });
});

describe('oferta', () => {
  test('abre en el P25 y no pasa de la mediana', () => {
    const r = k.factoresDeOferta({ p25: 90, mediana: 100 }, 120);
    assert.deepEqual([r.apertura, r.objetivo, r.techo], [0.9, 0.95, 1]);
  });
  test('si piden menos que la mediana, el techo es lo que piden', () => {
    const r = k.factoresDeOferta({ p25: 90, mediana: 100 }, 80);
    cerca(r.techo, 0.8); cerca(r.apertura, 0.72);
  });
  test('no abre absurdamente bajo', () => cerca(k.factoresDeOferta({ p25: 50, mediana: 100 }).apertura, k.APERTURA_MINIMA));
});

describe('dentro del análisis', () => {
  const config = leer('config');
  const base = { id: 'a', marca: 'X', linea: 'Y', version: 'Z', tipo: 'sedán', cilindraje_cc: 1600, valores_cop: { 2019: 40e6, 2020: 40e6 }, valores_verificados: true };
  const fila = [12, 0, 50e6, 54e6, 60e6, 66e6, 75e6];
  const con = (linea) => conMercado([base], { general: 1.2, propios: { lineas: { 'X|Y': { factor: 1.2, anuncios: 9 } } }, comparables: { 'X|Y': linea }, redondeo: 10000 })[0];
  test('la mediana de la versión reemplaza la estimación; la de la línea solo si es parecida', () => {
    assert.equal(con({ versiones: { a: { 2020: fila } } }).precios_cop[2020], 60e6);
    // Estimado 48 M contra 70 M de la línea: 31 % de diferencia, pasa del límite de 20 %.
    assert.equal(con({ anios: { 2020: [12, 0, 60e6, 65e6, 70e6, 75e6, 80e6] } }).comparables, undefined);
    assert.equal(con({ anios: { 2020: [12, 0, 40e6, 45e6, 50e6, 55e6, 60e6] } }).comparables[2020].de, 'linea');
  });
  test('el año sin anuncios se corrige como el vecino', () => assert.equal(con({ versiones: { a: { 2020: fila } } }).precios_cop[2019], 60e6));
  test('el avalúo del impuesto no cambia', () => assert.deepEqual(con({ versiones: { a: { 2020: fila } } }).valores_cop, base.valores_cop));

  const real = conMercado(leer('carros'), { general: config.factor_avaluo_mercado.valor.carros, propios: leer('factores_mercado').carros, comparables: leer('comparables').carros, redondeo: 10000 });
  const ref = real.find((r) => r.linea === '3' && r.comparables?.[2018]?.de === 'version');
  const analizar = (mas) => c.analizarOferta({ modo: 'carros', entrada: { color: 'Blanco', anio: 2018, km: 88000, precio: Math.round(ref.precios_cop[2018] * 1.12), papeles: { soat: 'si', revision: 'si', impuestos: 'no', traspaso: 'si', multas: 'no', prenda: 'no' }, ...mas }, referencia: ref, config, anioActual: 2026 });
  test('los argumentos dicen la diferencia y cuántos anuncios la respaldan', () => {
    const a = analizar();
    assert.equal(a.mercado.origen, 'comparables');
    cerca(a.comparables.diferencia, 0.12, 0.001);
    assert.match(f.argumentosDe(a)[0], new RegExp(`Está 12.% por encima de la mediana de ${f.num(a.comparables.n)} anuncios similares`));
    assert.equal(a.negociacion.techo, a.valorAjustado - a.pendientes.total);
  });
  test('lo que escribe la persona manda sobre los anuncios guardados', () => {
    const a = analizar({ anuncios: 70e6 });
    assert.equal(a.mercado.origen, 'anuncios');
    assert.equal(a.comparables, null);
  });
  test('un vehículo fuera del catálogo lleva oferta pero nada de impuesto', () => {
    const r = k.analizarSoloAnuncios({ anios: { 2020: fila } }, { anio: 2020, km: 60000, precio: 66e6 }, { ajuste, redondeo: 10000 });
    assert.deepEqual(r.oferta, { apertura: 54e6, objetivo: 57e6, techo: 60e6 });
    cerca(r.diferencia, 0.1);
    assert.equal(k.analizarSoloAnuncios({ anios: {} }, { anio: 2020 }, { ajuste, redondeo: 10000 }), null);
  });
});

describe('leer un anuncio pegado', () => {
  const lineas = prepararLineas(['carros', 'motos'].flatMap((tipo) => [...new Set(leer(tipo).map((r) => `${r.marca}|${r.linea}`))].map((x) => { const [marca, linea] = x.split('|'); return { marca, linea, tipo }; })));
  const lee = (t) => { const r = leerAnuncio(t, lineas, { anioActual: 2026, tipo: 'carros' }); return [r.marca, r.linea, r.anio, r.km, r.precio]; };
  for (const [texto, esperado] of [
    ['Mazda 3 2018 Grand Touring, 72.000 km, $64.900.000', ['Mazda', '3', 2018, 72000, 64.9e6]],
    ['Vendo Toyota Corolla modelo 2019 50 mil km 78 millones', ['Toyota', 'Corolla', 2019, 50000, 78e6]],
    ['Pulsar NS 200 2021 $ 8.500.000 30.000 kms', ['Bajaj', 'Pulsar NS200', 2021, 30000, 8.5e6]],
    ['https://articulo.mercadolibre.com.co/MCO-1234567890-renault-duster-2020-_JM', ['Renault', 'Duster', 2020, null, null]],
    ['Se vende carro barato', [null, null, null, null, null]],
  ]) test(texto.slice(0, 45), () => assert.deepEqual(lee(texto), esperado));
  test('"Peugeot linea 2008" es la línea, no el año', () => {
    const p = prepararLineas([{ marca: 'Peugeot', linea: '2008', tipo: 'carros' }]);
    assert.equal(leerAnuncio('Peugeot linea 2008 modelo 2019', p, { anioActual: 2026 }).linea, '2008');
  });
});

describe('ingesta', () => {
  test('kilometrajes imposibles quedan sin dato', () => {
    assert.equal(kmCreible(9999999, 2018, 2026, 'carros'), null);
    assert.equal(kmCreible(80000, 2018, 2026, 'carros'), 80000);
  });
  test('la foto se guarda corta y solo si viene de CarroYa', () => {
    const id = '0a1b2c3d-0a1b-0a1b-0a1b-0a1b2c3d4e5f';
    assert.equal(acortarFoto(`https://carroya-commons.avaldigitallabs.com/${id}/${id}_123_l.jpg`), `${id}_123`);
    assert.equal(acortarFoto('https://otro.sitio/foto.jpg'), null);
    assert.match(fotoDeAnuncio({ base: 'b/', carros: { 'X|Y': { 2018: 'u_1', 2021: 'u_2' } } }, 'carros', 'X|Y', 2020).url, /b\/u\/u_2_l\.jpg/);
    assert.equal(fotoDeAnuncio(null, 'carros', 'X|Y'), undefined);
  });
  test('descarta repetidos, taxis, precios absurdos y lo que no reconoce, y cuenta por qué', () => {
    const r = (o) => ({ fuente: 'CarroYa', tipo: 'carro', marca: 'Mazda', linea: 'CX-5', titulo: 'Mazda CX-5 2018', anio: 2018, precio: 80e6, kilometraje: 70000, link: 'x', ...o });
    const buenos = Array.from({ length: 8 }, (_, i) => r({ precio: 78e6 + i * 1e6 }));
    const { anuncios, descartes } = limpiar([...buenos, r({ precio: 78e6, imagen_url: 'foto' }), r({ titulo: 'Mazda CX-5 taxi' }), r({ precio: 300000 }), r({ precio: 700e6 }), r({ marca: 'Zzz', linea: 'Q', titulo: 'Zzz Q' })],
      { catalogo: [{ marca: 'Mazda', linea: 'CX-5', tipo: 'carros', referencias: leer('carros').filter((x) => x.linea === 'CX-5') }], anioActual: 2026, ajusteDe: () => ajuste });
    assert.equal(anuncios.length, 8);
    assert.equal(anuncios[0].imagen_url, 'foto'); // la del repetido
    assert.deepEqual([descartes.repetido, descartes.taxi_blindado_o_danado, descartes.precio_absurdo, descartes.precio_lejos_de_su_linea, descartes.sin_linea], [1, 1, 1, 1, 1]);
  });
});

describe('datos entregados', () => {
  const datos = leer('comparables');
  test('comparables.json es válido y no trae enlaces, vendedores ni placas', () => {
    assert.deepEqual(k.validarComparables(datos), []);
    assert.doesNotMatch(JSON.stringify(datos), /https?:|placa|vendedor/i);
  });
  test('el validador detecta filas dañadas', () => assert.equal(k.validarComparables({ carros: { a: { anios: { 2020: [8, 0, 5, 4, 3, 2, 1] } } }, motos: {} }).length, 1));
  test('sin comparables la app sigue con la estimación', () => {
    const o = { general: 1.25, propios: leer('factores_mercado').motos, redondeo: 10000 };
    assert.deepEqual(conMercado(leer('motos'), { ...o, comparables: null }), conMercado(leer('motos'), o));
  });
});

describe('líneas agregadas con los anuncios', () => {
  const catalogo = ['carros', 'motos'].flatMap((tipo) => [...Map.groupBy(leer(tipo), (r) => `${r.marca}|${r.linea}`).values()].map(([r]) => ({ marca: r.marca, linea: r.linea, tipo })));
  const preparadas = prepararLineas(catalogo);
  const linea = (texto) => reconocerLinea(texto, preparadas)?.linea;
  test('no se confunden con la línea de nombre parecido', () => {
    for (const [texto, esperada] of [
      ['Toyota Yaris Cross 2024', 'Yaris Cross'], ['Toyota Yaris 2019', 'Yaris'], ['Suzuki Swift Dzire 2020', 'Dzire'], ['Suzuki Swift 2020', 'Swift'],
      ['Hyundai Accent 2022 Hb20s 1.6', 'HB20S'], ['Hyundai HB20 2024', 'HB20'], ['Hyundai Accent 2016', 'Accent'],
      ['Land Rover Discovery Sport 2019', 'Discovery Sport'], ['Land Rover Discovery 2015', 'Discovery'], ['Peugeot 308 2017', '308'],
      ['Bajaj Pulsar N125 2026', 'Pulsar N125'], ['Bajaj Pulsar NS125 2022', 'Pulsar NS125'], ['Victory MRX 125 2022', 'MRX 125'],
    ]) assert.equal(linea(texto), esperada, texto);
  });
  test('una línea sin factor propio lo saca de sus anuncios, y lejos de ellos usa el general', () => {
    const ref = { id: 'a', marca: 'X', linea: 'Y', valores_cop: { 2010: 10e6, 2019: 20e6, 2020: 20e6 } };
    const con = completarFactores([ref], { general: 1.2, propios: null, comparables: { 'X|Y': { anuncios: 9, anios: { 2020: [9, 0, 30e6, 35e6, 40e6, 45e6, 50e6] } } } });
    assert.equal(con.lineas['X|Y'].factor, 2);
    assert.equal(con.anios['X|Y'][2019].factor, 1);
    cerca(con.anios['X|Y'][2010].factor, 0.6);
    assert.deepEqual(con.anios['X|Y'][2020].rango, [35e6, 50e6]);
  });
  test('un factor propio no se toca', () => {
    const propios = { lineas: { 'X|Y': { factor: 1.5 } } };
    const ref = { id: 'a', marca: 'X', linea: 'Y', valores_cop: { 2020: 20e6 } };
    assert.equal(completarFactores([ref], { general: 1.2, propios, comparables: { 'X|Y': { anios: { 2020: [9, 0, 1, 2, 3, 4, 5] } } } }).lineas['X|Y'].factor, 1.5);
  });
  test('sin año, la foto es la del modelo más nuevo', () => assert.equal(fotoDeAnuncio({ base: 'b/', carros: { 'X|Y': { 2018: 'u_1', 2021: 'u_2' } } }, 'carros', 'X|Y').anio, 2021));
});
