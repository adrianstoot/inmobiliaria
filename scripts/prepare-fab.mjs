// Prepare acquired Fab downloads privately. Source archives never enter Vite's public directory.
import sharp from 'sharp'
import {unzipSync} from 'fflate'
import {readFile,mkdir,readdir,writeFile,stat} from 'node:fs/promises'
import {createHash} from 'node:crypto'
const home='output/source'
const target='public/assets/surfaces'
await mkdir(target,{recursive:true})
const hash=b=>createHash('sha256').update(b).digest('hex')
const swatches={
  wool:[199,184,159],boucle:[226,222,212],linen:[241,238,231],weave:[168,161,150],
  bronze:[201,198,193],leather:[153,83,47],oak:[172,137,102],walnut:[123,87,58],
  limewash:[212,204,192],paint:[227,221,210],travertine:[208,191,165],limestone:[184,166,135],
  ledge:[165,150,129],feature:[168,151,126],pale:[198,177,150],clay:[218,203,180],slab:[191,177,157],smoked:[102,78,62],
  dark:[116,112,108],ground:[113,118,71],render:[143,142,135],rock:[120,107,94],bark:[106,82,62]
}
const catalog={}
const inventory=JSON.parse(await readFile(new URL('./fab-sources.json',import.meta.url)))
const sources=(await readdir(home)).filter(n=>/^fab-.*\.zip$/.test(n)).map(n=>n.slice(4,-4))
for(const key of Object.keys(inventory)){
 if(!sources.includes(key))throw Error('Missing local source fab-'+key+'.zip. See scripts/acquire-fab.mjs.')
 const input=home+'/fab-'+key
 const prefix=target+'/'+key
 const info=JSON.parse(await readFile(input+'.json'))
 const known=await readFile(prefix+'.json','utf8').then(JSON.parse).catch(()=>null)
 if(info.url!==inventory[key].url)throw Error('Mismatched listing '+key)
 const valid=async res=>{
   const bytes=await readFile(prefix+'-'+res+'.aura').catch(()=>null)
   return !!bytes?.length&&known?.[res]?.sha256===hash(bytes)
 }
 if(known&&known.url===info.url&&known.sourceSHA256===inventory[key].sourceSHA256&&!process.argv.slice(2).includes(key)&&await valid(1024)&&await valid(4096)){
   catalog[key]=known
   continue
 }
 try{
 const archive=await readFile(input+'.zip')
 if(hash(archive)!==inventory[key].sourceSHA256)throw Error('Source integrity failure')
 const files=unzipSync(archive,{filter:f=>/\.(jpg|png)$/i.test(f.name)})
 const names=Object.keys(files)
 const channel=regex=>files[names.find(f=>regex.test(f))]
 let base=channel(/_(BaseColor|Albedo|B|D)\./i)
 let normal=channel(/_(N|Normal)\./i)
 const orm=channel(/_ORM\./i)
 const height=channel(/_(Displacement|H|Bump)\./i)
 // Fab Brushed Metal provides gloss and roughness only. Derive a
 // low-relief tangent normal from the scanned brushing at native resolution.
 if(key==='bronze'&&!base){
   const image=channel(/_4K_Roughness\./i)
   const {data:d,info:{width:w,height:h}}=await sharp(image).greyscale().raw().toBuffer({resolveWithObject:true})
   const n=Buffer.alloc(w*h*3)
   for(let i=0;i<d.length;i++){
     n[3*i]=128+Math.round(.13*(d[i]-d[i+1]||0))
     n[3*i+1]=128+Math.round(.13*(d[i+w]-d[i]||0))
     n[3*i+2]=254
   }
   normal=await sharp(n,{raw:{width:w,height:h,channels:3}}).png().toBuffer()
   base=await sharp(image).linear(.15,177).toColourspace('srgb').png().toBuffer()
 }
 const color=swatches[key]
 if(!base||!normal||!color)throw Error('Missing input '+names.join(','))
 const {width,height:h}=await sharp(base).metadata()
 if(Math.max(width,h)!==4096)throw Error('Expected 4k input, got '+width+'x'+h)
 const mean=[...await sharp(base).removeAlpha().resize(1,1).toColourspace('srgb').raw().toBuffer()]
 const factor=color.map((n,i)=>n/Math.max(1,mean[i]))
 const gain=factor.map(f=>Math.min(f,2.4))
 const lift=color.map((v,i)=>v-mean[i]*gain[i])
 const role='Fab Standard License'
 const descriptor={...info,license:role,sourceSHA256:hash(archive),width,height:h,channels:names.map(n=>n.split('_').at(-1).split('.')[0]),mean}
 console.log(key,width,h,mean,descriptor.channels)
 // The regular Megascans texture set can contain API-specific normals.
 // Correlate dH/dy of the relief with the green channel to detect the convention.
 let flip=!!orm
 if(height){
   const H=await sharp(height).resize(512,512,{fit:'fill'}).greyscale().raw().toBuffer()
   const N=await sharp(normal).resize(512,512,{fit:'fill'}).extractChannel(1).raw().toBuffer()
   let corr=0
   for(let i=512;i<H.length-512;i++)corr+=(H[i+512]-H[i-512])*(N[i]-128)
   flip=corr<0
 }
 descriptor.flipY=flip
 for(const res of [1024,4096]){
   const w=Math.round(width*res/4096),v=Math.round(h*res/4096)
   const image=b=>sharp(b).resize(w,v,{fit:'fill'}).removeAlpha()
   const mono=async(name,fallback)=>name?image(name).greyscale().raw().toBuffer():Buffer.alloc(w*v,fallback)
   const colors=await image(base).toColourspace('srgb').linear(gain,lift).webp({quality:91,effort:2}).toBuffer()
   const normals=await image(normal).linear([1,flip?-1:1,1],[0,flip?255:0,0]).webp({quality:94,effort:2}).toBuffer()
   const ao=channel(/_AO\./i)||channel(/_Cavity\./i)
   const rough=channel(/_4K_Roughness\./i)
   if(!rough&&!orm)throw Error('No roughness')
   const [R,G,B]=await Promise.all([orm?image(orm).extractChannel(0).raw().toBuffer():mono(ao,255),
     orm?image(orm).extractChannel(1).raw().toBuffer():mono(rough,170),mono(height,128)])
   const packed=Buffer.allocUnsafe(w*v*3)
   const meanR=G.reduce((s,n)=>s+n,0)/G.length
   const roughness={oak:112,bronze:136,walnut:144,leather:152,smoked:130,pale:123,travertine:52,slab:69,dark:76}[key]
   for(let i=0;i<R.length;i++){
     packed[i*3]=R[i]
     packed[i*3+1]=roughness?Math.min(255,Math.max(12,Math.round(roughness+(G[i]-meanR)*.86))):G[i]
     packed[i*3+2]=B[i]
   }
   const arm=await sharp(packed,{raw:{width:w,height:v,channels:3}}).webp({quality:93,effort:2}).toBuffer()
   const header=Buffer.alloc(16)
   header.write('AURA')
   header.writeUInt32LE(colors.length,4)
   header.writeUInt32LE(normals.length,8)
   header.writeUInt32LE(arm.length,12)
   const data=Buffer.concat([header,colors,normals,arm])
   await writeFile(prefix+'-'+res+'.aura',data)
   descriptor[res]={bytes:data.length,sha256:hash(data)}
   if(res===1024)await sharp(colors).resize(160,160,{fit:'cover'}).jpeg().toFile('output/'+key+'.jpg')
 }
 await writeFile(prefix+'.json',JSON.stringify(descriptor))
 catalog[key]=descriptor
 }catch(e){console.error('Failed',key,e.message);process.exitCode=1}
}
if(!process.exitCode)await writeFile(target+'/materials.json',JSON.stringify(catalog,null,2))

