// Siluetas vectoriales propias: respaldo para las líneas que no tienen foto.
// Todo el SVG sale de textos fijos de este archivo (nunca de datos del usuario), así que es seguro
// insertarlo con innerHTML. No usa imágenes externas: funciona sin conexión y sin derechos de autor.

const TIPOS_MOTO = new Set(['scooter', 'urbana', 'naked', 'deportiva', 'doble propósito', 'trabajo', 'crucero']);
export const esMoto = (tipo) => TIPOS_MOTO.has(tipo);

const RUEDA = (x, y, r) => `
  <g transform="translate(${x} ${y})">
    <circle r="${r + 3}" fill="#050a14"/>
    <circle r="${r}" fill="#0b1220" stroke="var(--texto)" stroke-opacity=".55" stroke-width="2"/>
    <circle r="${r * 0.62}" fill="none" stroke="var(--acento)" stroke-width="1.6"/>
    <circle r="${r * 0.2}" fill="var(--acento)"/>
    <path d="M0 ${-r * 0.62}V${r * 0.62}M${-r * 0.62} 0H${r * 0.62}" stroke="var(--acento)" stroke-width="1" opacity=".7"/>
  </g>`;

/* ---------- Carros (en el dibujo miran a la izquierda; se voltean al final) ---------- */

const CARROCERIAS = {
  'sedán': {
    cuerpo: 'M10 60 L12 50 Q13 45 20 44 L54 39 L72 23 Q75 20 80 20 L122 20 Q127 20 131 24 L147 38 L180 43 Q190 45 191 52 L192 60 Z',
    vidrios: 'M60 38 L75 25 L96 25 L96 38 Z M101 25 L121 25 L134 38 L101 38 Z',
  },
  hatchback: {
    cuerpo: 'M10 60 L12 51 Q13 46 20 45 L52 40 L70 24 Q73 21 78 21 L128 21 Q135 21 139 25 L160 44 Q170 46 182 48 Q191 50 192 56 L192 60 Z',
    vidrios: 'M60 39 L74 25 L95 25 L95 39 Z M100 25 L128 25 L148 39 L100 39 Z',
  },
  SUV: {
    cuerpo: 'M10 60 L11 46 Q12 41 19 40 L50 37 L64 18 Q67 15 72 15 L150 15 Q156 15 159 19 L170 38 L182 40 Q191 42 192 50 L192 60 Z',
    vidrios: 'M56 36 L68 20 L94 20 L94 36 Z M99 20 L128 20 L128 36 L99 36 Z M133 20 L150 20 L160 36 L133 36 Z',
  },
  campero: {
    cuerpo: 'M10 60 L11 46 Q12 41 19 40 L56 38 L60 18 Q61 15 66 15 L156 15 Q161 15 162 19 L166 40 L182 41 Q191 42 192 50 L192 60 Z',
    vidrios: 'M64 36 L66 20 L96 20 L96 36 Z M101 20 L130 20 L130 36 L101 36 Z M135 20 L156 20 L158 36 L135 36 Z',
    extra: '<circle cx="186" cy="40" r="9" fill="#0b1220" stroke="var(--texto)" stroke-opacity=".5" stroke-width="2"/>',
  },
  van: {
    cuerpo: 'M10 60 L11 48 Q12 43 19 41 L42 35 L62 15 Q65 12 70 12 L176 12 Q183 12 185 18 L191 46 Q192 50 192 54 L192 60 Z',
    vidrios: 'M50 35 L67 18 L92 18 L92 35 Z M97 18 L132 18 L132 35 L97 35 Z M137 18 L174 18 L179 35 L137 35 Z',
  },
  pickup: {
    cuerpo: 'M10 60 L11 47 Q12 42 19 41 L52 37 L66 21 Q69 18 74 18 L108 18 Q112 18 114 22 L118 40 L192 40 L192 60 Z',
    vidrios: 'M60 36 L70 22 L92 22 L92 36 Z M97 22 L108 22 L112 36 L97 36 Z',
    extra: '<path d="M120 40 V34 H192 V40" fill="none" stroke="var(--acento)" stroke-width="2"/>',
  },
};

function carro(tipo) {
  const c = CARROCERIAS[tipo] ?? CARROCERIAS['sedán'];
  return `<g transform="translate(200 0) scale(-1 1)">
    <ellipse cx="100" cy="76" rx="92" ry="4" fill="#000" opacity=".35"/>
    <path d="${c.cuerpo}" fill="url(#g-cuerpo)" stroke="var(--acento)" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="${c.vidrios}" fill="#0a1830" fill-opacity=".92" stroke="var(--acento)" stroke-opacity=".6" stroke-width="1"/>
    ${c.extra ?? ''}
    <path d="M98 40 V58 M14 56 H190" stroke="var(--acento)" stroke-opacity=".5" stroke-width="1"/>
    <rect x="11" y="48" width="10" height="4" rx="1.5" fill="#ffe08a"/>
    <rect x="186" y="47" width="6" height="5" rx="1.5" fill="#ff5468"/>
    ${RUEDA(50, 61, 15)}${RUEDA(150, 61, 15)}
  </g>`;
}

/* ---------- Motos (miran a la derecha) ---------- */

function moto(tipo) {
  const scooter = tipo === 'scooter';
  const alta = tipo === 'doble propósito';
  const r = scooter ? 13 : alta ? 21 : 19;
  const cy = scooter ? 78 : 92 - r - 1;
  const trazo = 'fill="none" stroke="var(--acento)" stroke-linecap="round" stroke-linejoin="round"';
  const oscuro = 'fill="#0a1830" stroke="var(--acento)" stroke-opacity=".7" stroke-width="1.2"';
  const fx = 156, rx = 44;
  const horquilla = `<path d="M${fx} ${cy} L${fx - 14} ${cy - (alta ? 42 : 36)}" ${trazo} stroke-width="4"/>
    <path d="M${fx - 14} ${cy - (alta ? 42 : 36)} L${fx - 24} ${cy - (alta ? 48 : 42)} L${fx - 32} ${cy - (alta ? 47 : 41)}" ${trazo} stroke-width="3"/>`;
  const faro = `<ellipse cx="${fx - 9}" cy="${cy - (alta ? 36 : 30)}" rx="6" ry="5" fill="#ffe08a"/>`;
  let cuerpo;
  if (scooter) {
    cuerpo = `<path d="M${rx + 6} ${cy - 4} L${rx + 38} ${cy - 30} L${rx + 62} ${cy - 30} L${rx + 64} ${cy - 18} L${fx - 36} ${cy - 18} L${fx - 28} ${cy - 44} L${fx - 18} ${cy - 44} L${fx - 20} ${cy - 18} L${fx - 10} ${cy - 6} Z"
        fill="url(#g-cuerpo)" stroke="var(--acento)" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M${rx + 30} ${cy - 32} Q${rx + 52} ${cy - 40} ${rx + 74} ${cy - 32} L${rx + 72} ${cy - 27} L${rx + 30} ${cy - 27} Z" ${oscuro}/>`;
  } else {
    const deportiva = tipo === 'deportiva';
    const motor = `<path d="M82 ${cy - 22} L110 ${cy - 22} L116 ${cy} L84 ${cy + 3} Z" ${oscuro}/>
      <path d="M90 ${cy - 22} V${cy + 2} M98 ${cy - 22} V${cy + 2} M106 ${cy - 22} V${cy}" stroke="var(--acento)" stroke-opacity=".5" stroke-width="1"/>`;
    const tanque = deportiva
      ? `<path d="M${fx - 14} ${cy - 34} Q${fx - 42} ${cy - 46} ${fx - 62} ${cy - 30} L${fx - 70} ${cy - 8} L${fx - 36} ${cy - 2} L${fx - 18} ${cy - 12} Z" fill="url(#g-cuerpo)" stroke="var(--acento)" stroke-width="1.6" stroke-linejoin="round"/>
         <path d="M${fx - 60} ${cy - 34} Q${fx - 76} ${cy - 38} ${fx - 92} ${cy - 30} L${fx - 96} ${cy - 24} L${fx - 64} ${cy - 24} Z" fill="url(#g-cuerpo)" stroke="var(--acento)" stroke-width="1.2"/>`
      : `<path d="M${fx - 60} ${cy - 30} Q${fx - 46} ${cy - 42} ${fx - 24} ${cy - 38} L${fx - 24} ${cy - 30} Q${fx - 46} ${cy - 26} ${fx - 58} ${cy - 24} Z" fill="url(#g-cuerpo)" stroke="var(--acento)" stroke-width="1.6" stroke-linejoin="round"/>`;
    const asiento = `<path d="M${rx + 8} ${cy - 26} Q${rx + 34} ${cy - 34} ${fx - 64} ${cy - 28} L${fx - 64} ${cy - 23} L${rx + 10} ${cy - 20} Z" fill="#0b1220" stroke="var(--texto)" stroke-opacity=".5" stroke-width="1.2"/>`;
    const parrilla = tipo === 'trabajo'
      ? `<path d="M${rx - 6} ${cy - 32} H${rx + 26} M${rx + 2} ${cy - 32} V${cy - 18} M${rx + 22} ${cy - 32} V${cy - 22}" ${trazo} stroke-width="2.5"/>
         <rect x="${rx - 8}" y="${cy - 46}" width="32" height="14" rx="2" fill="url(#g-cuerpo)" stroke="var(--acento)" stroke-width="1.4"/>` : '';
    const guardabarro = alta
      ? `<path d="M${fx - 6} ${cy - 30} Q${fx + 8} ${cy - 34} ${fx + 20} ${cy - 24}" ${trazo} stroke-width="3"/>` : '';
    cuerpo = `${motor}${tanque}${asiento}${parrilla}${guardabarro}
      <path d="M${rx} ${cy} L88 ${cy - 6}" ${trazo} stroke-width="4"/>
      <path d="M88 ${cy - 6} L${rx + 10} ${cy - 20}" ${trazo} stroke-width="2.4" opacity=".7"/>
      <path d="M86 ${cy + 4} L${rx + 8} ${cy + 4} L${rx + 2} ${cy - 2}" ${trazo} stroke-width="3" opacity=".8"/>`;
  }
  return `<ellipse cx="100" cy="93" rx="92" ry="3.5" fill="#000" opacity=".35"/>
    ${cuerpo}${horquilla}${faro}
    <rect x="${rx - 8}" y="${cy - (scooter ? 32 : 26)}" width="6" height="4" rx="1.5" fill="#ff5468"/>
    ${RUEDA(rx, cy, r)}${RUEDA(fx, cy, r)}`;
}

/* ---------- API ---------- */

function crear(html) {
  const caja = document.createElement('span');
  caja.innerHTML = html;
  return caja.firstElementChild;
}

/** Silueta lista para insertar. `tipo` es el campo "tipo" de la referencia; `modo` solo se usa si falta. */
export function silueta(tipo, modo = 'carros', clase = 'silueta') {
  const m = tipo ? esMoto(tipo) : modo === 'motos';
  const dibujo = m ? moto(tipo) : carro(tipo);
  return crear(`<svg class="${clase}" viewBox="0 0 200 ${m ? 100 : 80}" role="presentation" focusable="false" aria-hidden="true">${dibujo}</svg>`);
}
