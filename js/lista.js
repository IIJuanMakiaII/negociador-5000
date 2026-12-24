// Lógica de la lista de revisión. Funciones puras: la página está en revision.js.

export const puntosDe = (grupos) => grupos.flatMap((g) => g.puntos);

/** Cuenta respuestas { id: 'bien' | 'falla' } y separa las fallas graves de las negociables. */
export function resumirRevision(grupos, respuestas) {
  const puntos = puntosDe(grupos);
  const fallas = puntos.filter((p) => respuestas[p.id] === 'falla');
  return {
    total: puntos.length,
    revisados: puntos.filter((p) => ['bien', 'falla'].includes(respuestas[p.id])).length,
    graves: fallas.filter((p) => p.grave),
    leves: fallas.filter((p) => !p.grave),
  };
}

export function construirTextoRevision({ nombre, grupos, respuestas, notas }) {
  const r = resumirRevision(grupos, respuestas);
  const lista = (titulo, puntos) => (puntos.length ? [`${titulo}:`, ...puntos.map((p) => `- ${p.texto}`)] : []);
  return [
    `REVISIÓN: ${nombre || 'vehículo sin nombre'}`,
    `${r.revisados} de ${r.total} puntos revisados.`,
    ...lista('FALLAS GRAVES', r.graves), ...lista('Fallas para negociar', r.leves),
    ...(r.revisados && !r.graves.length && !r.leves.length ? ['Sin fallas en lo revisado.'] : []),
    ...(notas ? [`Notas: ${notas}`] : []),
    'Esta lista no reemplaza un peritaje.',
  ].join('\n');
}

/** Lee "#modo=motos&v=Honda XRE 2020". Lo que no se entiende se ignora. */
export function leerEnlace(hash) {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  return { modo: q.get('modo') === 'motos' ? 'motos' : q.get('modo') === 'carros' ? 'carros' : null, nombre: (q.get('v') ?? '').slice(0, 80) };
}
