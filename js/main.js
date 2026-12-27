// Arranque, cambio de modo y eventos.

import * as calc from './calc.js';
import * as f from './format.js';
import * as ui from './ui.js';
import * as uc from './ui_costos.js';
import { calcularTenencia, compararOfertas } from './costos.js';
import * as ucomp from './ui_comparables.js';
import { analizarSoloAnuncios } from './comparables.js';
import { leerAnuncio, prepararLineas } from './reconocer.js';
import { cargarDatos, claveFoto, fotoDeAnuncio, fotoEnlazada, hayEjemplos } from './data.js';
import { agruparLineas, aniosDe, filtrarLineas, versionesDe } from './catalogo.js';
import { agregarAlHistorial, borrarHistorial, historialPersistente, huella, leerHistorial } from './storage.js';
import { actual, buscarReferencia, entusiastas, estado, parametro, referencias } from './state.js';

const { $ } = ui;
const menosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Utilidades ---------- */

let temporizadorAviso;
function avisar(texto) {
  clearTimeout(temporizadorAviso);
  $('aviso').textContent = texto;
  temporizadorAviso = setTimeout(() => { $('aviso').textContent = ''; }, parametro('interfaz').aviso_ms);
}

/** Pone puntos de miles mientras se escribe, sin mover el cursor de su dígito. */
function formatearEnVivo(input) {
  const digitosDespues = input.value.slice(input.selectionEnd).replace(/\D/g, '').length;
  input.value = f.num(f.leerEntero(input.value) ?? NaN);
  let pos = input.value.length;
  for (let faltan = digitosDespues; faltan > 0 && pos > 0; pos--) if (/\d/.test(input.value[pos - 1])) faltan--;
  input.setSelectionRange(pos, pos);
}

/** Lleva la vista a un nodo y le da el foco, o al campo que toca llenar si es otro. */
function mostrarPanel(nodo, foco = nodo) {
  nodo.scrollIntoView({ behavior: menosMovimiento.matches ? 'auto' : 'smooth', block: 'start' });
  foco.focus({ preventScroll: true });
}

/** Último año de cada línea en el catálogo, para no mostrar de portada una generación que no está. */
const ultimosAnios = {};
function ultimoAnio(modo, clave) {
  ultimosAnios[modo] ??= new Map([...Map.groupBy(estado.datos.referencias[modo], claveFoto)].map(([k, rs]) => [k, Math.max(...rs.flatMap((r) => Object.keys(r.valores_cop).map(Number)))]));
  return ultimosAnios[modo].get(clave) ?? null;
}

/** Foto de un anuncio de CarroYa, del año pedido o del último de la línea. Si no hay o no carga, la foto con licencia; después la enlazada de otra página y, si nada carga, el dibujo. */
function datosFoto(r, modo = estado.modo, anio = null) {
  if (!r) return undefined;
  const clave = typeof r === 'string' ? r : claveFoto(r);
  const enlazada = fotoEnlazada(estado.datos.fotos, modo, clave);
  const conLicencia = estado.datos.fotos[modo][clave];
  const reserva = conLicencia ? { ...conLicencia, reserva: enlazada } : enlazada;
  const deAnuncio = fotoDeAnuncio(estado.datos.fotosAnuncios, modo, clave, anio ?? ultimoAnio(modo, clave));
  return deAnuncio ? { ...deAnuncio, reserva } : reserva;
}

/* ---------- Ficha ---------- */

const unicos = (lista) => [...new Set(lista)].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));

function llenarLineas() {
  const marca = $('marca').value;
  const lineas = unicos(referencias().filter((r) => r.marca === marca).map((r) => r.linea));
  ui.llenarSelect($('linea'), lineas, marca ? 'Elige' : 'Sin marca');
  $('linea').disabled = !marca;
  if (lineas.length === 1) $('linea').value = lineas[0];
  llenarVersiones();
}

const lineaElegida = () => ({ marca: $('marca').value, linea: $('linea').value });
const anioElegido = () => Number($('anio').value) || null;

/** Al cambiar de línea: años con valor primero, y la versión solo si no hay más opciones. */
function llenarVersiones() {
  const versiones = versionesDe(referencias(), lineaElegida());
  llenarAnios(versiones);
  $('v-texto').value = '';
  $('version').value = versiones.length === 1 ? versiones[0].id : '';
  pintarVersiones();
}

function llenarAnios(versiones) {
  const antes = $('anio').value;
  const { anio_min: minimo } = parametro('limites_formulario');
  const todos = Array.from({ length: estado.anioActual + 2 - minimo }, (_, i) => estado.anioActual + 1 - i);
  const conValor = aniosDe(versiones);
  const resto = todos.filter((a) => !conValor.includes(a));
  ui.llenarSelect($('anio'), conValor.length ? [{ grupo: 'Con valor de referencia', opciones: conValor }, { grupo: 'Sin dato exacto de ese año', opciones: resto }] : todos, 'Elige');
  $('anio').value = antes;
}

function pintarVersiones() {
  const linea = lineaElegida();
  const anio = anioElegido();
  const todas = versionesDe(referencias(), linea);
  const elegida = buscarReferencia($('version').value);
  const delAnio = versionesDe(todas, { ...linea, anio });
  const base = delAnio.length ? delAnio : todas;
  const lista = elegida ? [elegida] : versionesDe(base, { ...linea, texto: $('v-texto').value });
  ui.pintarVersiones($('versiones-lista'), lista, { modo: estado.modo, anio, elegida: elegida?.id, alElegir: elegirVersion });
  const plural = (n) => `${n} ${n === 1 ? 'versión' : 'versiones'}`;
  $('versiones-filtro').hidden = Boolean(elegida) || todas.length < 6;
  $('versiones-conteo').textContent = !todas.length ? 'Elige marca y línea para ver las versiones.'
    : elegida ? ''
      : !lista.length ? 'Ninguna versión coincide. Prueba con otra palabra.'
        : anio && !delAnio.length ? `Ninguna tiene valor para ${anio}. Estas son las ${plural(todas.length)} de la línea.`
          : `${plural(lista.length)}${anio ? ` con valor en ${anio}` : ''}. ${anio ? '' : 'Elige el año para ver el valor exacto.'}`;
  const otras = base.filter((r) => r.id !== elegida?.id).length;
  $('versiones-cambiar').hidden = !elegida || !otras;
  $('versiones-cambiar').textContent = `Ver ${otras === 1 ? 'la otra versión' : `las otras ${otras} versiones`}${anio && delAnio.length ? ` de ${anio}` : ''}`;
  const muestra = elegida ?? todas[0];
  ui.pintarVista($('vista'), { datos: datosFoto(muestra, estado.modo, anio), referencia: muestra, modo: estado.modo });
  if (!actual().analisis) pintarCostos();
}

function elegirVersion(id) {
  $('version').value = id;
  pintarVersiones();
  validarCampo('version');
  marcarDesactualizado();
  $('versiones-lista').querySelector('input:checked')?.focus({ preventScroll: true });
}

/** Un año que la versión elegida no tiene, pero otras sí, obliga a elegir de nuevo. */
function cambiarAnio() {
  validarCampo('anio');
  const elegida = buscarReferencia($('version').value);
  const anio = anioElegido();
  if (elegida && anio && !elegida.precios_cop[anio] && versionesDe(referencias(), { ...lineaElegida(), anio }).length) {
    $('version').value = '';
    avisar(`${elegida.version} no tiene valor para ${anio}. Elige entre las versiones de ese año.`);
  }
  pintarVersiones();
}

function leerFicha() {
  const datos = new FormData($('ficha'));
  return {
    id: datos.get('version') ?? '',
    marca: datos.get('marca') ?? '',
    linea: datos.get('linea') ?? '',
    anio: Number.parseInt(datos.get('anio'), 10),
    km: f.leerEntero(datos.get('km')),
    precio: f.leerEntero(datos.get('precio')),
    anuncios: f.leerEntero(datos.get('anuncios')),
    color: datos.get('color'),
    ciudad: datos.get('ciudad'),
    papeles: Object.fromEntries(ui.PAPELES.map((p) => [p.clave, datos.get(p.clave)])),
  };
}

const pintarCiudad = () => { $('precio-ciudad').textContent = $('ciudad').value; };

function escribirFicha(ficha) {
  $('ficha').reset();
  for (const campo of ['version', 'anio', 'km', 'precio', 'anuncios']) ui.pintarError(campo);
  $('marca').value = ficha?.marca ?? '';
  llenarLineas();
  if (ficha) {
    $('linea').value = ficha.linea;
    llenarVersiones();
    $('version').value = ficha.id ?? '';
    $('anio').value = Number.isInteger(ficha.anio) ? ficha.anio : '';
    $('km').value = f.num(ficha.km ?? NaN);
    $('precio').value = f.num(ficha.precio ?? NaN);
    $('anuncios').value = f.num(ficha.anuncios ?? NaN);
    for (const campo of ['color', 'ciudad']) if (ficha[campo]) $(campo).value = ficha[campo];
    for (const p of ui.PAPELES) {
      const respuesta = ficha.papeles?.[p.clave];
      if (respuesta in p.opciones) $(`papel-${p.clave}`).value = respuesta;
    }
  }
  pintarVersiones();
  pintarCiudad();
  ui.marcarRiesgos($('papeles'));
}

function erroresFicha() {
  return calc.validarFormulario(leerFicha(), parametro('limites_formulario'), estado.anioActual);
}

function validarCampo(campo) {
  ui.pintarError(campo, erroresFicha()[campo]);
}

function marcarDesactualizado() {
  const s = actual();
  if (s.analisis && !s.desactualizado) {
    s.desactualizado = true;
    pintarResultado();
  }
}

function cargarEntusiasta(opcion) {
  const r = buscarReferencia(opcion.id);
  const kmPorAnio = parametro(estado.modo === 'carros' ? 'km_esperados_por_anio_carro' : 'km_esperados_por_anio_moto');
  escribirFicha({ id: r.id, marca: r.marca, linea: r.linea, anio: opcion.anio, km: calc.kmEsperado(opcion.anio, estado.anioActual, kmPorAnio), precio: null });
  marcarDesactualizado();
  mostrarPanel($('vista'), $('km'));
  avisar(`Ficha cargada: ${r.marca} ${r.linea}, con el kilometraje esperado. Cámbialo por el real.`);
}

/* ---------- Pegar un anuncio ---------- */

let lineasConocidas;
/** Líneas del catálogo y las que solo tienen anuncios. Se arma la primera vez que alguien pega algo. */
function conocidas() {
  const { referencias: refs, comparables } = estado.datos;
  return lineasConocidas ??= prepararLineas(['carros', 'motos'].flatMap((tipo) => {
    const claves = new Set(refs[tipo].map(claveFoto));
    for (const [k, l] of Object.entries(comparables?.[tipo] ?? {})) if (l.fuera) claves.add(k);
    return [...claves].map((k) => { const [marca, linea] = k.split('|'); return { marca, linea, tipo }; });
  }));
}

function leerPegado() {
  const texto = $('pegar').value.trim();
  const decir = (t) => { $('pegar-estado').textContent = t; };
  $('pegar-resultado').replaceChildren();
  if (!texto) { decir('Pega primero el título o el texto del anuncio.'); $('pegar').focus(); return; }
  const leido = leerAnuncio(texto, conocidas(), { anioActual: estado.anioActual, tipo: estado.modo });
  if (!leido.linea) { decir(leido.marca ? `Vimos que es ${leido.marca}, pero no cuál línea. Elígela en la ficha.` : 'No reconocimos el vehículo. Elígelo en la ficha.'); return; }
  const faltan = [['anio', 'el año'], ['km', 'el kilometraje'], ['precio', 'el precio']].filter(([k]) => leido[k] === null).map(([, t]) => t);
  const falta = faltan.length ? ` No encontramos ${new Intl.ListFormat('es').format(faltan)}.` : '';
  const clave = `${leido.marca}|${leido.linea}`;
  if (leido.tipo !== estado.modo) cambiarModo(leido.tipo);
  if (referencias().some((r) => claveFoto(r) === clave)) {
    escribirFicha({ ...leido, id: '' });
    $('pegar').value = texto; // escribirFicha limpia todo el formulario
    marcarDesactualizado();
    decir(`Llenamos la ficha con ${leido.marca} ${leido.linea}.${falta}${$('version').value ? ' Revisa los datos y analiza.' : ' Elige la versión y revisa los datos.'}`);
    return;
  }
  const kmPorAnio = parametro(estado.modo === 'carros' ? 'km_esperados_por_anio_carro' : 'km_esperados_por_anio_moto');
  const resultado = leido.anio && analizarSoloAnuncios(estado.datos.comparables[estado.modo][clave], leido, {
    ajuste: { anioActual: estado.anioActual, kmPorAnio, ajustePorKm: parametro('ajuste_por_km')[estado.modo], tope: parametro('tope_ajuste_km') }, redondeo: parametro('redondeo_cop'),
  });
  if (!resultado) { decir(`${leido.marca} ${leido.linea} no está en el catálogo${leido.anio ? ` y no hay anuncios suficientes del ${leido.anio}` : '. Escribe también el año'}.`); return; }
  decir(`Encontramos ${leido.marca} ${leido.linea}.${falta}`);
  ucomp.pintarSoloAnuncios($('pegar-resultado'), { resultado, leido, modo: estado.modo,
    argumentos: f.construirArgumentos({ estadistica: resultado.estadistica, anio: leido.anio, diferencia: resultado.diferencia }),
    datosFoto: fotoDeAnuncio(estado.datos.fotosAnuncios, estado.modo, clave, leido.anio) });
}

/* ---------- Catálogo ---------- */

let lineasModo = [];
let visibles = 0;
const filtro = { tipo: '' };

function pintarCatalogo({ mantener = false } = {}) {
  const datos = new FormData($('filtros'));
  const pagina = parametro('interfaz').catalogo_por_pagina;
  if (!mantener) visibles = pagina;
  const lista = filtrarLineas(lineasModo, { texto: datos.get('texto'), marca: datos.get('marca'), orden: datos.get('orden'), tope: Number(datos.get('tope')) || null, tipo: filtro.tipo });
  ui.pintarCatalogo($('catalogo'), lista.slice(0, visibles), { modo: estado.modo, buscarFoto: (clave) => datosFoto(clave), alElegir: elegirDelCatalogo });
  const nombre = estado.modo === 'carros' ? 'carros' : 'motos';
  $('catalogo-conteo').textContent = lista.length ? `Mostrando ${Math.min(visibles, lista.length)} de ${lista.length} ${nombre}.` : `Ningún resultado. Quita un filtro o prueba con otra palabra.`;
  const faltan = lista.length - visibles;
  $('catalogo-mas').hidden = faltan <= 0;
  $('catalogo-mas').textContent = `Ver ${Math.min(faltan, pagina)} más`;
}

function prepararCatalogo() {
  lineasModo = agruparLineas(referencias());
  filtro.tipo = '';
  $('filtros').reset();
  $('f-texto').placeholder = estado.modo === 'carros' ? 'Mazda, híbrido, 4x4…' : 'Pulsar, scooter, ABS…';
  ui.llenarSelect($('f-marca'), unicos(lineasModo.map((l) => l.marca)), 'Todas');
  ui.llenarSelect($('f-tope'), entusiastas().map((e) => ({ valor: e.escalon_cop, texto: `Hasta ${f.millones(e.escalon_cop)}` })), 'Cualquiera');
  const tipos = unicos(lineasModo.map((l) => l.tipo));
  ui.pintarFichas($('f-tipos'), 'tipo', [{ valor: '', texto: 'Todos' }, ...tipos.map((t) => ({ valor: t, texto: `${t[0].toUpperCase()}${t.slice(1)}` }))], '',
    (tipo) => { filtro.tipo = tipo; pintarCatalogo(); });
  pintarCatalogo();
}

function elegirDelCatalogo(l) {
  escribirFicha({ marca: l.marca, linea: l.linea, id: l.versiones.length === 1 ? l.versiones[0].id : '' });
  marcarDesactualizado();
  mostrarPanel($('vista'), $('anio'));
  avisar(`${l.marca} ${l.linea} en la ficha. Elige el año${l.versiones.length > 1 ? ' y la versión' : ''}.`);
}

/* ---------- Escalera ---------- */

function pintarEscalera(indice = Math.min(3, entusiastas().length - 1)) {
  ui.pintarFichas($('escalera-topes'), 'escalon', entusiastas().map((e, i) => ({ valor: i, texto: `Hasta ${f.millones(e.escalon_cop)}` })), indice, pintarOpciones);
  pintarOpciones(indice);
}

function pintarOpciones(indice) {
  ui.pintarEscalera($('escalera'), entusiastas()[indice], { modo: estado.modo, buscar: buscarReferencia, buscarFoto: datosFoto, alElegir: cargarEntusiasta });
}

/* ---------- Resultado ---------- */

function pintarResultado() {
  pintarCostos();
  const { analisis, desactualizado } = actual();
  if (!analisis) return ui.pintarEspera($('resultado-cuerpo'), estado.modo, parametro('umbrales_veredicto'));
  const referencia = buscarReferencia(analisis.entrada.id);
  const resumen = f.construirResumen(analisis, referencia);
  ui.pintarResultado($('resultado-cuerpo'), {
    analisis, referencia, desactualizado, config: estado.datos.config,
    panelComparables: analisis.comparables && ucomp.pintarComparables({
      estadistica: analisis.comparables, anio: analisis.entrada.anio, precio: analisis.entrada.precio, argumentos: f.argumentosDe(analisis),
      datosFoto: fotoDeAnuncio(estado.datos.fotosAnuncios, estado.modo, claveFoto(referencia), analisis.entrada.anio),
      nombre: `${referencia.marca} ${referencia.linea}`, modo: estado.modo, tipo: referencia.tipo,
    }),
    acciones: { copiar: () => copiar(resumen), whatsapp: `https://wa.me/?text=${encodeURIComponent(resumen)}`,
      descargar: () => descargar(f.nombreInforme(referencia, analisis.entrada.anio), f.construirInforme(analisis, referencia, new Date(), tenenciaDe(estado.modo, analisis))),
      comparar: () => compararActual(analisis),
      revision: `revision.html#${new URLSearchParams({ modo: estado.modo, v: `${referencia.marca} ${referencia.linea} ${analisis.entrada.anio}` })}` },
  });
}

/* ---------- Costo a 3 años y curva ---------- */

function tenenciaDe(modo, analisis, kmAnual = estado.uso.kmAnual) {
  return calcularTenencia({ analisis, referencia: buscarReferencia(analisis.entrada.id, modo), config: estado.datos.config, anioActual: estado.anioActual,
    uso: { kmAnual, rendimiento: estado.uso.rendimiento[analisis.entrada.id] } });
}

/** Con análisis muestra ese vehículo; sin análisis, la curva de la versión elegida en la ficha. */
function pintarCostos({ campos = true } = {}) {
  const { analisis, desactualizado } = actual();
  const referencia = buscarReferencia(analisis?.entrada.id ?? $('version').value);
  $('tenencia').hidden = !referencia;
  if (!referencia) return;
  const tenencia = analisis && tenenciaDe(estado.modo, analisis);
  $('tenencia-nombre').textContent = `${f.nombreVehiculo(referencia)}${analisis ? `, modelo ${analisis.entrada.anio}` : ''}${desactualizado ? '. Cambiaste la ficha: esto es del último análisis.' : ''}`;
  $('tenencia-uso').hidden = !tenencia;
  if (campos && tenencia) {
    $('uso-km').value = f.num(tenencia.uso.kmAnual);
    $('uso-rendimiento').value = f.num(tenencia.uso.rendimiento);
  }
  if (tenencia) $('uso-pista').textContent = `Galón a ${f.cop(tenencia.uso.galon)} en ${analisis.entrada.ciudad}. El rendimiento es estimado: si sabes el real, cámbialo.`;
  uc.pintarTenencia($('tenencia-costos'), { analisis, tenencia });
  pintarCurva(referencia, analisis, tenencia);
}

function pintarCurva(referencia, analisis, tenencia) {
  const anio = analisis?.entrada.anio ?? anioElegido();
  const valorDe = (a) => calc.obtenerValorGuia(referencia.precios_cop, a).valor;
  // Si la reventa no sale de la curva, un punto "En 3 años" sobre ella mostraría otro valor.
  const futuro = tenencia?.metodoReventa === 'curva' ? anio - tenencia.anios : null;
  uc.pintarCurva($('curva'), { precios: referencia.precios_cop, salto: parametro('salto_generacion'), marcas: anio ? [
    { anio, valor: valorDe(anio), texto: `Hoy: ${anio}` },
    ...(futuro ? [{ anio: futuro, valor: valorDe(futuro), texto: `En ${tenencia.anios} años`, abajo: true }] : []),
  ] : [] });
}

function prepararCostos() {
  const cambiar = (campo, guardar) => {
    campo.addEventListener('input', () => { formatearEnVivo(campo); guardar(f.leerEntero(campo.value) || null); pintarCostos({ campos: false }); pintarComparador({ campos: campo !== $('comparar-km') }); });
    // Un campo vacío vuelve al valor esperado, y se ve.
    campo.addEventListener('change', () => { pintarCostos(); pintarComparador(); });
  };
  cambiar($('uso-km'), (n) => { estado.uso.kmAnual = n; });
  cambiar($('comparar-km'), (n) => { estado.uso.kmAnual = n; });
  cambiar($('uso-rendimiento'), (n) => { estado.uso.rendimiento[actual().analisis.entrada.id] = n; });
  let ancho = 0;
  new ResizeObserver(([{ contentRect }]) => {
    if (Math.abs(contentRect.width - ancho) < 2) return;
    ancho = contentRect.width;
    if (ancho) pintarCostos({ campos: false });
  }).observe($('curva'));
}

/* ---------- Comparador ---------- */

/** Entradas del historial que ocupan los dos lados. */
function elegidas(historial) {
  const [a, b] = estado.comparar ?? historial.slice(0, 2).map(huella);
  return [a, b].map((x) => historial.find((h) => huella(h) === x) ?? null);
}

function pintarComparador({ campos = true } = {}) {
  const historial = leerHistorial().filter((h) => buscarReferencia(h.entrada.id, h.modo));
  const lados = elegidas(historial);
  for (const [i, id] of ['comparar-a', 'comparar-b'].entries()) {
    const otro = lados[1 - i];
    ui.llenarSelect($(id), historial.filter((h) => h !== otro).map((h) => ({ valor: huella(h), texto: `${h.nombre} ${h.entrada.anio}, ${h.entrada.precio ? f.cop(h.entrada.precio) : 'sin precio'}, ${f.km(h.entrada.km)}` })), historial.length ? 'Elige una oferta' : 'Aún no hay ofertas');
    $(id).value = lados[i] ? huella(lados[i]) : '';
    $(id).disabled = !historial.length;
  }
  const completos = lados.every(Boolean);
  // Un carro y una moto se comparan con el mismo recorrido: el del carro.
  const mixto = completos && lados[0].modo !== lados[1].modo;
  const kmAnual = estado.uso.kmAnual ?? (mixto ? parametro('km_esperados_por_anio_carro') : null);
  const ofertas = lados.map((h) => {
    if (!h) return null;
    const referencia = buscarReferencia(h.entrada.id, h.modo);
    const analisis = calc.analizarOferta({ entrada: h.entrada, referencia, modo: h.modo, config: estado.datos.config, anioActual: estado.anioActual });
    return { referencia, analisis, tenencia: tenenciaDe(h.modo, analisis, kmAnual) };
  });
  $('comparar-uso').hidden = !completos;
  if (campos && completos) $('comparar-km').value = f.num(ofertas.find((o) => o.tenencia)?.tenencia.uso.kmAnual ?? NaN);
  uc.pintarComparacion($('comparacion'), { ofertas, resultado: completos ? compararOfertas(...ofertas, parametro('comparador')) : null });
}

function prepararComparador() {
  for (const [i, id] of ['comparar-a', 'comparar-b'].entries()) {
    $(id).addEventListener('change', () => {
      const par = elegidas(leerHistorial()).map((h) => (h ? huella(h) : null));
      par[i] = $(id).value || null;
      estado.comparar = par;
      pintarComparador();
    });
  }
}

/** Fija la oferta de la pantalla a la izquierda y deja libre el otro lado si no hay con qué comparar. */
function compararActual(analisis) {
  const historial = leerHistorial();
  const esta = historial.find((h) => h.modo === estado.modo && JSON.stringify(h.entrada) === JSON.stringify(analisis.entrada));
  const otra = historial.find((h) => h !== esta);
  estado.comparar = null;
  if (esta) estado.comparar = [huella(esta), otra ? huella(otra) : null];
  pintarComparador();
  if (!otra) estado.comparar = null;
  mostrarPanel($('comparador'), $('comparar-b'));
  if (!otra) avisar('Ya quedó esta. Analiza la otra oferta y vuelve al comparador.');
}

/** Guarda un texto como archivo, sin salir del navegador. */
function descargar(nombre, texto) {
  // La marca inicial hace que los editores viejos de Windows lean bien las tildes.
  const url = URL.createObjectURL(new Blob([`\uFEFF${texto}`], { type: 'text/plain;charset=utf-8' }));
  const enlace = ui.el('a', { href: url, download: nombre });
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  avisar(`Informe descargado: ${nombre}`);
}

async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    avisar('Resumen copiado');
  } catch {
    const area = ui.el('textarea', { class: 'solo-lector', readonly: true });
    area.value = texto;
    document.body.append(area);
    area.select();
    const copiado = document.execCommand('copy');
    area.remove();
    avisar(copiado ? 'Resumen copiado' : 'El navegador no permitió copiar. Usa Compartir por WhatsApp.');
  }
}

function analizar(evento) {
  evento.preventDefault();
  const errores = erroresFicha();
  for (const campo of ['version', 'anio', 'km', 'precio', 'anuncios']) ui.pintarError(campo, errores[campo]);
  if (Object.keys(errores).length) {
    const orden = [errores.version && !$('linea').value ? $('marca').value ? 'linea' : 'marca' : null, errores.anio && 'anio', errores.km && 'km', errores.version && 'v', errores.precio && 'precio', errores.anuncios && 'anuncios'].find(Boolean);
    if (orden === 'v') mostrarPanel($('versiones'), $('versiones-lista').querySelector('input') ?? $('v-texto'));
    else $(orden).focus();
    return;
  }
  const entrada = leerFicha();
  const referencia = buscarReferencia(entrada.id);
  const analisis = calc.analizarOferta({ entrada, referencia, modo: estado.modo, config: estado.datos.config, anioActual: estado.anioActual });
  Object.assign(actual(), { analisis, desactualizado: false, ficha: entrada });
  pintarResultado();
  agregarAlHistorial({
    fecha: Date.now(), modo: estado.modo, nombre: `${referencia.marca} ${referencia.linea}`,
    entrada, veredicto: analisis.veredicto?.codigo ?? null,
  }, parametro('interfaz').historial_max);
  pintarHistorial();
  $('aviso').textContent = '';
  mostrarPanel($('resultado'));

  const rojas = analisis.banderas.filter((b) => b.nivel === 'roja').map((b) => `Bandera roja: ${b.titulo}.`);
  const veredicto = analisis.valorAjustado === null ? 'Sin valor de referencia para ese año.'
    : `${analisis.veredicto ? `${f.tituloVeredicto(analisis, referencia)}. ` : ''}Valor ajustado: ${f.cop(analisis.valorAjustado)}.`;
  $('anuncio').textContent = [...rojas, veredicto].join(' ');
}

/* ---------- Calculadora ---------- */

function calcular() {
  const plazo = Number($('plazo').value);
  const parametroEa = estado.datos.config[estado.modo === 'carros' ? 'ea_credito_carro' : 'ea_credito_moto'];
  const r = calc.calcularAsequibilidad({
    ingreso: f.leerEntero($('ingreso').value) ?? 0,
    pct: parametro('posturas').find((p) => p.id === estado.postura).pct,
    ea: parametroEa.valor,
    plazo,
    cuotaInicial: f.leerEntero($('inicial').value) ?? 0,
  });
  ui.pintarCalculadora($('calc-resultado'), { r, parametroEa, plazo, modo: estado.modo });
}

function fijarIngreso(cop, { desdeTexto = false } = {}) {
  if (!desdeTexto) $('ingreso').value = f.num(cop);
  $('ingreso-rango').value = cop / parametro('smmlv_cop');
  $('ingreso-rango').setAttribute('aria-valuetext', f.cop(cop));
  calcular();
}

function prepararCalculadora() {
  const smmlv = parametro('smmlv_cop');
  const { min, max, paso, inicial, atajos } = parametro('ingreso_en_smmlv');
  Object.assign($('ingreso-rango'), { min, max, step: paso });
  $('atajos').replaceChildren(...atajos.map((n) =>
    ui.el('button', { type: 'button', 'aria-label': `${n} salarios mínimos`, onclick: () => fijarIngreso(n * smmlv) }, `${n}×`)));
  $('pista-smmlv').replaceChildren(`1× = ${f.cop(smmlv)}, un salario mínimo de ${estado.datos.config.smmlv_cop.vigencia} `, ui.selloParametro(estado.datos.config.smmlv_cop));

  const posturas = parametro('posturas');
  const media = posturas[Math.floor(posturas.length / 2)];
  estado.postura = media.id;
  $('posturas').replaceChildren(...posturas.map((p) => ui.el('label', { class: 'segmento' },
    ui.el('input', { type: 'radio', name: 'postura', value: p.id, checked: p === media, onchange: () => { estado.postura = p.id; calcular(); } }),
    ui.el('span', {}, p.nombre, ui.el('small', {}, f.pct(p.pct))))));

  ui.llenarSelect($('plazo'), parametro('plazos_meses').map((n) => ({ valor: n, texto: `${n} meses` })));
  $('plazo').value = parametro('plazo_inicial_meses');
  $('plazo').addEventListener('change', calcular);
  $('ingreso').addEventListener('input', () => { formatearEnVivo($('ingreso')); fijarIngreso(f.leerEntero($('ingreso').value) ?? 0, { desdeTexto: true }); });
  $('ingreso-rango').addEventListener('input', () => fijarIngreso(Math.round(Number($('ingreso-rango').value) * smmlv)));
  $('inicial').addEventListener('input', () => { formatearEnVivo($('inicial')); calcular(); });
  fijarIngreso(inicial * smmlv);
}

/* ---------- Ruleta ---------- */

let ultimoSorteo = { escalon: -1, indice: -1 };
let giro;

const escalonActual = () => entusiastas()[Number($('ruleta-escalon').value)];

function reiniciarRuleta() {
  clearInterval(giro);
  estado.girando = false;
  ultimoSorteo = { escalon: -1, indice: -1 };
  $('lanzar').disabled = !entusiastas().length;
  $('ruleta-anuncio').textContent = '';
  $('ruleta-escalon').max = Math.max(0, entusiastas().length - 1);
  const e = escalonActual();
  const tope = e ? `hasta ${f.cop(e.escalon_cop)}` : 'sin opciones';
  $('ruleta-valor').textContent = tope;
  $('ruleta-escalon').setAttribute('aria-valuetext', tope);
  ui.pintarTambor($('tambor'), { texto: e ? 'Mueve el presupuesto y lanza' : 'No hay vehículos de entusiasta para estos datos' });
}

function lanzar() {
  if (estado.girando) return;
  const escalon = Number($('ruleta-escalon').value);
  const { opciones } = escalonActual();
  // Con dos opciones, "no repetir" sería alternar: solo se evita la repetición si hay más.
  const evitar = opciones.length > 2 && ultimoSorteo.escalon === escalon ? ultimoSorteo.indice : -1;
  const indice = calc.sortear(opciones, Math.random, evitar);
  ultimoSorteo = { escalon, indice };
  const opcion = opciones[indice];
  const referencia = buscarReferencia(opcion.id);
  const terminar = () => {
    clearInterval(giro);
    estado.girando = false;
    $('lanzar').disabled = false;
    ui.pintarTambor($('tambor'), { opcion, referencia, datosFoto: datosFoto(referencia), modo: estado.modo, alCargar: () => cargarEntusiasta(opcion) });
    $('ruleta-anuncio').textContent = `Salió ${f.nombreVehiculo(referencia)}, modelo ${opcion.anio}.`;
  };
  if (menosMovimiento.matches) return terminar();
  estado.girando = true;
  $('lanzar').disabled = true;
  const { ruleta_pasos: pasos, ruleta_intervalo_ms: intervalo } = parametro('interfaz');
  // Gira solo entre fotos de este escalón, que ya están en pantalla o se cargan una vez.
  const todas = opciones.map((o) => buscarReferencia(o.id));
  let paso = 0;
  giro = setInterval(() => {
    if (paso++ >= pasos) return terminar();
    const r = todas[calc.sortear(todas, Math.random)];
    ui.pintarTambor($('tambor'), { texto: `${r.marca} ${r.linea}`, referencia: r, datosFoto: datosFoto(r), modo: estado.modo });
  }, intervalo);
}

/* ---------- Historial ---------- */

function pintarHistorial() {
  pintarComparador();
  const lista = leerHistorial();
  ui.pintarHistorial($('historial'), {
    lista,
    persistente: historialPersistente(),
    alBorrar: () => { borrarHistorial(); pintarHistorial(); avisar('Historial borrado'); },
    alAbrir: (h) => {
      if (!buscarReferencia(h.entrada.id, h.modo)) return avisar('Ese vehículo ya no está en los datos cargados.');
      if (h.modo !== estado.modo) cambiarModo(h.modo);
      escribirFicha(h.entrada);
      $('ficha').requestSubmit();
    },
  });
}

/* ---------- Modo ---------- */

const PIE = 'Versiones y valores: Ministerio de Transporte, Resolución 20263040049505 de 2026, avalúo para el impuesto de 2027. Precios: la mediana de lo que piden en anuncios de Mercado Libre y CarroYa leídos el 27 de diciembre de 2026. Donde no hay suficientes, son estimados: ese avalúo multiplicado por lo que piden de más en anuncios de VendeTuNave, CarroYa, TuCarro y Mercado Libre. Años y matrículas: registros públicos de Risaralda y Boyacá en datos.gov.co (CC BY-SA 4.0); no son el total del país.';
const PIE_MOTOS = ' Las motos de 125 cc o menos no están en esa tabla: su precio sale directamente de los anuncios.';

function pintarModo() {
  const { modo } = estado;
  document.documentElement.dataset.modo = modo;
  ui.pintarHero({ modo, portada: estado.datos.fotos.portada?.[modo], total: new Set(referencias().map(claveFoto)).size });
  document.querySelector(`[name="modo"][value="${modo}"]`).checked = true;
  const ejemplos = referencias().filter((r) => r.es_ejemplo).length;
  $('aviso-ejemplo').hidden = !hayEjemplos(referencias());
  $('aviso-ejemplo').textContent = `${ejemplos} de ${referencias().length} referencias tienen valores de EJEMPLO y están marcadas.`;
  $('pie-fuente').textContent = `${PIE}${modo === 'motos' ? PIE_MOTOS : ''} Esta app no está afiliada ni respaldada por el Ministerio de Transporte, Fasecolda, MercadoLibre, TuCarro, CarroYa, VendeTuNave ni el RUNT.`;
  $('anuncios').placeholder = $('precio').placeholder = modo === 'carros' ? '45.000.000' : '9.500.000';
  $('escalera-intro').textContent = modo === 'carros'
    ? 'Carros con carácter para cada presupuesto. Toca uno para cargarlo en la ficha.'
    : 'Motos con carácter para cada presupuesto. Toca una para cargarla en la ficha.';

  ui.llenarSelect($('marca'), unicos(referencias().map((r) => r.marca)), 'Elige');
  escribirFicha(actual().ficha);
  pintarResultado();
  calcular();
  prepararCatalogo();
  pintarEscalera();
  $('ruleta-escalon').value = 0;
  reiniciarRuleta();
}

function cambiarModo(modo) {
  actual().ficha = leerFicha();
  estado.modo = modo;
  $('anuncio').textContent = '';
  pintarModo();
}

/* ---------- Arranque ---------- */

function prepararFicha() {
  ui.llenarSelect($('color'), Object.keys(parametro('ajuste_por_color')));
  ui.llenarSelect($('ciudad'), parametro('ciudades').map((c) => c.nombre));
  ui.pintarPapeles($('papeles'));
  $('pegar-boton').addEventListener('click', leerPegado);
  // Lo pegado no es parte de la ficha: escribir aquí no desactualiza el resultado.
  $('pegar').addEventListener('input', (e) => e.stopPropagation());

  $('marca').addEventListener('change', llenarLineas);
  $('linea').addEventListener('change', llenarVersiones);
  $('v-texto').addEventListener('input', (e) => { e.stopPropagation(); pintarVersiones(); });
  $('v-texto').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  $('versiones-cambiar').addEventListener('click', () => {
    $('version').value = '';
    pintarVersiones();
    marcarDesactualizado();
    ($('versiones-filtro').hidden ? $('versiones-lista').querySelector('input') : $('v-texto')).focus({ preventScroll: true });
  });
  for (const campo of ['km', 'precio', 'anuncios']) {
    $(campo).addEventListener('input', () => { formatearEnVivo($(campo)); if ($(campo).hasAttribute('aria-invalid')) validarCampo(campo); });
    $(campo).addEventListener('change', () => validarCampo(campo));
  }
  $('anio').addEventListener('change', cambiarAnio);
  $('ciudad').addEventListener('change', pintarCiudad);
  for (const id of ['marca', 'linea']) {
    $(id).addEventListener('change', () => { if ($('version').value || $('error-version').textContent) validarCampo('version'); });
  }
  $('papeles').addEventListener('change', () => ui.marcarRiesgos($('papeles')));
  $('ficha').addEventListener('input', marcarDesactualizado);
  $('ficha').addEventListener('submit', analizar);
}

function pintarVencidos() {
  const vencidos = calc.parametrosVencidos(estado.datos.config, estado.anioActual);
  $('aviso-vencidos').hidden = !vencidos.length;
  $('aviso-vencidos').textContent = `Hay parámetros de años anteriores (${vencidos.join(', ')}). Actualízalos en data/config.json.`;
}

/** Marca en el menú la última sección que ya pasó por el tercio de arriba de la pantalla. */
function seguirSecciones() {
  const enlaces = [...document.querySelectorAll('.menu a[href^="#"]')];
  const marcar = () => {
    const activo = enlaces.map((a) => ({ a, y: $(a.hash.slice(1)).getBoundingClientRect().top }))
      .filter(({ y }) => y <= window.innerHeight / 3).sort((x, y) => y.y - x.y)[0]?.a;
    for (const a of enlaces) a.toggleAttribute('aria-current', a === activo);
    activo?.setAttribute('aria-current', 'true');
  };
  window.addEventListener('scroll', marcar, { passive: true });
  marcar();
}

async function iniciar() {
  const reloj = () => { $('reloj').textContent = f.horaBogota(new Date()); };
  reloj();
  setInterval(reloj, 1000);
  estado.anioActual = f.anioBogota(new Date());
  try {
    estado.datos = await cargarDatos(estado.anioActual);
  } catch (e) {
    $('carga').querySelector('h2').textContent = 'No se pudieron cargar los datos';
    $('carga-texto').textContent = `${e.message} Revisa la carpeta data/ con "npm run validate" y recarga la página.`;
    return;
  }
  prepararFicha();
  prepararCalculadora();
  prepararCostos();
  prepararComparador();
  ui.pintarParametros($('parametros'), estado.datos.config);
  ui.pintarCreditos($('creditos'), estado.datos.fotos);
  $('filtros').addEventListener('submit', (e) => e.preventDefault());
  for (const id of ['f-marca', 'f-tope', 'f-orden']) $(id).addEventListener('change', () => pintarCatalogo());
  $('f-texto').addEventListener('input', () => pintarCatalogo());
  $('catalogo-mas').addEventListener('click', () => {
    const antes = visibles;
    visibles += parametro('interfaz').catalogo_por_pagina;
    pintarCatalogo({ mantener: true });
    $('catalogo').children[antes]?.querySelector('button').focus({ preventScroll: true });
  });
  pintarVencidos();
  pintarModo();
  pintarHistorial();
  $('interruptor').addEventListener('change', (e) => cambiarModo(e.target.value));
  $('ruleta-escalon').addEventListener('input', reiniciarRuleta);
  $('lanzar').addEventListener('click', lanzar);
  $('carga').hidden = true;
  $('paneles').hidden = false;
  seguirSecciones();
}

iniciar();
