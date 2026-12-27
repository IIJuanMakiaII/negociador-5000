// Formato de números y textos. Funciones puras.

import { MINIMO_COMPARABLES, aniosUsados } from './comparables.js';

const fCop = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const fNum = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });

export const cop = (n) => (Number.isFinite(n) ? fCop.format(n) : 'Sin dato');
export const num = (n) => (Number.isFinite(n) ? fNum.format(n) : '');
export const km = (n) => `${fNum.format(n)} km`;
export const pct = (n, decimales = 0) =>
  `${new Intl.NumberFormat('es-CO', { minimumFractionDigits: decimales, maximumFractionDigits: decimales }).format(n * 100)}\u00A0%`;
export const factor = (n) => new Intl.NumberFormat('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
export const pctConSigno = (n) => `${n > 0 ? '+' : ''}${pct(n, 1)}`;
export const millones = (n) => `$${fNum.format(n / 1e6)} M`;

/** "45.000.000", "$ 45000000" o "45 000 000" → 45000000. Vacío → null. */
export function leerEntero(texto) {
  const digitos = String(texto ?? '').replace(/\D/g, '');
  return digitos === '' ? null : Number(digitos);
}

const fHora = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const fFecha = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const horaBogota = (fecha) => fHora.format(fecha);
export const fechaCorta = (fecha) => fFecha.format(fecha);
export const anioBogota = (fecha) =>
  Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Bogota', year: 'numeric' }).format(fecha));

export const nombreVehiculo = (r) => `${r.marca} ${r.linea} ${r.version}`;

export const VEREDICTOS = {
  alerta: { titulo: 'Alerta: demasiado barato', texto: 'Investiga por qué antes de emocionarte. Un precio así puede esconder fraude, un siniestro o papeles irregulares.' },
  buena: { titulo: 'Buena oferta', texto: 'Está por debajo del valor de referencia. Verifica el estado y los papeles antes de cerrar.' },
  justo: { titulo: 'Precio justo', texto: 'Está en línea con el valor de referencia. Negocia hacia tu precio objetivo.' },
  algo_alto: { titulo: 'Algo alto', texto: 'Hay margen para negociar. Empieza por tu precio de apertura.' },
  muy_alto: { titulo: 'Muy alto', texto: 'Está muy por encima del valor de referencia. Si no baja, busca otro.' },
};

/** Sin anuncios de la línea, o con un avalúo que no cuadra con ellos (`dudosa`): el veredicto no se puede dar por firme. */
export const esProvisional = (a, referencia) => a.mercado.origen === 'avaluo' && (!referencia.factor_anuncios || !!referencia.dudosa);
export const tituloVeredicto = (a, referencia) => {
  const { titulo } = VEREDICTOS[a.veredicto.codigo];
  return esProvisional(a, referencia) ? `Provisional: ${titulo[0].toLowerCase()}${titulo.slice(1)}` : titulo;
};

/** Qué anuncios se usaron y qué tan parecidos son. */
export function baseComparables(e, anio) {
  const cuales = e.de === 'version' ? 'De esta versión o de una con el mismo nombre' : 'De toda la línea, sin distinguir la versión';
  return `${cuales}, ${aniosUsados(anio, e.ventana)}, con el precio llevado a ese año y a tu kilometraje.${e.n < MINIMO_COMPARABLES ? ' Son pocos: tómalo como una guía.' : ''} Son precios pedidos en Mercado Libre y CarroYa, no de cierre.`;
}

/** Frases con cifras para usar frente al vendedor. Solo lo que los datos permiten decir. */
export function construirArgumentos({ estadistica: e, anio, diferencia, ajusteKm = null, pendientes = 0 }) {
  const frases = [];
  const similares = `${num(e.n)} anuncios similares (${aniosUsados(anio, e.ventana)})`;
  if (diferencia !== null) {
    frases.push(Math.abs(diferencia) < 0.005 ? `Está justo en la mediana de ${similares}.`
      : `Está ${pct(Math.abs(diferencia), 0)} por ${diferencia > 0 ? 'encima' : 'debajo'} de la mediana de ${similares}, que es ${cop(e.mediana)}.`);
  }
  const precio = diferencia === null ? null : e.mediana * (1 + diferencia);
  if (precio === null || precio > e.p25) frases.push(`Uno de cada cuatro pide ${cop(e.p25)} o menos.`);
  if (precio !== null && precio < e.p25) frases.push('Ya está entre los más baratos: pregunta por qué y revisa bien el estado antes de pedir más rebaja.');
  if (ajusteKm && ajusteKm.pct <= -0.01) frases.push(`Tiene ${km(Math.round(-ajusteKm.diferencia))} más de lo normal para su año.`);
  if (pendientes > 0) frases.push(`Poner los papeles al día cuesta ${cop(pendientes)}, que debe salir del precio.`);
  return frases;
}

export const argumentosDe = (a) => (a.comparables ? construirArgumentos({
  estadistica: a.comparables, anio: a.entrada.anio, diferencia: a.comparables.diferencia, pendientes: a.pendientes.total,
  ajusteKm: { pct: a.ajusteKm.pct, diferencia: a.ajusteKm.esperado - a.entrada.km },
}) : []);

export function construirResumen(a, referencia) {
  const lineas = [
    'EL NEGOCIADOR 5000 — COLOMBIA',
    `${nombreVehiculo(referencia)}, modelo ${a.entrada.anio}, ${km(a.entrada.km)}`,
  ];
  if (a.entrada.precio) lineas.push(`Precio pedido: ${cop(a.entrada.precio)}`);
  if (a.valorAjustado === null) {
    lineas.push('Sin valor de referencia para ese año: no hay veredicto de precio.');
  } else {
    if (a.veredicto) lineas.push(`Veredicto: ${tituloVeredicto(a, referencia)} (${pct(a.veredicto.ratio)} del valor ajustado)`);
    lineas.push(
      `Valor ajustado: ${cop(a.valorAjustado)}${a.guia.estimado ? ' (estimado entre años vecinos)' : ''}`,
      `Apertura: ${cop(a.negociacion.apertura)}`,
      `Objetivo: ${cop(a.negociacion.objetivo)}`,
      `Techo: ${cop(a.negociacion.techo)}`,
      `Costo total estimado: ${cop(a.costoTotal.total)}`,
    );
  }
  for (const b of a.banderas.filter((x) => x.nivel === 'roja')) lineas.push(`BANDERA ROJA: ${b.titulo}. ${b.mensaje}`);
  if (a.mercado.origen === 'avaluo') lineas.push(`Base: precio de mercado estimado desde el avalúo del Ministerio de Transporte${referencia.factor_anuncios ? ` y ${referencia.factor_anuncios} anuncios de ${referencia.factor_de === 'version' ? 'esta versión' : 'esta línea'}` : ''}. Compáralo con anuncios de hoy.`);
  if (a.mercado.origen === 'muestra') lineas.push('Base: precio estimado con una muestra pequeña de anuncios de esta línea. Compáralo con anuncios de hoy.');
  if (a.mercado.origen === 'comparables') lineas.push(...argumentosDe(a), `Base: ${num(a.comparables.n)} anuncios de Mercado Libre y CarroYa ${a.comparables.de === 'version' ? 'de esta versión' : 'de esta línea'}. Son precios pedidos, no de cierre.`);
  if (a.mercado.origen === 'anuncios') lineas.push('Base: precio de anuncios parecidos escrito por quien hizo el análisis.');
  if (a.esEjemplo) lineas.push('OJO: calculado con datos de EJEMPLO, no con valores reales de mercado.');
  lineas.push('Verifica siempre la placa en el RUNT antes de pagar. Esto no es un peritaje.');
  return lineas.join('\n');
}

/** De dónde sale el valor de una referencia, en pocas palabras. */
export const nombreBase = (r) => (r.es_ejemplo ? 'Valor de ejemplo'
  : r.base_valor !== 'anuncios' ? 'Avalúo oficial'
    : r.anuncios ? `Precio según ${r.anuncios} anuncios` : 'Precio según anuncios');

/** Texto del archivo que se descarga: el resumen, las cuentas y lo que falta confirmar. */
export function construirInforme(a, referencia, fecha, tenencia = null) {
  const partes = [construirResumen(a, referencia), `Informe del ${fechaCorta(fecha)} (hora de Bogotá). Ciudad: ${a.entrada.ciudad}`];
  const seccion = (titulo, filas) => { if (filas.length) partes.push([titulo.toUpperCase(), ...filas].join('\n')); };
  if (a.valorAjustado !== null) {
    seccion('Cómo se llegó al valor', [
      a.guia.valor !== null && `${nombreBase(referencia).replace('ejemplo', 'EJEMPLO')}: ${cop(a.guia.valor)}${a.guia.estimado ? ' (estimado)' : ''}`,
      a.mercado.origen === 'avaluo' && `Precio de mercado estimado: ${cop(a.mercado.valor)}`,
      a.mercado.origen === 'comparables' && `Mediana de ${num(a.comparables.n)} anuncios, a kilometraje normal: ${cop(a.mercado.valor)}`,
      a.mercado.origen === 'anuncios' && `Anuncios parecidos: ${cop(a.mercado.valor)}`,
      `Ajuste por kilometraje: ${pctConSigno(a.ajusteKm.pct)}${a.ajusteKm.topado ? ' (tope)' : ''}`,
      a.ajusteColorPct && `Ajuste por color: ${pctConSigno(a.ajusteColorPct)}`,
      `Valor ajustado: ${cop(a.valorAjustado)}`,
    ].filter(Boolean));
  }
  if (a.costoTotal) seccion('Costo total de adquisición (estimado)', [...a.costoTotal.items.map((i) => `${i.nombre}: ${cop(i.valor)}`), `Total: ${cop(a.costoTotal.total)}`]);
  if (tenencia) {
    const t = tenencia.valores;
    seccion(`Costo de tenerlo ${tenencia.anios} años (estimado, a ${km(tenencia.uso.kmAnual)} por año)`, [
      `Depreciación: ${cop(t.depreciacion)}`, `Combustible: ${cop(t.combustible)}`, `Mantenimiento: ${cop(t.mantenimiento)}`, `SOAT: ${cop(t.soat)}`,
      `Impuesto: ${cop(t.impuesto)}`, `Técnico-mecánica: ${cop(t.revision)}`, `Traspaso y peritaje: ${cop(t.tramites)}`, `Total: ${cop(tenencia.total)}`,
    ]);
  }
  seccion('Por confirmar', a.banderas.filter((b) => b.nivel === 'duda').map((b) => `${b.titulo}. ${b.mensaje}`));
  return partes.join('\n\n');
}

/** "Toyota Fortuner", 2019 → "informe-toyota-fortuner-2019.txt" */
export const nombreInforme = (r, anio) =>
  `informe-${`${r.marca} ${r.linea}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${anio}.txt`;
