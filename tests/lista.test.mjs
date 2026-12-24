import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { construirTextoRevision, leerEnlace, puntosDe, resumirRevision } from '../js/lista.js';

const datos = JSON.parse(readFileSync(new URL('../data/revision.json', import.meta.url), 'utf8'));

test('las dos listas tienen textos, identificadores únicos y puntos clave', () => {
  for (const modo of ['carros', 'motos']) {
    const puntos = puntosDe(datos[modo]);
    assert.equal(new Set(puntos.map((p) => p.id)).size, puntos.length, modo);
    assert.ok(puntos.every((p) => p.texto.length > 10));
    assert.ok(puntos.some((p) => p.grave));
  }
});
test('el resumen separa fallas graves de negociables e ignora lo desconocido', () => {
  const r = resumirRevision(datos.carros, { runt: 'falla', llantas: 'falla', frio: 'bien', inventado: 'falla', caja: 'otra' });
  assert.deepEqual([r.revisados, r.graves.map((p) => p.id), r.leves.map((p) => p.id)], [3, ['runt'], ['llantas']]);
});
test('el texto para compartir lleva nombre, fallas y notas', () => {
  const t = construirTextoRevision({ nombre: 'Moto X', grupos: datos.motos, respuestas: { chasis: 'falla' }, notas: 'Volver el lunes' });
  assert.match(t, /Moto X/); assert.match(t, /FALLAS GRAVES/); assert.match(t, /Volver el lunes/);
  assert.match(construirTextoRevision({ nombre: '', grupos: datos.motos, respuestas: { frio: 'bien' }, notas: '' }), /Sin fallas en lo revisado/);
});
test('el enlace carga modo y nombre, y resiste basura', () => {
  assert.deepEqual(leerEnlace('#modo=motos&v=Honda+XRE+2020'), { modo: 'motos', nombre: 'Honda XRE 2020' });
  assert.deepEqual(leerEnlace(''), { modo: null, nombre: '' });
  assert.equal(leerEnlace(`#v=${'x'.repeat(500)}&modo=avion`).nombre.length, 80);
});
