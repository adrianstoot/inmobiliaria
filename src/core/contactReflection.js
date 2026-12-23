import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js'
import {WebGLRenderTarget,HalfFloatType,ShaderMaterial} from 'three'

// Short glossy reflections. Trace only on measured, horizontal work surfaces.
// The local cubemap remains the fallback off-screen, at misses and on touch.
// Reuse the opaque depth buffer and current linear frame, before AgX.
const reflections=`
uniform sampler2D opaqueDepth;
uniform mat4 eyeToWorld, projection, unproject;
uniform vec2 stonePolish;
float linearZ(float d){
  return 1./(unproject[2].w*(2.*d-1.)+unproject[3].w);
}
vec4 worktop(vec2 uv){
  float depth=textureLod(opaqueDepth,uv,0.).x;
  if(depth>.995)return vec4(0.);
  vec4 view=unproject*vec4(uv*2.-1.,depth*2.-1.,1.);
  vec3 start=view.xyz/view.w;
  vec3 p=(eyeToWorld*vec4(start,1.)).xyz;
  bool stone=abs(p.y-4.444)<.0016&&abs(p.x+3.)<.95&&abs(p.z-2.4)<.54;
  stone=stone||(abs(p.y-4.995)<.0016&&abs(p.x-8.7)<1.51&&abs(p.z-6.15)<.46);
  stone=stone||(abs(p.y-4.97)<.0016&&abs(p.x-9.5)<1.51&&abs(p.z-7.66)<.34);
  bool vanity=abs(p.y-.8275)<.0016&&abs(p.z-6.64)<.275;
  bool bronze=abs(p.y-4.5655)<.0014&&length(p.xz-vec2(-1.75,2.95))<.32;
  bool timber=abs(p.y-4.82)<.0016&&abs(p.x-6.5)<1.618&&abs(p.z-3.)<.56;
  if(!stone&&!vanity&&!bronze&&!timber)return vec4(0.);
  vec3 up=vec3(eyeToWorld[0].y,eyeToWorld[1].y,eyeToWorld[2].y);
  vec3 incoming=normalize(start);
  float mu=-dot(incoming,up);
  if(mu<.06)return vec4(0.);
  vec3 ray=reflect(incoming,up);
  float f=pow(1.-mu,4.);
  vec2 surface=stone?stonePolish:(vanity?vec2(.132,.073):(bronze?vec2(.31,.105):vec2(.072,.148)));
  float prev=0.;
  for(int i=1;i<=21;i++){
    float t=.009*float(i)+.0027*float(i*i);
    vec3 march=start+ray*t;
    vec4 clip=projection*vec4(march,1.);
    vec2 xy=.5+.5*clip.xy/clip.w;
    if(clip.w<=0.||min(min(xy.x,xy.y),min(1.-xy.x,1.-xy.y))<.001)break;
    float delta=-march.z-linearZ(textureLod(opaqueDepth,xy,0.).x);
    if(delta>=0.){
      // Refine the first crossing and reject unrelated foreground edges.
      for(int j=0;j<4;j++){
        float mid=(prev+t)*.5;
        march=start+ray*mid;
        clip=projection*vec4(march,1.);
        vec2 st=.5+.5*clip.xy/clip.w;
        float ds=-march.z-linearZ(textureLod(opaqueDepth,st,0.).x);
        if(ds>=0.){xy=st;delta=ds;t=mid;}
        else prev=mid;
      }
      float confidence=(1.-smoothstep(.035,.124,delta))*(1.-smoothstep(.43,1.35,t));
      confidence*=smoothstep(.002,.043,min(min(xy.x,xy.y),min(1.-xy.x,1.-xy.y)));
      vec2 spread=vec2(projection[0].x,projection[1].y)*(.5*t*surface.y/max(.12,-march.z));
      vec3 color=textureLod(tDiffuse,xy,0.).rgb*2.;
      const mat2 turn=mat2(-.737,.675,-.675,-.737);
      vec2 offset=vec2(1.,0.);
      for(int k=0;k<8;k++){
        color+=textureLod(tDiffuse,xy+offset*spread*sqrt((float(k)+1.)*.125),0.).rgb;
        offset=turn*offset;
      }
      color=min(color*.10,vec3(2.4));
      float w=confidence*surface.x*(1.+1.53*f);
      return vec4(color*w,w);
    }
    prev=t;
  }
  return vec4(0.);
}`

class ContactPass extends Pass{
  constructor(camera,ao,materials){
    super()
    this.needsSwap=false
    this.buffer=new WebGLRenderTarget(1,1,{type:HalfFloatType,depthBuffer:false})
    this.ao=ao
    this.trace=new FullScreenQuad(new ShaderMaterial({
      depthTest:false,depthWrite:false,toneMapped:false,
      uniforms:{
        tDiffuse:{value:null},
        opaqueDepth:{value:null},
        eyeToWorld:{value:camera.matrixWorld},
        projection:{value:camera.projectionMatrix},
        unproject:{value:camera.projectionMatrixInverse},
        stonePolish:{value:materials.counter.userData.polish}
      },
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:'varying vec2 v;uniform sampler2D tDiffuse;'+reflections+'\nvoid main(){gl_FragColor=worktop(v);}'
    }))
  }
  setSize(w,h){this.buffer.setSize(Math.ceil(w/2),Math.ceil(h/2))}
  render(renderer,write,read){
    this.trace.material.uniforms.tDiffuse.value=read.texture
    this.trace.material.uniforms.opaqueDepth.value=this.ao.beautyRenderTarget.depthTexture
    renderer.setRenderTarget(this.buffer)
    this.trace.render(renderer)
  }
  dispose(){
    this.buffer.dispose()
    this.trace.material.dispose()
    this.trace.dispose()
  }
}

const resolve=`
uniform sampler2D contactImage;
vec3 reflectOnStone(vec3 base,vec2 uv){
  vec4 q=texture2D(contactImage,uv);
  if(q.a<.0001)return base;
  // Convolve premultiplied radiance and confidence together. At a silhouette
  // a missed ray fades back to the local probe, never a black clear colour.
  vec2 stepSize=vec2(1.8)/uRes;
  vec4 sum=2.*q;
  const mat2 turn=mat2(-.737,.675,-.675,-.737);
  vec2 offset=vec2(1.,0.);
  for(int k=0;k<12;k++){
    sum+=textureLod(contactImage,uv+offset*stepSize*sqrt(float(k)+1.),0.);
    offset=turn*offset;
  }
  sum*=smoothstep(.0,.053,q.a)/14.;
  return base*(1.-sum.a)+sum.rgb;
}`
export function addContactReflection(pass,camera,ao,materials){
  const rays=new ContactPass(camera,ao,materials)
  pass.uniforms.contactImage={value:rays.buffer.texture}
  pass.material.fragmentShader=pass.material.fragmentShader
    .replace('void main(){',resolve+'\nvoid main(){')
    .replace('max(texture2D(tDiffuse, vUv).rgb','max(reflectOnStone(texture2D(tDiffuse, vUv).rgb,vUv)')
  return rays
}
