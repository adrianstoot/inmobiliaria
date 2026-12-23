import * as T from 'three'
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js'
import { Water } from 'three/addons/objects/Water.js'
import { aura, auraPatch } from './materials.js'
import { LOWER_ROOMS } from './walkPlan.js'
import {optics} from './optics.js'
import {landscapePhoto,coastline,shorelineGLSL} from './panorama.js'
import { SEA,scenery } from './landscape.js'

const hdri=new RGBELoader()
export function hdr(key,small=false){
  return hdri.loadAsync('./assets/sky/'+key+'-'+(small?'1k':'4k')+'.hdr').then(t=>{
    t.name=key
    t.mapping=T.EquirectangularReflectionMapping
    return t
  })
}
export async function bakeVolumes(){
  // Lower rows pack two 576px tables side-by-side, plus four vanities.
  const [source,shade,tables,walls,sky,sun]=await Promise.all(
    ['contact','penumbra','tables','elevations','sky','bounce'].map(async name=>{
      const response=await fetch('./assets/'+name+'.bin')
      if(!response.ok)throw Error('Datos de iluminación no disponibles · '+name)
      return new Uint8Array(await response.arrayBuffer())
    }))
  if(source.length!==1152*1760)throw Error('Mapa de contacto incompleto')
  const atlas=source.slice()
  for(const [offset,w,count] of [[1280,576,2],[1600,288,4]]){
    const rows=w===576?320:160
    for(let i=0;i<count;i++)for(let row=0;row<rows;row++){
      const a=offset*1152+(i*rows+row)*w
      atlas.set(source.subarray(a,a+w),(offset+row)*1152+w*i)
    }
  }
  if(shade.length!==1152*1280)throw Error('Datos de penumbra incompletos')
  if(tables.length!==1152*480)throw Error('Datos de apoyo incompletos')
  const rg=new Uint8Array(atlas.length*2)
  for(let i=0;i<atlas.length;i++){
    rg[2*i]=atlas[i]
    rg[2*i+1]=shade[i]??tables[i-shade.length]
  }
  const contacts=new T.DataTexture(rg,1152,1760,T.RGFormat)
  contacts.magFilter=contacts.minFilter=T.LinearFilter
  contacts.needsUpdate=true
  aura.uSupport.value=contacts
  if(walls.length!==1024*192*7*2)throw Error('Datos de paramentos incompletos')
  const vertical=new T.DataTexture(walls,1024,192*7,T.RGFormat)
  vertical.magFilter=vertical.minFilter=T.LinearFilter
  vertical.needsUpdate=true
  aura.uWalls.value=vertical
  for(const [data,uniform] of [[sky,aura.uSkyVolume],[sun,aura.uSunVolume]]){
    if(data.length!==150*48*88*4)throw Error('Datos de iluminación incompletos')
    const t=new T.Data3DTexture(data,150,48,88)
    t.magFilter=t.minFilter=T.LinearFilter
    t.needsUpdate=true
    uniform.value=t
  }
}

// The ocean is 34m below the terrace. Project the HDR sky onto the moving
// surface instead of rendering another copy of the house below the cliff.
function ocean(M){
  const mat=auraPatch(new T.ShaderMaterial({
    uniforms:{uTime:aura.uTime,uSky:{value:null},uSun:{value:new T.Vector3()},uPower:{value:1},tRipples:{value:M.textures.waves.normalMap}},
    vertexShader:`varying vec3 wp;
      void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:`varying vec3 wp;
      uniform sampler2D uSky,tRipples;
      ${shorelineGLSL}
      uniform vec3 uSun;
      uniform float uTime,uPower;
      void main(){
        vec3 view=normalize(cameraPosition-wp);
        float dist=length(cameraPosition-wp);
        vec2 uv=wp.xz;
        vec2 flow=vec2(uTime*.005,0.);
        vec2 perturb=texture2D(tRipples,uv/46.+flow).xy-.5;
        perturb+=.6*(texture2D(tRipples,uv.yx/19.-flow*1.7).yx-.5);
        perturb+=.33*(texture2D(tRipples,uv/7.+flow*1.2).xy-.5);
        vec3 normal=normalize(vec3(perturb.x*.72,1.,perturb.y*1.28));
        vec3 r=reflect(-view,normal);
        vec2 skyUV=vec2(.5+atan(r.z,r.x)*.15915494,.5+asin(abs(r.y))*.31830989);
        vec3 sky=min(texture2D(uSky,skyUV).rgb,vec3(3.));
        vec3 blue=mix(vec3(.007,.128,.16),vec3(.008,.066,.094),smoothstep(20.,400.,dist));
        float fr=.025+.88*pow(1.-clamp(dot(view,normal),0.,1.),4.);
        vec3 c=mix(blue,sky*.42,fr);
        c+=vec3(2.,1.4,.75)*pow(max(dot(r,uSun),0.),290.);
        c=mix(c,vec3(.61,.71,.76),1.-exp(-dist*.00072));
        // Carry the photographic headland right down to its water line.
        vec2 ray=vec2(atan(-view.z,-view.x)*.15915494+.5,asin(-view.y)*.31830989+.5);
        // Match the surf line of the photographed cape instead of fading
        // through the cliffs. Keep near water and its solar glint dynamic.
        float headland=.47-.025*smoothstep(.35,.394,ray.x);
        float bridge=smoothstep(.341,.356,ray.x)*smoothstep(headland-.018,headland+.004,ray.y);
        // Keep the sea stack and the near promontory intact. Follow the
        // actual rock contour, measured in the 1240 × 620 source preview.
        vec2 coastPixel=vec2(fract(.92-ray.x)*1240.,(.971-ray.y)*620.);
        float lip=641.+9.*smoothstep(324.,367.,coastPixel.y);
        float shore=1.-smoothstep(lip-1.,lip+4.,coastPixel.x);
        float stack=1.-smoothstep(.92,1.26,length((coastPixel-vec2(673.,350.))/vec2(15.,20.)));
        float inlet=max(shore,stack)*smoothstep(.35,.38,ray.y);
        bridge=max(bridge,inlet*smoothstep(.355,.37,ray.x));
        if(ray.x>.409)bridge=max(bridge,smoothstep(.409,.471,ray.x)*smoothstep(.21,.34,ray.y));
        if(ray.x<.09)bridge=coastalWeight(ray.x)*smoothstep(.21,.25,ray.y);
        vec3 distant=texture2D(uSky,ray).rgb;
        float gain=uPower>1.5?1.32:(uPower<.4?.38:1.04);
        gl_FragColor=vec4(mix(c*uPower,distant*gain,bridge),1.);
      }`
  }),{mode:'world'})
  const o=new T.Mesh(new T.PlaneGeometry(11000,11000),mat)
  o.rotation.x=-Math.PI/2
  o.position.y=SEA
  return o
}

async function portalVisibility(){
  const occlusion=await fetch('./assets/portals.bin').then(async r=>r.ok?new Uint8Array(await r.arrayBuffer()):null).catch(()=>null)
  const valid=occlusion?.length===224*38*134*2
  const windows=valid?new T.Data3DTexture(occlusion,224,38,134):new T.Data3DTexture(new Uint8Array([255,255]),1,1,1)
  windows.format=T.RGFormat
  windows.magFilter=windows.minFilter=T.LinearFilter
  windows.needsUpdate=true
  aura.uPortals.value=windows
}

// Fetch and decode the lighting while the scanned meshes are still loading.
export async function prepareDaylight(){
  const [sky,photo]=await Promise.all([hdr('day',true),landscapePhoto(true),bakeVolumes(),portalVisibility()])
  return [sky,photo]
}

export async function lighting(renderer,scene,M,house,interior,mobile,initialSky){
  RectAreaLightUniformsLib.init()
  const skyGen=new T.PMREMGenerator(renderer)
  const pool=house.poolWater
  const sun=new T.DirectionalLight(0xffe6cb,5.25)
  sun.target.position.set(2,3,1)
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(mobile?2048:4096)
  Object.assign(sun.shadow.camera,{left:-17,right:17,top:15,bottom:-15,near:18,far:78})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.000115
  sun.shadow.normalBias=.018
  scene.add(sun,sun.target)
  const water=ocean(M)
  scene.add(water)
  const poolSurface=new Water(pool.geometry,{
    textureWidth:mobile?384:896,textureHeight:mobile?256:512,waterNormals:M.textures.waves.normalMap,
    sunDirection:sun.position.clone(),sunColor:0xfff0cc,waterColor:0x138384,distortionScale:1.55,alpha:1
  })
  poolSurface.material.uniforms.size.value=4
  poolSurface.material.fragmentShader=poolSurface.material.fragmentShader
    .replace('vec3( 1.5, 1.0, 1.5 )','vec3( .45, 1., .45 )')
    .replace('vec3( 0.1 )','vec3( .012 )')
    .replace('( sunColor * diffuseLight * 0.3 + scatter ) * getShadowMask()','(vec3(.008,.083,.086)+scatter*.65+sunColor*diffuseLight*.16*getShadowMask())')
  auraPatch(poolSurface.material,{mode:'glass'})
  poolSurface.rotation.copy(pool.rotation)
  poolSurface.position.copy(pool.position)
  pool.parent.add(poolSurface)
  pool.visible=false
  const reflect=poolSurface.onBeforeRender
  let last=-1000
  const reflectedPose=new T.Matrix4().makeScale(0,0,0)
  poolSurface.onBeforeRender=function(r,s,c){
    if(c.isCubeCamera||performance.now()-last<72||reflectedPose.equals(c.matrixWorld))return
    reflectedPose.copy(c.matrixWorld)
    last=performance.now()
    // The infinity edge only reflects the outside of the pavilion.
    // Keep lights active to avoid recompiling all shaders for the reflection.
    const hidden=[...interior.root.children.filter(o=>!o.isLight&&o.visible),M.seaGlass,water]
    const was=hidden.map(o=>o.visible)
    hidden.forEach(o=>o.visible=false)
    try{reflect.call(this,r,s,c)}
    finally{hidden.forEach((o,i)=>o.visible=was[i])}
  }
  // Keep the number of active area lights constant in both stories.
  const upperWash=new T.RectAreaLight(0xffc28a,2.1,13,.11)
  const strip=new T.RectAreaLight(0xffbe83,14,2.85,.055)
  const local=new T.RectAreaLight(0xffc38d,6,3,.105)
  const softbox=new T.RectAreaLight(0xffe8c9,1,1,1)
  scene.add(upperWash,strip,local,softbox)
  local.visible=softbox.visible=false
  upperWash.position.set(1,7.44,7.48)
  upperWash.lookAt(1,6.65,8.05)
  strip.position.set(9.49,5.64,7.61)
  strip.lookAt(9.49,5.12,8.01)
  let env=null,sky=null,serial=0,mode='day',level=''
  const probe=new T.WebGLCubeRenderTarget(mobile?128:256,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const eye=new T.CubeCamera(.11,12000,probe)
  const pottery=new Set()
  interior.root.traverse(o=>{if(o.isMesh&&o.material?.userData?.glazed)pottery.add(o.material)})
  const reflective=[...pottery,M.amber,M.ceramic,M.ceramicDark,M.solid,M.slabDark,M.bronze,M.floorOak,M.ovenGlass,M.walnut,M.counter,M.wallTravertine,M.bronzeInterior,M.steel,M.seaGlass,M.glass,M.slab,M.mirror,M.cognac]
  for(const mat of reflective)mat.defines.AURA_PROBE=''
  let reflection=null,version=0
  function capture(floor,r){
    level=floor
    version++
    // Relative hemispherical response of the selected floor, wall and joinery.
    // The visibility field remains geometric. This is a first-order adjustment.
    const diffuse=[1,.51,1.14,1.3][M.choices.suelo]
    const wall=[1,.67,1.14,.91][M.choices.paredes]
    const timber=[1,.62,1.56,1.16][M.choices.madera]
    const k=1+.22*(diffuse-1)+.26*(wall-1)+.11*(timber-1)
    aura.uRebound.value.set(k,k,k)
    if(M.choices.paredes===3)aura.uRebound.value.multiply(new T.Vector3(1.055,1,.946))
    const trans=M.seaGlass.visible,thin=M.glass.visible
    M.seaGlass.visible=M.glass.visible=false
    const {uVolumeMin:lo,uVolumeMax:hi,uVolumeEye:center}=optics
    lo.value.setScalar(1)
    hi.value.setScalar(-1)
    if(floor.startsWith('bed'))eye.position.set(r.bedAt,1.52,1.17)
    else if(floor.startsWith('bath'))eye.position.set(r.bath[0]+1.78,1.56,5.49)
    else if(floor==='gallery')eye.position.set(1,1.45,8.35)
    else if(floor==='cooking')eye.position.set(7.25,5.64,4.52)
    else eye.position.set(-2.2,5.35,2.24)
    const hidden=[interior.lower.mirror,poolSurface]
    renderer.shadowMap.needsUpdate=true
    const was=hidden.map(o=>o.visible)
    hidden.forEach(o=>o.visible=false)
    for(const m of reflective)m.envMap=env.texture
    eye.update(renderer,scene)
    center.value.copy(eye.position)
    if(floor.startsWith('bed')){
      lo.value.set(r.x0,.03,-1.7)
      hi.value.set(r.x1,3.28,4.5)
    }else if(floor.startsWith('bath')){
      lo.value.set(r.bath[0],.035,4.65)
      hi.value.set(r.bath[1],3.28,6.9)
    }else if(floor==='gallery'){
      lo.value.set(-9,.03,7)
      hi.value.set(14.4,3.28,9.42)
    }else{
      lo.value.set(-9,4.07,-4)
      hi.value.set(11,7.5,8)
    }
    M.seaGlass.visible=trans
    M.glass.visible=thin
    hidden.forEach((o,i)=>o.visible=was[i])
    reflectedPose.makeScale(0,0,0)
    reflection=skyGen.fromCubemap(probe.texture,reflection||undefined)
    for(const m of reflective)m.envMap=reflection.texture
  }
  async function setSky(key,small=mobile,loaded){
    const token=++serial
    const [source,photo]=loaded||await Promise.all([hdr(key,small),landscapePhoto(small)])
    if(token!==serial){source.dispose();photo?.dispose();return}
    reflectedPose.makeScale(0,0,0)
    mode=key
    const day=key==='day',night=key==='blue'
    const dir=new T.Vector3(...(day?[.476,.217,-1]:night?[-.4,.45,-1]:[.85,.145,-1])).normalize()
    const coast=coastline(renderer,source,photo,key,dir)
    const t=coast.texture
    scenery.value=t
    aura.uVista.value=t
    sun.position.copy(sun.target.position).addScaledVector(dir,46)
    sun.color.setHex(day?0xfff1de:night?0xa9c8ff:0xffb170)
    sun.intensity=day?4.37:night?.29:4.7
    aura.uIndirect.value.set(...(day?[2.29,4.24,1]:night?[.42,.16,.51]:[1.64,3.8,.82]))
    scene.environmentIntensity=day?.91:night?.23:.53
    scene.backgroundIntensity=day?1.32:night?.38:1.04
    scene.background=t
    // Keep an identical specular mip chain for the environment and
    // both interior probes. The backdrop itself retains the source pixels.
    const diffuseSky=new T.WebGLCubeRenderTarget(mobile?128:256,{type:T.HalfFloatType})
    diffuseSky.fromEquirectangularTexture(renderer,t)
    const next=skyGen.fromCubemap(diffuseSky.texture)
    diffuseSky.dispose()
    scene.environment=next.texture
    water.material.uniforms.uSky.value=t
    water.material.uniforms.uSun.value.copy(dir)
    water.material.uniforms.uPower.value=day?1.73:night?.21:.73
    poolSurface.material.uniforms.sunDirection.value.copy(dir)
    poolSurface.material.uniforms.sunColor.value.copy(sun.color)
    poolSurface.material.uniforms.waterColor.value.setHex(night?0x0c3944:0x187577)
    sky?.dispose(); sky=coast
    env?.dispose(); env=next
    renderer.shadowMap.needsUpdate=true
    level=''
  }
  // Eliminate duplicate programs when swapping a studio sky for a local probe.
  for(const m of reflective){
    m.envMapIntensity=m.userData.glazed?1.67:m.metalness>.78?1.52:
      [M.slab,M.slabDark,M.counter,M.wallTravertine,M.ceramic,M.ceramicDark,M.solid].includes(m)?1.46:
      m===M.glass?1.17:m===M.ovenGlass?.64:1.04
  }
  await setSky('day',true,initialSky||await prepareDaylight())
  renderer.shadowMap.autoUpdate=false
  function update(state,time){
    poolSurface.material.uniforms.time.value=time*.46
    const privateFloor=state.level==='lower'||(state.level==='inside'&&state.x< -3)
    upperWash.visible=strip.visible=!privateFloor
    if(mode==='day'){
      upperWash.color.setHex(0xf2f6ff)
      upperWash.width=7.6;upperWash.height=2.92;upperWash.intensity=3.52
      upperWash.position.set(-5.4,5.88,-3.95)
      upperWash.lookAt(-5.4,5.3,4)
    }else{
      upperWash.color.setHex(0xffc28a)
      upperWash.width=13;upperWash.height=.11;upperWash.intensity=6
      upperWash.position.set(1,7.44,7.48)
      upperWash.lookAt(1,6.65,8.05)
    }
    local.visible=softbox.visible=privateFloor
    const bath=state.level==='lower'&&state.z>4.65&&state.z<6.9
    const r=LOWER_ROOMS.find(q=>q.x1>=state.x)||LOWER_ROOMS[3]
    const c=bath?r.bath[0]+2:r.bedAt
    local.position.set(c,bath?2.36:3.16,bath?6.62:4.21)
    local.height=.105
    local.width=bath?1.5:3.61
    local.intensity=bath?6:9.6
    local.lookAt(c,1.91,bath?6.99:4.52)
    softbox.width=bath?1.5:1.75
    softbox.height=bath?1.2:1.18
    softbox.position.set(bath?c:c-1.57,bath?1.48:2.1,bath?4.71:-1.55)
    softbox.lookAt(c,1.12,bath?6.75:3.4)
    softbox.intensity=bath?2.16:mode==='day'?27:mode==='blue'?.45:3.8
    softbox.color.setHex(bath?0xffdbb2:0xe9f2ff)
    local.color.setHex(0xffc38d)
    // The second aperture replaces the kitchen's thin emitter in daylight.
    // The under-cabinet strip has its own short-range profile in the shader.
    if(!privateFloor&&mode==='day'){
      strip.position.set(10.98,5.87,1.56)
      strip.lookAt(0,5.52,1.56)
      strip.width=8.24;strip.height=2.94;strip.intensity=2.42
      strip.color.setHex(0xfff6e8)
    }else{
      strip.position.set(9.49,5.64,7.61)
      strip.lookAt(9.49,5.12,8.01)
      strip.width=2.85;strip.height=.055;strip.intensity=14
      strip.color.setHex(0xffbe83)
    }
    if(privateFloor&&state.z>6.9){
      // The gallery is windowless. Use its continuous cove and the row
      // of ceiling downlights instead of the adjacent bedroom softbox.
      local.position.set(2.7,3.184,9.24)
      local.lookAt(2.7,1.8,9.52)
      local.width=22.8;local.height=.082;local.intensity=10.6
      softbox.position.set(2.65,3.158,8.35)
      softbox.lookAt(2.65,.18,7.88)
      softbox.width=22.6;softbox.height=.22;softbox.intensity=4.4
      softbox.color.setHex(0xffdfb9)
    }
    const floor=state.level==='lower'?(state.z>=6.9?'gallery':(bath?'bath':'bed')+r.n):
      state.x>(level==='cooking'?3.65:5.25)?'cooking':'upper'
    if(level!==floor)capture(floor,r)
  }
  return {get version(){return version},update,setSky,water,sun,poolSurface,refresh:()=>{level=''},get mode(){return mode}}
}

