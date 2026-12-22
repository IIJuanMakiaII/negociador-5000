#!/usr/bin/env node
// Valida los JSON de data/. Uso: node scripts/validate-data.mjs [carpeta]
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { validarConfig, validarEntusiastas, validarReferencias } from '../js/data.js';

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
for (const modo of ['carros', 'motos']) {
  const referencias = await leer(modo);
  const entusiastas = await leer(`enthusiast_${modo}`);
  if (referencias) errores.push(...validarReferencias(referencias, modo, anioActual));
  if (Array.isArray(referencias) && entusiastas) errores.push(...validarEntusiastas(entusiastas, referencias, modo));
  if (Array.isArray(referencias)) {
    const ejemplos = referencias.filter((r) => r?.es_ejemplo === true).length;
    resumen.push(`${modo}: ${referencias.length} referencias, ${ejemplos} de ejemplo`);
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
