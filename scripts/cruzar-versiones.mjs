// Cruza la tabla oficial de avalúos con las matrículas reales y arma data/carros.json y data/motos.json.
// Uso: node scripts/cruzar-versiones.mjs <carpeta con tablas.json, p_x9pp-pcn5.json y p_em3d-hmim.json> [--escribir]
// docs/METODOLOGIA.md (sección "De dónde salen las versiones y los precios") explica de dónde sale cada archivo.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARROS, MOTOS } from './lineas.mjs';
import { crearId } from './csv-to-json.mjs';
import { TIPOS } from '../js/data.js';

export const FUENTE = 'Ministerio de Transporte, Resolución 20263040049505 de 2026 (avalúo para el impuesto de 2027)';
// La columna más vieja de la tabla es "2002 y anteriores": no sirve como valor de un solo año.
const PRIMER_ANIO = 2003;

export const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  .replace(/[^A-Z0-9./+]+/g, ' ').replace(/\b(NEW|NUEVO|NUEVA|ALL NEW)\b/g, ' ').replace(/\s+/g, ' ').trim();

const PREFIJOS = /^(C\.A\.D\.C\.?|MOTOCICLETA|CAMIONETA|AUTOMOVIL|CAMPERO|BAJAJ|KYMCO|TVS|HONDA|YAMAHA|SUZUKI|HERO|AKT|KTM|BMW|KIA|HYUNDAI|TOYOTA|NISSAN|FORD|CHEVROLET|RENAULT|VOLKSWAGEN) (?=\S)/;
/** Quita clase y marca repetidas y pega el modelo cuando es letra y número: "C 200" y "C200" son lo mismo. */
export function quitarPrefijos(s) {
  let previo;
  do { previo = s; s = s.replace(PREFIJOS, ''); } while (s !== previo);
  return s.replace(/^(A|C|GLA) (\d{3})(?!\d)/, '$1$2').replace(/^([13]\d\d) ([IDE])(?![A-Z0-9])/, '$1$2')
    .replace(/\bSE G\b/, 'SEG').replace(/\b(XE|XL|GL) I\b/, '$1I').replace(/\bS(DN|DAN)\b/, 'SEDAN').replace(/\b([XS]DRIVE) ?(\d\d) ?([ID])\b/, '$1 $2$3');
}

// Restos de fichas de homologación que no le dicen nada a quien compra.
const RUIDO = /^(\d[A-Z]{3}\d[A-Z]|323[A-Z]\d[A-Z]|1AA\w+|CX7L\w+|J210LG|G[MQ]DF|N[AM][08]|L[FHX]W[AM]\d|(Z6|LF|LX|ZB)[HN][AM]\d|N6M|NG|CN|F|SKY|SKYACTIVE?|FL|F\/L|N|IPM|MID|GN5|M25|CX|C\/A|CA|AB|TM|GESTR|LLEG|ND|EDF|ULC|FLHX\w*|EIII|C\.?C\.?|\/|-|[A-Z]{2,}\d{2,}[A-Z0-9]*|\d{2}|I|G)$/;
const VACIAS = /^(AT|MT|TP|CVT|DCT|DSG|BVA|A\/T|M\/T|AT\/CVT|AUT|\d+X\d+|[AF]WD|[245]WD|4MATIC|QUATTRO|XDRIVE|SDRIVE|\d+P|\d+PTAS?|\d+|\d+[.,]\d+[LT]?I?|L|V6|V8|C\.?C\.?|Y|DE|CON|DSL|DIESEL|GASOLINA|HIBRIDO|HYBRID|HEV|MHEV|LINEA|BASE|ESTANDAR|STD|STANDARD)$/;
/** Palabras que distinguen una versión de otra: quita caja, tracción, puertas y cilindraje. */
export const palabrasClave = (nombre) => normalizar(nombre).split(' ').filter((p) => p && !VACIAS.test(p) && !RUIDO.test(p));

export function caja(nombre) {
  const n = ` ${normalizar(nombre)} `;
  if (/ (AT|TP|CVT|DCT|DSG|BVA|A\/T|AUT|\d+AT|TIPTRONIC|DUALOGIC|XTRONIC|E?CVT|AUTOMATIC[AO]) /.test(n) || / AT\/CVT /.test(n)) return 'automática';
  if (/ (MT|M\/T|\d+MT|MECANIC[AO]) /.test(n)) return 'manual';
  return null;
}

export function traccion(nombre) {
  const n = ` ${normalizar(nombre)} `;
  if (/ (4X4|AWD|4WD|QUATTRO|4MATIC|XDRIVE\w*|4MOTION|ALL4|4DRIVE) /.test(n)) return '4x4';
  if (/ (4X2|2WD|FWD|SDRIVE\w*) /.test(n)) return '4x2';
  return null;
}

// Motores que en Colombia solo se vendieron diésel, por línea. Donde el mismo cilindraje existió con los dos, queda "sin confirmar".
const DIESEL_CC = {
  'Toyota|Hilux': [2393, 2400, 2494, 2500, 2755, 2800, 2982, 3000], 'Toyota|Fortuner': [2393, 2400, 2494, 2500, 2755, 2800, 2982, 3000],
  'Toyota|Land Cruiser Prado': [2393, 2755, 2982, 2986, 3000], 'Mazda|BT-50': [2198, 2200, 2499, 2500, 2953, 3000, 3198, 3200],
  'Ford|Ranger': [1996, 2000, 2198, 2200, 2499, 2500, 2953, 3000, 3198, 3200], 'Volkswagen|Amarok': [1968, 2000, 2967, 3000],
  'Chevrolet|D-Max': [1898, 1900, 2499, 2500, 2999, 3000], 'Nissan|Frontier': [2298, 2300, 2953, 3000, 3200],
  'Mitsubishi|L200': [2268, 2442, 2477, 2500, 2400, 3200], 'Mitsubishi|Montero Sport': [2477, 2500, 3200],
  'Chevrolet|Trailblazer': [2776, 2800], 'Chevrolet|Colorado': [2776, 2800], 'Chevrolet|Luv': [2499, 2500, 2771, 2800],
  'SsangYong|Actyon': [1998, 2000], 'SsangYong|Kyron': [1998, 2000], 'SsangYong|Rexton': [1998, 2000, 2157, 2200, 2696, 2700], 'Foton|Tunland': [1968, 2000, 2776, 2780, 2800],
  'Mitsubishi|Montero': [2477, 2500, 2835, 2800, 3200], 'Mitsubishi|Nativa': [2477, 2500, 2835, 2800, 3200], 'Nissan|Pathfinder': [2488, 2500], 'Nissan|Patrol': [2826, 2800, 4169, 4200], 'Volvo|XC90': [2400, 2401],
  'Kia|Mohave': [2959, 3000], 'Great Wall|Wingle': [1996, 2000, 2499, 2500, 2771, 2800],
};
const DUDOSO_CC = { 'Nissan|Frontier': [2488, 2500, 2389, 2400], 'Mitsubishi|L200': [2400], 'Ford|Ranger': [2500, 2499], 'Renault|Alaskan': [2488, 2500], 'SsangYong|Korando': [1998, 2000], 'Toyota|Land Cruiser': [4461, 4477, 4500, 4600], 'Peugeot|5008': [1997, 2000] };

export function combustible(clave, nombre, cc, tabla) {
  if (tabla === 'hib') return 'híbrido';
  const n = ` ${normalizar(nombre)} `;
  if (/ (DIESEL|DSL|TDI|TDCI|CRDI|CDRI|CRDTI|HDI|DCI|CDI|TD|TDS|D4D|DI D|BLUEHDI|JTD|\d\d\dD|\d\d\d D|[SX]DRIVE ?\d\dD) /.test(n)) return 'diésel';
  if (/ PHEV /.test(n)) return 'híbrido';
  if (/ GASOLINA /.test(n)) return 'gasolina';
  if (DUDOSO_CC[clave]?.includes(cc)) return 'sin confirmar';
  return DIESEL_CC[clave]?.includes(cc) ? 'diésel' : 'gasolina';
}

const PROPIAS = { XDRIVE: 'xDrive', SDRIVE: 'sDrive', BLUEEFFICIENCY: 'BlueEfficiency', QUATTRO: 'quattro', '4X4': '4x4', '4X2': '4x2', FULL: 'Full', CITY: 'City', EDITION: 'Edition', LINE: 'Line', PLUS: 'Plus', AMBISSION: 'Ambission', DE: 'de', CON: 'con', Y: 'y', NEON: 'NEON' };
const SIGLAS = /^(TFSI|TDCI|CRDI|CDRI|DOHC|AMG|BLACK TEC|HTRAC|MHEV|PHEV|SOHC|ABS|LTZ?|GLS?X?|GTX?|GTI|TDI|TSI)$/;
function capitalizar(p) {
  if (PROPIAS[p]) return PROPIAS[p];
  const d = p.match(/^([XS])DRIVE ?(\w+)$/);
  if (d) return `${d[1].toLowerCase()}Drive${d[2].replace(/([ID])$/, (x) => x.toLowerCase())}`;
  if (/^\d{2,3}[ID]$/.test(p)) return p.toLowerCase();
  if (p.length <= 3 || /\d/.test(p) || SIGLAS.test(p) || !/[AEIOU]/.test(p)) return p;
  return p[0] + p.slice(1).toLowerCase();
}

const ARREGLOS = [[/\bQUATTROTRACTION\b/, 'QUATTRO'], [/ RED\/AU.*$/, ' RED'], [/ TROPHY\/.*$/, ' TROPHY'], [/\bMT09SP\b/, 'SP'], [/\bD[./ ]?C\b\.?/, 'DOBLE CABINA'], [/\/ABS\b/, 'ABS'], [/\bBSIV\b/, 'BS IV'], [/\bF\.I+\b/, ''], [/\bDC 2 5\b/, 'DOBLE CABINA'], [/\bT[PM] LS\b/, 'LS'], [/^(A|C|GLA)(\d{3})/, '$1 $2']];

/** Nombre corto y legible: nombre comercial, motor en litros, tracción y caja, siempre en ese orden. */
export function nombrarVersion(resto, cc, modo) {
  let n = normalizar(resto.replace(/\(LINEA BASE ESTANDAR\)|\(\d+ C\.C\.\)/g, ''));
  for (const [de, a] of ARREGLOS) n = n.replace(de, a);
  const partes = n.split(' ').filter((p) => p && !RUIDO.test(p)
    && (!VACIAS.test(p) || /^(\d{3}|V6|V8|HV|DIESEL|HYBRID|[XS]DRIVE)$/.test(p)) && !(/^\d{3,4}$/.test(p) && Math.abs(p - cc) <= 60)).map(capitalizar);
  const final = modo === 'motos' ? [] : [(cc / 1000).toFixed(1), traccion(resto), { 'automática': 'AT', manual: 'MT' }[caja(resto)]];
  return [...new Set([...partes, ...final].filter(Boolean))].join(' ') || 'Estándar';
}

const sumar = (mapa, k, n) => mapa.set(k, (mapa.get(k) ?? 0) + n);

/** Primer y último año con matrículas, sin los años sueltos y lejanos que suelen ser errores de digitación. */
export function rangoAnios(porAnio) {
  const total = [...porAnio.values()].reduce((a, b) => a + b, 0);
  const minimo = total >= 40 ? Math.max(2, total * 0.003) : 1;
  const grupos = [];
  for (const [anio, n] of [...porAnio].filter(([, x]) => x >= minimo).sort((a, b) => a[0] - b[0])) {
    const g = grupos.at(-1);
    if (g && anio - g.hasta <= 3) { g.hasta = anio; g.n += n; } else grupos.push({ desde: anio, hasta: anio, n });
  }
  const buenos = grupos.filter((g) => g.n >= total * 0.2);
  return buenos.length ? { desde: buenos[0].desde, hasta: buenos.at(-1).hasta, total } : null;
}

// Códigos de generación de BMW: el nombre oficial los trae y dicen en qué años se fabricó.
const GENERACIONES = [[/^E28$/, 1981, 1988], [/^E34$/, 1988, 1996], [/^E39$/, 1995, 2004], [/^E60$/, 2003, 2010], [/^F(07|10)$/, 2009, 2017], [/^F(32|33|36)$/, 2013, 2020], [/^F(22|23|45)$/, 2014, 2021], [/^E89$/, 2009, 2016],
  [/^E(21|30)$/, 1975, 1994], [/^E36$/, 1990, 2000], [/^E46$/, 1998, 2006], [/^E9[0-3]$/, 2005, 2013], [/^E8[1278]$/, 2004, 2013], [/^F(30|31|34)$/, 2012, 2020], [/^F2[01]$/, 2011, 2019], [/^E84$/, 2009, 2015], [/^F48$/, 2015, 2022], [/^E83$/, 2003, 2010], [/^F25$/, 2010, 2017], [/^G01$/, 2017, 2024]];

/** Años de una versión: los del motor en esa línea, recortados por los años en que aparece cada palabra de su nombre. */
export function aniosDeVersion(claves, cc, matriculas) {
  const tolerancia = Math.max(8, cc * 0.03);
  const motor = new Map();
  const exacta = new Map();
  for (const m of matriculas) {
    const mismoMotor = Math.abs(m.cc - cc) <= tolerancia;
    if (mismoMotor) sumar(motor, m.anio, m.n);
    if (mismoMotor && claves.length && claves.every((p) => m.palabras.has(p))) sumar(exacta, m.anio, m.n);
  }
  const base = rangoAnios(motor);
  if (!base) return null;
  let { desde, hasta } = base;
  let conocidas = 0;
  for (const p of claves) {
    const g = GENERACIONES.find(([r]) => r.test(p));
    if (g) { desde = Math.max(desde, g[1]); hasta = Math.min(hasta, g[2]); conocidas++; continue; }
    const porAnio = new Map();
    for (const m of matriculas) if (m.palabras.has(p)) sumar(porAnio, m.anio, m.n);
    const r = rangoAnios(porAnio);
    if (!r || r.total < 3) continue;
    conocidas++;
    desde = Math.max(desde, r.desde);
    hasta = Math.min(hasta, r.hasta);
  }
  if (desde > hasta) return null;
  const vistas = [...exacta.values()].reduce((a, b) => a + b, 0);
  return { desde, hasta, vistas, precision: claves.length && conocidas === claves.length ? 'version' : 'motor' };
}

const redondearLitros = (cc) => Math.round(cc / 100);

/**
 * La tabla de híbridos trae valores desde 2003 aunque el híbrido no existiera, y las matrículas no dicen el combustible.
 * Piso general: modelo 2019. Las excepciones son híbridos con nombre propio que se lanzaron en otro año.
 */
const PISO_HIBRIDO = 2019;
const PISOS_HIBRIDO = [
  [/^Ford\|Fusion$/, /HYBRID/, 2013], [/^Mitsubishi\|Outlander$/, /PHEV/, 2016], [/^Mercedes-Benz\|Clase C$/, /350E/, 2016],
  [/^Volvo\|XC60$/, /T8/, 2018], [/^MINI\|Cooper$/, /./, 2018], [/^Jeep\|Wrangler$/, /./, 2021], [/^Mazda\|/, /./, 2020],
];
export const pisoHibrido = (clave, resto) => PISOS_HIBRIDO.find(([c, v]) => c.test(clave) && v.test(resto))?.[2] ?? PISO_HIBRIDO;
const DICE_HIBRIDO = /\b(HV|HYBRID|HIBRIDO|PHEV|MHEV|4XE|E TECH|E POWER|E TRON|\d+E)\b/;

/** Versiones oficiales de una línea que aparecen en matrículas. `filas` y `matriculas` ya vienen filtradas por marca. */
export function cruzarLinea({ modo, marca, linea, tipo, oficial, excluir, enMatricula, ccMin = 1, ccMax = 9999, respaldo = null }, filas, matriculas) {
  const clave = `${marca}|${linea}`;
  // Los patrones con (?=…) dejan el modelo dentro del nombre de la versión (BMW 320i, Mercedes C 200): no llevan borde.
  const borde = (p) => (p.includes('(?=') ? '' : '(?![A-Z0-9])');
  const patron = new RegExp(`^(?:${oficial})${borde(oficial)}`);
  const patronPegado = new RegExp(`^(?:${enMatricula ?? oficial})${modo === 'carros' ? borde(oficial) : ''}`);
  const fuera = excluir ? new RegExp(`\\b(?:${excluir})`) : null;
  const vale = (n, p) => p.test(n) && !(fuera && fuera.test(n));
  const deLinea = matriculas.filter((m) => m.cc >= ccMin && m.cc <= ccMax && vale(m.nombre, patronPegado))
    .map((m) => ({ ...m, palabras: new Set(m.nombre.replace(patronPegado, '').split(' ').filter(Boolean)) }));
  const versiones = new Map();
  for (const f of filas) {
    const nombre = quitarPrefijos(normalizar(f.linea));
    if (f.cc < ccMin || f.cc > ccMax || !vale(nombre, patron)) continue;
    const resto = nombre.replace(patron, '').trim();
    const generica = /BASE ESTANDAR/.test(nombre) || !palabrasClave(resto).length;
    // Sin ninguna matrícula en las dos fuentes, los años salen de la ficha previa y quedan marcados como estimados.
    let anios = deLinea.length || !respaldo ? aniosDeVersion(palabrasClave(resto), f.cc, deLinea) : { ...respaldo, vistas: 0, precision: 'estimado' };
    if (!anios) continue;
    const fuel = combustible(clave, resto, f.cc, f.t);
    if (fuel === 'híbrido') {
      const desde = Math.max(anios.desde, pisoHibrido(clave, resto));
      const propias = DICE_HIBRIDO.test(resto);
      anios = { ...anios, desde, vistas: propias ? anios.vistas : 0, precision: propias && desde === anios.desde ? anios.precision : 'estimado' };
    }
    const valores = {};
    for (const [a, v] of Object.entries(f.v)) if (+a >= PRIMER_ANIO && +a >= anios.desde && +a <= anios.hasta && v > 0) valores[a] = v;
    if (!Object.keys(valores).length) continue;
    const version = nombrarVersion(resto, f.cc, modo);
    const k = `${palabrasClave(resto).sort().join(' ') || version}|${redondearLitros(f.cc)}|${modo === 'motos' ? '' : `${caja(resto)}|${traccion(resto)}`}|${fuel}`;
    const previa = versiones.get(k);
    const nueva = { marca, linea, version, tipo, cc: f.cc, fuel, resto, valores, generica, ...anios };
    if (!previa || nueva.vistas > previa.vistas || (nueva.vistas === previa.vistas && Object.keys(valores).length > Object.keys(previa.valores).length)) versiones.set(k, nueva);
  }
  let lista = [...versiones.values()];
  // La fila "base estándar" es el comodín de la tabla: solo sirve si no hay una versión con nombre para ese motor.
  const conNombre = new Set(lista.filter((v) => !v.generica).map((v) => redondearLitros(v.cc)));
  lista = lista.filter((v) => !/BASE ESTANDAR/.test(v.resto) || !conNombre.has(redondearLitros(v.cc)));
  // "Touring 2.5" sobra si ya están "Touring 2.5 4x2 AT" y sus hermanas: es la misma versión con menos detalle.
  const nucleo = (v) => `${palabrasClave(v.resto).sort().join(' ')}|${redondearLitros(v.cc)}|${v.fuel}`;
  const detalles = (v) => [caja(v.resto), traccion(v.resto)];
  const amplia = (o, v) => detalles(v).every((d, i) => !d || d === detalles(o)[i]) && detalles(v).some((d, i) => !d && detalles(o)[i]);
  if (modo === 'carros') lista = lista.filter((v) => !lista.some((o) => o !== v && nucleo(o) === nucleo(v) && amplia(o, v)));
  // La tabla repite versiones con un cilindraje o un nombre apenas distinto: si quien compra no las puede distinguir, queda la más matriculada.
  if (modo === 'carros') {
    const gemelas = (o, v) => o.version === v.version && o.fuel === v.fuel && Math.abs(o.cc - v.cc) <= v.cc * 0.03 && detalles(o).join() === detalles(v).join();
    lista = lista.sort((a, b) => b.vistas - a.vistas || Object.keys(b.valores).length - Object.keys(a.valores).length)
      .filter((v, i, todas) => !todas.slice(0, i).some((o) => gemelas(o, v)));
  }
  // En motos la misma versión aparece con cilindrajes casi iguales (149 y 150): queda una. Si el motor sí cambió, se nombra.
  if (modo === 'motos') {
    const unicas = [];
    for (const v of lista.sort((a, b) => b.vistas - a.vistas || b.cc - a.cc)) {
      if (!unicas.some((o) => o.version === v.version && Math.abs(o.cc - v.cc) <= v.cc * 0.03)) unicas.push(v);
    }
    const repetida = (v) => unicas.some((o) => o !== v && o.version === v.version);
    lista = unicas.map((v) => ({ ...v, version: repetida(v) ? `${v.version} ${v.cc} cc` : v.version }));
  }
  return { lista, matriculas: deLinea.reduce((a, m) => a + m.n, 0) };
}

export function aReferencia(v) {
  const r = {
    id: '', marca: v.marca, linea: v.linea, version: v.version, tipo: v.tipo, cilindraje_cc: v.cc, combustible: v.fuel,
    caja: caja(v.resto), traccion: traccion(v.resto), valores_cop: v.valores, matriculas: v.vistas, anios_segun: v.precision, fuente: FUENTE, es_ejemplo: false,
  };
  if (TIPOS.motos.includes(v.tipo)) { delete r.caja; delete r.traccion; }
  if (!r.caja) delete r.caja;
  if (!r.traccion) delete r.traccion;
  if (!r.matriculas) delete r.matriculas;
  return r;
}

const CLASES = { carros: /AUTOM|CAMIONETA|CAMPERO/, motos: /MOTO/ };

export function leerMatriculas(grupos, modo) {
  const lista = [];
  for (const g of grupos) {
    const anio = parseInt(g.modelo, 10);
    const cc = parseInt(g.cilindraje, 10);
    if (!CLASES[modo].test(String(g.clase).toUpperCase()) || !(anio >= 1980) || !(cc > 0)) continue;
    lista.push({ marca: normalizar(g.marca), nombre: quitarPrefijos(normalizar(g.linea)), cc, anio, n: Number(g.n) });
  }
  return lista;
}

const MARCAS_EXTRA = { SSANGYONG: ['SSANGYONG', 'SSANGYONG KGM', 'DAEWOO'], KYMCO: ['KYMCO', 'AUTECO'], VICTORY: ['VICTORY', 'AUTECO'], BAJAJ: ['BAJAJ', 'AUTECO'], VESPA: ['VESPA', 'PIAGGIO'], TOYOTA: ['TOYOTA'], 'GREAT WALL': ['GREAT WALL', 'GREAT WALL MOTOR'] };

/** Referencias que no salen de la tabla oficial: valores de ejemplo o de anuncios. */
const esPropia = (r) => r.es_ejemplo || r.base_valor === 'anuncios';

export function construir({ tablas, matriculas, previas, modo }) {
  const definiciones = modo === 'carros'
    ? CARROS.map(([marca, linea, tipo, oficial, excluir]) => ({ modo, marca, linea, tipo, oficial, excluir }))
    : MOTOS.map(([marca, linea, tipo, oficial, enMatricula, ccMin, ccMax, ...anios]) => ({ modo, marca, linea, tipo, oficial, enMatricula, ccMin, ccMax, ...(anios.length ? { anios } : {}) }));
  const registros = leerMatriculas(matriculas, modo);
  const filas = tablas.filter((f) => (f.t === 'motos') === (modo === 'motos') && Object.keys(f.v).length > 1);
  const salida = [];
  const informe = [];
  const cubiertas = new Set();
  const respaldos = new Map(definiciones.filter((d) => d.anios).map((d) => [`${d.marca}|${d.linea}`, { desde: d.anios[0], hasta: d.anios[1] }]));
  for (const r of previas) {
    if (!esPropia(r) && r.anios_segun !== 'estimado') continue;
    const anios = Object.keys(r.valores_cop).map(Number);
    respaldos.set(`${r.marca}|${r.linea}`, { desde: Math.min(...anios), hasta: Math.max(...anios) });
  }
  for (const d of definiciones) {
    const marcas = MARCAS_EXTRA[normalizar(d.marca)] ?? [normalizar(d.marca)];
    const { lista, matriculas: n } = cruzarLinea({ ...d, respaldo: respaldos.get(`${d.marca}|${d.linea}`) }, filas.filter((f) => marcas.includes(normalizar(f.marca))), registros.filter((r) => marcas.includes(r.marca)));
    // Los años fijados en la definición también recortan: fuera de ellos no hay anuncios cerca y el precio salta.
    if (d.anios) for (const v of lista) v.valores = Object.fromEntries(Object.entries(v.valores).filter(([a]) => a >= d.anios[0] && a <= d.anios[1]));
    informe.push({ clave: `${d.marca}|${d.linea}`, versiones: lista.length, matriculas: n });
    if (!lista.length) continue;
    cubiertas.add(`${d.marca}|${d.linea}`);
    salida.push(...lista.sort((a, b) => b.vistas - a.vistas || b.hasta - a.hasta || a.version.localeCompare(b.version, 'es', { numeric: true })).map(aReferencia));
  }
  // Lo que no cruza (motos de hasta 125 cc, que no pagan impuesto y no salen en la tabla) se conserva como estaba.
  for (const r of previas) if (esPropia(r) && !cubiertas.has(`${r.marca}|${r.linea}`)) salida.push(r);
  const usados = new Set();
  for (const r of salida) {
    if (esPropia(r)) { usados.add(r.id); continue; }
    const base = crearId(r.marca, r.linea, r.version);
    let id = base;
    if (usados.has(id)) id = `${base}-${crearId(r.combustible)}`;
    for (let i = 2; usados.has(id); i++) id = `${base}-${i}`;
    usados.add(id);
    r.id = id;
  }
  salida.sort((a, b) => a.marca.localeCompare(b.marca, 'es') || a.linea.localeCompare(b.linea, 'es', { numeric: true }));
  return { salida, informe };
}

export const serializar = (lista) => `[\n${lista.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [carpeta, opcion] = process.argv.slice(2);
  if (!carpeta) { console.error('Falta la carpeta con las fuentes. Mira docs/METODOLOGIA.md, sección "De dónde salen las versiones y los precios".'); process.exit(1); }
  const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
  const datos = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
  const tablas = json(path.join(carpeta, 'tablas.json'));
  const matriculas = ['x9pp-pcn5', 'em3d-hmim'].flatMap((x) => json(path.join(carpeta, `p_${x}.json`)));
  for (const modo of ['carros', 'motos']) {
    const destino = path.join(datos, `${modo}.json`);
    const { salida, informe } = construir({ tablas, matriculas, previas: json(destino), modo });
    const oficiales = salida.filter((r) => !esPropia(r)).length;
    console.log(`${modo}: ${oficiales} versiones oficiales y ${salida.length - oficiales} de anuncios o de ejemplo.`);
    console.log(informe.map((i) => `${i.clave} ${i.versiones} (${i.matriculas})`).join(' · '));
    if (opcion === '--escribir') writeFileSync(destino, serializar(salida));
  }
}
