// Cuánto piden en los anuncios por cada peso de avalúo. Uso: node scripts/calibrar-mercado.mjs
// Lee data/muestra_mercado.json y reporta la mediana por modo; el resultado se copia a mano a data/config.json.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calcularAjusteKm } from '../js/calc.js';

export function mediana(numeros) {
  const n = [...numeros].sort((a, b) => a - b);
  const m = Math.floor(n.length / 2);
  return !n.length ? null : n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2;
}

/**
 * Relación entre lo que piden y el avalúo ya ajustado por kilometraje, que es lo que calcula la app.
 * Si el anuncio no deja clara la versión, `ids` trae las posibles y se usa la mediana de sus avalúos.
 */
export function relaciones(anuncios, referencias, ajuste) {
  const porId = new Map(referencias.map((r) => [r.id, r]));
  return anuncios.map((a) => {
    const avaluos = a.ids.map((id) => porId.get(id)?.valores_cop[a.anio]);
    if (avaluos.some((v) => !(v > 0))) throw new Error(`Sin avalúo de ${a.anio} para ${a.ids.join(', ')}`);
    return { ...a, relacion: a.precio / (mediana(avaluos) * (1 + ajuste(a))) };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const leer = (n) => JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', `${n}.json`), 'utf8'));
  const { fecha, carros, motos } = leer('muestra_mercado');
  const config = leer('config');
  for (const [modo, anuncios] of Object.entries({ carros, motos })) {
    const ajuste = ({ anio, km }) => calcularAjusteKm({
      km, anio, anioActual: Number(fecha.slice(0, 4)), kmPorAnio: config[`km_esperados_por_anio_${modo.slice(0, -1)}`].valor,
      ajustePorKm: config.ajuste_por_km.valor[modo], tope: config.tope_ajuste_km.valor,
    }).pct;
    const r = relaciones(anuncios, leer(modo), ajuste);
    const porLinea = Map.groupBy(r, (x) => x.linea);
    for (const [linea, xs] of porLinea) console.log(modo, linea, xs.length, mediana(xs.map((x) => x.relacion)).toFixed(2), xs.map((x) => x.relacion.toFixed(2)).join(' '));
    console.log(`${modo}: ${r.length} anuncios de ${porLinea.size} líneas; mediana de líneas ${mediana([...porLinea.values()].map((xs) => mediana(xs.map((x) => x.relacion)))).toFixed(2)}`);
  }
}
