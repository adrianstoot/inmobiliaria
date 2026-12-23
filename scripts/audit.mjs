import { chromium } from 'playwright'
import fs from 'node:fs/promises'
import sharp from 'sharp'
const stage = process.argv[2] || 'after'
const fast=stage!=='before'&&stage!=='after'
const before = stage === 'before'
const folder = 'output/playwright/' + stage
await fs.mkdir(folder,{recursive:true})
const browser = await chromium.launch({channel:'chrome', args:['--enable-gpu','--ignore-gpu-blocklist','--disable-background-timer-throttling']})
const page = await browser.newPage({viewport:{width:fast?1360:1920,height:fast?765:1080}})
const errors=[],checks=[]
page.on('pageerror',err=>{errors.push(err.message);console.error(err)})
page.on('console',m=>{if(m.type()==='error')errors.push(m.text()); if(m.type()!=='debug')console.log(m.text().slice(-1100))})
const shots=[
['01-terrace',[15,5.55,-4.45],[-1,4.7,-8],58],
['02-living',[1.1,5.55,5.65],[-4.5,4.98,0.2],58],
['03-hearth',[-1.95,5.32,0.14],[-5.35,4.95,4.72],51],
['04-kitchen',[4.18,5.52,4.61],[8.5,5.44,6.6],57],
['05-bedroom',[9.65,1.35,-0.73],[11.68,1.13,3.8],54],
['06-bath',[10.18,1.49,5.65],[11.45,1.36,6.68],69],
['07-materials',[1.1,5.55,5.65],[-4.5,4.98,0.2],58]]
const capture=async (name,w=760)=>{
 const file=folder+'/'+name+'.png'
 await page.screenshot({path:file})
 await sharp(file).resize(w).jpeg({quality:90}).toFile(folder+'/'+name+'.jpg')
}
try{
await page.routeWebSocket(/localhost:5288/,()=>{})
await page.goto('http://localhost:5288/?capture'+(stage==='after'?'':'&compact'),{waitUntil:'domcontentloaded'})
await page.waitForFunction(()=>window.__aura?.renderer,null,{timeout:100000})
if(!before)await page.waitForFunction(()=>window.__aura.ready,null,{timeout:160000})
console.log(await page.evaluate(()=>{const gl=__aura.renderer.getContext();return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}))
await page.addStyleTag({content:'canvas#view{display:block}.clean #tour{display:none!important}'})
if(before)await page.addStyleTag({content:'body>*:not(canvas){display:none!important}'})
else {await page.waitForTimeout(1500);await capture('00-entry')}
if(!before)shots.unshift(['08-start',[-1.95,5.327,-.61],[-4.24,5.031,4.2],53],['09-bedding',[10.21,1.115,1.79],[11.52,.864,3.23],51])
for (const [name,pos,tgt,fov] of shots){
 await page.evaluate(({pos,tgt,fov,name,before})=>{
 const env={time:18,mist:.04,interior:.65,fire:1,veil:.08}
 if(before) __aura.director={kind:'walk',env,state:{level:pos[1]<3?'lower':'upper',x:pos[0],z:pos[2]},cam:{pos,tgt,fov}}
 else return __aura.shot(pos,tgt,fov,name)
 },{pos,tgt,fov,name,before})
 await page.waitForTimeout(1150)
 if(!before)checks.push(await page.evaluate(name=>{
   const {M}=__aura
   return {name,maps:Object.fromEntries(M.workingSet().map(k=>[k,M.maps(k)?.map.image?.width+'×'+M.maps(k)?.map.image?.height]))}
 },name))
 await capture(name)
 if(name==='08-start'&&stage==='after')await sharp(folder+'/'+name+'.png').resize(1152).blur(6).webp({quality:79}).toFile('public/assets/arrival.webp')
}
console.log(await page.evaluate(()=>{let {memory,render}=__aura.renderer.info;return {memory,render}}))
await fs.writeFile(folder+'/maps.json',JSON.stringify(checks,null,2))
await fs.writeFile(folder+'/errors.json',JSON.stringify(errors))
}finally{await browser.close()}
