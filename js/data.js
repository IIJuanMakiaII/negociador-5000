// Carga y validación de los JSON. Los validadores son puros y los reutiliza scripts/validate-data.mjs.

import { conMercado } from './mercado.js';
import { validarComparables } from './comparables.js';

export const TIPOS = {
  carros: ['sedán', 'hatchback', 'SUV', 'campero', 'pickup', 'deportivo', 'van'],
  motos: ['scooter', 'urbana', 'deportiva', 'naked', 'doble propósito', 'trabajo', 'crucero'],
};
export const COMBUSTIBLES = ['gasolina', 'diésel', 'híbrido', 'eléctrico', 'gas', 'sin confirmar'];
export const PARAMETROS = [
  'smmlv_cop', 'ea_credito_carro', 'ea_credito_moto', 'plazos_meses', 'plazo_inicial_meses',
  'km_esperados_por_anio_carro', 'km_esperados_por_anio_moto', 'ajuste_por_km', 'tope_ajuste_km',
  'ajuste_por_color', 'factor_avaluo_mercado', 'redondeo_cop', 'umbrales_veredicto', 'negociacion', 'costo_traspaso_pct',
  'costo_traspaso_fijo', 'costo_soat', 'costo_revision', 'anios_sin_revision', 'costo_peritaje',
  'impuesto_vehicular', 'posturas', 'ingreso_en_smmlv', 'limites_formulario', 'interfaz', 'ciudades',
  'precio_combustible', 'rendimiento_carros', 'rendimiento_motos', 'costo_mantenimiento', 'caida_anual_respaldo', 'salto_generacion', 'comparador',
];
const ANIO_MIN = 1980;
// Por debajo de esto casi siempre es una tabla que viene en miles de pesos.
const VALOR_MIN_COP = 500000;

/** Lo que cuesta en la calle; si la referencia no pasó por conMercado, su valor tal cual. */
const precioDe = (r, anio) => (r?.precios_cop ?? r?.valores_cop)?.[anio];

const texto = (x) => typeof x === 'string' && x.trim() !== '';
const numero = (x) => typeof x === 'number' && Number.isFinite(x);

export function validarReferencias(lista, modo, anioActual) {
  if (!Array.isArray(lista)) return [`${modo}: debe ser un arreglo`];
  if (!lista.length) return [`${modo}: no hay ninguna referencia`];
  const errores = [];
  const ids = new Set();
  lista.forEach((r, i) => {
    const donde = `${modo}[${i}]${r && r.id ? ` (${r.id})` : ''}`;
    const error = (m) => errores.push(`${donde}: ${m}`);
    if (!r || typeof r !== 'object') return error('no es un objeto');
    for (const campo of ['id', 'marca', 'linea', 'version', 'tipo', 'combustible', 'fuente']) {
      if (!texto(r[campo])) error(`falta "${campo}" o no es texto`);
    }
    if (texto(r.id)) {
      if (ids.has(r.id)) error('id repetido');
      ids.add(r.id);
    }
    if (texto(r.tipo) && !TIPOS[modo].includes(r.tipo)) error(`tipo "${r.tipo}" no válido (usa: ${TIPOS[modo].join(', ')})`);
    if (texto(r.combustible) && !COMBUSTIBLES.includes(r.combustible)) error(`combustible "${r.combustible}" no válido (usa: ${COMBUSTIBLES.join(', ')})`);
    if (!numero(r.cilindraje_cc) || r.cilindraje_cc < 0 || (r.cilindraje_cc === 0 && r.combustible !== 'eléctrico')) error('cilindraje_cc debe ser un número positivo');
    if (r.caja !== undefined && !['manual', 'automática'].includes(r.caja)) error(`caja "${r.caja}" no válida`);
    if (r.traccion !== undefined && !['4x2', '4x4'].includes(r.traccion)) error(`traccion "${r.traccion}" no válida`);
    if (r.anios_segun !== undefined && !['version', 'motor', 'estimado'].includes(r.anios_segun)) error(`anios_segun "${r.anios_segun}" no válido`);
    if (r.base_valor !== undefined && r.base_valor !== 'anuncios') error(`base_valor "${r.base_valor}" no válido (usa "anuncios" o quítalo)`);
    if (r.anuncios !== undefined && !(Number.isInteger(r.anuncios) && r.anuncios > 0)) error('anuncios debe ser un entero positivo');
    if (typeof r.es_ejemplo !== 'boolean') error('es_ejemplo debe ser true o false');
    if (!r.valores_cop || typeof r.valores_cop !== 'object' || Array.isArray(r.valores_cop) || !Object.keys(r.valores_cop).length) {
      return error('valores_cop debe tener al menos un año');
    }
    for (const [anio, valor] of Object.entries(r.valores_cop)) {
      const a = Number(anio);
      if (!Number.isInteger(a) || a < ANIO_MIN || a > anioActual + 1) error(`año "${anio}" fuera de rango`);
      if (!numero(valor) || valor < 0) error(`el valor de ${anio} debe ser un número positivo`);
      else if (valor === 0 && r.es_ejemplo === false) error(`el valor de ${anio} es 0 y la referencia no es de ejemplo`);
      else if (valor > 0 && valor < VALOR_MIN_COP) error(`el valor de ${anio} (${valor}) es muy bajo: ¿la tabla está en miles de pesos?`);
    }
  });
  return errores;
}

export function validarEntusiastas(escalones, referencias, modo) {
  if (!Array.isArray(escalones) || !escalones.length) return [`enthusiast_${modo}: debe ser un arreglo con escalones`];
  const errores = [];
  let previo = 0;
  escalones.forEach((e, i) => {
    const donde = `enthusiast_${modo}[${i}]`;
    if (!numero(e?.escalon_cop) || e.escalon_cop <= previo) errores.push(`${donde}: escalon_cop debe ser un número mayor que el escalón anterior`);
    else previo = e.escalon_cop;
    if (!Array.isArray(e?.opciones) || !e.opciones.length) return errores.push(`${donde}: necesita al menos una opción`);
    e.opciones.forEach((o) => {
      const ref = referencias.find((r) => r.id === o.id);
      if (!ref) return errores.push(`${donde}: el id "${o.id}" no existe en ${modo}.json`);
      const valor = precioDe(ref, o.anio);
      if (!(valor > 0)) errores.push(`${donde}: "${o.id}" no tiene valor para ${o.anio}`);
      else if (valor > e.escalon_cop) errores.push(`${donde}: "${o.id}" ${o.anio} supera el presupuesto del escalón`);
      if (!texto(o.por_que)) errores.push(`${donde}: falta "por_que" en "${o.id}"`);
    });
  });
  return errores;
}

export function validarConfig(config) {
  if (!config || typeof config !== 'object') return ['config: no es un objeto'];
  const errores = [];
  for (const clave of PARAMETROS) if (!(clave in config)) errores.push(`config: falta "${clave}"`);
  for (const [clave, p] of Object.entries(config)) {
    if (p?.valor === undefined || p.valor === null) errores.push(`config.${clave}: falta "valor"`);
    if (!texto(p?.unidad)) errores.push(`config.${clave}: falta "unidad"`);
    if (!texto(p?.descripcion)) errores.push(`config.${clave}: falta "descripcion"`);
    if (typeof p?.verificado !== 'boolean') errores.push(`config.${clave}: "verificado" debe ser true o false`);
    if (p?.verificado === true && !texto(p.fuente)) errores.push(`config.${clave}: está verificado pero no dice la fuente`);
  }
  if (errores.length) return errores;

  const v = (k) => config[k].valor;
  for (const k of ['smmlv_cop', 'km_esperados_por_anio_carro', 'km_esperados_por_anio_moto', 'redondeo_cop']) {
    if (!numero(v(k)) || v(k) <= 0) errores.push(`config.${k}: debe ser un número mayor que 0`);
  }
  for (const k of ['ea_credito_carro', 'ea_credito_moto', 'tope_ajuste_km', 'costo_traspaso_pct']) {
    if (!numero(v(k)) || v(k) < 0 || v(k) >= 1) errores.push(`config.${k}: debe ser una fracción entre 0 y 1 (20 % se escribe 0.20)`);
  }
  const u = v('umbrales_veredicto');
  if (!(u.alerta_bajo < u.buena && u.buena < u.justo && u.justo < u.alto)) errores.push('config.umbrales_veredicto: los cortes deben ir de menor a mayor');
  for (const m of ['carros', 'motos']) if (!(v('factor_avaluo_mercado')[m] > 0)) errores.push(`config.factor_avaluo_mercado: falta un número mayor que 0 para ${m}`);
  const n = v('negociacion');
  if (!(n.apertura > 0 && n.apertura <= n.objetivo && n.objetivo <= n.techo)) errores.push('config.negociacion: debe cumplir apertura <= objetivo <= techo');
  if (!Array.isArray(v('plazos_meses')) || !v('plazos_meses').every((x) => Number.isInteger(x) && x > 0)) errores.push('config.plazos_meses: deben ser enteros positivos');
  else if (!v('plazos_meses').includes(v('plazo_inicial_meses'))) errores.push('config.plazo_inicial_meses: debe estar en plazos_meses');
  for (const k of ['costo_traspaso_fijo', 'costo_revision', 'costo_peritaje', 'anios_sin_revision', 'ajuste_por_km']) {
    for (const modo of ['carros', 'motos']) {
      if (!numero(v(k)[modo]) || v(k)[modo] < 0) errores.push(`config.${k}.${modo}: debe ser un número positivo`);
    }
  }
  for (const tipo of TIPOS.carros) {
    if (!v('costo_soat').clase_por_tipo?.[tipo]) errores.push(`config.costo_soat: falta la clase del tipo "${tipo}"`);
    if (!v('rendimiento_carros').clase_por_tipo?.[tipo]) errores.push(`config.rendimiento_carros: falta la clase del tipo "${tipo}"`);
  }
  const mant = v('costo_mantenimiento');
  for (const [nombre, tabla] of [['rendimiento_carros', v('rendimiento_carros').tabla], ['rendimiento_motos', v('rendimiento_motos')], ['costo_mantenimiento.carros', mant.carros], ['costo_mantenimiento.motos', mant.motos]]) {
    if (!Array.isArray(tabla) || !tabla.length || !tabla.every((x) => x.valor > 0)) errores.push(`config.${nombre}: necesita filas con un valor mayor que 0`);
  }
  for (const c of ['gasolina', 'diésel']) if (!(v('precio_combustible').promedio?.[c] > 0)) errores.push(`config.precio_combustible: falta el promedio de ${c}`);
  for (const m of ['carros', 'motos']) if (!(v('caida_anual_respaldo')[m] > 0 && v('caida_anual_respaldo')[m] < 1)) errores.push(`config.caida_anual_respaldo: ${m} debe ser una fracción entre 0 y 1`);
  return errores;
}

/** Clave de foto: una por línea, para que sobreviva si se reemplazan las versiones con el CSV. */
export const claveFoto = (r) => `${r.marca}|${r.linea}`;

/** Búsqueda de fotos del modelo en Google. La app no copia ni carga esas fotos: solo abre el enlace si alguien lo toca. */
export const enlaceFotos = (r, modo) => `https://www.google.com/search?${new URLSearchParams({ q: `${r.marca} ${r.linea} ${modo === 'motos' ? 'moto' : 'carro'} Colombia`, udm: '2' })}`;

const ORIGENES_FOTO = ['https://commons.wikimedia.org/', 'https://unsplash.com/photos/', 'https://www.flickr.com/photos/', 'https://www.pexels.com/photo/'];

export function validarFotos(fotos) {
  if (!fotos || typeof fotos !== 'object' || Array.isArray(fotos)) return ['fotos: no es un objeto'];
  const errores = [];
  for (const grupo of ['portada', 'carros', 'motos']) {
    for (const [clave, f] of Object.entries(fotos[grupo] ?? {})) {
      for (const campo of ['archivo', 'autor', 'licencia', 'pagina']) if (!texto(f?.[campo])) errores.push(`fotos.${grupo}["${clave}"]: falta "${campo}"`);
      if (texto(f?.pagina) && !ORIGENES_FOTO.some((o) => f.pagina.startsWith(o))) errores.push(`fotos.${grupo}["${clave}"]: "pagina" debe apuntar a Wikimedia Commons, Unsplash, Flickr o Pexels`);
    }
  }
  for (const [modo, lineas] of Object.entries(fotos.enlazadas ?? {})) {
    for (const [clave, f] of Object.entries(lineas)) {
      if (!texto(f?.sitio)) errores.push(`fotos.enlazadas.${modo}["${clave}"]: falta "sitio"`);
      for (const campo of ['url', 'pagina']) if (!/^https:\/\//.test(f?.[campo] ?? '')) errores.push(`fotos.enlazadas.${modo}["${clave}"]: "${campo}" debe empezar por https://`);
    }
  }
  return errores;
}

/** Foto del modelo publicada en otra página, para las líneas sin foto de anuncio ni con licencia libre. Se carga desde allá y se dice de dónde es. */
export function fotoEnlazada(fotos, modo, clave) {
  const f = fotos?.enlazadas?.[modo]?.[clave];
  return f ? { ...f, externa: true } : undefined;
}

/** Líneas del catálogo que no tienen foto de ninguna clase. Tiene que quedar vacía: una línea sin foto no entra. */
export const lineasSinFoto = (referencias, modo, fotos, fotosAnuncios) => [...new Set(referencias.map(claveFoto))]
  .filter((k) => !fotoDeAnuncio(fotosAnuncios, modo, k) && !fotos?.[modo]?.[k] && !fotoEnlazada(fotos, modo, k));

/**
 * Foto de un anuncio de CarroYa de la misma línea: del mismo año o, si no hay, del más cercano.
 * Se carga desde CarroYa, no se copia. Devuelve undefined si no hay ninguna.
 */
export function fotoDeAnuncio(fotos, modo, clave, anio = null) {
  const suyas = fotos?.[modo]?.[clave];
  if (!suyas) return undefined;
  const anios = Object.keys(suyas).map(Number);
  const cual = suyas[anio] ? Number(anio) : anios.reduce((a, b) => (Math.abs(b - (anio ?? Infinity)) < Math.abs(a - (anio ?? Infinity)) || (!anio && b > a) ? b : a));
  const id = suyas[cual];
  return { url: `${fotos.base}${id.split('_')[0]}/${id}_l.jpg`, anio: cual, externa: true };
}

export const hayEjemplos = (referencias) => referencias.some((r) => r.es_ejemplo === true);

/** Descarta opciones de entusiasta cuyo vehículo ya no existe o ya no cabe en el presupuesto, para que la app no se rompa ni engañe. */
export function limpiarEntusiastas(escalones, referencias) {
  return escalones
    .map((e) => ({ ...e, opciones: e.opciones.filter((o) => {
      const precio = precioDe(referencias.find((r) => r.id === o.id), o.anio);
      return precio > 0 && precio <= e.escalon_cop;
    }) }))
    .filter((e) => e.opciones.length);
}

async function leer(nombre) {
  const url = new URL(`../data/${nombre}.json`, import.meta.url);
  const respuesta = await fetch(url);
  if (!respuesta.ok) throw new Error(`No se pudo leer data/${nombre}.json (error ${respuesta.status}).`);
  try {
    return await respuesta.json();
  } catch {
    throw new Error(`data/${nombre}.json no es un JSON válido.`);
  }
}

export async function cargarDatos(anioActual) {
  const [config, carros, motos, entCarros, entMotos] = await Promise.all(
    ['config', 'carros', 'motos', 'enthusiast_carros', 'enthusiast_motos'].map(leer));
  const errores = [
    ...validarConfig(config),
    ...validarReferencias(carros, 'carros', anioActual),
    ...validarReferencias(motos, 'motos', anioActual),
  ];
  if (errores.length) throw new Error(`Los datos tienen errores. ${errores.slice(0, 3).join('. ')}.`);
  // Sin factores propios, o con alguno dañado, la app sigue con el factor general, que es menos exacto.
  const factores = await leer('factores_mercado').catch(() => null);
  // Igual con los anuncios: sin ellos, los precios vuelven a ser la estimación por avalúo.
  const [anuncios, fotosAnuncios] = await Promise.all(['comparables', 'fotos_anuncios'].map((n) => leer(n).catch(() => null)));
  const comparables = validarComparables(anuncios).length ? null : anuncios;
  const [refCarros, refMotos] = [['carros', carros], ['motos', motos]].map(([modo, lista]) => conMercado(lista, {
    general: config.factor_avaluo_mercado.valor[modo], propios: factores?.[modo], comparables: comparables?.[modo], redondeo: config.redondeo_cop.valor,
  }));
  // Las fotos son un adorno: si faltan o están dañadas, la app sigue con los dibujos.
  const fotos = await leer('fotos').catch(() => null);
  return {
    config, comparables, fotosAnuncios,
    fotos: validarFotos(fotos).length ? { portada: {}, carros: {}, motos: {} } : fotos,
    referencias: { carros: refCarros, motos: refMotos },
    entusiastas: { carros: limpiarEntusiastas(entCarros, refCarros), motos: limpiarEntusiastas(entMotos, refMotos) },
  };
}
