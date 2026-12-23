import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import {createHash} from 'node:crypto'
const home='output/source'
const sources=JSON.parse(await fs.readFile(new URL('./fab-sources.json',import.meta.url)))
const sha=async file=>createHash('sha256').update(await fs.readFile(file)).digest('hex')
await fs.mkdir(home,{recursive:true})
const b=await chromium.launch({channel:'chrome'})
const p=await b.newPage({locale:'en-US',acceptDownloads:true})
p.setDefaultTimeout(7500)
try{
const item=async (url,key)=>{
 const dest='output/source/fab-'+key+'.zip'
 if(await fs.stat(dest).catch(()=>null)){
   if(await sha(dest)!==sources[key].sourceSHA256)throw Error('Local ZIP differs from the inventory. Kept '+dest)
   return
 }
 await p.goto(url,{waitUntil:'domcontentloaded',timeout:25000})
 await p.getByRole('button',{name:'Download',exact:true}).waitFor({timeout:8000}).catch(()=>{})
 await p.getByText('Standard License',{exact:true}).first().waitFor({timeout:6200}).catch(()=>{})
 const text=await p.locator('body').innerText()
 if(!text.includes('Quixel Megascans')||!text.includes('Standard License')||!text.includes('Material & Textures')||!await p.getByRole('heading',{name:'Free',exact:true}).isVisible())throw Error('Not a free standard material '+text.slice(-490))
 const d=p.getByText('Download',{exact:true}).first()
 await d.click()
 await p.waitForTimeout(900)
 const license=p.getByRole('checkbox',{name:'I have read and agree to the Fab End User License Agreement'})
 if(await license.count()){
   if(!process.argv.includes('--accept-free-fab-standard'))throw Error('Read https://www.fab.com/eula and download manually or explicitly opt in to the Fab Standard licence with --accept-free-fab-standard')
   await license.check({force:true})
   await p.getByRole('button',{name:'Accept',exact:true}).click()
   await p.waitForTimeout(1400)
 }
 await p.getByRole('button',{name:/Download (image|texture set|GLTF) asset/i}).first().waitFor()
 const choice=p.getByRole('listitem').filter({hasText:/_4k(_ue_high)?\.zip/i}).filter({has:p.getByRole('button',{name:/Download (image|texture set|GLTF) asset/i})}).first()
 const name=await choice.innerText()
 const downloaded=p.waitForEvent('download',{timeout:60000})
 await choice.getByRole('button',{name:/Download (image|texture set|GLTF) asset/i}).click()
 const file=await downloaded
 if(!name.includes(sources[key].archive))throw Error('Source changed on Fab')
 await file.saveAs(dest)
 if(await sha(dest)!==sources[key].sourceSHA256)throw Error('Source checksum differs. Inspect '+dest)
 const record={key,url,name,maps:text.split('Maps:')[1]?.split('\n')[0],scan:text.split('Scan Area:')[1]?.split('\n')[0],license:'Fab Standard License',provider:'Quixel Megascans'}
 await fs.writeFile('output/source/fab-'+key+'.json',JSON.stringify(record))
 console.log('OK',key,url,name)
}
for(const [key,source] of Object.entries(sources)){
 if(!/^https:\/\/www\.fab\.com\/listings\/[\da-f-]+$/.test(source.url))throw Error(key)
 await item(source.url,key)
}
}finally{await b.close()}
