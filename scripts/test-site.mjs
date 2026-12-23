import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const dir='output/playwright/site/'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist']})
try{
  for(const mobile of [false,true]){
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1600,height:940},isMobile:mobile,hasTouch:mobile})
    const errors=[]
    page.on('pageerror',m=>{console.log(m);errors.push(m.message)})
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(-500))}})
    await page.routeWebSocket(/localhost:5288/,()=>{})
    const snap=async n=>{
      const path=dir+(mobile?'phone':'desktop')+n
      const b=await page.screenshot({path:path+'.png'})
      await sharp(b).resize({width:1060,withoutEnlargement:true}).jpeg({quality:91}).toFile(path+'.jpg')
    }
    const t=Date.now()
    await page.goto('http://localhost:5288/',{waitUntil:'domcontentloaded'})
    await page.waitForSelector('#arrival .coast img',{timeout:15000})
    await page.waitForTimeout(1200)
    await snap('')
    console.log('first screenshot',Date.now()-t)
    if(!process.argv.includes('quick')){
      await page.click('#villaPin')
      await page.waitForTimeout(400)
      await snap('Zoom')
      await page.click('#villaPin')
      await page.click('#villaPin')
      const [kmz]=await Promise.all([page.waitForEvent('download'),page.click('.earthLinks a[download]')])
      assert.equal(kmz.suggestedFilename(),'aura-sintra.kmz')
      await page.click('#enter')
      await page.waitForSelector('#arrival',{state:'hidden',timeout:145000})
      await page.waitForTimeout(1200)
      await snap('Tour')
      const first=await page.evaluate(()=>[__aura.state.x,__aura.state.z,__aura.state.yaw])
      assert.ok(Math.abs(first[0]+5.92)<.01&&Math.abs(first[1]-3.8)<.01)
      assert.ok(Math.cos(first[2])>.25&&Math.sin(first[2])<-.5)
      await page.click('#settings')
      await page.click('[data-part=sofa][data-index="3"]')
      await page.click('[data-part=suelo][data-index="2"]')
      await page.waitForTimeout(1200)
      await snap('Options')
      assert.equal(await page.textContent('#options output'),'4.500 €')
      await page.click('#closeOpts')
      await page.click('#siteButton')
      await page.waitForSelector('#arrival')
      await page.click('#enter')
      await page.waitForSelector('#arrival',{state:'hidden'})
      assert.equal(await page.textContent('#options output'),'4.500 €')
    }
    await page.close()
    assert.deepEqual(errors,[])
  }
}finally{await browser.close()}
