# El Negociador 5000 — Colombia

Analizador de ofertas de **carros y motos usados** para el mercado colombiano. Le das el vehículo, el kilometraje, los papeles y el precio que te piden, y te devuelve:

- el valor de referencia ajustado por kilometraje,
- un veredicto del precio,
- un rango para negociar (apertura, objetivo y techo),
- el costo total estimado de adquisición y las banderas rojas de papeles.

También trae una calculadora de cuánto vehículo puedes pagar, una escalera y una ruleta de vehículos para entusiastas, y un historial que se guarda solo en tu navegador.

Es una página estática: HTML, CSS y JavaScript sin frameworks, sin paso de build y sin dependencias.

> **Los precios incluidos son de ejemplo.** Son cifras inventadas con una depreciación coherente, no valores de Fasecolda ni del mercado. La app lo avisa hasta que los reemplaces.

## Cómo correrlo

Necesitas Node 20 o superior para las pruebas y Python 3 para el servidor local. No hay que instalar nada más.

```bash
npm run dev
```

Abre <http://localhost:8123>. También sirve cualquier otro servidor estático, como `npx serve`. Abrir `index.html` con doble clic **no funciona**, porque los navegadores bloquean los módulos y los JSON fuera de un servidor.

```bash
npm test
```

```bash
npm run validate
```

## Cómo actualizar los precios

Los precios viven en `data/carros.json` y `data/motos.json`. No tienes que editarlos a mano: llenas una plantilla en Excel y un script la convierte.

1. **Consulta la [Guía de Valores de Fasecolda](https://www.fasecolda.com/)** y ubica marca, línea, versión y año modelo. Revisa sus condiciones de uso antes de publicar sus datos.
2. **Abre la plantilla** `data-templates/plantilla_carros.csv` o `plantilla_motos.csv` en Excel.
3. **Llena una fila por versión.** Hay una columna por año modelo; agrega o quita años si lo necesitas y deja vacía la celda de un año sin dato.

   | Columna | Qué va |
   |---|---|
   | `id` | Identificador único. Si la dejas vacía, se genera con marca, línea y versión |
   | `tipo` | Carros: `sedán`, `hatchback`, `SUV`, `campero`, `pickup`. Motos: `scooter`, `urbana`, `deportiva`, `naked`, `doble propósito`, `trabajo` |
   | `cilindraje_cc` | Centímetros cúbicos, por ejemplo `1998` |
   | `combustible` | `gasolina`, `diésel`, `híbrido`, `eléctrico` o `gas` |
   | `2018`, `2019`… | Valor en pesos: sirven `45500000`, `45.500.000` y `45.500.000,00` |
   | `fuente` | De dónde salió, por ejemplo `Guía Fasecolda, enero de 2027` |
   | `es_ejemplo` | `no` cuando el valor sea real |

4. **Guarda como CSV.** Sirve con `;` o con `,`, con o sin BOM, en UTF-8 o en la codificación de Windows.
5. **Convierte:**

   ```bash
   npm run csv:carros
   ```

   ```bash
   npm run csv:motos
   ```

   Para usar otro archivo: `npm run csv:carros -- ruta/mi-archivo.csv`. Si tu tabla está en **miles de pesos**, agrega `--factor=1000`: `npm run csv:carros -- ruta/mi-archivo.csv --factor=1000`.
6. **Valida** con `npm run validate` y recarga la página.

El CSV **reemplaza todo** el JSON de ese modo: incluye todas las referencias que quieras conservar. Si hay un error, el script dice la fila y no escribe nada. Tampoco escribe si vas a borrar un vehículo que usa la escalera de entusiastas, o si su nuevo precio supera el escalón. En ese caso ajusta el CSV, o agrega `--forzar` y después corrige `data/enthusiast_carros.json` o `data/enthusiast_motos.json`.

El aviso amarillo desaparece en cada modo cuando ninguna de sus referencias tiene `es_ejemplo: true`.

## Cómo editar los parámetros

Tasas, costos, umbrales y límites están en `data/config.json`. Cada uno tiene esta forma:

```json
"ea_credito_carro": {
  "valor": 0.2073,
  "unidad": "tasa efectiva anual (0.2073 = 20,73 %)",
  "descripcion": "Tasa de referencia para crédito de carro",
  "verificado": false,
  "vigencia": 2026,
  "fuente": "..."
}
```

- Cambia `valor` y corre `npm run validate`. Los porcentajes van como fracción: 20 % es `0.20`.
- Pon `verificado: true` solo si lo confirmaste, y escribe la `fuente`. La interfaz muestra "verificado" o "estimado" según ese campo.
- `vigencia` es el último año para el que sirve el dato. Cuando pasa, la app muestra un aviso con los parámetros por actualizar.

### Qué actualizar en enero de 2027

A partir del 1 de enero la app mostrará el aviso de parámetros vencidos. Hay que revisar:

- `smmlv_cop`: el decreto del salario mínimo de 2027.
- `costo_soat`: las tarifas máximas que publica la Superintendencia Financiera.
- `costo_revision`, `ea_credito_carro`, `ea_credito_moto` y `ciudades` (pico y placa).

El impuesto vehicular ya incluye los rangos de 2027 y cambia solo.

### De dónde salen los datos verificados

Consultados el 22 de diciembre de 2026.

| Parámetro | Fuente |
|---|---|
| Salario mínimo 2026: $1.750.905 | [Decreto 0159 de 2026](https://dapre.presidencia.gov.co/normativa/normativa/DECRETO%20No.%200159%20DEL%2019%20DE%20FEBRERO%20DE%202026.pdf) |
| SOAT 2026 | [Tabla publicada por Fasecolda](https://www.fasecolda.com/wp-content/uploads/Tarifas-SOAT-2026-referencia.pdf) y [tabla de Previsora](https://www.previsora.gov.co/documents/d/guest/tarifas-soat-2026-secciones-ajust) |
| Impuesto vehicular 2027 | [Decreto 1957 de 2026](https://dapre.presidencia.gov.co/normativa/normativa/DECRETO%20No.%201957%20DEL%2018%20DE%20DICIEMBRE%20DE%202026.pdf) |
| Impuesto vehicular 2026 | Decreto 1457 de 2025, [según el INCP](https://incp.org.co/agendatributariaincp/noticias/2026/01/rangos-de-avaluo-comercial-del-impuesto-de-vehiculos-2026/) |

El rango de la revisión técnico-mecánica viene de [Bloomberg Línea](https://www.bloomberglinea.com/latinoamerica/colombia/precios-de-la-tecnomecanica-2026-para-carros-y-motos-asi-quedaron-las-tarifas-en-colombia/); la app usa el punto medio, así que queda como estimado. Todo lo demás son supuestos del proyecto o datos sin confirmar.

## Cómo publicarlo

Primero sube el proyecto a un repositorio de GitHub.

**Vercel:** entra a [vercel.com/new](https://vercel.com/new), importa el repositorio, elige *Other* como framework, deja vacíos el comando de build y la carpeta de salida, y despliega.

**GitHub Pages:** en el repositorio abre *Settings → Pages*, elige *Deploy from a branch*, la rama `main` y la carpeta `/ (root)`. Las rutas son relativas, así que funciona en `usuario.github.io/repositorio/`.

## Cómo está organizado

```
index.html          Estructura de la página
css/                tokens (colores, tipografías), base (distribución), components
js/calc.js          Toda la matemática, en funciones puras
js/data.js          Carga y validación de los JSON
js/ui.js            Pinta los paneles
js/main.js          Arranque y eventos
js/state.js         Estado de cada modo
js/format.js        Formato de pesos, km, porcentajes y textos del resumen
js/storage.js       Historial en localStorage
data/               Precios, parámetros y vehículos de entusiasta
data-templates/     Plantillas para Excel
scripts/            Conversor de CSV y validador
tests/              Pruebas con node:test
```

## Decisiones y supuestos

**Cálculo**

- **Bordes del veredicto.** Cada corte pertenece a la franja de arriba: 0,80 exacto es "buena oferta", 0,92 es "precio justo" y 1,05 es "algo alto". El último es la excepción: 1,15 sigue siendo "algo alto", porque "muy alto" es *más de* 1,15.
- **Rango con descuentos grandes.** Si los papeles pendientes bajan el techo por debajo del objetivo, el objetivo baja hasta el techo y la apertura baja en la misma proporción. Así siempre queda margen para negociar.
- **Interpolación.** Es lineal y solo entre años con dato a ambos lados. Los datos de ejemplo tienen huecos a propósito para verla: Toyota Corolla 2016 y 2018, y Suzuki Gixxer 2017.
- **Kilometraje.** El ajuste por cada 1.000 km es distinto para carros y motos. Los valores son supuestos, no estadísticas.
- **Impuestos atrasados.** Se descuenta un solo año. El avalúo oficial es el del Ministerio de Transporte; la app usa el valor de guía como aproximación. Bogotá y otros territorios pueden cobrar tarifas distintas.
- **Motos hasta 125 cc.** No pagan impuesto vehicular, así que su costo pendiente es 0.
- **Revisión técnico-mecánica.** Si el vehículo es tan nuevo que aún no la necesita (5 años en carros, 2 en motos), marcar "No" no descuenta nada. Se calcula con el año modelo porque la app no pide la fecha de matrícula.
- **SOAT.** Las SUV, camperos y pickups usan la tarifa de "camperos y camionetas"; sedanes y hatchbacks, la de "autos familiares". Una pickup matriculada como carga paga otra tarifa.
- **Traspaso.** Se pregunta si el vendedor puede hacerlo. Un "No" es bandera roja, igual que prenda, embargo y multas.
- **Color.** Está en la ficha y su ajuste es 0 por defecto.

**Interfaz**

- **Papeles por defecto.** SOAT, revisión e impuestos empiezan en "Sí"; traspaso, multas y prenda en "No sé", que muestra qué verificar.
- **Pie de página.** Mientras los datos sean de ejemplo no dice que provienen de Fasecolda, porque no sería cierto. Con datos reales muestra el texto completo.
- **Entusiastas.** La escalera muestra la primera opción de cada escalón y la ruleta sortea entre todas las del escalón. Al cargar una, la ficha recibe el kilometraje esperado para que lo cambies por el real.
- **Año actual.** Se toma con la hora de Bogotá.
- **Tema claro.** El diseño es oscuro, pero respeta la preferencia de tema claro del sistema.
- **Tipografías.** Chakra Petch y JetBrains Mono se piden a Google Fonts sin bloquear la página; es la única conexión externa. Si falla, quedan las monoespaciadas del sistema.
- **Sin conexión.** La app funciona sin internet desde un servidor local. La versión publicada necesita conexión para abrirse, porque no tiene *service worker*.

## Próximos pasos

- Cargar valores reales de la Guía de Valores de Fasecolda.
- Comparar con precios pedidos reales de portales de usados.
- Consultar valores por placa mediante una API autorizada.
- Agregar un *service worker* para abrir la versión publicada sin conexión.
- Sumar un backend opcional para guardar y compartir análisis entre dispositivos.

## Avisos

Herramienta informativa. No constituye avalúo, asesoría financiera ni garantía de la calidad o legalidad del vehículo. No está afiliada ni respaldada por Fasecolda, MercadoLibre, TuCarro ni el RUNT. Verifica la placa en el RUNT y haz peritaje antes de comprar.
