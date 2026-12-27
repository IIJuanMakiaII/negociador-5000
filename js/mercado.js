// Del avalúo oficial al precio que piden en la calle. Funciones puras, sin DOM.
// data/factores_mercado.json lo genera scripts/calibrar-mercado.mjs con anuncios reales.

import { redondear } from './calc.js';
import { escalar, estadisticaDe } from './comparables.js';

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
    const { factor: correccion = 1, rango, tope } = porAnio[anio] ?? {};
    const precio = referencia.valores_cop[anio] * factor * correccion;
    return (de === 'version' || tope) && rango && precio > 0 ? Math.min(Math.max(precio, rango[0]), rango[1]) : precio;
  });
  const conValor = precios.filter((p) => p > 0);
  const parejos = sinRetrocesos(conValor);
  return Object.fromEntries(anios.map((anio, i) => [anio, precios[i] > 0 ? parejos.shift() : precios[i]]));
}

/**
 * Agrega a cada referencia `precios_cop`, el precio de mercado estimado de cada año, que es lo que muestra la app.
 * `valores_cop` queda intacto: es el avalúo con el que se calcula el impuesto.
 */
export function conMercado(referencias, { general, propios = null, comparables = null, redondeo }) {
  return estimar(referencias, { general, propios: comparables ? completarFactores(referencias, { general, propios, comparables }) : propios, redondeo }).map((r) => (r.es_ejemplo ? r : conComparables(r, comparables?.[claveLinea(r)], redondeo)));
}

const LEJOS_EN_ANIOS = 5;
const mediana = (xs) => { const o = [...xs].sort((a, b) => a - b); return (o[(o.length - 1) >> 1] + o[o.length >> 1]) / 2; };

/**
 * Una línea sin factor propio lo saca de sus anuncios: mediana de lo que piden ÷ mediana de sus avalúos, año por año.
 * A más de LEJOS_EN_ANIOS del anuncio más cercano, ese dato ya no dice nada y se usa el factor general.
 * El `rango` evita que una versión con un avalúo muy bajo termine valiendo menos que casi todo lo que se vende de su línea.
 */
export function completarFactores(referencias, { general, propios, comparables }) {
  const lineas = { ...propios?.lineas };
  const anios = { ...propios?.anios };
  const oficiales = referencias.filter((r) => !r.es_ejemplo && r.base_valor !== 'anuncios');
  for (const [k, refs] of Map.groupBy(oficiales, claveLinea)) {
    if (lineas[k] || !comparables[k]?.anios) continue;
    const con = Object.entries(comparables[k].anios).flatMap(([anio, [, , , p25, centro, , max]]) => {
      const avaluos = refs.map((r) => r.valores_cop[anio]).filter((v) => v > 0);
      return avaluos.length ? [{ anio: Number(anio), razon: centro / mediana(avaluos), rango: [p25, max] }] : [];
    });
    if (!con.length) continue;
    const factor = mediana(con.map((x) => x.razon));
    lineas[k] = { factor, anuncios: comparables[k].anuncios };
    anios[k] = Object.fromEntries([...new Set(refs.flatMap((r) => Object.keys(r.valores_cop)))].map((anio) => {
      const cerca = con.reduce((a, b) => (Math.abs(b.anio - anio) < Math.abs(a.anio - anio) ? b : a));
      return [anio, { factor: (Math.abs(cerca.anio - anio) > LEJOS_EN_ANIOS ? general : cerca.razon) / factor, ...(cerca.anio === Number(anio) ? { rango: cerca.rango, tope: true } : {}) }];
    }));
  }
  return { ...propios, lineas, anios };
}

/**
 * Los años con anuncios suficientes cambian la estimación por la mediana de esos anuncios.
 * `comparables` guarda la estadística de cada uno de esos años, corrida lo mismo que el precio cuando dos años se contradicen.
 */
export function conComparables(r, linea, redondeo) {
  if (!linea) return r;
  const anios = Object.keys(r.precios_cop).filter((a) => r.precios_cop[a] > 0).sort((a, b) => a - b);
  const datos = anios.map((anio) => estadisticaDe(linea, r.id, anio, r.precios_cop[anio]));
  if (!datos.some(Boolean)) return r;
  // Un año sin anuncios se corrige lo mismo que el año con anuncios más cercano: así la curva no da un salto donde se acaban los datos.
  const razon = (i) => {
    const cerca = anios.map((_, j) => j).filter((j) => datos[j]).reduce((x, y) => (Math.abs(anios[y] - anios[i]) < Math.abs(anios[x] - anios[i]) ? y : x));
    return datos[cerca].mediana / r.precios_cop[anios[cerca]];
  };
  const precios = sinRetrocesos(anios.map((anio, i) => datos[i]?.mediana ?? r.precios_cop[anio] * razon(i))).map((p) => redondear(p, redondeo));
  return {
    ...r, precios_cop: { ...r.precios_cop, ...Object.fromEntries(anios.map((a, i) => [a, precios[i]])) },
    comparables: Object.fromEntries(anios.flatMap((a, i) => (datos[i] ? [[a, { ...escalar(datos[i], precios[i] / datos[i].mediana, redondeo), mediana: precios[i] }]] : []))),
  };
}

function estimar(referencias, { general, propios, redondeo }) {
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
