# Casa Aura · Costa de Sintra

[Visita desde la entrada](http://localhost:5288/) · [Salón hacia el mar](http://localhost:5288/?room=panorama) · [Mirador](http://localhost:5288/?room=deck) · [Sofá](http://localhost:5288/?room=living) · [Dormitorio principal](http://localhost:5288/?room=bed4) · [Película original](http://localhost:5288/film.html)

[Comparador de luz y reflejos](output/playwright/estudio.html) · [Mediciones](MEDICIONES.md) · [Materiales y licencias](ACTIVOS.md) · [Portada y prompt](PORTADA.md)

## Uso

Con el servidor local de Vite en marcha, abre la visita. Para iniciarlo desde esta carpeta usa `npm run dev`. La entrada muestra la ubicación y el acceso al interior. La primera vista mira desde el salón al cabo. En el plano puedes volver al sofá o ir al mirador junto a la piscina.

- Arrastra para mirar y pulsa en el suelo para acercarte. Puedes caminar con WASD, las flechas o el mando táctil. Mayús acelera el paso.
- Abre el plano con M o el minimapa. Elige planta y destino entre 18 vistas. El marcador indica posición y orientación.
- En Acabados puedes elegir la hora y combinar nueve grupos de materiales. Los importes en euros son suplementos orientativos por acabado. El total expresa la suma de las opciones, sin precio de compra. Restablecer devuelve el conjunto inicial.
- La ayuda ofrece control opcional de ratón. Si el navegador bloquea el puntero, sigue disponible el arrastre.

## Parcela y entorno

El mapa usa la ortofoto 2025 de la Direção-Geral do Território. El terreno propuesto en 38.830778, −9.468410 es una simulación. Los edificios y caminos proceden de OpenStreetMap con alturas aproximadas. El [KMZ](public/assets/aura-sintra.kmz) contiene un modelo a escala de la implantación y los volúmenes próximos. Se verificaron coordenadas, polígonos y modelo mediante [lectura del archivo](output/playwright/site/kmz.json). Queda sin comprobar su aspecto en Google Earth Pro.

La portada es una ilustración de proyecto creada con ImageGen. La vista desde la casa emplea una [fotografía 360° de Sintra de 2018](public/licenses/Sintra.txt), tomada a unos 6,4 km del punto elegido. Se conserva la proyección angular equirectangular del original LDR de 8000 × 4000, con horizonte y azimut ajustados a la casa. El encuadre es artístico. La vista de una finca concreta requeriría una toma en el lugar y a la altura de sus ventanas.

La fotografía alimenta el paisaje, el cristal y los reflejos de las estancias. Se combina en GPU con cielos HDR de Poly Haven, mar animado, terreno y vegetación en primer plano. La dirección del sol se reserva en la composición para que la fotografía no lo oculte. La esfera se carga a 2048 × 1024 y pasa a 4096 × 2048 en escritorio. Si falla la foto, se conserva el cielo HDR. Las laderas distantes carecen de paralaje propio. El enlace entre terreno, costa y océano es aproximado y puede apreciarse en ángulos rasantes.

## Inspección y cambios

El [diagnóstico de mallas](output/playwright/diagnosis/report.json) recoge atributos, mapas, escala y opciones. La segunda coordenada UV reutilizaba la primera. No es un desplegado único para hornear luz. En el recorrido la iluminación precalculada se consulta en coordenadas del mundo y mediante atributos de vértice. El [registro actualizado](output/playwright/luz-final/report.json) permite comprobar los programas y texturas cargados.

- Se conservaron las superficies escaneadas útiles, los muebles y las posiciones. Se ajustaron veta, orientación, escala y barniz del nogal. La piedra combina desplazamientos de la misma muestra para albedo, normal y canales escalares. El sofá tiene asientos, costuras y compresión modelados. Los cojines conservan el patrón de las piezas y usan tela escaneada con escala métrica. Los acabados y sus importes están en [catalog.js](src/world/catalog.js).
- La luz del cielo y los rebotes del sol se almacenan por separado. Se calcula la fracción visible de los ventanales en una rejilla de 224 × 38 × 134. Hay contactos específicos para suelo, mesas, paredes y textiles. Las sondas de reflexión se actualizan por estancia y al modificar acabados. El cambio de albedo modifica el rebote de forma aproximada. Mover muebles, tabiques o ventanas exige actualizar el cálculo estático.
- Esmalte, piedra, vidrio y metal responden a la dirección de la mirada. Se proyectan las ventanas y luminarias sobre los materiales pulidos. Los reflejos próximos de encimeras y mesas usan la profundidad visible a media resolución en ordenador. Fuera de pantalla y en el perfil táctil se usan sondas. El vidrio de fachada emplea Fresnel y el espejo del baño usa una cámara reflejada. Los frascos ámbar emplean transparencia simple para evitar una segunda pasada de refracción.
- Los atlas del hogar se derivan de una [llama filmada](public/licenses/Fire.txt). Se reproducen sobre capas curvas con desfases y profundidad, tres en escritorio y dos en táctil. Se modulan el centro y la intensidad de la fuente cálida. La ventana del hogar limita la luz que recibe la pared. El movimiento de la llama es periódico y su iluminación no simula la combustión volumétrica.
- Se emplea color sRGB para albedo y emisión, datos lineales para rugosidad, oclusión y normales, acumulación en HDR y una conversión AgX a pantalla. Hay sombras filtradas, N8AO, bloom limitado y hasta 16 muestras temporales al detener la cámara en escritorio. El perfil táctil usa FXAA. El detalle se adapta por estancia y resolución con un máximo de ocho conjuntos de alta resolución activos. Se conservó WebGL2 y el formato de texturas WebP del proyecto. No se añadió un transcodificador KTX2.

## Reproducción de las pruebas

Con el servidor en el puerto 5288, `node scripts/study.mjs nueva-muestra` genera capturas en las mismas posiciones, inventario de mallas y seis tramos en movimiento. Usa un nombre nuevo para conservar las referencias. Con `node scripts/study.mjs nueva-muestra-tactil mobile` se prueba el perfil táctil en Chrome. Para comparar rendimiento, ejecuta las mediciones de una en una. El [comparador](output/playwright/estudio.html) usa exclusivamente capturas de la web. Las imágenes de partida están en `luz-base` y las actuales en `luz-final`.

- `node scripts/verify-assets.mjs` comprueba recursos, dimensiones y datos de luz. `node scripts/sintra.mjs` comprueba la huella del original de la panorámica antes de obtener las versiones web.
- `node scripts/test-finishes.mjs` comprueba las 36 opciones en mallas reales, precios, ciclos y recarga. `node scripts/measurements.mjs` resume los registros.
- `npm run test:tour`, `node scripts/test-site.mjs` y `npm run test:film` prueban la navegación, la parcela y la película. `npm run build` genera la versión de producción y `npm run test:build` verifica la visita, las comparativas y la reproducción de vídeo.

Para reconstruir el cálculo de luz con el entorno de cálculo original, exporta la escena con `node scripts/export-room.mjs`. Los cálculos de volumen, tapicería, visibilidad, contactos, paredes y aperturas están en `scripts/bounce.py`, `upholstery.py`, `window.py`, `clothlight.py`, `contacts.py`, `irradiance.py` y `portals.py`. Los resultados binarios ya están incluidos en la visita. El cálculo es estático y se concibió para el mobiliario y la luz de día actuales.

