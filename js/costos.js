// Costo de tener el vehículo, curva de depreciación y comparación de ofertas. SOLO funciones puras.
// Todo va en pesos de hoy: no se proyecta inflación.

import { buscarTarifa, calcularImpuesto, calcularRevision, calcularSoat, calcularTraspaso, obtenerValorGuia, redondear } from './calc.js';

export const ANIOS_TENENCIA = 3;

/* ---------- Depreciación ---------- */

/**
 * Precio por año modelo, del más viejo al más nuevo, y la caída anual promedio.
 * Un tramo que cae más de `salto` por año es un cambio de generación o de equipo, no desgaste: se aparta.
 */
export function curvaDepreciacion(precios, salto = 1) {
  const puntos = Object.entries(precios ?? {}).map(([anio, valor]) => ({ anio: Number(anio), valor }))
    .filter((p) => p.valor > 0).sort((a, b) => a.anio - b.anio);
  const saltos = [];
  let anios = 0;
  let logaritmo = 0;
  for (let i = 1; i < puntos.length; i++) {
    const [viejo, nuevo] = [puntos[i - 1], puntos[i]];
    const n = nuevo.anio - viejo.anio;
    const queda = viejo.valor / nuevo.valor;
    if (queda ** (1 / n) < 1 - salto) saltos.push({ desde: viejo.anio, hasta: nuevo.anio, sube: 1 / queda - 1 });
    else { anios += n; logaritmo += Math.log(queda); }
  }
  return { puntos, saltos, anios, caidaAnual: anios ? 1 - Math.exp(logaritmo / anios) : null };
}

/**
 * Qué parte de su valor conserva un modelo `anio` después de `n` años. Avanza año por año comparando con
 * lo que vale hoy el mismo vehículo un año más viejo. Donde hay un salto de generación o falta el dato
 * usa la caída anual de la versión o, si tiene pocos años, la de respaldo.
 */
export function retencion(precios, anio, n, { respaldo, salto }) {
  const { caidaAnual, anios } = curvaDepreciacion(precios, salto);
  const propia = anios >= 3 && caidaAnual > 0;
  const normal = 1 - (propia ? caidaAnual : respaldo);
  const valorDe = (a) => obtenerValorGuia(precios, a).valor;
  let valor = 1;
  let metodo = 'curva';
  for (let i = 0; i < n; i++) {
    const [hoy, viejo] = [valorDe(anio - i), valorDe(anio - i - 1)];
    if (hoy && viejo && viejo / hoy >= 1 - salto) { valor *= Math.min(1, viejo / hoy); continue; }
    valor *= normal;
    metodo = hoy && viejo ? 'salto' : metodo === 'salto' ? metodo : propia ? 'version' : 'respaldo';
  }
  return { valor, metodo };
}

/* ---------- Uso ---------- */

/** Las referencias sin combustible confirmado se cuentan como gasolina. */
export const combustibleDe = (referencia) => (referencia.combustible === 'diésel' ? 'diésel' : 'gasolina');

export function precioGalon({ referencia, ciudad, precios }) {
  const c = combustibleDe(referencia);
  return precios[c]?.[ciudad] ?? precios.promedio[c];
}

export function rendimientoDe({ referencia, modo, carros, motos }) {
  const cc = referencia.cilindraje_cc;
  if (modo === 'motos') return buscarTarifa(motos.map((f) => ({ edad_max: null, ...f })), { cc, edad: 0 });
  const base = buscarTarifa(carros.tabla.map((f) => ({ edad_max: null, ...f })), { clase: carros.clase_por_tipo[referencia.tipo], cc, edad: 0 });
  return Math.round(base * (carros.factor[referencia.combustible] ?? 1));
}

/** Mantenimiento de un año: una parte es fija y el resto crece con los kilómetros. */
export function calcularMantenimiento({ referencia, modo, edad, kmAnual, kmBase, tarifas: t }) {
  const base = buscarTarifa(t[modo].map((f) => ({ edad_max: null, ...f })), { cc: referencia.cilindraje_cc, edad: 0 });
  const uso = t.parte_fija + (1 - t.parte_fija) * (kmAnual / kmBase);
  const vejez = Math.min(t.alza_max, 1 + t.alza_por_anio * Math.max(0, edad - t.edad_sin_alza));
  return base * uso * vejez * (t.marcas_premium.includes(referencia.marca) ? t.factor_premium : 1);
}

export function usoEsperado({ referencia, modo, ciudad, config }) {
  const v = (k) => config[k].valor;
  return {
    kmAnual: v(modo === 'carros' ? 'km_esperados_por_anio_carro' : 'km_esperados_por_anio_moto'),
    rendimiento: rendimientoDe({ referencia, modo, carros: v('rendimiento_carros'), motos: v('rendimiento_motos') }),
    galon: precioGalon({ referencia, ciudad, precios: v('precio_combustible') }),
  };
}

/* ---------- Costo a 3 años ---------- */

/**
 * Lo que cuesta comprar, usar y vender el vehículo a los 3 años. Parte de un análisis ya hecho.
 * Depreciación = lo que pagas menos lo que valdría al venderlo, así que comprar barato también cuenta.
 * El SOAT y la revisión vencidos no se suman aparte: ya son los del primer año.
 */
export function calcularTenencia({ analisis, referencia, config, anioActual, uso = {}, anios = ANIOS_TENENCIA }) {
  if (analisis.valorAjustado === null) return null;
  const v = (k) => config[k].valor;
  const { modo, entrada } = analisis;
  const esperado = usoEsperado({ referencia, modo, ciudad: entrada.ciudad, config });
  const usado = Object.fromEntries(Object.keys(esperado).map((k) => [k, uso[k] > 0 ? uso[k] : esperado[k]]));
  const redondeo = v('redondeo_cop');
  const caida = { respaldo: v('caida_anual_respaldo')[modo], salto: v('salto_generacion') };
  const cc = referencia.cilindraje_cc;
  const edadHoy = anioActual - entrada.anio;
  const precio = entrada.precio ?? analisis.negociacion.objetivo;
  const queda = retencion(referencia.precios_cop ?? referencia.valores_cop, entrada.anio, anios, caida);
  const reventa = redondear(analisis.valorAjustado * queda.valor, redondeo);

  const suma = { soat: 0, impuesto: 0, revision: 0, mantenimiento: 0 };
  for (let i = 0; i < anios; i++) {
    const edad = Math.max(0, edadHoy + i);
    const avaluo = (analisis.guia.valor ?? 0) * retencion(referencia.valores_cop, entrada.anio, i, caida).valor;
    suma.soat += calcularSoat({ modo, tipo: referencia.tipo, cc, edad, tarifas: v('costo_soat') }) ?? 0;
    suma.impuesto += calcularImpuesto({ modo, cc, avaluo, anioActual, tarifas: v('impuesto_vehicular'), redondeo }) ?? 0;
    suma.revision += calcularRevision({ edad, costo: v('costo_revision')[modo], aniosSinRevision: v('anios_sin_revision')[modo] });
    suma.mantenimiento += calcularMantenimiento({ referencia, modo, edad, kmAnual: usado.kmAnual, kmBase: esperado.kmAnual, tarifas: v('costo_mantenimiento') });
  }
  const tramites = calcularTraspaso({ precio, pct: v('costo_traspaso_pct'), fijo: v('costo_traspaso_fijo')[modo], redondeo })
    + analisis.costos.peritaje + (entrada.papeles.impuestos === 'no' ? analisis.costos.impuestos ?? 0 : 0);
  const valores = {
    depreciacion: precio - reventa,
    combustible: redondear((usado.kmAnual * anios / usado.rendimiento) * usado.galon, redondeo),
    mantenimiento: redondear(suma.mantenimiento, redondeo),
    soat: suma.soat, impuesto: suma.impuesto, revision: suma.revision, tramites,
  };
  const total = Object.values(valores).reduce((s, x) => s + x, 0);
  return {
    anios, precio, precioEsPedido: entrada.precio !== null && entrada.precio !== undefined, reventa, metodoReventa: queda.metodo,
    uso: usado, esperado, valores, total,
    desembolso: total + reventa, mensual: total / (anios * 12), porKm: total / (usado.kmAnual * anios),
    sinAvaluo: analisis.guia.valor === null,
  };
}

/* ---------- Comparador ---------- */

const rojas = (o) => o.analisis.banderas.filter((b) => b.nivel === 'roja').length;

/**
 * Decide entre dos ofertas { analisis, tenencia }. Primero mandan los papeles: una bandera roja descarta.
 * Después gana la que cuesta menos en 3 años. Si casi empatan, la que piden más barata frente a su valor.
 */
export function compararOfertas(a, b, { empate }) {
  const par = [a, b];
  if (par.some((o) => !o.tenencia)) return { gana: null, motivo: 'sin_dato', diferencia: null };
  const diferencia = Math.abs(a.tenencia.total - b.tenencia.total);
  const [ra, rb] = par.map(rojas);
  if (ra && rb) return { gana: null, motivo: 'ambas_rojas', diferencia };
  if (ra || rb) return { gana: ra ? 1 : 0, motivo: 'papeles', diferencia };
  const barata = a.tenencia.total <= b.tenencia.total ? 0 : 1;
  if (diferencia > empate * Math.abs(par[barata].tenencia.total)) return { gana: barata, motivo: 'costo', diferencia };
  const [x, y] = par.map((o) => o.analisis.veredicto?.ratio);
  if (!x || !y || Math.abs(x - y) < 0.02) return { gana: null, motivo: 'empate', diferencia };
  return { gana: x < y ? 0 : 1, motivo: 'desempate', diferencia };
}

/** Los rubros en que el ganador ahorra más y en los que gasta más, de mayor a menor. */
export function diferenciasPorRubro(ganador, otro) {
  const lista = Object.keys(ganador.valores).map((k) => ({ rubro: k, ahorro: otro.valores[k] - ganador.valores[k] }));
  return {
    ahorra: lista.filter((x) => x.ahorro > 0).sort((p, q) => q.ahorro - p.ahorro),
    gasta: lista.filter((x) => x.ahorro < 0).sort((p, q) => p.ahorro - q.ahorro),
  };
}
