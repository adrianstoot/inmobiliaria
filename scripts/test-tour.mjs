import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import sharp from 'sharp'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist']})
const errors=[],warnings=[]
const folder='output/playwright/qa/'
await fs.mkdir(folder,{recursive:true})
const report={errors,warnings}
async function test(mobile){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:810},hasTouch:mobile,isMobile:mobile})
  page.on('pageerror',err=>{errors.push(err.message);console.log(err)})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text()); if(m.type()==='warning')warnings.push(m.text());if(m.type()==='error')console.log(m.text().slice(-800))})
  await page.routeWebSocket(/localhost:5288/,()=>{})
  const shot=async n=>{
    await page.waitForTimeout(550)
    const b=await page.screenshot({path:folder+n+'.png'})
    await sharp(b).resize({width:840,withoutEnlargement:true}).jpeg({quality:90}).toFile(folder+n+'.jpg')
  }
  await page.goto('http://localhost:5288/?compact&room=living',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__aura?.ready,null,{timeout:145000})
  await page.waitForTimeout(900)
  const check=fn=>page.evaluate(fn)
  const click=sel=>mobile?page.tap(sel):page.click(sel)
  const title=()=>page.locator('h1').innerText()
  const illegal=await check(()=>__aura.ui.destinations.filter(p=>!__aura.plan.canStand(p.pos[0],p.pos[2],p.level)).map(p=>p.id))
  assert.deepEqual(illegal,[])
  const marker=()=>check(()=>document.querySelector('#smallPlan .position').getAttribute('transform'))
  const prev=await marker()
  await shot(mobile?'mobile':'entry')
  if(mobile){
    const c=await page.context().newCDPSession(page)
    for(const [type,pts] of [['touchStart',[{x:68,y:742}]],['touchMove',[{x:69,y:712}]],['touchEnd',[]]]){
      await c.send('Input.dispatchTouchEvent',{type,touchPoints:pts})
      await page.waitForTimeout(280)
    }
    assert.notEqual(await marker(),prev)
  }else{
    await page.keyboard.down('w')
    await page.waitForTimeout(380)
    await page.keyboard.up('w')
    assert.notEqual(await marker(),prev)
    const state=await check(()=>__aura.state.yaw)
    await check(()=>{HTMLCanvasElement.prototype.requestPointerLock=()=>Promise.reject(new Error('iframe'))})
    await click('#help')
    await click('#lock')
    await page.mouse.move(511,347);await page.mouse.down()
    await page.mouse.move(831,326,{steps:5});await page.mouse.up()
    await page.waitForTimeout(300)
    assert.ok(Math.abs((await check(()=>__aura.state.yaw))-state)>.23)
    await click('#next')
    assert.equal(await title(),'Chimenea')
    await click('#next')
    assert.equal(await title(),'Comedor')
  }
  await click('#mini')
  await click('[data-floor="lower"]')
  await shot(mobile?'mobile-map':'map')
  await click('#spots [data-go="bed4"]')
  assert.equal(await title(),'Dormitorio principal')
  await shot(mobile?'mobile-bed':'bed')
  if(!mobile){
    await page.keyboard.press('m')
    await click('#bigPlan [data-go="bath4"] circle')
    assert.equal(await title(),'Baño principal')
    await click('#settings')
    await click('[data-style="2"]')
    await click('[data-part=suelo][data-index="1"]')
    report.custom=await check(()=>__aura.M.choices)
    assert.equal(report.custom.suelo,1)
    assert.equal(report.custom.paredes,2)
    assert.equal(report.custom.sofa,2)
    assert.equal(Object.keys(report.custom).length,9)
    await click('#restart')
    assert.equal(await page.textContent('#options output'),'0 €')
    await page.keyboard.press('Escape')
    await check(()=>__aura.ui.jump('living'))
    await click('#settings')
    await click('[data-style="0"]')
    for(const key of ['sunset','blue','day']){
      await click('[data-sky="'+key+'"]')
      await page.waitForFunction(k=>__aura.lights.mode===k,key,{timeout:45000})
      await page.keyboard.press('Escape')
      await shot(key)
      if(key!=='day')await click('#settings')
    }
    for(const [index,pos,tgt,fov] of [[1,[-1.95,5.25,-.61],[-4.21,4.99,4.2],53],[2,[-1.93,5.19,1.05],[-4.86,5.01,4.34],55],[3,[-5.92,5.33,3.8],[-1.66,4.94,1.29],54],[4,[-.67,5.22,2.61],[-4.79,4.93,2.94],61],[5,[-1.7,5.23,-.52],[-5.34,4.94,3.52],52],[6,[-2.615,5.25,.25],[-3.48,4.96,4.59],55]]){
      await page.evaluate(a=>__aura.shot(...a),[pos,tgt,fov,'09'])
      await shot('angle'+index)
    }
  }
  await page.close()
  console.log('passed',mobile?'touch':'desktop')
}
try{
  if(!process.argv.includes('mobile'))await test(false)
  if(!process.argv.includes('desktop'))await test(true)
  assert.deepEqual(errors,[])
}finally{
  await fs.writeFile(folder+'test.json',JSON.stringify(report,null,2))
  await browser.close()
}
