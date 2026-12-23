import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import sharp from 'sharp'

const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
try{
  const page=await browser.newPage()
  const folder='public/assets/samples'
  await mkdir(folder,{recursive:true})
  await page.route('**/studio',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
  await page.goto('http://localhost:5288/studio')
  await page.exposeFunction('save',async(id,data)=>{
    await sharp(Buffer.from(data.split(',')[1],'base64')).resize(152).webp({quality:94}).toFile(folder+'/'+id+'.webp')
  })
  await page.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {catalog}=await import('/src/world/catalog.js')
    const {prepareScans}=await import('/src/world/finishes.js')
    const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
    renderer.setSize(400,400)
    renderer.toneMapping=T.AgXToneMapping
    const scans=prepareScans(renderer)
    await scans.ready
    const scene=new T.Scene()
    const cam=new T.OrthographicCamera(-1.01,1.01,1.01,-1.01,.1,10)
    cam.position.z=3
    const key=new T.DirectionalLight(0xffefdc,6)
    key.position.set(-4,6,3)
    const rim=new T.DirectionalLight(0xe4eeff,4)
    rim.position.set(6,1,-4)
    const mesh=new T.Mesh(new T.SphereGeometry(1,128,64),new T.MeshStandardMaterial())
    mesh.rotation.z=-.42
    scene.add(mesh,key,rim,new T.HemisphereLight(0xfffefa,0xf7ceb3,.84))
    for(const [k,g] of Object.entries(catalog)){
      for(const [i,opt] of g.options.entries()){
        const {map,normalMap,roughnessMap}=scans.sets[opt.key]
        const close=['sofa','cama','cojines'].includes(k)
        for(const t of [map,normalMap,roughnessMap]){
          const ratio=t.image.width/t.image.height
          t.repeat.set(close?.66:2.31,(close?.33:1.155)*ratio)
        }
        const mat=mesh.material
        mat.color.setHex(opt.color)
        Object.assign(mat,{map,normalMap,roughnessMap,aoMap:roughnessMap,roughness:opt.key==='leather'?.76:1})
        mat.normalScale.setScalar(close?1.45:.93)
        mat.needsUpdate=true
        renderer.render(scene,cam)
        await window.save(k+'-'+i,renderer.domElement.toDataURL())
      }
    }
  })
}finally{await browser.close()}
