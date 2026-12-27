import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as c from '../js/calc.js';
import { construirInforme, construirResumen, leerEntero, anioBogota, nombreInforme } from '../js/format.js';

const config = JSON.parse(readFileSync(new URL('../data/config.json', import.meta.url)));
// Recorrido fijo para que las cuentas hechas a mano no cambien cuando se recalcula con anuncios nuevos.
config.km_esperados_por_anio_carro.valor = 15000;
const U = { alerta_bajo: 0.8, buena: 0.92, justo: 1.05, alto: 1.15 };
const F = { apertura: 0.88, objetivo: 0.94, techo: 1 };
const cerca = (real, esperado, tol = 0.01) => assert.ok(Math.abs(real - esperado) <= tol, `${real} ≠ ${esperado}`);

describe('ajuste por kilometraje', () => {
  // Modelo 2020 en 2026, 15.000 km/año → se esperan 90.000 km. 0,3 % por cada 1.000 km, tope 15 %.
  const base = { anio: 2020, anioActual: 2026, kmPorAnio: 15000, ajustePorKm: 0.003, tope: 0.15 };
  test('igual al esperado no ajusta (y no devuelve -0)', () => {
    const r = c.calcularAjusteKm({ ...base, km: 90000 });
    assert.equal(r.esperado, 90000);
    assert.ok(Object.is(r.pct, 0));
    assert.equal(r.topado, false);
  });
  test('más km resta', () => cerca(c.calcularAjusteKm({ ...base, km: 100000 }).pct, -0.03, 1e-12));
  test('menos km suma', () => cerca(c.calcularAjusteKm({ ...base, km: 70000 }).pct, 0.06, 1e-12));
  test('respeta el tope en ambos sentidos', () => {
    const alto = c.calcularAjusteKm({ ...base, km: 400000 });
    assert.equal(alto.pct, -0.15);
    assert.equal(alto.topado, true);
    assert.equal(c.calcularAjusteKm({ ...base, km: 0 }).pct, 0.15);
  });
  test('un modelo del año siguiente espera 0 km, no kilómetros negativos', () => {
    assert.equal(c.calcularAjusteKm({ ...base, anio: 2027, km: 0 }).esperado, 0);
  });
  test('el valor ajustado se redondea al múltiplo de $10.000', () => {
    // 66.700.000 × 0,97 = 64.699.000 → 64.700.000
    assert.equal(c.calcularValorAjustado({ valorGuia: 66700000, ajusteKmPct: -0.03, redondeo: 10000 }), 64700000);
  });
  test('el ajuste por color se suma al de kilometraje', () => {
    assert.equal(c.calcularValorAjustado({ valorGuia: 10000000, ajusteKmPct: 0.05, ajusteColorPct: -0.02, redondeo: 10000 }), 10300000);
  });
});

describe('valor de guía', () => {
  const v = { 2015: 50000000, 2017: 60000000, 2020: 90000000 };
  test('año con dato', () => assert.deepEqual(c.obtenerValorGuia(v, 2017), { valor: 60000000, metodo: 'guia', estimado: false, vecinos: null }));
  test('interpola entre vecinos y lo marca como estimado', () => {
    assert.deepEqual(c.obtenerValorGuia(v, 2016), { valor: 55000000, metodo: 'interpolado', estimado: true, vecinos: [2015, 2017] });
    // 60 M + 30 M × 1/3 = 70 M
    cerca(c.obtenerValorGuia(v, 2018).valor, 70000000);
  });
  test('no extrapola hacia ningún lado', () => {
    for (const anio of [2014, 2021]) {
      const r = c.obtenerValorGuia(v, anio);
      assert.equal(r.valor, null);
      assert.equal(r.metodo, 'sin_dato');
    }
  });
  test('un 0 cuenta como sin dato; mapa vacío no rompe', () => {
    assert.equal(c.obtenerValorGuia({ 2018: 0, 2019: 0 }, 2018).metodo, 'sin_dato');
    assert.equal(c.obtenerValorGuia({ 2017: 10, 2018: 0, 2019: 20 }, 2018).valor, 15);
    assert.equal(c.obtenerValorGuia(undefined, 2018).valor, null);
  });
});

describe('veredicto', () => {
  const codigo = (precio) => c.calcularVeredicto(precio, 100000000, U).codigo;
  for (const [precio, esperado] of [
    [79999999, 'alerta'], [80000000, 'buena'], [91999999, 'buena'], [92000000, 'justo'], [100000000, 'justo'],
    [104999999, 'justo'], [105000000, 'algo_alto'], [115000000, 'algo_alto'], [115000001, 'muy_alto'],
  ]) test(`ratio ${precio / 1e8} → ${esperado}`, () => assert.equal(codigo(precio), esperado));
  test('sin precio o sin valor no hay veredicto', () => {
    for (const p of [null, undefined, 0, NaN, -5]) assert.equal(c.calcularVeredicto(p, 1000, U), null);
    assert.equal(c.calcularVeredicto(1000, null, U), null);
  });
});

describe('negociación', () => {
  const calc = (valorAjustado, descuentos) => c.calcularNegociacion({ valorAjustado, descuentos, factores: F, redondeo: 10000 });
  test('sin descuentos', () => assert.deepEqual(calc(50000000, 0), { apertura: 44000000, objetivo: 47000000, techo: 50000000, ajustado: false, inviable: false }));
  test('descuento pequeño solo baja el techo', () => {
    assert.deepEqual(calc(50000000, 1000000), { apertura: 44000000, objetivo: 47000000, techo: 49000000, ajustado: false, inviable: false });
  });
  test('descuento grande baja todo el rango y avisa', () => {
    // techo 40 M; objetivo = techo; apertura = 40 M × 0,88/0,94 = 37.446.808 → 37.450.000
    assert.deepEqual(calc(50000000, 10000000), { apertura: 37450000, objetivo: 40000000, techo: 40000000, ajustado: true, inviable: false });
  });
  test('descuentos mayores que el valor no dan negativos', () => {
    assert.deepEqual(calc(1000000, 3000000), { apertura: 0, objetivo: 0, techo: 0, ajustado: true, inviable: true });
  });
  test('el orden se cumple siempre', () => {
    for (let va = 500000; va < 3e8; va = va * 1.37 + 777) {
      for (let d = 0; d < va * 1.2; d += va / 23) {
        const r = calc(va, d);
        assert.ok(0 <= r.apertura && r.apertura <= r.objetivo && r.objetivo <= r.techo, JSON.stringify({ va, d, r }));
      }
    }
  });
});

describe('costos y papeles', () => {
  const soat = config.costo_soat.valor;
  const s = (modo, tipo, cc, edad) => c.calcularSoat({ modo, tipo, cc, edad, tarifas: soat });
  test('SOAT 2026 por clase, cilindraje y antigüedad (bordes)', () => {
    assert.equal(s('carros', 'sedán', 1499, 9), 447300);
    assert.equal(s('carros', 'sedán', 1500, 9), 544700);
    assert.equal(s('carros', 'sedán', 1500, 10), 677400);
    assert.equal(s('carros', 'pickup', 2755, 3), 1110300);
    assert.equal(s('carros', 'SUV', 2500, 0), 946600);
    assert.equal(s('motos', 'naked', 99, 1), 256200);
    assert.equal(s('motos', 'naked', 200, 1), 343300);
    assert.equal(s('motos', 'naked', 201, 30), 761400);
  });
  const imp = (modo, cc, avaluo, anioActual) => c.calcularImpuesto({ modo, cc, avaluo, anioActual, tarifas: config.impuesto_vehicular.valor, redondeo: 1 });
  test('impuesto vehicular por rangos y por año', () => {
    assert.equal(imp('carros', 1500, 40000000, 2026), 600000);
    assert.equal(imp('carros', 1500, 57349000, 2026), 860235);
    assert.equal(imp('carros', 1500, 58000000, 2026), 1450000); // 2,5 % en 2026
    assert.equal(imp('carros', 1500, 58000000, 2027), 870000); //  1,5 % en 2027
    assert.equal(imp('carros', 1500, 200000000, 2027), 7000000);
    assert.equal(imp('carros', 1500, 58000000, 2030), 870000); // sin rangos de 2030: usa los últimos
  });
  test('motos hasta 125 cc no pagan impuesto', () => {
    assert.equal(imp('motos', 125, 6000000, 2026), 0);
    assert.equal(imp('motos', 126, 6000000, 2026), 90000);
    assert.equal(imp('carros', 1500, null, 2026), null);
  });
  test('la revisión no se cobra si el vehículo aún está exento', () => {
    const r = (edad) => c.calcularRevision({ edad, costo: 343000, aniosSinRevision: 5 });
    assert.equal(r(4), 0);
    assert.equal(r(5), 343000);
  });
  test('solo los "no" generan pendientes', () => {
    const costos = { soat: 100, revision: 200, impuestos: 300 };
    assert.equal(c.calcularPendientes({ soat: 'si', revision: 'si', impuestos: 'si' }, costos).total, 0);
    assert.equal(c.calcularPendientes({ soat: 'no', revision: 'si', impuestos: 'no' }, costos).total, 400);
  });
  test('banderas rojas y dudas', () => {
    const rojas = (p) => c.evaluarBanderas(p).filter((b) => b.nivel === 'roja');
    assert.deepEqual(rojas({ prenda: 'si', multas: 'si', traspaso: 'si' }).map((b) => b.codigo), ['prenda', 'multas']);
    for (const b of rojas({ prenda: 'si', multas: 'si' })) assert.match(b.mensaje, /No pagues hasta que el vendedor lo resuelva y lo verifiques en el RUNT/);
    assert.equal(c.evaluarBanderas({ prenda: 'no', multas: 'no', traspaso: 'si' }).length, 0);
    assert.equal(c.evaluarBanderas({ prenda: 'no_se', multas: 'no_se', traspaso: 'no_se' }).length, 3);
  });
});

describe('calculadora de asequibilidad', () => {
  test('tasa mensual equivalente: 12,682503 % EA = 1 % mensual', () => cerca(c.tasaMensual(1.01 ** 12 - 1), 0.01, 1e-12));
  test('valor conocido a mano: 1 % mensual, 12 meses', () => {
    // Factor de anualidad (1 − 1,01^−12) / 0,01 = 11,25507747 → 300.000 × factor = 3.376.523,24
    const r = c.calcularAsequibilidad({ ingreso: 3000000, pct: 0.1, ea: 1.01 ** 12 - 1, plazo: 12 });
    cerca(r.cuotaMax, 300000, 1e-6);
    cerca(r.credito, 3376523.24);
  });
  // Esperados: suma de las n cuotas descontadas una por una, con aritmética decimal de 50 dígitos.
  for (const [ingreso, pct, ea, plazo, esperado] of [
    [3000000, 0.1, 0.2073, 60, 11568021.72], [3000000, 0.1, 0.2073, 36, 8185628.87],
    [2500000, 0.2, 0.12, 12, 5645757.99], [1000000, 0.15, 0.27, 48, 4589961.97],
  ]) test(`EA ${ea}, ${plazo} meses`, () => cerca(c.calcularAsequibilidad({ ingreso, pct, ea, plazo }).precioMaximo, esperado));
  test('la cuota inicial se suma', () => {
    const a = c.calcularAsequibilidad({ ingreso: 3000000, pct: 0.1, ea: 0.2, plazo: 60 });
    const b = c.calcularAsequibilidad({ ingreso: 3000000, pct: 0.1, ea: 0.2, plazo: 60, cuotaInicial: 5000000 });
    cerca(b.precioMaximo - a.precioMaximo, 5000000);
  });
  test('tasa cero', () => {
    const r = c.calcularAsequibilidad({ ingreso: 2000000, pct: 0.1, ea: 0, plazo: 36 });
    assert.equal(r.precioMaximo, 7200000);
    assert.equal(r.intereses, 0);
  });
  test('ingreso cero, negativos y vacíos no rompen', () => {
    assert.equal(c.calcularAsequibilidad({ ingreso: 0, pct: 0.1, ea: 0.2, plazo: 60 }).precioMaximo, 0);
    assert.equal(c.calcularAsequibilidad({ ingreso: -5, pct: 0.1, ea: 0.2, plazo: 60, cuotaInicial: -10 }).precioMaximo, 0);
    assert.equal(c.calcularAsequibilidad({ ingreso: NaN, pct: 0.1, ea: 0.2, plazo: 60, cuotaInicial: null }).precioMaximo, 0);
  });
});

describe('ruleta, medidor y formulario', () => {
  test('sortear cubre los extremos y no repite', () => {
    assert.equal(c.sortear(['a', 'b', 'c'], () => 0), 0);
    assert.equal(c.sortear(['a', 'b', 'c'], () => 0.9999), 2);
    assert.equal(c.sortear(['a', 'b'], () => 0, 0), 1);
    assert.equal(c.sortear(['a'], () => 0.5, 0), 0);
    assert.equal(c.sortear([], () => 0), -1);
  });
  test('posición del medidor limitada a 0–100', () => {
    assert.equal(c.posicionEnEscala(0.1, 0.6, 1.4), 0);
    assert.equal(c.posicionEnEscala(9, 0.6, 1.4), 100);
    cerca(c.posicionEnEscala(1, 0.6, 1.4), 50, 1e-9);
  });
  test('la regla de tramos iguales ubica cortes, mitades y extremos', () => {
    const bordes = [0.65, 0.8, 0.92, 1.05, 1.15, 1.3];
    bordes.forEach((b, i) => cerca(c.posicionEnTramos(b, bordes), i * 20, 1e-9));
    cerca(c.posicionEnTramos(1.1, bordes), 70, 1e-9);
    assert.equal(c.posicionEnTramos(0.1, bordes), 0);
    assert.equal(c.posicionEnTramos(5, bordes), 100);
  });
  test('validación del formulario', () => {
    const lim = config.limites_formulario.valor;
    const ok = { id: 'x', anio: 2020, km: 0, precio: null };
    assert.deepEqual(c.validarFormulario(ok, lim, 2026), {});
    assert.deepEqual(Object.keys(c.validarFormulario({ id: '', anio: NaN, km: null, precio: 45 }, lim, 2026)).sort(), ['anio', 'km', 'precio', 'version']);
  });
  test('lectura de números y año en Bogotá', () => {
    assert.equal(leerEntero('$ 45.000.000'), 45000000);
    assert.equal(leerEntero(''), null);
    assert.equal(anioBogota(new Date('2027-01-01T03:00:00Z')), 2026); // en Bogotá aún es 31 de diciembre
  });
  test('parámetros vencidos', () => {
    assert.deepEqual(c.parametrosVencidos(config, 2026), []);
    assert.ok(c.parametrosVencidos(config, 2027).includes('smmlv_cop'));
    assert.ok(!c.parametrosVencidos(config, 2027).includes('impuesto_vehicular'));
  });
});

describe('análisis completo', () => {
  const referencia = {
    marca: 'M', linea: 'L', version: 'V', tipo: 'sedán', cilindraje_cc: 1998,
    valores_cop: { 2018: 60000000, 2020: 80000000 }, es_ejemplo: true,
  };
  const papeles = { soat: 'no', revision: 'no', impuestos: 'no', traspaso: 'si', multas: 'no', prenda: 'si' };
  const analizar = (cambios) => c.analizarOferta({
    modo: 'carros', referencia, config, anioActual: 2026,
    entrada: { anio: 2020, km: 90000, color: 'Blanco', precio: 80000000, papeles, ...cambios },
  });
  test('caso calculado a mano', () => {
    const r = analizar();
    assert.equal(r.valorAjustado, 80000000);
    assert.equal(r.veredicto.codigo, 'justo');
    // SOAT 544.700 + revisión 343.000 + impuesto 80 M × 2,5 % = 2.000.000 → 2.887.700
    assert.equal(r.pendientes.total, 2887700);
    // techo 77.112.300 → 77.110.000; objetivo 75.200.000; apertura 70.400.000
    assert.deepEqual([r.negociacion.apertura, r.negociacion.objetivo, r.negociacion.techo], [70400000, 75200000, 77110000]);
    // traspaso 752.000 + 300.000 = 1.052.000 → 1.050.000. Total 75.200.000 + 1.050.000 + 2.887.700 + 250.000
    assert.equal(r.costoTotal.total, 79387700);
    assert.equal(r.banderas[0].codigo, 'prenda');
  });
  test('año interpolado queda marcado', () => {
    const r = analizar({ anio: 2019, km: 105000 });
    assert.equal(r.guia.estimado, true);
    assert.equal(r.valorAjustado, 70000000);
  });
  test('sin dato: no hay veredicto, pero sí banderas', () => {
    const r = analizar({ anio: 2024 });
    assert.equal(r.veredicto, null);
    assert.equal(r.negociacion, null);
    assert.equal(r.banderas.length, 1);
    assert.match(construirResumen(r, referencia), /Sin valor de referencia/);
  });
  test('el resumen avisa que son datos de ejemplo e incluye la bandera', () => {
    const t = construirResumen(analizar(), referencia);
    assert.match(t, /EJEMPLO/);
    assert.match(t, /BANDERA ROJA/);
    assert.match(t, /RUNT/);
  });
  test('el informe trae las cuentas, marca el ejemplo y tiene nombre de archivo limpio', () => {
    const t = construirInforme(analizar({ ciudad: 'Bogotá' }), referencia, new Date('2026-12-23T15:00:00Z'));
    assert.match(t, /CÓMO SE LLEGÓ AL VALOR/);
    assert.match(t, /Valor de EJEMPLO/);
    assert.match(t, /COSTO TOTAL/);
    assert.doesNotMatch(t, /undefined|NaN|false/);
    assert.equal(nombreInforme({ marca: 'Citroën', linea: 'C3 (Aircross)' }, 2020), 'informe-citroen-c3-aircross-2020.txt');
  });
});
