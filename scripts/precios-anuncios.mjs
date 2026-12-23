// Precio de las motos que no salen en la tabla oficial (125 cc o menos), a partir de anuncios reales.
// Uso: node scripts/precios-anuncios.mjs [--escribir]
// Lee `motos_125` de data/muestra_mercado.json y actualiza esas referencias en data/motos.json.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calcularAjusteKm, redondear } from '../js/calc.js';
import { mediana } from './calibrar-mercado.mjs';
import { serializar } from './cruzar-versiones.mjs';

/** Junta años vecinos (promedio ponderado por número de anuncios) hasta que un modelo más viejo no valga más que uno más nuevo. */
export function sinInversiones(puntos) {
  const bloques = [];
  for (const { anio, valor, n } of [...puntos].sort((a, b) => a.anio - b.anio)) {
    bloques.push({ anios: [anio], valor, n });
    while (bloques.length > 1 && bloques.at(-2).valor > bloques.at(-1).valor) {
      const b = bloques.pop();
      const a = bloques.pop();
      bloques.push({ anios: [...a.anios, ...b.anios], valor: (a.valor * a.n + b.valor * b.n) / (a.n + b.n), n: a.n + b.n });
    }
  }
  return bloques.flatMap((b) => b.anios.map((anio) => ({ anio, valor: b.valor })));
}

/** Valor por año de una línea: precios llevados al kilometraje esperado, mediana de cada año y sin inversiones. Solo años con anuncio. */
export function valoresPorAnio(anuncios, ajuste, redondeo) {
  const porAnio = Map.groupBy(anuncios, (a) => a.anio);
  const puntos = [...porAnio].map(([anio, xs]) => ({
    anio, n: xs.length, valor: mediana(xs.map((a) => a.precio / (1 + (a.km === null ? 0 : ajuste(a))))),
  }));
  return Object.fromEntries(sinInversiones(puntos).map(({ anio, valor }) => [anio, redondear(valor, redondeo)]));
}

/** "CarroYa, TuCarro y VendeTuNave". Los primeros anuncios no guardaron el sitio: eran de TuCarro y Mercado Libre. */
function sitiosDe(anuncios) {
  const sitios = [...new Set(anuncios.flatMap((a) => a.sitio ?? ['TuCarro', 'Mercado Libre']))].sort();
  return new Intl.ListFormat('es', { type: 'conjunction' }).format(sitios);
}

export function aplicar(motos, { fecha, anuncios }, ajuste, redondeo) {
  const porId = Map.groupBy(anuncios, (a) => a.id);
  for (const id of porId.keys()) if (!motos.some((r) => r.id === id)) throw new Error(`No existe la moto ${id}`);
  return motos.map((r) => {
    const suyos = porId.get(r.id);
    if (!suyos) return r;
    const { nota, ...resto } = r;
    return {
      ...resto, valores_cop: valoresPorAnio(suyos, ajuste, redondeo), base_valor: 'anuncios', anuncios: suyos.length,
      fuente: `Precios pedidos en anuncios de ${sitiosDe(suyos)}, leídos el ${fecha}`, es_ejemplo: false,
    };
  });
}

/** Mismo ajuste por kilometraje que usa la app, con el año de la muestra. */
export const ajusteMoto = (config, fecha) => ({ anio, km }) => calcularAjusteKm({
  km, anio, anioActual: Number(fecha.slice(0, 4)), kmPorAnio: config.km_esperados_por_anio_moto.valor,
  ajustePorKm: config.ajuste_por_km.valor.motos, tope: config.tope_ajuste_km.valor,
}).pct;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const datos = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
  const leer = (n) => JSON.parse(readFileSync(path.join(datos, `${n}.json`), 'utf8'));
  const config = leer('config');
  const muestra = leer('muestra_mercado').motos_125;
  const motos = aplicar(leer('motos'), muestra, ajusteMoto(config, muestra.fecha), config.redondeo_cop.valor);
  for (const r of motos.filter((x) => x.base_valor === 'anuncios')) console.log(r.id, `(${r.anuncios})`, JSON.stringify(r.valores_cop));
  if (process.argv.includes('--escribir')) writeFileSync(path.join(datos, 'motos.json'), serializar(motos));
}
