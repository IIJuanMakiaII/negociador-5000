// Reconoce tipo, marca, línea, año, kilometraje y precio en el texto de un anuncio. Funciones puras, sin DOM.
// Lo usan la ingesta (scripts/ingerir-anuncios.mjs) y el campo para pegar un anuncio.

export const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  .replace(/[^A-Z0-9.]+/g, ' ').replace(/\.(?!\d)|(?<!\d)\./g, ' ').replace(/\s+/g, ' ').trim();

/** Una marca escrita de varias formas. Lo que no está aquí se compara con el nombre normalizado. */
const OTRAS_MARCAS = {
  'Mercedes-Benz': 'MERCEDES( BENZ)?', Volkswagen: 'VOLKSWAGEN|VW', Chevrolet: 'CHEVROLET|CHEVY', CFMoto: 'CF ?MOTO', 'Harley-Davidson': 'HARLEY( DAVIDSON)?',
  'Royal Enfield': 'ROYAL ENFIELD|ENFIELD', Kymco: 'KYMCO|AUTECO KYMCO', AKT: 'AKT', SsangYong: 'SSANG ?YONG', 'Land Rover': 'LAND ROVER|RANGE ROVER',
};

/** En motos mucha gente escribe solo la línea ("Pulsar NS 200"). Estas palabras son de una sola marca. */
const MARCA_POR_LINEA = {
  Bajaj: 'PULSAR|DOMINAR|DISCOVER|BOXER|PLATINA|AVENGER', Suzuki: 'GIXXER|V ?STROM|GSX ?[SR]|DR ?(150|650)|GN ?125', TVS: 'APACHE|RAIDER|N ?TORQ', Hero: 'HUNK|X ?PULSE',
  Yamaha: 'N ?MAX|X ?MAX|FZ|MT ?(0[379]|15)|XTZ|YZF|BWS|AEROX|CRYPTON|SZ ?RR?|YBR', AKT: 'NKD|CR4|TTR|DYNAMIC PRO', Honda: 'XRE|XR ?1[59]0L?|CB ?1[29]0R?|CB ?160F?|CBR|PCX|NAVI|X ?BLADE|AFRICA TWIN',
  Kawasaki: 'NINJA|VERSYS|KLR|VULCAN', KTM: 'DUKE', 'Royal Enfield': 'HIMALAYAN|INTERCEPTOR|CONTINENTAL GT', Benelli: 'TRK|LEONCINO', Kymco: 'AGILITY', Ducati: 'MULTISTRADA|PANIGALE',
};

/** Líneas que en la calle se escriben distinto a como se llaman en el catálogo, o que se confunden con otra. */
const PATRONES = {
  'BMW|Serie 1': 'SERIE 1|1[1-4]\\d ?[ID]', 'BMW|Serie 3': 'SERIE 3|3[1-4]\\d ?[IDE]', 'Audi|A4': 'A4(?! ALLROAD)',
  'Mercedes-Benz|Clase A': 'CLASE A|A ?(1[4-9]0|2[05]0)', 'Mercedes-Benz|Clase C': 'CLASE C|C ?(1[6-9]0|2[0-9]0|300|350)', 'Mercedes-Benz|GLA': '(CLASE )?GLA( ?\\d+)?',
  'Chery|Tiggo': '(?<!GRAND )TIGGO(?!.* [2-9]( |$)|.* PRO)', 'Chevrolet|D-Max': '(LUV )?D ?MAX', 'Chevrolet|Joy': '(ONIX )?JOY', 'Chevrolet|Spark': 'SPARK(?! (GTX?|EUV))', 'Chevrolet|Spark GT': 'SPARK GTX?', 'Chevrolet|Trailblazer': 'TRAIL ?BLAZER',
  'Citroën|C3': 'C3(?! (AIRCROSS|PICASSO))', 'Fiat|500': '500(?! ?[XL]( |$))', 'Ford|EcoSport': 'ECO ?SPORT', 'Ford|Mustang': 'MUSTANG(?! MACH)', 'Hyundai|Santa Fe': 'SANTA ?FE', 'Kia|K3': 'K3(?! CROSS)', 'Mazda|MX-5': '(MIATA )?MX ?5|MIATA',
  'MINI|Cooper': 'COOPER(?!.*(COUNTRYMAN|CLUBMAN|PACEMAN|ROADSTER|COUPE|CABRIO))', 'Nissan|Frontier': '(NP ?300 )?FRONTIER|NP ?300', 'Renault|Oroch': '(DUSTER )?OROCH', 'Renault|Stepway': '(SANDERO )?STEPWAY',
  'Subaru|WRX': '(IMPREZA )?WRX', 'Suzuki|Grand Vitara': 'GRAND VITARA( SZ)?', 'Suzuki|Swift': 'SWIFT(?! DZIRE)', 'Toyota|Corolla': 'COROLLA(?! CROSS)', 'Toyota|Land Cruiser Prado': '(LAND CRUISER )?PRADO', 'Toyota|Yaris': 'YARIS(?! CROSS)',
  'AKT|CR4 162': 'CR4 ?162', 'AKT|Dynamic Pro 125': 'DYNAMIC (PRO )?125|DYNAMIC PRO', 'AKT|NKD 125': 'NKD( ?125)?',
  'Bajaj|Avenger 220': 'AVENGER( \\w+)? ?220', 'Bajaj|Boxer CT100': '(BOXER )?CT ?100|BOXER 100', 'Bajaj|Platina 100': 'PLATIN[AO]( 100)?', 'Bajaj|Dominar 400': 'DOMINAR( UG| D)? ?400', 'Bajaj|Dominar 250': 'DOMINAR( UG| D)? ?250',
  'Bajaj|Pulsar 135': 'PULSAR( LS)? ?135', 'Bajaj|Pulsar 180': 'PULSAR( UG| GT| NEON)* ?180', 'Bajaj|Pulsar 220': 'PULSAR( F)? ?220', 'Bajaj|Pulsar N160': '(PULSAR )?N ?160', 'Bajaj|Pulsar N250': '(PULSAR )?(N ?250|250 ?N)',
  'Bajaj|Pulsar NS160': '(PULSAR )?(NS ?160|160 ?NS)', 'Bajaj|Pulsar NS200': '(PULSAR )?(NS ?200|200 ?NS)', 'Bajaj|Pulsar RS200': '(PULSAR )?(RS ?200|200 ?RS)',
  'Benelli|Leoncino 500': 'LEONCINO( 500)?(?! ?(250|800))', 'CFMoto|300NK': '(300 ?NK|NK ?300)', 'CFMoto|650MT': '(650 ?MT|MT ?650)', 'Harley-Davidson|Iron 883': 'IRON( 883)?|883 IRON',
  'Hero|Hunk 160R': 'HUNK ?160 ?R?', 'Hero|Xpulse 200': 'X ?PULSE( ?200)?(?! ?210)', 'Hero|Eco Deluxe': 'ECO ?(DELUXE)?', 'Honda|Africa Twin': '(CRF ?1[01]00L? )?AFRICA TWIN|CRF ?1[01]00L?',
  'Honda|CB125F': 'CBF? ?125 ?F?', 'Honda|CB160F': 'CBF? ?160 ?F?', 'Honda|CB190R': 'CB ?190 ?R?', 'Honda|CB300F': 'CB ?300 ?F?(?! ?R)', 'Honda|Dio 110': 'DIO( ?110)?', 'Honda|Navi 110': 'NAVI( ?110)?', 'Honda|Wave 110': 'WAVE( ?110)?', 'Honda|XBlade': 'X ?BLADE( 160)?',
  'Honda|XR150L': 'XR ?150 ?L?', 'Honda|XR190L': 'XR ?190 ?L?', 'Kawasaki|KLR 650': 'KLR( ?650)?', 'Kawasaki|Versys 300': 'VERSYS (X ?)?300', 'Kawasaki|Vulcan S': 'VULCAN S?( ?650)?', 'Kymco|Agility 125': 'AGILITY(?!.*(150|200))',
  'KTM|200 Duke': 'DUKE ?200|200 ?DUKE', 'KTM|250 Duke': 'DUKE ?250|250 ?DUKE', 'KTM|390 Duke': 'DUKE ?390|390 ?DUKE', 'KTM|790 Duke': 'DUKE ?790|790 ?DUKE', 'KTM|390 Adventure': 'ADVENTURE ?390|390 ?ADVENTURE',
  'Royal Enfield|Classic 350': '(BULLET )?CLASSIC( 350)?(?! 500)', 'Royal Enfield|Hunter 350': '(HUNTER|HNTR)( 350)?', 'Royal Enfield|Interceptor 650': 'INTERCEPTOR( 650)?', 'Royal Enfield|Meteor 350': 'METEOR( 350)?(?! ?650)', 'Royal Enfield|Himalayan': 'HIMALAYAN( 4[15][01])?',
  'Suzuki|Gixxer 150': 'GIXXER(?!.*( SF|250))( 15[05])?', 'Suzuki|Gixxer 250': 'GIXXER(?!.* SF).{0,8} ?250', 'Suzuki|Gixxer SF 250': 'GIXXER (SF.{0,8} ?250|250.{0,8} ?SF)', 'Suzuki|V-Strom 250': '(V ?STROM|DL)( SX)? ?250( SX)?', 'Suzuki|V-Strom 650': '(V ?STROM|DL)( XT)? ?650( XT)?',
  'Triumph|Bonneville T120': '(BONNEVILLE )?T ?120', 'TVS|Apache RR 310': '(APACHE )?RR ?310', 'TVS|Apache RTR 160': '(APACHE )?(RTR )?160', 'TVS|Apache RTR 200': '(APACHE )?(RTR )?200', 'TVS|NTorq 125': 'N ?TORQ( ?125)?', 'TVS|Raider 125': 'RAIDER( ?125)?', 'Vespa|Primavera 150': 'PRIMAVERA( ?150)?',
  'Yamaha|Aerox 155': 'AEROX( ?155)?', 'Yamaha|BWS 125': 'BWS(?!.*(100|50))( ?125)?', 'Yamaha|Crypton FI': 'CRYPTON( ?FI)?', 'Yamaha|FZ': 'FZ( ?[NS]| ?FI| ?V ?[234]| [234]\\.0| ?150)*(?! ?(250?|16|1|6|8|0[79]|X|R)( |$))', 'Yamaha|FZ16': 'FZ ?16', 'Yamaha|FZ 25': 'FZ( ?[NS])? ?250?',
  'Yamaha|MT-03': 'MT ?0?3', 'Yamaha|MT-07': 'MT ?0?7', 'Yamaha|MT-09': 'MT ?0?9', 'Yamaha|NMAX': 'N ?MAX( CONNECTED)?( ?155)?', 'Yamaha|SZ-RR 150': 'SZ ?(15 ?|16 ?)?RR?( ?150)?', 'Yamaha|Ténéré 700': 'TENERE( ?700)?(?! ?(250|660|1200))', 'Yamaha|XMAX 300': 'X ?MAX( ?300)?(?! ?400)',
  'Yamaha|YZF-R1': '(YZF ?)?R ?1', 'Yamaha|YZF-R3': '(YZF ?)?R ?3', 'Yamaha|YZF-R15': '(YZF ?)?R ?15',
};

/** "MT-07" → "MT ?07": acepta o no el espacio entre letras y números. */
const derivar = (nombre) => normalizar(nombre).replace(/(?<=[A-Z])(?=\d)|(?<=\d)(?=[A-Z])/g, ' ').split(' ').map((p) => p.replace('.', '\\.')).join(' ?');
const entero = (patron, extra = '') => new RegExp(`(?<![A-Z0-9.])${extra}(?:${patron})(?![A-Z0-9]|\\.\\d)`);

/**
 * Prepara la búsqueda de una lista de líneas `{ marca, linea, tipo }`. Se hace una sola vez.
 * Una línea que es solo un número (Mazda 3, Peugeot 208) se acepta únicamente pegada a la marca.
 */
export function prepararLineas(lineas) {
  const marcas = new Map();
  for (const { marca, linea, tipo } of lineas) {
    const m = marcas.get(marca) ?? marcas.set(marca, { marca, re: entero(OTRAS_MARCAS[marca] ?? derivar(marca)), lineas: [] }).get(marca);
    const patron = PATRONES[`${marca}|${linea}`] ?? derivar(linea);
    const soloNumero = /^\d+$/.test(normalizar(linea));
    m.lineas.push({ linea, tipo, re: soloNumero ? new RegExp(`(?<![A-Z0-9])(?:${OTRAS_MARCAS[marca] ?? derivar(marca)}) ?(?:LINEA )?${patron}(?![A-Z0-9]|\\.\\d)`) : entero(patron) });
  }
  return { marcas: [...marcas.values()], porLinea: Object.entries(MARCA_POR_LINEA).map(([marca, p]) => ({ marca, re: entero(p) })) };
}

/** Marca y línea de un texto. Gana la coincidencia más larga ("Corolla Cross" sobre "Corolla"); si empatan dos, no adivina. */
export function reconocerLinea(texto, { marcas, porLinea }, tipo = null) {
  const t = normalizar(texto);
  let candidatas = marcas.filter((m) => m.re.test(t));
  if (!candidatas.length && tipo !== 'carros') {
    const nombres = new Set(porLinea.filter((m) => m.re.test(t)).map((m) => m.marca));
    candidatas = marcas.filter((m) => nombres.has(m.marca));
  }
  let mejores = [];
  for (const m of candidatas) {
    for (const l of m.lineas) {
      if (tipo && l.tipo !== tipo) continue;
      const largo = t.match(l.re)?.[0].length ?? 0;
      if (!largo || largo < (mejores[0]?.largo ?? 0)) continue;
      const fila = { marca: m.marca, linea: l.linea, tipo: l.tipo, largo };
      mejores = largo === mejores[0]?.largo ? [...mejores, fila] : [fila];
    }
  }
  if (mejores.length === 1) return { marca: mejores[0].marca, linea: mejores[0].linea, tipo: mejores[0].tipo };
  const unica = new Set(candidatas.map((m) => m.marca));
  return unica.size === 1 ? { marca: [...unica][0], linea: null, tipo } : null;
}

const aNumero = (s) => Number(s.replace(/[^\d]/g, ''));

/** Precio en pesos: "$ 45.000.000", "45 millones" o "45,5 M". Si hay varios, el mayor (los otros suelen ser la cuota). */
function leerPrecio(texto) {
  const pesos = [...texto.matchAll(/(?<![\d.,])\$?\s*(\d{1,3}(?:[.,']\d{3}){2,3})(?![\d.,]*\d)|(?<!\d)\$\s*(\d{7,10})(?!\d)/g)].map((m) => aNumero(m[1] ?? m[2]));
  const millones = [...texto.matchAll(/(?<![\d.,])(\d{1,4}(?:[.,]\d{1,3})?)\s*(?:millones|millón|millon|palos|M\b(?!\w))/gi)].map((m) => Math.round(Number(m[1].replace(',', '.')) * 1e6));
  const validos = [...pesos, ...millones].filter((n) => n >= 1e6 && n <= 2e9);
  return validos.length ? Math.max(...validos) : null;
}

function leerKm(texto) {
  const m = texto.match(/(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+|\d{1,6})\s*(mil)?\s*(?:kms?\b|kil[oó]metros)/i);
  if (!m) return null;
  const n = aNumero(m[1]) * (m[2] ? 1000 : 1);
  return n <= 999999 ? n : null;
}

/** Año modelo: el que sigue a "modelo" o "año"; si no, el único año creíble del texto. "Peugeot 2008" no cuenta como año. */
function leerAnio(texto, anioActual) {
  const creible = (n) => n >= 1980 && n <= anioActual + 1;
  const dicho = texto.match(/(?:modelo|mod\.?|a[ñn]o)\s*:?\s*((?:19|20)\d\d)\b/i);
  if (dicho && creible(Number(dicho[1]))) return Number(dicho[1]);
  const sin = texto.replace(/peugeot\s*[-_]?\s*2008/gi, ' ');
  const anios = [...new Set([...sin.matchAll(/(?<![\d.,$])((?:19|20)\d\d)(?![\d]|[.,]\d)/g)].map((m) => Number(m[1])).filter(creible))];
  return anios.length === 1 ? anios[0] : null;
}

/** Todo lo que se puede sacar de un anuncio pegado. Lo que no se reconoce queda en null: no se adivina. */
export function leerAnuncio(texto, preparadas, { anioActual, tipo = null }) {
  // De un enlace solo sirve el nombre del final: el número del aviso no es ni precio ni kilometraje.
  const limpio = String(texto ?? '').replace(/https?:\/\/\S+/g, (u) => ` ${decodeURIComponent(u.replace(/%(?![0-9a-f]{2})/gi, '')).replace(/^https?:\/\/[^/]+/, '').replace(/MCO-?\d+/gi, ' ').replace(/[-_/?#=&]/g, ' ')} `);
  const encontrada = reconocerLinea(limpio, preparadas) ?? (tipo ? reconocerLinea(limpio, preparadas, tipo) : null);
  return { marca: encontrada?.marca ?? null, linea: encontrada?.linea ?? null, tipo: encontrada?.linea ? encontrada.tipo : null, anio: leerAnio(limpio, anioActual), km: leerKm(limpio), precio: leerPrecio(limpio) };
}
