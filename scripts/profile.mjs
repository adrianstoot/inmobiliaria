import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist']})
const errors=[]
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const start=Date.now()
const log=(...a)=>console.log(((Date.now()-start)/1000).toFixed(2),...a)
page.on('pageerror',m=>{log(m);errors.push(String(m))})
page.on('console',m=>{log(m.text().slice(-440));if(m.type()==='error')errors.push(m.text())})
await page.routeWebSocket(/localhost:5288/,()=>{})
try{
await page.addInitScript(()=>addEventListener('DOMContentLoaded',()=>{
 const el=document.querySelector('#loader small')
 if(el)new MutationObserver(()=>console.log(el.innerText)).observe(el,{childList:true})
}))
await page.goto('http://localhost:5288/?room=living&'+(process.argv[2]||''),{waitUntil:'domcontentloaded'})
await page.waitForFunction(()=>window.__aura?.renderer,null,{timeout:160000})
const firstFrame=(Date.now()-start)/1000
log('first frame',firstFrame)
await page.waitForFunction(()=>__aura.ready,null,{timeout:160000})
const detail=(Date.now()-start)/1000
log('high detail',detail)
log('destinations',await page.evaluate(()=>__aura.ui.destinations.filter(p=>!__aura.plan.canStand(p.pos[0],p.pos[2],p.level)).map(p=>p.id)))
const results=[]
for(const key of ['living','kitchen','bed4','bath4','pool']){
 const pos={living:[1.1,5.55,5.65],kitchen:[4.18,5.52,4.61],bed4:[9.65,1.35,-.73],bath4:[10.18,1.49,5.65],pool:[15,5.55,-4.45]}[key]
 await page.evaluate(({key,pos})=>{
   const a=window.__aura
   if(a.ui.jump)a.ui.jump(key)
   else a.shot(pos,[key==='living'?-5:11,key==='living'?5:1.5,3.8],58,'test')
 },{key,pos})
 await page.waitForTimeout(640)
 await page.evaluate(()=>__aura.M.refine())
 await page.waitForTimeout(1600)
 await page.keyboard.down('ArrowLeft')
 const data=await page.evaluate(async()=>{
    const a=__aura
    const frames=[]
    const start=performance.now()
    const c=a.camera
    let last=start
    while(last-start<3000){
      await new Promise(requestAnimationFrame)
      const now=performance.now()
      frames.push(now-last);last=now
    }
    const ordered=frames.slice(2).sort((a,b)=>a-b)
    const gl=a.renderer.getContext()
    return {gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),fps:Math.round(1000*frames.length/(last-start)),p95:Math.round(ordered[Math.floor(ordered.length*.95)]*10)/10,stats:a.stats,shaders:a.renderer.info.programs.length,visible:a.state}
 })
 await page.keyboard.up('ArrowLeft')
 log(key,data)
 results.push({key,...data})
}
await writeFile('output/playwright/profile'+(process.argv[2]||'')+'.json',JSON.stringify({firstFrame,detail,results,errors},null,2))
}finally{await browser.close()}
