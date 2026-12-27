#!/usr/bin/env node
// Valida los JSON de data/. Uso: node scripts/validate-data.mjs [carpeta]
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { conMercado, validarFactores } from '../js/mercado.js';
import { validarComparables } from '../js/comparables.js';
import { claveFoto, validarConfig, validarEntusiastas, validarFotos, lineasSinFoto, validarReferencias } from '../js/data.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const carpeta = path.resolve(process.argv[2] ?? path.join(RAIZ, 'data'));
const anioActual = new Date().getFullYear();
const errores = [];

async function leer(nombre) {
  try {
    return JSON.parse(await readFile(path.join(carpeta, `${nombre}.json`), 'utf8'));
  } catch (e) {
    errores.push(`${nombre}.json: ${e.code === 'ENOENT' ? 'no existe' : `no se pudo leer (${e.message})`}`);
    return null;
  }
}

const config = await leer('config');
if (config) errores.push(...validarConfig(config));

const resumen = [];
const factores = await leer('factores_mercado');
const comparables = await leer('comparables');
if (comparables) errores.push(...validarComparables(comparables));
const listas = {};
const fotos = await leer('fotos');
const fotosAnuncios = await leer('fotos_anuncios');
if (fotos) {
  errores.push(...validarFotos(fotos));
  for (const f of [...Object.values(fotos.carros ?? {}), ...Object.values(fotos.motos ?? {}), ...(fotos.portada ? Object.values(fotos.portada) : [])]) {
    if (!existsSync(path.join(RAIZ, 'img', f.archivo))) errores.push(`fotos: no existe img/${f.archivo}`);
  }
}
for (const modo of ['carros', 'motos']) {
  const referencias = await leer(modo);
  const entusiastas = await leer(`enthusiast_${modo}`);
  if (referencias) errores.push(...validarReferencias(referencias, modo, anioActual));
  if (Array.isArray(referencias)) listas[modo] = referencias;
  if (Array.isArray(referencias) && entusiastas && config && factores) {
    const conPrecio = conMercado(referencias, { general: config.factor_avaluo_mercado?.valor?.[modo], propios: factores[modo], comparables: comparables?.[modo], redondeo: config.redondeo_cop?.valor });
    errores.push(...validarEntusiastas(entusiastas, conPrecio, modo));
    const con = (de) => conPrecio.filter((r) => Object.values(r.comparables ?? {}).some((e) => e.de === de)).length;
    resumen.push(`${modo}: ${con('version')} versiones con mediana de sus anuncios, ${conPrecio.filter((r) => !r.comparables).length} sin ninguna, solo con estimación`);
  }
  if (Array.isArray(referencias)) {
    const ejemplos = referencias.filter((r) => r?.es_ejemplo === true).length;
    const lineas = [...new Set(referencias.map(claveFoto))];
    const sinFoto = lineasSinFoto(referencias, modo, fotos, fotosAnuncios);
    if (sinFoto.length) errores.push(`${modo}: líneas sin foto, no pueden quedar en el catálogo: ${sinFoto.join(', ').replaceAll('|', ' ')}`);
    resumen.push(`${modo}: ${referencias.length} referencias, ${ejemplos} de ejemplo; ${lineas.length} líneas, ${sinFoto.length} sin foto`);
  }
}

if (factores && listas.carros && listas.motos) {
  errores.push(...validarFactores(factores, listas));
  for (const modo of ['carros', 'motos']) {
    const total = new Set(listas[modo].filter((r) => r.base_valor !== 'anuncios').map(claveFoto));
    resumen.push(`${modo}: ${Object.keys(factores[modo]?.lineas ?? {}).length} de ${total.size} líneas y ${Object.keys(factores[modo]?.versiones ?? {}).length} versiones con factor propio de anuncios`);
  }
}

if (errores.length) {
  console.error(`✗ ${errores.length} error(es) en ${carpeta}:`);
  for (const e of errores) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('✓ Datos válidos');
for (const r of resumen) console.log(`  ${r}`);
if (config) {
  const estimados = Object.values(config).filter((p) => !p.verificado).length;
  console.log(`  config: ${Object.keys(config).length} parámetros, ${estimados} sin verificar`);
}
