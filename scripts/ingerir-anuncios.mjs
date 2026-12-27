// Limpia los anuncios de scraper/ y los resume por línea, versión y año.
// Uso: node scripts/ingerir-anuncios.mjs [--escribir]
// NO descarga nada: lee scraper/negociador5000_vehiculos.json, que no se publica.
// Escribe salidas/anuncios_limpios.json (local, con imagen_url), data/comparables.json y data/fotos_anuncios.json (sin enlaces, títulos ni vendedores).

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { redondear } from '../js/calc.js';
import { MINIMO_UTIL, buscarComparables, percentil, precioEquivalente, resumirPrecios } from '../js/comparables.js';
import { conMercado } from '../js/mercado.js';
import { normalizar, prepararLineas, reconocerLinea } from '../js/reconocer.js';
import { caja, palabrasClave, traccion } from './cruzar-versiones.mjs';

const TIPOS = { carro: 'carros', moto: 'motos' };
/** Una línea que no está en el catálogo solo entra si tiene al menos estos anuncios. */
const MINIMO_LINEA_NUEVA = 20;
const PRECIO_MINIMO = { carros: 3e6, motos: 1e6 };
/** Un anuncio a menos de la mitad o más del doble de la mediana de su línea y año casi siempre está mal escrito o es otro vehículo. */
const RELACION_CREIBLE = [0.5, 2];
const CAIDA_GENERAL = { carros: 0.07, motos: 0.08 };
const NO_COMPARABLE = /\b(TAXI|BLINDAD[OA]|BLINDAJE|CHASIS|SALVAMENTO|REPUESTOS|DESARME|CUOTA INICIAL|CHOCAD[OA]|RENTING)\b/;
/** Nombres que CarroYa pone como línea y son una versión, un motor o un taller. Se los llevarían de su línea verdadera. */
const NO_ES_LINEA = /^(COMFORTLINE|HIGHLINE|TRENDLINE|AMG|125 SPORT|URBANA|SPORT|ADVENTURE|TURISMO)$|4X[24]/;
/** Líneas que también son taxi. Un taxi se vende con el cupo, que vale más que el carro, y el anuncio casi nunca lo dice. */
const LINEAS_TAXI = new Set(['Hyundai|Atos', 'Hyundai|i10', 'Hyundai|Grand i10', 'Hyundai|Accent', 'Kia|Picanto', 'Kia|Rio', 'Chevrolet|Spark', 'Chevrolet|Aveo', 'Chevrolet|Sail', 'Chevrolet|Cobalt', 'Renault|Logan', 'Volkswagen|Gol', 'Volkswagen|Voyage', 'Nissan|Sentra', 'Nissan|Versa', 'Nissan|March', 'Nissan|Tiida', 'Suzuki|Alto']);
const CUPO_DE_TAXI = 1.6;
const mediana = (xs) => percentil([...xs].sort((a, b) => a - b), 0.5);
const clave = (a) => `${a.marca}|${a.linea}`;

/** Un kilometraje imposible no descarta el anuncio: queda sin dato y su precio no se ajusta. */
export function kmCreible(km, anio, anioActual, tipo) {
  const edad = Math.max(0, anioActual - anio);
  const [porAnio, base] = tipo === 'motos' ? [30000, 20000] : [50000, 40000];
  if (!(km > 0) || (edad >= 1 && km < 1000 * Math.min(edad, 3)) || km > Math.min(600000, base + edad * porAnio)) return null;
  // 111111, 123456 o 999999: relleno.
  return /^(\d)\1{4,}$/.test(String(km)) || km === 123456 ? null : km;
}

/** Marcas y líneas que se buscan: las del catálogo y las que CarroYa trae y el catálogo no. */
export function vocabulario(registros, catalogo) {
  const lineas = catalogo.map(({ marca, linea, tipo }) => ({ marca, linea, tipo }));
  const marcas = new Map(lineas.map((l) => [normalizar(l.marca), l.marca]));
  const vistas = new Set(lineas.map((l) => `${l.tipo}|${l.marca}|${normalizar(l.linea).replace(/ /g, '')}`));
  const nuevas = new Map();
  const listas = prepararLineas(lineas);
  for (const r of registros) {
    if (r.fuente !== 'CarroYa' || !r.marca || !/[A-Z0-9]/.test(normalizar(r.linea))) continue;
    const tipo = TIPOS[r.tipo];
    const m = normalizar(r.marca);
    if (!marcas.has(m)) marcas.set(m, m.length <= 4 ? m : r.marca.trim().toLowerCase().replace(/(^|[\s-])\S/g, (x) => x.toUpperCase()));
    const marca = marcas.get(m);
    // En motos la línea de CarroYa junta cilindrajes ("Apache"): una moto fuera del catálogo solo sirve con su número.
    const nombre = r.linea.trim().replace(/\s+(all new|new)$/i, '').replace(/^(new|l[ií]nea)\s+/i, '');
    if (NO_ES_LINEA.test(normalizar(nombre))) continue;
    if (tipo === 'motos' && !/\d{3}/.test(nombre)) continue;
    const k = `${tipo}|${marca}|${normalizar(nombre).replace(/ /g, '')}`;
    if (vistas.has(k) || reconocerLinea(`${marca} ${nombre}`, listas, tipo)?.linea) continue;
    const v = nuevas.get(k) ?? nuevas.set(k, { marca, linea: nombre, tipo, n: 0 }).get(k);
    v.n += 1;
  }
  return [...lineas, ...[...nuevas.values()].filter((v) => v.n >= 3).map(({ n, ...v }) => v)];
}

/** Versiones del catálogo que el texto del anuncio permite. Vacío si no aclara ninguna. */
export function versionesDelAnuncio(texto, referencias, anio) {
  const t = normalizar(texto);
  const palabras = new Set(t.split(' '));
  const litros = t.match(/(?<![\d.])([0-8]\.\d)(?=[LT]?I?(?![\d.]))/)?.[1];
  const suCaja = caja(texto);
  const suTraccion = traccion(texto);
  const posibles = referencias.filter((r) => r.valores_cop[anio] > 0
    && (!litros || Math.abs(r.cilindraje_cc / 1000 - Number(litros)) < 0.11)
    && (!suCaja || !r.caja || r.caja === suCaja) && (!suTraccion || !r.traccion || r.traccion === suTraccion));
  const puntos = posibles.map((r) => {
    const claves = palabrasClave(r.version);
    return { id: r.id, faltan: claves.filter((p) => !palabras.has(p)).length, tiene: claves.filter((p) => palabras.has(p)).length };
  });
  const completas = puntos.filter((p) => !p.faltan && p.tiene);
  if (!completas.length) return posibles.length === 1 ? [posibles[0].id] : [];
  const mejor = Math.max(...completas.map((p) => p.tiene));
  return completas.filter((p) => p.tiene === mejor).map((p) => p.id);
}

/** Cuánto baja el precio por cada año de antigüedad: mediana de las bajas entre años con anuncios suficientes. */
export function caidaAnual(porAnio, general) {
  const puntos = [...porAnio].filter(([, xs]) => xs.length >= 4).map(([anio, xs]) => [anio, Math.log(mediana(xs))]);
  const pendientes = [];
  for (const [a, x] of puntos) for (const [b, y] of puntos) if (b > a && b - a >= 2 && b - a <= 8) pendientes.push((y - x) / (b - a));
  return pendientes.length < 6 ? general : Math.min(0.2, Math.max(0.02, Math.exp(mediana(pendientes)) - 1));
}

export function limpiar(registros, { catalogo, extras = new Map(), estimado = () => null, anioActual, ajusteDe }) {
  const descartes = { taxi_blindado_o_danado: 0, sin_linea: 0, anio: 0, precio_absurdo: 0, repetido: 0, nuevo_0km: 0, precio_lejos_de_su_linea: 0 };
  const preparadas = prepararLineas(vocabulario(registros, catalogo));
  const porLinea = Map.groupBy(catalogo.flatMap((c) => c.referencias), clave);
  const vistos = new Map();
  let lista = [];
  let kmDudoso = 0;
  for (const r of registros) {
    const tipo = TIPOS[r.tipo];
    const extra = extras.get(r.link);
    const texto = [r.marca, r.linea, r.titulo, extra?.titulo].filter(Boolean).join(' ');
    if (NO_COMPARABLE.test(normalizar(texto)) || extra?.blindado) { descartes.taxi_blindado_o_danado++; continue; }
    if (!(r.precio >= PRECIO_MINIMO[tipo])) { descartes.precio_absurdo++; continue; }
    if (!(r.anio >= 1980 && r.anio <= anioActual + 1)) { descartes.anio++; continue; }
    // Con el título largo primero: "Pulsar" solo no dice cuál es, "Pulsar NS 200" sí.
    const l = [extra?.titulo && `${r.marca} ${extra.titulo}`, r.titulo, texto].filter(Boolean).map((x) => reconocerLinea(x, preparadas, tipo)).find((x) => x?.linea);
    if (!l) { descartes.sin_linea++; continue; }
    if (r.anio >= anioActual && !(r.kilometraje >= 300)) { descartes.nuevo_0km++; continue; }
    if (LINEAS_TAXI.has(clave(l)) && (/^AMARILL/.test(normalizar(r.color)) || r.precio > CUPO_DE_TAXI * (estimado(clave(l), r.anio) ?? Infinity))) { descartes.taxi_blindado_o_danado++; continue; }
    const km = kmCreible(r.kilometraje, r.anio, anioActual, tipo);
    if (km === null) kmDudoso++;
    const firma = [tipo, clave(l), r.anio, r.precio, km ?? `${r.titulo}|${r.ubicacion}`].join('|');
    // El mismo vehículo suele estar en los dos portales y solo CarroYa trae foto: se conserva aunque se descarte la copia.
    if (vistos.has(firma)) { vistos.get(firma).imagen_url ??= r.imagen_url || null; descartes.repetido++; continue; }
    const anuncio = { fuente: r.fuente, tipo, marca: l.marca, linea: l.linea, anio: r.anio, km, precio: r.precio, versiones: versionesDelAnuncio(texto, porLinea.get(clave(l)) ?? [], r.anio), imagen_url: r.imagen_url || null, titulo: r.titulo };
    vistos.set(firma, anuncio);
    lista.push(anuncio);
  }
  // Los precios lejanos se miden contra su propia línea, cuando ya se sabe cuánto baja por año.
  const caidas = {};
  const buenos = [];
  for (const [k, suyos] of Map.groupBy(lista, (a) => `${a.tipo}|${clave(a)}`)) {
    const tipo = suyos[0].tipo;
    const ajuste = ajusteDe(tipo);
    const normales = suyos.map((a) => ({ a, p: precioEquivalente(a, { anio: a.anio, km: null, caida: 0, ajuste }) }));
    const caida = caidaAnual(Map.groupBy(normales, (x) => x.a.anio).entries().map(([anio, xs]) => [anio, xs.map((x) => x.p)]), CAIDA_GENERAL[tipo]);
    caidas[k] = caida;
    for (const { a, p } of normales) {
      const cerca = normales.filter((x) => Math.abs(x.a.anio - a.anio) <= 2);
      const centro = cerca.length >= MINIMO_UTIL ? mediana(cerca.map((x) => x.p * (1 + caida) ** (a.anio - x.a.anio))) : null;
      if (centro && (p / centro < RELACION_CREIBLE[0] || p / centro > RELACION_CREIBLE[1])) descartes.precio_lejos_de_su_linea++;
      else buenos.push(a);
    }
  }
  lista = buenos;
  return { anuncios: lista, caidas, descartes, kmDudoso };
}

const BASE_FOTO = 'https://carroya-commons.avaldigitallabs.com/';
/** "…/uuid/uuid_123_l.jpg" → "uuid_123". Otras direcciones, como la imagen de "sin foto", no sirven. */
export const acortarFoto = (url) => String(url ?? '').match(/^https:\/\/carroya-commons\.avaldigitallabs\.com\/([0-9a-f-]{36})\/(\1_\d+)_l\.jpg$/i)?.[2] ?? null;

/** Fotos elegidas a mano: CarroYa llama "Pulsar 160 FI ABS" a la N160 y también a otras, así que el título no alcanza. */
const FOTOS_A_MANO = { motos: { 'Bajaj|Pulsar N160': { 2024: '90e8b3a9-a491-40ce-9b8d-6a1e8e7fb488_1783817908478' } } };

export function resumir({ anuncios, caidas }, { ajusteDe, redondeo }) {
  const salida = { carros: {}, motos: {} };
  const fotos = { carros: {}, motos: {} };
  const catalogadas = new Set(anuncios.enCatalogo);
  for (const [k, suyos] of [...Map.groupBy(anuncios, (a) => `${a.tipo}|${clave(a)}`)].sort(([a], [b]) => a.localeCompare(b, 'es'))) {
    const { tipo, marca, linea } = suyos[0];
    const enCatalogo = catalogadas.has(k);
    if (!enCatalogo && suyos.length < MINIMO_LINEA_NUEVA) continue;
    const opciones = { caida: caidas[k], ajuste: ajusteDe(tipo) };
    const tabla = (version) => {
      const base = version ? suyos.filter((a) => a.versiones.includes(version)) : suyos;
      const filas = {};
      for (const anio of [...new Set(base.map((a) => a.anio))].sort()) {
        const { ventana, anuncios: xs } = buscarComparables(base, { tipo, marca, linea, version, anio }, opciones);
        if (xs.length < MINIMO_UTIL) continue;
        const e = resumirPrecios(xs.map((a) => a.equivalente));
        filas[anio] = [e.n, ventana, ...['min', 'p25', 'mediana', 'p75', 'max'].map((c) => redondear(e[c], redondeo))];
      }
      return filas;
    };
    const versiones = Object.fromEntries([...new Set(suyos.flatMap((a) => a.versiones))].sort().map((id) => [id, tabla(id)]).filter(([, t]) => Object.keys(t).length));
    salida[tipo][`${marca}|${linea}`] = { anuncios: suyos.length, ...(enCatalogo ? {} : { fuera: true }), anios: tabla(null), ...(Object.keys(versiones).length ? { versiones } : {}) };
    const conFoto = suyos.map((a) => [a.anio, acortarFoto(a.imagen_url)]).filter(([, f]) => f);
    if (conFoto.length) fotos[tipo][`${marca}|${linea}`] = Object.fromEntries(conFoto.reverse());
  }
  for (const [tipo, lineas] of Object.entries(FOTOS_A_MANO)) for (const [k, f] of Object.entries(lineas)) if (catalogadas.has(`${tipo}|${k}`)) fotos[tipo][k] = { ...f, ...fotos[tipo][k] };
  return { salida, fotos };
}

export function lectorAjuste(config, anioActual) {
  const v = (k) => config[k].valor;
  return (modo) => ({ anioActual, kmPorAnio: v(modo === 'carros' ? 'km_esperados_por_anio_carro' : 'km_esperados_por_anio_moto'), ajustePorKm: v('ajuste_por_km')[modo], tope: v('tope_ajuste_km') });
}

export function ejecutar(raiz) {
  const leer = (r) => JSON.parse(readFileSync(path.join(raiz, r), 'utf8'));
  const origen = 'scraper/negociador5000_vehiculos.json';
  const registros = leer(origen);
  const config = leer('data/config.json');
  const fecha = new Date(statSync(path.join(raiz, origen)).mtime).toLocaleDateString('sv', { timeZone: 'America/Bogota' });
  const anioActual = Number(fecha.slice(0, 4));
  const catalogo = ['carros', 'motos'].flatMap((tipo) => [...Map.groupBy(leer(`data/${tipo}.json`), clave)].map(([, referencias]) => ({ marca: referencias[0].marca, linea: referencias[0].linea, tipo, referencias })));
  // El título largo de CarroYa trae la versión y el cilindraje; solo está en los archivos crudos.
  const extras = new Map(['carroya_todos', 'carroya_motos'].map((n) => `scraper/${n}.json`).filter((r) => existsSync(path.join(raiz, r))).flatMap(leer)
    .map((x) => [x.detail, { titulo: `${x.ch1tituloanuncio ?? ''} ${x.clinea2 ?? ''} ${x.ctipocaja ?? ''}`.trim(), blindado: x.cesblindado === 'S' }]));
  const ajusteDe = lectorAjuste(config, anioActual);
  // Lo que la app estimaba sin estos anuncios: solo se usa para reconocer taxis con cupo.
  const carros = Map.groupBy(conMercado(leer('data/carros.json'), { general: config.factor_avaluo_mercado.valor.carros, propios: leer('data/factores_mercado.json').carros, redondeo: 1 }), clave);
  const estimado = (k, anio) => { const p = (carros.get(k) ?? []).map((r) => r.precios_cop[anio]).filter((x) => x > 0); return p.length ? mediana(p) : null; };
  const limpio = limpiar(registros, { catalogo, extras, estimado, anioActual, ajusteDe });
  limpio.anuncios.enCatalogo = catalogo.map((c) => `${c.tipo}|${c.marca}|${c.linea}`);
  return { fecha, total: registros.length, catalogo, ajusteDe, ...limpio, ...resumir(limpio, { ajusteDe, redondeo: config.redondeo_cop.valor }) };
}

const compacto = (o) => `{\n${Object.entries(o).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n  }`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const r = ejecutar(raiz);
  const cuenta = (f) => r.anuncios.filter(f).length;
  console.log(`${r.total} registros, ${r.anuncios.length} comparables (${cuenta((a) => a.tipo === 'carros')} carros, ${cuenta((a) => a.tipo === 'motos')} motos).`);
  console.log(`De Mercado Libre: ${cuenta((a) => a.fuente === 'MercadoLibre')}. De CarroYa: ${cuenta((a) => a.fuente === 'CarroYa')}. Kilometraje dudoso, sin ajustar: ${r.kmDudoso}.`);
  console.log('Descartados:', r.descartes);
  for (const m of ['carros', 'motos']) {
    const l = Object.values(r.salida[m]);
    const cat = r.catalogo.filter((c) => c.tipo === m);
    const sin = cat.filter((c) => !Object.keys(r.salida[m][`${c.marca}|${c.linea}`]?.anios ?? {}).length).map((c) => `${c.marca} ${c.linea}`);
    console.log(`${m}: ${l.filter((x) => !x.fuera).length} líneas del catálogo y ${l.filter((x) => x.fuera).length} nuevas. Sin estadística: ${sin.join(', ') || 'ninguna'}.`);
  }
  if (process.argv.includes('--escribir')) {
    mkdirSync(path.join(raiz, 'salidas'), { recursive: true });
    writeFileSync(path.join(raiz, 'salidas/anuncios_limpios.json'), `[\n${r.anuncios.map((a) => JSON.stringify(a)).join(',\n')}\n]\n`);
    const nota = 'Lo genera scripts/ingerir-anuncios.mjs. Precios pedidos, llevados al kilometraje normal de cada año. Fila: [anuncios, años vecinos usados, mínimo, P25, mediana, P75, máximo].';
    const cabeza = `{\n  "fecha": "${r.fecha}",\n  "total": ${r.anuncios.length},\n  "leidos": ${r.total},\n  "nota": ${JSON.stringify(nota)}`;
    writeFileSync(path.join(raiz, 'data/comparables.json'), `${cabeza},\n  "carros": ${compacto(r.salida.carros)},\n  "motos": ${compacto(r.salida.motos)}\n}\n`);
    writeFileSync(path.join(raiz, 'data/fotos_anuncios.json'), `{\n  "base": "${BASE_FOTO}",\n  "carros": ${compacto(r.fotos.carros)},\n  "motos": ${compacto(r.fotos.motos)}\n}\n`);
    console.log('Escritos data/comparables.json, data/fotos_anuncios.json y salidas/anuncios_limpios.json.');
  }
}
