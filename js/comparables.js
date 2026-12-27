// Comparables: anuncios del mismo vehículo y lo que dicen del precio. Funciones puras, sin DOM.
// La ingesta resume con ellas data/comparables.json y la página las usa para leerlo.

import { calcularAjusteKm, redondear } from './calc.js';

/** Con menos anuncios que estos, el mismo año no basta y se amplía a los años vecinos. */
export const MINIMO_COMPARABLES = 8;
/** Con menos que estos, ni ampliando, no hay estadística: la app sigue con la estimación por avalúo. */
export const MINIMO_UTIL = 5;
export const VENTANAS = [0, 1, 2];

/** Percentil con interpolación lineal, igual que en una hoja de cálculo (PERCENTIL.INC). */
export function percentil(ordenados, p) {
  if (!ordenados.length) return null;
  const i = (ordenados.length - 1) * p;
  const abajo = Math.floor(i);
  return ordenados[abajo] + (ordenados[Math.min(abajo + 1, ordenados.length - 1)] - ordenados[abajo]) * (i - abajo);
}

export function resumirPrecios(precios) {
  const xs = precios.filter((p) => p > 0).sort((a, b) => a - b);
  if (!xs.length) return null;
  return { n: xs.length, min: xs[0], p25: percentil(xs, 0.25), mediana: percentil(xs, 0.5), p75: percentil(xs, 0.75), max: xs.at(-1) };
}

/** Lleva el precio de un anuncio al año y al kilometraje buscados. Sin kilometraje creíble, solo se corrige el año. */
export function precioEquivalente(a, { anio, km, caida, ajuste }) {
  const pct = (x, k) => (k === null || k === undefined ? 0 : calcularAjusteKm({ km: k, anio: x, ...ajuste }).pct);
  return a.precio / (1 + pct(a.anio, a.km)) * (1 + caida) ** (anio - a.anio) * (1 + pct(anio, km));
}

/**
 * Anuncios de la misma línea, del año buscado o de los vecinos si no alcanzan, cada uno con su precio equivalente.
 * El kilometraje no descarta anuncios: corrige el precio, para no quedarse con dos o tres.
 */
export function buscarComparables(anuncios, { tipo, marca, linea, version = null, anio, km = null }, { caida, ajuste }) {
  const suyos = anuncios.filter((a) => a.tipo === tipo && a.marca === marca && a.linea === linea && (!version || a.versiones?.includes(version)));
  let encontrados = [];
  let ventana = 0;
  for (ventana of VENTANAS) {
    encontrados = suyos.filter((a) => Math.abs(a.anio - anio) <= ventana);
    if (encontrados.length >= MINIMO_COMPARABLES) break;
  }
  return { ventana, anuncios: encontrados.map((a) => ({ ...a, equivalente: precioEquivalente(a, { anio, km, caida, ajuste }) })) };
}

/** Fila compacta del archivo → objeto. */
export const leerFila = (fila) => (fila ? { n: fila[0], ventana: fila[1], min: fila[2], p25: fila[3], mediana: fila[4], p75: fila[5], max: fila[6] } : null);

/** Lleva una estadística, que está al kilometraje normal de su año, al del usuario y a su versión. */
export function escalar(e, factor, multiplo) {
  const r = Object.fromEntries(['min', 'p25', 'mediana', 'p75', 'max'].map((k) => [k, redondear(e[k] * factor, multiplo)]));
  return { ...e, ...r };
}

/** Cuánto se aleja de la mediana lo que piden: 0,12 = 12 % por encima. */
export const diferenciaConMediana = (precio, mediana) => (precio > 0 && mediana > 0 ? precio / mediana - 1 : null);

/** La oferta de apertura nunca baja de esta parte del techo: más abajo casi nadie contesta. Es un supuesto, no un dato. */
export const APERTURA_MINIMA = 0.8;

/**
 * Partes de la mediana para calcularNegociacion: se abre en el cuarto más barato (P25), se apunta a la mitad del camino
 * y no se pasa de la mediana ni de lo que piden. Si ya piden menos que la mediana, todo baja en la misma proporción.
 */
export function factoresDeOferta({ p25, mediana }, precio = null) {
  const techo = precio > 0 ? Math.min(1, precio / mediana) : 1;
  const apertura = techo * Math.min(1, Math.max(APERTURA_MINIMA, p25 / mediana));
  return { apertura, objetivo: (apertura + techo) / 2, techo };
}

/** Años que se usaron: "modelo 2018" o "modelos 2017 a 2019". */
export const aniosUsados = (anio, ventana) => (ventana ? `modelos ${anio - ventana} a ${anio + ventana}` : `modelo ${anio}`);

/**
 * Estadística de una versión en un año. Si no tiene anuncios propios suficientes usa los de toda la línea,
 * salvo que la estimación por avalúo diga que esa versión vale otra cosa: un GTI no cuesta lo que el Golf del medio.
 */
export const LEJOS_DE_LA_LINEA = 0.2;
export function estadisticaDe(linea, version, anio, estimado = null) {
  const propia = leerFila(linea?.versiones?.[version]?.[anio]);
  if (propia) return { ...propia, de: 'version' };
  const general = leerFila(linea?.anios?.[anio]);
  if (!general || (estimado > 0 && Math.abs(estimado / general.mediana - 1) > LEJOS_DE_LA_LINEA)) return null;
  return { ...general, de: 'linea' };
}

/** Vehículo que no está en el catálogo: solo hay anuncios, así que no lleva impuesto ni costo total. */
export function analizarSoloAnuncios(linea, { anio, km, precio }, { ajuste, redondeo }) {
  const fila = leerFila(linea?.anios?.[anio]);
  if (!fila) return null;
  const ajusteKm = km === null || km === undefined ? 0 : calcularAjusteKm({ km, anio, ...ajuste }).pct;
  const e = escalar({ ...fila, de: 'linea' }, 1 + ajusteKm, redondeo);
  const f = factoresDeOferta(e, precio);
  return { estadistica: e, ajusteKm, diferencia: diferenciaConMediana(precio, e.mediana),
    oferta: Object.fromEntries(Object.entries(f).map(([k, x]) => [k, redondear(e.mediana * x, redondeo)])) };
}

export function validarComparables(datos) {
  if (!datos || typeof datos !== 'object') return ['comparables: no es un objeto'];
  const errores = [];
  for (const modo of ['carros', 'motos']) {
    if (!datos[modo] || typeof datos[modo] !== 'object') { errores.push(`comparables.${modo}: falta`); continue; }
    for (const [k, l] of Object.entries(datos[modo])) {
      for (const tabla of [l.anios, ...Object.values(l.versiones ?? {})]) {
        for (const [anio, f] of Object.entries(tabla ?? {})) {
          const [n, ventana, ...precios] = Array.isArray(f) ? f : [];
          if (!(n >= MINIMO_UTIL && VENTANAS.includes(ventana) && precios.length === 5 && precios.every((p, i) => p > 0 && (!i || p >= precios[i - 1])))) errores.push(`comparables.${modo}["${k}"][${anio}]: fila dañada`);
        }
      }
    }
  }
  return errores;
}
