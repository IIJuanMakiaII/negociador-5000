# El Negociador 5000 — Colombia

Analizador de ofertas de **carros y motos usados** para el mercado colombiano. Le das el vehículo, el kilometraje, los papeles y el precio que te piden, y te devuelve:

- el valor de referencia ajustado por kilometraje,
- un veredicto del precio,
- un rango para negociar (apertura, objetivo y techo),
- el costo total estimado de adquisición y las banderas rojas de papeles.

También trae un catálogo con fotos, buscador y filtros (más de 150 líneas de carros y 120 de motos, cada una con sus versiones reales), una calculadora de cuánto vehículo puedes pagar, una escalera y una ruleta de vehículos para entusiastas, y un historial que se guarda solo en tu navegador.

Es una página estática: HTML, CSS y JavaScript sin frameworks, sin paso de build y sin dependencias.

> **Los precios de carros y de motos con más de 125 cc son el avalúo oficial del Ministerio de Transporte**, no un precio de mercado: la app lo avisa y estima cuánto se paga en realidad (ver "Precio de mercado"). Las motos de 125 cc o menos no pagan impuesto vehicular y no salen en esa tabla, así que sus precios siguen siendo de **ejemplo**: cifras inventadas con una depreciación coherente.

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

## De dónde salen las versiones y los precios

Los datos de `data/carros.json` y `data/motos.json` no se escriben a mano: los arma `scripts/cruzar-versiones.mjs` cruzando dos fuentes públicas.

1. **Avalúo comercial oficial**, Resolución 20263040049505 de 2026 del Ministerio de Transporte (base gravable del impuesto vehicular de 2027): <https://sisjur.bogotajuridica.gov.co/sisjur/normas/Norma1.jsp?i=195315>. Trae marca, línea, cilindraje y un valor por año modelo, pero no dice qué años existió cada versión ni qué combustible usa.
2. **Matrículas**, dos registros públicos en datos.gov.co: el del [Departamento de Risaralda](https://www.datos.gov.co/d/x9pp-pcn5) y el del [Departamento de Boyacá](https://www.datos.gov.co/d/em3d-hmim), ambos con licencia CC BY-SA 4.0. Se usan para saber en qué años sí se matriculó cada versión; así el avalúo de un modelo del que el Ministerio publica valores desde 2003 no aparece como si hubiera existido desde entonces.

Para repetir el cruce necesitas una carpeta con tres archivos que **no están en el repositorio**:

- `tablas.json`: las filas de los PDF de la resolución (automóviles, camionetas y camperos, doble cabina, híbridos y motos). Cada una es `{"t": "autos", "id": "1", "clase": "AUTOMOVIL", "marca": "...", "linea": "...", "cc": 3200, "v": {"2003": 22356000}}`, con los valores en pesos. El texto lo saqué de los PDF con código que no quedó en el proyecto.
- `p_x9pp-pcn5.json` y `p_em3d-hmim.json`: las matrículas agrupadas, `{"clase": "...", "marca": "...", "linea": "...", "cilindraje": "...", "modelo": "2018", "n": "7"}`.

```bash
node scripts/cruzar-versiones.mjs ruta/a/la/carpeta --escribir
```

El script parte de los JSON que ya existen para conservar las motos de ejemplo.

Las motos de 125 cc o menos no pagan impuesto, así que no están en la tabla del Ministerio: esas referencias siguen siendo de ejemplo y se actualizan con la plantilla de Excel, igual que antes.

### Actualizar un precio puntual con la plantilla de Excel

1. **Abre la plantilla** `data-templates/plantilla_carros.csv` o `plantilla_motos.csv` en Excel.
2. **Llena una fila por versión.** Hay una columna por año modelo; agrega o quita años si lo necesitas y deja vacía la celda de un año sin dato.

   | Columna | Qué va |
   |---|---|
   | `id` | Identificador único. Si la dejas vacía, se genera con marca, línea y versión |
   | `tipo` | Carros: `sedán`, `hatchback`, `SUV`, `campero`, `pickup`, `deportivo`. Motos: `scooter`, `urbana`, `deportiva`, `naked`, `doble propósito`, `trabajo`, `crucero` |
   | `cilindraje_cc` | Centímetros cúbicos, por ejemplo `1998` |
   | `combustible` | `gasolina`, `diésel`, `híbrido`, `eléctrico`, `gas` o `sin confirmar` |
   | `2018`, `2019`… | Valor en pesos: sirven `45500000`, `45.500.000` y `45.500.000,00` |
   | `fuente` | De dónde salió el valor |
   | `es_ejemplo` | `no` cuando el valor sea real |

3. **Guarda como CSV.** Sirve con `;` o con `,`, con o sin BOM, en UTF-8 o en la codificación de Windows.
4. **Convierte:**

   ```bash
   npm run csv:carros
   ```

   ```bash
   npm run csv:motos
   ```

   Para usar otro archivo: `npm run csv:carros -- ruta/mi-archivo.csv`. Si tu tabla está en **miles de pesos**, agrega `--factor=1000`: `npm run csv:carros -- ruta/mi-archivo.csv --factor=1000`.
5. **Valida** con `npm run validate` y recarga la página.

El CSV **reemplaza todo** el JSON de ese modo: incluye todas las referencias que quieras conservar. La plantilla no tiene columnas de caja, tracción ni matrículas, así que esos datos se pierden al convertir; para cambiar pocos precios es más seguro editar el JSON y correr `npm run validate`. Si hay un error, el script dice la fila y no escribe nada. Tampoco escribe si vas a borrar un vehículo que usa la escalera de entusiastas, o si su nuevo precio supera el escalón. En ese caso ajusta el CSV, o agrega `--forzar` y después corrige `data/enthusiast_carros.json` o `data/enthusiast_motos.json`.

El aviso amarillo desaparece en cada modo cuando ninguna de sus referencias tiene `es_ejemplo: true`.

## Fotos

Las fotos están en `img/` y sus créditos en `data/fotos.json`. Hay una por **línea** (`Marca|Línea`), así que se conservan aunque reemplaces los precios con el CSV.

```json
"Mazda|CX-5": {
  "archivo": "carros/mazda-cx-5.jpg",
  "autor": "...",
  "licencia": "CC BY-SA 4.0",
  "pagina": "https://commons.wikimedia.org/wiki/File:..."
}
```

- Vienen de [Wikimedia Commons](https://commons.wikimedia.org/), [Unsplash](https://unsplash.com/) y [Pexels](https://www.pexels.com/), siempre con licencia libre (CC0, CC BY, CC BY-SA, dominio público, Unsplash License o Pexels License). Usar una foto sin verificar su licencia es un riesgo real aunque el proyecto sea personal y sin fines de lucro: los derechos de autor protegen la foto igual. Casi todas exigen **nombrar al autor**: no borres los créditos que muestra la app.
- Las recorté y reduje a 640 px. Las que son CC BY-SA conservan esa misma licencia.
- Para agregar o cambiar una, guarda el JPG en `img/`, escribe su entrada y corre `npm run validate`, que revisa que el archivo exista y dice qué líneas no tienen foto. No uses fotos de Google, concesionarios o portales de usados: tienen derechos de autor.
- Si una línea no tiene foto, la app muestra un dibujo y dice "Sin foto".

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

Está publicado en <https://negociador-5000.vercel.app>. Cada `git push` a `main` actualiza esa página. Para publicar una copia propia:

Primero sube el proyecto a un repositorio de GitHub.

**Vercel:** entra a [vercel.com/new](https://vercel.com/new), importa el repositorio, elige *Other* como framework, deja vacíos el comando de build y la carpeta de salida, y despliega.

**GitHub Pages:** en el repositorio abre *Settings → Pages*, elige *Deploy from a branch*, la rama `main` y la carpeta `/ (root)`. Las rutas son relativas, así que funciona en `usuario.github.io/repositorio/`.

## Precio de mercado estimado

El avalúo oficial es la base del impuesto, no un precio de venta, y suele quedar por debajo de lo que se pide en la calle. La app lo compensa con un factor (`factor_avaluo_mercado` en `data/config.json`) calculado con `scripts/calibrar-mercado.mjs`: la mediana de cuánto piden de más, frente al avalúo ajustado por kilometraje, en 34 anuncios de TuCarro de 9 líneas distintas (`data/muestra_mercado.json`, leídos el 22 de diciembre de 2026). El factor varía bastante de un modelo a otro (de 1,10 a 1,65 en los carros de la muestra), así que la app lo marca **estimado** en todos los resultados y sugiere escribir el precio de anuncios parecidos: si lo escribes, reemplaza al factor.

## Cómo está organizado

```
index.html          Estructura de la página
css/                tokens (colores, tipografías), base (distribución), components, arte (fotos y tarjetas)
js/calc.js          Toda la matemática, en funciones puras
js/data.js          Carga y validación de los JSON
js/catalogo.js      Agrupa y filtra el catálogo, en funciones puras
js/arte.js          Dibujos de respaldo para las líneas sin foto
js/ui.js            Pinta los paneles
js/main.js          Arranque y eventos
js/state.js         Estado de cada modo
js/format.js        Formato de pesos, km, porcentajes y textos del resumen
scripts/lineas.mjs            Catálogo de líneas y patrones para leer las tablas oficiales
scripts/cruzar-versiones.mjs  Cruza avalúo y matrículas y arma data/{carros,motos}.json
scripts/calibrar-mercado.mjs  Calcula el factor de avalúo a precio de mercado
js/storage.js       Historial en localStorage
data/               Precios, parámetros, vehículos de entusiasta y créditos de fotos
img/                Fotos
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
- **Impuestos atrasados.** Se descuenta un solo año, siempre con el avalúo oficial (nunca con el precio de mercado, aunque escribas uno). Bogotá y otros territorios pueden cobrar tarifas distintas.
- **Motos hasta 125 cc.** No pagan impuesto vehicular, así que su costo pendiente es 0.
- **Revisión técnico-mecánica.** Si el vehículo es tan nuevo que aún no la necesita (5 años en carros, 2 en motos), marcar "No" no descuenta nada. Se calcula con el año modelo porque la app no pide la fecha de matrícula.
- **SOAT.** Las SUV, camperos y pickups usan la tarifa de "camperos y camionetas"; sedanes y hatchbacks, la de "autos familiares". Una pickup matriculada como carga paga otra tarifa.
- **Traspaso.** Se pregunta si el vendedor puede hacerlo. Un "No" es bandera roja, igual que prenda, embargo y multas.
- **Color.** Está en la ficha y su ajuste es 0 por defecto.

**Interfaz**

- **Papeles por defecto.** SOAT, revisión e impuestos empiezan en "Sí"; traspaso, multas y prenda en "No sé", que muestra qué verificar.
- **Pie de página.** Siempre dice que la base es el avalúo del Ministerio de Transporte, no un precio de mercado, y que las matrículas son de Risaralda y Boyacá, no de todo el país.
- **Catálogo.** Muestra una tarjeta por línea. El filtro de presupuesto deja las líneas que tienen al menos un año por debajo de ese valor.
- **Versiones y años del catálogo.** Los carros y las motos de más de 125 cc salen del cruce entre el avalúo oficial y las matrículas; las motos de 125 cc o menos siguen siendo de ejemplo.
- **Combustible deducido.** La tabla oficial no trae el combustible: lo deduzco del cilindraje y del modelo (por ejemplo, el motor de 2,4 y 2,8 litros de la Toyota Hilux solo existió diésel). Donde un cilindraje existió con dos combustibles, la app muestra "sin confirmar".
- **Híbridos y su año de llegada.** La tabla oficial trae valores para híbridos desde 2003 aunque el modelo no existiera. Los limité a un piso por línea (en general 2019, con excepciones como el Ford Fusion Hybrid desde 2013 o el Jeep Wrangler 4xe desde 2021): es un criterio propio basado en cuándo se lanzó cada híbrido, no una fecha de importación verificada en Colombia. Sus matrículas solo se muestran si el nombre dice que es híbrido, porque los registros no traen el combustible.
- **Cilindraje de motos.** Cuando la misma moto aparece con dos cilindrajes casi iguales (por ejemplo 149 y 150 cc por redondeo), se deja una sola referencia; si el motor realmente cambió, queda como versión aparte.
- **Fotos ilustrativas.** La foto es de la línea, a veces de otro mercado: el año, la versión, el color o el nombre comercial pueden variar (por ejemplo, Dacia en vez de Renault). Algunas son de un modelo hermano: Benelli TNT 135 (TNT 125), Bajaj Platina 100 (Platina 110), Hero Eco Deluxe (HF 100), Yamaha Crypton (T110C), Yamaha SZ-RR (SZ X), Honda CB Hornet 160R (CB160F) y KTM 390 Adventure (versión R de 2027).
- **Líneas sin foto.** Los 154 carros tienen foto. En 17 motos no encontré una con licencia libre que mostrara bien ese modelo; preferí dejar el dibujo antes que poner la foto de otra moto. `npm run validate` las lista.
- **Más fotos del modelo.** Todas las líneas tienen un botón que abre Google Imágenes en otra pestaña con la marca y la línea ya escritas. La app no copia ni previsualiza esas fotos, porque son de sus autores. Google solo recibe esa búsqueda si alguien toca el botón; no se envían el precio, los kilómetros ni la ciudad.
- **Matrículas.** "Matrículas con ese nombre" suma Risaralda y Boyacá, no todo el país, y no separa caja ni combustible. Sirve para ver qué versiones son comunes, no como cifra de ventas.
- **Años de cada versión.** Si las matrículas nombran la versión, uso sus años. Si no, uso los del motor o los de la línea, que son menos precisos: algunos rangos quedan más amplios que la realidad, como los de ciertas Toyota Hilux 2.4.
- **Sin eléctricos.** Tienen topes de impuesto propios que la app todavía no calcula, así que los dejé por fuera.
- **Precio de mercado: un factor general, no una medición por vehículo.** Ver "Precio de mercado estimado" más arriba.
- **Entusiastas.** La escalera muestra todas las opciones del presupuesto que elijas y la ruleta sortea entre todas las del escalón. Al cargar una, la ficha recibe el kilometraje esperado para que lo cambies por el real.
- **Año actual.** Se toma con la hora de Bogotá.
- **Tema claro.** El diseño es oscuro, pero respeta la preferencia de tema claro del sistema.
- **Tipografías.** Barlow (inspirada en placas y señales viales) y JetBrains Mono, solo para cifras, se piden a Google Fonts sin bloquear la página; es la única conexión externa. Si falla, quedan las del sistema.
- **Placa amarilla.** Es la seña de la página: aparece en el nombre, en el precio pedido (con la ciudad debajo, como en una placa real) y en el resultado. El amarillo se reserva para eso y para la acción principal; cian y magenta marcan lo seleccionado en carros y en motos.
- **Sin conexión.** La app funciona sin internet desde un servidor local. La versión publicada necesita conexión para abrirse, porque no tiene *service worker*.

## Próximos pasos

- Cargar valores reales de mercado, por ejemplo con la Guía de Valores de Fasecolda, para no depender del factor estimado.
- Ampliar la muestra de anuncios de `scripts/calibrar-mercado.mjs` a más líneas.
- Conseguir fotos con licencia libre de las líneas que hoy quedan "Sin foto".
- Consultar valores por placa mediante una API autorizada.
- Agregar un *service worker* para abrir la versión publicada sin conexión.
- Sumar un backend opcional para guardar y compartir análisis entre dispositivos.

## Avisos

Herramienta informativa. No constituye avalúo, asesoría financiera ni garantía de la calidad o legalidad del vehículo. No está afiliada ni respaldada por Fasecolda, MercadoLibre, TuCarro ni el RUNT. Verifica la placa en el RUNT y haz peritaje antes de comprar.
