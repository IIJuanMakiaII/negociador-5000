import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { claveFoto, enlaceFotos, hayEjemplos, limpiarEntusiastas, validarConfig, validarEntusiastas, validarFotos, lineasSinFoto, validarReferencias } from '../js/data.js';
import { agruparLineas, filtrarLineas } from '../js/catalogo.js';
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
    test(`${modo}: al menos 100 referencias, y las de ejemplo lo dicen en la fuente`, () => {
      const refs = leer(modo);
      assert.ok(refs.length >= 100);
      for (const r of refs.filter((x) => x.es_ejemplo)) assert.equal(r.fuente, 'EJEMPLO');
    });
    test(`${modo}: con valores de ejemplo o de anuncios, un modelo más viejo nunca vale más`, () => {
      for (const r of leer(modo).filter((x) => x.es_ejemplo || x.base_valor === 'anuncios')) {
        const v = Object.keys(r.valores_cop).sort().map((a) => r.valores_cop[a]);
        for (let i = 1; i < v.length; i++) assert.ok(v[i] >= v[i - 1], r.id);
      }
    });
  }
});

describe('fotos', () => {
  const fotos = leer('fotos');
  test('todas tienen autor, licencia libre, página de origen y archivo', () => {
    assert.deepEqual(validarFotos(fotos), []);
    for (const f of [...Object.values(fotos.carros), ...Object.values(fotos.motos), ...Object.values(fotos.portada)]) {
      assert.match(f.licencia, /^(CC0|CC BY( |-SA )|Public domain|Unsplash License|Pexels License)/i, f.archivo);
      assert.ok(existsSync(path.join(RAIZ, 'img', f.archivo)), f.archivo);
    }
  });
  test('el enlace a más fotos solo lleva marca, línea y tipo de vehículo', () => {
    for (const modo of ['carros', 'motos']) {
      for (const r of leer(modo)) {
        const u = new URL(enlaceFotos(r, modo));
        assert.equal(u.origin + u.pathname, 'https://www.google.com/search');
        assert.deepEqual([...u.searchParams], [['q', `${r.marca} ${r.linea} ${modo === 'motos' ? 'moto' : 'carro'} Colombia`], ['udm', '2']]);
      }
    }
  });
  test('cada foto corresponde a una línea que existe', () => {
    for (const modo of ['carros', 'motos']) {
      const claves = new Set(leer(modo).map(claveFoto));
      for (const k of Object.keys(fotos[modo])) assert.ok(claves.has(k), k);
    }
  });
  test('ninguna línea del catálogo queda sin foto', () => {
    for (const modo of ['carros', 'motos']) assert.deepEqual(lineasSinFoto(leer(modo), modo, fotos, leer('fotos_anuncios')), []);
    assert.deepEqual(lineasSinFoto([{ marca: 'A', linea: 'B' }], 'motos', fotos, leer('fotos_anuncios')), ['A|B']);
  });
  test('una foto enlazada dice de qué página es y va por https', () => {
    const f = { url: 'https://a.co/x.jpg', sitio: 'A', pagina: 'https://a.co/' };
    assert.deepEqual(validarFotos({ enlazadas: { motos: { 'A|B': f } } }), []);
    assert.match(validarFotos({ enlazadas: { motos: { 'A|B': { ...f, sitio: '' } } } }).join(), /sitio/);
    assert.match(validarFotos({ enlazadas: { motos: { 'A|B': { ...f, url: 'http://a.co/x.jpg' } } } }).join(), /https/);
    for (const modo of ['carros', 'motos']) for (const k of Object.keys(fotos.enlazadas[modo])) assert.ok(leer(modo).some((r) => claveFoto(r) === k), k);
  });
  test('una foto sin autor o de otro sitio se rechaza', () => {
    const base = { archivo: 'a.jpg', autor: 'A', licencia: 'CC0', pagina: 'https://commons.wikimedia.org/wiki/File:A.jpg' };
    assert.deepEqual(validarFotos({ carros: { 'A|B': base } }), []);
    assert.match(validarFotos({ carros: { 'A|B': { ...base, autor: '' } } }).join(), /autor/);
    assert.match(validarFotos({ motos: { 'A|B': { ...base, pagina: 'https://otro.com/a.jpg' } } }).join(), /Commons/);
  });
});

describe('catálogo', () => {
  const ref = (marca, linea, version, tipo, valores_cop) => ({ marca, linea, version, tipo, combustible: 'gasolina', valores_cop, es_ejemplo: true });
  const lineas = agruparLineas([
    ref('Mazda', '3', 'Touring', 'sedán', { 2015: 50e6, 2020: 80e6 }),
    ref('Mazda', '3', 'Grand Touring', 'sedán', { 2016: 60e6, 2022: 110e6 }),
    ref('Citroën', 'C3', 'Feel', 'hatchback', { 2018: 40e6 }),
    ref('BMW', 'X1', 'sDrive', 'SUV', { 2012: 0, 2013: 70e6 }),
  ]);
  const claves = (f) => filtrarLineas(lineas, f).map((l) => l.clave);
  test('agrupa versiones y calcula rangos sin contar valores en 0', () => {
    const m = lineas.find((l) => l.clave === 'Mazda|3');
    assert.deepEqual([m.versiones.length, m.desde, m.hasta, m.min, m.anioMin, m.max, m.anioMax], [2, 2015, 2022, 50e6, 2015, 110e6, 2022]);
    assert.equal(lineas.find((l) => l.clave === 'BMW|X1').min, 70e6);
  });
  test('busca sin tildes, por varias palabras y por versión', () => {
    assert.deepEqual(claves({ texto: 'citroen' }), ['Citroën|C3']);
    assert.deepEqual(claves({ texto: 'grand  MAZDA' }), ['Mazda|3']);
    assert.deepEqual(claves({ texto: 'tesla' }), []);
  });
  test('filtra por tipo, marca y presupuesto, y ordena', () => {
    assert.deepEqual(claves({ tipo: 'SUV' }), ['BMW|X1']);
    assert.deepEqual(claves({ marca: 'Mazda' }), ['Mazda|3']);
    assert.deepEqual(claves({ tope: 50e6, orden: 'barato' }), ['Citroën|C3', 'Mazda|3']);
    assert.deepEqual(claves({ orden: 'caro' }), ['Mazda|3', 'BMW|X1', 'Citroën|C3']);
    assert.deepEqual(claves({}), ['BMW|X1', 'Citroën|C3', 'Mazda|3']);
  });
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
    assert.equal(limpiarEntusiastas(e, leer('carros'))[0].opciones.length, e[0].opciones.length - 1);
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
    assert.equal(hayEjemplos(leer('carros')), false);
    assert.equal(hayEjemplos(leer('motos')), false);
    const refs = leer('motos');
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
