import {ShaderChunk} from 'three'

// One texture-space partition for the complete PBR tuple. Translations preserve
// the direction of bedding planes in natural stone and of the tangent normals.
const patches=`
vec2 auraOffset(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.xx+q.yz)*q.zy);
}
vec3 mixWeights;
vec2 patchA,patchB,patchC;
void patchField(vec2 p){
  vec2 q=vec2(p.x*1.58-.59*p.y,p.y*1.281);
  vec2 cell=floor(q),st=fract(q);
  float upper=step(1.,st.x+st.y);
  vec2 a=cell+upper;
  vec2 b=cell+vec2(1.,0.);
  vec2 c=cell+vec2(0.,1.);
  patchA=auraOffset(a);
  patchB=auraOffset(b);
  patchC=auraOffset(c);
  vec3 w=vec3(abs(1.-st.x-st.y),mix(st,1.-st.yx,upper));
  w=w*w*w;
  mixWeights=w/max(.001,w.x+w.y+w.z);
}
vec4 scan(sampler2D source,vec2 uv){
  vec2 x=dFdx(uv),y=dFdy(uv);
  return textureGrad(source,uv+patchA,x,y)*mixWeights.x+
         textureGrad(source,uv+patchB,x,y)*mixWeights.y+
         textureGrad(source,uv+patchC,x,y)*mixWeights.z;
}`

// The prefiltered probe loses the glazing divisions and thin emitters.
// Intersect the reflected cone with their world-space rectangles. The cone
// footprint grows with distance, setting both penumbra and peak radiance.
const apertures=`
float auraPane(vec2 q,float width,float pitch,float blur) {
  vec2 sd=abs(q-vec2(width*.5,5.785))-vec2(width*.5-.035,1.645);
  float mask=1.-smoothstep(-blur,blur,max(sd.x,sd.y));
  float dx=abs(fract(q.x/pitch+.5)-.5)*pitch;
  float bar=1.-.94*(1.-smoothstep(.023-blur,.023+blur,dx))*min(1.,.049/blur);
  return mask*bar;
}
float filament(float offset,float cone) {
  return exp(-offset*offset/(cone*cone))*min(1.,.049/cone);
}
vec3 apertureLight(vec3 p,vec3 r,float cone,vec2 vis,float daylight,vec2 bounds) {
  vec3 radiance=vec3(0.);
  if(p.y>4.&&p.y<7.5&&p.z>=-4.&&p.z<=8.&&p.x<=11.){
    float d=(-4.-p.z)/min(-.001,r.z);
    vec3 hit=p+r*d;
    float front=auraPane(hit.xy+vec2(9.,0.),20.,2.5,clamp(d*cone,.013,1.6))*step(r.z,-.001);
    float h=(11.-p.x)/max(.001,r.x);
    vec3 east=p+r*h;
    float side=auraPane(east.zy+vec2(4.,0.),12.,3.,clamp(h*cone,.013,1.6))*step(.001,r.x);
    float sky=front*vis.x+side*vis.y;
    radiance=sky*vec3(.91,.966,1.)*daylight*daylight;
    float up=(7.48-p.y)/max(.01,r.y);
    vec3 lid=p+r*up;
    if(r.y>.01 && abs(lid.x-1.2)<8.5){
      float sep=abs(abs(lid.z-2.9)-2.5);
      radiance+=vec3(1.,.734,.48)*filament(sep,.033+up*cone)*.77;
    }
  }else if(p.y<3.28&&p.z>4.65&&p.z<6.9&&bounds.y>bounds.x){
    float up=(3.252-p.y)/max(.01,r.y);
    vec3 lid=p+r*up;
    if(r.y>.01 && lid.x>bounds.x && lid.x<bounds.y){
      float sep=abs(abs(lid.z-5.775)-1.055);
      radiance+=vec3(2.4,1.92,1.44)*filament(sep,.019+up*cone);
    }
    float d=(6.878-p.z)/max(.001,r.z);
    if(r.z>.001 && d>0.){
      float radius=length((p+r*d).xy-vec2(bounds.x+2.,1.68));
      radiance+=vec3(1.47,1.17,.85)*filament(radius-.512,.013+d*cone);
    }
  }
  return radiance;
}
`

export function physicalSurfaces(shader,mat){
  let s=shader.fragmentShader
  const def=mat.defines
  if('AURA_DRESSED' in def){
    s=patches+'\n'+s.replace('#include <map_fragment>', 'patchField(vMapUv);\n#include <map_fragment>')
    for(const key of ['map_fragment','normal_fragment_maps','roughnessmap_fragment','aomap_fragment']){
      const chunk=ShaderChunk[key].replace(/texture2D\( (map|normalMap|roughnessMap|aoMap),/g,'scan( $1,')
      s=s.replace('#include <'+key+'>',chunk)
    }
  }
  if('AURA_VENEER' in def||'AURA_OILED' in def){
    // Thin finish over open pores. Reuse the tangent normal and the actual
    // roughness sample to soften the moving highlight over the wood fibres.
    s=s.replace('#include <clearcoat_normal_fragment_maps>',`
      #include <clearcoat_normal_fragment_maps>
      #ifdef USE_CLEARCOAT
        clearcoatNormal=normalize(mix(clearcoatNormal,normal,.56));
      #endif`)
      .replace('#include <lights_physical_fragment>',`
      #include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoatRoughness=clamp(material.clearcoatRoughness+.24*(roughnessFactor-.57),.22,.54);
      #endif`)
  }
  if('AURA_POLISH' in def){
    s=apertures+'\n'+s.replace('#include <opaque_fragment>',`
      vec3 eyeRay=normalize(cameraPosition-vAuraWP);
      vec3 coatN=normal;
      float lobe=roughnessFactor;
      float strength=.16;
      #ifdef USE_CLEARCOAT
        coatN=normalize(mix(normal,clearcoatNormal,.66));
        lobe=material.clearcoatRoughness;
        strength=.39*material.clearcoat;
      #endif
      coatN=inverseTransformDirection(coatN,viewMatrix);
      vec3 reflected=reflect(-eyeRay,coatN);
      float fres=pow(1.-clamp(dot(eyeRay,coatN),0.,1.),4.);
      vec3 incident=apertureLight(vAuraWP,reflected,.005+1.12*lobe*lobe,winVis,uIndirect.z,vec2(uVolumeMin.x,uVolumeMax.x));
      vec3 spec=mix(vec3(strength),diffuseColor.rgb*1.94,metalnessFactor);
      #ifdef AURA_OILED
        incident*=.31;
      #endif
      outgoingLight+=incident*(spec+vec3(.38*fres));
      #include <opaque_fragment>`)
    if('AURA_MINERAL' in def){
      s=s.replace('vec3 outgoingLight =',`
        #ifdef USE_CLEARCOAT
          clearcoatSpecularDirect/=1.+1.78*clearcoatSpecularDirect;
        #endif
        vec3 outgoingLight =`)
    }
  }
  if('AURA_THIN' in def){
    // A clear laminated panel transmits the background. Only a small fraction
    // of incident radiance is reflected near normal incidence.
    s='uniform sampler2D uVista;\n'+s.replace('#include <opaque_fragment>',`
      float mu=clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
      float fr=.069+.81*pow(1.-mu,4.35);
      vec3 N=inverseTransformDirection(normal,viewMatrix);
      vec3 ray=reflect(normalize(vAuraWP-cameraPosition),N);
      bool outside=(vAuraWP.z< -3.86&&cameraPosition.z< -4.)||
                   (vAuraWP.x>10.9&&cameraPosition.x>11.);
      vec3 glint=min(reflectedLight.indirectSpecular*1.32,vec3(.113,.122,.119))+.26*min(reflectedLight.directSpecular,vec3(.14));
      if(outside){
        vec2 suv=vec2(atan(ray.z,ray.x)*.15915494+.5,asin(ray.y)*.31830989+.5);
        vec3 landscape=texture2D(uVista,suv).rgb;
        // The deep roof cuts the view of high sky from the upper panes.
        float overhang=smoothstep(.03,.24,ray.y-(7.5-vAuraWP.y)*.215);
        // Below the horizon the pane reflects the pool, then the open sea.
        if(ray.z<-.01 && ray.y<-.012){
          vec3 sea=mix(vec3(.033,.15,.174),vec3(.60,.74,.8),exp(ray.y*5.7));
          landscape=mix(landscape,sea*uIndirect.z,smoothstep(.012,.19,-ray.y));
        }
        fr=.107+.798*pow(1.-mu,4.1);
        glint=fr*mix(min(landscape*vec3(1.05,1.19,1.22),vec3(3.2)),vec3(.27,.237,.205),overhang);
      }
      outgoingLight=(glint+vec3(.002,.003,.003))/fr;
      diffuseColor.a=fr;
      #include <opaque_fragment>`)
  }
  shader.fragmentShader=s
}
