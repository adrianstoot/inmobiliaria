import * as T from 'three'
import { mesh, tube, rod, fluted, rbox } from './interior.js'
import { object } from './library.js'
const {abs,sin,cos,exp,PI}=Math
const fall=(d,r)=>Math.max(0,d-r*PI/2)
const falloff=(a,s)=>exp(-(a*a)/(s*s))
const clamp=(a,b)=>Math.max(0,Math.min(a,b))

// Pattern pieces are defined in metres in the unrolled fabric. The grain
// follows the folds and keeps the same scale along the drop at the hem.
function fabric(cols,rows,width,length,surface){
  const g=new T.PlaneGeometry(width,length,cols,rows)
  const {position:p,uv}=g.attributes
  for(let i=0;i<p.count;i++){
    const u=uv.getX(i),v=1-uv.getY(i)
    p.setXYZ(i,...surface(u,v))
    uv.setXY(i,u*width,v*length)
  }
  g.computeVertexNormals()
  return g
}
function welt(parent,path,mat,radius=.003){
  const curve=new T.CatmullRomCurve3(path.map(q=>new T.Vector3(...q)),false,'centripetal')
  parent.add(mesh(new T.TubeGeometry(curve,path.length*2,radius,6),mat,0,0,0,{cast:false}))
}
const trace=(fn,n=64)=>Array.from({length:n+1},(_,i)=>fn(i/n))

export function dressBed(parent,M,c,seed){
  const bed=new T.Group()
  bed.position.x=c
  parent.add(bed)
  const folds=(s,t)=>{
    let v=.015*sin(11*s+4*t+seed)*cos(8*t-s)+.009*sin(23*t+1.6*sin(s*7)+s*6)+.0032*cos(49*s+21*t+2*sin(12*t))
    for(let i=0;i<25;i++){
      const a=i*2.39+seed,dx=s-.89*cos(a),dz=t-.84-.81*sin(a*3.4)
      const l=dx*cos(a)+dz*sin(a)
      const d=dz*cos(a)-dx*sin(a)+.025*sin(9*l+a)
      v+=exp(-12*l*l)*(.024*exp(-222*d*d)-.013*exp(-780*(d-.059)**2))
    }
    return v
  }
  function drape(s,t,extra){
    const R=.13+extra*.45
    const sx=Math.max(abs(s)-.903,0),sz=Math.max(.15-t,0)
    const a=clamp(sx/R,PI/2),b=clamp(sz/R,PI/2)
    const side=fall(sx,R),foot=fall(sz,R)
    const wave=folds(s,t)*(.69+.31*sin(a))
    const ripple=.58*sin(22*t+seed+sin(7*t))+.34*sin(36*t+seed)
    const lateral=.029*ripple*sin(a)**3
    const pleat=.016*sin(18*s+1.6*sin(s*9)+seed)+.007*cos(43*s-2*t)
    const x=(Math.min(abs(s),.903)+(R+wave)*sin(a)+side*(.142+.10*ripple)+lateral+foot*.085*sin(a))*Math.sign(s)
    const z=2.04+Math.max(.15,t)-(R+wave+pleat)*sin(b)-foot*(.135+.24*pleat*12)-.065*side*sin(b)
    const corner=sin(a)*sin(b)
    const y=.635+extra+wave*(1-.65*corner)-R*(1-cos(a)*cos(b))-Math.hypot(side,foot)*.94-.039*corner+.014*sin(22*s)*sin(b)
    return [x,y,z]
  }
  const cover=(u,v)=>drape((u-.5)*2.77,-.32+v*(2.01+.026*cos(u*12+seed)),0)
  const fold=(u,v)=>drape((u-.5)*2.79,1.22+v*.485+.042*cos(u*7+seed),.004+.052*sin(PI*v)**.42)
  const throwAt=(u,v)=>drape((u-.487)*3.115,-.169+v*.731+.065*sin(7*u+seed)+.149*u,
    .015+.021*sin(PI*v)**.48+.034*sin(PI*v)**.3*(.35+.46*cos(v*22+3.1*sin(6*u))+.31*sin(34*v-8*u)+.25*cos(u*27-v*6)))
  for(const [fn,mat,rows,w,l] of [[cover,M.duvet,112,2.77,2.01],[fold,M.linenSheet,28,2.79,.49],[throwAt,M.throw,56,3.11,.75]]){
    bed.add(mesh(fabric(160,rows,w,l,fn),mat,0,0,0))
    for(const edge of [0,1]){
      welt(bed,trace(t=>fn(t,edge),112),mat,.005)
      welt(bed,trace(t=>fn(edge,t),42),mat,.004)
      if(fn===throwAt){
        for(const row of [.022,.042,.049])welt(bed,trace(t=>fn(t,Math.abs(edge-row)),106),M.linenClay,.0026)
        for(let i=0;i<60;i++){
          const v=(i+.5)/60,[x,y,z]=fn(edge,v)
          const r=.05+.035*(.5+.5*cos(i*27.3))
          welt(bed,[[x,y,z],[x+.005*(2*edge-1),y-.029,z+.002],[x+.007*cos(i),y-r,z+.006*sin(i)]],mat,.0028)
        }
      }
    }
  }
  // The head of the duvet returns down onto the mattress, under the pillows.
  bed.add(mesh(fabric(120,14,2.77,.25,(u,v)=>{
    const [x,y,z]=cover(u,1)
    return [x,y-(.155+.083*sin(v*1.72))*v,z+.30*sin(PI*v*.55)]
  }),M.duvet,0,0,0))
  // Lofted front and back faces meet at the sewn edge. The gathering
  // is strongest close to the seam and vanishes at the centre.
  for(const sign of [-1,1]){
    pillow(bed,M.duvet,.91,.58,.255,sign*.46,.826,4.086,.295,.055*sign,sign*.045,seed+sign)
    pillow(bed,M.linenSheet,.76,.495,.24,sign*.404,.819,3.856,.32,-.035*sign,-.04*sign,seed+sign*5)
  }
  pillow(bed,M.linenClay,.64,.36,.225,-.25,.798,3.591,.285,.13,.048,seed+7)
  bed.add(object('throw_pillows_01',.444,.364,.611,3.614,-.25,0,M.throw))
}
export function pillow(parent,mat,w,h,d,x,y,z,lean,yaw,roll,seed,lounge=false){
  const g=new T.Group()
  g.position.set(x,y,z)
  g.rotation.set(lean,yaw,roll,'YXZ')
  parent.add(g)
  const face=(u,v,sign)=>{
    const a=u*2-1,b=1-v*2,edge=Math.max(abs(a),abs(b))
    const wide=w>1.2
    const loft=Math.pow(Math.max(0,(1-a**4)*(1-b**4)),wide?.455:.54)
    const creasePhase=seed+3*cos(6*a+seed*.5)
    const creases=(sin(29*a+creasePhase+7*b)+.68*sin(43*a-7*b))*abs(b)**6+
      (cos(24*b+a*13+seed+4*cos(6*b))+.38*sin(41*b-11*a+seed))*abs(a)**6
    // Localised folds taper as the fabric pulls away from an edge.
    let gather=0
    for(let i=0;i<8;i++){
      const phase=2.39*i+seed*.62
      const length=1-(i%2===0?b:-b)
      const delta=a-.86*cos(phase)+(.11*sin(phase)+.036*sin(phase+4*length))*length
      gather+=(.047*exp(-340*(delta-.034)**2)-.075*exp(-730*delta**2))*exp(-(1.64+.88*cos(phase))*length)
    }
    const pinch=.083*exp(-70*(a-.29*cos(seed))**2-5*(1-b)**2)
    const sag=exp(-6*(a+.19*sin(seed))**2-16*(b+.58)**2)
    const pleat=(sin(26*a+seed+3*b)+.66*cos(52*a-9*b))*exp(-13*(b+.82)**2)
    const pressure=wide?.063*falloff(a+.14*cos(seed),.62)*falloff(b+.1,.72):0
    let compression=0,settle=0
    if(lounge){
      // A few diagonal tucks run in from each side seam. Separate the
      // gathering in the depth of the filling from the pull on the welt.
      for(let i=0;i<6;i++){
        const s=i%2?1:-1,phase=i*2.39+seed,travel=1-s*a
        const dy=b-.77*sin(phase)+(.61*cos(phase)+.27)*travel+.12*sin(5*travel)
        compression+=(.042*falloff(dy-.116,.118)-.085*falloff(dy,.071))*exp(-(wide?7:4)*travel)
      }
      const dx=a-.205*sin(seed)-.16*(1-b)
      compression-=.106*falloff(dx,wide?.078:.128)*falloff(1-b,.43)
      compression+=.036*falloff(dx-.116,.101)*falloff(1-b,.51)
      settle=-.028*falloff(dx,wide?.10:.19)*falloff(1-b,.35)
      settle+=.009*cos(13*a+seed+2*b)*falloff(b+1,.32)
    }
    const tension=lounge?(wide?1.13:1.55):(wide?.51:1)
    const p=d*((.49-pinch-.063*sag-pressure+compression)*loft+.039*sin(a*4+b*3+seed)*loft+
      .042*creases*sin(edge*PI)**.7+.036*pleat*loft+tension*gather*loft)
    const tuck=wide?-.031*falloff(a-.22*sin(seed),.39)*v**.33:0
    const top=wide?.012*sin(4*a+seed)*abs(b)**4:0
    return [a*w*.5*(.972+.028*b*b)+.007*sin(6*b+seed),settle+tuck+top+h*.5*b*(.95+.045*a*a)+.022*sin(4*a+seed)+.012*sin(8*a+seed)*b**4-.018*exp(-20*(a+.01*seed)**2)*b**4,sign*p+.018*sin(6*a+b*4+seed)*edge**2]
  }
  for(const sign of [-1,1]){
    const shape=fabric(64,42,w,h,(u,v)=>face(sign<0?1-u:u,v,sign))
    g.add(mesh(shape,mat,0,0,0))
  }
  for(const edge of [0,1]){
    welt(g,trace(t=>face(t,edge,1),20),mat)
    welt(g,trace(t=>face(edge,t,1),16),mat)
  }
}
export function amenities(root,M,r){
  const cx=r.bath[0]+2
  for(let i=0;i<2;i++){
    const x=cx+.47+i*.12,h=.145+i*.04,z=6.66+i*.07
    const bottle=new T.LatheGeometry([[0,0],[.037,0],[.042,.006],[.042,h-.02],[.038,h-.01],[.018,h],[.016,h+.015],[0,h+.015]].map(p=>new T.Vector2(...p)),36)
    root.add(mesh(bottle,M.amber,x,.828,z))
    root.add(mesh(new T.CylinderGeometry(.017,.017,.028,24),M.steel,x,.844+h,z))
    root.add(mesh(rbox(.045,.009,.012,.003),M.bronzeInterior,x-.014,.861+h,z))
    root.add(mesh(new T.CylinderGeometry(.0425,.0425,.059,36,1,true),M.ceramic,x,.894,z))
  }
  root.add(object('potted_plant_02',.27,cx-.6,.828,6.64,r.n))
  root.add(object('ceramic_vase_04',.19,r.bedAt+1.54,.532,4.215,-.6))
  for(const sign of [-1,1]){
    const x=r.bedAt+sign*1.36
    root.add(mesh(fluted(.157,.173,.235,60,.03),M.shade,x,1.343,4.08,{cast:false}))
    root.add(rod(M.bronzeInterior,[x,1.45,4.08],[x,1.512,4.08],.021))
  }
}

