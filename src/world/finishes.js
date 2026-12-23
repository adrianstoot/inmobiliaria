import {catalog} from './catalog.js'
import * as T from 'three'

const keys='oak walnut travertine limestone linen boucle wool leather limewash slab rock ground bronze render bark smoked pale clay dark weave paint ledge'.split(' ')
const views={
  living:['boucle','floorOak','wallTravertine','hearthStone','linenClay','walnut','accentWall','duvet','linenCharcoal','mid_century_lounge_chair'],
  kitchen:['counter','accentWall','walnut','floorOak','bronzeInterior','cognac','soffit','boucle'],
  bed:['duvet','throw','boucleDark','walnut','floorOak','linenClay','cognac','modern_arm_chair_01_pillow'],
  hall:['wallTravertine','walnut','floorOak','cognac','bronze','plaster'],
  bath:['slab','walnut','bronzeInterior','towel','slabDark','plaster'],
  outside:['travertine','limestone','wool','teak','rock','ground'],
  garden:['rock','ground','limestone','bark','oak','bronze']
}
export function zone({x,z,level}){
  if(level==='lower')return z>6.9?'hall':z>4.6?'bath':'bed'
  if(level==='ground'||level==='stair')return 'garden'
  if(level==='inside')return x< -3?'hall':'living'
  if(z< -4||z>8||x>11)return 'outside'
  return x>3?'kitchen':'living'
}
const flat=new Set(['limestone','ledge','rock'])
const slots=['map','normalMap','roughnessMap']
const ratios={travertine:2,walnut:.5,pale:.5}
const tiers=new Map()
const baseMaps=new WeakMap()

export function prepareScans(renderer){
  const max=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  const pending=[]
  // Each AURA container holds three WebP streams. Pack scalar channels
  // together so a complete material consumes three samplers, including relief.
  function load(key,size){
    const atlas=key.includes('chair')
    const path='./assets/'+(atlas?'models/':'surfaces/')+key+'-'+size+'.aura'
    const set={}
    for(const slot of slots){
      const tex=set[slot]=new T.Texture()
      tex.name=path+'#'+slot
      tex.wrapS=tex.wrapT=T.RepeatWrapping
      tex.anisotropy=slot==='map'?max:Math.min(4,max)
      tex.colorSpace=slot==='map'?T.SRGBColorSpace:T.NoColorSpace
      tex.repeat.y=ratios[key]||1
    }
    set.aoMap=set.roughnessMap
    if(flat.has(key))set.bumpMap=set.roughnessMap
    pending.push((async()=>{
      const res=await fetch(path)
      if(!res.ok)throw Error('Material '+path)
      const bin=await res.arrayBuffer()
      const header=new DataView(bin)
      if(header.getUint32(0)!==0x41555241)throw Error('Formato '+path)
      let start=16
      const all=slots.map((slot,i)=>{
        const length=header.getUint32(4+i*4,true)
        const blob=new Blob([new Uint8Array(bin,start,length)],{type:'image/webp'})
        start+=length
        // Keep 4K colour and detailed fibre normals. Fine-grained scalar
        // maps and nearly flat tangent maps do not justify another 85 MiB each.
        const proxy=size===4096&&!atlas&&(slot==='roughnessMap'||slot==='normalMap'&&['walnut','oak','pale','paint','linen','travertine','limewash','bronze'].includes(key))
        const ratio=ratios[key]||1
        const options=proxy?{resizeWidth:Math.min(2048,2048*ratio),resizeHeight:Math.min(2048,2048/ratio),resizeQuality:'high'}:{}
        return createImageBitmap(blob,{...options,imageOrientation:atlas?'none':'flipY',colorSpaceConversion:'none',premultiplyAlpha:'none'}).then(img=>{
          const tex=set[slot]
          tex.flipY=false
          tex.image=img
          tex.needsUpdate=true
          return tex
        })
      })
      if(start!==bin.byteLength)throw Error('Paquete incompleto '+path)
      return Promise.all(all)
    })())
    return set
  }
  const sets=Object.fromEntries(keys.map(k=>[k,load(k,1024)]))
  const ready=Promise.all(pending.splice(0))
  // Stream all channels as a single transaction. Keep a bounded working set
  // on desktop, with the smaller resources available at each transition.
  async function refine(M,requested,current){
    for(const key of requested){
      if(!current())return
      if(tiers.has(key)){
        const t=tiers.get(key);tiers.delete(key);tiers.set(key,t);continue
      }
      const hd=load(key,4096)
      const loaded=(await Promise.all(pending.splice(0))).flat()
      if(!current()){
        for(const t of loaded){t.image.close();t.dispose()}
        return
      }
      for(const tex of loaded){
        await new Promise(requestAnimationFrame)
        renderer.initTexture(tex)
      }
      tiers.set(key,hd)
      refresh(M)
      if(tiers.size>8){
        const first=[...tiers.keys()].find(id=>!requested.includes(id))
        const dropped=tiers.get(first)
        tiers.delete(first)
        refresh(M)
        new Set(Object.values(dropped)).forEach(t=>{t.dispose();t.image.close()})
      }
    }
  }
  return {sets,ready,refine,maxTextureSize:renderer.capabilities.maxTextureSize}
}

export {styles} from './catalog.js'
export function attachFinishes(M,library){
  for(const mat of Object.values(M)){
    if(!mat?.isMaterial||!mat.map)continue
    for(const [key,set] of Object.entries(library.sets)){
      if(mat.map===set.map)baseMaps.set(mat,key)
    }
  }
  M.choices=Object.fromEntries(Object.keys(catalog).map(k=>[k,0]))
  let queue=Promise.resolve(), revision=0, last=''
  const full=rendererSupportsDetail()&&library.maxTextureSize>=4096&&!(navigator.deviceMemory<=4)
  M.zone='living'
  M.maps=key=>tiers.get(key)||library.sets[key]
  M.bindings=new Set()
  M.refine=(names=M.workingSet())=>{
    if(!full||names.join(' ')===last)return queue
    last=names.join(' ')
    const task=++revision
    queue=queue.then(()=>library.refine(M,names,()=>task===revision)).catch(e=>{
      last=''
      console.warn('Se conserva el acabado inicial',e)
    })
    return queue
  }
  M.finish=(n,group='todo')=>{
    const priority=[]
    for(const [k,g] of Object.entries(catalog)){
      if((group==='todo'||k===group)&&g.options[n]){
        M.choices[k]=n
        if(k===group)priority.push(g.options[n].key)
      }
    }
    refresh(M)
    return M.refine(M.workingSet(priority))
  }
  M.workingSet=(priority=[])=>[...new Set([...priority,...views[M.zone].map(k=>baseMaps.get(M[k])||k)])].slice(0,8)
  refresh(M)
}
function rendererSupportsDetail(){
  return !matchMedia('(pointer:coarse)').matches && !navigator.userAgent.includes('Android') && !location.search.includes('compact') && !location.search.includes('bake')
}
function refresh(M){
  for(const [k,g] of Object.entries(catalog)){
    const {key,color}=g.options[M.choices[k]]
    for(const name of g.targets){
      const mat=M[name]
      mat.color.setHex(color)
      if(name==='slabDark')mat.color.multiplyScalar(.57)
      // The walls of the suites have a painted finish in the base specification.
      const surface=name==='plaster'&&!M.choices[k]?'paint':key
      baseMaps.set(mat,surface)
    }
  }
  const wood=catalog.madera.options[M.choices.madera].key
  M.walnut.userData.turnGrain??={value:0}
  M.walnut.userData.turnGrain.value=wood==='oak'?1:0
  M.walnut.userData.uvScale.value=wood==='walnut'?1:wood==='smoked'?.42:.5
  M.walnut.normalScale.setScalar(wood==='smoked'?.19:1.04)
  M.walnut.roughness=wood==='oak'?1.1:.91
  const leather=M.choices.sofa===3
  M.boucle.sheen=leather?.14:.32
  M.boucle.sheenColor.copy(M.boucle.color)
  M.boucle.roughness=leather?.86:1
  M.boucle.userData.uvScale.value=[.923,3.55,1,.51][M.choices.sofa]
  M.boucle.normalScale.setScalar([.73,.46,.86,.75][M.choices.sofa])
  M.linenClay.normalScale.setScalar(M.choices.cojines?.68:.91)
  M.linenClay.sheenColor.copy(M.linenClay.color)
  M.linenClay.sheen=.48
  const stone=M.choices.piedra
  M.counter.userData.polish.set([.171,.228,.201,.026][stone],[.064,.034,.05,.22][stone])
  for(const mat of [M.counter,M.wallTravertine]){
    mat.clearcoat=[.49,.62,.56,.052][stone]
    mat.clearcoatRoughness=[.195,.132,.16,.51][stone]
    mat.normalScale.setScalar([.32,.24,.31,.52][stone])
  }
  M.floorOak.clearcoat=M.choices.suelo===3?.128:.206
  M.floorOak.clearcoatRoughness=M.choices.suelo===3?.391:.295
  M.linenClay.userData.uvScale.value=[.74,3.55,.91,.91][M.choices.cojines]
  for(const bind of M.bindings)bind()
  for(const mat of Object.values(M)){
    const key=baseMaps.get(mat)
    if(!key)continue
    const set=tiers.get(key)||M.textures[key]
    const height=!!mat.bumpMap
    for(const slot of ['map','normalMap','roughnessMap','aoMap'])if(mat[slot])mat[slot]=set[slot]
    if(mat.emissiveMap)mat.emissiveMap=set.map
    if(mat===M.hearthStone||mat===M.limestone){
      mat.bumpMap=set.bumpMap||null
      if(height!==!!mat.bumpMap)mat.needsUpdate=true
    }
  }
}

