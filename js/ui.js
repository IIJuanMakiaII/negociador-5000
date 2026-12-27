// Renderizado. Recibe datos ya calculados y pinta el DOM; no calcula precios.

import * as f from './format.js';
import { posicionEnTramos } from './calc.js';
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

/** Icono de la hoja de símbolos de index.html. Siempre decorativo: el texto va al lado. */
export function icono(nombre) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icono');
  svg.setAttribute('aria-hidden', 'true');
  const uso = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  uso.setAttribute('href', `#i-${nombre}`);
  svg.append(uso);
  return svg;
}

export const sello = (texto, ok = false) => el('span', { class: ok ? 'sello sello--ok' : 'sello' }, texto);
export const selloParametro = (p) => (p.verificado ? sello('verificado', true) : sello('estimado'));

const lista = (filas) => el('dl', { class: 'lista' }, filas.filter(Boolean).map(([nombre, valor, clase]) =>
  el('div', { class: clase }, el('dt', {}, nombre), el('dd', {}, valor))));

/* ---------- Fotos ---------- */

const rutaFoto = (f) => f.url ?? `img/${f.archivo}`;

/** Foto real de la línea. Si no carga, prueba con la de reserva, y si tampoco, muestra la silueta y lo dice. `alCambiar` recibe la foto que quedó. */
export function foto(datos, { nombre, tipo, modo, inmediata = false, alCambiar }) {
  const marco = el('span', { class: 'foto' });
  const poner = (d) => {
    if (!d) {
      marco.classList.add('foto--dibujo');
      return marco.replaceChildren(silueta(tipo, modo), el('span', { class: 'foto__sin' }, 'Sin foto'));
    }
    marco.replaceChildren(el('img', {
      src: rutaFoto(d), alt: nombre, width: 640, height: 427, decoding: 'async', referrerpolicy: d.externa ? 'no-referrer' : null, loading: inmediata ? null : 'lazy',
      style: d.foco ? { 'object-position': d.foco } : {}, onerror: () => { poner(d.reserva); alCambiar?.(d.reserva); },
    }));
  };
  poner(datos);
  return marco;
}

const credito = (d) => (d.sitio ? ['Foto enlazada desde ', el('a', { href: d.pagina, target: '_blank', rel: 'noopener noreferrer' }, d.sitio), '. Es de su autor y no tiene licencia libre'] : d.externa ? [`Foto de un anuncio de CarroYa, modelo ${d.anio}. Es otro vehículo de la misma línea`] : ['Foto: ', el('a', { href: d.pagina, target: '_blank', rel: 'noopener noreferrer' }, d.autor), `, ${d.licencia}`]);

export function pintarVista(contenedor, { datos, referencia, modo }) {
  contenedor.hidden = !referencia;
  if (!referencia) return contenedor.replaceChildren();
  const nombre = `${referencia.marca} ${referencia.linea}`;
  const textoCredito = (d) => [...(d ? [...credito(d), '. Imagen ilustrativa. '] : []), 'El enlace abre Google Imágenes en otra pestaña. Esas fotos son de sus autores, no de esta página.'];
  const pie = el('p', { class: 'credito' }, ...textoCredito(datos));
  const marco = foto(datos, { nombre, tipo: referencia.tipo, modo, inmediata: true, alCambiar: (d) => pie.replaceChildren(...textoCredito(d)) });
  if (datos) marco.append(el('span', { class: 'rotulo', 'aria-hidden': 'true' }, nombre));
  contenedor.replaceChildren(marco,
    el('a', { class: 'enlace', href: enlaceFotos(referencia, modo), target: '_blank', rel: 'noopener noreferrer' }, icono('foto'), 'Ver fotos de este modelo'),
    pie);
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
    el('span', { class: 'tarjeta__precio' }, ...(l.min === l.max ? [f.millones(l.min)] : [el('span', {}, `Desde ${f.millones(l.min)} `, el('small', {}, `modelo ${l.anioMin}`)), el('span', {}, `Hasta ${f.millones(l.max)} `, el('small', {}, `modelo ${l.anioMax}`))]), ...(l.esEjemplo ? [' ', sello('ejemplo')] : []))))));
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
    const valores = Object.values(r.precios_cop).filter((v) => v > 0);
    const delAnio = anio ? r.precios_cop[anio] : null;
    const precio = delAnio ? f.cop(delAnio) : valores.length > 1 ? `${f.millones(Math.min(...valores))} a ${f.millones(Math.max(...valores))}` : f.millones(valores[0]);
    const detalle = [
      r.caja && `caja ${r.caja}`, r.traccion, `modelos ${rango(anios[0], anios.at(-1))}`,
      r.matriculas && `${f.num(r.matriculas)} ${r.matriculas === 1 ? 'matrícula' : 'matrículas'} con ese nombre`,
      r.base_valor === 'anuncios' && f.nombreBase(r).toLowerCase(),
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
  { clave: 'soat', texto: 'SOAT', inicial: 'si', riesgo: 'no', opciones: { si: 'Al día', no: 'Vencido' } },
  { clave: 'revision', texto: 'Técnico-mecánica', inicial: 'si', riesgo: 'no', opciones: { si: 'Al día', no: 'Vencida' } },
  { clave: 'impuestos', texto: 'Impuestos', inicial: 'si', riesgo: 'no', opciones: { si: 'Al día', no: 'Debe' } },
  { clave: 'traspaso', texto: 'Traspaso', inicial: 'no_se', riesgo: 'no', opciones: { si: 'Sin problemas', no: 'No puede hacerlo', no_se: 'No sé' } },
  { clave: 'multas', texto: 'Multas', inicial: 'no_se', riesgo: 'si', opciones: { no: 'Sin multas', si: 'Tiene multas', no_se: 'No sé' } },
  { clave: 'prenda', texto: 'Prenda o embargo', inicial: 'no_se', riesgo: 'si', opciones: { no: 'No tiene', si: 'Sí tiene', no_se: 'No sé' } },
];

export function pintarPapeles(contenedor) {
  contenedor.replaceChildren(...PAPELES.map((p) => el('div', { class: 'papel', 'data-riesgo': p.riesgo },
    el('label', { for: `papel-${p.clave}` }, p.texto),
    el('span', { class: 'papel__marco' }, icono('duda'),
      el('select', { id: `papel-${p.clave}`, name: p.clave }, Object.entries(p.opciones).map(([valor, texto]) =>
        el('option', { value: valor, selected: valor === p.inicial }, texto)))))));
}

export function marcarRiesgos(contenedor) {
  for (const fila of contenedor.children) {
    const { value } = fila.querySelector('select');
    fila.dataset.estado = value === 'no_se' ? 'duda' : value === fila.dataset.riesgo ? 'riesgo' : 'bien';
    fila.querySelector('use').setAttribute('href', { duda: '#i-duda', riesgo: '#i-mal', bien: '#i-bien' }[fila.dataset.estado]);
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

/** El precio pedido en amarillo de placa: es el dato que se discute en todo el resultado. */
const placaPrecio = ({ entrada, veredicto }) => el('p', { class: 'placa placa--precio' },
  el('span', { class: 'placa__numero' }, f.cop(entrada.precio), ' ', el('small', {}, 'COP')),
  el('span', { class: 'placa__ciudad' }, veredicto ? `Piden el ${f.pct(veredicto.ratio)} del valor ajustado` : 'Precio pedido'));

const NOMBRES_TRAMO = { alerta: 'Alerta', buena: 'Buena oferta', justo: 'Precio justo', algo_alto: 'Algo alto', muy_alto: 'Muy alto' };

/** Regla del precio: cinco tramos del mismo ancho, los cortes reales debajo y un globo en lo que piden. */
function medidor({ veredicto }, u, interfaz) {
  const bordes = [interfaz.medidor_ratio_min, u.alerta_bajo, u.buena, u.justo, u.alto, interfaz.medidor_ratio_max];
  const tramos = Object.entries(NOMBRES_TRAMO).map(([codigo, nombre]) => [{ 'data-veredicto': codigo, 'data-activo': codigo === veredicto.codigo }, nombre]);
  return el('div', { class: 'medidor', role: 'img', style: { '--x': `${posicionEnTramos(veredicto.ratio, bordes)}%` }, 'aria-label': `El precio pedido es el ${f.pct(veredicto.ratio)} del valor ajustado: ${NOMBRES_TRAMO[veredicto.codigo].toLowerCase()}.` },
    el('div', { class: 'medidor__pista' }, tramos.map(([datos]) => el('span', { class: 'medidor__tramo', ...datos })),
      el('span', { class: 'medidor__globo' }, f.pct(veredicto.ratio)), el('span', { class: 'medidor__punta' })),
    el('div', { class: 'medidor__cortes' }, bordes.slice(1, -1).map((c) => el('span', { style: { left: `${posicionEnTramos(c, bordes)}%` } }, f.pct(c)))),
    el('div', { class: 'medidor__nombres' }, tramos.map(([datos, nombre]) => el('span', datos, nombre))));
}

export function pintarResultado(contenedor, { analisis: a, referencia, config, desactualizado, acciones, panelComparables = null }) {
  const v = (k) => config[k].valor;
  const partes = [];
  const bloques = [];
  const confirmar = [];
  const bloque = (...hijos) => bloques.push(...hijos);

  if (desactualizado) partes.push(el('p', { class: 'aviso-linea' }, 'Cambiaste la ficha. Toca ANALIZAR OFERTA para actualizar este resultado.'));
  for (const b of a.banderas.filter((x) => x.nivel === 'roja')) {
    partes.push(el('div', { class: 'bandera bandera--roja' }, icono('alerta'), el('p', {}, el('strong', {}, `Bandera roja: ${b.titulo.toLowerCase()}`), b.mensaje)));
  }
  partes.push(el('div', { class: 'resultado__cabecera' },
    el('div', { class: 'resultado__oferta' },
      el('p', { class: 'resultado__nombre' }, f.nombreVehiculo(referencia)),
      el('p', { class: 'nota' }, `Modelo ${a.entrada.anio}, ${f.km(a.entrada.km)}`)),
    a.entrada.precio && placaPrecio(a)));

  if (a.valorAjustado === null) {
    const anios = Object.keys(referencia.valores_cop);
    partes.push(el('div', { class: 'veredicto' },
      el('div', {}, el('p', { class: 'veredicto__titulo' }, 'Sin valor de referencia para ese año'),
      el('p', { class: 'veredicto__texto' }, `Esta versión tiene valores de ${anios[0]} a ${anios.at(-1)}. Escribe el precio en anuncios parecidos para recibir un veredicto.`))));
  } else {
    if (a.veredicto) {
      const t = f.VEREDICTOS[a.veredicto.codigo];
      const provisional = f.esProvisional(a, referencia);
      partes.push(el('div', { class: 'veredicto', 'data-veredicto': provisional ? null : a.veredicto.codigo },
        icono(provisional ? 'duda' : ['buena', 'justo'].includes(a.veredicto.codigo) ? 'bien' : 'alerta'),
        el('div', {},
          el('p', { class: 'veredicto__titulo' }, `${f.tituloVeredicto(a, referencia)} (${f.pct(a.veredicto.ratio)})`),
          el('p', { class: 'veredicto__texto' }, provisional ? 'No tenemos anuncios suficientes de esta versión y el precio real puede ser muy distinto. Antes de negociar, busca tres anuncios parecidos y escribe su precio en la ficha.' : t.texto))),
      medidor(a, v('umbrales_veredicto'), v('interfaz')));
    } else {
      partes.push(el('div', { class: 'veredicto' },
        el('div', {},
          el('p', { class: 'veredicto__titulo' }, `Valor ajustado: ${f.cop(a.valorAjustado)}`),
          el('p', { class: 'veredicto__texto' }, 'Escribe el precio pedido para recibir un veredicto.'))));
    }
    if (a.guia.estimado && a.mercado.origen !== 'anuncios') {
      partes.push(el('p', { class: 'aviso-linea' }, `El valor de ${a.entrada.anio} es una estimación: no hay dato para ese año y se calculó entre ${a.guia.vecinos[0]} y ${a.guia.vecinos[1]}.`));
    }

    if (a.mercado.origen === 'avaluo') partes.push(el('p', { class: 'aviso-linea' }, `Precio de mercado estimado: el avalúo oficial por ${f.factor(a.mercado.factor)}, ${referencia.factor_anuncios ? `según ${referencia.factor_anuncios} anuncios reales de ${referencia.factor_de === 'version' ? 'esta versión o muy parecidas' : `${referencia.marca} ${referencia.linea}`}. ${referencia.factor_de === 'linea' ? 'No hay suficientes de esta versión, así que puede fallar más' : 'Son precios pedidos, no de cierre'}${referencia.factor_anuncios < 5 ? '. Son muy pocos, así que puede fallar bastante' : ''}` : 'el promedio general, porque no hay suficientes anuncios de esta línea. Puede fallar bastante'}. Escribe el precio en anuncios parecidos y el veredicto será más confiable.`));

    if (a.mercado.origen === 'muestra') partes.push(el('p', { class: 'aviso-linea' }, `Precio de mercado estimado con ${referencia.anuncios ? `${referencia.anuncios} anuncios` : 'anuncios'} de esta línea, de varios años. Es una muestra pequeña y son precios pedidos, no de cierre. Escribe el precio en anuncios parecidos y el veredicto será más confiable.`));

    if (panelComparables) partes.push(panelComparables);

    partes.push(el('h3', {}, 'Rango de negociación'),
      el('dl', { class: 'rango' },
        el('div', {}, el('dt', {}, 'Apertura'), el('dd', {}, f.cop(a.negociacion.apertura)), el('dd', { class: 'rango__uso' }, 'Empieza ofreciendo esto')),
        el('div', { class: 'rango__objetivo' }, el('dt', {}, 'Objetivo'), el('dd', {}, f.cop(a.negociacion.objetivo)), el('dd', { class: 'rango__uso' }, 'Trata de cerrar aquí')),
        el('div', {}, el('dt', {}, 'Techo'), el('dd', {}, f.cop(a.negociacion.techo)), el('dd', { class: 'rango__uso' }, 'No pagues más de esto'))));
    if (a.negociacion.inviable) partes.push(el('p', { class: 'aviso-linea' }, 'Poner los papeles al día cuesta más que el vehículo. No conviene comprarlo así.'));
    else if (a.negociacion.ajustado) partes.push(el('p', { class: 'aviso-linea' }, 'Los papeles pendientes bajaron todo el rango: el techo quedó por debajo del objetivo habitual.'));

    bloque(el('h3', {}, 'Cómo se llegó al valor'), lista([
      a.guia.valor === null ? null : [f.nombreBase(referencia), [f.cop(a.guia.valor), a.guia.estimado || a.mercado.origen === 'muestra' ? [' ', sello('estimado')] : '', referencia.es_ejemplo ? [' ', sello('ejemplo')] : ''].flat()],
      a.mercado.origen === 'comparables' ? [`Mediana de ${f.num(a.comparables.n)} anuncios, a kilometraje normal`, f.cop(a.mercado.valor)] : null,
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
    confirmar.push(el('h3', {}, 'Por confirmar'),
      ...dudas.map((b) => el('p', {}, el('strong', {}, `${b.titulo}. `), b.mensaje)));
  }
  const ciudad = v('ciudades').find((c) => c.nombre === a.entrada.ciudad);
  if (ciudad) {
    const regla = ciudad.pico_y_placa?.[a.modo];
    confirmar.push(el('h3', {}, `Pico y placa en ${ciudad.nombre} `, regla ? sello('estimado') : ''),
      el('p', {}, regla ? `${regla} Confírmalo en la secretaría de movilidad.` : 'No tenemos este dato. Consúltalo en la secretaría de movilidad.'));
  }
  partes.push(...bloques);
  if (confirmar.length) partes.push(el('div', { class: 'confirmar' }, confirmar));
  partes.push(el('div', { class: 'acciones' },
    el('button', { class: 'boton', type: 'button', onclick: acciones.copiar }, icono('copiar'), 'Copiar resumen'),
    el('a', { class: 'boton', href: acciones.whatsapp, target: '_blank', rel: 'noopener noreferrer' }, icono('mensaje'), 'Compartir por WhatsApp'),
    el('button', { class: 'boton', type: 'button', onclick: acciones.descargar }, icono('bajar'), 'Descargar informe'),
    el('button', { class: 'boton', type: 'button', onclick: acciones.comparar }, icono('comparar'), 'Comparar con otra'),
    el('a', { class: 'boton', href: acciones.revision }, icono('lista'), 'Lista para ir a verlo')));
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

const detalleOpcion = (o, r) => [`${o.anio}, ${f.cop(r.precios_cop[o.anio])}`, r.es_ejemplo ? [' ', sello('ejemplo')] : []].flat();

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
