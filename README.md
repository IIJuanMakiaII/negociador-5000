# El Negociador 5000 — Colombia

Analizador de ofertas de **carros y motos usados** para el mercado colombiano. Le das el vehículo, el kilometraje, los papeles y el precio que te piden, y te devuelve:

- el valor de referencia ajustado por kilometraje,
- un veredicto del precio,
- un rango para negociar (apertura, objetivo y techo),
- el costo total estimado de adquisición y las banderas rojas de papeles.

También trae un catálogo con fotos, buscador y filtros (296 líneas de carros y 211 de motos, cada una con sus versiones reales), una calculadora de cuánto vehículo puedes pagar, una escalera y una ruleta de vehículos para entusiastas, y un historial que se guarda solo en tu navegador.

Es una página estática: HTML, CSS y JavaScript sin frameworks, sin paso de build y sin dependencias.

> **El precio de cada versión es la mediana de lo que piden en anuncios parecidos** (ver "Anuncios comparables"). Donde no hay suficientes, es una estimación a partir del avalúo oficial del Ministerio de Transporte (ver "Precio de mercado estimado"). El impuesto siempre se calcula con el avalúo. Las motos de 125 cc o menos no pagan impuesto vehicular y no salen en esa tabla, así que su valor sale de **precios pedidos en anuncios reales** (ver "Motos de 125 cc o menos").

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

El script parte de los JSON que ya existen para conservar las motos que no están en la tabla.

### Motos de 125 cc o menos

No pagan impuesto, así que no están en la tabla del Ministerio. El valor de 20 de esas referencias sale de 260 anuncios de VendeTuNave, CarroYa, TuCarro y Mercado Libre, leídos en diciembre de 2026 y guardados en `data/muestra_mercado.json` (`motos_125`). El script lleva cada precio al kilometraje esperado, toma la mediana de cada año y, si un modelo más viejo queda valiendo más que uno más nuevo, promedia esos años:

```bash
node scripts/precios-anuncios.mjs --escribir
```

Límites: hay entre 2 y 33 anuncios por moto, son precios pedidos y no de cierre, y casi nunca dicen la variante, así que el valor es de la línea. Solo hay valor en los años con anuncio; entre dos años con dato la app interpola, y fuera de ese rango pide el precio de anuncios parecidos. La más floja es la Bajaj Platina 100, con dos anuncios (2009 y 2010). Para mejorarla, agrega anuncios a la lista y vuelve a correr el script.

Otras 23 motos de 125 cc o menos (`MOTOS_SIN_AVALUO` en `scripts/lineas.mjs`) sacan su valor de los anuncios de "Anuncios comparables", con la misma cuenta. Tienen entre 5 y 34 anuncios cada una. Se agregan con:

```bash
node scripts/motos-sin-avaluo.mjs --escribir
```

### Actualizar un precio puntual con la plantilla de Excel

1. **Abre la plantilla** `data-templates/plantilla_carros.csv` o `plantilla_motos.csv` en Excel.
2. **Llena una fila por versión.** Hay una columna por año modelo; agrega o quita años si lo necesitas y deja vacía la celda de un año sin dato.

   | Columna | Qué va |
   |---|---|
   | `id` | Identificador único. Si la dejas vacía, se genera con marca, línea y versión |
   | `tipo` | Carros: `sedán`, `hatchback`, `SUV`, `campero`, `pickup`, `deportivo`, `van`. Motos: `scooter`, `urbana`, `deportiva`, `naked`, `doble propósito`, `trabajo`, `crucero` |
   | `cilindraje_cc` | Centímetros cúbicos, por ejemplo `1998` |
   | `combustible` | `gasolina`, `diésel`, `híbrido`, `eléctrico`, `gas` o `sin confirmar` |
   | `2018`, `2019`… | Valor en pesos: sirven `45500000`, `45.500.000` y `45.500.000,00` |
   | `fuente` | De dónde salió el valor |
   | `es_ejemplo` | `no` cuando el valor sea real |
   | `base_valor` | Opcional. Escribe `anuncios` si el valor ya es un precio de mercado, para que no se le aplique el factor del avalúo |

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
- Para agregar o cambiar una, guarda el JPG en `img/`, escribe su entrada y corre `npm run validate`, que revisa que el archivo exista y falla si alguna línea del catálogo queda sin foto. No uses fotos de Google, concesionarios o portales de usados: tienen derechos de autor.
- **La foto principal es la de un anuncio de CarroYa** de esa línea: en el catálogo, la del último año que tiene la línea; al elegir un año, la de ese año o el más cercano (`data/fotos_anuncios.json`). Si no hay o no carga, sale la de `img/`. Miré todas las del catálogo y descarté interiores, detalles, afiches y vehículos equivocados (`FOTOS_DESCARTADAS` en `scripts/ingerir-anuncios.mjs`); las de los demás años no las revisé una por una. **No tienen licencia libre**: son de quien publicó el anuncio, pueden mostrar placas, se cargan desde el servidor de CarroYa y dejarán de verse cuando la borre. Para quitarlas basta borrar ese archivo.
- **Fotos enlazadas.** Cinco motos no tienen foto en los anuncios de CarroYa ni con licencia libre (AKT CHR 125, Bajaj Discover 150, Bajaj Pulsar 135, Husqvarna 701 Enduro y Victory Bet ABS). La suya se carga desde la página que la publicó y el crédito dice cuál es (`enlazadas` en `data/fotos.json`). **No tienen licencia libre**: son de su autor y dejarán de verse si esa página las borra o las bloquea.
- **Fotos elegidas a mano.** CarroYa no tiene nombre propio para algunos modelos: la Pulsar NS400Z sale como "Pulsar 373 cc" y la R 1300 GS como "R1250 GS 1300 cc". Las identifiqué por el cilindraje del anuncio y mirando cada foto (`FOTOS_A_MANO` en `scripts/ingerir-anuncios.mjs`). Solo se usa la foto: el precio de esos anuncios no entra.
- Ninguna línea entra sin foto. Si una deja de cargar, sale un dibujo y dice "Sin foto".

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

## Anuncios comparables

`data/comparables.json` resume 43.294 anuncios de Mercado Libre y CarroYa (38.253 de carros y 5.041 de motos) por línea, versión y año: cuántos hay, mínimo, P25, mediana, P75 y máximo. No trae enlaces, títulos, vendedores ni placas.

- **Origen.** Son 52.285 registros que el autor del proyecto recogió con sus propios programas en diciembre de 2026. Esos programas y los archivos crudos no están en el repositorio: tienen nombres de vendedores y placas. Mercado Libre pide verificación contra robots y sus condiciones, o las de CarroYa, pueden no permitir este uso; quien publique la página debe revisarlo.
- **Cómo se arma.** `npm run ingerir` lee `scraper/negociador5000_vehiculos.json`, reconoce marca, línea y versión en el texto y escribe el resumen. Descarta y cuenta: línea no reconocida (4.823), nuevos de 0 km (2.553), repetidos (876), taxis, blindados y dañados (392), sin año creíble (175), precio lejos de su línea (142), modelo que ya no se vendía ese año (27; los "Getz 2023" son HB20) y precio absurdo (3). En las líneas que también son taxi quita los amarillos y los que piden más de 1,6 veces lo esperado, porque incluyen el cupo.
- **Cuáles son parecidos.** Los del mismo año; si hay menos de 8, también los de 1 y luego 2 años de diferencia, con el precio llevado al año buscado. El kilometraje no descarta anuncios: corrige el precio. Con menos de 5 no hay estadística.
- **Versión o línea.** Primero los anuncios de la versión. Si no alcanzan, los de toda la línea, salvo que la estimación por avalúo se aleje más de 20 % de ellos: un GTI no cuesta lo mismo que el Golf del medio. El panel dice cuál se usó. Los años sin anuncios se corrigen lo mismo que el año con anuncios más cercano.
- **Cobertura.** 959 versiones de carros y 162 de motos tienen mediana de sus anuncios en algún año; 374 y 59 no tienen ninguna y siguen con la estimación. Hay 10 líneas fuera del catálogo que se pueden analizar pegando el anuncio, sin impuesto ni costo total.
- **Negociación.** Se abre en el P25 (nunca por debajo de 80 % del techo), el objetivo es el punto medio y el techo es la mediana, o lo que piden si es menos, menos los papeles pendientes.
- **Qué tan bien acierta.** (Medido antes de agregar las líneas nuevas.) Dejando por fuera una quinta parte de los anuncios cada vez, el error mediano frente al precio pedido baja de 6,9 % a 6,3 % en carros y de 6,3 % a 5,9 % en motos; quedan a menos de 15 % el 85 % y el 86 %. Contra 53 valores de Fasecolda baja de 5,7 % a 4,7 %, aunque quedan a menos de 10 % 38 casos y antes eran 41.
- **Límites.** Son precios pedidos, no de cierre. La cifra de la prueba anterior no es del todo independiente: la estimación vieja usó anuncios de los mismos portales. CarroYa no siempre dice la versión, y un anuncio puede contar para varias con el mismo nombre.

## Precio de mercado estimado

Se usa donde no hay anuncios comparables suficientes.


El avalúo oficial es la base del impuesto, no un precio de venta, y casi siempre queda por debajo de lo que se pide en la calle. La app lo multiplica por un factor sacado de anuncios reales y muestra ese precio en el catálogo, en la lista de versiones, en el modo entusiasta y en el análisis. El impuesto se sigue calculando con el avalúo.

- **De dónde salen los anuncios.** 14.168 de carros y 1.036 de motos, leídos entre el 22 y el 27 de diciembre de 2026 (`data/muestra_mercado.json`): VendeTuNave y CarroYa en sus páginas de resultados; TuCarro y Mercado Libre solo en los extractos de un buscador, porque piden verificación y no se saltó. Tres Mazda MX-5 se copiaron a mano de una captura de pantalla. 260 anuncios de motos y 6 de carros vienen de los resúmenes de un buscador, que no siempre dicen si el aviso era de Mercado Libre o de TuCarro; esos precios no se comprobaron uno por uno en el portal.
- **Qué factor se usa.** El de la versión si tiene 3 anuncios o más (primero los que nombran la versión; si no alcanzan, también los que no la aclaran y podrían ser ella); si no, el de su línea con 2 o más; si no, el general (`factor_avaluo_mercado`). Los calcula `node scripts/calibrar-mercado.mjs --escribir` y quedan en `data/factores_mercado.json`.
- **Recorrido normal.** El precio del catálogo es el de un vehículo con 11.000 km por año (carros) o 6.500 (motos), la mediana de los anuncios. Antes se suponían 15.000 y 12.000, y por eso los precios salían bajos.
- **Corrección por año.** Un solo factor dejaba mal algunos años: el Mazda 6 de 2010 a 2012 salía alto y el de 2018 a 2020, bajo. Ahora cada línea se compara con sus anuncios de ese año y los vecinos; con pocos anuncios la corrección pesa menos. Una versión con factor propio tampoco se sale de lo que piden por su línea ese año, si hay 5 anuncios o más. Y un modelo más nuevo de la misma versión nunca queda más barato que el anterior.
- **Cobertura.** 153 líneas de carros y 104 de motos de más de 125 cc tienen factor calculado con esta muestra. Las que se agregaron después, y el Chery Tiggo, lo sacan de los anuncios de `data/comparables.json`: mediana de lo que piden ÷ mediana de sus avalúos (`completarFactores` en `js/mercado.js`). A más de 5 años del anuncio más cercano usan el factor general. Con menos de 5 anuncios el resultado avisa que puede fallar. El resto usa el general y su veredicto sale como **provisional**, con el aviso de buscar anuncios parecidos.
- **Por qué bastan 2 anuncios.** Antes se pedían 5, y el Mazda MX-5 de 2011 salía en $50 millones cuando lo piden entre $78 y $98. Probado con la muestra del 23 de diciembre, el error mediano con 2 anuncios es de 10 % en carros y 9 % en motos, contra 11 % del factor general. En los carros los errores grandes son parecidos, por eso el aviso.
- **Qué tan bien acierta.** Calculando con una parte de los anuncios y probando con los demás, el error mediano frente al precio pedido fue de 7 % en carros y en motos, y cerca de 8 de cada 10 quedaron a menos de 15 %. Con el factor único anterior era de 11 % en carros y 16 % en motos. La corrección por año casi no cambia ese promedio, pero baja de 72 a 42 (de 1.181) los casos de línea y año en carros que quedaban a más de 15 % de lo que piden, y de 8 a 4 (de 148) en motos.
- **Comparación con Fasecolda.** Se compararon 13 casos de línea y año (Mazda 6 y CX-5, Renault Sandero, Chevrolet Onix, Nissan March y Versa, Hyundai Tucson) con valores de la guía de enero de 2026, vistos en resúmenes de un buscador. La diferencia típica fue de 4 %; las mayores, 19 % por debajo en el Tucson 2024 y 15 % en el Mazda 6 2016 (por debajo) y el Sandero 2020 (por encima). Es una muestra pequeña, solo de carros, y esos valores no entran en el cálculo. La consulta oficial usa reCAPTCHA y sus condiciones prohíben reproducirla, así que no se automatizó.
- **Qué se descartó.** Blindados, taxis, vehículos nuevos, precios incoherentes con su línea y época, y anuncios con dos años distintos.
- **Límites.** Son precios pedidos, no de cierre, y no hay anuncios de cada versión en cada año. Hay 83 versiones de carros y 2 de motos sin anuncios propios cuyo precio se sale de lo que piden por su línea ese año (o los vecinos, si ese año hay menos de 5 anuncios). Están en `dudosas` y su veredicto sale como provisional (por ejemplo, el Hyundai Elantra Supreme GLS 1.6 de 2015 sale en $110 millones). Si escribes el precio de anuncios parecidos, reemplaza al estimado.

## Costo de tenerlo 3 años

La app suma lo que cuesta comprar, usar y vender el vehículo: depreciación, combustible, mantenimiento, SOAT, impuesto, técnico-mecánica, traspaso y peritaje. Las cuentas están en `js/costos.js` y los supuestos en `data/config.json`.

| Dato | De dónde sale | ¿Verificado? |
|---|---|---|
| Precio del galón | [CREG, desde el 1 de diciembre de 2026](https://creg.gov.co/publicaciones/15565/precios-de-combustibles-liquidos/), 13 ciudades; las demás usan el promedio | Sí |
| Rendimiento de carros | Aproximado de la Tabla 14 del [informe de vehículos ligeros de la UPME (2018)](https://docs.upme.gov.co/DemandayEficiencia/Doc_Hemeroteca/Informe_final_Regulacion_rendimiento_vehiculos_ligeros_Colombia_V4.pdf), menos el 20 % que usa ese informe para pasar del laboratorio a la calle. Los pickups medianos y las mejoras de diésel e híbrido son supuestos | No |
| Rendimiento de motos | Hasta 300 cc, ciclos ECE R-40 del [informe de motocicletas de la UPME](https://docs.upme.gov.co/DemandayEficiencia/Documents/Entregable_7_Consolidado_de_informes_etiquetado_Eficiencia_Motocicletas.pdf); por encima, supuesto | No |
| Mantenimiento | Supuesto. El orden de magnitud se contrastó con [Minuto60](https://minuto60.com/economia/cuanto-cuesta-mantener-un-carro-colombia-2026/10622) y [El Colombiano](https://www.elcolombiano.com/negocios/cuanto-cuesta-mantener-una-moto-colombia-2026-HF42655714) | No |
| Depreciación | Lo que vale hoy el mismo vehículo 3 años más viejo, con los datos de la app | Estimado |

- **Es una foto de hoy, no un pronóstico.** Todo está en pesos de hoy, sin inflación. La reventa no baja si recorres más de lo esperado.
- **Saltos de generación.** Si entre dos años modelo seguidos el valor cae más de 18 %, casi siempre cambió la generación o el equipo (el Mazda 3 Touring 2.0 sube 60 % de 2021 a 2022). Ese tramo no se cuenta como desgaste y la gráfica lo explica. Pasa en 141 versiones de carros y 26 de motos.
- **SOAT y revisión.** Se suman los tres años completos. Si están vencidos no se cobran otra vez, porque ya son los del primer año. Los impuestos atrasados sí se suman.
- **No incluye** seguro todo riesgo, parqueadero, lavadas, multas ni intereses de un crédito.

## Comparador de dos ofertas

Se llena con los dos últimos análisis del historial y puedes cambiar cualquiera. El orden para decidir es:

1. **Papeles.** Una oferta con bandera roja pierde contra una limpia, aunque cueste menos. Si las dos la tienen, no recomienda ninguna.
2. **Costo a 3 años.** Gana la más barata, con el mismo recorrido para las dos.
3. **Desempate.** Si la diferencia es de 5 % o menos, gana la que piden más barata frente a su valor.

Solo mira la plata. No mide comodidad, seguridad, espacio ni estado mecánico.

## Lista de revisión

`revision.html` es una página aparte, liviana, para abrir en el celular o imprimir. Tiene una lista de carros y otra de motos (`data/revision.json`). Los puntos con el sello "Clave" son para no comprar si fallan. Lo marcado se guarda solo en ese navegador, así que no pasa del computador al celular. La lista la escribí con criterio general de compra de usados: no la revisó un perito.

## Cruce de precios con Pandas

`scripts/cruzar_precios.py` compara precios publicados con el valor de guía (el avalúo oficial) y dice cuánto más piden por línea.

```bash
python3 -m venv .venv
```

```bash
.venv/bin/pip install -r scripts/requirements.txt
```

```bash
.venv/bin/python scripts/cruzar_precios.py
```

Sin opciones usa `data/muestra_mercado.json`. Con `--anuncios mis_precios.csv` lee tu propia tabla: columnas `modo`, `marca`, `linea`, `anio` y `precio`; `version`, `km` y `sitio` son opcionales. Deja dos CSV en `salidas/`, que no se sube al repositorio. Es una segunda implementación, independiente de la de JavaScript, y sus pruebas exigen que las dos den lo mismo en las 256 líneas con factor propio:

```bash
.venv/bin/python -m unittest discover tests
```

### Por qué no es un scraper

Revisé los términos en diciembre de 2026. `cruzar_precios.py` no entra a ningún portal; la muestra guardada se recogió aparte:

| Portal | Qué encontré | Decisión |
|---|---|---|
| Mercado Libre y TuCarro | Las páginas piden verificación y no pude leer los términos completos. Según extractos de un buscador, su declaración de privacidad (versiones de Argentina y México) dice que toma medidas contra la extracción automática | No automatizar. Usar su API oficial o escribir los precios a mano |
| CarroYa | Sus [términos](https://www.carroya.com/assets/pdfs/terminos-y-condiciones.pdf) permiten el uso "personal y no comercial" y prohíben distribuir el material con fines comerciales. No vi una cláusula sobre robots | No automatizar sin permiso escrito |
| VendeTuNave | Sus [términos](https://www.vendetunave.co/terminos-y-condiciones) no mencionan robots ni copia, y su `robots.txt` lo permite | Se leyó con pausas entre páginas, para un uso informativo |

Esto es una lectura propia, no un concepto legal. La muestra incluye anuncios de los cuatro portales. La primera parte se tomó **antes** de esta revisión y el 27 de diciembre se amplió con VendeTuNave y resúmenes de un buscador. No trae enlaces, fotos, textos ni datos de quien vende. Para no redistribuirla en la página, `.vercelignore` la deja fuera del despliegue; sigue en el repositorio.

## Cómo está organizado

```
index.html          Estructura de la página
revision.html       Lista de revisión para el celular o para imprimir
css/                tokens (colores, tipografías), base (distribución), components, arte (fotos y tarjetas)
js/calc.js          Toda la matemática, en funciones puras
js/costos.js        Costo a 3 años, depreciación y comparador, en funciones puras
js/ui_costos.js     Pinta el costo, la curva y el comparador
js/revision.js      Página de la lista de revisión (su lógica está en js/lista.js)
js/data.js          Carga y validación de los JSON
js/catalogo.js      Agrupa y filtra el catálogo, en funciones puras
js/arte.js          Dibujos de respaldo para las líneas sin foto
js/ui.js            Pinta los paneles
js/main.js          Arranque y eventos
js/comparables.js   Estadística de anuncios, oferta y argumentos, en funciones puras
js/reconocer.js     Reconoce marca, línea, año, km y precio en el texto de un anuncio
js/ui_comparables.js  Pinta el panel de anuncios parecidos
js/state.js         Estado de cada modo
js/format.js        Formato de pesos, km, porcentajes y textos del resumen y del informe
scripts/lineas.mjs            Catálogo de líneas y patrones para leer las tablas oficiales
scripts/cruzar-versiones.mjs  Cruza avalúo y matrículas y arma data/{carros,motos}.json
scripts/calibrar-mercado.mjs  Calcula los factores de avalúo a precio de mercado
scripts/ingerir-anuncios.mjs  Limpia los anuncios crudos y arma data/comparables.json
scripts/cruzar_precios.py     Cruza precios publicados con la guía usando Pandas
scripts/precios-anuncios.mjs  Pone precio a las motos de 125 cc o menos con anuncios
scripts/motos-sin-avaluo.mjs  Agrega otras motos de 125 cc o menos con los anuncios ingeridos
js/storage.js       Historial en localStorage
data/               Precios, parámetros, vehículos de entusiasta y créditos de fotos
img/                Fotos
data-templates/     Plantillas para Excel
scripts/            Conversor de CSV y validador
tests/              Pruebas con node:test y unittest
```

## Decisiones y supuestos

**Cálculo**

- **Bordes del veredicto.** Cada corte pertenece a la franja de arriba: 0,80 exacto es "buena oferta", 0,92 es "precio justo" y 1,05 es "algo alto". El último es la excepción: 1,15 sigue siendo "algo alto", porque "muy alto" es *más de* 1,15.
- **Rango con descuentos grandes.** Si los papeles pendientes bajan el techo por debajo del objetivo, el objetivo baja hasta el techo y la apertura baja en la misma proporción. Así siempre queda margen para negociar.
- **Interpolación.** Es lineal y solo entre años con dato a ambos lados. Se nota sobre todo en las motos de 125 cc o menos, que solo tienen valor en los años con anuncio (por ejemplo, la Yamaha YBR 125 de 2013 a 2017).
- **Kilometraje.** El ajuste por cada 1.000 km es distinto para carros y motos. El recorrido normal por año sale de los anuncios; el porcentaje por cada 1.000 km y su tope son supuestos.
- **Impuestos atrasados.** Se descuenta un solo año, siempre con el avalúo oficial (nunca con el precio de mercado, aunque escribas uno). Bogotá y otros territorios pueden cobrar tarifas distintas.
- **Motos hasta 125 cc.** No pagan impuesto vehicular, así que su costo pendiente es 0.
- **Revisión técnico-mecánica.** Si el vehículo es tan nuevo que aún no la necesita (5 años en carros, 2 en motos), marcar "Vencida" no descuenta nada. Se calcula con el año modelo porque la app no pide la fecha de matrícula.
- **SOAT.** Las SUV, camperos y pickups usan la tarifa de "camperos y camionetas"; sedanes y hatchbacks, la de "autos familiares". Una pickup matriculada como carga paga otra tarifa.
- **Traspaso.** Se pregunta si el vendedor puede hacerlo. "No puede hacerlo" es bandera roja, igual que prenda, embargo y multas.
- **Color.** Está en la ficha y su ajuste es 0 por defecto.

**Interfaz**

- **Papeles por defecto.** SOAT, técnico-mecánica e impuestos empiezan en "Al día"; traspaso, multas y prenda en "No sé", que muestra qué verificar. Cada estado es una lista desplegable con forma de etiqueta.
- **Pie de página.** Siempre dice que la base es el avalúo del Ministerio de Transporte, no un precio de mercado, y que las matrículas son de Risaralda y Boyacá, no de todo el país.
- **Catálogo.** Muestra una tarjeta por línea. El filtro de presupuesto deja las líneas que tienen al menos un año por debajo de ese valor.
- **Versiones y años del catálogo.** Los carros y las motos de más de 125 cc salen del cruce entre el avalúo oficial y las matrículas; las motos de 125 cc o menos, de una muestra de anuncios, y sus años son los que tienen anuncio.
- **Qué líneas se agregaron.** En diciembre de 2026 entraron 125 líneas de carros y 86 de motos: las que tienen avalúo oficial en años que coinciden con sus anuncios y al menos 10 anuncios (carros) o 5 (motos). Las 23 motos de 125 cc o menos no tienen avalúo. Quedaron por fuera los eléctricos (Audi E-tron, BMW iX1 e iX3, BYD Yuan, Tesla Model 3, Volvo EX30), porque el cruce usa el cilindraje, y otras líneas con pocos anuncios o precios que no cuadraban. Después entraron otras 17 de carros y una de motos con la misma regla. La XR 250 va de 2011 a 2019, porque antes no hay anuncios cerca y el precio saltaba.
- **Sin foto no hay línea.** El autor del proyecto pidió quitar lo que no tuviera foto. Las 28 que faltaban consiguieron una del modelo exacto, así que no se quitó ninguna; `npm run validate` y una prueba impiden que entre otra sin foto.
- **Años de cinco motos.** AKT CR4 200, CFMoto 450SR y 675SR, Ducati Diavel y Kawasaki ER-6N no aparecen en las matrículas que uso. Sus años son los de sus anuncios.
- **Vans.** Chevrolet N300, Kia Carens, Renault Kangoo y Scenic y Suzuki Ertiga son del tipo `van`. Usan la tarifa de SOAT y el consumo de las camionetas, que es un supuesto.
- **Combustible deducido.** La tabla oficial no trae el combustible: lo deduzco del cilindraje y del modelo (por ejemplo, el motor de 2,4 y 2,8 litros de la Toyota Hilux solo existió diésel). Donde un cilindraje existió con dos combustibles, la app muestra "sin confirmar".
- **Híbridos y su año de llegada.** La tabla oficial trae valores para híbridos desde 2003 aunque el modelo no existiera. Los limité a un piso por línea (en general 2019, con excepciones como el Ford Fusion Hybrid desde 2013 o el Jeep Wrangler 4xe desde 2021): es un criterio propio basado en cuándo se lanzó cada híbrido, no una fecha de importación verificada en Colombia. Sus matrículas solo se muestran si el nombre dice que es híbrido, porque los registros no traen el combustible.
- **Cilindraje de motos.** Cuando la misma moto aparece con dos cilindrajes casi iguales (por ejemplo 149 y 150 cc por redondeo), se deja una sola referencia; si el motor realmente cambió, queda como versión aparte.
- **Fotos ilustrativas.** La foto es de otro vehículo de la misma línea. Entre las de `img/`, que son la reserva, algunas son de otro mercado: el año, la versión, el color o el nombre comercial pueden variar (por ejemplo, Dacia en vez de Renault). Algunas son de un modelo hermano: Benelli TNT 135 (TNT 125), Bajaj Platina 100 (Platina 110), Hero Eco Deluxe (HF 100), Yamaha Crypton (T110C), Yamaha SZ-RR (SZ X), Honda CB Hornet 160R (CB160F) y KTM 390 Adventure (versión R de 2027).
- **Pegar un anuncio.** El texto se lee en el navegador y no se envía. De un enlace solo se saca el nombre, porque la app no abre la página. Lo que no reconoce lo deja vacío: no adivina.
- **Fotos de CarroYa primero.** El autor del proyecto las prefirió porque muestran el vehículo como se vende en Colombia. No tienen licencia libre. Casi todas las líneas agregadas en diciembre de 2026 no tienen foto en `img/`: si la de CarroYa deja de existir, sale el dibujo.
- **Más fotos del modelo.** Todas las líneas tienen un botón que abre Google Imágenes en otra pestaña con la marca y la línea ya escritas. La app no copia ni previsualiza esas fotos, porque son de sus autores. Google solo recibe esa búsqueda si alguien toca el botón; no se envían el precio, los kilómetros ni la ciudad.
- **Matrículas.** "Matrículas con ese nombre" suma Risaralda y Boyacá, no todo el país, y no separa caja ni combustible. Sirve para ver qué versiones son comunes, no como cifra de ventas.
- **Años de cada versión.** Si las matrículas nombran la versión, uso sus años. Si no, uso los del motor o los de la línea, que son menos precisos: algunos rangos quedan más amplios que la realidad, como los de ciertas Toyota Hilux 2.4.
- **Sin eléctricos.** Tienen topes de impuesto propios que la app todavía no calcula, así que los dejé por fuera.
- **Precio de mercado: factor por versión o línea.** Al principio no se ajustaba por año porque el promedio casi no mejoraba; se agregó después, porque sí corrige los años que quedaban lejos. Ver "Precio de mercado estimado" más arriba.
- **Presupuestos.** El filtro del catálogo y la escalera de entusiastas usan el precio de mercado, no el avalúo.
- **Entusiastas.** La escalera muestra todas las opciones del presupuesto que elijas y la ruleta sortea entre todas las del escalón. Al cargar una, la ficha recibe el kilometraje esperado para que lo cambies por el real.
- **Año actual.** Se toma con la hora de Bogotá.
- **Tema claro y oscuro.** El diseño base es claro, según la imagen de referencia de diciembre de 2026, y respeta la preferencia de tema oscuro del sistema con los mismos paneles.
- **Lo que no se copió de la imagen.** La campana y el avatar, porque la app no tiene cuentas ni notificaciones, y los estados de papeles ya aprobados, porque nadie los ha verificado.
- **Regla de precio.** Cinco tramos del mismo ancho para que los nombres quepan en un celular; los porcentajes de abajo son los cortes de `config.json` y el globo se ubica en proporción dentro de su tramo.
- **Descargar informe.** Crea un archivo de texto en el navegador, sin enviar nada.
- **Tipografías.** Inter para todo y Barlow Condensed solo para la placa del nombre. Se piden a Google Fonts sin bloquear la página; junto con las fotos de anuncios de CarroYa, son las únicas conexiones externas. Si falla, quedan las del sistema.
- **Placa amarilla.** Es la seña de la página y también el enlace al inicio: al tocarla se recarga la página, se vacía la ficha y el historial se conserva. El amarillo se reserva para el nombre, el precio pedido, el objetivo y la acción principal; azul y magenta marcan lo seleccionado en carros y en motos.
- **Sin conexión.** La app funciona sin internet desde un servidor local. La versión publicada necesita conexión para abrirse, porque no tiene *service worker*.

## Próximos pasos

- Pedir a Fasecolda permiso o acceso para comparar todas las líneas con su Guía de Valores.
- Ampliar la muestra de motos: 29 líneas no tienen anuncios suficientes para sacar la mediana de ningún año.
- Agregar los eléctricos, que necesitan un cruce que no dependa del cilindraje.
- Conseguir fotos con licencia libre de las líneas que hoy dependen de un anuncio o de una foto enlazada.
- Consultar valores por placa mediante una API autorizada.
- Agregar un *service worker* para abrir la versión publicada sin conexión.
- Sumar un backend opcional para guardar y compartir análisis entre dispositivos.

## Avisos

Herramienta informativa. No constituye avalúo, asesoría financiera ni garantía de la calidad o legalidad del vehículo. No está afiliada ni respaldada por Fasecolda, MercadoLibre, TuCarro ni el RUNT. Verifica la placa en el RUNT y haz peritaje antes de comprar.
