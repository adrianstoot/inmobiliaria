import {preview} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {writeFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const out='output/playwright/qa/'
await mkdir(out,{recursive:true})
const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}})
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist']})
const page=await browser.newPage({viewport:{width:1366,height:768}})
const errors=[]
page.on('pageerror',err=>{errors.push(err.message);console.log(err)})
page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(-800))}})
page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
try{
  for(const [name,count] of [['comparativa',7],['estudio',18]]){
  await page.goto(pathToFileURL(path.resolve('output/playwright/'+name+'.html')).href)
  assert.equal(await page.locator('nav button').count(),count)
  for(const btn of await page.locator('nav button').all()){
    await btn.click()
    assert.ok(await page.evaluate(async()=>{
      const images=[...document.querySelectorAll('section img')]
      await Promise.all(images.map(i=>i.decode()))
      return images.every(i=>i.naturalWidth===1920&&i.naturalHeight===1080)
    }))
  }
  await page.locator('nav button').nth(4).click()
  await page.locator('input').fill('45')
  await page.waitForTimeout(300)
  await page.screenshot({path:out+'comparison.jpg'})
  if(name==='estudio'){
    await page.waitForFunction(()=>[...document.querySelectorAll('video')].every(v=>v.duration>14))
    for(const video of await page.locator('video').all()){
      await video.evaluate(v=>v.play())
      await page.waitForFunction(()=>[...document.querySelectorAll('video')].some(v=>!v.paused&&v.currentTime>.25))
      await video.evaluate(v=>v.pause())
    }
  }
  }
  console.log('All 50 full-size captures and playback passed')
  const url=server.resolvedUrls.local[0]
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.click('#villaPin')
  await page.screenshot({path:out+'production-map.jpg'})
  await page.click('#enter')
  await page.waitForSelector('#arrival',{state:'hidden',timeout:145000})
  await page.waitForSelector('#loader.done',{state:'attached',timeout:145000})
  await page.waitForTimeout(1000)
  await page.screenshot({path:out+'production.jpg'})
  await page.click('#mini')
  await page.click('[data-floor=lower]')
  await page.click('#spots [data-go=bed4]')
  assert.equal(await page.locator('h1').innerText(),'Dormitorio principal')
  await page.waitForTimeout(2300)
  await page.click('#settings')
  await page.click('[data-style="2"]')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(700)
  await page.screenshot({path:out+'production-bed.jpg'})
  assert.deepEqual(errors,[])
  await writeFile(out+'production.json',JSON.stringify({errors,checkedScreenshots:50,passed:true},null,2))
  console.log('Production tour passed')
}finally{await browser.close();server.httpServer.close()}
