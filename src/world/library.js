import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { auraPatch } from './materials.js'

const models = ['throw_pillows_01','mid_century_lounge_chair','potted_plant_02','ceramic_vase_04','lemon',
  'wooden_bowl_01','potted_plant_01','island_tree_01','grass_medium_01','shrub_02','shrub_04','grass_medium_02','modern_arm_chair_01']
const catalog = new Map()
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

export async function loadObjects(renderer) {
  await Promise.all(models.map(async id => {
    const {scene}=await loader.loadAsync('./assets/models/'+id+'.glb')
    scene.updateMatrixWorld(true)
    const wrap = new THREE.Group()
    wrap.name=id
    const botanical=id.startsWith('island')||id.startsWith('grass')||id.startsWith('shrub')
    scene.traverse(o=>{
      if(!o.isMesh)return
      if(o.name.endsWith('_pot')){
        const tall=id==='potted_plant_01'
        const h=tall?.532:.337
        const profile=[[0,0],[.155,0],[.168,.008],[.18,.025],[.195,h*.21],[.219,h*.79],[.224,h-.018],[.224,h-.005],[.22,h],[.212,h],[.208,h-.006],[.205,h-.05],[0,h-.05]]
        const pot=new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),160)
        const v=pot.attributes.position
        for(let i=0;i<v.count;i++){
          const a=Math.atan2(v.getX(i),v.getZ(i)), t=v.getY(i)
          const fluting=t<h-.018&&t>.008?.014*Math.cos(a*40):0
          v.setX(i,v.getX(i)*(1+fluting))
          v.setZ(i,v.getZ(i)*(1+fluting))
        }
        pot.computeVertexNormals()
        const ceramic=auraPatch(new THREE.MeshPhysicalMaterial({
          color:tall?0xc7bba6:0xede7dc,roughness:tall?.37:.265,ior:1.52,
          clearcoat:tall?.56:.78,clearcoatRoughness:tall?.226:.158
        }),{mode:'reveal'})
        ceramic.userData.glazed=true
        ceramic.defines.AURA_POLISH=''
        const vessel=new THREE.Mesh(pot,ceramic)
        vessel.castShadow=vessel.receiveShadow=true
        vessel.userData.asset=id
        wrap.add(vessel)
        return
      }
      let m=o.material
      if(id==='ceramic_vase_04'){
        const original=m
        m=new THREE.MeshPhysicalMaterial()
        THREE.MeshStandardMaterial.prototype.copy.call(m,original)
        m.defines={STANDARD:'',PHYSICAL:''}
        m.roughness=.51
        m.ior=1.53
        m.clearcoat=.72
        m.clearcoatRoughness=.145
        m.normalScale.multiplyScalar(.48)
        m.userData.glazed=true
      }
      for(const v of Object.values(m))if(v?.isTexture)v.anisotropy=renderer.capabilities.getMaxAnisotropy()
      if(/leaves|grass|branches/.test(m.name)||id.startsWith('shrub')){
        m.transparent=false
        m.alphaTest=botanical?.158:.46
        m.side=THREE.DoubleSide
        m.emissiveMap=m.map
        m.emissive.setScalar(.075)
      }
      if(id==='lemon')m.color.setRGB(2.7,2.1,1.06)
      if(id==='mid_century_lounge_chair'){
        m.color.setRGB(1.26,1.08,.91)
        m.roughness=1
      }
      auraPatch(m,{mode:botanical?'world':'reveal'})
      if(m.userData.glazed)m.defines.AURA_POLISH=''
      // Flatten node/quantisation transforms without ever mutating a shared mesh.
      const item=new THREE.Mesh(o.geometry,m)
      item.applyMatrix4(o.matrixWorld)
      item.userData.asset=id
      item.castShadow=item.receiveShadow=true
      wrap.add(item)
    })
    catalog.set(id,wrap)
  }))
}

// Honour glTF's UV origin and the combined armchair atlas. The tiny
// original textures remain available for reuse after an HD eviction.
export function bindChairs(M){
  for(const id of ['mid_century_lounge_chair','modern_arm_chair_01']){
    catalog.get(id).traverse(o=>{
      if(!o.isMesh||o.material.name.endsWith('_legs'))return
      const m=o.material
      const small={map:m.map,normalMap:m.normalMap,roughnessMap:m.roughnessMap}
      const update=()=>{
        const t=M.maps(m.name)||small
        m.map=t.map
        m.normalMap=t.normalMap
        m.roughnessMap=t.roughnessMap
        if(m.metalnessMap)m.metalnessMap=t.roughnessMap
      }
      M.bindings.add(update)
      update()
    })
  }
}

// Height is metric. Bounding boxes use decoded vertices (some models have
// padded accessor bounds). Root origin is centred at the support surface.
export function object(id,h,x=0,y=0,z=0,angle=0,part=-1,material=null) {
  const template=catalog.get(id)
  const model=part<0?template.clone():template.children[part].clone()
  const b=new THREE.Box3().setFromObject(model,true)
  const center=b.getCenter(new THREE.Vector3())
  model.position.sub(center)
  model.position.y+=center.y-b.min.y
  if(material)model.traverse(m=>{
    if(!m.isMesh)return
    m.material=material
    if(id!=='throw_pillows_01')return
    // Each cushion needs its own visibility field. Retain the scanned pattern
    // pieces, normalising their UV area to square metres after glTF decoding.
    const g=m.geometry=m.geometry.clone()
    const {position,uv}=g.attributes
    const a=new THREE.Vector3(),v=new THREE.Vector3(),w=new THREE.Vector3()
    const xy=new Float32Array(2*uv.count)
    let area=0,tex=0
    for(let i=0;i<(g.index?.count??position.count);i+=3){
      const ids=[i,i+1,i+2].map(j=>g.index?g.index.getX(j):j)
      const [j,k,l]=ids
      a.fromBufferAttribute(position,j).applyMatrix4(m.matrixWorld)
      v.fromBufferAttribute(position,k).applyMatrix4(m.matrixWorld).sub(a)
      w.fromBufferAttribute(position,l).applyMatrix4(m.matrixWorld).sub(a)
      area+=v.cross(w).length()
      tex+=Math.abs((uv.getX(k)-uv.getX(j))*(uv.getY(l)-uv.getY(j))-(uv.getX(l)-uv.getX(j))*(uv.getY(k)-uv.getY(j)))
    }
    const ratio=h/(b.max.y-b.min.y)*Math.sqrt(area/Math.max(1e-8,tex))
    for(let i=0;i<uv.count;i++){xy[i*2]=uv.getX(i)*ratio;xy[i*2+1]=uv.getY(i)*ratio}
    g.setAttribute('uv',new THREE.BufferAttribute(xy,2))
  })
  const base=new THREE.Group()
  base.name=id
  base.userData.asset=id
  base.add(model)
  base.scale.setScalar(h/(b.max.y-b.min.y))
  base.position.set(x,y,z)
  base.rotation.y=angle
  return base
}

