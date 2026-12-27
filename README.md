# El Negociador 5000 — Colombia

**¿Ese carro o esa moto usada vale lo que piden?** Pega el anuncio y la app te dice cómo está el precio frente a otros parecidos, cuánto ofrecer y con qué argumentos.

**[Abrir la app](https://negociador-5000.vercel.app)** · [Metodología](docs/METODOLOGIA.md) · [Decisiones](docs/DECISIONES.md) · [Editar los datos](docs/EDITAR.md)

![Página de inicio de El Negociador 5000](docs/img/portada.jpg)

## El problema

Quien compra un vehículo usado en Colombia ve el precio que pide el vendedor, pero no sabe si es alto o bajo para ese año, esa versión y ese kilometraje. El avalúo oficial no ayuda mucho: es la base del impuesto y casi siempre queda por debajo de lo que se pide en la calle.

Esta app responde con anuncios parecidos en vez de una sola cifra genérica.

## Un ejemplo real de la app

Piden **$74.900.000** por un Mazda 3 Touring 2018 con 72.000 km. La app encuentra 8 anuncios parecidos, lleva sus precios a ese kilometraje y responde: está 12 % por encima de la mediana. Recomienda abrir en $64.260.000, apuntar a $65.530.000 y no pasar de $66.790.000.

<img src="docs/img/resultado.jpg" width="560" alt="Resultado del análisis: algo alto, 112 % del valor ajustado, con percentiles y rango de negociación">

## Qué hace

- **Lee el anuncio.** Reconoce marca, línea, año, kilometraje y precio en el texto que pegas. Todo pasa en tu navegador.
- **Compara con el mercado.** Muestra mínimo, P25, mediana, P75 y máximo de los anuncios parecidos.
- **Prepara la negociación.** Da apertura, objetivo y techo, y descuenta los papeles pendientes: SOAT, técnico-mecánica e impuestos.
- **Calcula el costo de tenerlo 3 años.** Suma depreciación, combustible, mantenimiento, SOAT, impuesto, técnico-mecánica y traspaso. No incluye seguro todo riesgo.
- **Compara dos ofertas** y revisa primero las banderas rojas de papeles.
- **Trae un catálogo** con foto en todas sus líneas, filtros y presupuesto, más una lista de revisión para ir a ver el vehículo.

![Catálogo de motos con buscador y filtros](docs/img/catalogo.jpg)

<sub>Fotos de la captura: Chanokchon, Pipeafcr, Rainmaker47, Ganesh Mohan T, order_242 from Chile, Alex Blokha y Na-Thur (CC BY-SA), y Rafael Abramoff (Pexels).</sub>

## Los datos

| | Carros | Motos | Total |
|---|---:|---:|---:|
| Anuncios recogidos | 44.132 | 8.153 | **52.285** |
| Anuncios útiles después de limpiar | 38.265 | 5.047 | **43.312** |
| Líneas en el catálogo | 296 | 211 | **507** |
| Versiones con su valor por año | 3.230 | 331 | **3.561** |

Los anuncios son de Mercado Libre y CarroYa, de diciembre de 2026. Se cruzan con dos fuentes públicas: el avalúo oficial del Ministerio de Transporte y las matrículas de Risaralda y Boyacá en datos.gov.co.

Los archivos crudos no están en este repositorio porque traen placas y nombres de vendedores. Aquí solo hay estadísticas y enlaces a fotos.

## Cómo funciona

```mermaid
flowchart LR
  A["52.285 anuncios"] --> B["Reconocer marca, línea y versión"]
  B --> C["Quitar repetidos, 0 km, taxis y precios raros"]
  C --> D["43.312 anuncios útiles"]
  D --> E["Percentiles por línea, versión y año"]
  F["Avalúo oficial y matrículas"] --> G["Catálogo de versiones"]
  E --> H["App en el navegador"]
  G --> H
  H --> I["Veredicto, rango y argumentos"]
```

1. **Comparables.** Busca anuncios de la misma versión y año; si no alcanzan, los de toda la línea. Si hay menos de 8, agrega los de 1 y luego 2 años de diferencia, con el precio llevado al año buscado. Con menos de 5 no da estadística.
2. **Kilometraje.** No descarta anuncios: corrige su precio según cuánto se alejan del recorrido normal.
3. **Oferta.** La apertura es el P25 (nunca menos del 80 % del techo), el techo es la mediana y el objetivo es el punto medio. Si ya piden menos que la mediana, el techo es lo que piden.
4. **Sin anuncios suficientes.** Estima con el avalúo oficial y un factor sacado de anuncios. Si el dato es débil, el veredicto dice que es provisional.

**Qué tan bien acierta.** Al apartar una quinta parte de los anuncios y predecir su precio, el error mediano fue de 6,3 % en carros y 5,9 % en motos. Se midió antes de agregar las últimas líneas del catálogo. El detalle está en [Metodología](docs/METODOLOGIA.md#anuncios-comparables).

## Tecnología

| Parte | Con qué |
|---|---|
| Recolección y unificación de anuncios | Python, httpx y Playwright (esos programas no están en el repositorio) |
| Limpieza, comparables y percentiles | JavaScript, en funciones puras |
| Cruce de precios independiente | Python y Pandas |
| Interfaz | HTML, CSS y JavaScript, sin frameworks ni dependencias |
| Pruebas | 175 con `node:test` y 3 con `unittest` |
| Publicación | Vercel, como página estática |

No tiene backend, cookies ni analítica: lo que escribes se queda en tu navegador. Las únicas conexiones externas son las tipografías de Google y las fotos que se cargan desde otras páginas.

## Cómo correrlo

Necesitas Node 20 o superior para las pruebas y Python 3 para el servidor local. No hay que instalar nada más.

```bash
npm run dev
```

Abre <http://localhost:8123>. Con doble clic en `index.html` no funciona, porque el navegador bloquea los módulos fuera de un servidor.

```bash
npm test
```

```bash
npm run validate
```

## Límites

- **Son precios pedidos, no de cierre.** El precio final de venta puede ser otro y la app no lo mide.
- **Es una foto de diciembre de 2026.** No se actualiza sola.
- **No todas las versiones tienen comparables.** 374 de carros y 59 de motos dependen de la estimación por avalúo.
- **No incluye eléctricos puros,** porque no salen en la tabla de avalúos que uso.
- **Varios parámetros son supuestos.** La app marca cuáles están verificados y cuáles son estimados.
- **Muchas fotos no tienen licencia libre.** Son de otros vehículos de la misma línea, se cargan desde CarroYa u otras páginas y pueden desaparecer.
- **Los portales tienen sus condiciones.** Pueden no permitir este uso de sus anuncios; quien reutilice el proyecto debe revisarlo.

## Cómo está organizado

<details>
<summary>Ver carpetas y archivos</summary>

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
docs/               Metodología, decisiones, guía de edición y capturas
data/               Precios, parámetros, vehículos de entusiasta y créditos de fotos
img/                Fotos
data-templates/     Plantillas para Excel
scripts/            Conversor de CSV y validador
tests/              Pruebas con node:test y unittest
```

</details>

## Decisiones

Las más importantes; la lista completa está en [docs/DECISIONES.md](docs/DECISIONES.md).

- **El impuesto usa el avalúo; el precio, los anuncios.** El avalúo solo sirve para estimar un precio cuando faltan anuncios, y la app lo dice.
- **La mediana y no el promedio,** para que un anuncio con un precio absurdo no mueva el resultado.
- **Sin foto no hay línea.** Una prueba automática impide que entre al catálogo una línea sin foto.
- **Si no reconoce algo, lo deja vacío.** La app no adivina los datos de un anuncio.
- **Sin frameworks,** para que se pueda leer y publicar sin instalar nada.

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

Las fotos de `img/` tienen licencia libre; sus autores están en [`data/fotos.json`](data/fotos.json) y al final de la app.
