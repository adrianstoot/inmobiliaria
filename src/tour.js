import * as T from 'three'
import {aura,createMaterials,setWalkRendering} from './world/materials.js'
import {loadObjects,bindChairs} from './world/library.js'
import {createHouse} from './world/house.js'
import {createInterior} from './world/interior.js'
import {createLandscape} from './world/landscape.js'
import {createVegetation,patchLeaves} from './world/vegetation.js'
import {zone} from './world/finishes.js'
import {upholstery} from './world/upholstery.js'
import {lighting,prepareDaylight} from './world/daylight.js'
import {createPost} from './core/post.js'
import {explorer} from './ui/explore.js'
import {createFloorPlan} from './world/walkPlan.js'

const canvas=document.querySelector('#view')
const loader=document.querySelector('#loader')
let siteView
const status=(n,msg)=>{siteView?.progress(n);loader.querySelector('i').style.width=n+'%';loader.querySelector('small').textContent=msg}
const mobile=matchMedia('(pointer:coarse)').matches||innerWidth<740
const capture=import.meta.env.DEV&&location.search.includes('capture')
const next=()=>new Promise(requestAnimationFrame)
async function init(){
  const showSite=async()=>{
    if(!siteView){
      const {arrival}=await import('./ui/arrival.js')
      siteView=await arrival()
    }else siteView.show()
  }
  if(!/[?&](?:room|compact|style|capture)\b/.test(location.search)){
    await showSite()
    await next()
    await next()
  }
  const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance'})
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    loader.hidden=false
    loader.classList.remove('done')
    status(0,'Restableciendo los gráficos…')
  })
  // A context loss invalidates the GPU-only procedural maps as well as PMREMs.
  // Offer a deliberate retry instead of showing an incompletely restored scene.
  canvas.addEventListener('webglcontextrestored',()=>{
    if(siteView){siteView.fail();return}
    const retry=document.createElement('button')
    retry.textContent='Volver a cargar la visita'
    retry.onclick=()=>location.reload()
    loader.querySelector('small').replaceChildren(retry)
  })
  renderer.outputColorSpace=T.SRGBColorSpace
  renderer.toneMapping=T.AgXToneMapping
  renderer.toneMappingExposure=1
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.info.autoReset=false
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(58,innerWidth/innerHeight,.055,12000)
  scene.fog=new T.FogExp2(0xc8d7dc,.00195)
  const maxDpr=Math.min(devicePixelRatio,mobile?1.4:1.55,Math.sqrt(2350000/(innerWidth*innerHeight)))
  let dpr=maxDpr
  renderer.setPixelRatio(dpr)
  renderer.setSize(innerWidth,innerHeight)
  status(18,'Cargando los acabados')
  setWalkRendering()
  const objects=loadObjects(renderer)
  const M=createMaterials(renderer)
  const [initialSky]=await Promise.all([prepareDaylight(),M.ready,objects])
  bindChairs(M)
  status(47,'Montando las estancias')
  await next()
  const house=createHouse(M)
  const interior=createInterior(M)
  await upholstery(interior,M)
  const land=createLandscape(M)
  patchLeaves(M.leaves)
  const veg=createVegetation(M,land.plantings)
  scene.add(house.root,interior.root,land.group,veg)
  scene.traverse(o=>{
    const g=o.geometry
    if(g?.attributes.uv&&!g.attributes.uv2)g.setAttribute('uv2',g.attributes.uv)
  })
  house.stand()
  house.update(1,0,0)
  house.door.position.x+=2.46
  house.door.position.z-=.07
  aura.uSweep.value=18
  aura.uWorldR.value=2800
  const state={level:'upper',x:1.13,z:5.9,yaw:0,pitch:0}
  const env={fire:1,interior:.48,veil:.115}
  interior.update(env,0)
  status(67,'Ajustando la luz')
  await next()
  const lights=await lighting(renderer,scene,M,house,interior,mobile,initialSky)
  interior.lower.setOutside([land.group,veg,lights.water,lights.poolSurface])
  const post=createPost(renderer,scene,camera,{mobile,tour:true,materials:M})
  const plan=createFloorPlan(land.plantings.filter(p=>p.type==='olive'&&p.y<1))
  function resize(){
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(dpr)
    renderer.setSize(innerWidth,innerHeight)
    post.setSize(innerWidth,innerHeight,dpr)
  }
  addEventListener('resize',resize)
  function pose(pos,tgt,fov,level){
    camera.position.set(...pos)
    camera.fov=fov
    camera.updateProjectionMatrix()
    camera.rotation.order='YXZ'
    camera.lookAt(...tgt)
    Object.assign(state,{x:pos[0],z:pos[2],level:level||(pos[1]<3?'lower':'upper'),yaw:camera.rotation.y,pitch:camera.rotation.x})
  }
  const ui=explorer({canvas,camera,plan,state,pose,M,lights})
  document.querySelector('#siteButton').onclick=async()=>{
    ui.stop()
    document.querySelector('#options').close()
    await showSite()
    if(!siteView.active)siteView.show()
    siteView.enable()
  }
  let directed=false,streaming=false,detailDue=0,lastWalk=0
  const variant=Number(new URLSearchParams(location.search).get('style'))
  if(variant===1||variant===2){M.finish(variant);ui.settings()}
  const clock=new T.Clock()
  const frames=[]
  let t0=0,avg=0,count=0,adaptAt=0
  const stats={}
  const upper=interior.root.children.filter(o=>o.isMesh&&o.userData.region==='upper')
  const below=interior.root.children.filter(o=>o.isMesh&&o.userData.region==='lower')
  const suites=interior.lower.suites
  const windows=[]
  house.pavilion.traverse(o=>{if(o.material===M.seaGlass)windows.push(o)})
  const upperAssets=interior.root.children.filter(o=>o.userData.asset)
  const telemetry={scene,renderer,interior,house,M,post,lights,state,plan,camera,ui,stats,frames}
  function frame(now,force=false){
    if((document.hidden||siteView?.active)&&!force){t0=0;return}
    const dt=Math.min(.06,clock.getDelta()),time=clock.elapsedTime
    const previousX=state.x,previousZ=state.z
    if(!directed)ui.update(dt)
    if(Math.abs(state.x-previousX)+Math.abs(state.z-previousZ)>.001)lastWalk=now
    if(streaming&&M.zone!==zone(state)){
      M.zone=zone(state)
      detailDue=now+460
    }
    // Avoid uploading a whole set of 4K mip chains halfway through a
    // doorway. Only the latest room needs to refine when motion settles.
    if(detailDue&&now>=detailDue&&(now-lastWalk>190||now-detailDue>3300)){
      detailDue=0
      M.refine()
    }
    aura.uTime.value=time
    env.interior=lights.mode==='day'?.21:lights.mode==='blue'?.93:.67
    interior.update(env,time)
    interior.lower.update(state,env,dt)
    const lower=state.level==='lower',up=state.level==='upper'
    const bath=lower&&state.z>4.65&&state.z<6.9
    const inside=plan.isIndoors(state.x,state.z,state.level)
    // A fully transmitted exterior view needs no refracted scene under
    // the glazing when the visitor is already on the seaward terrace.
    for(const o of windows)o.material=up&&inside?M.seaGlass:M.glass
    for(const o of upperAssets)o.visible=!lower
    const facingLand=Math.cos(state.yaw)<-.24
    for(const entry of suites){
      const r=entry.userData.suite
      entry.visible=!up&&(!lower||state.z>6.8||state.x>=r.x0&&state.x<=r.x1)
    }
    const atStair=state.z>5.85&&state.x<2
    for(const o of upper)o.visible=!lower||atStair
    for(const o of below)o.visible=!up||atStair
    land.group.visible=!(bath||lower&&facingLand)
    veg.visible=!lower||state.z>7
    lights.poolSurface.visible=!lower
    lights.water.visible=!bath
    renderer.info.reset()
    lights.update(state,time)
    const exposure=lights.mode==='blue'?1.68:lights.mode==='sunset'?1.45:1.26
    post.grade.uniforms.uExposure.value=T.MathUtils.damp(post.grade.uniforms.uExposure.value,exposure*(inside?lower?1.12:1.0:.73),5,dt)
    post.grade.uniforms.uTime.value=time
    if(ui.styling&&innerWidth<=700){
      camera.setViewOffset(innerWidth,innerHeight,0,innerHeight*.212,innerWidth,innerHeight)
      if(post.still)post.still.enabled=false
    }else post.still?.prepare(camera,lights.version)
    post.composer.render()
    if(camera.view?.enabled)camera.clearViewOffset()
    Object.assign(stats,renderer.info.render,renderer.info.memory,{dpr})
    if(t0&&!document.hidden){
      frames.push(now-t0)
      if(frames.length>400)frames.shift()
      if(now>adaptAt&&!capture){
        avg+=Math.min(90,now-t0); count++
        if(count>=75){
          const ms=avg/count
          const nextDpr=ms>23?Math.max(.66,dpr*.86):ms<17.3?Math.min(maxDpr,dpr+.08):dpr
          if(nextDpr!==dpr){dpr=nextDpr;resize();adaptAt=now+3500}
          avg=count=0
        }
      }
    }
    t0=now
  }
  status(85,'Abriendo el salón')
  await next()
  renderer.setRenderTarget(post.ao.beautyRenderTarget)
  await renderer.compileAsync(scene,camera)
  renderer.setRenderTarget(null)
  frame(performance.now(),true)
  await next()
  status(100,'Entrando')
  loader.classList.add('done')
  siteView?.enable()
  setTimeout(()=>loader.hidden=true,700)
  adaptAt=performance.now()+2800
  if(import.meta.env.DEV){
    window.__aura=Object.assign(telemetry,{
      shot(pos,tgt,fov,name,level){
        directed=true
        document.body.classList.toggle('clean',!name.startsWith('07'))
        pose(pos,tgt,fov,level)
        M.zone=zone(state)
        if(name.startsWith('07')){M.finish(1);lights.refresh();ui.refreshHud();ui.openSettings()}
        return M.refine()
      },
      reset(){directed=false;document.body.classList.remove('clean')}
    })
  }
  document.addEventListener('visibilitychange',()=>{t0=0})
  renderer.setAnimationLoop(now=>frame(now))
  streaming=true
  if(!mobile&&!location.search.includes('compact')){
    if(lights.mode==='day'){
      try{await lights.setSky('day',false)}
      catch(err){console.warn('Se conserva el cielo ligero',err)}
    }
    await M.refine()
  }
  telemetry.ready=true
  t0=avg=count=0
}
init().catch(err=>{
  console.error(err)
  if(siteView){siteView.fail();return}
  loader.hidden=false
  loader.classList.remove('done')
  loader.style.zIndex=15
  status(0,'No se ha podido cargar la visita. Recarga para reintentar.')
})
