// Lógica de negocio: SOLO funciones puras. Sin DOM, sin fecha del sistema, sin storage.
// Los parámetros (umbrales, tasas, costos) llegan siempre como argumentos desde config.json.

import { diferenciaConMediana, escalar, factoresDeOferta } from './comparables.js';

export const clamp = (n, min, max) => Math.min(Math.max(n, min), max);

export function redondear(valor, multiplo) {
  if (!(multiplo > 0)) return valor;
  return Math.round(valor / multiplo) * multiplo;
}

const esPositivo = (n) => Number.isFinite(n) && n > 0;

/* ---------- 4.1 Valor de referencia ---------- */

/**
 * Busca el valor de guía de un año. Interpola SOLO si hay años con dato a ambos lados.
 * Un valor 0 cuenta como "sin dato".
 */
export function obtenerValorGuia(valores, anio) {
  const mapa = valores ?? {};
  if (esPositivo(mapa[anio])) {
    return { valor: mapa[anio], metodo: 'guia', estimado: false, vecinos: null };
  }
  const anios = Object.keys(mapa).map(Number).filter((a) => esPositivo(mapa[a])).sort((a, b) => a - b);
  const anterior = anios.filter((a) => a < anio).at(-1);
  const siguiente = anios.find((a) => a > anio);
  if (anterior === undefined || siguiente === undefined) {
    return { valor: null, metodo: 'sin_dato', estimado: false, vecinos: null };
  }
  const avance = (anio - anterior) / (siguiente - anterior);
  const valor = mapa[anterior] + (mapa[siguiente] - mapa[anterior]) * avance;
  return { valor, metodo: 'interpolado', estimado: true, vecinos: [anterior, siguiente] };
}

export const kmEsperado = (anio, anioActual, kmPorAnio) => Math.max(0, (anioActual - anio) * kmPorAnio);

export function calcularAjusteKm({ km, anio, anioActual, kmPorAnio, ajustePorKm, tope }) {
  const esperado = kmEsperado(anio, anioActual, kmPorAnio);
  const desviacion = km - esperado;
  const sinTope = -(desviacion / 1000) * ajustePorKm;
  const pct = clamp(sinTope, -tope, tope) || 0; // "|| 0" evita -0
  return { esperado, desviacion, pct, topado: Math.abs(sinTope) > tope };
}

export function calcularValorAjustado({ valorGuia, ajusteKmPct, ajusteColorPct = 0, redondeo }) {
  return redondear(valorGuia * (1 + ajusteKmPct + ajusteColorPct), redondeo);
}

/**
 * Precio de mercado del que parte la negociación. Orden: lo que el usuario vio en anuncios,
 * el valor de ejemplo o el de nuestra muestra de anuncios tal cual, o el avalúo oficial llevado a precio de mercado con el factor.
 */
export function calcularMercado({ avaluo, anuncios = null, esEjemplo = false, deAnuncios = false, factor }) {
  if (esPositivo(anuncios)) return { valor: anuncios, origen: 'anuncios', factor: null };
  if (!esPositivo(avaluo)) return { valor: null, origen: 'sin_dato', factor: null };
  if (esEjemplo || deAnuncios) return { valor: avaluo, origen: esEjemplo ? 'ejemplo' : 'muestra', factor: null };
  return { valor: avaluo * factor, origen: 'avaluo', factor };
}

/* ---------- 4.2 Veredicto ---------- */

/**
 * Bordes: cada corte pertenece a la franja de arriba, salvo el último
 * (ratio exactamente igual a `alto` sigue siendo "algo alto").
 */
export function calcularVeredicto(precioPedido, valorAjustado, umbrales) {
  if (!esPositivo(precioPedido) || !esPositivo(valorAjustado)) return null;
  const ratio = precioPedido / valorAjustado;
  let codigo;
  if (ratio < umbrales.alerta_bajo) codigo = 'alerta';
  else if (ratio < umbrales.buena) codigo = 'buena';
  else if (ratio < umbrales.justo) codigo = 'justo';
  else if (ratio <= umbrales.alto) codigo = 'algo_alto';
  else codigo = 'muy_alto';
  return { codigo, ratio };
}

/* ---------- 4.3 Papeles, costos y banderas ---------- */

/** Primera fila de la tabla que cubre clase, cilindraje y antigüedad. */
export function buscarTarifa(tabla, { clase, cc, edad }) {
  const fila = tabla.find((f) =>
    (f.clase === undefined || f.clase === clase) &&
    (f.cc_max === null || cc <= f.cc_max) &&
    (f.edad_max === null || edad <= f.edad_max));
  return fila ? fila.valor : null;
}

export function calcularSoat({ modo, tipo, cc, edad, tarifas }) {
  const clase = modo === 'carros' ? tarifas.clase_por_tipo[tipo] : undefined;
  return buscarTarifa(tarifas[modo], { clase, cc, edad: Math.max(0, edad) });
}

/** Un año de impuesto. Usa los rangos del año pedido o, si no están, los más recientes anteriores. */
export function calcularImpuesto({ modo, cc, avaluo, anioActual, tarifas, redondeo }) {
  if (!esPositivo(avaluo)) return null;
  if (modo === 'motos') {
    if (cc <= tarifas.motos.cc_exento_hasta) return 0;
    return redondear(avaluo * tarifas.motos.tarifa, redondeo);
  }
  const anios = Object.keys(tarifas.carros).map(Number).sort((a, b) => a - b);
  const anio = anios.filter((a) => a <= anioActual).at(-1) ?? anios[0];
  const rango = tarifas.carros[anio].find((r) => r.hasta === null || avaluo <= r.hasta);
  return redondear(avaluo * rango.tarifa, redondeo);
}

export function calcularRevision({ edad, costo, aniosSinRevision }) {
  return edad < aniosSinRevision ? 0 : costo;
}

/** Costos de lo que el vendedor NO tiene al día. */
export function calcularPendientes(papeles, costos) {
  const reglas = [
    ['soat', 'SOAT'],
    ['revision', 'Revisión técnico-mecánica'],
    ['impuestos', 'Impuesto vehicular (un año)'],
  ];
  const items = reglas
    .filter(([clave]) => papeles[clave] === 'no')
    .map(([clave, nombre]) => ({ clave, nombre, valor: costos[clave] ?? 0 }));
  return { items, total: items.reduce((suma, i) => suma + i.valor, 0) };
}

export function evaluarBanderas(papeles) {
  const banderas = [];
  const NO_PAGUES = 'No pagues hasta que el vendedor lo resuelva y lo verifiques en el RUNT.';
  if (papeles.prenda === 'si') banderas.push({ nivel: 'roja', codigo: 'prenda', titulo: 'Tiene prenda o embargo', mensaje: NO_PAGUES });
  if (papeles.multas === 'si') banderas.push({ nivel: 'roja', codigo: 'multas', titulo: 'Tiene multas o comparendos pendientes', mensaje: NO_PAGUES });
  if (papeles.traspaso === 'no') banderas.push({ nivel: 'roja', codigo: 'traspaso', titulo: 'El vendedor no puede hacer el traspaso', mensaje: 'No pagues hasta que el dueño que aparece en la tarjeta de propiedad firme el traspaso.' });
  if (papeles.prenda === 'no_se') banderas.push({ nivel: 'duda', codigo: 'prenda', titulo: 'No sabes si tiene prenda o embargo', mensaje: 'Consulta la placa en el RUNT antes de negociar.' });
  if (papeles.multas === 'no_se') banderas.push({ nivel: 'duda', codigo: 'multas', titulo: 'No sabes si tiene multas', mensaje: 'Consulta al vendedor en el SIMIT antes de negociar.' });
  if (papeles.traspaso === 'no_se') banderas.push({ nivel: 'duda', codigo: 'traspaso', titulo: 'No sabes si el traspaso está listo', mensaje: 'Pide la tarjeta de propiedad y confirma que el vendedor es el dueño.' });
  return banderas;
}

/* ---------- 4.4 Negociación ---------- */

/**
 * apertura <= objetivo <= techo, siempre. Si los descuentos bajan el techo por debajo del
 * objetivo, el objetivo baja al techo y la apertura baja en la misma proporción.
 */
export function calcularNegociacion({ valorAjustado, descuentos, factores, redondeo }) {
  const techoCrudo = valorAjustado * factores.techo - descuentos;
  const techo = Math.max(0, techoCrudo);
  const objetivoBase = valorAjustado * factores.objetivo;
  const objetivo = Math.min(objetivoBase, techo);
  const apertura = Math.min(valorAjustado * factores.apertura, objetivo * (factores.apertura / factores.objetivo));
  return {
    apertura: redondear(apertura, redondeo),
    objetivo: redondear(objetivo, redondeo),
    techo: redondear(techo, redondeo),
    ajustado: techo < objetivoBase,
    inviable: techoCrudo <= 0,
  };
}

export function calcularTraspaso({ precio, pct, fijo, redondeo }) {
  return redondear(precio * pct + fijo, redondeo);
}

/* ---------- 4.5 Asequibilidad ---------- */

export const tasaMensual = (ea) => Math.pow(1 + ea, 1 / 12) - 1;

const noNegativo = (n) => (Number.isFinite(n) && n > 0 ? n : 0);

export function valorPresente(cuota, tm, n) {
  if (tm === 0) return cuota * n;
  return cuota * (1 - Math.pow(1 + tm, -n)) / tm;
}

export function calcularAsequibilidad({ ingreso, pct, ea, plazo, cuotaInicial = 0 }) {
  const cuotaMax = noNegativo(ingreso) * noNegativo(pct);
  const tm = tasaMensual(noNegativo(ea));
  const n = noNegativo(plazo);
  const credito = valorPresente(cuotaMax, tm, n);
  return {
    cuotaMax,
    tasaMensual: tm,
    credito,
    intereses: cuotaMax * n - credito,
    precioMaximo: credito + noNegativo(cuotaInicial),
  };
}

/* ---------- 4.6 Ruleta ---------- */

/** Sortea un elemento. `aleatorio` es una función que devuelve [0, 1). Evita repetir el índice anterior. */
export function sortear(lista, aleatorio, indiceAnterior = -1) {
  if (!lista.length) return -1;
  const indices = lista.map((_, i) => i).filter((i) => lista.length === 1 || i !== indiceAnterior);
  return indices[Math.min(indices.length - 1, Math.floor(aleatorio() * indices.length))];
}

/* ---------- Escala del medidor ---------- */

/** Posición 0–100 de un ratio dentro de la escala del medidor. */
export function posicionEnEscala(ratio, min, max) {
  return clamp((ratio - min) / (max - min), 0, 1) * 100;
}

/** Posición 0–100 en una regla de tramos del mismo ancho. `bordes` va del mínimo al máximo, en orden. */
export function posicionEnTramos(ratio, bordes) {
  const tramos = bordes.length - 1;
  let i = 0;
  while (i < tramos - 1 && ratio > bordes[i + 1]) i++;
  return (i * 100 + posicionEnEscala(ratio, bordes[i], bordes[i + 1])) / tramos;
}

/* ---------- Parámetros ---------- */

export const parametrosVencidos = (config, anioActual) =>
  Object.keys(config).filter((k) => config[k].vigencia !== undefined && config[k].vigencia < anioActual);

/* ---------- Validación del formulario ---------- */

export function validarFormulario(f, limites, anioActual) {
  const errores = {};
  if (!f.id) errores.version = 'Elige marca, línea y versión.';
  if (!Number.isInteger(f.anio) || f.anio < limites.anio_min || f.anio > anioActual + 1) errores.anio = 'Elige el año modelo.';
  if (f.km === null || f.km === undefined) errores.km = 'Escribe el kilometraje.';
  else if (!Number.isFinite(f.km) || f.km < 0 || f.km > limites.km_max) errores.km = 'El kilometraje está fuera de rango. Revisa que no sobre un cero.';
  if (f.precio !== null && f.precio !== undefined &&
    (!Number.isFinite(f.precio) || f.precio < limites.precio_min || f.precio > limites.precio_max)) {
    errores.precio = 'El precio está fuera de rango. Escríbelo completo en pesos, por ejemplo 45.000.000.';
  }
  if (f.anuncios !== null && f.anuncios !== undefined &&
    (!Number.isFinite(f.anuncios) || f.anuncios < limites.precio_min || f.anuncios > limites.precio_max)) {
    errores.anuncios = 'El precio está fuera de rango. Escríbelo completo en pesos, por ejemplo 45.000.000.';
  }
  return errores;
}

/* ---------- Análisis completo ---------- */

export function analizarOferta({ entrada, referencia, modo, config, anioActual }) {
  const v = (clave) => config[clave].valor;
  const redondeo = v('redondeo_cop');
  const edad = anioActual - entrada.anio;
  const cc = referencia.cilindraje_cc;

  const guia = obtenerValorGuia(referencia.valores_cop, entrada.anio);
  const esEjemplo = referencia.es_ejemplo === true;
  // El precio de cada año ya trae su corrección, así que el factor que se muestra es el de ese año.
  const factorDelAnio = referencia.factor_mercado && guia.valor ? obtenerValorGuia(referencia.precios_cop, entrada.anio).valor / guia.valor : null;
  const mercado = calcularMercado({ avaluo: guia.valor, anuncios: entrada.anuncios, esEjemplo, deAnuncios: referencia.base_valor === 'anuncios', factor: factorDelAnio ?? v('factor_avaluo_mercado')[modo] });
  const comparable = esPositivo(entrada.anuncios) ? null : referencia.comparables?.[entrada.anio] ?? null;
  if (comparable) Object.assign(mercado, { valor: referencia.precios_cop[entrada.anio], origen: 'comparables', factor: null });
  const banderas = evaluarBanderas(entrada.papeles);
  const costos = {
    soat: calcularSoat({ modo, tipo: referencia.tipo, cc, edad, tarifas: v('costo_soat') }),
    revision: calcularRevision({ edad, costo: v('costo_revision')[modo], aniosSinRevision: v('anios_sin_revision')[modo] }),
    impuestos: calcularImpuesto({ modo, cc, avaluo: guia.valor, anioActual, tarifas: v('impuesto_vehicular'), redondeo }),
    peritaje: v('costo_peritaje')[modo],
  };
  const pendientes = calcularPendientes(entrada.papeles, costos);
  const base = {
    modo, entrada, guia, mercado, banderas, costos, pendientes,
    revisionExenta: costos.revision === 0,
    esEjemplo: esEjemplo && mercado.origen !== 'anuncios',
  };
  if (mercado.valor === null) {
    return { ...base, ajusteKm: null, valorAjustado: null, veredicto: null, negociacion: null, costoTotal: null };
  }

  const ajusteKm = calcularAjusteKm({
    km: entrada.km, anio: entrada.anio, anioActual,
    kmPorAnio: v(modo === 'carros' ? 'km_esperados_por_anio_carro' : 'km_esperados_por_anio_moto'),
    ajustePorKm: v('ajuste_por_km')[modo], tope: v('tope_ajuste_km'),
  });
  const ajusteColorPct = v('ajuste_por_color')[entrada.color] ?? 0;
  const valorAjustado = calcularValorAjustado({ valorGuia: mercado.valor, ajusteKmPct: ajusteKm.pct, ajusteColorPct, redondeo });
  const veredicto = calcularVeredicto(entrada.precio, valorAjustado, v('umbrales_veredicto'));
  // Con anuncios, el rango sale de lo que piden de verdad; sin ellos, de los porcentajes de config.json.
  const comparables = comparable && { ...escalar(comparable, 1 + ajusteKm.pct + ajusteColorPct, redondeo), mediana: valorAjustado, diferencia: diferenciaConMediana(entrada.precio, valorAjustado) };
  const negociacion = calcularNegociacion({ valorAjustado, descuentos: pendientes.total, factores: comparables ? factoresDeOferta(comparables, entrada.precio) : v('negociacion'), redondeo });
  const traspaso = calcularTraspaso({ precio: negociacion.objetivo, pct: v('costo_traspaso_pct'), fijo: v('costo_traspaso_fijo')[modo], redondeo });
  const items = [
    { nombre: 'Precio objetivo', valor: negociacion.objetivo },
    { nombre: 'Traspaso', valor: traspaso },
    ...pendientes.items.map(({ nombre, valor }) => ({ nombre, valor })),
    { nombre: 'Peritaje sugerido', valor: costos.peritaje },
  ];
  return {
    ...base, ajusteKm, ajusteColorPct, valorAjustado, veredicto, negociacion, comparables,
    costoTotal: { items, total: items.reduce((s, i) => s + i.valor, 0) },
  };
}
