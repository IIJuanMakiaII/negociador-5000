// Panel de anuncios parecidos y resultado de un anuncio pegado. Solo pinta: los números llegan calculados.

import * as f from './format.js';
import { el, foto } from './ui.js';

const NOMBRES = [['min', 'Mínimo'], ['p25', 'Buena oferta (P25)'], ['mediana', 'Precio justo (mediana)'], ['p75', 'Caro (P75)'], ['max', 'Máximo']];

/** Recta de precios: la caja es la mitad central de los anuncios, la raya es la mediana y la bandera es lo que piden. */
function recta(e, precio) {
  const desde = Math.min(e.min, precio || Infinity);
  const hasta = Math.max(e.max, precio || 0);
  const x = (v) => (hasta > desde ? `${((v - desde) / (hasta - desde)) * 100}%` : '50%');
  return el('div', { class: 'recta', role: 'img', 'aria-label': `Los anuncios van de ${f.cop(e.min)} a ${f.cop(e.max)}, con mediana de ${f.cop(e.mediana)}.${precio ? ` Piden ${f.cop(precio)}.` : ''}`,
    style: { '--min': x(e.min), '--p25': x(e.p25), '--mediana': x(e.mediana), '--p75': x(e.p75), '--max': x(e.max), ...(precio ? { '--pide': x(precio) } : {}) } },
  el('span', { class: 'recta__todo' }), el('span', { class: 'recta__caja' }), el('span', { class: 'recta__mediana' }), precio && el('span', { class: 'recta__pide' }, 'Piden'));
}

const estadistica = (e) => el('dl', { class: 'cinco' }, NOMBRES.map(([k, nombre]) => el('div', { class: k === 'mediana' ? 'cinco__centro' : null }, el('dt', {}, nombre), el('dd', {}, f.cop(e[k])))));

const fotoDe = (datos, { nombre, modo, tipo }) => datos && el('figure', { class: 'comparables__foto' },
  foto(datos, { nombre, tipo, modo }),
  el('figcaption', { class: 'credito' }, `${nombre} ${datos.anio}, de un anuncio de CarroYa. Es otro vehículo parecido, no el que estás analizando.`));

export function pintarComparables({ estadistica: e, anio, precio, argumentos, datosFoto, nombre, modo, tipo }) {
  return el('section', { class: 'comparables', 'aria-label': 'Anuncios parecidos' },
    el('h3', {}, `Lo que piden en ${f.num(e.n)} anuncios parecidos`),
    el('p', { class: 'nota' }, f.baseComparables(e, anio)),
    recta(e, precio), estadistica(e),
    argumentos.length ? el('div', { class: 'comparables__argumentos' }, el('h4', {}, 'Para decir en la negociación'), el('ul', {}, argumentos.map((t) => el('li', {}, t)))) : null,
    fotoDe(datosFoto, { nombre, modo, tipo }));
}

/** Un vehículo que no está en el catálogo: solo lo que dicen los anuncios. */
export function pintarSoloAnuncios(contenedor, { resultado: r, leido, argumentos, datosFoto, modo }) {
  const nombre = `${leido.marca} ${leido.linea}`;
  contenedor.replaceChildren(
    el('p', { class: 'resultado__nombre' }, `${nombre}, modelo ${leido.anio}`),
    el('p', { class: 'nota' }, 'No está en el catálogo, así que solo tenemos anuncios: no calculamos impuesto ni costo total.'),
    pintarComparables({ estadistica: r.estadistica, anio: leido.anio, precio: leido.precio, argumentos, datosFoto, nombre, modo, tipo: modo === 'motos' ? 'naked' : 'sedán' }),
    el('dl', { class: 'rango' }, [['Apertura', 'apertura'], ['Objetivo', 'objetivo'], ['Techo', 'techo']].map(([t, k]) =>
      el('div', { class: k === 'objetivo' ? 'rango__objetivo' : null }, el('dt', {}, t), el('dd', {}, f.cop(r.oferta[k]))))));
}
