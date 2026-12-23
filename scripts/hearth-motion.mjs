import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist']})
const page=await browser.newPage({viewport:{width:1280,height:720}})
const dir='output/playwright/'
const errors=[]
try{
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.routeWebSocket(/localhost:5288/,()=>{})
  await page.goto('http://localhost:5288/?capture&room=living',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__aura?.ready,null,{timeout:150000})
  const bytes=[]
  await page.exposeFunction('saveClip',part=>{bytes.push(Buffer.from(part,'base64'))})
  for(const living of process.argv.includes('both')?[true,false]:[process.argv.includes('living')]){
  const file=living?'recorrido':'chimenea'
  bytes.length=0
  const trace=await page.evaluate(async living=>{
    const a=__aura
    const light=a.interior.root.children.find(n=>n.isPointLight&&n.distance===4.8)
    const ease=k=>{const s=Math.max(0,Math.min(1,k));return s*s*(3-2*s)}
    const target=t=>living?[-3.14+9.7*ease((t-4)/6)+2.32*ease((t-11)/6),5.06,4.1-1.42*ease((t-5)/6)+3.94*ease((t-11)/5)]:[-7.02,4.91,5.75]
    const fov=living?56:49
    const path=t=>{
      if(living)return [-2.74+5.73*ease(t/11)+2.38*ease((t-13)/5),5.41+.126*ease((t-3)/10),-.83+1.12*ease(t/6)+4.67*ease((t-8)/7)]
      const s=Math.max(0,Math.min(1,(t-1.6)/8.6))
      const q=s*s*(3-2*s)
      return [-5.47+.84*q*q*q,5.44-.27*q,2.77+3.16*q]
    }
    await a.shot(path(0),target(0),fov,'clip')
    await new Promise(r=>setTimeout(r,850))
    const stream=document.querySelector('#view').captureStream(30)
    const media=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:8500000})
    const parts=[],frames=[]
    media.ondataavailable=e=>parts.push(e.data)
    const stop=new Promise(r=>media.onstop=r)
    media.start()
    const start=performance.now()
    for(;;){
      await new Promise(requestAnimationFrame)
      const t=(performance.now()-start)/1000,pos=path(t)
      if(!a.plan.canStand(pos[0],pos[2],'upper'))throw Error('Trayectoria fuera de la zona transitable')
      a.shot(pos,target(t),fov,'clip')
      frames.push({t,x:pos[0],z:pos[2],intensity:light.intensity,center:light.position.z})
      if(t>=(living?18.5:15))break
    }
    media.stop()
    await stop
    stream.getTracks().forEach(t=>t.stop())
    const b=new Uint8Array(await new Blob(parts).arrayBuffer())
    for(let i=0;i<b.length;i+=32768)await saveClip(btoa(String.fromCharCode(...b.subarray(i,i+32768))))
    return frames
  },living)
  await writeFile('output/'+file+'.webm',Buffer.concat(bytes))
  const power=trace.map(f=>f.intensity)
  const result={frames:trace.length,duration:trace.at(-1).t,min:Math.min(...power),max:Math.max(...power),errors}
  console.log(result)
  await writeFile(dir+(living?'recorrido':'fire')+'.json',JSON.stringify({...result,trace}))
  assert.deepEqual(errors,[])
  assert.ok(result.min>0&&result.max>result.min)
  execFileSync('ffmpeg',['-y','-loglevel','error','-i','output/'+file+'.webm','-an','-vcodec','libx264','-preset','fast','-crf','16','-movflags','+faststart','-pix_fmt','yuv420p','-metadata','comment=Fuego adaptado de Kaminfeuer de Larvis, https://commons.wikimedia.org/wiki/File:Kaminfeuer.webm · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/',dir+file+'.mp4'])
  }
}finally{await browser.close()}

