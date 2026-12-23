import * as T from 'three'
import {mesh,boxG,rbox} from './interior.js'
import {metricUV} from './materials.js'

// Shallow cut-plaster panels in a recessed timber frame. All measurements
// are in the local plane of the artwork, facing the positive Z axis.
export function relief(root,M,x,y,z,angle,w,h,variant=0){
  const g=new T.Group()
  g.position.set(x,y,z)
  g.rotation.y=angle
  root.add(g)
  const add=(geo,m,x,y,z)=>{
    const part=mesh(geo,m,x,y,z)
    g.add(part)
    return part
  }
  add(boxG(w,h,.031),M.basalt,0,0,.017)
  add(boxG(w-.044,h-.044,.014),M.art,0,0,.037)
  for(const s of [-1,1]){
    add(rbox(w+.036,.018,.062,.003),M.walnut,0,s*(h+.018)/2,.031)
    add(rbox(.018,h,.062,.003),M.walnut,s*(w+.018)/2,0,.031)
  }
  function leaf(m,coords,thickness=.009){
    const path=new T.Shape()
    const [a,b,...rest]=coords
    path.moveTo(a*w,b*h)
    for(let i=0;i<rest.length;i+=6)path.bezierCurveTo(rest[i]*w,rest[i+1]*h,rest[i+2]*w,rest[i+3]*h,rest[i+4]*w,rest[i+5]*h)
    path.closePath()
    const geo=new T.ExtrudeGeometry(path,{depth:thickness,bevelSegments:2,bevelSize:.0015,bevelThickness:.001,curveSegments:26})
    add(metricUV(geo),m,0,0,.044)
  }
  if(variant%2===0){
    leaf(M.ink,[-.438,.411,-.245,.456,.187,.435,.194,.278,.207,.158,-.113,.272,-.09,.084,-.085,-.033,-.31,-.129,-.41,-.042,-.438,.104,-.392,.285,-.438,.411])
    leaf(M.pigment,[.425,.398,.324,.417,.289,.123,.114,.117,-.049,.111,-.084,-.244,-.372,-.199,-.457,-.192,-.434,-.344,-.409,-.404,-.261,-.453,.049,-.345,.115,-.15,.202,.016,.488,-.046,.425,.398],.016)
    leaf(M.ink,[.391,-.079,.311,-.012,.224,-.215,.049,-.351,-.071,-.443,.312,-.407,.405,-.416,.447,-.339,.426,-.25,.391,-.079])
  }else{
    leaf(M.pigment,[-.44,.245,-.192,.153,.045,.463,.223,.412,.153,.361,.069,.083,.32,.045,.056,-.127,-.265,.23,-.352,-.143,-.412,-.19,-.437,.039,-.44,.245])
    leaf(M.ink,[-.439,-.33,-.148,-.235,-.253,-.026,-.074,.032,.238,.117,.209,-.246,.427,-.154,.495,-.44,.267,-.341,.14,-.386,-.07,-.444,-.286,-.451,-.439,-.33],.016)
    const disk=add(new T.CylinderGeometry(.104*h,.104*h,.014,64),M.ink,w*.317,.256*h,.051)
    disk.rotation.x=Math.PI/2
  }
}
