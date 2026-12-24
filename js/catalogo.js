// Catálogo por línea: agrupar y filtrar. Funciones puras, sin DOM.

import { claveFoto } from './data.js';

const normal = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Una entrada por línea, con el rango de años y de precios de mercado de todas sus versiones. */
export function agruparLineas(referencias) {
  const lineas = new Map();
  for (const r of referencias) {
    const clave = claveFoto(r);
    const l = lineas.get(clave) ?? { clave, marca: r.marca, linea: r.linea, tipo: r.tipo, versiones: [], anios: [], min: Infinity, max: 0, anioMin: null, anioMax: null, esEjemplo: false };
    const valores = Object.entries(r.precios_cop ?? r.valores_cop).filter(([, v]) => v > 0);
    l.versiones.push(r);
    l.anios.push(...Object.keys(r.valores_cop).map(Number));
    for (const [anio, v] of valores) {
      if (v < l.min) [l.min, l.anioMin] = [v, Number(anio)];
      if (v > l.max) [l.max, l.anioMax] = [v, Number(anio)];
    }
    l.esEjemplo ||= r.es_ejemplo;
    lineas.set(clave, l);
  }
  return [...lineas.values()].map(({ anios, ...l }) => ({
    ...l,
    desde: Math.min(...anios),
    hasta: Math.max(...anios),
    indice: normal(`${l.marca} ${l.linea} ${l.tipo} ${l.versiones.map((v) => `${v.version} ${v.combustible} ${v.caja ?? ''}`).join(' ')}`),
  }));
}

const ORDENES = {
  marca: (a, b) => `${a.marca} ${a.linea}`.localeCompare(`${b.marca} ${b.linea}`, 'es', { numeric: true }),
  barato: (a, b) => a.min - b.min,
  caro: (a, b) => b.max - a.max,
};

/** Todas las palabras deben aparecer. `tope` deja las líneas que tienen al menos un año por debajo de ese valor. */
export function filtrarLineas(lineas, { texto = '', tipo = '', marca = '', tope = null, orden = 'marca' } = {}) {
  const palabras = normal(texto).split(' ').filter(Boolean);
  return lineas
    .filter((l) => (!tipo || l.tipo === tipo) && (!marca || l.marca === marca) && (!tope || l.min <= tope)
      && palabras.every((p) => l.indice.includes(p)))
    .sort(ORDENES[orden] ?? ORDENES.marca);
}

const litros = (cc) => `${(cc / 1000).toFixed(1).replace('.', ',')} L`;

const nombreCombustible = (r) => (r.combustible === 'sin confirmar' ? 'combustible sin confirmar' : r.combustible);

/** Lo que el nombre de la versión no dice con claridad: motor, combustible, caja y tracción. */
export function datosTecnicos(r, modo) {
  const motor = !r.cilindraje_cc ? null : modo === 'carros' ? litros(r.cilindraje_cc) : `${r.cilindraje_cc} cc`;
  return [motor, nombreCombustible(r), r.caja, r.traccion].filter(Boolean);
}

/** Versiones de una línea. Con año, solo las que tienen valor ese año; con texto, las que contienen todas las palabras. */
export function versionesDe(referencias, { marca, linea, anio = null, texto = '' }) {
  const palabras = normal(texto).split(' ').filter(Boolean);
  return referencias.filter((r) => r.marca === marca && r.linea === linea && (!anio || r.valores_cop[anio] > 0)
    && palabras.every((p) => normal(`${r.version} ${r.combustible} ${r.caja ?? ''} ${r.cilindraje_cc}`).includes(p)));
}

/** Años en que al menos una versión de la línea tiene valor, del más nuevo al más viejo. */
export const aniosDe = (versiones) => [...new Set(versiones.flatMap((r) => Object.keys(r.valores_cop).filter((a) => r.valores_cop[a] > 0).map(Number)))].sort((a, b) => b - a);

/** Agrupa por motor para el selector. Conserva el orden de llegada: primero la más vista en matrículas. */
export function agruparPorMotor(versiones, modo) {
  const grupos = new Map();
  for (const r of versiones) {
    const nombre = `${modo === 'carros' ? litros(r.cilindraje_cc) : `${r.cilindraje_cc} cc`}, ${nombreCombustible(r)}`;
    if (!grupos.has(nombre)) grupos.set(nombre, []);
    grupos.get(nombre).push(r);
  }
  return [...grupos].map(([nombre, lista]) => ({ nombre, lista }));
}
