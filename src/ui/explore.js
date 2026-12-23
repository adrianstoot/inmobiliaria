import '@fontsource-variable/manrope/index.css'
import '@fontsource/cormorant-garamond/latin-400.css'
import './tour.css'
import { MathUtils as math, Vector3 } from 'three'
import { blueprint,current,destinations,drawPosition,levels } from './plan.js'
import {panel,studio} from './studio.js'

const icons={
  pin:'<path d="M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 0 1 15 0Z"/><circle cx="12" cy="10" r="2.6"/>',
  expand:'<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  collapse:'<path d="M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4"/>',
  close:'<path d="M5 5l14 14m0-14L5 19"/>',
  look:'<rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 6v4"/>',
  sun:'<circle cx="12" cy="12" r="4.3"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4.3 4.3l2 2m11.4 11.4 2 2m0-15.4-2 2M6.3 17.7l-2 2"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.3 9a2.8 2.8 0 1 1 4.5 2.2Q12 12.4 12 14m0 2.4v.4"/>',
  arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
  map:'<path d="M2 5l7-2 6 2 7-2v16l-7 2-6-2-7 2zm7-2v16m6 2V5"/>',
  zoom:'<path d="M8 3h13v13M21 3 4 20"/>',
  shade:'<path d="m3 8 9-5 9 5-9 5zm0 4 9 5 9-5M3 16l9 5 9-5"/>',
}
const icon=k=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[k]+'</svg>'
const button=(id,k,title)=>'<button class="round" id="'+id+'" aria-label="'+title+'" title="'+title+'">'+icon(k)+'</button>'
const q=s=>document.querySelector(s)
const triggers={ArrowUp:'KeyW',ArrowLeft:'KeyA',ArrowDown:'KeyS',ArrowRight:'KeyD'}
const fmt=i=>String(i).padStart(2,'0')

export function explorer({canvas,camera,plan,state,pose,M,lights}){
  const root=q('#tour')
  root.innerHTML=`
    <div class="brand">AURA<span>Sintra, Portugal</span></div>
    <div class="tools"><button id="settings" title="Acabados y luz"><span class="swatches"></span>Acabados</button>${button('siteButton','pin','Ver parcela')}${button('help','help','Cómo explorar')}${button('full','expand','Pantalla completa')}</div>
    <div class="room"><div aria-live="polite"><div class="label" id="level"></div><h1></h1></div>
      <div class="change">${button('prev','arrow','Estancia anterior')}${button('next','arrow','Estancia siguiente')}
        <button id="rooms" title="Ver estancias" aria-label="Ver estancias"><span></span><i></i><b>${fmt(destinations.length)}</b></button>
      </div>
    </div>
    <div class="hint"><kbd>W A S D</kbd> Caminar <i></i>${icon('look')} Arrastrar para mirar</div>
    <button id="mini" aria-label="Abrir plano"><div class="mapTitle">${icon('map')}Plano${icon('zoom')}</div><div id="smallPlan"></div></button>
    <div id="joystick"><i></i></div><div class="cut"></div>
    <dialog id="map" aria-label="Plano interactivo">
      <header><h2>Plano</h2>${button('closeMap','close','Cerrar plano')}</header>
      <div class="tabs">${Object.entries(levels).map(([v,n])=>'<button data-floor="'+v+'">'+n+'</button>').join('')}</div>
      <div class="mapContent"><div id="bigPlan"></div><nav id="spots" aria-label="Estancias"></nav></div>
      <div class="legend"><i></i> Tu posición <span>Elige una estancia para ir directamente</span></div>
    </dialog>
    ${panel(button('closeOpts','close','Cerrar ajustes'))}
    <dialog id="guide" aria-label="Cómo explorar">
      <header><h2>Cómo explorar</h2>${button('closeHelp','close','Cerrar ayuda')}</header>
      <p>Arrastra la imagen para mirar alrededor. Toca el suelo para acercarte o usa las teclas WASD y las flechas.</p>
      <p>Abre el plano con <kbd>M</kbd> para cambiar de estancia o de planta. Usa <kbd>Esc</kbd> para volver a la visita.</p>
      <p class="credits">Fuego adaptado de <a href="https://commons.wikimedia.org/wiki/File:Kaminfeuer.webm" target="_blank" rel="noopener">Kaminfeuer, Larvis</a> · <a href="./licenses/Fire.txt" target="_blank" rel="noopener">CC BY-SA 4.0</a></p>
      <p class="credits">Paisaje 360° de Sintra · <a href="./licenses/Sintra.txt" target="_blank" rel="noopener">Panoramax, 2018 · Licence Ouverte 2.0</a> · Vista orientativa</p>
      <button id="lock">Mirar con el ratón sin arrastrar</button>
    </dialog>`
  const mini=q('#smallPlan'), map=q('#map'), opts=q('#options'), guide=q('#guide')
  const dialogs=[map,opts,guide]
  let anchor=null
  let arrived=null,floor='',spot=null,mapLevel='',speedX=0,speedZ=0,look=null,stick=null,auto=null
  const keys=new Set()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let targetYaw,targetPitch,targetFOV,eyeHeight
  const tmp=new Vector3()
  function stop(){
    keys.clear();speedX=speedZ=0
    look=auto=stick=null
    q('#joystick i').style.transform=''
  }
  function hideHint(){root.classList.add('used')}
  function close(){for(const d of dialogs)d.close()}
  function show(d){
    stop();close();hideHint()
    if(document.pointerLockElement)document.exitPointerLock()
    if(d===opts){
      d.show()
      root.classList.add('styling')
    }else d.showModal()
  }
  opts.onclose=()=>root.classList.remove('styling')
  for(const d of dialogs){
    d.querySelector('header button').onclick=close
    d.addEventListener('click',e=>{if(e.target===d&&!e.target.matches(':hover'))close()})
  }
  function setFloor(f){
    mapLevel=f
    q('#bigPlan').innerHTML=blueprint(f,true)
    drawPosition(q('#bigPlan'),state,f)
    for(const el of map.querySelectorAll('[data-floor]'))el.setAttribute('aria-pressed',el.dataset.floor===f)
    q('#spots').innerHTML=destinations.map((p,i)=>p.level===f?
      '<button data-go="'+p.id+'" aria-current="'+(spot===p.id)+'"><span>'+fmt(i+1)+'</span>'+p.name+'</button>':'').join('')
  }
  function openMap(){show(map);setFloor(current(state).level)}
  function refreshHud(){
    if(arrived&&Math.hypot(state.x-anchor[0],state.z-anchor[2])>.42)arrived=null
    const place=arrived||current(state)
    if(spot!==place.id){
      spot=place.id
      q('h1').textContent=place.name
      q('#level').textContent=levels[place.level]
      q('#rooms span').textContent=place.id==='stair'?'–':fmt(destinations.indexOf(place)+1)
    }
    if(floor!==place.level){
      floor=place.level
      mini.innerHTML=blueprint(floor)
    }
    drawPosition(mini,state,floor)
    if(map.open)drawPosition(q('#bigPlan'),state,mapLevel)
  }
  const jump=(id,initial=false)=>{
    const dest=destinations.find(d=>d.id===id)
    if(!dest)return
    close();stop()
    if(!initial){
      hideHint()
      if(!reduced)q('.cut').animate([{opacity:.78},{opacity:0}],{duration:380,easing:'ease-out'})
    }
    arrived=dest
    const {pos,tgt,fov,level}=initial&&(!first||first==='panorama')
      ?{pos:[-5.92,5.33,3.8],tgt:[-1.66,4.94,1.29],fov:54,level:'upper'}
      :dest
    anchor=pos
    eyeHeight=pos[1]-plan.floorY(pos[0],pos[2],level)
    targetFOV=fov
    pose(pos,tgt,innerWidth<innerHeight?Math.max(fov,73):fov,level)
    targetYaw=state.yaw;targetPitch=state.pitch
    refreshHud()
  }
  const cycle=d=>jump(destinations[(destinations.findIndex(p=>p.id===spot)+d+destinations.length)%destinations.length].id)
  map.onclick=e=>{
    const point=e.target.closest('[data-go]'),tab=e.target.closest('[data-floor]')
    if(point)jump(point.dataset.go)
    else if(tab)setFloor(tab.dataset.floor)
  }
  q('#rooms').onclick=q('#mini').onclick=openMap
  q('#prev').onclick=()=>cycle(-1)
  q('#next').onclick=()=>cycle(1)
  q('#help').onclick=()=>show(guide)
  const settings=studio(opts,M,lights)
  function openSettings(){
    show(opts);settings()
    const start=spot?.startsWith('bath')?'bano':spot?.startsWith('bed')?'cama':spot==='kitchen'?'madera':'suelo'
    const list=opts.querySelector('.materials')
    list.scrollTop=list.querySelector('[data-row="'+start+'"]').offsetTop
  }
  q('#settings').onclick=()=>opts.open?close():openSettings()
  const full=q('#full')
  if(!document.fullscreenEnabled)full.hidden=true
  full.onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{full.hidden=true}
  }
  document.addEventListener('fullscreenchange',()=>{
    full.innerHTML=icon(document.fullscreenElement?'collapse':'expand')
    full.title=document.fullscreenElement?'Salir de pantalla completa':'Pantalla completa'
    full.setAttribute('aria-label',full.title)
  })
  q('#lock').hidden=!canvas.requestPointerLock||matchMedia('(pointer:coarse)').matches
  q('#lock').onclick=async()=>{
    close()
    try{await canvas.requestPointerLock()}catch{root.classList.remove('used')}
  }
  document.addEventListener('pointerlockerror',()=>root.classList.remove('used'))
  document.addEventListener('pointerlockchange',stop)
  document.addEventListener('mousemove',e=>{
    if(document.pointerLockElement===canvas){targetYaw-=e.movementX*.002;targetPitch=math.clamp(targetPitch-e.movementY*.002,-1.27,1.27)}
  })
  canvas.onpointerdown=e=>{
    if(e.button!==0||look||document.pointerLockElement)return
    auto=null;hideHint()
    look={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:targetYaw,pitch:targetPitch}
    canvas.setPointerCapture(look.id)
  }
  canvas.onpointermove=e=>{
    if(look?.id!==e.pointerId)return
    const dx=e.clientX-look.x,dy=e.clientY-look.y
    const scale=1.94/Math.max(410,Math.min(innerWidth,innerHeight*1.35))
    targetYaw=look.yaw+dx*scale
    targetPitch=math.clamp(look.pitch+dy*scale,-1.28,1.28)
    if(Math.hypot(dx,dy)>5)look.drag=true
  }
  canvas.onpointercancel=()=>{look=null}
  canvas.onpointerup=e=>{
    if(e.pointerId!==look?.id)return
    if(!look.drag){
      tmp.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2,.4).unproject(camera).sub(camera.position).normalize()
      if(tmp.y<-.075){
        const d=Math.min(8,eyeHeight/-tmp.y)
        auto={x:state.x+d*tmp.x,z:state.z+d*tmp.z}
      }
    }
    look=null
  }
  const pad=q('#joystick')
  pad.onpointerdown=e=>{
    auto=null;hideHint()
    pad.setPointerCapture(e.pointerId)
    stick={id:e.pointerId,x:0,z:0}
    pad.onpointermove(e)
  }
  pad.onpointermove=e=>{
    if(stick?.id!==e.pointerId)return
    const r=pad.getBoundingClientRect()
    const dx=e.clientX-r.left-r.width/2,dz=e.clientY-r.top-r.height/2
    const n=Math.max(Math.hypot(dx,dz),r.width*.34)
    stick.x=dx/n;stick.z=dz/n
    pad.firstChild.style.transform='translate('+stick.x*28+'px,'+stick.z*28+'px)'
  }
  pad.onpointerup=pad.onpointercancel=()=>{stick=null;pad.firstChild.style.transform=''}
  addEventListener('blur',stop)
  addEventListener('keydown',e=>{
    if(document.body.classList.contains('on-site')||e.altKey||e.ctrlKey||e.metaKey)return
    if(opts.open&&e.code==='Escape'){close();return}
    if(e.code==='KeyM'&&!e.repeat){map.open?close():openMap();return}
    if(map.open||guide.open)return
    const code=triggers[e.code]||e.code
    if(['KeyW','KeyS','KeyA','KeyD','ShiftLeft','ShiftRight'].includes(code)){
      e.preventDefault();hideHint();auto=null;keys.add(code)
    }
    if(e.code==='Escape')stop()
  })
  addEventListener('keyup',e=>keys.delete(triggers[e.code]||e.code))
  function update(dt){
    if(map.open||guide.open)return
    const follow=(a,b,k)=>reduced?b:math.damp(a,b,k,dt)
    state.yaw=follow(state.yaw,targetYaw,30)
    state.pitch=follow(state.pitch,targetPitch,30)
    let side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+(stick?.x||0)
    let front=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))-(stick?.z||0)
    const s=Math.sin(state.yaw),c=Math.cos(state.yaw)
    let x=side*c-front*s,z=-side*s-front*c
    let speed=keys.has('ShiftLeft')||keys.has('ShiftRight')?3.5:2.06
    if(auto){
      x=auto.x-state.x;z=auto.z-state.z
      if(Math.hypot(x,z)<.06)auto=null
      else{x*=2.6;z*=2.6}
    }
    const k=speed/Math.max(1,Math.hypot(x,z))
    speedX=follow(speedX,x*k,14)
    speedZ=follow(speedZ,z*k,14)
    const ox=state.x,oz=state.z
    if(Math.abs(speedX)+Math.abs(speedZ)>.002){
      const steps=Math.max(1,Math.ceil(dt*speed/.045))
      for(let j=0;j<steps;j++)plan.move(state,speedX*dt/steps,speedZ*dt/steps)
      if(auto&&Math.hypot(state.x-ox,state.z-oz)<.0002)auto=null
    }
    const y=plan.floorY(state.x,state.z,state.level)+eyeHeight
    camera.position.set(state.x,follow(camera.position.y,y,22),state.z)
    camera.rotation.set(state.pitch,state.yaw,0,'YXZ')
    const fov=camera.aspect<1?Math.max(73,targetFOV):targetFOV
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    refreshHud()
  }
  const first=new URLSearchParams(location.search).get('room')
  jump(destinations.some(d=>d.id===first)?first:'living',true)
  return {get styling(){return opts.open},settings,stop,update,jump,openMap,openSettings,refreshHud,destinations}
}
