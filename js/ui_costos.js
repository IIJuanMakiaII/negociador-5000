// Pinta el costo a 3 años, la curva de depreciación y el comparador. Recibe todo ya calculado.

import * as f from './format.js';
import { curvaDepreciacion, diferenciasPorRubro } from './costos.js';
import { el, icono, sello } from './ui.js';

export const RUBROS = {
  depreciacion: 'Depreciación', combustible: 'Combustible', mantenimiento: 'Mantenimiento', soat: 'SOAT',
  impuesto: 'Impuesto', revision: 'Técnico-mecánica', tramites: 'Traspaso y peritaje',
};

const s = (etiqueta, props = {}, ...hijos) => {
  const nodo = document.createElementNS('http://www.w3.org/2000/svg', etiqueta);
  for (const [k, v] of Object.entries(props)) nodo.setAttribute(k, v);
  nodo.append(...hijos);
  return nodo;
};

/* ---------- Costo a 3 años ---------- */

const REVENTA = {
  curva: (e, t) => `lo que vale hoy uno modelo ${e.anio - t.anios}`,
  salto: () => 'su caída normal, sin contar el salto de precio por cambio de generación',
  version: () => 'la caída anual de esta versión, porque no hay dato de un modelo tan viejo',
  respaldo: () => 'una caída anual promedio, porque esta versión tiene muy pocos años con dato',
};

export function pintarTenencia(contenedor, { analisis, tenencia: t }) {
  if (!analisis) return contenedor.replaceChildren(el('p', { class: 'nota' }, 'Analiza la oferta para sumar combustible, SOAT, impuesto, mantenimiento y depreciación.'));
  if (!t) return contenedor.replaceChildren(el('p', { class: 'nota' }, 'Sin valor de referencia para ese año no se puede calcular. Escribe el precio en anuncios parecidos y vuelve a analizar.'));
  const mayor = Math.max(...Object.values(t.valores), 1);
  const filas = Object.entries(t.valores).sort(([, a], [, b]) => b - a);
  contenedor.replaceChildren(
    el('div', { class: 'maximo' },
      el('p', {}, `Costo total en ${t.anios} años `, sello('estimado')),
      el('strong', {}, f.cop(t.total)),
      el('p', {}, `${f.cop(redondo(t.mensual))} al mes, ${f.cop(Math.round(t.porKm))} por kilómetro`)),
    el('dl', { class: 'barras' }, filas.map(([k, v]) => el('div', {},
      el('dt', {}, RUBROS[k]),
      el('dd', {}, f.cop(v)),
      el('span', { class: 'barras__pista', 'aria-hidden': 'true' }, el('span', { style: { width: `${Math.max(0, v / mayor) * 100}%` } }))))),
    el('p', { class: 'nota' }, `${t.precioEsPedido ? 'Lo compras por' : 'Sin precio pedido, usamos tu objetivo:'} ${f.cop(t.precio)} y en ${t.anios} años lo venderías por unos ${f.cop(t.reventa)}, según ${REVENTA[t.metodoReventa](analisis.entrada, t)}.`,
      t.valores.depreciacion < 0 ? ' La depreciación sale negativa porque lo piden por menos de lo que valdría al venderlo.' : ''),
    ...(t.sinAvaluo ? [el('p', { class: 'aviso-linea' }, 'No hay avalúo oficial de ese año: el impuesto no está sumado.')] : []));
}

const redondo = (n) => Math.round(n / 1000) * 1000;

/* ---------- Curva de depreciación ---------- */

const PASOS = [1e6, 2e6, 5e6, 10e6, 20e6, 50e6, 100e6, 200e6, 500e6];
const M = { arriba: 34, derecha: 18, abajo: 30, izquierda: 58 };

/** `marcas`: [{ anio, valor, texto, abajo }] puntos con nombre propio sobre la línea. */
export function pintarCurva(contenedor, { precios, salto, marcas = [] }) {
  const { puntos, saltos, caidaAnual } = curvaDepreciacion(precios, salto);
  if (puntos.length < 2) {
    return contenedor.replaceChildren(el('p', { class: 'nota' }, puntos.length ? `Esta versión solo tiene valor para ${puntos[0].anio}. Hacen falta dos años para dibujar la curva.` : 'Elige una versión para ver cómo baja su valor con los años.'));
  }
  const ancho = Math.max(280, contenedor.clientWidth || 480);
  const alto = 280;
  const [a0, a1] = [puntos[0].anio, puntos.at(-1).anio];
  const maximo = Math.max(...puntos.map((p) => p.valor));
  const paso = PASOS.find((p) => maximo / p <= 5) ?? PASOS.at(-1);
  const tope = Math.ceil(maximo / paso) * paso;
  const x = (anio) => M.izquierda + ((anio - a0) / (a1 - a0)) * (ancho - M.izquierda - M.derecha);
  const y = (valor) => alto - M.abajo - (valor / tope) * (alto - M.arriba - M.abajo);

  const svg = s('svg', { viewBox: `0 0 ${ancho} ${alto}`, width: ancho, height: alto, role: 'img', tabindex: '0', class: 'curva__svg',
    'aria-label': `Valor por año modelo: de ${f.cop(puntos[0].valor)} en ${a0} a ${f.cop(puntos.at(-1).valor)} en ${a1}. Usa las flechas para recorrer los años. La tabla tiene todos los valores.` });
  for (let v = 0; v <= tope; v += paso) {
    svg.append(s('line', { class: v ? 'curva__guia' : 'curva__base', x1: M.izquierda, x2: ancho - M.derecha, y1: y(v), y2: y(v) }),
      s('text', { class: 'curva__eje', x: M.izquierda - 8, y: y(v) + 4, 'text-anchor': 'end' }, v ? f.millones(v) : '$0'));
  }
  const cada = Math.ceil((a1 - a0) / Math.max(1, Math.floor((ancho - M.izquierda - M.derecha) / 52)));
  for (let anio = a1; anio >= a0; anio -= cada) svg.append(s('text', { class: 'curva__eje', x: x(anio), y: alto - 8, 'text-anchor': 'middle' }, String(anio)));
  svg.append(s('polyline', { class: 'curva__linea', points: puntos.map((p) => `${x(p.anio)},${y(p.valor)}`).join(' ') }));
  // Con muchos años los puntos se amontonan: la línea ya dice lo mismo.
  if (puntos.length <= 14) for (const p of puntos) svg.append(s('circle', { class: 'curva__punto', cx: x(p.anio), cy: y(p.valor), r: 3 }));
  for (const m of marcas.filter((m) => m.valor && m.anio >= a0 && m.anio <= a1)) {
    const px = x(m.anio);
    const lado = px > ancho - 110 ? 'end' : px < M.izquierda + 60 ? 'start' : 'middle';
    svg.append(s('circle', { class: 'curva__marca', cx: px, cy: y(m.valor), r: 6 }),
      s('text', { class: 'curva__nombre', x: lado === 'end' ? px + 8 : lado === 'start' ? px - 8 : px, y: m.abajo ? y(m.valor) + 24 : Math.max(14, y(m.valor) - 14), 'text-anchor': lado }, m.texto));
  }
  const guia = s('line', { class: 'curva__cursor', y1: M.arriba, y2: alto - M.abajo, visibility: 'hidden' });
  const punto = s('circle', { class: 'curva__marca', r: 5, visibility: 'hidden' });
  svg.append(guia, punto);
  const globo = el('div', { class: 'curva__globo', hidden: true });

  let foco = puntos.length - 1;
  const mostrar = (i) => {
    foco = Math.min(puntos.length - 1, Math.max(0, i));
    const p = puntos[foco];
    for (const [k, v] of [['x1', x(p.anio)], ['x2', x(p.anio)], ['visibility', 'visible']]) guia.setAttribute(k, v);
    for (const [k, v] of [['cx', x(p.anio)], ['cy', y(p.valor)], ['visibility', 'visible']]) punto.setAttribute(k, v);
    globo.replaceChildren(el('strong', {}, f.cop(p.valor)), el('span', {}, `Modelo ${p.anio}`));
    globo.hidden = false;
    globo.style.left = `${Math.min(ancho - 66, Math.max(66, x(p.anio)))}px`;
  };
  const ocultar = () => { globo.hidden = true; for (const n of [guia, punto]) n.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointermove', (e) => {
    const caja = svg.getBoundingClientRect();
    const px = ((e.clientX - caja.left) / caja.width) * ancho;
    mostrar(puntos.reduce((mejor, p, i) => (Math.abs(x(p.anio) - px) < Math.abs(x(puntos[mejor].anio) - px) ? i : mejor), 0));
  });
  svg.addEventListener('pointerleave', ocultar);
  svg.addEventListener('focus', () => { if (svg.matches(':focus-visible')) mostrar(foco); });
  svg.addEventListener('blur', ocultar);
  svg.addEventListener('keydown', (e) => {
    const mover = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (mover) { e.preventDefault(); mostrar(foco + mover); }
  });

  const abierta = contenedor.querySelector('details')?.open;
  contenedor.replaceChildren(
    el('div', { class: 'curva__marco' }, svg, globo),
    el('p', { class: 'nota' }, [
      caidaAnual !== null && `Cada año más viejo vale en promedio ${f.pct(caidaAnual, 1)} menos.`,
      ...saltos.map((x) => `De ${x.desde} a ${x.hasta} el precio sube ${f.pct(x.sube)}: suele ser un cambio de generación o de equipo, así que no lo contamos como desgaste.`),
      'Es lo que vale hoy cada modelo, no un pronóstico.'].filter(Boolean).join(' ')),
    el('details', { open: abierta }, el('summary', {}, 'Ver los valores en una tabla'),
      el('div', { class: 'tabla-marco', tabindex: '0', role: 'region', 'aria-label': 'Valor por año modelo' }, el('table', { class: 'tabla-cifras' },
        el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Modelo'), el('th', { scope: 'col' }, 'Valor estimado'))),
        el('tbody', {}, [...puntos].reverse().map((p) => el('tr', {}, el('td', {}, String(p.anio)), el('td', {}, f.cop(p.valor)))))))));
}

/* ---------- Comparador ---------- */

export const nombreOferta = (o) => `${o.referencia.marca} ${o.referencia.linea} ${o.analisis.entrada.anio}`;

const enLista = (items) => items.map((i) => `${RUBROS[i.rubro].replace(/^[A-Z](?=[a-záéíóú])/, (c) => c.toLowerCase())} (${f.cop(Math.abs(i.ahorro))})`).join(' y ');

function fallo(ofertas, c) {
  const [a, b] = ofertas;
  // Dos ofertas del mismo modelo y año se distinguen por el precio.
  const iguales = nombreOferta(a) === nombreOferta(b);
  const nombre = (i) => (iguales ? `${nombreOferta(ofertas[i])} de ${f.cop(ofertas[i].tenencia?.precio)}` : nombreOferta(ofertas[i]));
  const roja = (o) => o.analisis.banderas.filter((x) => x.nivel === 'roja').map((x) => x.titulo.toLowerCase()).join(', ');
  if (c.motivo === 'sin_dato') return { tono: 'algo_alto', titulo: 'Falta un dato para decidir', texto: 'Una de las dos no tiene valor de referencia para su año. Ábrela, escribe el precio en anuncios parecidos y vuelve a analizarla.' };
  if (c.motivo === 'ambas_rojas') return { tono: 'muy_alto', titulo: 'Ninguna conviene', texto: `Las dos tienen problemas de papeles: ${roja(a)}; ${roja(b)}. Busca otra.` };
  if (c.motivo === 'empate') return { tono: 'justo', titulo: 'Están empatadas', texto: `La diferencia a 3 años es de solo ${f.cop(c.diferencia)}. Decide por el estado: gana la que salga mejor en el peritaje.` };
  const titulo = `Conviene más: ${nombre(c.gana)}`;
  const otra = ofertas[1 - c.gana];
  if (c.motivo === 'papeles') return { tono: 'buena', titulo, texto: `La otra tiene una bandera roja: ${roja(otra)}. Eso pesa más que cualquier diferencia de precio.` };
  if (c.motivo === 'desempate') return { tono: 'justo', titulo, texto: `En 3 años cuestan casi lo mismo (${f.cop(c.diferencia)} de diferencia). La desempata el precio: esta la piden más barata frente a lo que vale.` };
  const { ahorra, gasta } = diferenciasPorRubro(ofertas[c.gana].tenencia, otra.tenencia);
  return { tono: 'buena', titulo, texto: `Te cuesta ${f.cop(c.diferencia)} menos en 3 años. Ahorras sobre todo en ${enLista(ahorra.slice(0, 2))}${gasta.length && -gasta[0].ahorro > c.diferencia / 20 ? `, aunque gastas más en ${enLista(gasta.slice(0, 1))}` : ''}.` };
}

export function pintarComparacion(contenedor, { ofertas, resultado }) {
  if (ofertas.some((o) => !o)) {
    return contenedor.replaceChildren(el('p', { class: 'nota' }, 'Analiza dos ofertas y aparecen aquí solas. También puedes elegirlas arriba entre las que ya analizaste.'));
  }
  const v = fallo(ofertas, resultado);
  const partes = [el('div', { class: 'veredicto', 'data-veredicto': v.tono }, icono(['buena', 'justo'].includes(v.tono) ? 'bien' : 'alerta'),
    el('div', {}, el('p', { class: 'veredicto__titulo' }, v.titulo), el('p', { class: 'veredicto__texto' }, v.texto)))];
  const ganadora = resultado.gana === null ? null : ofertas[resultado.gana];
  if (ganadora?.analisis.veredicto?.codigo === 'alerta') partes.push(el('p', { class: 'aviso-linea' }, 'Ojo: la que gana está sospechosamente barata. Averigua por qué antes de decidir.'));
  const precio = (o) => (o.tenencia ? o.tenencia.precio : o.analisis.entrada.precio);
  const filas = [
    ['Kilometraje', ofertas.map((o) => f.km(o.analisis.entrada.km))],
    ['Precio', ofertas.map((o) => (precio(o) ? `${f.cop(precio(o))}${o.tenencia && !o.tenencia.precioEsPedido ? ' (objetivo)' : ''}` : 'Sin dato'))],
    ['Veredicto de precio', ofertas.map((o) => (o.analisis.veredicto ? f.tituloVeredicto(o.analisis, o.referencia) : 'Sin veredicto'))],
    ...Object.entries(RUBROS).map(([k, nombre]) => [nombre, ofertas.map((o) => f.cop(o.tenencia?.valores[k])), null, ofertas.map((o) => o.tenencia?.valores[k])]),
    ['Costo en 3 años', ofertas.map((o) => f.cop(o.tenencia?.total)), 'comparar__total', ofertas.map((o) => o.tenencia?.total)],
    ['Lo venderías por', ofertas.map((o) => f.cop(o.tenencia?.reventa))],
  ];
  partes.push(el('div', { class: 'tabla-marco comparar__marco', tabindex: '0', role: 'region', 'aria-label': 'Comparación de las dos ofertas' },
    el('table', { class: 'comparar__tabla' },
      el('thead', {}, el('tr', {}, el('td', {}), ofertas.map((o, i) => el('th', { scope: 'col' }, nombreOferta(o), resultado.gana === i && [' ', sello('conviene', true)])))),
      el('tbody', {}, filas.map(([nombre, celdas, clase, numeros]) => el('tr', { class: clase },
        el('th', { scope: 'row' }, nombre),
        celdas.map((t, i) => el('td', { class: numeros && numeros[i] < numeros[1 - i] ? 'comparar__menor' : null }, t))))))));
  partes.push(el('p', { class: 'nota' }, `En negrilla, lo más barato de cada fila. Calculado con ${ofertas.map((o) => o.tenencia && f.km(o.tenencia.uso.kmAnual)).filter((x, i, l) => x && l.indexOf(x) === i).join(' y ') || 'tu recorrido'} al año. Todo es estimado y solo mira la plata: no mide comodidad, seguridad ni estado.`));
  contenedor.replaceChildren(...partes);
}
