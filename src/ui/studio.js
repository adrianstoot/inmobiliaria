import {catalog,styles,total,euros} from '../world/catalog.js'

export const sample=(k,i)=>'<img src="./assets/samples/'+k+'-'+i+'.webp" width="46" height="46" alt="">'
const extra=n=>n?'+'+euros(n):'Incluido'
export function panel(closeButton){
  const rows=Object.entries(catalog).map(([k,g])=>
    '<section class="choice" data-row="'+k+'" aria-label="'+g.title+'"><div><strong>'+g.title+'</strong><span></span><small></small></div>'+
    g.options.map((o,i)=>'<button data-part="'+k+'" data-index="'+i+'" title="'+o.name+' · '+extra(o.price)+'" aria-label="'+g.title+', '+o.name+', '+extra(o.price)+'">'+sample(k,i)+'</button>').join('')+'</section>').join('')
  return '<dialog id="options" aria-label="Acabados y luz">'+
    '<header><h2>Acabados</h2>'+closeButton+'</header>'+
    '<div class="times" aria-label="Luz natural"><button data-sky="day">Día</button><button data-sky="sunset">Atardecer</button><button data-sky="blue">Hora azul</button></div>'+
    '<div class="presets">'+styles.map((name,i)=>'<button data-style="'+i+'" title="Aplicar colección '+name+'">'+name+'</button>').join('')+'</div>'+
    '<div class="materials">'+rows+'</div>'+
    '<footer><div aria-live="polite"><small>Suplementos orientativos</small><output></output></div><button id="restart">Restablecer</button></footer></dialog>'
}
export function studio(opts,M,lights){
  const rows=[...opts.querySelectorAll('.choice')]
  function display(el,i){
    const option=catalog[el.dataset.row].options[i]
    el.querySelector('span').textContent=option.name
    el.querySelector('small').textContent=extra(option.price)
  }
  function settings(){
    for(const el of opts.querySelectorAll('[data-style]'))el.setAttribute('aria-pressed',Object.values(M.choices).every(i=>+el.dataset.style===i))
    for(const el of opts.querySelectorAll('[data-sky]'))el.setAttribute('aria-pressed',el.dataset.sky===lights.mode)
    for(const el of rows){
      const k=el.dataset.row
      display(el,M.choices[k])
      for(const b of el.querySelectorAll('button'))b.setAttribute('aria-pressed',+b.dataset.index===M.choices[k])
    }
    opts.querySelector('output').textContent=euros(total(M.choices))
    opts.querySelector('#restart').disabled=!total(M.choices)
    document.querySelector('#settings .swatches').innerHTML=['suelo','paredes','sofa'].map(k=>sample(k,M.choices[k])).join('')
  }
  for(const row of rows)for(const b of row.querySelectorAll('button')){
    b.onpointerenter=e=>{if(e.pointerType==='mouse')display(row,+b.dataset.index)}
    b.onfocus=()=>display(row,+b.dataset.index)
    b.onblur=b.onpointerleave=()=>display(row,M.choices[b.dataset.part])
  }
  opts.addEventListener('click',async e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.dataset.sky){
      b.setAttribute('aria-busy','true')
      try{await lights.setSky(b.dataset.sky)}finally{b.removeAttribute('aria-busy')}
    }
    if(b.dataset.style||b.dataset.part||b.id==='restart'){
      const ready=M.finish(+(b.dataset.style||b.dataset.index||0),b.dataset.part)
      lights.refresh()
      b.setAttribute('aria-busy','true')
      ready.finally(()=>b.removeAttribute('aria-busy'))
    }
    settings()
  })
  settings()
  return settings
}
