import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const root='public/assets/'
const fab=JSON.parse(await readFile(root+'surfaces/materials.json'))
const cc0=JSON.parse(await readFile(root+'cc0.json'))
const source=JSON.parse(await readFile('scripts/fab-sources.json'))
const lines=['# Activos de AURA','','## Superficies de Quixel Megascans','',
  'Se adquirieron 23 recursos gratuitos con [Fab Standard License](https://www.fab.com/eula). El proyecto usa 22. El acabado alternativo feature queda de reserva. Los ZIP fuente se conservan fuera de la web. Los paquetes de la aplicación combinan color, normal y canales escalares en WebP. No se deben ofrecer como una biblioteca independiente.','',
  'Los canales de cada original aparecen en la tabla. El empaquetado usa oclusión o cavidad en rojo, rugosidad en verde y altura en azul, cuando está disponible. Si falta un canal de oclusión se usa blanco y si falta altura se usa un valor neutro. Los canales ORM se separan por componente. Para el metal cepillado se han derivado el tinte y la normal del mapa de rugosidad y se ha usado una oclusión neutra.','',
  '| Material | Descarga de Fab | Resolución | Canales de origen |','|---|---|---|---|']
let total=0,n=0
const check=async (name,meta)=>{
 const b=await readFile(root+name)
 assert.ok(b.length>0&&b.length===meta.bytes,name)
 assert.equal(createHash('sha256').update(b).digest('hex'),meta.sha256,name)
 n++;total+=b.length
 return b
}
async function inspect(b,w,h){
 assert.equal(b.toString('ascii',0,4),'AURA')
 let at=16
 for(const offset of [4,8,12]){
   const len=b.readUInt32LE(offset)
   const meta=await sharp(b.subarray(at,at+len)).metadata()
   assert.equal(meta.format,'webp')
   assert.equal(meta.width,w);assert.equal(meta.height,h)
   at+=len
 }
 assert.equal(at,b.length)
}
for(const [k,s] of Object.entries(source)){
 const m=fab[k]
 assert.equal(m.url,s.url);assert.equal(m.sourceSHA256,s.sourceSHA256)
 for(const size of [1024,4096]){
   const b=await check('surfaces/'+k+'-'+size+'.aura',m[size])
   await inspect(b,m.width*size/4096,m.height*size/4096)
 }
 lines.push('| '+k+' | ['+s.archive.replace(/_4k.*$/,'').replaceAll('_',' ')+']('+s.url+') | '+m.width+' × '+m.height+' | '+m.channels.join(', ')+' |')
}
lines.push('','## Modelos y entornos','','Los modelos y panoramas proceden de [Poly Haven](https://polyhaven.com/license/) bajo CC0 1.0. Las dos butacas conservan el atlas UV de su modelo y tienen una versión 4K. Otros accesorios y plantas mantienen la textura propia optimizada. Los cojines importados se han retapizado con los tejidos de Fab.','','| Tipo | Ficha | Tamaño local |','|---|---|---|')
for(const a of cc0){
 let bytes=0
 for(const [name,data] of Object.entries(a.files)){
   const b=await check(name,data)
   bytes+=b.length
   if(a.kind==='GLB')assert.equal(b.toString('ascii',0,4),'glTF')
   if(a.kind==='Atlas 4K')await inspect(b,4096,4096)
   if(a.kind==='HDRI')assert.ok(b.toString('ascii',0,256).includes(name.includes('4k')?'4096':'1024'))
 }
 lines.push('| '+a.kind+' | ['+a.id+']('+a.source+') | '+(bytes/1e6).toFixed(2)+' MB |')
}
const legacy=await readFile('output/source/cc0-original.json','utf8').then(JSON.parse).catch(()=>[])
if(legacy.length){
 lines.push('','## Estudios de materiales CC0','','La selección inicial se conserva en output/source/cc0-textures y se excluye de la carga web. Se puede regenerar con el parámetro `--cc0-textures`. Se aplican las licencias CC0 de [Poly Haven](https://polyhaven.com/license/) y [ambientCG](https://docs.ambientcg.com/license/).','')
 for(const a of legacy.filter(a=>a.kind==='PBR'))lines.push('- ['+a.id+']('+a.source+')')
}
for(const [name,count] of [['sky',2534400],['bounce',2534400],['contact',2027520],['upholstery',671768],['window',671768],['penumbra',1474560],['tables',552960],['elevations',2752512],['clothlight',1343536],['portals',2281216]]){
 const b=await readFile(root+name+'.bin')
 assert.equal(b.length,count)
}
await mkdir('public/licenses',{recursive:true})
for(const [dir,name] of [['@fontsource-variable/manrope','Manrope'],['@fontsource/cormorant-garamond','Cormorant'],['n8ao','N8AO'],['three','Three'],['meshoptimizer','Meshoptimizer']]){
 await copyFile('node_modules/'+dir+'/LICENSE'+(dir==='meshoptimizer'?'.md':''),'public/licenses/'+name+'.txt')
}
lines.push('','## Otras licencias','','Manrope y Cormorant Garamond usan SIL Open Font License 1.1. Las licencias de las fuentes, Three.js, Meshoptimizer y N8AO se incluyen en public/licenses. Se conserva THIRD_PARTY_NOTICES.md.','','## Integridad','','Se verificaron '+n+' archivos con tamaño y SHA-256, además de los diez volúmenes o mapas de iluminación. El conjunto verificado ocupa '+(total/1e6).toFixed(2)+' MB. La descarga de cada sesión depende del recorrido. Los manifiestos de integridad están en public/assets/cc0.json y public/assets/surfaces/materials.json.','')
lines.push('## Fuego y parcela','','Los dos atlas de llama y la curva de intensidad adaptan [Kaminfeuer de Larvis](https://commons.wikimedia.org/wiki/File:Kaminfeuer.webm) bajo [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Véase [Fire.txt](public/licenses/Fire.txt). El material adaptado conserva esa licencia.','',
'Fonte: Direção-Geral do Território (DGT). [Ortofotos 2025 de Portugal Continental](https://snig.dgterritorio.gov.pt/rndg/srv/api/records/96d83932-f957-40d6-a2ea-3a25751c4b2d) bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). El mapa muestra una ventana de la ortofoto con contraste ajustado en CSS y superpone una parcela simulada. La portada es una interpretación generada de la costa y la propuesta, no una fotografía del inmueble. Se conserva el [prompt](PORTADA.md).','',
'Datos de calles y edificios © [OpenStreetMap y colaboradores](https://www.openstreetmap.org/copyright). El [extracto adaptado](public/assets/sintra.json) con coordenadas locales, trazados y alturas orientativas se ofrece bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).','')
for(const [size,key] of [[4096,'4k'],[2048,'2k']]){
 const meta=await sharp(root+'sky/sintra-'+key+'.webp').metadata()
 assert.equal(meta.width,size)
 assert.equal(meta.height,size/2)
 assert.equal(meta.format,'webp')
}
assert.match(await readFile('public/licenses/Sintra.txt','utf8'),/17213f0f-0387-47f9-a366-fe7cc28d6528/)
lines.push('## Paisaje de Sintra','','La [panorámica de 2018](https://panoramax.ign.fr/api/pictures/17213f0f-0387-47f9-a366-fe7cc28d6528/hd.jpg) de Panoramax es una fotografía esférica LDR de 8000 × 4000 tomada a 6,4 km de la parcela de demostración. [Autor, fecha y licencia abierta Etalab 2.0](public/licenses/Sintra.txt). Se verificaron las versiones WebP de 4096 × 2048 y 2048 × 1024. El cielo HDR y el océano se calculan aparte. El montaje es una aproximación paisajística.','')
await writeFile('ACTIVOS.md',lines.join('\n'))
console.log(n,'valid files,',total,'bytes, plus lighting data')
