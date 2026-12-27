import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizarOferta } from '../js/calc.js';
import * as co from '../js/costos.js';

const config = JSON.parse(readFileSync(new URL('../data/config.json', import.meta.url), 'utf8'));
// Recorrido fijo para que las cuentas hechas a mano no cambien cuando se recalcula con anuncios nuevos.
config.km_esperados_por_anio_carro.valor = 15000;
config.km_esperados_por_anio_moto.valor = 12000;
const ANIO = 2026;
const ref = (x = {}) => {
  const valores = { 2015: 20e6, 2016: 22e6, 2017: 24e6, 2018: 26e6, 2019: 30e6, 2020: 34e6 };
  return { id: 'x', marca: 'Mazda', linea: '3', version: 'P', tipo: 'sedán', cilindraje_cc: 1998, combustible: 'gasolina', valores_cop: valores, precios_cop: valores, factor_mercado: 1, es_ejemplo: false, ...x };
};
const PAPELES = { soat: 'si', revision: 'si', impuestos: 'si', traspaso: 'si', multas: 'no', prenda: 'no' };
const oferta = (r = ref(), e = {}, modo = 'carros', uso) => {
  const entrada = { id: r.id, anio: 2019, km: 105000, precio: 30e6, anuncios: null, color: 'Blanco', ciudad: 'Bogotá', ...e, papeles: { ...PAPELES, ...e.papeles } };
  const analisis = analizarOferta({ entrada, referencia: r, modo, config, anioActual: ANIO });
  return { analisis, tenencia: co.calcularTenencia({ analisis, referencia: r, config, anioActual: ANIO, uso }) };
};

describe('depreciación', () => {
  test('la curva ordena los años y mide la caída anual', () => {
    const c = co.curvaDepreciacion({ 2020: 100, 2018: 81, 2019: 90 });
    assert.deepEqual(c.puntos.map((p) => p.anio), [2018, 2019, 2020]);
    assert.ok(Math.abs(c.caidaAnual - 0.1) < 1e-9);
    assert.equal(co.curvaDepreciacion({ 2020: 5 }).caidaAnual, null);
    assert.deepEqual(co.curvaDepreciacion(undefined).puntos, []);
  });
  const caida = { respaldo: 0.1, salto: 0.18 };
  const casi = (r, valor, metodo) => { assert.equal(r.metodo, metodo); assert.ok(Math.abs(r.valor - valor) < 1e-9, String(r.valor)); };
  test('la retención usa el mismo vehículo n años más viejo', () => {
    casi(co.retencion({ 2016: 70, 2019: 100 }, 2019, 3, caida), 0.7, 'curva');
    casi(co.retencion({ 2016: 120, 2019: 100 }, 2019, 3, caida), 1, 'curva');
    casi(co.retencion({}, 2019, 0, caida), 1, 'curva');
  });
  test('un salto de generación no cuenta como desgaste', () => {
    const precios = { 2018: 72.9, 2019: 81, 2020: 90, 2021: 100, 2022: 160 };
    const c = co.curvaDepreciacion(precios, 0.18);
    assert.deepEqual([c.saltos.length, c.saltos[0].desde, c.saltos[0].hasta], [1, 2021, 2022]);
    assert.ok(Math.abs(c.caidaAnual - 0.1) < 1e-9);
    casi(co.retencion(precios, 2022, 2, caida), 0.81, 'salto');
    assert.equal(co.curvaDepreciacion({ 2021: 100, 2022: 160 }, 0.18).caidaAnual, null);
  });
  test('sin ese año usa la caída de la versión, y si no alcanza, la de respaldo', () => {
    casi(co.retencion({ 2017: 72.9, 2020: 100 }, 2017, 3, caida), 0.729, 'version');
    casi(co.retencion({ 2020: 100 }, 2020, 2, caida), 0.81, 'respaldo');
  });
});

describe('costo de tenerlo 3 años', () => {
  test('cada rubro sale de su tabla', () => {
    const { tenencia: t } = oferta();
    assert.equal(t.precio, 30e6);
    assert.equal(t.reventa, 22e6);
    assert.equal(t.valores.depreciacion, 8e6);
    assert.equal(t.valores.combustible, 14700000); // 45.000 km ÷ 50 × 16.331, redondeado
    assert.equal(t.valores.soat, 544700 * 3);
    assert.equal(t.valores.impuesto, 450000 + 390000 + 360000);
    assert.equal(t.valores.revision, 343000 * 3);
    assert.equal(t.valores.mantenimiento, 5870000); // 1,7 M × (1,10 + 1,15 + 1,20) = 5.865.000, redondeado
    assert.equal(t.valores.tramites, 600000 + 250000);
    assert.equal(t.total, Object.values(t.valores).reduce((a, b) => a + b, 0));
    assert.equal(t.desembolso - t.reventa, t.total);
  });
  test('más kilómetros suben combustible y mantenimiento, y nada más', () => {
    const [n, m] = [oferta().tenencia.valores, oferta(ref(), {}, 'carros', { kmAnual: 30000 }).tenencia.valores];
    assert.equal(m.combustible, 29400000);
    assert.ok(m.mantenimiento > n.mantenimiento);
    for (const k of ['depreciacion', 'soat', 'impuesto', 'revision', 'tramites']) assert.equal(m[k], n[k]);
  });
  test('un uso vacío o en cero vuelve al esperado', () => {
    assert.deepEqual(oferta(ref(), {}, 'carros', { kmAnual: 0, rendimiento: null }).tenencia, oferta().tenencia);
  });
  test('SOAT vencido no se cobra dos veces; impuestos atrasados sí se suman', () => {
    assert.equal(oferta(ref(), { papeles: { soat: 'no', revision: 'no' } }).tenencia.total, oferta().tenencia.total);
    assert.equal(oferta(ref(), { papeles: { impuestos: 'no' } }).tenencia.total, oferta().tenencia.total + 450000);
  });
  test('sin precio pedido usa el objetivo', () => {
    const { analisis, tenencia } = oferta(ref(), { precio: null });
    assert.equal(tenencia.precio, analisis.negociacion.objetivo);
    assert.equal(tenencia.precioEsPedido, false);
  });
  test('sin valor de referencia no hay cálculo; con anuncios sí', () => {
    assert.equal(oferta(ref(), { anio: 2010 }).tenencia, null);
    const t = oferta(ref(), { anio: 2010, anuncios: 15e6, precio: 15e6 }).tenencia;
    assert.ok(t.total > 0 && t.sinAvaluo);
    assert.equal(t.valores.impuesto, 0);
  });
  test('la revisión empieza cuando toca por edad', () => {
    assert.equal(oferta(ref(), { anio: 2025, anuncios: 60e6 }).tenencia.valores.revision, 0);
    assert.equal(oferta(ref(), { anio: 2023, anuncios: 60e6 }).tenencia.valores.revision, 343000);
  });
  test('las motos de 125 cc no pagan impuesto', () => {
    const moto = ref({ marca: 'AKT', tipo: 'urbana', cilindraje_cc: 125 });
    assert.equal(oferta(moto, {}, 'motos').tenencia.valores.impuesto, 0);
  });
});

describe('combustible y rendimiento', () => {
  const uso = (r, ciudad = 'Bogotá', modo = 'carros') => co.usoEsperado({ referencia: r, modo, ciudad, config });
  test('precio por ciudad y combustible, o el promedio', () => {
    assert.equal(uso(ref(), 'Cali').galon, 16339);
    assert.equal(uso(ref({ combustible: 'diésel' }), 'Cali').galon, 11763);
    assert.equal(uso(ref(), 'Otra ciudad').galon, 15886);
    assert.equal(uso(ref({ combustible: 'sin confirmar' }), 'Tunja').galon, 15886);
  });
  test('el rendimiento cambia con tipo, motor y combustible', () => {
    assert.equal(uso(ref()).rendimiento, 50);
    assert.equal(uso(ref({ combustible: 'híbrido' })).rendimiento, 70);
    assert.equal(uso(ref({ tipo: 'SUV', cilindraje_cc: 3500 })).rendimiento, 28);
    assert.equal(uso(ref({ cilindraje_cc: 125 }), 'Cali', 'motos').rendimiento, 150);
  });
  test('todas las referencias de la app tienen rendimiento, SOAT y mantenimiento', () => {
    for (const modo of ['carros', 'motos']) {
      for (const r of JSON.parse(readFileSync(new URL(`../data/${modo}.json`, import.meta.url), 'utf8'))) {
        const anio = Number(Object.keys(r.valores_cop).at(-1));
        const { tenencia: t } = oferta({ ...r, precios_cop: r.valores_cop }, { anio, precio: null }, modo);
        assert.ok(Object.values(t.valores).every((x) => Number.isFinite(x) && x >= 0 || x === t.valores.depreciacion), r.id);
        assert.ok(t.total > 0, r.id);
      }
    }
  });
});

describe('comparador', () => {
  const regla = { empate: 0.05 };
  test('gana la de menor costo a 3 años y es simétrico', () => {
    const [a, b] = [oferta(), oferta(ref(), { precio: 36e6 })];
    assert.deepEqual([co.compararOfertas(a, b, regla).gana, co.compararOfertas(b, a, regla).gana], [0, 1]);
    assert.equal(co.compararOfertas(a, b, regla).motivo, 'costo');
  });
  test('una bandera roja descarta aunque sea más barata', () => {
    const roja = oferta(ref(), { precio: 20e6, papeles: { prenda: 'si' } });
    assert.deepEqual({ ...co.compararOfertas(roja, oferta(), regla), diferencia: 0 }, { gana: 1, motivo: 'papeles', diferencia: 0 });
    assert.equal(co.compararOfertas(roja, roja, regla).motivo, 'ambas_rojas');
  });
  test('empate, desempate por precio y falta de datos', () => {
    assert.equal(co.compararOfertas(oferta(), oferta(), regla).motivo, 'empate');
    assert.deepEqual(co.compararOfertas(oferta(ref(), { precio: 31e6 }), oferta(), regla).gana, 1);
    assert.equal(co.compararOfertas(oferta(ref(), { precio: 31e6 }), oferta(), regla).motivo, 'desempate');
    assert.equal(co.compararOfertas(oferta(ref(), { anio: 2010 }), oferta(), regla).motivo, 'sin_dato');
  });
  test('explica en qué ahorra y en qué gasta más', () => {
    const d = co.diferenciasPorRubro({ valores: { x: 1, y: 9, z: 5 } }, { valores: { x: 8, y: 2, z: 5 } });
    assert.deepEqual(d, { ahorra: [{ rubro: 'x', ahorro: 7 }], gasta: [{ rubro: 'y', ahorro: -7 }] });
  });
});
