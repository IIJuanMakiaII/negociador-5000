// Cuánto piden en los anuncios por cada peso de avalúo, por versión y por línea.
// Uso: node scripts/calibrar-mercado.mjs [--escribir]
// Lee data/muestra_mercado.json. Con --escribir actualiza data/factores_mercado.json y el factor general de data/config.json.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calcularAjusteKm } from '../js/calc.js';
import { claveFoto } from '../js/data.js';
import { FACTOR_CREIBLE, factorDe, preciosDe } from '../js/mercado.js';

/**
 * Con menos anuncios que estos, la versión usa el factor de su línea y la línea usa el general.
 * Con dos anuncios el error mediano ya es menor que el del general (medido con esta misma muestra).
 */
export const MINIMO_LINEA = 2;
export const MINIMO_VERSION = 3;
/** Fuera de este rango casi siempre hay un error en el anuncio (un cero de más, la cuota inicial). El tope es alto porque el avalúo de algunas líneas viejas está muy por debajo de la calle. */
export const RELACION_CREIBLE = FACTOR_CREIBLE;

/**
 * Algunas versiones tienen un avalúo muy por debajo de sus hermanas, aunque en la calle cuestan parecido.
 * Bajo esta proporción, un anuncio que no aclara la versión se compara con el avalúo de cada una y no con la mediana.
 */
export const AVALUO_RARO = 0.7;

/**
 * Corrección por año: cada línea se compara con sus anuncios de ese año y los vecinos. Con pocos anuncios pesa poco (n / (n + PESO_ANIO)).
 * Elegidos por validación cruzada: bajan de 81 a 54 los años de una línea que quedaban a más de 15 % de lo que piden.
 */
export const VENTANA_ANIO = 1;
export const MINIMO_ANIO = 2;
export const PESO_ANIO = 3;
export const MINIMO_RANGO = 5;

const dos = (n) => Math.round(n * 100) / 100;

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
    const esperado = mediana(avaluos);
    const relacion = a.precio / (esperado * (1 + ajuste(a)));
    return { ...a, relacion, porId: Object.fromEntries(a.ids.map((id, i) => [id, avaluos[i] < esperado * AVALUO_RARO ? relacion * esperado / avaluos[i] : relacion])) };
  });
}

/** Mediana de cada grupo con anuncios suficientes, ordenados por nombre. */
const porGrupo = (pares, minimo) => Object.fromEntries([...Map.groupBy(pares, ([clave]) => clave)]
  .filter(([, xs]) => xs.length >= minimo)
  .map(([clave, xs]) => [clave, { factor: dos(mediana(xs.map(([, r]) => r))), anuncios: xs.length }])
  .sort(([a], [b]) => a.localeCompare(b, 'es', { numeric: true })));

/**
 * Factor de cada versión y de cada línea con anuncios suficientes, y factor general: la mediana entre líneas,
 * para que las más anunciadas no manden. Si una versión tiene suficientes anuncios que la nombran, usa solo esos;
 * si no, también cuentan los que no aclaran la versión y podrían ser ella.
 */
export function factores(conRelacion, { minimoLinea = MINIMO_LINEA, minimoVersion = MINIMO_VERSION } = {}) {
  const creibles = conRelacion.filter((x) => x.relacion >= RELACION_CREIBLE[0] && x.relacion <= RELACION_CREIBLE[1]);
  const lineas = porGrupo(creibles.map((x) => [x.linea, x.relacion]), minimoLinea);
  const pares = (xs) => xs.flatMap((x) => x.ids.map((id) => [id, x.porId?.[id] ?? x.relacion]));
  const versiones = { ...porGrupo(pares(creibles), minimoVersion), ...porGrupo(pares(creibles.filter((x) => x.ids.length === 1)), minimoVersion) };
  return { general: dos(mediana(Object.values(lineas).map((x) => x.factor))), lineas, versiones, descartados: conRelacion.length - creibles.length };
}

/** Por línea y año: cuánto se aparta lo que piden de avalúo × factor, y entre qué precios (llevados al kilometraje normal) se mueve. */
export function correccionPorAnio(conRelacion, referencias, ajuste, { general, lineas, versiones }) {
  const porId = new Map(referencias.map((r) => [r.id, r]));
  const base = (id, anio) => porId.get(id).valores_cop[anio] * factorDe(porId.get(id), { general, propios: { lineas, versiones } }).factor;
  const creibles = conRelacion.filter((x) => x.relacion >= RELACION_CREIBLE[0] && x.relacion <= RELACION_CREIBLE[1])
    .map((a) => ({ linea: a.linea, anio: a.anio, precio: a.precio / (1 + ajuste(a)), esperado: mediana(a.ids.map((id) => base(id, a.anio))) }));
  const aniosDeLinea = Map.groupBy(referencias.flatMap((r) => Object.keys(r.valores_cop).map((a) => [claveFoto(r), Number(a)])), ([l]) => l);
  return Object.fromEntries([...Map.groupBy(creibles, (x) => x.linea)].sort(([a], [b]) => a.localeCompare(b, 'es', { numeric: true })).map(([linea, xs]) => {
    const anios = [...new Set(aniosDeLinea.get(linea).map(([, a]) => a))].sort((a, b) => a - b);
    return [linea, Object.fromEntries(anios.flatMap((anio) => {
      const cerca = xs.filter((x) => Math.abs(x.anio - anio) <= VENTANA_ANIO).map((x) => x.precio / x.esperado);
      if (cerca.length < MINIMO_ANIO) return [];
      const propios = xs.filter((x) => x.anio === anio).map((x) => x.precio);
      const factor = dos(1 + (mediana(cerca) - 1) * cerca.length / (cerca.length + PESO_ANIO));
      return [[anio, { factor, ...(propios.length >= MINIMO_RANGO && { rango: [Math.min(...propios), Math.max(...propios)].map((p) => Math.round(p / 1e4) * 1e4) }) }]];
    }))];
  }).filter(([, x]) => Object.keys(x).length));
}

/**
 * Versiones sin anuncios propios cuyo precio calculado se sale de lo que piden por su línea en ese mismo año
 * (al menos 5 anuncios, con 15 % de margen; si ese año no los tiene, se suman los de los años vecinos). Su avalúo no guarda proporción con la calle, así que el veredicto queda provisional.
 */
export function dudosas(anuncios, referencias, ajuste, { general, lineas, versiones, anios }) {
  const porId = new Map(referencias.map((r) => [r.id, r]));
  const grupos = Map.groupBy(anuncios, (a) => `${claveFoto(porId.get(a.ids[0]))}|${a.anio}`);
  return referencias.filter((r) => !versiones[r.id] && lineas[claveFoto(r)] && Object.entries(preciosDe(r, { general, propios: { lineas, versiones, anios } })).some(([anio, precio]) => {
    const de = (a) => (grupos.get(`${claveFoto(r)}|${a}`) ?? []).map((x) => x.precio / (1 + ajuste(x)));
    const delAnio = de(Number(anio));
    const precios = delAnio.length >= 5 ? delAnio : [-1, 0, 1].flatMap((d) => de(Number(anio) + d));
    return precios.length >= 5 && (precio < Math.min(...precios) * 0.85 || precio > Math.max(...precios) * 1.15);
  })).map((r) => r.id);
}

export const ajusteDe = (config, modo, fecha) => ({ anio, km }) => (km === null ? 0 : calcularAjusteKm({
  km, anio, anioActual: Number(fecha.slice(0, 4)), kmPorAnio: config[`km_esperados_por_anio_${modo.slice(0, -1)}`].valor,
  ajustePorKm: config.ajuste_por_km.valor[modo], tope: config.tope_ajuste_km.valor,
}).pct);

export function calibrar({ muestra, config, referencias, modo }) {
  const linea = new Map(referencias.map((r) => [r.id, claveFoto(r)]));
  const anuncios = muestra[modo].map((a) => ({ ...a, linea: linea.get(a.ids[0]) }));
  const ajuste = ajusteDe(config, modo, muestra.fecha);
  const conRelacion = relaciones(anuncios, referencias, ajuste);
  const r = factores(conRelacion);
  r.anios = correccionPorAnio(conRelacion, referencias, ajuste, r);
  return { ...r, dudosas: dudosas(anuncios, referencias, ajuste, r) };
}

const unaPorLinea = (o) => `{\n${Object.entries(o).map(([k, v]) => `      ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n    }`;
const bloque = ({ lineas, versiones, anios, dudosas: lista }) => `{\n    "lineas": ${unaPorLinea(lineas)},\n    "versiones": ${unaPorLinea(versiones)},\n    "anios": ${unaPorLinea(anios)},\n    "dudosas": ${JSON.stringify(lista, null, 6).replace(/\n]$/, '\n    ]')}\n  }`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const datos = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
  const leer = (n) => JSON.parse(readFileSync(path.join(datos, `${n}.json`), 'utf8'));
  const [muestra, config] = [leer('muestra_mercado'), leer('config')];
  const r = Object.fromEntries(['carros', 'motos'].map((modo) => [modo, calibrar({ muestra, config, referencias: leer(modo), modo })]));
  for (const modo of ['carros', 'motos']) {
    for (const [l, x] of Object.entries(r[modo].lineas)) console.log(modo, l, x.factor, `(${x.anuncios})`);
    console.log(`${modo}: general ${r[modo].general}; ${Object.keys(r[modo].lineas).length} líneas y ${Object.keys(r[modo].versiones).length} versiones con factor propio; ${muestra[modo].length} anuncios, ${r[modo].descartados} descartados por increíbles`);
  }
  if (process.argv.includes('--escribir')) {
    writeFileSync(path.join(datos, 'factores_mercado.json'), `{\n  "fecha": ${JSON.stringify(muestra.fecha)},\n  "minimo_linea": ${MINIMO_LINEA},\n  "minimo_version": ${MINIMO_VERSION},\n  "nota": "Lo genera scripts/calibrar-mercado.mjs. Precio pedido en anuncios dividido por el avalúo ajustado por kilometraje, mediana por línea y por versión. En anios, la corrección de cada línea en ese año y el rango de lo que piden, llevado al kilometraje normal.",\n  "carros": ${bloque(r.carros)},\n  "motos": ${bloque(r.motos)}\n}\n`);
    config.factor_avaluo_mercado.valor = { carros: r.carros.general, motos: r.motos.general };
    writeFileSync(path.join(datos, 'config.json'), `${JSON.stringify(config, null, 2)}\n`);
  }
}
