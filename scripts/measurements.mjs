import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const root='output/playwright/'
const read=async folder=>JSON.parse(await readFile(root+folder+'/report.json','utf8'))
const titles={living:'Salón',dining:'Comedor',kitchen:'Cocina',bed4:'Dormitorio',bath4:'Baño',pool:'Piscina'}
const dec=(n,d=1)=>n.toFixed(d).replace('.',',')
const out=['# Casa Aura · Mediciones del recorrido','',
'[Volver a la guía](VISITA.md) · [Comparador de 18 vistas](output/playwright/estudio.html)','',
'Chrome sobre Windows con NVIDIA GeForce RTX 2070 y WebGL2 mediante ANGLE / Direct3D 11. Servidor Vite local. En cada pareja la izquierda es la versión anterior a esta pasada de luz y reflejos. La derecha incluye el panorama, el jardín y las superficies pulidas.','',
'La segunda cifra de FPS es 1000 dividido por el percentil 99 del intervalo entre fotogramas, un indicador del 1 % más lento. Se muestrean unos 3,5 segundos por zona con flecha izquierda después de cargar los materiales próximos. Las colisiones pueden detener el desplazamiento antes de terminar el intervalo. Se incluye la distancia efectiva. Son muestras breves con sincronización vertical, sensibles a otras cargas de la GPU.','',
'Las llamadas y los triángulos corresponden al último fotograma medido, incluidos los pasos auxiliares. La columna MiB estima las reservas de texturas y búferes de renderizado mediante texStorage, renderbufferStorage, dimensiones, muestras y mipmaps. Quedan fuera las mallas, programas, memoria interna del controlador y de otras aplicaciones. No representa la VRAM total.','']
for(const [title,pre,post] of [['PC · 1920 × 1080','luz-base','luz-final'],['Emulación táctil · 390 × 844 CSS, DPR de dispositivo 2','resultado-movil','luz-movil']]){
  const a=await read(pre),b=await read(post)
  for(const record of [a,b]){assert.deepEqual(record.errors,[]);assert.equal(record.samples.length,6)}
  out.push('## '+title,'','[Registro anterior]('+root+pre+'/report.json) · [Registro nuevo]('+root+post+'/report.json)','',
    'Primer fotograma interactivo de la visita directa en '+dec(a.first/1000,2)+' → '+dec(b.first/1000,2)+' s. Fin de la carga de detalle en '+dec(a.detail/1000,2)+' → '+dec(b.detail/1000,2)+' s. Se mide desde la preparación de la página de prueba, sin paso por la portada.','',
    '| Zona | FPS / bajo antes | FPS / bajo ahora | P99 ms | Llamadas | Triángulos | Texturas | MiB | DPR | Metros |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
  for(const x of a.samples){
    const y=b.samples.find(d=>d.id===x.id)
    const pair=(key,format=n=>n)=>format(x[key])+' → '+format(y[key])
    const frames=s=>dec(s.fps)+' / '+dec(s.low)
    out.push('| '+[titles[x.id],frames(x),frames(y),pair('p99',dec),pair('calls'),pair('triangles'),pair('textures'),pair('MiB'),pair('dpr',dec),pair('distance',dec)].join(' | ')+' |')
  }
  out.push('','Errores de consola o de página en las dos mediciones registradas, '+a.errors.length+' y '+b.errors.length+'. Avisos distintos del compilador, '+a.warnings.length+' y '+b.warnings.length+'.','')
}
const a=await read('luz-final')
const repeat=await read('control-luz').catch(()=>null)
if(repeat){
  assert.deepEqual(repeat.errors,[])
  const q=repeat.samples[0]
  assert.equal(q.id,'living')
  out.push('## Control del salón al cruzar al comedor','',
    'La primera serie de PC se tomó antes de retrasar las subidas 4K durante el desplazamiento. Se conserva para mostrar la caída del percentil bajo. La repetición usa la misma cámara, tecla, resolución e intervalo. El cambio conserva el detalle ya residente durante el cruce y solicita el nuevo al detenerse o al cumplirse el plazo de carga. El retoque del encuentro entre mar y rocas también es posterior a la serie general.','',
    '[Repetición con eventos de cámara](output/playwright/control-luz/report.json) · '+dec(q.fps)+' FPS / '+dec(q.low)+' FPS bajos · P99 de '+dec(q.p99)+' ms · '+q.calls+' llamadas · '+q.triangles+' triángulos · '+q.textures+' texturas · '+q.MiB+' MiB estimados · DPR '+dec(q.dpr)+' · '+dec(q.distance,2)+' metros. Primera imagen interactiva en '+dec(repeat.first/1000,2)+' s y detalle en '+dec(repeat.detail/1000,2)+' s. Una repetición aislada no permite atribuir toda diferencia a un único cambio.','')
}
const f=JSON.parse(await readFile(root+'finishes.json','utf8'))
out.push('## Comprobaciones','','En la sesión de PC se detectaron '+a.materials.transportPrograms+' programas con el muestreo de las ventanas, sombras de '+a.materials.shadow+' px y '+a.materials.fabricChannels[0]+' canales de iluminación local en cada grupo del sofá. La panorámica compuesta mide '+a.materials.panorama.join(' × ')+' píxeles. Hay '+a.materials.reflectionPrograms+' programas con reflejo de aperturas. El reflejo próximo en pantalla está '+(a.materials.contactReflection?'activo':'inactivo')+'. Dimensiones de los mapas activos según el inspector del renderer.','')
for(const [key,dims] of Object.entries(a.materials.lightFields))out.push('- '+key+' · '+dims.join(' × '))
out.push('','### Ciclos del selector','','[Datos por acabado y precio](output/playwright/finishes.json)','','| Perfil | Opciones | Recarga | Geometrías / texturas / programas en cada ciclo |','|---|---:|---|---|')
for(const k of ['desktop','touch']){
  const t=f[k]
  assert.equal(t.changes.length,36)
  assert.ok(t.reloaded)
  out.push('| '+(k==='desktop'?'PC':'Táctil')+' | '+t.changes.length+' | '+(t.reloaded?'Correcta':'Pendiente')+' | '+t.cycles.map(q=>[q.geometries,q.textures,q.programs].join(' / ')).join(' → ')+' |')
}
assert.deepEqual(f.errors,[])
out.push('','La estabilidad durante tres ciclos y la recarga descarta un crecimiento sostenido visible en esta prueba. No excluye fugas en sesiones prolongadas.','',
'La emulación utiliza la misma gráfica de escritorio con puntero táctil y recursos reducidos. No se ha medido un teléfono físico ni una conexión a Internet.','',
'El controlador emitió avisos X3595 y, en táctil, X4713. Los mensajes completos o sus primeros 200 caracteres están en los registros.','')
await writeFile('MEDICIONES.md',out.join('\n'))

