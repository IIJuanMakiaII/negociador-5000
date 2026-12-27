# Decisiones y supuestos

Lo que hubo que decidir porque el encargo no lo definía, y por qué. [Volver al README](../README.md)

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
- **Precio de mercado: factor por versión o línea.** Al principio no se ajustaba por año porque el promedio casi no mejoraba; se agregó después, porque sí corrige los años que quedaban lejos. Ver "Precio de mercado estimado" en [Metodología](METODOLOGIA.md#precio-de-mercado-estimado).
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
