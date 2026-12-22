// Renderizado. Recibe datos ya calculados y pinta el DOM; no calcula precios.

import * as f from './format.js';
import { posicionEnEscala } from './calc.js';

export const $ = (id) => document.getElementById(id);

/** Crea un elemento. El texto siempre entra como nodo de texto, nunca como HTML. */
export function el(etiqueta, props = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') nodo.className = v;
    else if (k.startsWith('on')) nodo.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) nodo.style.setProperty(p, x);
    else nodo.setAttribute(k, v === true ? '' : v);
  }
  nodo.append(...hijos.flat().filter((h) => h !== null && h !== undefined && h !== false));
  return nodo;
}

const sello = (texto, ok = false) => el('span', { class: ok ? 'sello sello--ok' : 'sello' }, texto);
export const selloParametro = (p) => (p.verificado ? sello('verificado', true) : sello('estimado'));

const lista = (filas) => el('dl', { class: 'lista' }, filas.filter(Boolean).map(([nombre, valor, clase]) =>
  el('div', { class: clase }, el('dt', {}, nombre), el('dd', {}, valor))));

/* ---------- Ficha ---------- */

export function llenarSelect(select, opciones, vacio) {
  const items = opciones.map((o) => (typeof o === 'object' ? o : { valor: o, texto: o }));
  select.replaceChildren(
    ...(vacio ? [el('option', { value: '' }, vacio)] : []),
    ...items.map((o) => el('option', { value: o.valor }, String(o.texto))),
  );
}

export const PAPELES = [
  { clave: 'soat', texto: 'SOAT vigente', inicial: 'si', riesgo: 'no' },
  { clave: 'revision', texto: 'Revisión técnico-mecánica vigente', inicial: 'si', riesgo: 'no' },
  { clave: 'impuestos', texto: 'Impuestos al día', inicial: 'si', riesgo: 'no' },
  { clave: 'traspaso', texto: 'El vendedor puede hacer el traspaso', inicial: 'no_se', duda: true, riesgo: 'no' },
  { clave: 'multas', texto: 'Multas o comparendos pendientes', inicial: 'no_se', duda: true, riesgo: 'si' },
  { clave: 'prenda', texto: 'Prenda o embargo', inicial: 'no_se', duda: true, riesgo: 'si' },
];
const RESPUESTAS = { si: 'Sí', no: 'No', no_se: 'No sé' };

export function pintarPapeles(contenedor) {
  contenedor.replaceChildren(...PAPELES.map((p) => el('fieldset', { class: 'papel', 'data-riesgo': p.riesgo },
    el('legend', {}, p.texto),
    el('div', { class: 'segmentos' }, ['si', 'no', ...(p.duda ? ['no_se'] : [])].map((v) =>
      el('label', { class: 'segmento' },
        el('input', { type: 'radio', name: p.clave, value: v, checked: v === p.inicial }),
        el('span', {}, RESPUESTAS[v])))))));
}

export function marcarRiesgos(contenedor) {
  for (const grupo of contenedor.children) {
    grupo.classList.toggle('papel--riesgo', grupo.querySelector('input:checked')?.value === grupo.dataset.riesgo);
  }
}

export function pintarError(campo, mensaje) {
  $(`error-${campo}`).textContent = mensaje ?? '';
  const controles = campo === 'version' ? ['marca', 'linea', 'version'] : [campo];
  for (const id of controles) {
    if (mensaje && !$(id).value) $(id).setAttribute('aria-invalid', 'true');
    else if (mensaje && campo !== 'version') $(id).setAttribute('aria-invalid', 'true');
    else $(id).removeAttribute('aria-invalid');
  }
}

/* ---------- Resultado ---------- */

export function pintarEspera(contenedor, modo) {
  contenedor.replaceChildren(el('div', { class: 'espera' },
    el('strong', {}, 'ESPERANDO DATOS DEL VEHÍCULO'),
    el('p', {}, `Llena la ficha ${modo === 'carros' ? 'del carro' : 'de la moto'} y toca ANALIZAR OFERTA, o elige uno de la escalera de entusiastas.`)));
}

function medidor(veredicto, umbrales, interfaz) {
  const { medidor_ratio_min: min, medidor_ratio_max: max } = interfaz;
  const pos = (r) => posicionEnEscala(r, min, max);
  const cortes = [umbrales.alerta_bajo, umbrales.buena, umbrales.justo, umbrales.alto];
  const bordes = [min, ...cortes, max];
  const tramos = ['alerta', 'buena', 'justo', 'algo_alto', 'muy_alto'].map((codigo, i) => el('div', {
    class: 'medidor__tramo', 'data-veredicto': codigo, 'data-activo': codigo === veredicto.codigo,
    style: { flex: `${pos(bordes[i + 1]) - pos(bordes[i])} 1 0` },
  }));
  return el('div', { class: 'medidor', role: 'img', 'aria-label': `El precio pedido es el ${f.pct(veredicto.ratio)} del valor ajustado` },
    el('div', { class: 'medidor__pista' }, tramos, el('div', { class: 'medidor__aguja', style: { left: `${pos(veredicto.ratio)}%` } })),
    el('div', { class: 'medidor__cortes' }, cortes.map((c) => el('span', { style: { left: `${pos(c)}%` } }, f.pct(c).replace(/\s/, '')))));
}

export function pintarResultado(contenedor, { analisis: a, referencia, config, desactualizado, acciones }) {
  const v = (k) => config[k].valor;
  const ejemplo = a.esEjemplo ? [' ', sello('ejemplo')] : [];
  const partes = [];
  const bloques = [];
  const bloque = (...hijos) => bloques.push(el('div', {}, ...hijos));

  if (desactualizado) partes.push(el('p', { class: 'aviso-linea' }, 'Cambiaste la ficha. Toca ANALIZAR OFERTA para actualizar este resultado.'));
  for (const b of a.banderas.filter((x) => x.nivel === 'roja')) {
    partes.push(el('div', { class: 'bandera bandera--roja' }, el('strong', {}, `Bandera roja: ${b.titulo.toLowerCase()}`), el('span', {}, b.mensaje)));
  }
  partes.push(el('p', {}, `${f.nombreVehiculo(referencia)}, modelo ${a.entrada.anio}, ${f.km(a.entrada.km)}`));

  if (a.guia.valor === null) {
    const anios = Object.keys(referencia.valores_cop);
    partes.push(el('div', { class: 'veredicto' },
      el('p', { class: 'veredicto__titulo' }, 'Sin dato de guía para ese año'),
      el('p', { class: 'veredicto__texto' }, `Esta versión tiene valores de ${anios[0]} a ${anios.at(-1)}. Sin un valor de referencia no hay veredicto de precio ni rango de negociación.`)));
  } else {
    if (a.veredicto) {
      const t = f.VEREDICTOS[a.veredicto.codigo];
      partes.push(el('div', { class: 'veredicto', 'data-veredicto': a.veredicto.codigo },
        el('p', { class: 'veredicto__titulo' }, t.titulo),
        el('p', { class: 'veredicto__texto' }, `Piden ${f.cop(a.entrada.precio)}, el ${f.pct(a.veredicto.ratio)} del valor ajustado. ${t.texto}`)),
      medidor(a.veredicto, v('umbrales_veredicto'), v('interfaz')));
    } else {
      partes.push(el('div', { class: 'veredicto' },
        el('p', { class: 'veredicto__titulo' }, f.cop(a.valorAjustado)),
        el('p', { class: 'veredicto__texto' }, 'Este es el valor ajustado. Escribe el precio pedido para recibir un veredicto.')));
    }
    if (a.guia.estimado) {
      partes.push(el('p', { class: 'aviso-linea' }, `El valor de guía de ${a.entrada.anio} es una estimación: no hay dato para ese año y se calculó entre ${a.guia.vecinos[0]} y ${a.guia.vecinos[1]}.`));
    }

    partes.push(el('h3', {}, 'Rango de negociación'),
      el('dl', { class: 'rango' },
        el('div', {}, el('dt', {}, 'Apertura'), el('dd', {}, f.cop(a.negociacion.apertura))),
        el('div', { class: 'rango__objetivo' }, el('dt', {}, 'Objetivo'), el('dd', {}, f.cop(a.negociacion.objetivo))),
        el('div', {}, el('dt', {}, 'Techo'), el('dd', {}, f.cop(a.negociacion.techo)))));
    if (a.negociacion.inviable) partes.push(el('p', { class: 'aviso-linea' }, 'Poner los papeles al día cuesta más que el vehículo. No conviene comprarlo así.'));
    else if (a.negociacion.ajustado) partes.push(el('p', { class: 'aviso-linea' }, 'Los papeles pendientes bajaron todo el rango: el techo quedó por debajo del objetivo habitual.'));

    bloque(el('h3', {}, 'Cómo se llegó al valor'), lista([
      ['Valor de guía', [f.cop(a.guia.valor), a.guia.estimado ? [' ', sello('estimado')] : '', ...ejemplo].flat()],
      ['Kilometraje esperado', f.km(a.ajusteKm.esperado)],
      ['Ajuste por kilometraje', `${f.pctConSigno(a.ajusteKm.pct)}${a.ajusteKm.topado ? ' (tope)' : ''}`],
      a.ajusteColorPct ? ['Ajuste por color', f.pctConSigno(a.ajusteColorPct)] : null,
      ['Valor ajustado', f.cop(a.valorAjustado), 'lista__total'],
    ]));
  }

  if (a.pendientes.items.length) {
    bloque(el('h3', {}, 'Papeles pendientes'),
      el('p', { class: 'nota' }, a.guia.valor === null ? 'Descuéntalos del precio que negocies.' : 'Ya están descontados del techo.'),
      lista([...a.pendientes.items.map((i) => [i.nombre,
        i.clave === 'revision' && a.revisionExenta ? 'Aún no la necesita por su edad'
          : i.clave === 'impuestos' && a.costos.impuestos === null ? 'Sin dato'
            : i.clave === 'impuestos' && i.valor === 0 ? 'No paga por su cilindraje' : f.cop(i.valor)]),
      ['Total', f.cop(a.pendientes.total), 'lista__total']]));
  }
  if (a.costoTotal) {
    bloque(el('h3', {}, 'Costo total de adquisición ', sello('estimado')),
      lista([...a.costoTotal.items.map((i) => [i.nombre, f.cop(i.valor)]), ['Total', f.cop(a.costoTotal.total), 'lista__total']]));
  }

  const dudas = a.banderas.filter((x) => x.nivel === 'duda');
  if (dudas.length) {
    bloque(el('h3', {}, 'Por confirmar'),
      ...dudas.map((b) => el('div', { class: 'bandera' }, el('strong', {}, b.titulo), el('span', {}, b.mensaje))));
  }
  const ciudad = v('ciudades').find((c) => c.nombre === a.entrada.ciudad);
  if (ciudad) {
    const regla = ciudad.pico_y_placa?.[a.modo];
    bloque(el('h3', {}, `Pico y placa en ${ciudad.nombre} `, regla ? sello('estimado') : ''),
      el('p', {}, regla ? `${regla} Confírmalo en la secretaría de movilidad.` : 'No tenemos este dato. Consúltalo en la secretaría de movilidad.'));
  }
  partes.push(el('div', { class: 'bloques' }, bloques));
  partes.push(el('div', { class: 'acciones' },
    el('button', { class: 'boton', type: 'button', onclick: acciones.copiar }, 'Copiar resumen'),
    el('a', { class: 'boton', href: acciones.whatsapp, target: '_blank', rel: 'noopener noreferrer' }, 'Compartir por WhatsApp')));
  contenedor.replaceChildren(...partes.flat());
}

/* ---------- Calculadora ---------- */

export function pintarCalculadora(contenedor, { r, parametroEa, plazo, modo }) {
  contenedor.replaceChildren(
    el('div', { class: 'maximo' },
      el('p', {}, `Precio máximo ${modo === 'carros' ? 'del carro' : 'de la moto'}`),
      el('strong', {}, f.cop(r.precioMaximo))),
    lista([
      ['Cuota mensual máxima', f.cop(r.cuotaMax)],
      ['Crédito que cubre esa cuota', f.cop(r.credito)],
      [`Intereses en ${plazo} meses`, f.cop(r.intereses)],
      ['Tasa usada', [`${f.pct(parametroEa.valor, 2)} EA `, selloParametro(parametroEa)]],
    ]));
}

/* ---------- Entusiastas ---------- */

const detalleOpcion = (o, r) => [`${o.anio}, ${f.cop(r.valores_cop[o.anio])}`, r.es_ejemplo ? [' ', sello('ejemplo')] : []].flat();

export function pintarEscalera(contenedor, escalones, buscar, alElegir) {
  contenedor.replaceChildren(...escalones.map((e) => {
    const o = e.opciones[0];
    const r = buscar(o.id);
    return el('li', {}, el('button', { class: 'escalon', type: 'button', onclick: () => alElegir(o) },
      el('span', { class: 'escalon__tope' }, el('span', { class: 'solo-lector' }, 'Hasta '), f.millones(e.escalon_cop)),
      el('span', { class: 'escalon__nombre' }, `${r.marca} ${r.linea}`),
      el('span', { class: 'escalon__detalle' }, ...detalleOpcion(o, r)),
      el('span', { class: 'escalon__detalle' }, o.por_que)));
  }));
}

export function pintarTambor(contenedor, { texto, opcion, referencia, alCargar }) {
  if (!opcion) return contenedor.replaceChildren(el('strong', {}, texto));
  contenedor.replaceChildren(
    el('strong', {}, f.nombreVehiculo(referencia)),
    el('p', {}, ...detalleOpcion(opcion, referencia)),
    el('p', {}, opcion.por_que),
    el('button', { class: 'enlace', type: 'button', onclick: alCargar }, 'Cargar en el formulario'));
}

/* ---------- Historial y parámetros ---------- */

export function pintarHistorial(contenedor, { lista: entradas, persistente, alAbrir, alBorrar }) {
  const partes = [];
  if (!persistente) partes.push(el('p', { class: 'aviso-linea' }, 'Tu navegador bloquea el almacenamiento. El historial se borra al cerrar esta página.'));
  if (!entradas.length) {
    partes.push(el('p', { class: 'nota' }, 'Todavía no has analizado ninguna oferta. Aquí quedan las últimas para que las compares.'));
    return contenedor.replaceChildren(...partes);
  }
  partes.push(el('ul', { class: 'historial' }, entradas.map((h) => {
    const veredicto = f.VEREDICTOS[h.veredicto];
    return el('li', { 'data-veredicto': veredicto ? h.veredicto : null },
      el('div', {},
        el('p', {}, `${h.nombre}, ${h.entrada.anio}`),
        el('p', { class: 'historial__veredicto' }, veredicto ? `${veredicto.titulo}: ${f.cop(h.entrada.precio)}` : 'Sin veredicto de precio'),
        el('p', { class: 'historial__detalle' }, `${h.modo === 'carros' ? 'Carro' : 'Moto'}, ${f.fechaCorta(new Date(h.fecha))}`)),
      el('button', { class: 'enlace', type: 'button', 'aria-label': `Abrir ${h.nombre}, ${h.entrada.anio}`, onclick: () => alAbrir(h) }, 'Abrir'));
  })));
  let confirmar = false;
  partes.push(el('button', { class: 'enlace', type: 'button', onclick: (ev) => {
    if (confirmar) return alBorrar();
    confirmar = true;
    ev.currentTarget.textContent = 'Toca otra vez para borrar todo';
  } }, 'Borrar historial'));
  contenedor.replaceChildren(...partes);
}

function valorVisible(p) {
  if (typeof p.valor !== 'number') return 'Ver config.json';
  if (p.unidad.startsWith('COP')) return f.cop(p.valor);
  if (/^(tasa|fracción)/.test(p.unidad)) return f.pct(p.valor, 2);
  return `${f.num(p.valor)} ${p.unidad}`;
}

export function pintarParametros(tabla, config) {
  tabla.replaceChildren(
    el('thead', {}, el('tr', {}, ['Parámetro', 'Valor', 'Estado', 'Fuente'].map((t) => el('th', { scope: 'col' }, t)))),
    el('tbody', {}, Object.entries(config).filter(([k]) => k !== 'interfaz').map(([, p]) => el('tr', {},
      el('td', {}, p.descripcion), el('td', {}, valorVisible(p)), el('td', {}, selloParametro(p)), el('td', {}, p.fuente ?? '')))));
}
