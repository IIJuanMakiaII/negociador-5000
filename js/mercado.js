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

/** Un modelo más nuevo de la misma versión no vale menos: si pasa, los años seguidos que se contradicen quedan en su promedio. */
export function sinRetrocesos(precios) {
  const bloques = [];
  for (const p of precios) {
    bloques.push({ suma: p, n: 1 });
    while (bloques.length > 1 && bloques.at(-2).suma / bloques.at(-2).n > bloques.at(-1).suma / bloques.at(-1).n) {
      const { suma, n } = bloques.pop();
      bloques.at(-1).suma += suma;
      bloques.at(-1).n += n;
    }
  }
  return bloques.flatMap(({ suma, n }) => Array(n).fill(suma / n));
}

/**
 * Precio de cada año, sin redondear: avalúo × factor × corrección de la línea en ese año (`anios`).
 * El precio de una versión con factor propio no se sale de lo que piden por su línea ese año (`rango`, con 5 anuncios o más).
 */
export function preciosDe(referencia, { general, propios }) {
  const { factor, de } = factorDe(referencia, { general, propios });
  const porAnio = propios?.anios?.[claveLinea(referencia)] ?? {};
  const anios = Object.keys(referencia.valores_cop).sort((a, b) => a - b);
  const precios = anios.map((anio) => {
    const { factor: correccion = 1, rango } = porAnio[anio] ?? {};
    const precio = referencia.valores_cop[anio] * factor * correccion;
    return de === 'version' && rango && precio > 0 ? Math.min(Math.max(precio, rango[0]), rango[1]) : precio;
  });
  const conValor = precios.filter((p) => p > 0);
  const parejos = sinRetrocesos(conValor);
  return Object.fromEntries(anios.map((anio, i) => [anio, precios[i] > 0 ? parejos.shift() : precios[i]]));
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
      precios_cop: Object.fromEntries(Object.entries(preciosDe(r, { general, propios })).map(([anio, v]) => [anio, redondear(v, redondeo)])),
    };
  });
}

export function validarFactores(factores, referencias) {
  if (!factores || typeof factores !== 'object') return ['factores_mercado: no es un objeto'];
  const errores = [];
  for (const modo of ['carros', 'motos']) {
    const grupos = { lineas: [claveLinea, factores.minimo_linea], versiones: [(r) => r.id, factores.minimo_version] };
    for (const id of factores[modo]?.dudosas ?? []) if (!referencias[modo].some((r) => r.id === id)) errores.push(`factores_mercado.${modo}.dudosas: "${id}" no existe`);
    const lineas = new Set(referencias[modo].map(claveLinea));
    for (const [k, anios] of Object.entries(factores[modo]?.anios ?? {})) {
      if (!lineas.has(k)) errores.push(`factores_mercado.${modo}.anios["${k}"]: no existe en ${modo}.json`);
      for (const [anio, x] of Object.entries(anios)) {
        if (!(x.factor >= 0.4 && x.factor <= 2.5) || (x.rango && !(x.rango[0] > 0 && x.rango[0] <= x.rango[1]))) errores.push(`factores_mercado.${modo}.anios["${k}"][${anio}]: corrección o rango fuera de lo creíble`);
      }
    }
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
