import * as THREE from 'three';
import { physicalSurfaces } from './surfaces.js';
import { localOptics } from './optics.js';
import { prepareScans,attachFinishes } from './finishes.js';
import { bakeSurface, bakeRGBA } from '../core/bake.js';
import * as S from '../core/surfaces.js';

// Uniforms shared by every patched material. The story timeline drives them.
export const aura = {
  uSupport:{value:null}, uSkyVolume:{value:null}, uSunVolume:{value:null},
  uVista:{value:null}, uWalls:{value:null}, uPortals:{value:null},
  uRebound:{value:new THREE.Vector3(1,1,1)},
  uIndirect:{value:new THREE.Vector3(0,0,0)},
  uSweep: { value: -40 },                         // material front, metres along SWEEP_DIR
  uPlaster: { value: new THREE.Color(0xdcd5c9) },  // maquette colour before materials arrive
  uEdge: { value: new THREE.Color(1.0, 0.7, 0.42).multiplyScalar(0.3) },
  uWorldR: { value: 0 },                          // radius of the revealed landscape
  uVoid: { value: new THREE.Color(0x0b0a09) },
  uTime: { value: 0 },
};

const AURA_FRAG_PARS = /* glsl */ `
varying vec3 vAuraWP;
uniform sampler2D uSupport;
uniform highp sampler3D uPortals;
#ifdef AURA_FACE
uniform sampler2D uWalls;
#endif
uniform highp sampler3D uSkyVolume;
uniform highp sampler3D uSunVolume;
uniform vec3 uIndirect;
uniform vec3 uRebound;
#ifdef AURA_COAL
  uniform float uTime;
#endif
bool wpInNiche(vec3 q){
  return q.y>4.954&&q.y<5.659&&q.x>7.994&&q.x<11.001&&q.z>7.31&&q.z<8.012;
}
float lightSH(vec4 s,vec3 n){
  vec3 p=2.*(s.gba-.5);
  return max(0.,s.r*s.r+dot(n,p*abs(p)));
}
uniform float uSweep;
uniform vec3 uPlaster;
uniform vec3 uEdge;
uniform float uWorldR;
uniform vec3 uVoid;
float auraHash(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float auraNoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(auraHash(i), auraHash(i + vec3(1,0,0)), f.x), mix(auraHash(i + vec3(0,1,0)), auraHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(auraHash(i + vec3(0,0,1)), auraHash(i + vec3(1,0,1)), f.x), mix(auraHash(i + vec3(0,1,1)), auraHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float auraFbm(vec3 p){ return auraNoise(p) * 0.55 + auraNoise(p * 2.1) * 0.3 + auraNoise(p * 4.3) * 0.15; }
float auraS(){ return dot(vAuraWP, vec3(0.24, 0.96, 0.12)) + (auraFbm(vAuraWP * 0.35) - 0.5) * 0.7; }
`;

/**
 * Injects the AURA behaviours into a built-in material.
 *  mode 'solid'  : plaster maquette until the sweep passes, then the real material
 *  mode 'glass'  : invisible until swept
 *  mode 'reveal' : not drawn until swept (interior objects print into existence)
 *  mode 'world'  : landscape that grows outward from the house within uWorldR
 *  mode 'none'   : metric UV scaling only
 */
let visiting=false;
export function setWalkRendering(){visiting=true}
export function auraPatch(material, { uvScale = 1, mode = 'solid' } = {}) {
  material.userData.auraMode=mode;
  // Custom GLSL effects already have their own linear output. Bind the same
  // world sweep to their fragment visibility without replacing their uniforms.
  if(material.isShaderMaterial){
    material.onBeforeCompile=sh=>{
      Object.assign(sh.uniforms,aura);
      sh.vertexShader='varying vec3 vAuraWP;\n'+sh.vertexShader.replace(/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/,'$& vAuraWP=(modelMatrix*vec4(position,1.)).xyz;');
      sh.fragmentShader=AURA_FRAG_PARS+sh.fragmentShader.replace(/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/,'$& if(uSweep<16. && auraS()>uSweep) discard;');
    };
    material.customProgramCacheKey=()=> 'aura-effect-'+mode;
    return material;
  }
  material.userData.uvScale = { value: uvScale };
  const defines = { solid: 'AURA_SOLID', glass: 'AURA_GLASS', reveal: 'AURA_REVEAL', world: 'AURA_WORLD', none: 'AURA_NONE' };
  if(visiting && mode!=='world')mode='built';
  material.defines = { ...(material.defines || {}), [defines[mode]||'AURA_BUILT']: '' };
  material.customProgramCacheKey = () => `aura-${mode}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, aura, { uUvScale: material.userData.uvScale, uTurnGrain:material.userData.turnGrain||{value:0} });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAuraWP;\nuniform float uUvScale;\nuniform float uTurnGrain;')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
#ifdef USE_MAP
  vMapUv *= uUvScale;
#endif
#ifdef USE_NORMALMAP
  vNormalMapUv *= uUvScale;
#endif
#ifdef USE_ROUGHNESSMAP
  vRoughnessMapUv *= uUvScale;
#endif
#ifdef USE_AOMAP
  vAoMapUv *= uUvScale;
#endif
#ifdef USE_BUMPMAP
  vBumpMapUv *= uUvScale;
#endif
#ifdef USE_EMISSIVEMAP
  vEmissiveMapUv *= uUvScale;
#endif
#ifdef AURA_VENEER
  if(uTurnGrain>.5){
    vMapUv=vMapUv.yx;
    vRoughnessMapUv=vRoughnessMapUv.yx;
    vNormalMapUv=vNormalMapUv.yx;
    vAoMapUv=vAoMapUv.yx;
  }
#endif`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 auraP = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  auraP = instanceMatrix * auraP;
#endif
vAuraWP = (modelMatrix * auraP).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <bumpmap_pars_fragment>',THREE.ShaderChunk.bumpmap_pars_fragment.replaceAll(').x',').b'))
      .replace('#include <common>', '#include <common>\n' + AURA_FRAG_PARS)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
#ifdef AURA_VENEER
  // Restrained variation from one leaf of a veneer to the next.
  vec3 wood=diffuseColor.rgb;
  float energy=dot(wood,vec3(.2126,.7152,.0722));
  diffuseColor.rgb=mix(vec3(energy),wood,.832)*(.987+.016*sin(vMapUv.x*6.28));
#endif
float auraM = 1.0;
float auraGlow = 0.0;
float auraWV = 1.0;
#if defined(AURA_SOLID) || defined(AURA_GLASS) || defined(AURA_REVEAL)
  float aS = uSweep >= 16. ? -40. : auraS();
  auraM = 1.0 - smoothstep(uSweep - 0.6, uSweep, aS);
  auraGlow = 1.0 - smoothstep(0.0, 0.1, abs(aS - uSweep + 0.25));
#endif
#ifdef AURA_REVEAL
  if (aS > uSweep + 0.02) discard;
  auraM = 1.0;
#endif
#ifdef AURA_GLASS
  diffuseColor.a *= auraM;
  auraGlow *= 0.35;
#endif
#ifdef AURA_SOLID
  // cast plaster: soft cloudy mottling and a fine trowelled grain
  if(auraM<1.){ vec3 plaster = uPlaster * (0.94 + 0.07 * auraFbm(vAuraWP * 0.9) + 0.025 * auraNoise(vAuraWP * 31.0));
  diffuseColor.rgb = mix(plaster, diffuseColor.rgb, auraM); }
#endif
#ifdef USE_MAP
  float variation = sin(dot(vAuraWP,vec3(.62,.85,.39)))*sin(dot(vAuraWP,vec3(1.37,.39,1.08)));
  diffuseColor.rgb *= 1.+.055*variation;
#endif
#ifdef AURA_WORLD
  float wd = length(vAuraWP.xz - vec2(3.0, 2.0)) + (auraFbm(vAuraWP * 0.015) - 0.5) * 70.0;
  auraWV = 1.0 - smoothstep(uWorldR - 60.0, uWorldR, wd);
  if (auraWV < 0.002) discard;
#endif`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.92, roughnessFactor, auraM);\n#ifdef AURA_MINERAL\nroughnessFactor=clamp(.146+roughnessFactor*.57,.208,.745);\n#endif\n#ifdef USE_MAP\nroughnessFactor+=.017*variation;\n#endif'
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor = mix(0.0, metalnessFactor, auraM);'
      )
      .replace(
        '#include <normal_fragment_maps>',
        'vec3 auraN0 = normal;\n#include <normal_fragment_maps>\n#if defined(USE_BUMPMAP) && defined(USE_NORMALMAP)\nnormal=perturbNormalArb(-vViewPosition,normal,dHdxy_fwd(),faceDirection);\n#endif\nnormal = normalize(mix(auraN0, normal, auraM));'
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
#ifdef AURA_SHADE
  // Transmission through the linen falls off toward the rolled edges.
  float drum=vAuraWP.z<4.?1.:0.;
  float yShade=abs(vAuraWP.y-mix(5.90,6.1,drum))/mix(.10,.16,drum);
  float veil=(1.-.73*smoothstep(.15,1.,yShade))*(gl_FrontFacing?.91:1.55);
  totalEmissiveRadiance*=veil;
#endif
#ifdef AURA_COAL
  float ember=auraFbm(vAuraWP*vec3(59.,93.,29.))+.09*auraNoise(vAuraWP*17.+uTime*.53);
  float heat=smoothstep(.52,.79,ember);
  totalEmissiveRadiance=emissive*(.002+heat*heat*heat*.49);
  diffuseColor.rgb*=.31;
#endif
totalEmissiveRadiance=totalEmissiveRadiance*auraM+uEdge*auraGlow;`
      )
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
#if !defined(AURA_WORLD) && !defined(AURA_NONE)
  if(uIndirect.z>0.){
    vec3 n=inverseTransformDirection(normal,viewMatrix);
    vec3 pt=vAuraWP+n*.1;
    bool upper=pt.y>4. && pt.y<7.6 && pt.x>=-9. && pt.x<11. && pt.z>=-4. && pt.z<8.1;
    bool lower=pt.y>0. && pt.y<3.36 && pt.x>=-9. && pt.x<14.4 && pt.z>-1.74 && pt.z<9.5;
    if(upper||lower){
      vec3 tc=(pt+vec3(9.2,0.,4.2))/vec3(24.,7.68,14.08);
      float sky=lightSH(texture(uSkyVolume,tc),n);
      float sun=lightSH(texture(uSunVolume,tc),n);
      #if defined(AURA_CLOTH) && defined(AURA_BUILT)
        // The seam-scale solution replaces the coarse contribution. Its
        // coefficients encode sky illuminance and bounced sun separately.
        vec2 fine=vAperture.gb*vAperture.gb;
        float detail=vAperture.a*smoothstep(.86,.99,uIndirect.z);
        sky=mix(sky,fine.x,.79*detail);
        sun=mix(sun,fine.y,.72*detail);
      #endif
      vec3 bounce=vec3(.028,.026,.024)*uIndirect.z;
      bounce+=vec3(.852,.986,1.205)*sky*uIndirect.x+vec3(1.,.805,.63)*sun*uIndirect.y;
      #if defined(AURA_BUILT)
        if(upper&&uIndirect.z>.95){
          // The two large sources account for direct skylight separately.
          // Keep the diffuse interreflection, including at a fully shaded point.
          float open=.64*winVis.x+.36*winVis.y;
          bounce*=mix(.97,.94,open);
          reflectedLight.indirectSpecular*=mix(.48,1.,open);
        }
      #endif
      // Only indirect energy intercepted by nearby finishes is tinted.
      float enclosure=1.-smoothstep(.026,.65,sky);
      bounce*=mix(vec3(1.),uRebound,.22+.58*enclosure);
      bounce*=lower?vec3(.69,.75,.83):vec3(.98,1.,1.);
      // The baked sky replaces the default diffuse IBL inside the envelope.
      reflectedLight.indirectDiffuse=material.diffuseColor*bounce;
      if(uIndirect.z>.95 && wpInNiche(vAuraWP)){
        vec3 fromLED=vec3(clamp(vAuraWP.x,8.08,10.92),5.66,7.62)-vAuraWP;
        float falloff=max(dot(n,normalize(fromLED)),0.)/(.16+dot(fromLED,fromLED));
        reflectedLight.directDiffuse+=material.diffuseColor*vec3(.32,.204,.119)*falloff;
      }
      #if defined(AURA_CLOTH) && defined(AURA_BUILT)
        if(uIndirect.z>.95){
          float lit=smoothstep(.01,.95,vAperture.r);
          // The upstairs area lights already have independent visibility.
          if(lower){
            reflectedLight.directDiffuse*=mix(.24,1.,lit);
            reflectedLight.directSpecular*=mix(.29,1.,lit);
          }
          reflectedLight.indirectDiffuse*=mix(.86,1.05,lit);
        }
      #endif
      #ifdef USE_AOMAP
        reflectedLight.indirectDiffuse*=ambientOcclusion;
      #endif
      reflectedLight.indirectSpecular*=.74+.38*smoothstep(.0,.15,sky);
      #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect*=.84+.28*smoothstep(.0,.19,sky);
      #endif
      // These planar receivers have much finer occlusion than the 16 cm SH
      // volume. G stores the visible fraction of the window, not a second light.
      #ifdef AURA_FACE
        vec2 faceUV=vec2(0.);
        float row=-1.;
        vec3 wp=vAuraWP;
        if(upper){
          faceUV=(wp.xy-vec2(-9.,4.05))/vec2(20.,3.45);
          if(abs(wp.z-8.)<.0035&&n.z<-.5)row=0.;
          if(abs(wp.x+9.)<.006&&n.x>.5){row=1.;faceUV.x=(wp.z+4.)/12.;}
          if(abs(wp.z-7.35)<.004&&n.z<-.5&&wp.x>6.596){row=2.;faceUV.x=(wp.x-6.6)/4.4;}
        }else{
          faceUV=(wp.xy+vec2(9.,0.))/vec2(23.4,3.28);
          if(wp.z>4.475&&wp.z<4.502&&n.z<-.5)row=3.;
          if(abs(wp.z-6.887)<.004&&n.z<-.5)row=4.;
          if(abs(wp.z-9.378)<.005&&n.z<-.5)row=5.;
          if(wp.z>7.019&&wp.z<7.038&&n.z>.5)row=6.;
        }
        if(row>=0.){
          faceUV=clamp(faceUV,vec2(.0006,.0027),vec2(.9994,.9973));
          vec2 light=textureLod(uWalls,vec2(faceUV.x,(faceUV.y+row)/7.),0.).rg;
          float contact=.35+.65*light.r;
          float windowMask=row<4.&&uIndirect.z>.95?smoothstep(0.,1.,light.g):1.;
          reflectedLight.indirectDiffuse*=contact*mix(upper?.86:.68,1.03,windowMask);
          reflectedLight.indirectSpecular*=contact;
          reflectedLight.directDiffuse*=sqrt(contact)*mix(upper?.76:.25,1.,windowMask);
          reflectedLight.directSpecular*=mix(.32,1.,windowMask);
        }
      #endif
      // Ray-integrated contacts at the support surfaces. The extra layer
      // remains stable at the screen edges and under large occluders.
      vec3 p=vAuraWP;
      vec2 uv=vec2(-1.);
      if(n.y>.55){
        if(abs(p.y-4.08)<.017||abs(p.y-.036)<.016){
          uv=(p.xz+vec2(9.,4.))/vec2(24.,14.);
          uv=vec2(uv.x,(uv.y*640.+(upper?0.:640.))/1760.);
        }else if(abs(p.y-4.82)<.004&&abs(p.x-6.5)<1.618&&abs(p.z-3.)<.56){
          uv=vec2((p.x-4.85)/3.3,(1280.+320.*(p.z-2.4)/1.2)/1760.);
        }else if(abs(p.y-4.43)<.003&&abs(p.z-5.75)<1.61&&abs(p.x+6.94)<.26){
          uv=vec2((p.x+7.2)/.54,(1600.+160.*(p.z-4.05)/3.4)/1760.);
        }else if(abs(p.y-4.444)<.008&&abs(p.x+3.)<1.17&&abs(p.z-2.42)<.72){
          uv=vec2((p.x+4.2)/4.8,(1280.+320.*(p.z-1.67)/1.5)/1760.);
        }else if(abs(p.y-4.995)<.006&&abs(p.x-8.7)<1.55&&abs(p.z-6.15)<.65){
          uv=vec2(.5+(p.x-7.14)/6.24,(1280.+320.*(p.z-5.48)/1.34)/1760.);
        }else if(abs(p.y-.828)<.006&&abs(p.z-6.53)<.42){
          float id=clamp(floor((p.x+8.)/5.5),0.,3.);
          if(abs(p.x+5.3-id*5.5)<.97)
            uv=vec2((p.x+6.3-id*5.5)*.125+id*.25,(1600.+160.*(p.z-6.1)/.86)/1760.);
        }
        if(uv.x>=0.){
          vec2 occ=texture2D(uSupport,uv).rg;
          bool secondary=abs(p.y-4.82)<.004||abs(p.y-4.43)<.003;
          if(secondary)occ=vec2(occ.g,1.);
          if(uv.y>1280./1760.)occ.g=1.;
          float shade=pow(occ.r,.98);
          if(uIndirect.z>.95){
            shade*=mix(lower?.56:.81,1.,occ.g);
            reflectedLight.directSpecular*=mix(.29,1.,occ.g);
          }
          reflectedLight.indirectDiffuse*=shade;
          reflectedLight.indirectSpecular*=mix(.42,1.,shade);
          reflectedLight.directDiffuse*=mix(.11,1.,shade);
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect*=mix(.12,1.,shade);
            clearcoatSpecularDirect*=mix(.16,1.,shade);
          #endif
          #ifdef USE_SHEEN
            sheenSpecularDirect*=shade;
            sheenSpecularIndirect*=shade;
          #endif
        }
      }
    }
  }
#endif`
      )
      .replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\ngl_FragColor.rgb = mix(uVoid, gl_FragColor.rgb, auraWV);'
      );
    if(visiting){
      localOptics(shader,material);
      physicalSurfaces(shader,material);
    }
  };
  return material;
}

let cache = null;

export function createMaterials(renderer) {
  if (cache) return cache;
  const library=prepareScans(renderer);
  const t = {
    ...library.sets,
    waves: bakeSurface(renderer, S.WAVES, { size: 512, depth: 0.05 }),
    leaves: bakeRGBA(renderer, S.LEAVES_MAIN, { size: 512 }),
  };

  const std = (params, opts) => auraPatch(new THREE.MeshStandardMaterial(params), opts);
  // physical layers where the eye expects them: fabric sheen, leather and oiled
  // wood clearcoat
  const phys = (params, opts) => auraPatch(new THREE.MeshPhysicalMaterial(params), opts);
  const set = (tx) => ({ map: tx.map, normalMap: tx.normalMap, roughnessMap: tx.roughnessMap, aoMap: tx.aoMap || null, aoMapIntensity:.68 });

  const m = {
    textures: t,
    travertine: phys({ ...set(t.travertine), clearcoat:.15, clearcoatRoughness:.45, roughness: 1 }, { uvScale: 1 / 2.4 }),
    limestone: std({ ...set(t.limestone), bumpMap:t.limestone.bumpMap,bumpScale:.008, roughness: 1 }, { uvScale: 1 / 1.77 }),
    hearthStone: std({...set(t.ledge),bumpMap:t.ledge.bumpMap,bumpScale:.019,roughness:.92},{uvScale:.5}),
    soffit: std({...set(t.paint), color:0xf9f3eb, roughness:1},{uvScale:.5}),
    oak: std({ ...set(t.oak), roughness: 1 }, { uvScale: 1 / 2.4 }),
    render: std({ ...set(t.render), roughness: 1 }, { uvScale: 1 / 4 }),
    bronze: phys({ ...set(t.bronze), metalness: .92, color:0xb38a5a,roughness:.417 }, { uvScale: 1 }),
    glass: auraPatch(
      new THREE.MeshPhysicalMaterial({
        color: 0xf7fbff, metalness: 0, roughness: 0.04, transparent: true, opacity: .095,
        envMapIntensity: 1.6, specularIntensity: 1, ior: 1.5, depthWrite: false, side: THREE.DoubleSide,
      }),
      { mode: 'glass' }
    ),
    seaGlass: phys({color:0xfdffff,transmission:0,thickness:.018,ior:1.5,roughness:.04,envMapIntensity:1.23,transparent:true,opacity:.105,depthWrite:false,forceSinglePass:true}, {mode:'glass'}),
    glassDark: std({ color: 0x101415, metalness: 0.2, roughness: 0.04, envMapIntensity: 1.5, transparent: true, opacity: 0.12 }, {}),
    pv: std({ color: 0x0b1118, metalness: 0.35, roughness: 0.12, envMapIntensity: 1.3 }, {}),
    poolWater: std({
      color: 0x15646a, metalness: 0, roughness: 0.03, normalMap: t.waves.normalMap, normalScale: new THREE.Vector2(0.4, 0.4),
      envMapIntensity: 1.5, transparent: true, opacity: 0.94,
    }, { uvScale: 1 / 3 }),

    // Interior (printed in by the sweep)
    floorOak: phys({ ...set(t.oak), roughness: 1, clearcoat: .29, clearcoatRoughness: .256, envMapIntensity:1.13 }, { uvScale: 1 / 2.4, mode: 'reveal' }),
    accentWall: std({...set(t.travertine),roughness:1},{uvScale:1/2.4}),
    counter: phys({...set(t.travertine),clearcoat:.57,clearcoatRoughness:.155,roughness:.69},{uvScale:1/2.4,mode:'reveal'}),
    wallTravertine: phys({ ...set(t.travertine), clearcoat:.31,clearcoatRoughness:.239,roughness:.87 }, { uvScale: 1 / 2.4, mode: 'reveal' }),
    boucle: phys({ ...set(t.boucle), roughness: 1, color: 0xf1ece3, sheen: 1, sheenRoughness: 0.75, sheenColor: 0xfff4e6 }, { uvScale: 1, mode: 'reveal' }),
    boucleDark: phys({ ...set(t.boucle), roughness: 1, color: 0xdcd3c4, sheen: 1, sheenRoughness: 0.7, sheenColor: 0xe9dcc8 }, { uvScale: 1, mode: 'reveal' }),
    wool: phys({ ...set(t.wool),roughness:1,color:0xdfd2be,sheen:.65,sheenRoughness:.75,sheenColor:0xe9ddcc }, { uvScale: 1/.47, mode: 'reveal' }),
    walnut: phys({ ...set(t.walnut), roughness: 1, clearcoat: 0.16, clearcoatRoughness: 0.5 }, { uvScale: 1 / 1.2, mode: 'reveal' }),
    cognac: phys({ ...set(t.leather), roughness: 1, clearcoat: 0.08, clearcoatRoughness: 0.6, sheen: 0.25, sheenRoughness: 0.7, sheenColor: 0x8a4a2a }, { uvScale: 1, mode: 'reveal' }),
    cognacDark: phys({ ...set(t.leather), roughness: 1, color: 0x6a4f42, clearcoat: 0.08, clearcoatRoughness: 0.6 }, { uvScale: 1, mode: 'reveal' }),
    basalt: std({ ...set(t.dark),color: 0x53504d, roughness: 0.84 }, { uvScale: 1, mode: 'reveal' }),
    bronzeInterior: phys({ ...set(t.bronze), metalness: .92, color:0xb38a5a,roughness:.417 }, { uvScale: 1, mode: 'reveal' }),
    ceramic: phys({ ...set(t.paint),color: 0xf6f1e7, roughness:.54,clearcoat:.28,clearcoatRoughness:.21 }, { mode: 'reveal' }),
    steel: std({ ...set(t.bronze),color: 0x494843, metalness: 0.94, roughness: .423 }, { uvScale: 1, mode: 'reveal' }),
    ovenGlass: phys({color:0x0b0c0d,metalness:0,specularIntensity:.51,roughness:.121,clearcoat:.103,clearcoatRoughness:.1},{mode:'reveal'}),
    soot: std({ color: 0x050505, roughness: 1 }, { mode: 'reveal' }),
    ceramicDark: phys({ ...set(t.render),color: 0x615953, roughness:.47,clearcoat:.62,clearcoatRoughness:.17 }, { mode: 'reveal' }),
    terracotta: std({ color: 0x9c5a3c, roughness: 0.85, normalMap: t.render.normalMap }, { uvScale: 2, mode: 'reveal' }),
    art: std({...set(t.paint),color:0xfff9ea,roughness:.92},{uvScale:1.55,mode:'reveal'}),
    ink: std({...set(t.limewash),color:0x46433d,roughness:.95},{uvScale:1.25,mode:'reveal'}),
    pigment: std({...set(t.paint),color:0xb49577,roughness:.95},{uvScale:1.3,mode:'reveal'}),
    linen: phys({ ...set(t.linen),color:0xfff8ea,roughness:1,sheen:.65,sheenRoughness:.75,sheenColor:0xfff6e8,transparent:true,opacity:.83,side:THREE.DoubleSide,emissive:0x352e26,depthWrite:false },{uvScale:2,mode:'reveal'}),
    duvet: phys({...set(t.linen),color:0xfffbf4,sheen:.65,sheenRoughness:.75,sheenColor:0xfff4e3,side:THREE.DoubleSide},{uvScale:1,mode:'reveal'}),
    throw: phys({...set(t.weave),color:0xb1a190,side:THREE.DoubleSide,sheen:.65,sheenRoughness:.75,sheenColor:0xb8a188},{uvScale:1.55,mode:'reveal'}),
    charred: std({...set(t.bark),color:0x665c56,emissive:0xff4706,emissiveMap:t.bark.map,emissiveIntensity:2},{uvScale:2,mode:'reveal'}),
    shade: phys({...set(t.linen),side:THREE.DoubleSide,sheen:.65,sheenRoughness:.75,emissive:0xffb679,emissiveMap:t.linen.map,emissiveIntensity:1.55},{uvScale:1,mode:'reveal'}),
    amber: phys({color:0x592308,roughness:.172,ior:1.48,transparent:true,opacity:.91,clearcoat:.72,clearcoatRoughness:.137},{mode:'reveal'}),
    // warm limewash. The rooms have no sky of their own, so they take little of the cold
    // daylight environment and glow slightly warm while lit (see rooms.js)
    plaster: std({ ...set(t.limewash), roughness: 1, envMapIntensity: 0.22, emissive: 0xffd9ae, emissiveMap: t.limewash.map, emissiveIntensity: 0 }, { uvScale: 1 / 3, mode: 'reveal' }),
    ceiling: std({ ...set(t.limewash), roughness: 1, color: 0xfff6ea, envMapIntensity: 0.22, emissive: 0xffe2bd, emissiveMap: t.limewash.map, emissiveIntensity: 0 }, { uvScale: 1 / 3, mode: 'reveal' }),
    woolWarm: std({ ...set(t.wool), roughness: 1, color: 0xe6c49c }, { uvScale: 1, mode: 'reveal' }),
    thread: std({ color: 0x9c8a72, roughness: 0.8 }, { mode: 'reveal' }),
    // fabrics and stone for the private rooms
    linenSheet: phys({ ...set(t.linen), roughness: 1, color: 0xf3efe6, sheen: 0.6, sheenRoughness: 0.85, sheenColor: 0xffffff }, { uvScale: 1, mode: 'reveal' }),
    linenClay: phys({ ...set(t.linen), roughness: 1, color: 0xb69a7c, sheen: 0.6, sheenRoughness: 0.85, sheenColor: 0xe8d4bc }, { uvScale: 1, mode: 'reveal' }),
    linenCharcoal: phys({ ...set(t.boucle), roughness: 1, color: 0x72685d, sheen: 0.5, sheenRoughness: 0.85, sheenColor: 0x8d857a }, { uvScale: 1, mode: 'reveal' }),
    slab: phys({ ...set(t.slab), clearcoat:.42,clearcoatRoughness:.27,roughness:.78, envMapIntensity: 0.5 }, { uvScale: 1 / 3, mode: 'reveal' }),
    slabDark: phys({ ...set(t.slab), clearcoat:.40,clearcoatRoughness:.2,roughness:.83, color: 0x5d5850, envMapIntensity: 0.5 }, { uvScale: 1 / 3, mode: 'reveal' }),
    solid: phys({ color: 0xece7dd, clearcoat:.56,clearcoatRoughness:.13,roughness:.25, envMapIntensity: 0.7 }, { mode: 'reveal' }),
    // stone lit from behind, and the lights of the private rooms, which stay on
    backlit: std({ map: t.slab.map, color: 0xffffff, roughness: 0.6, emissive: 0xffc98e, emissiveMap: t.slab.map, emissiveIntensity: 0, envMapIntensity: 0.3 }, { uvScale: 1 / 3, mode: 'reveal' }),
    roomGlow: std({ color: 0x111111, emissive: 0xffc890, emissiveIntensity: 0 }, { mode: 'reveal' }),
    roomShade: std({ color: 0xf6efe2, roughness: 0.5, emissive: 0xffd4a0, emissiveIntensity: 0, side: THREE.DoubleSide }, { mode: 'reveal' }),
    mirror: std({ color: 0x8d8478, metalness: 1, roughness: 0.38, envMapIntensity: 0.4 }, { mode: 'reveal' }),
    lightStrip: std({ color: 0x111111, emissive: 0xffc890, emissiveIntensity: 0 }, { mode: 'reveal' }),
    diffuser: std({color:0xf6efdc,roughness:.65,emissive:0xffe6c6,emissiveIntensity:0},{mode:'reveal'}),
    pendantShade: std({emissiveMap:t.linen.map, ...set(t.linen),color: 0xefe6d6, roughness: 0.9, emissive: 0xffd4a0, emissiveIntensity: 0, side: THREE.DoubleSide }, { mode: 'reveal' }),
    books: std({ color: 0xffffff, roughness: 0.8, vertexColors: true }, { mode: 'reveal' }),

    // Landscape
    bark: std({ ...set(t.bark), color: 0xad9382, roughness: 0.95 }, { uvScale: 1 / 1.5, mode: 'world' }),
    leaves: (() => {
      const mat = auraPatch(
        new THREE.MeshStandardMaterial({ map: t.leaves, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, alphaToCoverage: true }),
        { mode: 'world' }
      );
      return mat;
    })(),
    outdoorFabric: phys({ ...set(t.wool), roughness: 1, color: 0xefe8db, sheen: 0.8, sheenRoughness: 0.8, sheenColor: 0xfff6ea }, { uvScale: 2.2, mode: 'reveal' }),
    cord: std({ color: 0x3d3a35, roughness: 0.9, normalMap: t.wool.normalMap }, { uvScale: 6, mode: 'reveal' }),
    towel: phys({ ...set(t.boucle), roughness: 1, color: 0xb9a084, sheen: 1, sheenRoughness: 0.9, sheenColor: 0xf0e2cc }, { uvScale: 1 / 0.25, mode: 'reveal' }),
    teak: phys({ ...set(t.walnut), roughness: 1, color: 0xf0c49a, clearcoat: 0.12, clearcoatRoughness: 0.6 }, { uvScale: 1 / 1.2, mode: 'reveal' }),
  };
  for(const mat of [m.travertine,m.counter,m.accentWall,m.wallTravertine,m.slab,m.slabDark])mat.defines.AURA_MINERAL='';
  for(const mat of [m.boucle,m.boucleDark,m.linenSheet,m.linenClay,m.linenCharcoal,m.throw,m.duvet,m.towel]){
    mat.sheen=.65;mat.sheenRoughness=.75;mat.side=THREE.DoubleSide;
    mat.normalScale.setScalar(.91);
  }
  for(const mat of [m.travertine,m.counter,m.accentWall,m.slab,m.wallTravertine,m.plaster,m.ceiling,m.floorOak,m.walnut])mat.normalScale.setScalar(.55);
  if(m.seaGlass.transmission>0){m.seaGlass.opacity=1;m.seaGlass.transparent=false;}
  for(const mat of [m.accentWall,m.walnut,m.limestone,m.slab,m.plaster])mat.defines.AURA_FACE='';
  for(const mat of [m.accentWall,m.plaster,m.slab,m.slabDark,m.counter,m.wallTravertine,m.soffit,m.ceiling]){
    mat.defines.AURA_DRESSED='';
  }
  for(const mat of [m.counter,m.ceramicDark,m.solid,m.slab,m.slabDark,m.bronzeInterior,m.steel,m.ovenGlass,m.wallTravertine,m.floorOak,m.amber]){
    mat.defines.AURA_POLISH='';
  }
  m.counter.userData.polish=new THREE.Vector2(.171,.066);
  m.glass.defines.AURA_THIN='';
  m.seaGlass.defines.AURA_THIN='';
  m.seaGlass.side=THREE.FrontSide;
  m.ceramicDark.normalScale.setScalar(.23);
  m.ceramic.normalScale.setScalar(.19);
  m.counter.normalScale.setScalar(.32);
  m.slab.normalScale.setScalar(.34);
  m.glass.side=THREE.FrontSide;
  m.glass.color.setHex(0x151f1d);
  m.glass.roughness=.087;
  m.glass.opacity=.036;
  m.wool.normalScale.setScalar(.39);
  m.walnut.defines.AURA_VENEER='';
  m.walnut.clearcoat=.194;
  m.walnut.clearcoatRoughness=.304;
  m.charred.userData.uvScale.value=.8;
  m.charred.defines.AURA_COAL='';
  m.pendantShade.defines.AURA_SHADE='';
  m.pendantShade.normalScale.setScalar(.44);
  m.pendantShade.userData.uvScale.value=1.;
  m.throw.userData.uvScale.value=3.55;
  m.throw.normalScale.setScalar(.52);
  m.linenCharcoal.sheenColor.setHex(0x95816d);
  m.linenCharcoal.sheen=.35;
  m.linenCharcoal.userData.uvScale.value=.685;
  m.linenCharcoal.normalScale.setScalar(.79);
  m.floorOak.normalScale.setScalar(.78);
  m.floorOak.defines.AURA_OILED='';
  m.linenClay.normalScale.setScalar(1.13);
  m.cognac.color.setRGB(.60,.71,.88);
  m.slabDark.color.setHex(0xa6a29c);
  m.bronze.color.setHex(0x463f39);
  m.bronze.roughness=.68;
  m.ready=library.ready;
  attachFinishes(m,library);
    cache = m;
  return m;
}

// Rewrites a geometry's UVs to metric box projection so baked tiles keep scale.
export function metricUV(geometry) {
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    if (ay >= ax && ay >= az) uv.setXY(i, x, z);
    else if (ax >= az) uv.setXY(i, z, y);
    else uv.setXY(i, x, y);
  }
  uv.needsUpdate = true;
  return geometry;
}
