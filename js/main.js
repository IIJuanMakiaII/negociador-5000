// Arranque, cambio de modo y eventos.

import * as calc from './calc.js';
import * as f from './format.js';
import * as ui from './ui.js';
import { cargarDatos, hayEjemplos } from './data.js';
import { agregarAlHistorial, borrarHistorial, historialPersistente, leerHistorial } from './storage.js';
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

function mostrarPanel(nodo) {
  nodo.scrollIntoView({ behavior: menosMovimiento.matches ? 'auto' : 'smooth', block: 'start' });
  nodo.focus({ preventScroll: true });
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

function llenarVersiones() {
  const marca = $('marca').value;
  const linea = $('linea').value;
  const versiones = referencias().filter((r) => r.marca === marca && r.linea === linea);
  ui.llenarSelect($('version'), versiones.map((r) => ({ valor: r.id, texto: r.version })), linea ? 'Elige' : 'Primero la línea');
  $('version').disabled = !linea;
  if (versiones.length === 1) $('version').value = versiones[0].id;
  pintarPista();
}

function pintarPista() {
  const r = buscarReferencia($('version').value);
  const anios = r ? Object.keys(r.valores_cop) : [];
  $('pista-version').textContent = r ? `Guía con valores de ${anios[0]} a ${anios.at(-1)}.` : '';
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
    color: datos.get('color'),
    ciudad: datos.get('ciudad'),
    papeles: Object.fromEntries(ui.PAPELES.map((p) => [p.clave, datos.get(p.clave)])),
  };
}

function escribirFicha(ficha) {
  $('ficha').reset();
  for (const campo of ['version', 'anio', 'km', 'precio']) ui.pintarError(campo);
  $('marca').value = ficha?.marca ?? '';
  llenarLineas();
  if (ficha) {
    $('linea').value = ficha.linea;
    llenarVersiones();
    $('version').value = ficha.id;
    $('anio').value = Number.isInteger(ficha.anio) ? ficha.anio : '';
    $('km').value = f.num(ficha.km ?? NaN);
    $('precio').value = f.num(ficha.precio ?? NaN);
    for (const campo of ['color', 'ciudad']) if (ficha[campo]) $(campo).value = ficha[campo];
    for (const p of ui.PAPELES) {
      const radio = [...$('ficha').elements[p.clave]].find((x) => x.value === ficha.papeles?.[p.clave]);
      if (radio) radio.checked = true;
    }
  }
  pintarPista();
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
  mostrarPanel($('km'));
  avisar(`Ficha cargada: ${r.marca} ${r.linea}, con el kilometraje esperado. Cámbialo por el real.`);
}

/* ---------- Resultado ---------- */

function pintarResultado() {
  const { analisis, desactualizado } = actual();
  if (!analisis) return ui.pintarEspera($('resultado-cuerpo'), estado.modo);
  const referencia = buscarReferencia(analisis.entrada.id);
  const resumen = f.construirResumen(analisis, referencia);
  ui.pintarResultado($('resultado-cuerpo'), {
    analisis, referencia, desactualizado, config: estado.datos.config,
    acciones: { copiar: () => copiar(resumen), whatsapp: `https://wa.me/?text=${encodeURIComponent(resumen)}` },
  });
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
  for (const campo of ['version', 'anio', 'km', 'precio']) ui.pintarError(campo, errores[campo]);
  if (Object.keys(errores).length) {
    $('ficha').querySelector('[aria-invalid="true"]:not(:disabled)')?.focus();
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
  const veredicto = analisis.valorAjustado === null ? 'Sin dato de guía para ese año.'
    : `${analisis.veredicto ? `${f.VEREDICTOS[analisis.veredicto.codigo].titulo}. ` : ''}Valor ajustado: ${f.cop(analisis.valorAjustado)}.`;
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
  ui.pintarTambor($('tambor'), { texto: e ? 'Elige un presupuesto y lanza' : 'No hay vehículos de entusiasta para estos datos' });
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
    ui.pintarTambor($('tambor'), { opcion, referencia, alCargar: () => cargarEntusiasta(opcion) });
    $('ruleta-anuncio').textContent = `Salió ${f.nombreVehiculo(referencia)}, modelo ${opcion.anio}.`;
  };
  if (menosMovimiento.matches) return terminar();
  estado.girando = true;
  $('lanzar').disabled = true;
  const { ruleta_pasos: pasos, ruleta_intervalo_ms: intervalo } = parametro('interfaz');
  const todas = referencias();
  let paso = 0;
  giro = setInterval(() => {
    if (paso++ >= pasos) return terminar();
    const r = todas[calc.sortear(todas, Math.random)];
    ui.pintarTambor($('tambor'), { texto: `${r.marca} ${r.linea}` });
  }, intervalo);
}

/* ---------- Historial ---------- */

function pintarHistorial() {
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

const PIE = {
  real: 'Los valores de referencia provienen de la Guía de Valores de Fasecolda, que es un indicativo del mercado y no un precio oficial.',
  ejemplo: 'Los valores cargados ahora son de ejemplo. La app está pensada para usar la Guía de Valores de Fasecolda, que es un indicativo del mercado y no un precio oficial.',
};

function pintarModo() {
  const { modo } = estado;
  document.documentElement.dataset.modo = modo;
  document.querySelector(`[name="modo"][value="${modo}"]`).checked = true;
  const ejemplo = hayEjemplos(referencias());
  $('aviso-ejemplo').hidden = !ejemplo;
  $('pie-fuente').textContent = `${ejemplo ? PIE.ejemplo : PIE.real} Esta app no está afiliada ni respaldada por Fasecolda, MercadoLibre, TuCarro ni el RUNT.`;
  $('precio').placeholder = modo === 'carros' ? '45.000.000' : '9.500.000';
  $('escalera-intro').textContent = modo === 'carros'
    ? 'Un carro con carácter para cada presupuesto. Toca uno para cargarlo en la ficha.'
    : 'Una moto con carácter para cada presupuesto. Toca una para cargarla en la ficha.';

  ui.llenarSelect($('marca'), unicos(referencias().map((r) => r.marca)), 'Elige');
  escribirFicha(actual().ficha);
  pintarResultado();
  calcular();
  ui.pintarEscalera($('escalera'), entusiastas(), buscarReferencia, cargarEntusiasta);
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
  const { anio_min: minimo } = parametro('limites_formulario');
  const anios = [];
  for (let a = estado.anioActual + 1; a >= minimo; a--) anios.push(a);
  ui.llenarSelect($('anio'), anios, 'Elige');
  ui.llenarSelect($('color'), Object.keys(parametro('ajuste_por_color')));
  ui.llenarSelect($('ciudad'), parametro('ciudades').map((c) => c.nombre));
  ui.pintarPapeles($('papeles'));

  $('marca').addEventListener('change', llenarLineas);
  $('linea').addEventListener('change', llenarVersiones);
  $('version').addEventListener('change', pintarPista);
  for (const campo of ['km', 'precio']) {
    $(campo).addEventListener('input', () => { formatearEnVivo($(campo)); if ($(campo).hasAttribute('aria-invalid')) validarCampo(campo); });
    $(campo).addEventListener('change', () => validarCampo(campo));
  }
  $('anio').addEventListener('change', () => validarCampo('anio'));
  for (const id of ['marca', 'linea', 'version']) {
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

async function iniciar() {
  const reloj = () => { $('reloj').textContent = f.horaBogota(new Date()); };
  reloj();
  setInterval(reloj, 1000);
  estado.anioActual = f.anioBogota(new Date());
  try {
    estado.datos = await cargarDatos(estado.anioActual);
  } catch (e) {
    $('carga').querySelector('h2').textContent = '// No se pudieron cargar los datos';
    $('carga-texto').textContent = `${e.message} Revisa la carpeta data/ con "npm run validate" y recarga la página.`;
    return;
  }
  prepararFicha();
  prepararCalculadora();
  ui.pintarParametros($('parametros'), estado.datos.config);
  pintarVencidos();
  pintarModo();
  pintarHistorial();
  $('interruptor').addEventListener('change', (e) => cambiarModo(e.target.value));
  $('ruleta-escalon').addEventListener('input', reiniciarRuleta);
  $('lanzar').addEventListener('click', lanzar);
  $('carga').hidden = true;
  $('paneles').hidden = false;
}

iniciar();
