#!/usr/bin/env node
// Convierte una plantilla CSV (Excel) a data/carros.json o data/motos.json.
// Uso: node scripts/csv-to-json.mjs <carros|motos> [archivo.csv] [--factor=1000] [--salida=ruta.json] [--forzar]
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { validarEntusiastas, validarReferencias } from '../js/data.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OBLIGATORIAS = ['marca', 'linea', 'version', 'tipo', 'cilindraje_cc', 'combustible', 'fuente', 'es_ejemplo'];

/** Excel guarda en UTF-8 (con o sin BOM) o en Windows-1252, según la opción elegida. */
export function decodificar(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes); // TextDecoder quita el BOM
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export function detectarSeparador(encabezado) {
  const contar = (s) => encabezado.split(s).length;
  return [';', '\t', ','].reduce((mejor, s) => (contar(s) > contar(mejor) ? s : mejor), ';');
}

/** Devuelve [{ fila, celdas }] con el número de fila del archivo. Respeta comillas y saltos dentro de ellas. */
export function leerCsv(texto) {
  let contenido = texto.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  let linea = 1;
  let separador;
  const directiva = contenido.match(/^sep=(.)\n/i);
  if (directiva) {
    separador = directiva[1];
    contenido = contenido.slice(directiva[0].length);
    linea = 2;
  } else {
    separador = detectarSeparador(contenido.split('\n', 1)[0]);
  }
  const filas = [];
  let celdas = [], celda = '', comillas = false, inicio = linea;
  const cerrarFila = () => {
    celdas.push(celda.trim());
    if (celdas.some((c) => c !== '')) filas.push({ fila: inicio, celdas });
    celdas = []; celda = '';
  };
  for (let i = 0; i < contenido.length; i++) {
    const c = contenido[i];
    if (c === '\n') linea++;
    if (comillas) {
      if (c === '"' && contenido[i + 1] === '"') { celda += '"'; i++; }
      else if (c === '"') comillas = false;
      else celda += c;
    } else if (c === '"' && celda.trim() === '') { comillas = true; celda = ''; }
    else if (c === separador) { celdas.push(celda.trim()); celda = ''; }
    else if (c === '\n') { cerrarFila(); inicio = linea; }
    else celda += c;
  }
  if (comillas) throw new Error(`Fila ${inicio}: hay unas comillas sin cerrar`);
  cerrarFila();
  return filas;
}

/** Números al estilo colombiano: "45.500.000", "45500000,50", "$ 45.500.000". NaN si no se entiende. */
export function leerNumero(texto) {
  const t = String(texto).replace(/[$\s\u00A0]/g, '');
  if (t === '') return null;
  if (/^-?\d+$/.test(t)) return Number(t);
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replaceAll('.', '').replace(',', '.'));
  if (/^-?\d+,\d+$/.test(t)) return Number(t.replace(',', '.'));
  if (/^-?\d{1,3}(,\d{3}){2,}(\.\d+)?$/.test(t)) return Number(t.replaceAll(',', ''));
  if (/^-?\d+\.\d+$/.test(t)) return Number(t);
  return NaN;
}

const sinTildes = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const crearId = (...partes) =>
  sinTildes(partes.join(' ')).toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '');

const leerBooleano = (texto) => {
  const t = sinTildes(texto).toLowerCase();
  if (['si', 's', 'true', 'verdadero', '1'].includes(t)) return true;
  if (['no', 'n', 'false', 'falso', '0'].includes(t)) return false;
  return undefined;
};

export function convertir(texto, modo, { factor = 1, anioActual }) {
  const [encabezado, ...filas] = leerCsv(texto);
  if (!encabezado) return { referencias: [], errores: ['El archivo está vacío'] };
  const columnas = encabezado.celdas.map((c) => sinTildes(c).toLowerCase().replace(/\s+/g, '_'));
  const errores = OBLIGATORIAS.filter((c) => !columnas.includes(c)).map((c) => `Fila ${encabezado.fila}: falta la columna "${c}"`);
  const repetidas = columnas.filter((c, i) => c && columnas.indexOf(c) !== i);
  for (const c of new Set(repetidas)) errores.push(`Fila ${encabezado.fila}: la columna "${c}" está repetida`);
  const anios = columnas.filter((c) => /^\d{4}$/.test(c));
  if (!anios.length) errores.push(`Fila ${encabezado.fila}: no hay columnas de año (por ejemplo 2020)`);
  const conocidas = ['id', 'nota', ...OBLIGATORIAS, ...anios];
  for (const c of columnas) if (c && !conocidas.includes(c)) errores.push(`Fila ${encabezado.fila}: no reconozco la columna "${c}"`);
  if (errores.length) return { referencias: [], errores };
  if (!filas.length) return { referencias: [], errores: ['El archivo no tiene filas de datos'] };

  const referencias = [];
  const ids = new Map();
  for (const { fila, celdas } of filas) {
    const error = (m) => errores.push(`Fila ${fila}: ${m}`);
    if (celdas.length > columnas.length && celdas.slice(columnas.length).some(Boolean)) error('tiene más celdas que el encabezado');
    const dato = (c) => celdas[columnas.indexOf(c)] ?? '';
    const valores_cop = {};
    for (const anio of anios) {
      const valor = leerNumero(dato(anio));
      if (valor === null) continue;
      if (Number.isNaN(valor)) error(`el valor de ${anio} no es un número: "${dato(anio)}"`);
      else valores_cop[anio] = Math.round(valor * factor);
    }
    const cc = leerNumero(dato('cilindraje_cc'));
    if (cc === null || Number.isNaN(cc)) error(`cilindraje_cc no es un número: "${dato('cilindraje_cc')}"`);
    const esEjemplo = leerBooleano(dato('es_ejemplo'));
    if (esEjemplo === undefined) error(`es_ejemplo debe ser "sí" o "no", no "${dato('es_ejemplo')}"`);
    const r = {
      id: dato('id') || crearId(dato('marca'), dato('linea'), dato('version')),
      marca: dato('marca'), linea: dato('linea'), version: dato('version'), tipo: dato('tipo'),
      cilindraje_cc: Number.isFinite(cc) ? cc : 1, combustible: dato('combustible'),
      valores_cop, fuente: dato('fuente'), es_ejemplo: esEjemplo ?? true,
    };
    if (dato('base_valor')) r.base_valor = dato('base_valor').toLowerCase();
    if (dato('nota')) r.nota = dato('nota');
    if (ids.has(r.id)) error(`el id "${r.id}" ya está en la fila ${ids.get(r.id)}`);
    ids.set(r.id, fila);
    for (const e of validarReferencias([r], modo, anioActual)) error(e.replace(/^[^:]+: /, ''));
    referencias.push(r);
  }
  return { referencias, errores };
}

async function principal(args) {
  const posicionales = args.filter((a) => !a.startsWith('--'));
  const opcion = (n) => args.find((a) => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=');
  const [modo, archivo] = posicionales;
  if (!['carros', 'motos'].includes(modo)) throw new Error('Indica el modo: carros o motos');
  const factor = Number(opcion('factor') ?? 1);
  if (!(factor > 0)) throw new Error('--factor debe ser un número mayor que 0');
  const origen = path.resolve(archivo ?? path.join(RAIZ, 'data-templates', `plantilla_${modo}.csv`));
  const salida = path.resolve(opcion('salida') ?? path.join(RAIZ, 'data', `${modo}.json`));

  const { referencias, errores } = convertir(decodificar(await readFile(origen)), modo, { factor, anioActual: new Date().getFullYear() });
  if (errores.length) {
    throw new Error(`${errores.length} error(es) en ${origen}. No se escribió nada:\n${errores.map((e) => `  - ${e}`).join('\n')}`);
  }
  const entusiastas = JSON.parse(await readFile(path.join(RAIZ, 'data', `enthusiast_${modo}.json`), 'utf8'));
  const rotos = validarEntusiastas(entusiastas, referencias, modo);
  if (rotos.length && !args.includes('--forzar')) {
    throw new Error(`Estos datos dejarían rota la escalera de entusiastas. No se escribió nada:\n${rotos.map((e) => `  - ${e}`).join('\n')}\n` +
      `Agrega esas referencias al CSV, o usa --forzar y luego corrige data/enthusiast_${modo}.json.`);
  }
  await writeFile(salida, `${JSON.stringify(referencias, null, 2)}\n`);
  console.log(`✓ ${referencias.length} referencias escritas en ${salida}`);
  if (rotos.length) console.log(`! Corrige data/enthusiast_${modo}.json: ${rotos.length} problema(s). Míralos con npm run validate.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal(process.argv.slice(2)).catch((e) => { console.error(`✗ ${e.message}`); process.exit(1); });
}
