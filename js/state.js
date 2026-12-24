// Estado global. Cada modo conserva su propia ficha y su propio resultado.

const porModo = () => ({
  carros: { ficha: null, analisis: null, desactualizado: false },
  motos: { ficha: null, analisis: null, desactualizado: false },
});

export const estado = {
  modo: 'carros',
  anioActual: null,
  datos: null,
  porModo: porModo(),
  postura: null,
  // Uso real que escribe la persona: sirve para el costo a 3 años y para el comparador.
  uso: { kmAnual: null, rendimiento: {} },
  // Huellas de las dos ofertas elegidas a mano; null = las dos últimas del historial.
  comparar: null,
  girando: false,
};

export const actual = () => estado.porModo[estado.modo];
export const referencias = () => estado.datos.referencias[estado.modo];
export const entusiastas = () => estado.datos.entusiastas[estado.modo];
export const parametro = (clave) => estado.datos.config[clave].valor;
export const buscarReferencia = (id, modo = estado.modo) => estado.datos.referencias[modo].find((r) => r.id === id);
