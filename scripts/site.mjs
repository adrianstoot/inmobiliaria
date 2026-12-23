import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {geo,local,plot,site,tones,villa} from '../src/world/site.js'
import {BoxGeometry} from 'three'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'

const source='https://api.openstreetmap.org/api/0.6/map.json?bbox=-9.480,38.825,-9.455,38.846'
const cache='output/sintra.json'
await mkdir('output',{recursive:true})
const raw=await readFile(cache,'utf8').catch(async()=>{
  const r=await fetch(source, {headers:{'User-Agent':'AURA architectural demo, offline location study'}})
  if(!r.ok)throw Error(r.status)
  const data=await r.text()
  await writeFile(cache,data)
  return data
})
const nodes=new Map(),roads=[],buildings=[],cliff=[],coast=[]
const round=x=>+x.toFixed(2)
const {elements,license,attribution}=JSON.parse(raw)
for(const v of elements)if(v.type==='node')nodes.set(v.id,local(v.lat,v.lon).map(round))
for(const w of elements.filter(w=>w.nodes&&w.tags)){
  const path=w.nodes.map(i=>nodes.get(i))
  const t=w.tags
  if(!path.some(([x,z])=>Math.max(Math.abs(x),Math.abs(z))<360))continue
  if(t.building&&w.nodes.at(-1)===w.nodes[0]){
    const h=parseFloat(t.height)||Number(t['building:levels'])*3.1||([3.3,6.1,5.75,3.8])[w.id%4]
    const pts=path.slice(0,-1)
    if(pts.length>2)buildings.push({id:w.id,pts,h:round(h)})
  }else if(t.highway){
    const width=({primary:7,secondary:6.5,tertiary:6,residential:4.7,service:3,unclassified:4,living_street:4,path:1.2,footway:1,track:2.6})[t.highway]
    if(width)roads.push({width,path})
  }else if(t.natural==='cliff'||t.natural==='coastline'){
    const p=path.filter(([x,z])=>Math.abs(x)<265&&Math.abs(z)<95)
    if(p.length>3)(t.natural==='cliff'?cliff:coast).push(...p)
  }
}
assert.ok(buildings.length>20&&cliff.length>15&&coast.length>3)
for(const b of buildings)for(const [x,z] of b.pts)assert.ok(x< -14||x>20||z< -11.6||z>16.5+(x+14)*.0575,'Plot conflict '+b.id)
const folder='public/assets/'
await writeFile(folder+'sintra.json',JSON.stringify({source,license,attribution,roads,cliff,coast,buildings}))
console.log(buildings.length,'buildings',roads.length,'streets')
const groups={}
villa((mat,w,h,d,x,y,z)=>{
  const geo=new BoxGeometry(w,h,d).translate(x,y,z).toNonIndexed()
  const dest=groups[mat]??=[]
  const a=geo.attributes.position.array
  for(let i=0;i<a.length;i+=3){
    const [lon,lat]=geoPoint(a[i],a[i+2])
    dest.push(+lon.toFixed(5),+lat.toFixed(5),+a[i+1].toFixed(5))
  }
})
function geoPoint(x,z){
  const angle=site.heading*Math.PI/180
  return [x*Math.sin(angle)+z*Math.cos(angle),x*Math.cos(angle)-z*Math.sin(angle)]
}
const parts=Object.keys(groups)
const all=fn=>parts.map(fn).join('')
const color=id=>[16,8,0].map(n=>((tones[id]>>n&255)/255).toFixed(4)).join(' ')+' 1'
const mesh='<?xml version="1.0" encoding="UTF-8"?>'+
 '<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1"><asset><created>2026-12-23T00:00:00Z</created><modified>2026-12-23T00:00:00Z</modified><unit meter="1" name="meter"/><up_axis>Z_UP</up_axis></asset>'+
 '<library_effects>'+all(m=>'<effect id="ef-'+m+'"><profile_COMMON><technique sid="common"><lambert><diffuse><color>'+color(m)+'</color></diffuse></lambert></technique></profile_COMMON></effect>')+'</library_effects>'+
 '<library_materials>'+all(m=>'<material id="mat-'+m+'"><instance_effect url="#ef-'+m+'"/></material>')+'</library_materials>'+
 '<library_geometries>'+all(m=>{
   const a=groups[m]
   return '<geometry id="g-'+m+'"><mesh><source id="src-'+m+'"><float_array id="arr-'+m+'" count="'+a.length+'">'+a.join(' ')+'</float_array><technique_common><accessor source="#arr-'+m+'" count="'+a.length/3+'" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source><vertices id="verts-'+m+'"><input semantic="POSITION" source="#src-'+m+'"/></vertices><triangles material="'+m+'" count="'+a.length/9+'"><input semantic="VERTEX" source="#verts-'+m+'" offset="0"/><p>'+Array.from({length:a.length/3},(_,i)=>i).join(' ')+'</p></triangles></mesh></geometry>'
 })+'</library_geometries><library_visual_scenes><visual_scene id="Scene"><node id="AURA">'+all(m=>'<instance_geometry url="#g-'+m+'"><bind_material><technique_common><instance_material symbol="'+m+'" target="#mat-'+m+'"/></technique_common></bind_material></instance_geometry>')+'</node></visual_scene></library_visual_scenes><scene><instance_visual_scene url="#Scene"/></scene></COLLADA>'
function ring(path,h=0){
  const pts=path.map(p=>geo(...p))
  const area=pts.reduce((a,[x,y],i)=>a+x*pts[(i+1)%pts.length][1]-y*pts[(i+1)%pts.length][0],0)
  if(area<0)pts.reverse()
  pts.push(pts[0])
  return '<outerBoundaryIs><LinearRing><coordinates>'+pts.map(([x,y])=>x.toFixed(8)+','+y.toFixed(8)+','+h).join(' ')+'</coordinates></LinearRing></outerBoundaryIs>'
}
const location='<longitude>'+site.lon+'</longitude><latitude>'+site.lat+'</latitude>'
const begin='<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>AURA · Sintra · Simulación</name><description>Estudio de implantación ficticio. Límites y alturas orientativos. Cartografía © OpenStreetMap contributors (ODbL) https://www.openstreetmap.org/copyright</description><LookAt>'+location+'<altitude>4</altitude><heading>117</heading><tilt>53</tilt><range>128</range><altitudeMode>relativeToGround</altitudeMode></LookAt>'+
 '<Style id="context"><LineStyle><width>0</width></LineStyle><PolyStyle><color>ffdbecf2</color><outline>0</outline></PolyStyle></Style>'+
 '<Placemark><name>Parcela de demostración</name><Style><LineStyle><color>ff6ebbec</color><width>3</width></LineStyle><PolyStyle><color>456ebbec</color></PolyStyle></Style><Polygon><altitudeMode>clampToGround</altitudeMode>'+ring(plot)+'</Polygon></Placemark>'
const end='</Document></kml>'
const kml=begin+'<Placemark><name>Casa AURA · Propuesta</name><Model><altitudeMode>relativeToGround</altitudeMode><Location>'+location+'<altitude>0</altitude></Location><Link><href>models/villa.dae</href></Link></Model></Placemark>'+
 '<Folder><name>Entorno aproximado · © OpenStreetMap</name>'+buildings.filter(b=>b.pts.every(p=>Math.hypot(...p)<190)).map(b=>'<Placemark><styleUrl>#context</styleUrl><Polygon><extrude>1</extrude><altitudeMode>relativeToGround</altitudeMode>'+ring(b.pts,b.h)+'</Polygon></Placemark>').join('')+'</Folder>'+end
await writeFile(folder+'aura-sintra.kmz',zipSync({'doc.kml':strToU8(kml),'models/villa.dae':strToU8(mesh)}))
await writeFile(folder+'aura-parcela.kml',begin+end)
