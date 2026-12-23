import {chromium} from 'playwright'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {catalog} from '../src/world/catalog.js'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist']})
const page=await browser.newPage({viewport:{width:1360,height:765}})
const path='output/playwright/review/'
await mkdir(path,{recursive:true})
const report={errors:[],rooms:[],finishes:[]}
page.on('pageerror',err=>report.errors.push(err.message))
page.on('console',m=>{if(m.type()==='error'||m.text().includes('Se conserva el acabado inicial'))report.errors.push(m.text())})
const sheet=async (name,files,cols,w)=>{
  const h=Math.round(w*9/16)
  const items=await Promise.all(files.map(async(file,i)=>({input:await sharp(path+file+'.jpg').resize(w,h).png().toBuffer(),top:(h+3)*Math.floor(i/cols),left:(w+3)*(i%cols)})))
  await sharp({create:{width:(w+3)*cols-3,height:(h+3)*Math.ceil(files.length/cols)-3,channels:3,background:'#f1e7d9'}}).composite(items).jpeg({quality:93}).toFile(path+name+'.jpg')
}
async function snap(key){
  await page.waitForTimeout(660)
  await page.screenshot({path:path+key+'.jpg',type:'jpeg',quality:94})
  const rgb=await sharp(path+key+'.jpg').stats()
  assert.ok(rgb.channels[0].stdev>4,key)
}
try{
  await page.routeWebSocket(/localhost:5288/,()=>{})
  await page.goto('http://localhost:5288/?capture&room=living',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__aura?.ready,null,{timeout:155000})
  const rooms=await page.evaluate(()=>__aura.ui.destinations)
  for(const d of rooms){
    await page.evaluate(d=>__aura.shot(d.pos,d.tgt,d.fov,'review',d.level),d)
    await snap(d.id)
    report.rooms.push(d.id)
    console.log(d.id)
  }
  await sheet('rooms',report.rooms,3,436)
  const {cameras}=JSON.parse(await readFile('output/playwright/referencia/report.json','utf8'))
  const targets={suelo:'dining',paredes:'living',sofa:'sofa',madera:'wood',piedra:'kitchen',hogar:'side',cama:'suite',cojines:'sofa',bano:'bath4'}
  if(!process.argv.includes('rooms'))for(const [k,g] of Object.entries(catalog)){
    const id=targets[k],d=rooms.find(d=>d.id===id)
    const cam=cameras[id]||[d.pos,d.tgt,d.fov]
    await page.evaluate(cam=>__aura.shot(...cam,'review'),cam)
    for(const i of [0,1,2,3]){
      await page.evaluate(async([k,i])=>{const a=__aura;await a.M.finish(i,k);a.lights.refresh()},[k,i])
      await snap(k+i)
      report.finishes.push(k+i)
    }
    await page.evaluate(async k=>{await __aura.M.finish(0,k);__aura.lights.refresh()},k)
    console.log(k,g.options.length)
  }
  if(report.finishes.length)await sheet('finishes',report.finishes,4,326)
  assert.deepEqual(report.errors,[])
}finally{
  await writeFile(path+'report.json',JSON.stringify(report,null,2))
  await browser.close()
}
