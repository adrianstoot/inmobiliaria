# Casa Aura · Mediciones del recorrido

[Volver a la guía](VISITA.md) · [Comparador de 18 vistas](output/playwright/estudio.html)

Chrome sobre Windows con NVIDIA GeForce RTX 2070 y WebGL2 mediante ANGLE / Direct3D 11. Servidor Vite local. En cada pareja la izquierda es la versión anterior a esta pasada de luz y reflejos. La derecha incluye el panorama, el jardín y las superficies pulidas.

La segunda cifra de FPS es 1000 dividido por el percentil 99 del intervalo entre fotogramas, un indicador del 1 % más lento. Se muestrean unos 3,5 segundos por zona con flecha izquierda después de cargar los materiales próximos. Las colisiones pueden detener el desplazamiento antes de terminar el intervalo. Se incluye la distancia efectiva. Son muestras breves con sincronización vertical, sensibles a otras cargas de la GPU.

Las llamadas y los triángulos corresponden al último fotograma medido, incluidos los pasos auxiliares. La columna MiB estima las reservas de texturas y búferes de renderizado mediante texStorage, renderbufferStorage, dimensiones, muestras y mipmaps. Quedan fuera las mallas, programas, memoria interna del controlador y de otras aplicaciones. No representa la VRAM total.

## PC · 1920 × 1080

[Registro anterior](output/playwright/luz-base/report.json) · [Registro nuevo](output/playwright/luz-final/report.json)

Primer fotograma interactivo de la visita directa en 12,22 → 13,19 s. Fin de la carga de detalle en 16,95 → 18,25 s. Se mide desde la preparación de la página de prueba, sin paso por la portada.

| Zona | FPS / bajo antes | FPS / bajo ahora | P99 ms | Llamadas | Triángulos | Texturas | MiB | DPR | Metros |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Salón | 58,1 / 54,6 | 58,3 / 39,2 | 18,3 → 25,5 | 215 → 122 | 1621822 → 1341056 | 147 → 157 | 1953 → 1859 | 1,0 → 1,0 | 6,9 → 6,9 |
| Comedor | 60,1 / 56,5 | 60,0 / 56,8 | 17,7 → 17,6 | 259 → 146 | 1787880 → 1427978 | 151 → 161 | 2083 → 1988 | 1,0 → 1,0 | 5,7 → 5,7 |
| Cocina | 60,2 / 55,9 | 60,2 / 58,8 | 17,9 → 17,0 | 94 → 99 | 547924 → 1268580 | 151 → 161 | 2083 → 1988 | 1,0 → 1,0 | 3,5 → 3,5 |
| Dormitorio | 60,2 / 57,8 | 60,0 / 57,1 | 17,3 → 17,5 | 195 → 111 | 605990 → 304117 | 162 → 171 | 2268 → 2170 | 1,0 → 1,0 | 4,4 → 4,4 |
| Baño | 60,2 / 53,8 | 60,1 / 55,2 | 18,6 → 18,1 | 395 → 109 | 1412602 → 307748 | 164 → 172 | 2167 → 2044 | 1,0 → 1,0 | 0,8 → 0,8 |
| Piscina | 60,1 / 54,6 | 60,1 / 56,5 | 18,3 → 17,7 | 221 → 232 | 1489746 → 3117859 | 164 → 172 | 2231 → 2108 | 1,0 → 1,0 | 7,1 → 7,1 |

Errores de consola o de página en las dos mediciones registradas, 0 y 0. Avisos distintos del compilador, 1 y 1.

## Emulación táctil · 390 × 844 CSS, DPR de dispositivo 2

[Registro anterior](output/playwright/resultado-movil/report.json) · [Registro nuevo](output/playwright/luz-movil/report.json)

Primer fotograma interactivo de la visita directa en 12,37 → 14,15 s. Fin de la carga de detalle en 12,37 → 14,15 s. Se mide desde la preparación de la página de prueba, sin paso por la portada.

| Zona | FPS / bajo antes | FPS / bajo ahora | P99 ms | Llamadas | Triángulos | Texturas | MiB | DPR | Metros |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Salón | 60,0 / 53,5 | 60,3 / 57,8 | 18,7 → 17,3 | 92 → 94 | 505327 → 689528 | 127 → 133 | 495 → 541 | 1,4 → 1,4 | 6,9 → 6,9 |
| Comedor | 60,2 / 56,2 | 60,0 / 55,9 | 17,8 → 17,9 | 105 → 107 | 622045 → 811037 | 128 → 134 | 495 → 541 | 1,4 → 1,4 | 5,7 → 5,7 |
| Cocina | 60,0 / 54,9 | 60,1 / 56,8 | 18,2 → 17,6 | 84 → 87 | 488368 → 698713 | 128 → 134 | 495 → 541 | 1,4 → 1,4 | 3,5 → 3,5 |
| Dormitorio | 60,2 / 58,5 | 60,2 / 58,8 | 17,1 → 17,0 | 75 → 75 | 64507 → 64507 | 137 → 144 | 571 → 595 | 1,4 → 1,4 | 4,4 → 4,4 |
| Baño | 60,1 / 54,6 | 60,2 / 56,5 | 18,3 → 17,7 | 166 → 95 | 162217 → 82229 | 139 → 145 | 579 → 595 | 1,4 → 1,4 | 0,8 → 0,8 |
| Piscina | 60,2 / 57,1 | 60,2 / 55,9 | 17,5 → 17,9 | 189 → 195 | 1412189 → 1796926 | 139 → 145 | 579 → 595 | 1,4 → 1,4 | 7,1 → 7,1 |

Errores de consola o de página en las dos mediciones registradas, 0 y 0. Avisos distintos del compilador, 2 y 2.

## Control del salón al cruzar al comedor

La primera serie de PC se tomó antes de retrasar las subidas 4K durante el desplazamiento. Se conserva para mostrar la caída del percentil bajo. La repetición usa la misma cámara, tecla, resolución e intervalo. El cambio conserva el detalle ya residente durante el cruce y solicita el nuevo al detenerse o al cumplirse el plazo de carga. El retoque del encuentro entre mar y rocas también es posterior a la serie general.

[Repetición con eventos de cámara](output/playwright/control-luz/report.json) · 60,1 FPS / 58,8 FPS bajos · P99 de 17,0 ms · 122 llamadas · 1341056 triángulos · 157 texturas · 1859 MiB estimados · DPR 1,0 · 6,90 metros. Primera imagen interactiva en 13,38 s y detalle en 18,41 s. Una repetición aislada no permite atribuir toda diferencia a un único cambio.

## Comprobaciones

En la sesión de PC se detectaron 40 programas con el muestreo de las ventanas, sombras de 4096 px y 4 canales de iluminación local en cada grupo del sofá. La panorámica compuesta mide 4096 × 2048 píxeles. Hay 9 programas con reflejo de aperturas. El reflejo próximo en pantalla está activo. Dimensiones de los mapas activos según el inspector del renderer.

- uSkyVolume · 150 × 48 × 88
- uSunVolume · 150 × 48 × 88
- uSupport · 1152 × 1760 × 1
- uWalls · 1024 × 1344 × 1
- uPortals · 224 × 38 × 134

### Ciclos del selector

[Datos por acabado y precio](output/playwright/finishes.json)

| Perfil | Opciones | Recarga | Geometrías / texturas / programas en cada ciclo |
|---|---:|---|---|
| PC | 36 | Correcta | 122 / 175 / 77 → 122 / 175 / 77 → 122 / 175 / 77 |
| Táctil | 36 | Correcta | 121 / 148 / 74 → 121 / 148 / 74 → 121 / 148 / 74 |

La estabilidad durante tres ciclos y la recarga descarta un crecimiento sostenido visible en esta prueba. No excluye fugas en sesiones prolongadas.

La emulación utiliza la misma gráfica de escritorio con puntero táctil y recursos reducidos. No se ha medido un teléfono físico ni una conexión a Internet.

El controlador emitió avisos X3595 y, en táctil, X4713. Los mensajes completos o sus primeros 200 caracteres están en los registros.
