// Offline preparation. Only the derived assets under public/ are used at runtime.
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { NodeIO, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, dedup, prune, textureCompress, simplify, weld } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { unzipSync } from 'fflate'
import sharp from 'sharp'
const includeTextures=process.argv.includes('--cc0-textures')
const sources = 'output/source'
const assets = 'public/assets'
const headers = {'User-Agent':'Aura-local-preparation/1.0 (offline home-tour study)'}
const textures = {
 oak:'oak_wood_planks',walnut:'american_walnut_veneer',travertine:'Travertine009',limestone:'rustic_stone_wall_02',
 linen:'rough_linen',boucle:'knitted_fleece',wool:'poly_wool_herringbone',leather:'brown_leather',limewash:'white_stucco',
 slab:'Travertine003',rock:'rock_face_03',ground:'grass_ground',bronze:'Metal051B',render:'brushed_concrete_04',bark:'pine_bark',
 smoked:'smoked_walnut_veneer',pale:'white_oak_veneer',clay:'clay_plaster',dark:'Travertine007',weave:'wool_boucle',
}
const models = ['throw_pillows_01','mid_century_lounge_chair','potted_plant_02','ceramic_vase_04','lemon','wooden_bowl_01','potted_plant_01','island_tree_01','grass_medium_01','shrub_04','shrub_02','grass_medium_02','modern_arm_chair_01']
const skies = {day:'qwantani_late_afternoon_puresky',sunset:'qwantani_sunset_puresky',blue:'qwantani_dusk_2_puresky'}
const sha = data=>createHash('sha256').update(data).digest('hex')
const md5 = data=>createHash('md5').update(data).digest('hex')
async function file(name,meta){
 const valid = b=>b?.length>0 && (!meta.size||b.length===meta.size) && (!meta.md5||md5(b)===meta.md5)
 const cached=await readFile(name).catch(()=>null)
 if(valid(cached))return cached
 await mkdir(path.dirname(name),{recursive:true})
 for(let i=0;i<4;i++)try{
   const r=await fetch(meta.url,{headers,signal:AbortSignal.timeout(120000)})
   if(!r.ok)throw Error(r.status+' '+meta.url)
   const buf=Buffer.from(await r.arrayBuffer())
   if(!valid(buf))throw Error('Integrity: '+meta.url+' '+buf.length)
   await writeFile(name,buf)
   return buf
 }catch(e){if(i===3)throw e;await new Promise(r=>setTimeout(r,1500*(i+1)))}
}
async function metadata(id){
 return JSON.parse(await file(sources+'/'+id+'.json',{url:'https://api.polyhaven.com/files/'+id}))
}
const outputs=[]
async function record(id,kind,paths,stats={}){
 const files={}
 for(const p of paths){
  const b=await readFile(p)
  if(!b.length)throw Error(p)
  files[p.slice(assets.length+1)]={bytes:b.length,sha256:sha(b)}
 }
 outputs.push({id,kind,license:'CC0-1.0',source:(/^(Travertine|Metal)/.test(id)?'https://ambientcg.com/a/':'https://polyhaven.com/a/')+id,...stats,files})
 console.log(id,stats)
}
async function sky([key,id]){
 const hdri=(await metadata(id)).hdri
 const paths=[]
 for(const res of ['1k','4k']){
  const name=assets+'/sky/'+key+'-'+res+'.hdr'
  const buf=await file(name,hdri[res].hdr)
  if(!buf.subarray(0,20).toString().includes('RADIANCE')) throw Error(name)
  paths.push(name)
 }
 await record(id,'HDRI',paths)
}
async function material([key,id]){
 const input={}
 if(/^(Travertine|Metal)/.test(id)){
  const name=id+'_4K-JPG.zip'
  const packed=await file(sources+'/'+name,{url:'https://ambientcg.com/get?file='+name})
  const zip=unzipSync(packed)
  const get=map=>Object.entries(zip).find(([f])=>f.endsWith('_'+map+'.jpg'))?.[1]
  input.base=get('Color')
  input.normal=get('NormalGL')
  const grey=async (name,fallback)=>get(name)?sharp(get(name)).greyscale().raw().toBuffer():Buffer.alloc(4096*4096,fallback)
  const ao=await grey('AmbientOcclusion',255),rough=await grey('Roughness',185)
  input.arm=await sharp(ao,{raw:{width:4096,height:4096,channels:1}}).joinChannel(rough,{raw:{width:4096,height:4096,channels:1}}).joinChannel(rough,{raw:{width:4096,height:4096,channels:1}}).png().toBuffer()
 }else{
  const data=await metadata(id)
  for(const [role,idMap] of Object.entries({base:'Diffuse',normal:'nor_gl',arm:'arm',...(['limestone','rock'].includes(key)?{height:'Displacement'}:{})})){
    const map=data[idMap]?.['4k']
    if(!map)throw Error(id+' missing '+idMap)
    input[role]=await file(sources+'/'+id+'-'+role+'.jpg',map.jpg||map.png)
  }
 }
 const paths=[]
 for(const [role,b] of Object.entries(input)){
  if(!b)throw Error(id+' missing '+role)
  const meta=await sharp(b).metadata()
  if(Math.max(meta.width,meta.height)<4000)throw Error(id+' '+role+' too small')
  for(const size of [4096,1024]){
    const name=assets+'/textures/'+key+'-'+role+'-'+size+'.webp'
    if((key==='bronze'&&process.argv.includes('--metal'))||!(await stat(name).catch(()=>null))?.size){
      let img=sharp(b).resize(size,size,{fit:'fill'})
      if(role==='base'&&['linen','wool','boucle','bronze','weave'].includes(key)){
        // Preserve the scanned weave and remap dye independently.
        const {channels}=await sharp(b).resize(128).greyscale().png().toBuffer().then(v=>sharp(v).stats())
        const gain=Math.min(2.2,75/Math.max(35,channels[0].mean))
        img=img.greyscale().linear(gain,204-channels[0].mean*gain)
      }
      await img.webp({quality:role==='base'?90:94,effort:3}).toFile(name)
    }
    const check=await sharp(name).metadata()
    if(check.width!==size||check.height!==size)throw Error(name)
    paths.push(name)
  }
 }
 await record(id,'PBR',paths,{key})
}
// The leather shell carries the maker's multi-material UV atlas. Its
// 4K set is streamed with the upholstery when entering the living room.
async function chairAtlas(id,part){
 const files=(await metadata(id)).gltf['4k'].gltf.include
 const buffers=[]
 for(const key of ['diff','nor_gl','arm']){
   const fileName=part+'_'+key+'_4k.jpg'
   const buf=await file(sources+'/chairs/'+fileName,files['textures/'+fileName])
   const {width,height}=await sharp(buf).metadata()
   if(Math.max(width,height)!==4096)throw Error('Missing 4K '+fileName)
   buffers.push(await sharp(buf).webp({quality:key==='diff'?92:94,effort:2}).toBuffer())
 }
 const header=Buffer.alloc(16)
 header.write('AURA')
 buffers.forEach((b,i)=>header.writeUInt32LE(b.length,4+i*4))
 const path=assets+'/models/'+part+'-4096.aura'
 await writeFile(path,Buffer.concat([header,...buffers]))
 await record(id,'Atlas 4K',[path],{part})
}
async function model(id){
 const g=(await metadata(id)).gltf['1k'].gltf
 const dir=sources+'/'+id+'/'
 await file(dir+'model.gltf',g)
 for(const [uri,meta] of Object.entries(g.include)){
   if(path.resolve(dir,uri).startsWith(path.resolve(dir)+path.sep))await file(dir+uri,meta)
   else throw Error('Invalid include '+uri)
 }
 const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder})
 const doc=await io.read(dir+'model.gltf')
 const root=doc.getRoot()
 const tris=()=>root.listMeshes().reduce((n,m)=>n+m.listPrimitives().reduce((a,p)=>a+(p.getIndices()||p.getAttribute('POSITION')).getCount()/3,0),0)
 const original=tris()
 const max=id==='island_tree_01'?48000:id.startsWith('shrub')?6100:/(lemon|bowl|vase|grass)/.test(id)?5000:36000
 await doc.transform(dedup(),prune(),weld())
 if(original>max)await doc.transform(simplify({simplifier:MeshoptSimplifier,ratio:max/original,error:0.003}))
 await doc.transform(textureCompress({encoder:sharp,targetFormat:'webp',resize:[id==='lemon'?256:1024,id==='lemon'?256:1024],quality:85}),meshopt({encoder:MeshoptEncoder,level:'medium'}))
 const name=assets+'/models/'+id+'.glb'
 await io.write(name,doc)
 await record(id,'GLB',[name],{triangles:Math.round(tris()),original,meshes:root.listMeshes().length,materials:root.listMaterials().length,textures:root.listTextures().length,clips:root.listAnimations().length,bounds:getBounds(root.listScenes()[0])})
}
await Promise.all([MeshoptEncoder.ready,MeshoptSimplifier.ready])
for(const dir of [...(includeTextures?['textures']:[]),'models','sky'])await mkdir(assets+'/'+dir,{recursive:true})
const failures=[]
async function pool(items,processOne){
 const queue=items.slice()
 await Promise.all([1,2].map(async()=>{while(queue.length){
   const item=queue.shift()
   try{await processOne(item)}catch(e){console.error('Failed',item,e);failures.push(item)}
 }}))
}
if(process.argv.includes('--shrubs')){
 const current=JSON.parse(await readFile(assets+'/cc0.json'))
 outputs.push(...current.filter(x=>!x.id.startsWith('shrub_')&&x.id!=='grass_medium_02'))
 await pool(['shrub_04','shrub_02','grass_medium_02'],model)
}else{
await Promise.all([pool(includeTextures?Object.entries(textures):[],material),pool(models,model),pool(Object.entries(skies),sky)])
await chairAtlas('mid_century_lounge_chair','mid_century_lounge_chair')
await chairAtlas('modern_arm_chair_01','modern_arm_chair_01_pillow')
}
if(failures.length)throw Error('Failed: '+failures.join(', '))
await writeFile(assets+'/cc0.json',JSON.stringify(outputs.sort((a,b)=>a.id.localeCompare(b.id)),null,2))
