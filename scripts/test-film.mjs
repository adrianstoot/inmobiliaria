import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome', args:['--enable-gpu','--ignore-gpu-blocklist']})
const page=await browser.newPage({viewport:{width:1376,height:774}})
const errors=[]
page.on('pageerror',err=>{errors.push(err.message);console.log(err)})
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());console.log(m.text().slice(-340))})
try{
  await page.routeWebSocket(/localhost:5288/,()=>{})
  await page.goto('http://localhost:5288/film.html?compact',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__aura?.renderer,null,{timeout:160000})
  await page.waitForTimeout(1200)
  const sections=await page.locator('section[id]').evaluateAll(items=>items.map(s=>s.id))
  console.log(sections)
  await page.screenshot({path:'output/playwright/qa/film.jpg'})
  for(const p of [.05,.46,.91]){await page.evaluate(p=>__aura.director={kind:'film',p},p); await page.waitForTimeout(440)}
  for(const t of [.38,.715,.94]){
    await page.evaluate(t=>__aura.director={kind:'day',t},t)
    await page.waitForFunction(k=>window.__aura.scene.background?.name===k,t<.5?'day':t<.8?'sunset':'blue',{timeout:90000})
    await page.waitForTimeout(1350)
    console.log('HDR',await page.evaluate(()=>__aura.scene.background?.image?.width))
  }
  await page.evaluate(()=>{__aura.director=null;document.querySelector('[data-collection="2"]').click()})
  assert.equal(await page.evaluate(()=>__aura.M.choices.suelo),2)
  await page.evaluate(()=>document.querySelector('[data-walk]').click())
  await page.waitForSelector('#walk',{timeout:10000})
  await page.waitForTimeout(1100)
  await page.screenshot({path:'output/playwright/qa/film-walk.jpg'})
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  await writeFile('output/playwright/qa/film.json',JSON.stringify({sections,errors},null,2))
  assert.deepEqual(errors,[])
}finally{await browser.close()}
