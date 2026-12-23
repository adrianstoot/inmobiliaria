import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome', args:['--enable-gpu']})
try{
 const page=await browser.newPage()
 page.on('pageerror',console.error);page.on('console',m=>console.log(m.text().slice(-400)))
 await page.routeWebSocket(/localhost:5288/,()=>{})
 await page.goto('http://localhost:5288/film.html?bake')
 await page.waitForFunction(()=>window.__aura?.interior,null,{timeout:90000})
 const parts=[],panelParts=[]
 await page.exposeFunction('saveCloth',s=>{panelParts.push(Buffer.from(s,'base64'))})
 await page.exposeFunction('savePart',s=>{parts.push(Buffer.from(s,'base64'))})
 await page.evaluate(async()=>{
  const {house,interior,M}=window.__aura
  const values=new Map([[M.accentWall,.56],[M.soffit,.79],[M.counter,.56],[M.wallTravertine,.56],[M.wool,.55],[M.hearthStone,.24],[M.walnut,.19],[M.bronze,.13],[M.steel,.08],[M.limestone,.37],[M.boucle,.73],[M.oak,.31],[M.floorOak,.32],[M.plaster,.77],[M.ceiling,.78],[M.soot,.03],[M.travertine,.62]])
  const data=new Float32Array(50000*10)
  let length=0
  const send=async(cloth=false)=>{
    let bin=''
    const bytes=new Uint8Array(data.buffer,0,length*4)
    for(let i=0;i<bytes.length;i+=16000)bin+=String.fromCharCode(...bytes.subarray(i,i+16000))
    await (cloth?window.saveCloth:window.savePart)(btoa(bin))
    length=0
  }
  for(const root of [house.root,interior.root]){
    root.updateMatrixWorld(true)
    const meshes=[]
    root.traverse(o=>{if(o.isMesh&&!o.material.transparent&&!o.material.isShaderMaterial&&!o.material.transmission)meshes.push(o)})
    for(const o of meshes){
      // A 2 mm cord is narrower than one sample on the underlying seat.
      // Let it receive the bake, but avoid interpolating its occlusion across
      // 2 cm of cushion. Its short contact is covered by the screen-space pass.
      if(!o.castShadow&&o.userData.region==='upper'&&(o.material===M.boucle||o.material===M.boucleDark))continue
      const geo=o.geometry,idx=geo.index,p=geo.attributes.position,pt=o.position.clone()
      for(let i=0;i<(idx?.count??p.count);i+=3){
        const mat=Array.isArray(o.material)?o.material[geo.groups.find(g=>i>=g.start&&i<g.start+g.count)?.materialIndex]:o.material
        for(let j=i;j<i+3;j++){
          pt.fromBufferAttribute(p,idx?idx.getX(j):j).applyMatrix4(o.matrixWorld)
          pt.toArray(data,length);length+=3
        }
        data[length++]=values.get(mat)??.43
        if(length===data.length)await send()
      }
    }
  }
  await send()
  const {panels}=await import('/src/world/upholstery.js')
  for(const o of panels(interior,M)){
    const {position:p,normal:n}=o.geometry.attributes
    const pt=o.position.clone(),nm=o.normalMatrix.getNormalMatrix(o.matrixWorld)
    for(let i=0;i<p.count;i++){
      pt.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).toArray(data,length)
      pt.fromBufferAttribute(n,i).applyMatrix3(nm).normalize().toArray(data,length+3)
      length+=6
      if(length>=data.length-6)await send(true)
    }
  }
  await send(true)
 })
 await writeFile('output/fabric.bin',Buffer.concat(panelParts))
 const bytes=Buffer.concat(parts)
 await writeFile('output/room.bin',bytes)
 console.log(bytes.length/40,'triangles')
}finally{await browser.close()}
