// Agrega al catálogo las motos de MOTOS_SIN_AVALUO (125 cc o menos) con el precio de sus anuncios.
// Uso: node scripts/motos-sin-avaluo.mjs [--escribir]
// Lee los anuncios locales de scraper/ (los limpia scripts/ingerir-anuncios.mjs) y no toca las motos que ya están en data/motos.json.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearId } from './csv-to-json.mjs';
import { serializar } from './cruzar-versiones.mjs';
import { ejecutar } from './ingerir-anuncios.mjs';
import { MOTOS_SIN_AVALUO } from './lineas.mjs';
import { ajusteMoto, valoresPorAnio } from './precios-anuncios.mjs';

/** Con menos anuncios que estos no hay precio que mostrar. */
const MINIMO = 5;

export function referenciasDe(lineas, anuncios, { fecha, ajuste, redondeo }) {
  return lineas.flatMap(([marca, linea, tipo, cc]) => {
    const suyos = anuncios.filter((a) => a.tipo === 'motos' && a.marca === marca && a.linea === linea);
    if (suyos.length < MINIMO) return [];
    const sitios = [...new Set(suyos.map((a) => ({ CarroYa: 'CarroYa', MercadoLibre: 'Mercado Libre' })[a.fuente] ?? a.fuente))].sort();
    return [{
      id: crearId(marca, linea, 'Estándar'), marca, linea, version: 'Estándar', tipo, cilindraje_cc: cc, combustible: 'gasolina', valores_cop: valoresPorAnio(suyos, ajuste, redondeo),
      fuente: `Precios pedidos en anuncios de ${sitios.join(' y ')}, leídos el ${fecha}`, es_ejemplo: false, base_valor: 'anuncios', anuncios: suyos.length,
    }];
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const leer = (n) => JSON.parse(readFileSync(path.join(raiz, `data/${n}.json`), 'utf8'));
  const config = leer('config');
  const motos = leer('motos');
  const { anuncios, fecha } = ejecutar(raiz, { masLineas: MOTOS_SIN_AVALUO.map(([marca, linea]) => ({ marca, linea, tipo: 'motos' })) });
  const estan = new Set(motos.map((r) => `${r.marca}|${r.linea}`));
  const nuevas = referenciasDe(MOTOS_SIN_AVALUO, anuncios, { fecha, ajuste: ajusteMoto(config, fecha), redondeo: config.redondeo_cop.valor }).filter((r) => !estan.has(`${r.marca}|${r.linea}`));
  for (const r of nuevas) console.log(r.id, `(${r.anuncios})`, JSON.stringify(r.valores_cop));
  const orden = (a, b) => a.marca.localeCompare(b.marca, 'es') || a.linea.localeCompare(b.linea, 'es', { numeric: true });
  if (process.argv.includes('--escribir')) writeFileSync(path.join(raiz, 'data/motos.json'), serializar([...motos, ...nuevas].sort(orden)));
}
