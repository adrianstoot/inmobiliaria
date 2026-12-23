import {ShaderChunk, Vector3} from 'three'

// Orthographic sun frustum, 34 × 30 m, 60 m of depth. Blocker search
// followed by a disc filter in world units. The sun has a finite angular size.
const sunFilter = `
  vec2 texel = 1.0 / shadowMapSize;
  float angle=6.2831853*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uLensSample);
  vec2 axis=vec2(cos(angle),sin(angle));
  const mat2 golden = mat2(-.73736887,.67549029,-.67549029,-.73736887);
  vec2 scale=vec2(1./34.,1./30.);
  float separation=0.,blockers=0.;
  // The bias accommodates the grazing angle on the terrace.
  for(int j=0;j<9;++j){
    vec2 d=axis*sqrt(float(j)*.125)*.099;
    float depth=unpackRGBAToDepth(textureLod(shadowMap,shadowCoord.xy+scale*d,0.));
    float diff=(shadowCoord.z-depth)*60.;
    if(diff>.009+length(d)*.7){separation+=diff;blockers+=1.;}
    axis=golden*axis;
  }
  if(blockers>.5||step(shadowCoord.z,unpackRGBAToDepth(textureLod(shadowMap,shadowCoord.xy,0.)))<.5){
  float penumbra=min(.147,separation/max(1.,blockers)*.0098);
  vec2 radius=texel*1.35+penumbra*scale;
  float lit=0.;
  for(int j=0;j<14;++j){
    vec2 d=axis*sqrt((float(j)+.5)/14.)*radius;
    lit+=step(shadowCoord.z-.0004*penumbra,unpackRGBAToDepth(textureLod(shadowMap,shadowCoord.xy+d,0.)));
    axis=golden*axis;
  }
  shadow=lit/14.;
  }else{shadow=1.;}
`
const shadows=ShaderChunk.shadowmap_pars_fragment.replace(/(#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \))[\s\S]*?(?=#elif defined\( SHADOWMAP_TYPE_VSM \))/, '$1\n'+sunFilter+'\n')

// Project rays onto the actual envelope before sampling the local PMREM.
// Fade out at openings and for diffuse lobes, whose directions are very broad.
const radiance=ShaderChunk.envmap_physical_pars_fragment.replace(
  'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );',
  `reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
   vec3 edge=min(vAuraWP-uVolumeMin,uVolumeMax-vAuraWP);
   float weight=smoothstep(-.16,.08,min(min(edge.x,edge.y),edge.z))*(1.-smoothstep(.38,.88,roughness));
   if(weight>0.){
     vec3 inv=1./(reflectVec+vec3(1e-6));
     vec3 hit=max((uVolumeMax-vAuraWP)*inv,(uVolumeMin-vAuraWP)*inv);
     float t=max(0.,min(hit.x,min(hit.y,hit.z)));
     vec3 local=normalize(vAuraWP+reflectVec*t-uVolumeEye);
     reflectVec=normalize(mix(reflectVec,local,weight));
   }`)

export const optics={
  uLensSample:{value:0},
  uVolumeMin:{value:new Vector3(1,1,1)},
  uVolumeMax:{value:new Vector3(-1,-1,-1)},
  uVolumeEye:{value:new Vector3()}
}
export function localOptics(shader,mat){
  Object.assign(shader.uniforms,optics)
  if('AURA_CLOTH' in mat.defines){
    shader.vertexShader='attribute vec4 aperture;varying vec4 vAperture;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvAperture=aperture;')
    shader.fragmentShader='varying vec4 vAperture;\n'+shader.fragmentShader
  }
  let src='uniform float uLensSample;\nuniform vec3 uVolumeMin,uVolumeMax,uVolumeEye;\n'+shader.fragmentShader
  if(!matchMedia('(pointer:coarse)').matches && !('AURA_WORLD' in mat.defines)){
    src=src.replace('#include <shadowmap_pars_fragment>',shadows)
  }
  // Finite opening of the firebox. A soft analytic shutter at the lip
  // attenuates this single warm source behind the flue and under its sill.
  if(!('AURA_WORLD' in mat.defines))src=src.replace('#include <lights_fragment_begin>',`
    // One filter operation retrieves the solid angle left visible at both
    // windows. An outward displacement keeps samples on the lit face.
    vec2 winVis=vec2(1.);
    vec3 portalUV=(vAuraWP+inverseTransformDirection(normal,viewMatrix)*.061-vec3(-9.,4.07,-4.))/vec3(20.,3.42,12.);
    if(uIndirect.z>.95 && all(greaterThanEqual(portalUV,vec3(0.))) && all(lessThanEqual(portalUV,vec3(1.)))){
      winVis=textureLod(uPortals,portalUV,0.).rg;
      // Preserve the diffuse, room-side component of a cloudy sky.
      // Avoid applying the contact term twice to walls at a corner.
      #ifdef AURA_FACE
        winVis=winVis*.88+.12;
      #endif
      #ifdef AURA_CLOTH
        winVis.x=mix(winVis.x,vAperture.r,.81);
      #endif
    }
    `+ShaderChunk.lights_fragment_begin.replace(
    'rectAreaLight = rectAreaLights[ i ];',
    `rectAreaLight = rectAreaLights[ i ];
      rectAreaLight.color*=UNROLLED_LOOP_INDEX==0?winVis.x:winVis.y;`
    ).replace(
    'getPointLightInfo( pointLight, geometryPosition, directLight );',
    `getPointLightInfo( pointLight, geometryPosition, directLight );
    if(abs(pointLight.distance-4.8)<.001){
      directLight.color*=smoothstep(-7.23,-7.12,vAuraWP.x)*
        smoothstep(4.29,4.52,vAuraWP.y+.18*max(0.,vAuraWP.x+6.7))*
        (1.-.85*smoothstep(.71,1.17,abs(vAuraWP.z-5.75)-.55*max(0.,vAuraWP.x+6.9)));
    }`).replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    `getDirectionalLightInfo( directionalLight, directLight );
    // Reject sun rays occluded by the continuous roof. The raster shadow
    // alone misses grazing contacts where the soffit meets the rear wall.
    if(vAuraWP.y>=4.03&&vAuraWP.y<=7.501&&uIndirect.z>0.){
      vec3 sunVector=inverseTransformDirection(directLight.direction,viewMatrix);
      float reach=(7.5-vAuraWP.y)/max(.001,sunVector.y);
      vec2 roofHit=abs(vAuraWP.xz+sunVector.xz*reach-vec2(3.75,.25))-vec2(13.63,9.63);
      float r=.012+.005*reach/max(.1,sunVector.y);
      directLight.color*=smoothstep(-r,r,max(roofHit.x,roofHit.y));
    }else if(vAuraWP.y>=.01&&vAuraWP.y<3.28&&vAuraWP.x>-9.&&vAuraWP.x<14.4&&vAuraWP.z>4.65&&vAuraWP.z<9.4){
      // A solid wall separates the suites from the gallery except for
      // four one-metre doors. Test the actual intersection with that wall.
      vec3 d=inverseTransformDirection(directLight.direction,viewMatrix);
      if(d.z<-.01){
        vec3 hit=vAuraWP+d*((4.58-vAuraWP.z)/d.z);
        float lane=mod(hit.x+9.,5.5);
        if(hit.x>-9.&&hit.x<14.4&&(lane<.19||lane>1.31||hit.y>2.26))directLight.color=vec3(0.);
      }
    }
    // Skip the 23 shadow-map taps when the direct term is exactly zero.
    directLight.visible=directLight.visible&&any(greaterThan(directLight.color,vec3(0.))); `))
  if(mat.defines.AURA_PROBE!==undefined)src=src.replace('#include <envmap_physical_pars_fragment>',radiance)
  shader.fragmentShader=src
}
