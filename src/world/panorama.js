import * as T from 'three'
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js'

// Panoramax 17213f0f-0387-47f9-a366-fe7cc28d6528. Original LDR colour
// and real coastal relief. HDR radiance comes from the selected sky.
// Compose once per sky change, before PMREM and the room captures.
const skies={day:[.59961,.60742,1.,.992,.97],sunset:[.59961,.53516,.94,.62,.40],blue:[.61035,.54883,.28,.35,.47]}

// The Cape ends at longitude 0.567 in the source. Its tip projects at
// u=0.353 in the villa, through the seaward glazing. Share this mask
// with the terrain and water so the headland has one continuous edge.
export const shorelineGLSL=`
float coastalWeight(float u){
  return smoothstep(.328,.351,u)+(1.-smoothstep(.013,.083,u));
}`

export async function landscapePhoto(small){
  try{
    const tex=await new T.TextureLoader().loadAsync('./assets/sky/sintra-'+(small?'2k':'4k')+'.webp')
    tex.wrapS=T.RepeatWrapping
    tex.colorSpace=T.SRGBColorSpace
    return tex
  }catch{
    console.warn('Se conserva el cielo HDR sin el paisaje de Sintra.')
    return null
  }
}

export function coastline(renderer,source,photo,key,dir){
  if(!photo)return {texture:source,dispose:()=>source.dispose()}
  const width=source.image.width<2000?2048:4096
  const buffer=new T.WebGLRenderTarget(width,width/2,{type:T.HalfFloatType,depthBuffer:false})
  const [u,v,r,g,b]=skies[key]
  const su=.5+Math.atan2(dir.z,dir.x)/(2*Math.PI),sv=.5+Math.asin(dir.y)/Math.PI
  source.wrapS=T.RepeatWrapping
  source.needsUpdate=true
  const material=new T.ShaderMaterial({
    uniforms:{image:{value:photo},sky:{value:source},delta:{value:new T.Vector2(u-su,v-sv)},tint:{value:new T.Vector3(r,g,b)},solar:{value:dir}},
    depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
    varying vec2 v;
    uniform sampler2D image,sky;
    uniform vec2 delta;
    uniform vec3 tint,solar;
    ${shorelineGLSL}
    void main(){
      // Align both the highlight and the shadow source. Leave the polar
      // caps and the natural sea horizon in place.
      float lift=delta.y*smoothstep(.35,.545,v.y)*(1.-smoothstep(.72,.99,v.y));
      vec3 hdr=texture2D(sky,v+vec2(delta.x,lift)).rgb;
      float power=max(hdr.r,max(hdr.g,hdr.b));
      // The directional light already represents the solar disk.
      hdr*=min(1.,52./max(power,.001));
      float a=6.2831853*(v.x-.5);
      float elev=3.14159265*(v.y-.5);
      vec3 sight=vec3(cos(a)*cos(elev),sin(elev),sin(a)*cos(elev));
      float land=coastalWeight(v.x);
      // Preserve the actual angular scale of the 2:1 image. The visible
      // water horizon is at row 292 of the 620px reference preview.
      float x=fract(.92-v.x);
      float y=.529+(v.y-.5);
      vec3 c=texture2D(image,vec2(x,y)).rgb;
      float seam=1.-smoothstep(.006,.021,abs(x-.406));
      c=mix(c,texture2D(image,vec2(x-.023,y)).rgb,seam);
      // The photograph was taken in haze. Find the neutral sky only above
      // the horizon, keeping the sun, zenith and ocean-facing view in HDR.
      float neutral=smoothstep(.17,.305,c.b)*smoothstep(.121,.24,c.g);
      float skyMask=smoothstep(.528,.545,y)*neutral;
      float cut=max(skyMask,smoothstep(.649,.702,y));
      // Clear cone around the actual directional source, even at sunset.
      cut=max(cut,smoothstep(.993,.9994,dot(sight,solar)));
      vec3 coast=(c*1.35+vec3(.012,.017,.024))*tint;
      coast=mix(vec3(dot(coast,vec3(.213,.715,.072))),coast,.86);
      gl_FragColor=vec4(mix(hdr,coast,land*(1.-cut)),1.);
    }`
  })
  const quad=new FullScreenQuad(material)
  const previous=renderer.getRenderTarget()
  try{
    renderer.setRenderTarget(buffer)
    quad.render(renderer)
  }finally{
    renderer.setRenderTarget(previous)
    material.dispose()
    quad.dispose()
    source.dispose()
    photo.dispose()
  }
  buffer.texture.wrapS=T.RepeatWrapping
  buffer.texture.mapping=T.EquirectangularReflectionMapping
  buffer.texture.name=key
  return buffer
}

