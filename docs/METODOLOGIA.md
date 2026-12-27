# Metodología

De dónde sale cada número, cómo se calcula y qué tan bien acierta. [Volver al README](../README.md)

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

## Anuncios comparables

`data/comparables.json` resume 43.312 anuncios de Mercado Libre y CarroYa (38.265 de carros y 5.047 de motos) por línea, versión y año: cuántos hay, mínimo, P25, mediana, P75 y máximo. No trae enlaces, títulos, vendedores ni placas.

- **Origen.** Son 52.285 registros que el autor del proyecto recogió con sus propios programas en diciembre de 2026. Esos programas y los archivos crudos no están en el repositorio: tienen nombres de vendedores y placas. Mercado Libre pide verificación contra robots y sus condiciones, o las de CarroYa, pueden no permitir este uso; quien publique la página debe revisarlo.
- **Cómo se arma.** `npm run ingerir` lee `scraper/negociador5000_vehiculos.json`, reconoce marca, línea y versión en el texto y escribe el resumen. Descarta y cuenta: línea no reconocida (4.801), nuevos de 0 km (2.556), repetidos (876), taxis, blindados y dañados (392), sin año creíble (175), precio lejos de su línea (142), modelo que ya no se vendía ese año (28; los "Getz 2023" son HB20) y precio absurdo (3). En las líneas que también son taxi quita los amarillos y los que piden más de 1,6 veces lo esperado, porque incluyen el cupo.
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

Sin opciones usa `data/muestra_mercado.json`. Con `--anuncios mis_precios.csv` lee tu propia tabla: columnas `modo`, `marca`, `linea`, `anio` y `precio`; `version`, `km` y `sitio` son opcionales. Deja dos CSV en `salidas/`, que no se sube al repositorio. Es una segunda implementación, independiente de la de JavaScript, y sus pruebas exigen que las dos den lo mismo en las 257 líneas con factor propio:

```bash
.venv/bin/python -m unittest discover tests
```

### Términos de los portales

Revisé los términos en diciembre de 2026. `cruzar_precios.py` no entra a ningún portal; la muestra guardada se recogió aparte. La tabla es sobre esa muestra: los 52.285 anuncios de `data/comparables.json` los recogió después el autor con sus propios programas (ver "Anuncios comparables").

| Portal | Qué encontré | Decisión |
|---|---|---|
| Mercado Libre y TuCarro | Las páginas piden verificación y no pude leer los términos completos. Según extractos de un buscador, su declaración de privacidad (versiones de Argentina y México) dice que toma medidas contra la extracción automática | No automatizar. Usar su API oficial o escribir los precios a mano |
| CarroYa | Sus [términos](https://www.carroya.com/assets/pdfs/terminos-y-condiciones.pdf) permiten el uso "personal y no comercial" y prohíben distribuir el material con fines comerciales. No vi una cláusula sobre robots | No automatizar sin permiso escrito |
| VendeTuNave | Sus [términos](https://www.vendetunave.co/terminos-y-condiciones) no mencionan robots ni copia, y su `robots.txt` lo permite | Se leyó con pausas entre páginas, para un uso informativo |

Esto es una lectura propia, no un concepto legal. La muestra incluye anuncios de los cuatro portales. La primera parte se tomó **antes** de esta revisión y el 27 de diciembre se amplió con VendeTuNave y resúmenes de un buscador. No trae enlaces, fotos, textos ni datos de quien vende. Para no redistribuirla en la página, `.vercelignore` la deja fuera del despliegue; sigue en el repositorio.
