import {addContactReflection} from './contactReflection.js'
import {Still} from './still.js'
import {FXAAShader} from 'three/addons/shaders/FXAAShader.js'
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { N8AOPass } from 'n8ao';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Final pass: AgX tone mapping and sRGB output (what OutputPass does), plus
// the film finish — lens falloff and fine grain — in the same full-screen draw.
const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1 },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uVignette: { value: 0.14 },
    uGrain: { value: 0.009 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uExposure; uniform float uTime; uniform vec2 uRes; uniform float uVignette; uniform float uGrain;
    varying vec2 vUv;
    #include <tonemapping_pars_fragment>
    vec3 toSRGB(vec3 c){ return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
    void main(){
      vec3 c = toSRGB(AgXToneMapping(max(texture2D(tDiffuse, vUv).rgb,vec3(0.))*uExposure));
      c=(c-.42)*1.077+.425;
      c+=.014*sin((c-.46)*4.7);
      c+=vec3(.017,.019,.022)*pow(1.-clamp(c,0.,1.),vec3(4.));
      c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,.946);
      vec2 d = vUv - 0.5; d.x *= uRes.x / uRes.y;
      c *= mix(1.0 - uVignette, 1.0, 1.-smoothstep(.2,1.15,length(d)));
      float g = fract(sin(dot(floor(vUv * uRes) + fract(uTime * 7.13) * 91.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      c += g * uGrain * (1.0 - 0.6 * dot(c, vec3(0.333)));
      gl_FragColor = vec4(c, 1.0);
    }`,
};

// Ground-truth AO whose depth/normal pre-pass ignores everything that isn't an
// opaque surface: glass, sea, sky, the void and alpha-cut foliage would
// otherwise occlude like solid slabs.
class SurfaceAOPass extends GTAOPass {
  overrideVisibility() {
    super.overrideVisibility();
    this.scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (o.userData.noAO || (m && (m.transparent || m.alphaTest > 0 || m.isShaderMaterial))) o.visible = false;
    });
  }
}

// Draws a second scene and dissolves from it to the film. The film needn't be drawn
// at all while the second scene fills the frame.
class OverlayPass extends Pass {
  constructor(samples) {
    super();
    this.scene = null;
    this.camera = null;
    this.before = null;
    this.after = null;
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tFilm: { value: null }, tOver: { value: null }, uMix: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tFilm; uniform sampler2D tOver; uniform float uMix; varying vec2 vUv;
        void main(){ gl_FragColor = vec4(mix(texture2D(tFilm, vUv).rgb, texture2D(tOver, vUv).rgb, uMix), 1.0); }`,
      depthTest: false, depthWrite: false,
    }));
  }
  setSize(w, h) { this.rt.setSize(w, h); }
  render(renderer, writeBuffer, readBuffer) {
    const auto = renderer.autoClear;
    this.before?.();
    renderer.setRenderTarget(this.rt);
    renderer.autoClear = true;
    renderer.render(this.scene, this.camera);
    renderer.autoClear = auto;
    this.after?.();
    this.quad.material.uniforms.tFilm.value = readBuffer.texture;
    this.quad.material.uniforms.tOver.value = this.rt.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

export function createPost(renderer, scene, camera, { mobile, tour=false, materials }) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType,
    samples: mobile || tour ? 0 : 4,
  });
  const composer = new EffectComposer(renderer, rt);
  const film = new RenderPass(scene, camera);
  let ao = null;
  if (tour) {
    ao = new N8AOPass(scene,camera,size.x,size.y);
    Object.assign(ao.configuration,{gammaCorrection:false,aoRadius:.37,distanceFalloff:.53,intensity:2.22,transparencyAware:false,
      aoSamples:mobile?8:16,denoiseSamples:mobile?4:8,denoiseRadius:5,halfRes:true,depthAwareUpsampling:true});
    ao.autoDetectTransparency=false;
    ao.beautyRenderTarget.samples=mobile?0:4;
    composer.addPass(ao);
  } else composer.addPass(film);
  if (!mobile && !tour) {
    ao = new SurfaceAOPass(scene, camera, size.x / 2, size.y / 2, undefined,
      { radius: 0.9, distanceExponent: 1.6, thickness: 1.6, scale: 1.15, samples: 10, distanceFallOff: 1 },
      { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    ao.blendIntensity = 0.9;
    composer.addPass(ao);
  }
  const still=tour&&!mobile?new Still():null;
  if(still)composer.addPass(still);
  const overlay = new OverlayPass(mobile ? 0 : 4);
  overlay.enabled = false;
  composer.addPass(overlay);
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.245, 0.55, 1.85);
  if(tour){bloom.threshold=1.7;bloom.strength=.072;bloom.radius=.29}
  composer.addPass(bloom);
  const grade = new ShaderPass(FinalShader);
  grade.material.toneMapped = false;
  if(tour&&!mobile&&materials)composer.addPass(addContactReflection(grade,camera,ao,materials));
  if(tour){grade.uniforms.uVignette.value=.084;grade.uniforms.uGrain.value=.006}
  grade.uniforms.uExposure.value = tour ? 1 : 1.25;
  composer.addPass(grade);
  // Mobile has no MSAA history. FXAA only needs the graded, display-space image.
  const fxaa=tour&&mobile?new ShaderPass(FXAAShader):null;
  if(fxaa){fxaa.material.toneMapped=false;composer.addPass(fxaa);}

  function setSize(w, h, dpr) {
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    // the bloom is a soft glow; a quarter-resolution chain looks the same and costs far less
    bloom.setSize(Math.round((w * dpr) / 2), Math.round((h * dpr) / 2));
    // contact shadows are low-frequency too: half resolution, denoised
    if(!tour)ao?.setSize(Math.round((w * dpr) / 2), Math.round((h * dpr) / 2));
    grade.uniforms.uRes.value.set(w * dpr, h * dpr);
    if(fxaa)fxaa.uniforms.resolution.value.set(1/(w*dpr),1/(h*dpr));
  }
  setSize(innerWidth, innerHeight, renderer.getPixelRatio());

  // amount 1 shows only the overlay scene (the film isn't drawn), 0 only the film
  function setOverlay(sc, cam, amount, before, after) {
    overlay.scene = sc;
    overlay.camera = cam;
    overlay.before = before;
    overlay.after = after;
    overlay.enabled = amount > 0;
    overlay.quad.material.uniforms.uMix.value = amount;
    film.enabled = amount < 1;
    if (ao && amount >= 1) ao.enabled = false;
  }

  return { still, composer, bloom, grade, ao, setSize, setOverlay };
}
