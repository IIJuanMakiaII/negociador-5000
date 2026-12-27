# Cómo editar los datos y publicar una copia

[Volver al README](../README.md)

## Actualizar un precio puntual con la plantilla de Excel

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
