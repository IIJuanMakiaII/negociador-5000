import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hayEjemplos, limpiarEntusiastas, validarConfig, validarEntusiastas, validarReferencias } from '../js/data.js';
import { convertir, crearId, decodificar, leerNumero } from '../scripts/csv-to-json.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const leer = (n) => JSON.parse(readFileSync(path.join(RAIZ, 'data', `${n}.json`), 'utf8'));
const ejecutar = (script, ...args) => spawnSync(process.execPath, [path.join(RAIZ, 'scripts', script), ...args], { encoding: 'utf8' });
const temporal = (t) => {
  const d = mkdtempSync(path.join(tmpdir(), 'negociador-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return d;
};
const ANIO = new Date().getFullYear();

describe('datos entregados', () => {
  test('el validador aprueba data/', () => {
    const r = ejecutar('validate-data.mjs');
    assert.equal(r.status, 0, r.stderr);
  });
  for (const modo of ['carros', 'motos']) {
    test(`${modo}: entre 15 y 20 referencias, y las de ejemplo lo dicen en la fuente`, () => {
      const refs = leer(modo);
      assert.ok(refs.length >= 15 && refs.length <= 20);
      for (const r of refs.filter((x) => x.es_ejemplo)) assert.equal(r.fuente, 'EJEMPLO');
    });
    test(`${modo}: en los datos de ejemplo, un modelo más viejo nunca vale más`, () => {
      for (const r of leer(modo).filter((x) => x.es_ejemplo)) {
        const v = Object.keys(r.valores_cop).sort().map((a) => r.valores_cop[a]);
        for (let i = 1; i < v.length; i++) assert.ok(v[i] > v[i - 1], r.id);
      }
    });
  }
});

describe('el validador detecta datos corruptos', () => {
  const buena = () => structuredClone(leer('carros')[0]);
  const casos = {
    'valor 0 en dato real': (r) => { r.es_ejemplo = false; r.valores_cop[2018] = 0; },
    'valor negativo': (r) => { r.valores_cop[2018] = -1; },
    'valor como texto': (r) => { r.valores_cop[2018] = '45000000'; },
    'valor en miles': (r) => { r.valores_cop[2018] = 45000; },
    'año imposible': (r) => { r.valores_cop[1890] = 45000000; },
    'tipo desconocido': (r) => { r.tipo = 'nave'; },
    'sin marca': (r) => { delete r.marca; },
    'sin años': (r) => { r.valores_cop = {}; },
    'es_ejemplo ausente': (r) => { delete r.es_ejemplo; },
  };
  for (const [nombre, romper] of Object.entries(casos)) {
    test(nombre, () => { const r = buena(); romper(r); assert.ok(validarReferencias([r], 'carros', ANIO).length > 0); });
  }
  test('la referencia de control sí pasa', () => assert.deepEqual(validarReferencias([buena()], 'carros', ANIO), []));
  test('ids repetidos', () => assert.match(validarReferencias([buena(), buena()], 'carros', ANIO).join(), /repetido/));
  test('entusiasta con id inexistente', () => {
    const e = leer('enthusiast_carros');
    e[0].opciones[0].id = 'no-existe';
    assert.match(validarEntusiastas(e, leer('carros'), 'carros').join(), /no existe/);
    assert.equal(limpiarEntusiastas(e, leer('carros'))[0].opciones.length, 1);
  });
  test('config incompleta o incoherente', () => {
    const a = leer('config'); delete a.smmlv_cop;
    assert.match(validarConfig(a).join(), /smmlv_cop/);
    const b = leer('config'); b.umbrales_veredicto.valor.buena = 2;
    assert.match(validarConfig(b).join(), /umbrales/);
    const c = leer('config'); c.ea_credito_carro.valor = 20.73;
    assert.match(validarConfig(c).join(), /fracción/);
  });
  test('el script sale con código distinto de 0', (t) => {
    const d = temporal(t);
    cpSync(path.join(RAIZ, 'data'), d, { recursive: true });
    assert.equal(ejecutar('validate-data.mjs', d).status, 0);
    writeFileSync(path.join(d, 'motos.json'), '[{"id": ');
    const r = ejecutar('validate-data.mjs', d);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /motos\.json/);
  });
  test('el aviso de ejemplo desaparece solo cuando no queda ninguna referencia de ejemplo', () => {
    const refs = leer('carros');
    assert.equal(hayEjemplos(refs), true);
    refs.forEach((r, i) => { r.es_ejemplo = i === 0; });
    assert.equal(hayEjemplos(refs), true);
    refs[0].es_ejemplo = false;
    assert.equal(hayEjemplos(refs), false);
  });
});

describe('CSV de Excel en español', () => {
  const H = 'id;marca;linea;version;tipo;cilindraje_cc;combustible;2019;2020;fuente;es_ejemplo;nota';
  const conv = (t, op) => convertir(t, 'motos', { anioActual: ANIO, ...op });
  test('números con puntos de miles, coma decimal y signo pesos', () => {
    assert.equal(leerNumero('45.500.000'), 45500000);
    assert.equal(leerNumero('$ 45.500.000,50'), 45500000.5);
    assert.equal(leerNumero('199,5'), 199.5);
    assert.equal(leerNumero('45500000'), 45500000);
    assert.equal(leerNumero(''), null);
    assert.ok(Number.isNaN(leerNumero('n/a')));
  });
  test('BOM, CRLF, comillas, id automático y celdas vacías', () => {
    const csv = `\uFEFF${H}\r\n;Yamaha;Ténéré;"700; ""Rally""";doble propósito;689,0;gasolina;45.500.000,00;;Guía;no;\r\n;;;;;;;;;;;\r\n`;
    const { referencias: [r], errores } = conv(decodificar(new TextEncoder().encode(csv)));
    assert.deepEqual(errores, []);
    assert.equal(r.id, 'yamaha-tenere-700-rally');
    assert.equal(r.version, '700; "Rally"');
    assert.deepEqual(r.valores_cop, { 2019: 45500000 });
    assert.equal(r.es_ejemplo, false);
  });
  test('Windows-1252 conserva las tildes', () => {
    const csv = `${H}\n;KTM;Duke;Única;doble propósito;199;gasolina;10000000;;Guía;sí;`;
    const { referencias, errores } = conv(decodificar(Buffer.from(csv, 'latin1')));
    assert.deepEqual(errores, []);
    assert.equal(referencias[0].version, 'Única');
  });
  test('--factor convierte tablas en miles de pesos', () => {
    assert.equal(conv(`${H}\n;KTM;Duke;200;naked;199;gasolina;10.500;;Guía;no;`, { factor: 1000 }).referencias[0].valores_cop[2019], 10500000);
  });
  test('los errores dicen el número de fila', () => {
    const { errores } = conv(`${H}\n;KTM;Duke;200;naked;199;gasolina;10000000;;Guía;no;\n;KTM;Duke;390;nave;373;gasolina;abc;;Guía;quizás;`);
    assert.ok(errores.length >= 3);
    for (const e of errores) assert.match(e, /^Fila 3:/);
  });
  test('avisa si falta una columna o se repite un id', () => {
    assert.match(conv('marca;linea\nA;B').errores.join(), /falta la columna "version"/);
    const f = ';KTM;Duke;200;naked;199;gasolina;10000000;;Guía;no;';
    assert.match(conv(`${H}\n${f}\n${f}`).errores.join(), /Fila 3: el id .* ya está en la fila 2/);
  });
  test('las plantillas entregadas se convierten y no pisan data/ por accidente', (t) => {
    const d = temporal(t);
    for (const modo of ['carros', 'motos']) {
      const salida = path.join(d, `${modo}.json`);
      const sin = ejecutar('csv-to-json.mjs', modo, `--salida=${salida}`);
      assert.equal(sin.status, 1);
      assert.equal(existsSync(salida), false);
      const con = ejecutar('csv-to-json.mjs', modo, `--salida=${salida}`, '--forzar');
      assert.equal(con.status, 0, con.stderr);
      assert.equal(JSON.parse(readFileSync(salida, 'utf8')).length, 2);
    }
  });
  test('id sin tildes ni símbolos', () => assert.equal(crearId('Mazda', '3', 'Grand Touring 2.0 AT'), 'mazda-3-grand-touring-2.0-at'));
});
