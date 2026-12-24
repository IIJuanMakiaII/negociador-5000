// Del avalúo oficial al precio que piden en la calle. Funciones puras, sin DOM.
// data/factores_mercado.json lo genera scripts/calibrar-mercado.mjs con anuncios reales.

import { redondear } from './calc.js';

/** Fuera de este rango, un factor es un error de datos. Hay avalúos oficiales hasta seis veces por debajo de la calle. */
export const FACTOR_CREIBLE = [0.4, 7];
const creible = (x) => x?.factor >= FACTOR_CREIBLE[0] && x.factor <= FACTOR_CREIBLE[1];

const claveLinea = (r) => `${r.marca}|${r.linea}`;

/** Factor de la versión si tiene suficientes anuncios; si no, el de su línea; si tampoco, el general del modo. */
export function factorDe(referencia, { general, propios }) {
  const version = propios?.versiones?.[referencia.id];
  if (creible(version)) return { ...version, de: 'version' };
  const linea = propios?.lineas?.[claveLinea(referencia)];
  return creible(linea) ? { ...linea, de: 'linea' } : { factor: general, anuncios: null, de: 'general' };
}

/**
 * Agrega a cada referencia `precios_cop`, el precio de mercado estimado de cada año, que es lo que muestra la app.
 * `valores_cop` queda intacto: es el avalúo con el que se calcula el impuesto.
 */
export function conMercado(referencias, { general, propios = null, redondeo }) {
  return referencias.map((r) => {
    if (r.es_ejemplo || r.base_valor === 'anuncios') return { ...r, precios_cop: r.valores_cop };
    const { factor, anuncios, de } = factorDe(r, { general, propios });
    return {
      ...r, factor_mercado: factor, factor_anuncios: anuncios, factor_de: de, dudosa: propios?.dudosas?.includes(r.id) ?? false,
      precios_cop: Object.fromEntries(Object.entries(r.valores_cop).map(([anio, v]) => [anio, redondear(v * factor, redondeo)])),
    };
  });
}

export function validarFactores(factores, referencias) {
  if (!factores || typeof factores !== 'object') return ['factores_mercado: no es un objeto'];
  const errores = [];
  for (const modo of ['carros', 'motos']) {
    const grupos = { lineas: [claveLinea, factores.minimo_linea], versiones: [(r) => r.id, factores.minimo_version] };
    for (const id of factores[modo]?.dudosas ?? []) if (!referencias[modo].some((r) => r.id === id)) errores.push(`factores_mercado.${modo}.dudosas: "${id}" no existe`);
    for (const [grupo, [clave, minimo]] of Object.entries(grupos)) {
      const existen = new Set(referencias[modo].map(clave));
      if (!factores[modo]?.[grupo] || !(minimo > 0)) errores.push(`factores_mercado.${modo}: falta "${grupo}" o su mínimo de anuncios`);
      for (const [k, x] of Object.entries(factores[modo]?.[grupo] ?? {})) {
        const donde = `factores_mercado.${modo}.${grupo}["${k}"]`;
        if (!existen.has(k)) errores.push(`${donde}: no existe en ${modo}.json`);
        if (!creible(x)) errores.push(`${donde}: el factor debe estar entre 0,4 y 7`);
        if (!(Number.isInteger(x?.anuncios) && x.anuncios >= minimo)) errores.push(`${donde}: tiene menos anuncios que el mínimo`);
      }
    }
  }
  return errores;
}
