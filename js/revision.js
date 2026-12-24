// Página de la lista de revisión. Lo marcado se guarda solo en este navegador.

import { construirTextoRevision, leerEnlace, resumirRevision } from './lista.js';

const $ = (id) => document.getElementById(id);
const CLAVE = 'negociador5000.revision';
const vacia = () => ({ nombre: '', respuestas: {}, notas: '' });

function leer() {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE)) ?? {};
    const sana = (x) => ({ ...vacia(), ...(x && typeof x === 'object' ? x : {}), respuestas: x?.respuestas && typeof x.respuestas === 'object' ? x.respuestas : {} });
    return { modo: d.modo === 'motos' ? 'motos' : 'carros', carros: sana(d.carros), motos: sana(d.motos) };
  } catch { return { modo: 'carros', carros: vacia(), motos: vacia() }; }
}

let datos;
let estado;
const ficha = () => estado[estado.modo];

function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(estado)); $('sin-guardar').hidden = true; } catch { $('sin-guardar').hidden = false; }
}

function nodo(etiqueta, props = {}, ...hijos) {
  const n = Object.assign(document.createElement(etiqueta), props);
  n.append(...hijos);
  return n;
}

function pintarPunto(p) {
  const fila = nodo('fieldset', { className: 'punto' }, nodo('legend', {}, p.texto, ...(p.grave ? [' ', nodo('span', { className: 'punto__grave' }, 'Clave')] : [])));
  const opciones = nodo('div', { className: 'punto__opciones' });
  for (const [valor, texto] of [['bien', 'Bien'], ['falla', 'Falla']]) {
    const radio = nodo('input', { type: 'checkbox', value: valor, checked: ficha().respuestas[p.id] === valor });
    // Dos casillas en vez de radios: tocar la marcada la vuelve a dejar en blanco.
    radio.addEventListener('change', () => {
      for (const otra of opciones.querySelectorAll('input')) if (otra !== radio) otra.checked = false;
      if (radio.checked) ficha().respuestas[p.id] = valor; else delete ficha().respuestas[p.id];
      guardar();
      pintarResumen();
    });
    opciones.append(nodo('label', { className: `punto__${valor}` }, radio, nodo('span', {}, texto)));
  }
  fila.append(opciones);
  return fila;
}

function pintarResumen() {
  const r = resumirRevision(datos[estado.modo], ficha().respuestas);
  $('avance').max = r.total;
  $('avance').value = r.revisados;
  $('conteo').textContent = `${r.revisados} de ${r.total} revisados`;
  const fallas = r.graves.length + r.leves.length;
  $('conclusion').dataset.tono = r.graves.length ? 'mal' : '';
  $('conclusion').textContent = r.graves.length ? `${r.graves.length === 1 ? 'Falló un punto clave' : `Fallaron ${r.graves.length} puntos clave`}. No lo compres hasta que un taller o la oficina de tránsito lo aclare.`
    : fallas ? `${fallas === 1 ? 'Una falla' : `${fallas} fallas`} para negociar. Cotiza el arreglo y descuéntalo del precio.`
      : r.revisados === r.total ? 'Todo bien en la lista. Falta el peritaje.' : '';
  $('compartir').href = `https://wa.me/?text=${encodeURIComponent(construirTextoRevision({ ...ficha(), grupos: datos[estado.modo] }))}`;
}

function pintar() {
  document.documentElement.dataset.modo = estado.modo;
  document.querySelector(`[name="modo"][value="${estado.modo}"]`).checked = true;
  $('nombre').value = ficha().nombre;
  $('notas').value = ficha().notas;
  $('grupos').replaceChildren(...datos[estado.modo].map((g) => nodo('section', { className: 'grupo' }, nodo('h2', {}, g.titulo), ...g.puntos.map(pintarPunto))));
  pintarResumen();
}

async function iniciar() {
  estado = leer();
  try {
    const r = await fetch('data/revision.json');
    if (!r.ok) throw new Error(r.status);
    datos = await r.json();
  } catch {
    $('conclusion').textContent = 'No se pudo cargar la lista. Revisa la conexión y recarga la página.';
    return;
  }
  const enlace = leerEnlace(location.hash);
  if (enlace.modo) estado.modo = enlace.modo;
  // Llegar con otro vehículo empieza una lista en blanco: lo marcado era del anterior.
  if (enlace.nombre && enlace.nombre !== ficha().nombre) estado[estado.modo] = { ...vacia(), nombre: enlace.nombre };
  if (location.hash) { guardar(); history.replaceState(null, '', location.pathname); }
  pintar();
  for (const campo of ['nombre', 'notas']) $(campo).addEventListener('input', () => { ficha()[campo] = $(campo).value; guardar(); pintarResumen(); });
  $('interruptor').addEventListener('change', (e) => { estado.modo = e.target.value; guardar(); pintar(); });
  $('imprimir').addEventListener('click', () => window.print());
  let confirmar;
  $('borrar').addEventListener('click', () => {
    if (!confirmar) {
      $('borrar').textContent = 'Toca otra vez para borrar';
      confirmar = setTimeout(() => { confirmar = null; $('borrar').textContent = 'Empezar de nuevo'; }, 4000);
      return;
    }
    clearTimeout(confirmar);
    confirmar = null;
    $('borrar').textContent = 'Empezar de nuevo';
    estado[estado.modo] = vacia();
    guardar();
    pintar();
  });
}

iniciar();
