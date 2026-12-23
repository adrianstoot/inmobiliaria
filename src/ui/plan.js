import {LOWER_ROOMS} from '../world/walkPlan.js'
export const destinations=[
  ['living','Salón','upper',[-1.95,5.327,-.61],[-4.24,5.031,4.2],53,[-3,2.4]],
  ['fire','Chimenea','upper',[-1.99,5.23,1.05],[-5.35,4.97,4.35],53,[-6.58,5.67]],
  ['dining','Comedor','upper',[9.73,5.55,.14],[5.91,5,3.54],55,[6.5,2.9]],
  ['kitchen','Cocina','upper',[5.3,5.55,4.68],[8.93,5.28,6.54],57,[8.6,6]],
  ['pool','Terraza y piscina','upper',[14.73,5.51,-4.43],[-1.42,4.7,-8.7],58,[9.8,-6.18]],
  ['terrace','Terraza','upper',[1.76,5.54,-4.88],[-6.11,4.57,-7.16],56,[-3,-6.1]],
  ...[...LOWER_ROOMS].reverse().flatMap(r=>[
    ['bed'+r.n,r.n===4?'Dormitorio principal':'Dormitorio '+r.n,'lower',[r.x0+2.17,1.42,-.8],[r.bedAt,1.07,3.35],55,[r.bedAt,2.25]],
    ['bath'+r.n,r.n===4?'Baño principal':'Baño '+r.n,'lower',[r.bath[0]+.76,1.46,5.67],[r.bath[0]+2.25,1.29,6.62],66,[r.bath[0]+2,5.71]]
  ]),
  ['hall','Galería','lower',[-4.38,1.55,8.48],[9,1.46,8.22],57,[5.2,8.3]],
  ['deck','Mirador','upper',[14.65,5.51,-3.08],[32,4,-18],53,[14.65,-3.08]],
  ['court','Patio','ground',[-4.85,1.79,15.2],[11,3.5,11.06],60,[1.72,13.2]],
  ['cliff','Acantilado','ground',[29,1.58,6.5],[3.32,4.91,-4.86],53,[29,6.5]]
].map(([id,name,level,pos,tgt,fov,pin])=>({id,name,level,pos,tgt,fov,pin}))

const rect=(x,z,w,h,style='',rx=.045)=>'<rect x="'+x+'" y="'+z+'" width="'+w+'" height="'+h+'" rx="'+rx+'" class="'+style+'"/>'
const line=(x,z,u,v)=>'<path d="M'+x+' '+z+'L'+u+' '+v+'"/>'
const circle=(x,z,r,cls='')=>'<circle cx="'+x+'" cy="'+z+'" r="'+r+'" class="'+cls+'"/>'
const repeat=(count,draw)=>Array.from({length:count},(_,i)=>draw(i)).join('')
const steps=(x,z)=>rect(x,z,6,1)+repeat(21,i=>line(x+i*.285,z,x+i*.285,z+1))
const floorGeometry={
  upper:()=>rect(-9,-7.97,25,17.97,'deck')+rect(-9,-4,20,12,'room')+rect(3.55,-7.92,12.4,3.51,'pool')+
    repeat(5,i=>line(3.72,-7.36+i*.56,15.77,-7.36+i*.56))+
    rect(-9.18,-8.1,.4,18.1,'wall')+rect(-9,7.92,20,.36,'wall')+rect(-9,4.5,1.83,2.52,'wall')+
    rect(16.52,1,.49,6,'wall')+repeat(9,i=>rect(-9+2.5*i,-4.15,.115,.3,'wall'))+
    rect(-5.65,.23,5.28,4.1,'rug')+rect(-4.75,3.52,3.49,1.08,'prop',.22)+rect(-3.87,2,.0+1.74,.83,'prop',.38)+
    circle(-4.95,1.4,.47,'prop')+circle(-1.05,1.4,.47,'prop')+circle(-1.75,2.94,.28,'prop')+
    rect(4.85,2.4,3.32,1.19,'prop')+repeat(3,i=>circle(5.42+i*1.1,2.1,.245)+circle(5.42+i*1.1,3.89,.245))+
    circle(4.57,3,.24)+circle(8.43,3,.24)+rect(7.23,5.7,2.98,.93,'prop')+repeat(3,i=>circle(7.88+i*.8,5.36,.18))+
    rect(6.6,7.32,4.4,.61,'wall')+rect(1.25,7.45,4.6,.47,'prop')+
    steps(-6.62,7)+rect(-6.58,-7.15,.86,2.1,'prop')+rect(-4.47,-7.15,.86,2.1,'prop')+
    circle(9.5,-2.74,.42)+circle(-8.14,-2.64,.36)+circle(-5.1,-6.65,.19),
  lower:()=>rect(-9,-1.7,23.4,11.1,'room')+rect(-9.16,-1.8,.29,11.3,'wall')+rect(-9.1,9.3,23.6,.22,'wall')+
    steps(-6.62,7)+rect(-3.06,8.96,2.3,.28,'prop')+LOWER_ROOMS.map(({x0,x1,bedAt:c,bath:[a,b]})=>
      rect(x1-.1,-1.7,.17,8.7,'wall')+rect(x0+1.3,4.46,x1-x0-1.36,.22,'wall')+rect(x0+1.3,6.84,x1-x0-1.36,.18,'wall')+
      rect(a-.12,4.64,.13,.69,'wall')+rect(a-.12,6.17,.13,.68,'wall')+
      rect(c-1.83,.47,3.66,3.28,'rug')+rect(c-1.08,2.08,2.16,2.26,'prop')+rect(c-.82,1.42,1.64,.4,'prop')+
      rect(c-.91,3.8,.87,.42)+rect(c+.05,3.8,.87,.42)+rect(c-1.65,4.03,.54,.34)+rect(c+1.11,4.03,.54,.34)+
      circle(x0+.9,-.45,.42)+rect(x0+1.77,-1.63,x1-x0-1.95,.43)+rect(a+1.1,4.82,1.82,.77,'prop',.36)+rect(a+1.18,6.43,1.62,.39,'prop')
    ).join(''),
  ground:()=>rect(-13,-2,28,12,'wall')+rect(-9,10,24,6,'room')+circle(9.5,13.2,2.25,'prop')+rect(12.1,10,1.8,6.41)+repeat(22,i=>line(12.12,10+i*.29,13.89,10+i*.29))+
    '<path d="M-50 37 Q-35 3 -19 -2 L-9 -3 H19 Q40 3 48 32"/>'
}
export const levels={upper:'Planta superior',lower:'Planta inferior',ground:'Exterior'}
export function current(state){
  const {x,z,level}=state
  if(level==='inside'||level==='stair')return {name:'Escalera',id:'stair',level:level==='inside'?'lower':'upper'}
  let id
  if(level==='lower'){
    const r=LOWER_ROOMS.find(q=>q.x1>=x)||LOWER_ROOMS[3]
    id=z>=7?'hall':(z>4.6&&x>r.pass[1]?'bath':'bed')+r.n
  }else if(level==='upper'){
    id=z<-4.1?(x>2.45?'pool':'terrace'):x>11||z>8?'deck':x>5&&z>=4.5?'kitchen':x>4?'dining':x<-4&&z>2.5?'fire':'living'
  }else id=x>=-9&&x<15&&z<16.45?'court':'cliff'
  return destinations.find(q=>q.id===id)
}

export function blueprint(floor,large=false){
  const exterior=floor==='ground'
  const view=exterior?'-38 -14 80 46':floor==='upper'?'-10 -8.7 27.8 19.5':'-10 -2.7 25.4 13.35'
  const s=(exterior?3:1)*(large?1:1.46)
  const pins=destinations.filter(d=>d.level===floor).map(p=>{
    const i=destinations.indexOf(p)+1
    return '<g data-go="'+p.id+'" transform="translate('+p.pin.join(' ')+') scale('+s+')" class="pin"><title>'+p.name+'</title><circle r=".69"/><text y=".2">'+i+'</text></g>'
  }).join('')
  return '<svg class="blueprint" viewBox="'+view+'" aria-hidden="true"><g class="lines">'+floorGeometry[floor]()+'</g>'+
    (large?pins:'')+'<g class="position"><g transform="scale('+s+')"><path d="M0 0L-1.36 -2.36Q0 -3 1.36 -2.36Z"/><circle r=".51"/><path class="tip" d="M-.22 .2L0 -.31 .22 .2 0 .11Z"/></g></g></svg>'
}

export function drawPosition(el,state,floor){
  const marker=el.querySelector('.position')
  const visible=current(state).level===floor
  marker.style.display=visible?'':'none'
  if(!visible)return
  marker.setAttribute('transform','translate('+state.x+' '+state.z+') rotate('+(-state.yaw*180/Math.PI)+')')
  if(floor==='ground'){
    const x=Math.min(-38,state.x-8),z=Math.min(-14,state.z-6)
    el.querySelector('svg').setAttribute('viewBox',[x,z,Math.max(42,state.x+8)-x,Math.max(32,state.z+6)-z].join(' '))
  }
}
