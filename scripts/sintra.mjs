// Photographic panorama, kept in its native equirectangular projection.
import fs from 'node:fs/promises'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
const id='17213f0f-0387-47f9-a366-fe7cc28d6528'
const url='https://panoramax.ign.fr/api/pictures/'+id+'/hd.jpg'
const file='output/source/sintra-sphere.jpg'
const bytes=await fs.readFile(file).catch(async()=>{
  const r=await fetch(url)
  if(!r.ok)throw Error('Panoramax '+r.status)
  return Buffer.from(await r.arrayBuffer())
})
if(createHash('sha256').update(bytes).digest('hex')!=='bb60e0497c40e38b9681b0dc046b6c9ef90314e2143e05e1b70ea41f9652a9e6')throw Error('Cambió el original de Panoramax')
await fs.mkdir('output/source',{recursive:true})
await fs.writeFile(file,bytes)
for(const [size,key] of [[4096,'4k'],[2048,'2k']]){
 const output='public/assets/sky/sintra-'+key+'.webp'
 await sharp(bytes).resize(size).webp({quality:94,effort:5}).toFile(output)
 const {width,height}=await sharp(output).metadata()
 console.log(output,width,height,(await fs.stat(output)).size)
}

