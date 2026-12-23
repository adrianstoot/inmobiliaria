import {CopyShader} from 'three/addons/shaders/CopyShader.js'
import * as T from 'three'
import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js'
import {optics} from '../world/optics.js'

// Rotate a subpixel sample through a low-discrepancy sequence only while
// stationary. Never reproject history while the visitor is walking.
const taps=[[0,0],[.5,.333],[.25,.667],[.75,.111],[.125,.444],[.625,.778],[.375,.222],[.875,.556],[.0625,.889],[.5625,.037],[.3125,.37],[.8125,.704],[.1875,.148],[.6875,.482],[.4375,.815],[.9375,.259],[.03125,.593]]
export class Still extends Pass{
  constructor(){
    super()
    this.sample=0
    this.copy=new FullScreenQuad(new T.ShaderMaterial({...CopyShader,uniforms:T.UniformsUtils.clone(CopyShader.uniforms),depthTest:false,depthWrite:false}))
    this.last=new T.Matrix4()
    this.hub=new T.Vector3(-7,4.91,5.75)
    this.center=new T.Vector3()
    this.target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
    this.quad=new FullScreenQuad(new T.ShaderMaterial({
      depthTest:false,depthWrite:false,
      uniforms:{last:{value:this.target.texture},current:{value:null},fire:{value:new T.Vector3()},history:{value:0}},
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`varying vec2 v;
        uniform sampler2D last,current;
        uniform float history;uniform vec3 fire;
        void main(){
          vec3 a=texture2D(current,v).rgb;
          vec3 b=texture2D(last,v).rgb;
          // Preserve the movement of highlights on water and in the hearth.
          float bright=max(a.r,max(a.g,a.b));
          float change=length(a-b);
          float reaction=smoothstep(1.6,4.,bright)*smoothstep(.65,3.,change);
          if(fire.z>0.&&distance(v,fire.xy)<fire.z)reaction=max(reaction,.96*smoothstep(.002,.026,change));
          gl_FragColor=vec4(mix(a,b,history*(1.-reaction*.83)),1.);
        }`
    }))
  }
  setSize(w,h){this.target.setSize(w,h);this.sample=0}
  prepare(cam,revision){
    cam.updateMatrixWorld()
    const center=this.center.copy(this.hub).project(cam)
    const radius=center.z<1&&center.z>0?.77*cam.projectionMatrix.elements[5]/Math.max(1,cam.position.distanceTo(this.hub)):0
    this.quad.material.uniforms.fire.value.set(.5+.5*center.x,.5+.5*center.y,radius)
    const still=cam.matrixWorld.elements.every((x,i)=>Math.abs(x-this.last.elements[i])<.000012)
    this.sample=still&&this.revision===revision?this.sample+1:0
    this.last.copy(cam.matrixWorld)
    this.revision=revision
    this.enabled=this.sample>0
    optics.uLensSample.value=0
    if(this.sample<2)return
    const n=(this.sample-2)%16
    const [u,v]=taps[n+1]
    optics.uLensSample.value=(n*.618034)%1
    cam.setViewOffset(this.target.width,this.target.height,u-.47,v-.47,this.target.width,this.target.height)
  }
  render(renderer,write,read){
    const uniforms=this.quad.material.uniforms
    uniforms.current.value=read.texture
    uniforms.history.value=1-1/Math.min(this.sample,16)
    renderer.setRenderTarget(write)
    this.quad.render(renderer)
    // Keep the clean HDR image, before bloom and the display transform.
    this.copy.material.uniforms.tDiffuse.value=write.texture
    renderer.setRenderTarget(this.target)
    this.copy.render(renderer)
  }
}
