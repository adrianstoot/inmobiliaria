import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Fit each wood part before merging. V is the fibre axis for the walnut,
// pale and smoked scans. Preserve a metre of grain across angled cuts.
function cutVeneer(g,o){
  const {position:p,normal:n,uv}=g.attributes
  if(!uv||!n)return
  const at=new THREE.Vector3().setFromMatrixPosition(o.matrixWorld)
  g.computeBoundingBox()
  const size=g.boundingBox.getSize(new THREE.Vector3())
  const phase=Math.sin(at.x*14.39+at.y*21.02+at.z*3.59+size.x)*918.15
  const shift=phase-Math.floor(phase)
  const cylinder=g.type==='CylinderGeometry'
  const vertical=cylinder||size.y>size.x*.94||g.type==='PlaneGeometry'
  const alongZ=!vertical&&size.z>size.x
  const tall=vertical&&size.y>1.92
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    let u,v
    if(cylinder){
      u=uv.getX(i)*Math.PI*size.x
      v=y
    }else if(vertical){
      u=Math.abs(n.getX(i))>.65?z:x
      v=Math.abs(n.getY(i))>.65?z:y
    }else if(alongZ){
      u=Math.abs(n.getY(i))>.65?x:y
      v=z
    }else{
      u=Math.abs(n.getY(i))>.65?z:y
      v=Math.abs(n.getX(i))>.65?z:x
    }
    const scale=tall?1.99/size.y:1
    uv.setXY(i,u+shift,v*scale*(shift<.52?1:-1)+(tall?1:shift*1.82))
  }
}

// Collapses the static meshes under `root` into one mesh per material (and
// shadow setting), expressed in root's local space. Objects listed in `keep`
// (and their subtrees) stay untouched so they can still animate.
export function mergeStatic(root, keep = []) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const keepSet = new Set();
  keep.forEach((k) => k.traverse((o) => keepSet.add(o)));

  const buckets = new Map();
  const victims = [];
  root.traverse((o) => {
    if (o.userData.asset || !o.isMesh || o.isInstancedMesh || keepSet.has(o) || Array.isArray(o.material)) return;
    const region = root.name==='interior' && o.getWorldPosition(new THREE.Vector3()).y < 3.75 ? 'lower' : 'upper';
    const key = `${region}|${o.material.uuid}|${o.castShadow}|${o.receiveShadow}`;
    if (!buckets.has(key)) buckets.set(key, { region, material: o.material, cast: o.castShadow, receive: o.receiveShadow, geos: [] });
    const g = o.geometry.clone();
    if(o.material.defines?.AURA_VENEER!==undefined)cutVeneer(g,o);
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    buckets.get(key).geos.push(g);
    victims.push(o);
  });

  for (const o of victims) o.parent.remove(o);
  for (const { region, material, cast, receive, geos } of buckets.values()) {
    const indexed = geos.filter((g) => g.index);
    const flat = geos.filter((g) => !g.index);
    for (const set of [indexed, flat]) {
      if (!set.length) continue;
      const merged = mergeGeometries(set, false);
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      mesh.userData.region = region;
      root.add(mesh);
    }
  }
  return root;
}
