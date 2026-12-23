import * as T from 'three'
import {auraPatch} from './materials.js'
import energy from './combustion.json'

// The source is photographic luminance. Project it onto three staggered
// curved ribbons in the ember bed, depth-tested against the individual logs.
// The periods differ and the last 12 frames dissolve into the first 12.
const frag=`
uniform sampler2D tFlames;
uniform float gain;
uniform vec3 frames;
varying vec2 v;
varying float layer;
float frame(vec2 p,float i){
  vec2 cell=vec2(mod(i,16.),15.-floor(i/16.));
  return texture2D(tFlames,(cell+clamp(p,vec2(.007),vec2(.993)))/16.).r;
}
float at(vec2 p,float f){
  float n=floor(f);
  return mix(frame(p,n),frame(p,n+1.),fract(f));
}
void main(){
  float i=layer<.5?frames.x:(layer<1.5?frames.y:frames.z);
  vec2 p=v;
  if(layer>.5&&layer<1.5)p.x=1.-p.x;
  float l=at(p,i);
  if(i>=244.)l=mix(l,at(p,i-244.),smoothstep(244.,255.,i));
  float a=smoothstep(.03,.81,l);
  vec3 colour=mix(vec3(.92,.10,.009),vec3(3.2,1.26,.24),l*l);
  colour+=vec3(1.,.85,.54)*pow(l,6.);
  float mask=smoothstep(.018,.19,p.y);
  gl_FragColor=vec4(colour*gain,a*mask*(layer>1.5?.71:.93));
}`
const vert=`attribute float slice;
varying float layer;
varying vec2 v;
void main(){
  layer=slice;
  v=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
export function hearth(root,M,x,y,z){
  const small=matchMedia('(pointer:coarse)').matches||location.search.includes('compact')
  const texture=new T.TextureLoader().load('./assets/fire'+(small?'-small':'')+'.webp')
  texture.generateMipmaps=false
  texture.minFilter=T.LinearFilter
  const frames=new T.Vector3()
  const uniforms={tFlames:{value:texture},frames:{value:frames},gain:{value:1}}
  const mat=auraPatch(new T.ShaderMaterial({uniforms,fragmentShader:frag,vertexShader:vert,transparent:true,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending}),{mode:'reveal'})
  const vertices=[],uv=[],slice=[],idx=[]
  const layers=[[-.411,.154,.76,.518,.035],[.344,.203,.83,.452,-.099],[-.046,.316,.72,.363,.072]]
  for(let id=0;id<(small?2:3);id++){
    const [mid,depth,w,h,angle]=layers[id]
    for(let i=0;i<=24;i++){
      const u=i/24,b=slice.length
      for(const v of [0,1]){
        const dz=(.5-u)*w
        const dx=.036*Math.cos(u*6.28+id)+.019*Math.sin(u*11+id*4)
        vertices.push(depth+dx+dz*angle+v*.025,.599+v*h,mid+dz)
        uv.push(u,v);slice.push(id)
      }
      if(i)idx.push(b-2,b,b+1,b-2,b+1,b-1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('slice',new T.Float32BufferAttribute(slice,1))
  geo.setIndex(idx)
  const fire=new T.Mesh(geo,mat)
  fire.position.set(x,y,z)
  fire.name='Kaminfeuer · Larvis · CC BY-SA 4.0'
  fire.userData.noAO=true
  root.add(fire)
  const light=new T.PointLight(0xff9b54,0,4.8,2)
  light.position.set(x+.494,y+.834,z)
  root.add(light)
  const sample=f=>{
    const i=Math.floor(f),frac=f-i
    const tap=n=>T.MathUtils.lerp(energy[n],energy[(n+1)%256],frac)
    return i<244?tap(i):T.MathUtils.lerp(tap(i),tap(i-244),T.MathUtils.smoothstep(f,244,255))
  }
  const phase=t=>12+t%243
  return {fire,update(t,strength){
    frames.set(phase(t*24.7+6),phase(t*22.08+119),phase(t*26.6+58))
    const a=sample(frames.x),b=sample(frames.y),c=sample(frames.z)
    const power=(a+b+(small?0:c*.58))/(small?2:2.58)
    uniforms.gain.value=strength*1.39
    light.position.z=z+T.MathUtils.clamp((b-a)*.105,-.095,.095)
    light.intensity=strength*(1.52+.92*power)
    M.charred.emissiveIntensity=strength*(1.18+.32*power)
  }}
}
