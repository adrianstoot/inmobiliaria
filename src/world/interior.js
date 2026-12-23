import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { metricUV } from './materials.js';
import {hearth} from './hearth.js';
import { object } from './library.js';
import { relief } from './relief.js';
import { sofa } from './seating.js';
import { auraPatch } from './materials.js';
import { FL } from './house.js';
import { mergeStatic } from '../core/merge.js';
import { buildKitchen, buildLowerLevel } from './rooms.js';

// Living pavilion interior: x -9…11, z -4…8, floor FL, ceiling FL + 3.45.
// Every material here uses 'reveal' mode, so it prints in behind the sweep.

const CEIL = FL + 3.45;

export function mesh(geo, mat, x, y, z, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}
export const boxG = (w, h, d) => metricUV(new THREE.BoxGeometry(w, h, d));
export const rbox = (w, h, d, r = 0.06) => metricUV(new RoundedBoxGeometry(w, h, d, 2, r));

// A slab bent along a side profile: the profile curve lives in the y-z plane,
// the slab's local z runs along it and local y becomes the offset from it.
export function bentSlab(w, t, profile, r = 0.03) {
  const curve = new THREE.CatmullRomCurve3(profile.map(([y, z]) => new THREE.Vector3(0, y, z)));
  const len = curve.getLength();
  const g = new RoundedBoxGeometry(w, t, len, 6, r);
  const pos = g.attributes.position;
  const P = new THREE.Vector3(), T = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const u = THREE.MathUtils.clamp(z / len + 0.5, 0, 1);
    curve.getPointAt(u, P);
    curve.getTangentAt(u, T);
    pos.setXYZ(i, x, P.y + T.z * y, P.z - T.y * y);
  }
  g.computeVertexNormals();
  return metricUV(g);
}

// Anything soft. Unlike a rounded box this has vertices across its faces, so it
// can crown like something filled, ease out at the sides, and carry the very slight
// unevenness that stops upholstery looking machined.
export function cushion(w, h, d, crown = 0.03, r = 0.06, { puff = crown * 0.35, wrinkle = 0.0016 } = {}) {
  const upholstered=w===.27&&d===1.1;
  const fine=upholstered||w>1&&h>.18&&d>.24;
  const seg=(a)=>fine?Math.max(14,Math.ceil(a/.021)):Math.max(5,Math.min(32,Math.ceil(a/.046)));
  const g = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d));
  const pos = g.attributes.position;
  const rr = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  const ix = w / 2 - rr, iy = h / 2 - rr, iz = d / 2 - rr;
  const P = new THREE.Vector3(), C = new THREE.Vector3();
  const seed = w * 13.7 + d * 7.1 + h * 3.3;
  for (let i = 0; i < pos.count; i++) {
    P.fromBufferAttribute(pos, i);
    C.set(THREE.MathUtils.clamp(P.x, -ix, ix), THREE.MathUtils.clamp(P.y, -iy, iy), THREE.MathUtils.clamp(P.z, -iz, iz));
    const n = P.clone().sub(C);
    if (n.lengthSq() > 1e-10) P.copy(C).addScaledVector(n.normalize(), rr);
    const u = (2 * P.x) / w, v = (2 * P.z) / d, t = (2 * P.y) / h;
    const fill = Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v);
    if (P.y > 0) P.y += crown * fill;
    else P.y -= crown * 0.25 * fill;
    const side = Math.max(0, 1 - t * t);
    P.x += Math.sign(P.x) * puff * side * Math.abs(u) ** 3;
    P.z += Math.sign(P.z) * puff * side * Math.abs(v) ** 3;
    if(fine){
      if(w>1.4&&d>.7&&h<.24){
        const compression=Math.exp(-3.2*(u+.19)**2-3.1*(v-.2)**2);
        P.y-=.036*compression*Math.max(t,0);
        const fold=Math.sin(38*u+6*v+seed+Math.cos(5*u)*3);
        P.y+=.0045*fold*Math.pow(Math.abs(v),3)*Math.max(t,0);
        P.z+=.0052*Math.sin(u*11+seed)*Math.pow(Math.abs(v),2)*side;
      }
      if(upholstered){
        P.y-=.019*(1-v*v)*Math.max(t,0);
        P.x+=.006*Math.sin(v*9+t*2)*side;
      }
      const seam=Math.sin(P.x*62+seed+P.y*7)+.63*Math.cos(P.x*94-6*P.y);
      const gathers=(.0037*seam-.007*Math.exp(-32*(Math.abs(u)-.74)**2))*Math.abs(v)**2;
      P.z+=Math.sign(v)*gathers*Math.abs(t)**.67;
      P.y+=.004*Math.sin(10*u+seed)*Math.cos(6*v)+gathers*Math.abs(t)**2;
    }
    if (wrinkle > 0) {
      const a = Math.sin(P.x * 23 + seed) * Math.cos(P.z * 19 - seed * 0.7) + 0.6 * Math.sin((P.x + P.z) * 41 + seed * 1.3);
      P.y += wrinkle * a * (P.y > 0 ? 1 : 0.3);
      P.x += wrinkle * 0.5 * Math.sin(P.y * 37 + seed) * Math.sign(P.x) * Math.abs(u);
    }
    pos.setXYZ(i, P.x, P.y, P.z);
  }
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  const welded = mergeVertices(g, 1e-4);
  welded.computeVertexNormals();
  welded.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(welded.attributes.position.count * 2), 2));
  if(!fine)return metricUV(welded);
  // Unroll over the top and the rounded edge. Dominant-axis projection
  // would interpolate two unrelated coordinates across the shoulder.
  const {position,normal,uv}=welded.attributes;
  for(let i=0;i<position.count;i++){
    const y=position.getY(i);
    const wrap=(t,limit,n)=>{
      const x=Math.abs(t);
      const arc=rr*Math.atan2(Math.max(0,x-limit),Math.max(.0001,y-iy));
      return Math.sign(t)*(Math.min(x,limit)+arc+Math.abs(n)*Math.max(0,iy-y));
    };
    uv.setXY(i,wrap(position.getX(i),ix,normal.getX(i)),wrap(position.getZ(i),iz,normal.getZ(i)));
  }
  return welded;
}

// A tapered round member between two points, for joints that must actually meet.
export function rod(mat, a, b, ra, rb = ra, opts) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const m = mesh(new THREE.CylinderGeometry(rb, ra, len, 14), mat, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2, opts);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}

// A square-section member between two points: slim metal frames.
export function bar(mat, a, b, t = 0.016, opts) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const m = mesh(new THREE.BoxGeometry(t, len, t), mat, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2, opts);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}

// A curtain panel hanging from y = 0, its pivot at the end it gathers to. Pleats stay
// the same depth as it compresses, so it looks fuller as it opens.
export function drape(len, h, dir) {
  const g = new THREE.PlaneGeometry(len, h, Math.ceil(len / 0.029), 32);
  const {position:pos,uv}=g.attributes;
  for (let i=0;i<pos.count;i++) {
    const x=pos.getX(i)+len/2, t=1-uv.getY(i);
    const phase=x*19.7+t*t*(1.9*Math.sin(x*2.7)+1.2*Math.sin(x*1.6+t));
    pos.setXYZ(i, (x+.055*t*t*Math.sin(2.1*x))*dir,-t*h+.014*t**6*Math.sin(x*9),
      (.065+.024*t)*Math.sin(phase)+.014*Math.cos(2*phase)+.019*Math.sin(x*2.9+t*2));
    uv.setXY(i,x*.5,t*h);
  }
  g.computeVertexNormals();
  return g;
}

// A row of stitches along a straight seam.
export function stitches(group, a, b, mat, pitch = 0.016) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const n = Math.floor(A.distanceTo(B) / pitch);
  const dir = B.clone().sub(A).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
  for (let i = 0; i <= n; i++) {
    const m = mesh(new THREE.BoxGeometry(pitch * 0.62, 0.0022, 0.0022), mat, 0, 0, 0, { cast: false, receive: false });
    m.position.copy(A).addScaledVector(dir, i * pitch);
    m.quaternion.copy(q);
    group.add(m);
  }
}

// A reeded surface: half-round ribs side by side, facing +z, ribs running up y.
export function reeded(w, h, pitch = 0.03, depth = 0.008) {
  const ribs = Math.round(w / pitch);
  const g = new THREE.PlaneGeometry(w, h, ribs * 6, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t=(i%6)/6;
    pos.setZ(i, depth * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)));
  }
  g.computeVertexNormals();
  // the grain runs up the ribs, the same across each one
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getY(i));
  return g;
}

// A drum with flutes cut around it.
export function fluted(rTop, rBottom, h, flutes = 44, depth = 0.05) {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, flutes * 6, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), rad = Math.hypot(x, z);
    if (rad < 1e-4) continue;
    const a = Math.atan2(z, x);
    const k = 1 - depth * Math.abs(Math.cos((a * flutes) / 2));
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return metricUV(g);
}

export function tube(points, radius) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'catmullrom', 0.1);
  return new THREE.TubeGeometry(curve, Math.max(24, points.length * 14), radius, 10, false);
}

// A run of piping (a welted seam) along a path, in a contrasting leather or cord.
export function piping(points, mat, r = 0.0065) {
  return mesh(tube(points, r), mat, 0, 0, 0, { cast: false });
}

// Tapered turned leg, slightly splayed.
export function leg(mat, x, z, h, rTop, rBot, splay = 0.06) {
  const m = mesh(new THREE.CylinderGeometry(rTop, rBot, h, 18), mat, x, h / 2, z);
  m.rotation.z = -Math.sign(x) * splay;
  m.rotation.x = Math.sign(z) * splay;
  return m;
}

// The leather shell and wood backing share the original baked glTF UVs.
export function loungeChair() {
  const seat = new THREE.Group();
  seat.add(object('mid_century_lounge_chair',1.045,0,0,0,Math.PI));
  return seat;
}

function bowedPanel(w, h, t, bow) {
  const g = new THREE.BoxGeometry(w, h, t, 24, 6, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = (2 * pos.getX(i)) / w;
    pos.setZ(i, pos.getZ(i) + bow * (1 - u * u));
  }
  g.computeVertexNormals();
  return metricUV(g);
}

// Dining chair: modern, light and properly joined. Its back is at +z, so the sitter
// faces -z. Each rear leg is one straight line from floor to shoulder with the back
// bowed between them, front legs taper to the floor, and the seat is a stitched pad.
// 500 x 520, seat at 460.
function diningChair(M) {
  const g = new THREE.Group();
  const rearFoot = 0.255, shoulderY = 0.8, shoulderZ = 0.285, seatY = 0.42;
  const rake = Math.atan2(shoulderZ - 0.222, shoulderY - seatY);
  for (const sx of [-1, 1]) {
    const x = sx * 0.2;
    g.add(rod(M.walnut, [x, 0, -0.225], [x, seatY, -0.2], 0.0105, 0.0175)); // front leg
    g.add(rod(M.walnut, [x, 0, rearFoot], [x, seatY, 0.222], 0.0105, 0.0165)); // rear leg below the seat
    g.add(rod(M.walnut, [x, seatY, 0.222], [x, shoulderY, shoulderZ], 0.0165, 0.012)); // and above it
    g.add(rod(M.walnut, [x, 0.215, -0.212], [x, 0.215, 0.238], 0.0075)); // side stretcher
  }
  g.add(rod(M.walnut, [-0.2, 0.255, 0.234], [0.2, 0.255, 0.234], 0.0075)); // back stretcher
  // seat frame, flush with the legs
  for (const [a, b] of [[[-0.2, seatY, -0.2], [0.2, seatY, -0.2]], [[-0.2, seatY, 0.222], [0.2, seatY, 0.222]], [[-0.2, seatY, -0.2], [-0.2, seatY, 0.222]], [[0.2, seatY, -0.2], [0.2, seatY, 0.222]]])
    g.add(bar(M.walnut, a, b, 0.024));
  g.add(mesh(rbox(0.43, 0.012, 0.44, 0.004), M.walnut, 0, seatY + 0.015, 0.01));
  // the pad: crowned, with its front edge stitched
  g.add(mesh(cushion(0.45, 0.046, 0.455, 0.014, 0.02, { wrinkle: 0.0008 }), M.cognac, 0, seatY + 0.042, 0.008));
  stitches(g, [-0.19, seatY + 0.074, -0.203], [0.19, seatY + 0.074, -0.203], M.thread);
  // the back: a bowed walnut shell between the posts, lined in leather. It leans with
  // the posts and its tips land on them, so nothing floats and nothing pokes through.
  const backY = 0.715, backZ = 0.222 + Math.tan(rake) * (backY - seatY);
  const back = new THREE.Group();
  back.position.set(0, backY, backZ);
  back.rotation.x = rake;
  back.add(mesh(bowedPanel(0.43, 0.2, 0.012, 0.028), M.walnut, 0, 0, 0.0));
  back.add(mesh(bowedPanel(0.4, 0.17, 0.012, 0.028), M.cognac, 0, 0, -0.011));
  stitches(back, [-0.17, 0.07, 0.009], [0.17, 0.07, 0.009], M.thread);
  g.add(back);
  return g;
}

// Teak chaise: two side rails on square legs (wheels at the head), a run of
// 22 slats, a hinged slatted backrest, thick piped cushions and a rolled towel.
function lounger(M) {
  const g = new THREE.Group();
  const L = 1.98, W = 0.7;
  for (const sx of [-1, 1]) g.add(mesh(rbox(0.05, 0.085, L, 0.008), M.teak, sx * (W / 2 - 0.025), 0.27, 0));
  for (const z of [-0.18, L / 2 - 0.06]) g.add(mesh(rbox(W - 0.1, 0.06, 0.04, 0.006), M.teak, 0, 0.25, z));
  for (const [sx, z] of [[-1, L / 2 - 0.08], [1, L / 2 - 0.08], [-1, -L / 2 + 0.14], [1, -L / 2 + 0.14]])
    g.add(mesh(rbox(0.05, 0.27, 0.05, 0.006), M.teak, sx * (W / 2 - 0.025), 0.135, z));
  for (const sx of [-1, 1]) {
    const wheel = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 28), M.basalt, sx * (W / 2 + 0.01), 0.075, -L / 2 + 0.07);
    wheel.rotation.z = Math.PI / 2;
    g.add(wheel);
  }
  for (let i = 0; i < 22; i++) g.add(mesh(rbox(W - 0.08, 0.018, 0.058, 0.005), M.teak, 0, 0.32, -0.36 + i * 0.062));
  // backrest, hinged at z = -0.4 and raised 38 degrees
  const back = new THREE.Group();
  back.position.set(0, 0.32, -0.4);
  back.rotation.x = 0.66;
  for (const sx of [-1, 1]) back.add(mesh(rbox(0.04, 0.04, 0.6, 0.006), M.teak, sx * (W / 2 - 0.07), 0, -0.3));
  for (let i = 0; i < 9; i++) back.add(mesh(rbox(W - 0.16, 0.016, 0.052, 0.005), M.teak, 0, 0.02, -0.04 - i * 0.064));
  back.add(mesh(cushion(W - 0.12, 0.065, 0.6, 0.02, 0.03), M.outdoorFabric, 0, 0.06, -0.31));
  back.add(piping([[-(W - 0.12) / 2, 0.06, -0.01], [0, 0.062, -0.01], [(W - 0.12) / 2, 0.06, -0.01]], M.cord, 0.007));
  g.add(back);
  g.add(mesh(cushion(W - 0.12, 0.075, 1.36, 0.022, 0.03), M.outdoorFabric, 0, 0.368, 0.3));
  for (const sx of [-1, 1]) g.add(piping([[sx * (W - 0.12) / 2, 0.378, -0.37], [sx * (W - 0.12) / 2, 0.38, 0.3], [sx * (W - 0.12) / 2, 0.378, 0.97]], M.cord, 0.007));
  // rolled towel resting at the head of the seat
  const towel = mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.46, 32), M.towel, 0, 0.47, -0.3);
  towel.rotation.z = Math.PI / 2;
  g.add(towel);
  return g;
}

export function vase(M, mat, h, r) {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const rr = r * (0.55 + 0.6 * Math.sin(Math.PI * (0.15 + t * 0.75))) * (t > 0.92 ? 0.7 : 1);
    pts.push(new THREE.Vector2(Math.max(0.01, rr), t * h));
  }
  const geo = new THREE.LatheGeometry(pts, 40);
  return mesh(geo, mat, 0, 0, 0);
}

export function createInterior(M) {
  const root = new THREE.Group();
  root.name = 'interior';

  // floor and ceiling light lines
  // the oak floor stops at the opening for the inside stair (x -6.6…-0.66, z 7…8)
  root.add(mesh(boxG(19.9, 0.02, 10.9), M.floorOak, 1, FL + 0.01, 1.55, { cast: false }));
  root.add(mesh(boxG(2.35, 0.02, 1.002), M.floorOak, -7.775, FL + 0.01, 7.501, { cast: false }));
  root.add(mesh(boxG(11.61, 0.02, 1.002), M.floorOak, 5.145, FL + 0.01, 7.501, { cast: false }));
  const strips = [];
  for (const z of [0.4, 5.4]) {
    const s = mesh(boxG(17, 0.02, 0.05), M.lightStrip, 1.2, CEIL - 0.02, z, { cast: false, receive: false });
    strips.push(s);
    root.add(s);
  }

  // hearth: firebox on the east face of the chimney mass (x = -7.2)
  const fireX = -7.2, fireZ = 5.75;
  // firebox: blackened steel surround proud of the stone, a deep sooted box, a
  // bed of ceramic stones; the hearth bench is a single travertine block

  root.add(mesh(rbox(0.12, 0.78, 1.96, 0.01), M.steel, fireX + 0.0, FL + 0.84, fireZ, { cast: false }));
  root.add(mesh(boxG(0.02, 0.6, 1.72), M.soot, fireX + 0.075, FL + 0.84, fireZ, { cast: false }));
  root.add(mesh(boxG(0.3, 0.6, 0.02), M.soot, fireX + 0.0, FL + 0.84, fireZ - 0.86, { cast: false }));
  root.add(mesh(boxG(0.3, 0.6, 0.02), M.soot, fireX + 0.0, FL + 0.84, fireZ + 0.86, { cast: false }));
  root.add(mesh(rbox(.375,.065,1.78,.008),M.steel,fireX+.218,FL+.514,fireZ));
  for(const z of [-.868,.868])root.add(mesh(rbox(.335,.626,.022,.004),M.steel,fireX+.238,FL+.848,fireZ+z));
  root.add(mesh(rbox(.349,.042,1.775,.005),M.steel,fireX+.233,FL+1.153,fireZ));
  for(let i=0;i<11;i++){
    const layer=i<4?0:i<8?1:2;
    const r=layer===2?.036:.046;
    const len=layer===2?.398:.36+.067*Math.sin(i*2.7);
    const geo=new THREE.CylinderGeometry(r*.93,r*1.07,len,16,12);
    const p=geo.attributes.position;
    for(let j=0;j<p.count;j++){
      const a=p.getX(j),b=p.getY(j),c=p.getZ(j);
      const f=1+.14*Math.sin(a*80+b*27+i)+.09*Math.cos(c*142-b*32);
      p.setXYZ(j,a*f+.011*Math.sin(b*16+i),b+.009*Math.sin(a*73+c*80),c*f);
    }
    geo.computeVertexNormals();
    const log=mesh(geo,M.charred,fireX+.17+.104*(layer%2),FL+.59+.064*layer,fireZ+(layer===2?(i-9)*.458:(i%4-1.5)*.406));
    log.rotation.x=Math.PI/2+.189*Math.sin(i*2.86);
    log.rotation.y=.31*Math.cos(7*i);
    root.add(log);
  }
  for(let i=0;i<57;i++){
    const r=.012+.015*(.5+.5*Math.sin(i*35));
    const a=mesh(new THREE.DodecahedronGeometry(r),M.charred,fireX+.322+.031*Math.sin(i*27),FL+.55+r*.63,fireZ+.78*Math.sin(i*2.4));
    a.scale.y=.74;a.scale.z=1.38;
    root.add(a);
  }
  root.add(mesh(rbox(0.52, 0.38, 3.2, 0.015), M.wallTravertine, fireX + 0.26, FL + 0.19, fireZ));
  const fire=hearth(root,M,fireX,FL,fireZ)
  const flames=[fire.fire]

  const rug = mesh(rbox(5.2, 0.02, 4, 8e-3), M.wool, -3, 4.08, 2.3, { cast: false });
  root.add(rug);
  const seating = sofa(M);
  seating.position.set(-3, FL + 0.039, 4.1);
  root.add(seating);
  const lounge1 = loungeChair();
  lounge1.position.set(-4.95, 4.091, 1.4);
  lounge1.rotation.y = 0.68 * -Math.PI;
  root.add(lounge1);
  const lounge2 = loungeChair();
  lounge2.position.set(-1.05, 4.091, 1.4);
  lounge2.rotation.y = 0.68 * Math.PI;
  root.add(lounge2);
  const slab = new THREE.Shape();
  slab.moveTo(-0.87, 0);
  slab.bezierCurveTo(-0.83, -0.65, 0.96, -0.68, 0.884, -0.04);
  slab.bezierCurveTo(0.83, 0.56, 0.12, 0.58, -0.52, 0.38);
  slab.bezierCurveTo(-0.81, 0.285, -0.89, 0.16, -0.87, 0);
  const table = mesh(metricUV(new THREE.ExtrudeGeometry(slab, { depth: 0.077, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 5, curveSegments: 26 })), M.wallTravertine, -3, FL + 0.305, 2.4);
  table.rotation.x = -Math.PI / 2;
  root.add(table);
  for (const width of [-1, 1]) root.add(mesh(fluted(0.222, 0.222, 0.266, 60, 0.028), M.walnut, 0.435 * width - 3, FL + 0.172, 2.4));
  root.add(mesh(fluted(0.299, 0.248, 0.456, 62, 0.045), M.basalt, -1.75, 4.318, 2.95));
  root.add(mesh(new THREE.CylinderGeometry(0.321, 0.32, 0.021, 64), M.bronzeInterior, -1.75, 4.555, 2.95));
  root.add(object("ceramic_vase_04", 0.265, -1.752, 4.566, 2.96, 2.23));
  const tableHeight = 4.444;
  for (const [width, height, depth, offset, angle, coverMat] of [[0.42, 0.053, 0.28, 0, 0.09, M.basalt], [0.366, 0.042, 0.25, 0.053, -0.08, M.ceramic]]) {
    const part = new THREE.Group();
    part.position.set(-3.334, tableHeight + offset, 2.37);
    part.rotation.y = angle;
    for (const coverY of [2e-3, height - 2e-3]) part.add(mesh(rbox(width, 4e-3, depth, 1e-3), coverMat, 0, coverY, 0));
    part.add(mesh(boxG(width - 9e-3, height - 8e-3, depth - 6e-3), M.ceramic, 0, height / 2, 1e-3));
    part.add(mesh(rbox(width, height, 7e-3, 2e-3), coverMat, 0, height / 2, -depth / 2 + 3e-3));
    root.add(part);
  }
  const bowl = mesh(new THREE.LatheGeometry([[0, 0], [0.056, 0], [0.059, 4e-3], [0.065, 0.024], [0.118, 0.038], [0.163, 0.075], [0.17, 0.094], [0.168, 0.098], [0.16, 0.098], [0.146, 0.079], [0.122, 0.067], [0.084, 0.055], [0.045, 0.049], [0, 0.048]].map((point) => new THREE.Vector2(...point)), 80), M.ceramicDark, -2.62, tableHeight, 2.433);
  root.add(bowl);
  root.add(object("potted_plant_02", 0.5, -3.008, tableHeight, 2.636, 0.72));
  const cover = new THREE.Group();
  cover.position.set(-3.334, 4.5395, 2.37);
  cover.rotation.y = -0.08;
  cover.add(mesh(boxG(0.209, 1e-3, 0.126), M.ink, -0.052, 0, 0.011));
  cover.add(mesh(boxG(0.035, 1e-3, 0.127), M.pigment, 0.085, 0, 0.011));
  cover.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 1e-3, 54), M.ceramic, -0.061, 1e-3, 0.012));
  root.add(cover);
  root.add(mesh(rbox(4.6, 0.5, 0.48, 0.01), M.walnut, 3.5, FL + 0.31, 7.72));
  root.add(mesh(boxG(4.4, 0.06, 0.4), M.basalt, 3.5, 4.08, 7.74));
  const doors = mesh(reeded(4.5, 0.42, 0.026, 7e-3), M.walnut, 3.5, FL + 0.31, 7.474);
  doors.rotation.y = Math.PI;
  root.add(doors);
  for (let width = 1; width < 4; width++) root.add(mesh(boxG(4e-3, 0.44, 0.012), M.basalt, 3.5 - 2.3 + 1.15 * width, FL + 0.31, 7.468, { cast: false }));
  for (let width = 0; width < 4; width++) root.add(mesh(rbox(0.014, 0.14, 0.014, 3e-3), M.bronzeInterior, 3.5 - 2.3 + 0.575 + 1.15 * width + 0.48, FL + 0.31, 7.456, { cast: false }));
  relief(root, M, 3.5, FL + 1.93, 7.99, Math.PI, 2.38, 1.58, 1);
  for (const [width, height] of [[0.28, 1], [1.99, 0]]) relief(root, M, -8.993, 5.74, width, Math.PI / 2, 1.55, 1.91, height);
  relief(root, M, -3.04, 6.026, 7.988, Math.PI, 2.54, 1.43, 0);
  root.add(object("ceramic_vase_04", 0.413, 1.89, FL + 0.56, 7.712, 0.38));
  root.add(object("potted_plant_02", 0.58, 5.08, FL + 0.56, 7.695));
  root.add(object("wooden_bowl_01", 0.155, 6.42, 4.82, 3.015, -0.21, -1, M.ceramic));
  root.add(object("ceramic_vase_04", 0.334, 6.938, 4.82, 3.118, 1.2));
  root.add(mesh(rbox(3.2, 0.05, 1.1, 0.018), M.walnut, 6.5, 4.795, 3));
  root.add(mesh(rbox(3, 0.03, 0.94, 0.01), M.walnut, 6.5, 4.758, 3));
  for (const x of [5.45, 7.55]){
    root.add(mesh(rbox(.08,.663,.78,.012),M.walnut,x,4.413,3));
    root.add(mesh(rbox(.124,.014,.84,.003),M.bronzeInterior,x,4.077,3,{cast:false}));
  }
  root.add(mesh(rbox(2.1, 0.09, 0.05, 0.01), M.walnut, 6.5, FL + 0.6, 3));
  const chairs = [[5.4, 2.14, Math.PI], [6.5, 2.14, Math.PI], [7.6, 2.14, Math.PI], [5.4, 3.86, 0], [6.5, 3.86, 0], [7.6, 3.86, 0], [4.62, 3, -Math.PI / 2], [8.38, 3, Math.PI / 2]];
  for (const [x, z, angle] of chairs) {
    const part = diningChair(M);
    part.position.set(x, FL, z);
    part.rotation.y = angle;
    root.add(part);
  }
  const pendant = mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.32, 64, 1, true), M.pendantShade, 6.5, 6.1, 3, { cast: false });
  for(const yy of [5.942,6.258]) {
    const ring=mesh(new THREE.TorusGeometry(.8,.0045,6,80),M.bronzeInterior,6.5,yy,3,{cast:false});
    ring.rotation.x=Math.PI/2;
    root.add(ring);
  }
  root.add(pendant);
  // A diffuser, central stem and ceiling canopy physically support the shade.
  root.add(mesh(new THREE.CylinderGeometry(.799,.799,.009,80),M.diffuser,6.5,5.963,3,{cast:false}));
  root.add(mesh(new THREE.CylinderGeometry(.005,.005,1.51,12),M.bronzeInterior,6.5,6.724,3,{cast:false}));
  root.add(mesh(new THREE.CylinderGeometry(.073,.073,.03,32),M.bronzeInterior,6.5,CEIL-.015,3,{cast:false}));
  for(let i=0;i<3;i++){
    const a=2*Math.PI*i/3;
    root.add(rod(M.bronzeInterior,[6.5,6.26,3],[6.5+.8*Math.cos(a),6.258,3+.8*Math.sin(a)],.003,.003,{cast:false}));
  }

  const pendantLight = new THREE.PointLight(0xffc68a, 0, 8, 2);
  pendantLight.position.set(6.5, FL + 1.9, 3.0);
  root.add(pendantLight);
  // recessed downlights: a wide spot washes the living group from the soffit,
  // the fittings themselves are small glowing apertures, not a hot spot
  const livingLight = new THREE.SpotLight(0xffd6a8, 0, 0, 0.95, 1.0, 2);
  livingLight.position.set(-3, CEIL - 0.04, 2.5);
  livingLight.target.position.set(-3, FL, 2.4);
  root.add(livingLight, livingLight.target);
  for (const [x, z] of [[-4.6, 1.2], [-1.4, 1.2], [-4.6, 3.8], [-1.4, 3.8], [5.0, 5.6], [8.0, 5.6], [-1.4, 6.6], [2.6, 6.6]]) {
    root.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 24), M.lightStrip, x, CEIL - 0.004, z, { cast: false, receive: false }));
    root.add(mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.006, 32), M.bronzeInterior, x, CEIL - 0.002, z, { cast: false, receive: false }));
  }

  // potted olive inside the glass corner and a tall plant by the west glazing
  root.add(object('potted_plant_01',1.95,9.5,FL+.02,-2.7));
  root.add(object('potted_plant_01',1.62,-8.13,FL+.02,-2.62,1.84));
  root.add(object('potted_plant_02',.846,-7.77,FL+.02,-1.91,.54));

  // sheer curtains along the sea glazing, on a bronze track: two panels that draw in
  // from the ends and meet at the door, gathering into pleats as they open
  const drapes = [];
  root.add(mesh(rbox(19.8, 0.024, 0.04, 0.006), M.bronzeInterior, 1, CEIL - 0.03, -3.78, { cast: false }));
  for (const [pivot, len, dir] of [[-8.85, 11.1, 1], [10.85, 8.6, -1]]) {
    const panel = mesh(drape(len, 3.36, dir), M.linen, pivot, CEIL - 0.04, -3.78, { cast: false, receive: true });
    drapes.push(panel);
    root.add(panel);
  }

  // terrace: a travertine drum between the loungers, with a ceramic bowl
  root.add(mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.42, 48), M.travertine, -5.1, FL + 0.21, -6.6));
  const tb = vase(M, M.ceramicDark, 0.08, 0.12);
  tb.position.set(-5.1, FL + 0.42, -6.6);
  root.add(tb);

  // terrace loungers facing the sea
  for (const x of [-6.2, -4.0]) {
    const l = lounger(M);
    l.position.set(x, FL, -6.1);
    l.rotation.y = Math.PI;
    root.add(l);
  }

  buildKitchen(root, M);
  const lower = buildLowerLevel(root, M);

  // furniture is static: collapse ~120 parts into one draw per material
  drapes.push(...lower.drapes);
  mergeStatic(root, [...flames, ...drapes, lower.mirror, ...lower.suites]);

  const outdoorOlivePos = new THREE.Vector3(9.5, FL + 0.6, -2.7);

  function update(env, time) {
    fire.update(time,env.fire);
    const lux = env.interior;
    livingLight.intensity = lux * 3.4;
    pendantLight.intensity = lux * 4.7;
    M.lightStrip.emissiveIntensity = lux * 3.2;
    M.pendantShade.emissiveIntensity = lux * 1.1;
    M.diffuser.emissiveIntensity = lux * 3.2;
    // gathered at the ends when open, drawn across when closed
    drapes.forEach((d) => { d.scale.x = 0.127 + 0.873 * env.veil; });
  }

  return { root, update, outdoorOlivePos, flames, lower };
}
