import * as T from 'three'
import {mesh, rbox, cushion, piping} from './interior.js'
import {pillow} from './textiles.js'
import {object} from './library.js'
const {abs, sin, cos, exp, pow, PI}=Math
const fall=(x,s)=>exp(-(x*x)/(s*s))
const signed=(a,e)=>abs(a)<1e-10?0:Math.sign(a)*pow(abs(a),e)

// A foam core with a softer batting layer, cut in the coordinates of the
// fabric. Meridian distance gives a continuous weave over the rolled front.
function looseSeat(sign){
  const half=.734, depth=.425, height=.101
  const segX=98,segY=64
  const surface=(a,t)=>{
    const phase=sign*2.7
    const front=signed(cos(t),.309)
    const top=signed(sin(t),.517)
    const side=abs(a)
    const fullness=1-.39*pow(side,16)
    const crown=(1-a*a)*(1-front*front)
    const round=pow(side,16)*(.032+.01*front)
    const dent=.032*fall(a+.24*sign,.44)*fall(front+.16,.64)
    const corners=pow(abs(front),6)*side**6
    let x=a*half+.004*sin(front*6+phase)*side**4
    let y=height*top*fullness
    let z=-front*(depth-round)
    const drape=.0032*sin(8*a+phase+front*3)+.0018*sin(18*a+top*3+phase)
    y+=top>0?(.031*crown-dent)*top:-(.008*crown)*abs(top)
    y+=drape+.0045*sin(5*a+phase)*pow(abs(front),4)
    z-=.009*front*front*front*(.5+.5*cos(a*8+phase))
    // Folds pulled toward the piping, asymmetric between left and right.
    for(let i=0;i<11;i++){
      const anchor=.88*cos(i*2.39+phase)
      const delta=a-anchor-.058*sin(i*1.67)*top
      const val=(.0033*fall(delta+.022,.026)-.0058*fall(delta,.018))
      z-=val*pow(abs(front),5)*(.22+.78*top*top)
      y+=val*pow(abs(front),4)*top
    }
    y+=.003*cos(33*a+phase+4*front)*corners
    x+=.004*sin(front*12+phase)*pow(side,8)
    return [x,y,z]
  }
  const geo=new T.BufferGeometry()
  const p=[],uv=[],idx=[]
  for(let i=0;i<=segX;i++){
    const a=2*i/segX-1
    let v=0,prev
    for(let j=0;j<=segY;j++){
      const q=surface(a,2*PI*j/segY-PI/2)
      if(prev)v+=Math.hypot(q[1]-prev[1],q[2]-prev[2])
      prev=q
      p.push(...q)
      uv.push(a*half+.13*sign,v)
      if(i&&j){
        const d=p.length/3-1,c=d-1,b=d-segY-1,l=b-1
        idx.push(l,c,b,c,d,b)
      }
    }
  }
  // Close the sides with a soft return. Duplicate the rim for the side gusset UV.
  for(const s of [-1,1]){
    for(let i=0;i<=8;i++){
      const r=1-i/8
      for(let j=0;j<=segY;j++){
        const [x,y,z]=surface(s,2*PI*j/segY-PI/2)
        p.push(x+.009*s*(1-r*r)*r,y*r,z*r)
        uv.push(z*r,y*r)
        if(i&&j){
          const d=p.length/3-1,c=d-1,b=d-segY-1,l=b-1
          if(s<0)idx.push(l,b,c,c,b,d)
          else idx.push(l,c,b,c,d,b)
        }
      }
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  // Columns advance in x. Orient both the wrap and the two return panels
  // outwards for the visibility rays, tangent frame and sunlight.
  for(let i=0;i<idx.length;i+=3){
    const t=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t
  }
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const welt=Array.from({length:segX+1},(_,i)=>surface(2*i/segX-1,PI*3/32))
  return {geo,welt}
}

export function sofa(M){
  const g=new T.Group()
  g.add(mesh(rbox(3.13,.09,.91,.016),M.walnut,0,.045,0))
  for(const s of [-1,1]){
    const x=s*.86
    g.add(mesh(cushion(1.71,.204,1.057,.011,.061,{wrinkle:.001,puff:.005}),M.boucle,x,.171,-.001))
    const {geo,welt}=looseSeat(s)
    const seat=mesh(geo,M.boucle,s*.743,.368,-.131)
    const cord=piping(welt,M.boucle,.0023)
    // TubeGeometry maps an entire square onto the circumference. Re-scale
    // both directions in metres so a 4.6 mm cord does not shimmer at distance.
    const {uv}=cord.geometry.attributes
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*1.47,uv.getY(i)*.0046*PI)
    seat.add(cord)
    g.add(seat)
    const arm=mesh(cushion(.27,.409,1.1,.033,.081),M.boucle,s*1.609,.409,-.007)
    arm.rotation.z=-s*.026
    g.add(arm)
    g.add(mesh(cushion(1.572,.567,.26,.028,.108),M.boucle,s*.794,.486,.404))
    pillow(g,M.boucle,1.495,s>0?.546:.54,.334,s*.737,s>0?.688:.686,.185,
      s>0?.269:.235,.008*s,s>0?.018:-.018,s*5,true)
  }
  pillow(g,M.linenClay,.548,.498,.227,-1.152,.671,-.108,.412,-.19,.224,7,true)
  g.add(object('throw_pillows_01',.446,-.689,.462,-.165,-.36,0,M.linenCharcoal))
  g.add(object('throw_pillows_01',.497,1.13,.466,-.097,.42,1,M.linenCharcoal))
  pillow(g,M.duvet,.664,.296,.206,.84,.584,-.295,.464,.185,.091,2,true)
  return g
}
