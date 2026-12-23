import {site,plot,pixel} from '../world/site.js'
import './arrival.css'

const arrow='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>'
const locationIcon='<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" fill="none"><path d="M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 0 1 15 0Z"/><circle cx="12" cy="10" r="2.6"/></svg>'
const earth='https://earth.google.com/web/@'+site.lat+','+site.lon+',0a,306d,35y,117h,49t,0r'
export async function arrival(){
  const el=document.createElement('main')
  el.id='arrival'
  document.body.append(el)
  const q=s=>el.querySelector(s)
  const point=([x,z])=>pixel(x,z).map(v=>v.toFixed(2)).join(',')
  const polygon=plot.map(point).join(' ')
  const roof=[[-10,-9.5],[17.5,-9.5],[17.5,10],[-10,10]].map(point).join(' ')
  el.innerHTML=`
    <div class="coast"><img src="./assets/costa.webp" alt="Vista aérea recreada de Casa Aura sobre la costa de Sintra" fetchpriority="high"></div>
    <div class="atlas" hidden>
      <div class="ortho">
        <img src="./assets/sintra-2025.jpg" alt="Ortofoto del tramo de costa entre Praia das Maçãs y Azenhas do Mar" decoding="async">
        <svg viewBox="0 0 4096 2304" aria-hidden="true">
          <polygon points="${polygon}" fill="#f2bc7163" stroke="#ffe0a6" stroke-width="2.2" vector-effect="non-scaling-stroke"/>
          <polygon points="${roof}" fill="#ffead246" stroke="white" stroke-width="1.2" vector-effect="non-scaling-stroke"/>
        </svg>
        <span class="tag atVilla">Casa Aura</span>
        <span class="tag atNorth">Azenhas do Mar ↑</span>
        <span class="tag atSouth">Praia das Maçãs ↓</span>
        <span class="road">Av. Luís Augusto Colares</span>
        <span class="ocean">Océano Atlántico</span>
      </div>
    </div>
    <div class="brand">AURA<span>Sintra, Portugal</span></div>
    <button id="villaPin" aria-expanded="false">${locationIcon}<span>Ver parcela</span></button>
    <div class="intro">
      <div class="label">Costa de Sintra</div>
      <h2>Casa Aura</h2>
      <p>Dos plantas <i></i> Cuatro dormitorios <i></i> Piscina infinita</p>
      <button id="enter"><span>Entrar en la casa</span>${arrow}<i></i></button>
    </div>
    <div class="where">
      <div class="label">Praia das Maçãs</div><h2>La parcela</h2>
      <p>38.830778° N &nbsp; 9.468410° O</p>
      <div class="earthLinks"><a href="${earth}" target="_blank" rel="noopener">Google Earth ${arrow}</a><a href="./assets/aura-sintra.kmz" download title="Descargar la maqueta para Google Earth Pro">Modelo KMZ ↓</a></div>
    </div>
    <div class="location">Visualización del proyecto &nbsp;·&nbsp; Parcela de demostración</div>
    <div class="credit">Implantación simulada sobre ortofoto de 2025<br>
      <a href="https://snig.dgterritorio.gov.pt/rndg/srv/api/records/96d83932-f957-40d6-a2ea-3a25751c4b2d" target="_blank" rel="noopener">Fonte: Direção-Geral do Território (DGT)</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>
    </div>`
  const pin=q('#villaPin'),enter=q('#enter')
  let active=false,ready=false,requested=false,flying=false
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
  function map(visible){
    el.classList.toggle('locating',visible)
    q('.atlas').hidden=!visible
    pin.setAttribute('aria-expanded',visible)
    pin.querySelector('span').textContent=visible?'Volver a la villa':'Ver parcela'
  }
  pin.onclick=()=>map(q('.atlas').hidden)
  addEventListener('keydown',e=>{if(active&&e.key==='Escape')map(false)})
  function show(){
    el.hidden=false
    document.body.classList.add('on-site')
    document.querySelector('#tour').inert=true
    el.classList.remove('leaving')
    map(false)
    active=true
    requested=false
  }
  async function fly(){
    if(flying)return
    requested=true
    if(!ready){enter.querySelector('span').textContent='Preparando la visita';return}
    flying=true
    el.classList.add('leaving')
    active=false
    if(!reduce)await new Promise(r=>setTimeout(r,850))
    document.body.classList.remove('on-site')
    document.querySelector('#tour').inert=false
    el.hidden=true
    flying=false
    enter.querySelector('span').textContent='Entrar en la casa'
  }
  enter.onclick=fly
  if(!/[?&](?:room|compact|style|capture)\b/.test(location.search))show()
  else el.hidden=true
  return {
    show,get active(){return active},
    fail(){
      if(!active)show()
      enter.querySelector('span').textContent='Reintentar la visita 3D'
      enter.querySelector('i').hidden=true
      enter.onclick=()=>location.reload()
    },
    progress(n){enter.querySelector('i').style.width=n+'%'},
    enable(){
      ready=true
      el.classList.add('ready')
      if(requested)fly()
    }
  }
}
