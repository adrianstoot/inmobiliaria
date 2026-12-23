import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {catalog,total,euros} from '../src/world/catalog.js'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist']})
const out={errors:[]}
try{
for(const mobile of [false,true]){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1400,height:800},hasTouch:mobile,isMobile:mobile})
  const run=out[mobile?'touch':'desktop']={changes:[],cycles:[]}
  await page.routeWebSocket(/localhost:5288/,()=>{})
  page.on('pageerror',err=>out.errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('Se conserva el acabado inicial'))out.errors.push(m.text())})
  const ready=()=>page.waitForFunction(()=>window.__aura?.ready,null,{timeout:155000})
  const select=async s=>{
    if(mobile)await page.tap(s)
    else await page.click(s)
    await page.waitForFunction(()=>!document.querySelector('#options [aria-busy]'),null,{timeout:60000})
    await page.waitForTimeout(140)
  }
  await page.goto('http://localhost:5288/?room=living',{waitUntil:'domcontentloaded'})
  await ready()
  const choices=Object.fromEntries(Object.keys(catalog).map(k=>[k,0]))
  await select('#settings')
  for(const [key,group] of Object.entries(catalog)){
    for(const i of [1,2,3,0]){
      const opt=group.options[i]
      await select('[data-part="'+key+'"][data-index="'+i+'"]')
      choices[key]=i
      assert.equal(await page.textContent('#options output'),euros(total(choices)))
      const actual=await page.evaluate(targets=>{
        const {M,scene}=__aura
        return targets.map(n=>{
          const m=M[n]
          let meshes=0
          scene.traverse(o=>{if(o.isMesh&&[o.material].flat().includes(m))meshes++})
          return {name:n,meshes,bindings:['map','roughnessMap','normalMap','aoMap'].map(k=>[m[k].name,m[k].colorSpace,m[k].image.width,m[k].image.height])}
        })
      },group.targets)
      run.changes.push({key,i,total:total(choices),actual})
      for(const {name,meshes,bindings} of actual){
        assert.ok(meshes>0,name)
        const surface=name==='plaster'&&!i?'paint':opt.key
        for(const [j,[url,space,w,h]] of bindings.entries()){
          assert.ok(url.includes('/'+surface+'-'),url+' != '+surface)
          assert.equal(space,j===0?'srgb':'')
          assert.ok(w*h>0)
          if(!j&&surface===opt.key)assert.equal(Math.max(w,h),mobile?1024:4096,url)
        }
      }
    }
    console.log(key,run.changes.length)
  }
  for(let i=0;i<3;i++){
    for(const style of [1,2,0])await select('[data-style="'+style+'"]')
    const entry=await page.evaluate(()=>({...__aura.renderer.info.memory,programs:__aura.renderer.info.programs.length}))
    run.cycles.push(entry)
    console.log('cycle',entry)
  }
  const [a,b]=run.cycles.slice(-2)
  assert.ok(b.textures<=a.textures+1&&b.geometries<=a.geometries+1&&b.programs<=a.programs+1)
  await select('[data-style="1"]')
  await select('#restart')
  assert.equal(await page.textContent('#options output'),'0 €')
  await select('#closeOpts')
  for(const id of ['kitchen','bed4','bath4','living']){
    await page.evaluate(id=>__aura.ui.jump(id),id)
    await page.waitForTimeout(900)
    await page.evaluate(()=>__aura.M.refine())
  }
  await page.reload({waitUntil:'domcontentloaded'})
  await ready()
  assert.equal(await page.textContent('#options output'),'0 €')
  run.reloaded=true
  await page.close()
}
assert.deepEqual(out.errors,[])
}finally{
  await writeFile('output/playwright/finishes.json',JSON.stringify(out,null,2))
  await browser.close()
}
