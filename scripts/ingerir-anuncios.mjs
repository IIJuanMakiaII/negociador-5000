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
    if (r.anio > ULTIMO_MODELO[clave(l)]) { descartes.modelo_descontinuado = (descartes.modelo_descontinuado ?? 0) + 1; continue; }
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

/** Último modelo que se vendió. Los anuncios de años posteriores son de otro vehículo: los "Getz 2023" son HB20 y el "Symbol 2023" es una camioneta. */
const ULTIMO_MODELO = { 'Hyundai|Getz': 2012, 'Renault|Symbol': 2014, 'Renault|Megane': 2016, 'Suzuki|SX4': 2016, 'Chevrolet|Spark': 2023, 'Volkswagen|Gol': 2024, 'Mazda|5': 2015 };

/** Fotos descartadas al mirarlas: interiores, detalles, afiches con texto, motos de espaldas o un vehículo que no es de la línea. */
const FOTOS_DESCARTADAS = new Set([
  // Chevrolet Zafira 2009, Mazda 5 2008, Mazda 5 2018, Nissan V-Drive 2012, Nissan V-Drive 2027, Great Wall Wingle 2015
  '7ebda808-40ac-49bf-a958-f83c33d41143_1714870176183', 'ebc24b84-1796-4b8a-8c7e-389066b77037_1795451998498', '05d667dd-45c2-4ed2-96d0-c44818f41a06_1792759845351', 'a3d43a6c-7d44-43a6-9061-fb0a509f5327_1783019268908', 'b4a9e56c-ce95-4372-aa45-0d20735f154e_1786376721103', 'b6fa50eb-6fd0-4877-b098-9f8fb19cec31_1792628381387',
  // Mazda MX-5 2018, Toyota Yaris 2025
  'd56a3fd5-af89-4a20-9865-540b40f230bc_1769999588286', 'd40864ca-6ff1-412c-80f4-969f952ec625_1792267840755',
  // Mazda MX-5 2008, Kia Sorento 2019, Dodge Durango 2019, Toyota 4Runner 2024, Toyota Yaris 2026, Volvo S60 2014, Victory Nitro 151R 2023, Yamaha BWS 125 2019, Yamaha XTZ 250 2026
  '76cd0b46-c3b4-4383-81b2-2c297aaa933b_1763751471979', 'c4ca33bc-d01f-4298-b547-418a4f89966d_1738941260483', 'fda62eb9-4018-4bd2-85a6-a6f4bad1c90b_1695742778332', '933bfe63-3329-4066-8279-9200d396f7b2_1769032602524', 'f9ca70c9-db1b-448b-8bb4-7de4c943529b_1793207698969', 'b8d485e2-548f-49c6-8e96-c03e19f3eca7_1777067111481', '3384076f-d402-4d4a-8e4d-75e94c657270_1792681782105', '2ada68eb-277e-4002-8ad4-69eddcbb77d9_1777311054537', '03b148f9-83e7-401d-b12f-89aa44264cb0_1767631418577',
  // Hyundai Accent 2024, Kia Rio 2024 y Renault Logan 2026 (segunda revisión)
  '38aa761d-37e0-446a-adc4-2a46f1429a40_1787333480164', '3511d1f6-d7a8-41be-a274-6fd846ce9a2b_1796397545959', '34c762e4-dc84-46c2-b35c-671f9a72be93_1795021527050',
  // Audi A6: 2022
  'deeafede-04e9-4c8d-97df-de1aa2d8e488_1793335842156',
  // Hyundai Eon: 2016, 2015
  'ce0cb1f2-1ffe-40ba-b90c-991df72d6a44_1794663174142', 'a5a682ff-9035-490c-be2f-27408a0f479a_1687968662340',
  // Kia Soluto: 2026, 2012
  '6d7c59cb-6887-4509-b8f8-8ea6e788ac67_1797094094041', '32a261eb-6750-4f8b-8923-39b2a332d928_1797876556949',
  // Mercedes-Benz GLE: 2026
  '3dfdbbb4-7abe-4c58-b526-a5857b65d0c0_1772636795486',
  // Nissan Pathfinder: 2021, 2020
  'bbbee6a7-69df-4bdb-b48f-2cb602f07df6_1673200218922', 'c4e07819-b422-414a-b221-16a9472e5833_1745944165297',
  // Renault Symbol: 2023
  '49632b22-66cc-4b41-9069-e874d3aa51ee_1797623916653',
  // Suzuki SX4: 2022
  'c34b7259-5f9c-4cf4-aa01-8d746812b43a_1786750013571',
  // Ford Ranger: 2026
  '193e25f8-1554-47ff-b362-86ed912b3539_1774454318903',
  // Honda HR-V: 2026
  '2da1344a-546a-405e-bacc-7b08d0d7adaf_1791673435142',
  // Kia Rio: 2024
  '662e9e81-957e-44b2-83c3-c015444260d7_1796610808555',
  // Mazda CX-5: 2027
  '2f5d35aa-8431-4bff-b313-ccef232a4664_1789740525029',
  // Renault Logan: 2026, 2025
  '19d6bf0a-651c-42f5-85f8-2c3fe7371e17_1796302972377', 'ed0bb43d-8b08-45b5-af6c-f5554ac10299_1796660939297',
  // Renault Clio: 2017
  'a7b37617-8d61-44ed-b605-f8fcd5488483_1798121579063',
  // Subaru Forester: 2026, 2022
  'f654b3d8-bc14-42fd-bdf0-7e32046a9fb5_1790356686026', '3bfce105-9d04-4ab7-aa4b-a072677c9e33_1797458069406',
  // Hyundai Accent: 2024, 2023, 2022
  'd3d00e39-e7b0-44cd-92dc-2c0d4969bf96_1795011523895', 'c6f77ed7-bd37-475f-ab1b-498f0cda8598_1798043221435', 'ee920f31-6b77-4ce3-a4ce-f28ba993557a_1797430688635',
  // Hyundai Getz: 2024, 2023, 2022
  '09747225-d2cf-4f5b-b261-a560d009c0a5_1788111049423', '2d33791a-d82f-4b45-ac8a-c6dd92f72d85_1787068222630', 'c9476c2b-10cf-4102-a56f-29057b254d58_1795451296674',
  // Kia Sportage: 2027
  '03923996-c6f8-4711-a891-005e7ef66ec5_1797346619808',
  // Chevrolet Trailblazer: 2022
  'b4bb0f0e-1f6b-4192-8dbe-a15899345e36_1692638632171',
  // Mercedes-Benz GLA: 2026
  'acac1229-210f-4144-8974-119b789c57b4_1780706922483',
  // Volkswagen Gol: 2026
  '7a9c77fa-1ff9-4cf2-b92a-d426d1a7f4f4_1760734046450',
  // Renault Megane: 2018
  '4323c51b-5e52-4160-bbef-dc9c56617332_1796182677685',
  // Chevrolet Spark: 2026, 2019
  '5f5b0020-9935-4539-8781-6e2088abaa17_1793674130763', 'c2f636dd-7486-49da-b880-6144b45982ec_1696092443946',
  // Victory Bomber 125: 2026
  'cfc865e1-32ad-4bb1-8370-88eef62814f2_1777693644962',
  // Victory Bomber 150: 2024
  '5fd45d9e-bf63-4756-ba98-9b20054daadf_1792601070041',
  // Victory Hunter 150: 2026
  '3830d721-75c4-4cf4-bee3-e0104f8d5ee4_1784140064407',
  // Victory MRX 125: 2024
  '7de58c34-28ce-4d91-9ba8-b5e5743d94f9_1785798328865',
  // Victory Nitro 125: 2026
  '59a7d607-88e4-4e37-80f7-ae24f9c5c22c_1770075233445',
  // Yamaha YCZ 110: 2025
  'fbdfd2d1-9800-4c2d-a69d-c0f5e8e24bea_1783357337662',
  // AKT CR4 162: 2024
  '8d598744-32c0-4cb5-b31c-fcc3c5460f61_1792513928338',
  // Bajaj Pulsar 180: 2023
  '0093ab27-76b1-443c-bc13-14274d771c41_1796414482121',
  // Bajaj Pulsar NS160: 2027
  'f78998c6-a26b-4592-9567-1c2eb721f374_1796927306433',
  // BMW G 310 GS: 2025
  'aedde57b-24f0-41a9-964f-5b8d8202f163_1789257418191',
  // Honda Wave 110: 2023, 2014
  '758bb47d-a6a5-4959-a4a3-619e8e9805b0_1780717012356', '3fed99a1-0100-473f-b4c4-4d76234cf57b_1762690483512',
  // Kawasaki Versys 650: 2022
  '31c6270f-75d2-4d89-9225-17bf11878c65_1725414887814',
  // Royal Enfield Hunter 350: 2027, 2021
  '13408f7b-e17b-4f61-bfa9-89d5158c2de6_1790788937139', '5f760da9-8343-4959-90c5-e454deafdbec_1797292783040',
  // Suzuki Gixxer 250: 2026, 2025
  'ae9c90cd-1fd3-428c-a328-d12ff6f22352_1785943124399', '31419834-194f-4fa2-b2da-a77da6834310_1788804654726',
  // Suzuki V-Strom 250: 2025, 2023, 2018
  '517922c4-df44-437e-bfd3-3b4795ae14d8_1788290256378', '35829b83-5fca-49d0-b4d8-40adeb4f8207_1717001023475', 'c98b5a09-ad73-4b9b-988b-f2b3a395f5b6_1786187326318',
  // Honda XR150L: 2026, 2025
  'edc2c380-1f4b-41a0-91c6-cf9641ab218d_1776646845774', '07ccf292-d0c6-47ab-8a6d-46469d00dd77_1796176067969',
  // TVS NTorq 125: 2027
  '406280c3-8321-490d-a462-90c08b3b257c_1797276200511',
  // Bajaj Discover 125: 2025
  'e03c505c-6841-4772-a8e9-b06babeaeaee_1771805832656',
]);

/** Fotos elegidas a mano: CarroYa llama "Pulsar 160 FI ABS" a la N160 y también a otras, así que el título no alcanza. */
const FOTOS_A_MANO = { motos: {
  'Bajaj|Pulsar N125': { 2026: '021054fb-cb5c-406e-80ae-63eb31226b6d_1779909623500', 2027: '4afad18e-6616-46d8-9d07-de1e2c190a35_1792787809707' },
  'Bajaj|Pulsar N160': { 2024: '90e8b3a9-a491-40ce-9b8d-6a1e8e7fb488_1783817908478' },
  'Bajaj|Pulsar NS125': { 2025: 'd0238c13-0aa3-458d-843c-1d57fddf24c1_1785437980776' },
  'Bajaj|Pulsar NS400Z': { 2026: 'dda2d7e5-46a2-4d73-b781-c5259d1b6cbb_1796425847909' },
  'Benelli|180S': { 2022: '50dd4a5d-1ee1-4f1f-b858-e57c5dc25e36_1780526481075', 2025: 'b417417b-d675-4208-afca-c40999e66121_1776211874046' },
  'BMW|F 900 XR': { 2026: 'c317ad86-d410-4f91-a99f-f94d6bbf20ab_1795038188653' },
  'BMW|R 1300 GS': { 2025: '1e426e82-903f-4e91-9d51-b2500b7c871c_1738779050847', 2026: 'd68bcde2-1340-4ace-b238-fd8568dc2a72_1785030655632' },
  'Ducati|Hypermotard 950': { 2024: '420e40a9-4f76-4b2b-a130-2c9090784a53_1797356811880' },
  'Ducati|Multistrada V2': { 2022: '17bee5d8-0aa2-492f-bf10-89f8e0936ee1_1762308286019' },
  'Hero|Hunk 125R': { 2026: '19456843-8acb-4f33-93f6-98eaf17c8193_1793997009255' },
  'Honda|NX190': { 2025: 'c618089e-188c-46c3-997d-44f74b784d78_1770937515220', 2026: 'ea0aed45-51ca-4127-a817-f287eceaa9cc_1782266178444' },
  'KTM|890 Adventure': { 2024: 'ff667e80-a268-4964-86e8-684e825e66e9_1797299604708' },
  'Suzuki|GSX-S750': { 2018: '17273d6b-0a2b-4b29-997e-729391ae064f_1784338918089' },
  'Suzuki|V-Strom 160': { 2026: '6720bf3e-6973-41dd-8449-d875d06cd2fc_1782246784010' },
  'Suzuki|V-Strom 800': { 2026: '10a15e87-40c5-45a0-8510-067a4fbe6515_1780341899855' },
  'Triumph|Scrambler 400 X': { 2025: 'b9a14499-239d-4f29-9795-2783827db184_1782762353617' },
  'Victory|MRX Arizona 200': { 2024: 'fdb37407-40b9-442f-bef6-7f4733763175_1790399128941' },
} };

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
    const conFoto = suyos.map((a) => [a.anio, acortarFoto(a.imagen_url)]).filter(([, f]) => f && !FOTOS_DESCARTADAS.has(f));
    if (conFoto.length) fotos[tipo][`${marca}|${linea}`] = Object.fromEntries(conFoto.reverse());
  }
  for (const [tipo, lineas] of Object.entries(FOTOS_A_MANO)) for (const [k, f] of Object.entries(lineas)) if (catalogadas.has(`${tipo}|${k}`)) fotos[tipo][k] = { ...f, ...fotos[tipo][k] };
  return { salida, fotos };
}

export function lectorAjuste(config, anioActual) {
  const v = (k) => config[k].valor;
  return (modo) => ({ anioActual, kmPorAnio: v(modo === 'carros' ? 'km_esperados_por_anio_carro' : 'km_esperados_por_anio_moto'), ajustePorKm: v('ajuste_por_km')[modo], tope: v('tope_ajuste_km') });
}

/** `masLineas` son líneas que todavía no están en el catálogo: `[{ marca, linea, tipo }]`. */
export function ejecutar(raiz, { masLineas = [] } = {}) {
  const leer = (r) => JSON.parse(readFileSync(path.join(raiz, r), 'utf8'));
  const origen = 'scraper/negociador5000_vehiculos.json';
  const registros = leer(origen);
  const config = leer('data/config.json');
  const fecha = new Date(statSync(path.join(raiz, origen)).mtime).toLocaleDateString('sv', { timeZone: 'America/Bogota' });
  const anioActual = Number(fecha.slice(0, 4));
  const catalogo = ['carros', 'motos'].flatMap((tipo) => [...Map.groupBy(leer(`data/${tipo}.json`), clave)].map(([, referencias]) => ({ marca: referencias[0].marca, linea: referencias[0].linea, tipo, referencias })));
  for (const l of masLineas) if (!catalogo.some((c) => c.tipo === l.tipo && clave(c) === clave(l))) catalogo.push({ ...l, referencias: [] });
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
