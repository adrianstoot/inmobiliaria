import {chromium} from 'playwright'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const [stage='study',device='desktop']=process.argv.slice(2)
const mobile=device==='mobile'
const folder='output/playwright/'+stage+'/'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist','--disable-background-timer-throttling']})
const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1920,height:1080},deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile})
const photos=process.argv.includes('photos')
const errors=[],warnings=new Set()
const report={errors}
const start=Date.now()
await mkdir(folder,{recursive:true})
page.on('pageerror',m=>{console.log(m);errors.push(m.message)})
page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(-800))}if(m.type()==='warning')warnings.add(m.text().slice(0,200))})
await page.routeWebSocket(/localhost:5288/,()=>{})
try{
await page.addInitScript(()=>{
  const ctx=WebGL2RenderingContext.prototype
  const memory=new Map()
  window.allocations=memory
  for(const name of ['texStorage2D','texStorage3D','deleteTexture','renderbufferStorage','renderbufferStorageMultisample','deleteRenderbuffer']){
    const fn=ctx[name]
    ctx[name]=function(...args){
      const r=fn.apply(this,args)
      if(name.startsWith('delete'))memory.delete(args[0])
      else{
        const [target,n,format,w,h,d]=args,isTexture=name.startsWith('tex')
        const type=isTexture?target===this.TEXTURE_CUBE_MAP?this.TEXTURE_BINDING_CUBE_MAP:target===this.TEXTURE_3D?this.TEXTURE_BINDING_3D:target===this.TEXTURE_2D_ARRAY?this.TEXTURE_BINDING_2D_ARRAY:this.TEXTURE_BINDING_2D:this.RENDERBUFFER_BINDING
        const bytes=f=>f===this.R8?1:[this.RG8,this.R16F,this.DEPTH_COMPONENT16].includes(f)?2:f===this.RGBA16F?8:f===this.RGBA32F?16:4
        const size=isTexture?bytes(format)*w*h*(d||1)*(target===this.TEXTURE_CUBE_MAP?6:1)*(n>1?4/3:1):
          name.endsWith('Multisample')?bytes(format)*n*w*h:bytes(n)*format*w
        memory.set(this.getParameter(type),size)
      }
      return r
    }
  }
})
if(process.argv.includes('snapshot')){
  await page.route(/\/assets\/\w+\.bin(\?.*)?$/,route=>route.fulfill({path:'output/start/'+new URL(route.request().url()).pathname.split('/').pop()}))
  await page.route('http://localhost:5288/src/**',async route=>{
    const url=new URL(route.request().url())
    const res=await route.fetch({url:url.href.replace('/src/','/output/start/src/')})
    await route.fulfill({response:res})
  })
}
await page.goto('http://localhost:5288/?room=living',{waitUntil:'domcontentloaded'})
await page.waitForFunction(()=>window.__aura?.renderer,null,{timeout:160000})
report.first=Date.now()-start
await page.waitForFunction(()=>__aura.ready,null,{timeout:160000})
report.detail=Date.now()-start
console.log('load',report.first,report.detail)
await page.waitForTimeout(1400)
const snap=async n=>{
  const b=await page.screenshot({path:folder+n+'.png'})
  await sharp(b).resize({width:860,withoutEnlargement:true}).jpeg({quality:93}).toFile(folder+n+'.jpg')
}
const memory=()=>page.evaluate(()=>({MiB:Math.round([...allocations.values()].reduce((s,v)=>s+v,0)/1048576),...__aura.stats}))
report.samples=[]
for(const id of photos||stage==='diagnosis'||stage.startsWith('iteration')?[]:['living','dining','kitchen','bed4','bath4','pool']){
  if(process.env.AURA_ZONES&&!process.env.AURA_ZONES.split(',').includes(id))continue
  await page.evaluate(id=>__aura.ui.jump(id),id)
  await page.waitForTimeout(740)
  await page.evaluate(()=>__aura.M.refine())
  await page.waitForTimeout(1150)
  await page.keyboard.down('ArrowLeft')
  const result=await page.evaluate(async()=>{
    const a=window.__aura,gl=a.renderer.getContext()
    const samples=[],transitions=[]
    let zone=a.M.zone,revision=a.lights.version
    let start=performance.now(),prev=start,x=a.state.x,z=a.state.z,length=0
    while(prev-start<3500){
      await new Promise(requestAnimationFrame)
      const now=performance.now()
      length+=Math.hypot(a.state.x-x,a.state.z-z);x=a.state.x;z=a.state.z
      if(zone!==a.M.zone||revision!==a.lights.version||now-prev>23)transitions.push({ms:Math.round(now-start),interval:+(now-prev).toFixed(2),zone:a.M.zone,x:+x.toFixed(2),z:+z.toFixed(2),probe:a.lights.version})
      zone=a.M.zone;revision=a.lights.version
      samples.push(now-prev)
      prev=now
    }
    const sorted=samples.slice(2).sort((a,b)=>a-b)
    const p=f=>sorted[Math.min(sorted.length-1,Math.floor(sorted.length*f))]
    return {gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),fps:+(1000*samples.length/(prev-start)).toFixed(1),p95:+p(.95).toFixed(2),p99:+p(.99).toFixed(2),low:+(1000/p(.99)).toFixed(1),distance:+length.toFixed(3),transitions}
  })
  await page.keyboard.up('ArrowLeft')
  report.samples.push({id,...result,...await memory()})
  console.log(id,result.fps,result.low,await memory())
}
if(!mobile&&stage!=='diagnosis'&&!process.argv.includes('metrics')){
  const cameras={
    frontal:[[-1.91615,5.40886,-.97234],[-2.91899,5.20625,6.96197],37.882],
    living:[[-1.95,5.327,-.61],[-4.24,5.031,4.2],53],
    sofa:[[-2.8,5.036,2.77],[-3.4,4.744,4.53],49],
    dining:[[9.73,5.55,.14],[5.91,5,3.54],55],
    kitchen:[[4.18,5.52,4.61],[8.5,5.44,6.6],57],
    wood:[[6.85,5.34,4.13],[8.94,5.44,7.88],47],
    fire:[[-4.77,5.14,5.41],[-7.05,4.91,5.75],46],
    side:[[-5.38,5.24,3.36],[-7.05,4.91,5.75],45],
    suite:[[9.65,1.35,-.73],[11.68,1.13,3.8],54],
    bath:[[10.18,1.49,5.65],[11.45,1.36,6.68],69],
    hall:[[-4.38,1.55,8.48],[9,1.46,8.22],57],
    window:[[-5.92,5.33,3.8],[-1.66,4.94,1.29],54],
    corner:[[-.67,5.22,2.61],[-4.79,4.93,2.94],61],
    glaze:[[-2.35,5.048,1.396],[-2.904,4.6,2.64],46],
    deck:[[14.36,5.57,2.88],[6.71,4.88,-9.6],58],
    coast:[[13.34,5.54,8.85],[33,4.,13.61],52],
    court:[[-4.85,1.79,15.2],[11,3.5,11.06],60,'ground'],
    orchard:[[5,1.85,12.9],[8,1.51,25],54,'ground'],
    seaglass:[[7.6,5.52,-.13],[24,4.24,-3.95],55],
    cape:[[14.65,5.51,-3.08],[32,4,-18],53],
    vista:[[7.6,5.52,-.13],[22,4.2,-14.5],56],
    through:[[9.86,5.57,-1.69],[28,4.45,0],55],
    cliff:[[29,1.58,6.5],[3.32,4.91,-4.86],53,'ground']
  }
  report.cameras=cameras
  for(const [id,cam] of Object.entries(cameras)){
    if(process.env.AURA_SHOTS&&!process.env.AURA_SHOTS.split(',').includes(id))continue
    await page.evaluate(async cam=>{const a=__aura; a.renderer.setPixelRatio(1);a.renderer.setSize(1920,1080);a.post.setSize(1920,1080,1);await a.shot(...cam.slice(0,3),'studio',cam[3])},cam)
    await page.waitForTimeout(1150)
    await snap(id)
    if(id==='fire'&&!stage.startsWith('iteration'))for(let i=1;i<=5;i++){await page.waitForTimeout(240);await snap('fire'+i)}
  }
}
report.materials=await page.evaluate(async()=>{
  const {M,scene,post,lights,renderer}=__aura
  const {catalog}=await import('/src/world/catalog.js')
  const globals=renderer.properties.get(M.walnut).uniforms
  const result={shaders:renderer.info.programs.map(p=>p.fragmentShader&&renderer.getContext().getShaderSource(p.fragmentShader)||'').map(s=>[s.includes('penumbra'),s.includes('uVolumeEye'),s.includes('lightSH(')]).filter(a=>a.some(Boolean)).length,still:post.still?.sample,sky:globals?.uSkyVolume?.value?.image.width,shadow:lights.sun.shadow.mapSize.x,exposure:post.grade.uniforms.uExposure.value,meshes:{},variants:{}}
  const keys=['map','normalMap','roughnessMap','aoMap']
  const info=m=>keys.map(k=>m[k]&&[m[k].name,m[k].image?.width,m[k].image?.height,m[k].colorSpace,m[k].anisotropy])
  scene.traverse(o=>{
    if(!o.isMesh||!o.material?.map?.isTexture)return
    const name=Object.keys(M).find(k=>M[k]===o.material)||o.material.name
    const r=result.meshes[name]??={maps:info(o.material),metal:o.material.metalness,scale:o.material.userData.uvScale?.value,parts:[]}
    const g=o.geometry,uv=g.attributes.uv
    r.parts.push({count:g.attributes.position.count,uv:!!uv,uv2Shared:g.attributes.uv2===uv,asset:o.userData.asset,region:o.userData.region,aperture:!!g.attributes.aperture})
  })
  result.lightFields=Object.fromEntries(['uSkyVolume','uSunVolume','uSupport','uWalls','uPortals'].map(k=>{
    const im=globals?.[k]?.value?.image
    return [k,im?[im.width,im.height,im.depth||1]:null]
  }))
  const programs=renderer.info.programs.map(p=>p.fragmentShader&&renderer.getContext().getShaderSource(p.fragmentShader)||'')
  result.transportPrograms=programs.filter(s=>s.includes('winVis=textureLod')).length
  result.reflectionPrograms=programs.filter(s=>s.includes('vec3 apertureLight(')).length
  result.contactReflection=programs.some(s=>s.includes('vec4 worktop('))
  const pano=scene.background?.image
  result.panorama=[pano?.width,pano?.height]
  result.fabricChannels=[]
  scene.traverse(o=>{if(o.isMesh&&o.material===M.boucle)result.fabricChannels.push(o.geometry.attributes.aperture?.itemSize||0)})
  const task=M.refine
  M.refine=()=>Promise.resolve()
  for(const [k,g] of Object.entries(catalog)){
    result.variants[k]=[]
    for(const [i,opt] of g.options.entries()){
      M.finish(i,k)
      result.variants[k].push({expected:opt.key,actual:g.targets.map(n=>[n,info(M[n])])})
    }
  }
  M.finish(0)
  M.refine=task
  return result
})
assert.equal(errors.length,0)
}finally{
  if(photos){
    const measured=JSON.parse(await readFile('output/playwright/medicion/report.json','utf8'))
    assert.equal(measured.errors.length,0)
    report.photoSession={first:report.first,detail:report.detail}
    report.first=measured.first
    report.detail=measured.detail
    report.samples=measured.samples
    report.metricsSource='medicion/report.json'
  }
  report.warnings=[...warnings]
  await writeFile(folder+'report.json',JSON.stringify(report,null,2))
  await browser.close()
}
