// Renderizado. Recibe datos ya calculados y pinta el DOM; no calcula precios.

import * as f from './format.js';
import { posicionEnEscala } from './calc.js';
import { silueta } from './arte.js';
import { agruparPorMotor, datosTecnicos } from './catalogo.js';
import { enlaceFotos } from './data.js';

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

/* ---------- Fotos ---------- */

const rutaFoto = (f) => `img/${f.archivo}`;

/** Foto real de la línea. Si no hay o no carga, muestra la silueta y lo dice. */
export function foto(datos, { nombre, tipo, modo, inmediata = false }) {
  const marco = el('span', { class: 'foto' });
  const respaldo = () => {
    marco.classList.add('foto--dibujo');
    marco.replaceChildren(silueta(tipo, modo), el('span', { class: 'foto__sin' }, 'Sin foto'));
  };
  if (!datos) { respaldo(); return marco; }
  marco.append(el('img', {
    src: rutaFoto(datos), alt: nombre, width: 640, height: 427, decoding: 'async', loading: inmediata ? null : 'lazy',
    style: datos.foco ? { 'object-position': datos.foco } : {}, onerror: respaldo,
  }));
  return marco;
}

const credito = (d) => ['Foto: ', el('a', { href: d.pagina, target: '_blank', rel: 'noopener noreferrer' }, d.autor), `, ${d.licencia}`];

export function pintarVista(contenedor, { datos, referencia, modo }) {
  contenedor.hidden = !referencia;
  if (!referencia) return contenedor.replaceChildren();
  contenedor.replaceChildren(
    foto(datos, { nombre: `${referencia.marca} ${referencia.linea}`, tipo: referencia.tipo, modo, inmediata: true }),
    ...(datos ? [el('p', { class: 'credito' }, ...credito(datos), '. Imagen ilustrativa.')] : []),
    el('a', { class: 'boton vista__mas', href: enlaceFotos(referencia, modo), target: '_blank', rel: 'noopener noreferrer' }, 'Ver fotos de este modelo'),
    el('p', { class: 'credito' }, 'Abre Google Imágenes en otra pestaña. Esas fotos son de sus autores, no de esta página.'));
}

export function pintarHero({ modo, portada, total }) {
  const carros = modo === 'carros';
  $('hero-titulo').textContent = carros ? '¿Ese carro vale lo que piden?' : '¿Esa moto vale lo que piden?';
  $('hero-catalogo').textContent = `Ver ${total} ${carros ? 'carros' : 'motos'}`;
  $('hero-foto').replaceChildren(...(portada ? [el('img', { src: rutaFoto(portada), alt: '', style: portada.foco ? { 'object-position': portada.foco } : {}, onerror: (e) => e.target.remove() })] : []));
  $('hero-credito').replaceChildren(...(portada ? credito(portada) : []));
}

export function pintarCreditos(contenedor, fotos) {
  const filas = [...Object.entries(fotos.carros), ...Object.entries(fotos.motos)];
  contenedor.replaceChildren(...filas.map(([clave, d]) => el('li', {}, el('strong', {}, clave.replace('|', ' ')), ' ', ...credito(d).slice(1))));
}

/* ---------- Catálogo ---------- */

const rango = (a, b) => (a === b ? `${a}` : `${a} a ${b}`);

export function pintarCatalogo(contenedor, lineas, { modo, buscarFoto, alElegir }) {
  contenedor.replaceChildren(...lineas.map((l) => el('li', {}, el('button', { class: 'tarjeta', type: 'button', onclick: () => alElegir(l) },
    foto(buscarFoto(l.clave), { nombre: '', tipo: l.tipo, modo }),
    el('span', { class: 'tarjeta__nombre' }, `${l.marca} ${l.linea}`),
    el('span', { class: 'tarjeta__detalle' }, `${l.tipo[0].toUpperCase()}${l.tipo.slice(1)}, ${rango(l.desde, l.hasta)}`),
    el('span', { class: 'tarjeta__versiones' }, `${l.versiones.length} ${l.versiones.length === 1 ? 'versión' : 'versiones'}`),
    el('span', { class: 'tarjeta__precio' }, l.min === l.max ? f.millones(l.min) : `${f.millones(l.min)} a ${f.millones(l.max)}`, ...(l.esEjemplo ? [' ', sello('ejemplo')] : []))))));
}

/** Botones de una sola selección. Usa radios para que funcionen con teclado y lector de pantalla. */
export function pintarFichas(contenedor, nombre, opciones, elegido, alCambiar) {
  contenedor.replaceChildren(...opciones.map((o) => el('label', { class: 'ficha' },
    el('input', { type: 'radio', name: nombre, value: o.valor, checked: String(o.valor) === String(elegido), onchange: () => alCambiar(o.valor) }),
    el('span', {}, o.texto))));
}

/* ---------- Ficha ---------- */

export function llenarSelect(select, opciones, vacio) {
  const opcion = (o) => (o?.grupo ? el('optgroup', { label: o.grupo }, o.opciones.map(opcion))
    : typeof o === 'object' ? el('option', { value: o.valor }, String(o.texto)) : el('option', { value: o }, String(o)));
  select.replaceChildren(...(vacio ? [el('option', { value: '' }, vacio)] : []), ...opciones.map(opcion));
}

const ANIOS_SEGUN = { motor: 'Años según el motor', estimado: 'Años estimados' };

/** Lista de versiones por motor. La elegida queda sola y con su detalle, para no perderla entre las demás. */
export function pintarVersiones(contenedor, versiones, { modo, anio, elegida, alElegir }) {
  const fila = (r) => {
    const activa = r.id === elegida;
    const anios = Object.keys(r.valores_cop);
    const valores = Object.values(r.valores_cop).filter((v) => v > 0);
    const delAnio = anio ? r.valores_cop[anio] : null;
    const precio = delAnio ? f.cop(delAnio) : valores.length > 1 ? `${f.millones(Math.min(...valores))} a ${f.millones(Math.max(...valores))}` : f.millones(valores[0]);
    const detalle = [
      r.caja && `caja ${r.caja}`, r.traccion, `modelos ${rango(anios[0], anios.at(-1))}`,
      r.matriculas && `${f.num(r.matriculas)} ${r.matriculas === 1 ? 'matrícula' : 'matrículas'} con ese nombre`,
    ].filter(Boolean).join(', ');
    return el('label', { class: activa ? 'version version--elegida' : 'version' },
      el('input', { type: 'radio', name: 'opcion-version', value: r.id, checked: activa, onchange: () => alElegir(r.id) }),
      el('span', { class: 'version__nombre' }, r.version),
      el('span', { class: 'version__precio' }, precio, ...(r.es_ejemplo ? [' ', sello('ejemplo')] : [])),
      el('span', { class: 'version__detalle' }, `${detalle[0].toUpperCase()}${detalle.slice(1)}`),
      activa && el('span', { class: 'version__detalle' }, [datosTecnicos(r, modo).slice(0, 2).join(', '), ANIOS_SEGUN[r.anios_segun], anio && !delAnio && `Sin valor para ${anio}`].filter(Boolean).join('. '), '.'));
  };
  contenedor.replaceChildren(...agruparPorMotor(versiones, modo).map(({ nombre, lista: grupo }) =>
    el('div', { class: 'versiones__grupo', role: 'group', 'aria-label': nombre },
      !elegida && el('p', { class: 'versiones__motor' }, nombre, el('span', {}, `${grupo.length}`)),
      ...grupo.map(fila))));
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
  if (campo === 'version') $('versiones').toggleAttribute('data-falta', Boolean(mensaje));
  const controles = campo === 'version' ? ['marca', 'linea'] : [campo];
  for (const id of controles) {
    if (mensaje && !$(id).value) $(id).setAttribute('aria-invalid', 'true');
    else if (mensaje && campo !== 'version') $(id).setAttribute('aria-invalid', 'true');
    else $(id).removeAttribute('aria-invalid');
  }
}

/* ---------- Resultado ---------- */

/** Antes del primer análisis: qué hacer y cómo se lee el veredicto, con los cortes reales de config.json. */
export function pintarEspera(contenedor, modo, u) {
  const p = (n) => f.pct(n);
  const franjas = [
    ['alerta', `Menos del ${p(u.alerta_bajo)}`], ['buena', `${p(u.alerta_bajo)} a ${p(u.buena)}`], ['justo', `${p(u.buena)} a ${p(u.justo)}`],
    ['algo_alto', `${p(u.justo)} a ${p(u.alto)}`], ['muy_alto', `Más del ${p(u.alto)}`],
  ];
  contenedor.replaceChildren(el('div', { class: 'espera' },
    el('p', { class: 'espera__titulo' }, 'Esperando datos del vehículo'),
    el('p', {}, `Llena la ficha ${modo === 'carros' ? 'del carro' : 'de la moto'} y toca ANALIZAR OFERTA, o elige ${modo === 'carros' ? 'uno' : 'una'} del catálogo.`),
    el('h3', {}, 'Así leemos el precio'),
    el('p', { class: 'nota' }, 'Comparamos lo que piden con el valor ajustado por año y kilometraje.'),
    el('dl', { class: 'franjas' }, franjas.map(([codigo, cuanto]) =>
      el('div', { 'data-veredicto': codigo }, el('dt', {}, f.VEREDICTOS[codigo].titulo), el('dd', {}, cuanto))))));
}

/** El precio pedido en una placa: es el dato que se discute en todo el resultado. */
const placaPrecio = (precio, ciudad) => el('p', { class: 'placa placa--precio' },
  el('span', { class: 'placa__numero' }, f.cop(precio)), el('span', { class: 'placa__ciudad' }, ciudad));

/** Regla del precio: franjas del veredicto, la aguja en lo que piden y el rango para negociar encima. */
function medidor({ veredicto, negociacion: n, valorAjustado }, umbrales, interfaz) {
  const { medidor_ratio_min: min, medidor_ratio_max: max } = interfaz;
  const pos = (r) => posicionEnEscala(r, min, max);
  const cortes = [umbrales.alerta_bajo, umbrales.buena, umbrales.justo, umbrales.alto];
  const bordes = [min, ...cortes, max];
  const tramos = ['alerta', 'buena', 'justo', 'algo_alto', 'muy_alto'].map((codigo, i) => el('div', {
    class: 'medidor__tramo', 'data-veredicto': codigo, 'data-activo': codigo === veredicto.codigo,
    style: { flex: `${pos(bordes[i + 1]) - pos(bordes[i])} 1 0` },
  }));
  const [desde, objetivo, hasta] = [n.apertura, n.objetivo, n.techo].map((x) => pos(x / valorAjustado));
  return el('div', { class: 'medidor', role: 'img', 'aria-label': `El precio pedido es el ${f.pct(veredicto.ratio)} del valor ajustado. Tu rango va del ${f.pct(n.apertura / valorAjustado)} al ${f.pct(n.techo / valorAjustado)}.` },
    hasta > desde && el('div', { class: 'medidor__rango', style: { left: `${desde}%`, width: `${hasta - desde}%` } },
      el('span', {}, 'Tu rango'), el('i', { style: { left: `${((objetivo - desde) / (hasta - desde)) * 100}%` } })),
    el('div', { class: 'medidor__pista' }, tramos, el('div', { class: 'medidor__aguja', style: { left: `${pos(veredicto.ratio)}%` } })),
    el('div', { class: 'medidor__cortes' }, cortes.map((c) => el('span', { style: { left: `${pos(c)}%` } }, f.pct(c).replace(/\s/, '')))));
}

export function pintarResultado(contenedor, { analisis: a, referencia, datosFoto, config, desactualizado, acciones }) {
  const v = (k) => config[k].valor;
  const partes = [];
  const bloques = [];
  const bloque = (...hijos) => bloques.push(el('div', {}, ...hijos));

  if (desactualizado) partes.push(el('p', { class: 'aviso-linea' }, 'Cambiaste la ficha. Toca ANALIZAR OFERTA para actualizar este resultado.'));
  for (const b of a.banderas.filter((x) => x.nivel === 'roja')) {
    partes.push(el('div', { class: 'bandera bandera--roja' }, el('strong', {}, `Bandera roja: ${b.titulo.toLowerCase()}`), el('span', {}, b.mensaje)));
  }
  partes.push(el('div', { class: 'resultado__cabecera' },
    el('div', { class: 'resultado__oferta' },
      el('p', { class: 'resultado__nombre' }, f.nombreVehiculo(referencia)),
      el('p', { class: 'nota' }, `Modelo ${a.entrada.anio}, ${f.km(a.entrada.km)}`),
      a.entrada.precio && placaPrecio(a.entrada.precio, a.entrada.ciudad)),
    foto(datosFoto, { nombre: '', tipo: referencia.tipo, modo: a.modo, inmediata: true })));

  if (a.valorAjustado === null) {
    const anios = Object.keys(referencia.valores_cop);
    partes.push(el('div', { class: 'veredicto' },
      el('p', { class: 'veredicto__titulo' }, 'Sin valor de referencia para ese año'),
      el('p', { class: 'veredicto__texto' }, `Esta versión tiene valores de ${anios[0]} a ${anios.at(-1)}. Escribe el precio en anuncios parecidos para recibir un veredicto.`)));
  } else {
    if (a.veredicto) {
      const t = f.VEREDICTOS[a.veredicto.codigo];
      partes.push(el('div', { class: 'veredicto', 'data-veredicto': a.veredicto.codigo },
        el('p', { class: 'veredicto__titulo' }, t.titulo),
        el('p', { class: 'veredicto__texto' }, `Piden ${f.cop(a.entrada.precio)}, el ${f.pct(a.veredicto.ratio)} del valor ajustado. ${t.texto}`)),
      medidor(a, v('umbrales_veredicto'), v('interfaz')));
    } else {
      partes.push(el('div', { class: 'veredicto' },
        el('p', { class: 'veredicto__titulo' }, f.cop(a.valorAjustado)),
        el('p', { class: 'veredicto__texto' }, 'Este es el valor ajustado. Escribe el precio pedido para recibir un veredicto.')));
    }
    if (a.guia.estimado && a.mercado.origen !== 'anuncios') {
      partes.push(el('p', { class: 'aviso-linea' }, `El valor de ${a.entrada.anio} es una estimación: no hay dato para ese año y se calculó entre ${a.guia.vecinos[0]} y ${a.guia.vecinos[1]}.`));
    }

    if (a.mercado.origen === 'avaluo') partes.push(el('p', { class: 'aviso-linea' }, `Precio de mercado estimado: el avalúo oficial por ${f.factor(a.mercado.factor)}. Según el modelo puede fallar bastante. Escribe el precio en anuncios parecidos y el veredicto será más confiable.`));

    partes.push(el('h3', {}, 'Rango de negociación'),
      el('dl', { class: 'rango' },
        el('div', {}, el('dt', {}, 'Apertura'), el('dd', {}, f.cop(a.negociacion.apertura)), el('dd', { class: 'rango__uso' }, 'Empieza ofreciendo esto')),
        el('div', { class: 'rango__objetivo' }, el('dt', {}, 'Objetivo'), el('dd', {}, f.cop(a.negociacion.objetivo)), el('dd', { class: 'rango__uso' }, 'Trata de cerrar aquí')),
        el('div', {}, el('dt', {}, 'Techo'), el('dd', {}, f.cop(a.negociacion.techo)), el('dd', { class: 'rango__uso' }, 'No pagues más de esto'))));
    if (a.negociacion.inviable) partes.push(el('p', { class: 'aviso-linea' }, 'Poner los papeles al día cuesta más que el vehículo. No conviene comprarlo así.'));
    else if (a.negociacion.ajustado) partes.push(el('p', { class: 'aviso-linea' }, 'Los papeles pendientes bajaron todo el rango: el techo quedó por debajo del objetivo habitual.'));

    bloque(el('h3', {}, 'Cómo se llegó al valor'), lista([
      a.guia.valor === null ? null : [referencia.es_ejemplo ? 'Valor de ejemplo' : 'Avalúo oficial', [f.cop(a.guia.valor), a.guia.estimado ? [' ', sello('estimado')] : '', referencia.es_ejemplo ? [' ', sello('ejemplo')] : ''].flat()],
      a.mercado.origen === 'avaluo' ? ['Precio de mercado', [f.cop(a.mercado.valor), ' ', sello('estimado')]] : null,
      a.mercado.origen === 'anuncios' ? ['Anuncios parecidos', f.cop(a.mercado.valor)] : null,
      ['Kilometraje esperado', f.km(a.ajusteKm.esperado)],
      ['Ajuste por kilometraje', `${f.pctConSigno(a.ajusteKm.pct)}${a.ajusteKm.topado ? ' (tope)' : ''}`],
      a.ajusteColorPct ? ['Ajuste por color', f.pctConSigno(a.ajusteColorPct)] : null,
      ['Valor ajustado', f.cop(a.valorAjustado), 'lista__total'],
    ]));
  }

  if (a.pendientes.items.length) {
    bloque(el('h3', {}, 'Papeles pendientes'),
      el('p', { class: 'nota' }, a.valorAjustado === null ? 'Descuéntalos del precio que negocies.' : 'Ya están descontados del techo.'),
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

export function pintarEscalera(contenedor, escalon, { modo, buscar, buscarFoto, alElegir }) {
  contenedor.replaceChildren(...(escalon?.opciones ?? []).map((o) => {
    const r = buscar(o.id);
    return el('li', {}, el('button', { class: 'tarjeta', type: 'button', onclick: () => alElegir(o) },
      foto(buscarFoto(r), { nombre: '', tipo: r.tipo, modo }),
      el('span', { class: 'tarjeta__nombre' }, `${r.marca} ${r.linea}`),
      el('span', { class: 'tarjeta__detalle' }, r.version),
      el('span', { class: 'tarjeta__precio' }, ...detalleOpcion(o, r)),
      el('span', { class: 'tarjeta__detalle' }, o.por_que)));
  }));
}

export function pintarTambor(contenedor, { texto, opcion, referencia, datosFoto, modo, alCargar }) {
  contenedor.replaceChildren(...[
    referencia && foto(datosFoto, { nombre: '', tipo: referencia.tipo, modo, inmediata: true }),
    el('div', { class: 'tambor__texto' },
      el('strong', {}, opcion ? f.nombreVehiculo(referencia) : texto),
      opcion && el('p', {}, ...detalleOpcion(opcion, referencia)),
      opcion && el('p', {}, opcion.por_que),
      opcion && el('button', { class: 'enlace', type: 'button', onclick: alCargar }, 'Cargar en el formulario')),
  ].filter(Boolean));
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
