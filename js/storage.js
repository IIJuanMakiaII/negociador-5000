// Historial en localStorage. Si el navegador lo bloquea, la app sigue con una copia en memoria.

const CLAVE = 'negociador5000.historial';
let memoria = [];
let persistente = true;

const esValida = (e) => e && typeof e === 'object' && ['carros', 'motos'].includes(e.modo) &&
  typeof e.nombre === 'string' && Number.isFinite(e.fecha) && e.entrada && typeof e.entrada === 'object' &&
  e.entrada.papeles && typeof e.entrada.papeles === 'object';

export function leerHistorial() {
  try {
    const datos = JSON.parse(window.localStorage.getItem(CLAVE) ?? '[]');
    persistente = true;
    return Array.isArray(datos) ? datos.filter(esValida) : [];
  } catch (e) {
    if (e instanceof SyntaxError) return [];
    persistente = false;
    return memoria;
  }
}

function escribir(lista) {
  memoria = lista;
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(lista));
    persistente = true;
  } catch {
    persistente = false;
  }
}

export const huella = (e) => JSON.stringify([e.modo, e.entrada]);

/** Agrega al inicio. Repetir el mismo análisis lo sube de lugar en vez de duplicarlo. */
export function agregarAlHistorial(nueva, maximo) {
  const otras = leerHistorial().filter((e) => huella(e) !== huella(nueva));
  escribir([nueva, ...otras].slice(0, maximo));
}

export function borrarHistorial() {
  memoria = [];
  try { window.localStorage.removeItem(CLAVE); } catch { persistente = false; }
}

export const historialPersistente = () => persistente;
