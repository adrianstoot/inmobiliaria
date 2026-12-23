import {BufferAttribute} from 'three'

// Upholstery and the individual scanned cushions have independent buffers.
// Exclude other shared glTF geometry from the per-vertex bake.
export function panels(interior,M){
  const cloth=new Set([M.boucle,M.boucleDark,M.linenSheet,M.linenClay,M.linenCharcoal,M.duvet,M.throw,M.cognac,M.towel])
  const list=[]
  interior.root.traverse(o=>{
    if(o.isMesh&&(!o.userData.asset||o.userData.asset==='throw_pillows_01')&&cloth.has(o.material))list.push(o)
  })
  return list
}
export async function upholstery(interior,M){
  const list=panels(interior,M)
  const total=list.reduce((i,o)=>i+o.geometry.attributes.position.count,0)
  const [ao,windowLight,gi]=await Promise.all(['upholstery','window','clothlight'].map(async name=>{
    try{
      const response=await fetch('./assets/'+name+'.bin')
      if(response.ok)return new Uint8Array(await response.arrayBuffer())
    }catch{ /* fall back to the room field and shadow map */ }
  }))
  if(total!==ao?.length||total!==windowLight?.length){
    console.warn('Se conserva la luz volumétrica. Regenera la iluminación de los tejidos.')
    return
  }
  const refined=gi?.length===total*2
  let offset=0
  for(const o of list){
    const count=o.geometry.attributes.position.count
    const light=new Uint8Array(4*count)
    // The local solution includes most occlusion. Keep just the short range
    // contact term on the residual ambient component.
    const exponent=refined?.37:.86
    const thread=!o.castShadow&&o.material===M.boucle?.60:1
    const rgb=new Uint8Array(3*count)
    for(let i=0;i<count;i++,offset++){
      const l=Math.round(255*thread*Math.pow(ao[offset]/255,exponent))
      rgb[i*3]=rgb[i*3+1]=rgb[i*3+2]=l
      light[4*i]=windowLight[offset]
      if(refined){
        light[4*i+1]=gi[offset*2]
        light[4*i+2]=gi[offset*2+1]
        light[4*i+3]=255
      }
    }
    o.geometry.setAttribute('aperture',new BufferAttribute(light,4,true))
    o.material.defines.AURA_CLOTH=''
    o.geometry.setAttribute('color',new BufferAttribute(rgb,3,true))
    o.material.vertexColors=true
  }
  interior.root.traverse(o=>{
    if(!o.isMesh||!o.material.vertexColors||o.geometry.attributes.color)return
    const count=o.geometry.attributes.position.count
    const data=new Uint8Array(4*count)
    for(let i=0;i<count;i++)data[4*i]=255
    o.geometry.setAttribute('aperture',new BufferAttribute(data,4,true))
    o.geometry.setAttribute('color',new BufferAttribute(new Uint8Array(3*count).fill(255),3,true))
  })
}

