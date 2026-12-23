import * as THREE from 'three';
import { mergeStatic } from '../core/merge.js';
import { object } from './library.js';
import { relief } from './relief.js';
import { dressBed, amenities } from './textiles.js';
import { auraPatch,metricUV } from './materials.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mesh, boxG, rbox, cushion, tube, leg, loungeChair, vase, rod, bar, stitches, reeded, drape } from './interior.js';
import { FL } from './house.js';
import { LOWER_ROOMS, LOWER, INSIDE_STAIR } from './walkPlan.js';

// The rooms that make it a house to live in: the kitchen on the upper level, and
// below it, inside the stone plinth, four bedrooms along the sea with their
// bathrooms behind them and a gallery against the hill. The layout itself is in
// walkPlan.js, so the walls here and the walls you walk into cannot disagree.

const quiet = { cast: false };

// A box whose wood grain runs up it rather than across: door jambs stand on end.
const uprightG = (w, h, d) => {
  const g = boxG(w, h, d);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  return g;
};

function stool(M) {
  const g = new THREE.Group();
  for (const [x, z] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) g.add(leg(M.walnut, x, z, 0.64, 0.013, 0.01, 0.05));
  for (const [w, d, x, z] of [[0.3, 0.012, 0, -0.14], [0.3, 0.012, 0, 0.14], [0.012, 0.3, -0.14, 0], [0.012, 0.3, 0.14, 0]])
    g.add(mesh(rbox(w, 0.012, d, 0.003), M.bronzeInterior, x, 0.24, z, quiet));
  g.add(mesh(cushion(0.38, 0.05, 0.36, 0.012, 0.02), M.cognac, 0, 0.665, 0));
  return g;
}

function pendant(M, x, y, z) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.2, 32, 1, true), M.pendantShade, x, y, z, quiet));
  g.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, FL + 3.45 - y, 6), M.bronzeInterior, x, (y + FL + 3.45) / 2, z, quiet));
  g.add(mesh(new THREE.CylinderGeometry(.049,.049,.022,32),M.bronzeInterior,x,FL+3.439,z,quiet));
  g.add(mesh(new THREE.CylinderGeometry(.127,.127,.006,32),M.diffuser,x,y-.078,z,quiet));
  g.add(mesh(new THREE.CylinderGeometry(.11,.11,.004,32),M.bronzeInterior,x,y+.099,z,quiet));
  return g;
}

export function buildKitchen(root, M) {
  const y = FL;
  // ---- the wall: a walnut bank with two tall columns and a stone-lined niche
  const backZ = 7.675, depth = 0.65;
  const fronts = (x0, x1, y0, y1, count) => {
    const w=(x1-x0)/count;
    const h=y1-y0;
    const bottom=y0<.1;
    const mid=y+y0+h/2;
    const faceZ=backZ-depth/2;
    // Carcass, recessed plinth and individually eased doors. Leave a
    // true 3.5 mm reveal so the edge catches highlights when walked past.
    root.add(mesh(rbox(x1-x0-.006,h-(bottom?.074:.009),depth-.029,.004),M.walnut,(x0+x1)/2,mid+(bottom?.037:0),backZ+.0145));
    if(bottom)root.add(mesh(boxG(x1-x0-.084,.074,depth-.115),M.basalt,(x0+x1)/2,y+y0+.037,backZ+.055));
    for(let i=0;i<count;i++){
      const x=x0+w*(i+.5);
      const offset=bottom?.075:.004;
      root.add(mesh(rbox(w-.0035,h-offset-.003,.027,.0023),M.walnut,x,mid+offset/2,faceZ+.0135));
      if(i)root.add(mesh(boxG(.008,h-offset,.006),M.basalt,x-w/2,mid+offset/2,faceZ+.026,quiet));
    }
  };
  fronts(6.6, 8.0, 0.02, 3.0, 2); // tall columns, one holding the oven
  fronts(8.0, 11.0, 0.02, 0.88, 4); // base units
  fronts(8.0, 11.0, 1.62, 3.0, 4); // wall units to the ceiling line
  // bronze pulls
  for (let i = 0; i < 4; i++) root.add(mesh(rbox(0.3, 0.014, 0.018, 0.004), M.bronzeInterior, 8.375 + i * 0.75, y + 0.8, backZ - depth / 2 - 0.012, quiet));
  for (const x of [6.95, 7.65]) root.add(mesh(rbox(0.014, 0.6, 0.018, 0.004), M.bronzeInterior, x + (x < 7.3 ? 0.28 : -0.28), y + 1.1, backZ - depth / 2 - 0.012, quiet));
  // oven: blackened steel and glass, set into the second column
  root.add(mesh(rbox(0.6, 0.6, 0.012, 0.004), M.steel, 7.65, y + 1.42, backZ - depth / 2 - 0.004, quiet));
  root.add(mesh(boxG(0.5, 0.36, 0.006), M.ovenGlass, 7.65, y + 1.38, backZ - depth / 2 - 0.012, quiet));
  root.add(mesh(rbox(0.5, 0.012, 0.02, 0.004), M.bronzeInterior, 7.65, y + 1.62, backZ - depth / 2 - 0.02, quiet));
  // worktop and splashback in one run of travertine, lit from under the wall units
  root.add(mesh(rbox(3.0, 0.04, 0.67, 0.006), M.counter, 9.5, y + 0.9, backZ - 0.01));
  root.add(mesh(boxG(3.0, 0.7, 0.02), M.counter, 9.5, y + 1.27, 7.98, quiet));
  root.add(mesh(boxG(2.9, 0.012, 0.02), M.lightStrip, 9.5, y + 1.612, 7.62, { cast: false, receive: false }));
  // induction hob
  root.add(mesh(rbox(0.72, 0.006, 0.48, 0.002), M.ovenGlass, 9.5, y + 0.922, backZ - 0.03, quiet));
  // on the worktop: oil and salt, a board, a stack of bowls
  root.add(mesh(rbox(0.42, 0.024, 0.28, 0.006), M.oak, 10.45, y + 0.932, 7.72, quiet));
  const jar = vase(M, M.ceramicDark, 0.2, 0.05); jar.position.set(8.5, y + 0.92, 7.78); root.add(jar);
  const jar2 = vase(M, M.ceramic, 0.14, 0.06); jar2.position.set(8.72, y + 0.92, 7.8); root.add(jar2);

  // ---- the island: a travertine waterfall around a walnut core
  const ix = 8.7, iz = 6.15, iw = 3.0, id = 0.9, top = 0.92;
  root.add(mesh(rbox(iw-.29,.054,id-.238,.004),M.basalt,ix,y+.046,iz));
  root.add(mesh(rbox(iw-.2,.68,id-.14,.008),M.walnut,ix,y+.41,iz));
  root.add(mesh(rbox(iw-.2,.16,.297,.004),M.walnut,ix,y+.82,iz-.228));
  for(const [w,x] of [[1.63,-.585],[.534,1.133]]) root.add(mesh(boxG(w,.16,.46),M.walnut,ix+x,y+.82,iz+.15));
  const sinkX=ix+.55,sinkZ=iz+.12;
  const slab=new THREE.Shape();
  slab.moveTo(-1.5,-.45);slab.lineTo(1.5,-.45);slab.lineTo(1.5,.45);slab.lineTo(-1.5,.45);slab.closePath();
  const hole=new THREE.Path();
  hole.moveTo(.24,-.31);hole.lineTo(.24,.07);hole.lineTo(.86,.07);hole.lineTo(.86,-.31);hole.closePath();
  slab.holes.push(hole);
  const slabGeo=new THREE.ExtrudeGeometry(slab,{depth:.044,bevelSegments:3,bevelSize:.003,bevelThickness:.003,curveSegments:2});
  slabGeo.rotateX(-Math.PI/2);
  root.add(mesh(metricUV(slabGeo),M.counter,ix,y+top-.022,iz));
  for (const sx of [-1, 1]) root.add(mesh(rbox(0.05, top, id, 0.008), M.counter, ix + (sx * (iw - 0.05)) / 2, y + top / 2, iz));
  // sink and arched bronze tap, on the side that faces the wall
  root.add(mesh(rbox(.62,.012,.38,.005),M.steel,sinkX,y+.751,sinkZ,quiet));
  for(const s of [-1,1]){
    root.add(mesh(boxG(.62,.182,.009),M.steel,sinkX,y+.84,sinkZ+s*.188,quiet));
    root.add(mesh(boxG(.009,.182,.38),M.steel,sinkX+s*.307,y+.84,sinkZ,quiet));
  }
  root.add(mesh(new THREE.CylinderGeometry(.036,.036,.004,36),M.soot,sinkX,y+.76,sinkZ,quiet));
  root.add(mesh(tube([[0, 0, 0], [0, 0.22, 0], [0.02, 0.33, 0.04], [0.07, 0.36, 0.13], [0.1, 0.3, 0.18]], 0.009), M.bronzeInterior, ix + 0.55, y + top + 0.025, iz - 0.2, quiet));
  const tapY=y+top+.025;
  root.add(mesh(new THREE.CylinderGeometry(.02,.024,.012,32),M.bronzeInterior,ix+.55,tapY+.005,iz-.2,quiet));
  root.add(mesh(new THREE.CylinderGeometry(.016,.017,.089,32),M.bronzeInterior,ix+.55,tapY+.048,iz-.2,quiet));
  root.add(rod(M.bronzeInterior,[ix+.55,tapY+.06,iz-.2],[ix+.582,tapY+.06,iz-.2],.013,.013,quiet));
  root.add(rod(M.bronzeInterior,[ix+.582,tapY+.06,iz-.2],[ix+.582,tapY+.125,iz-.214],.004,.003,quiet));
  const counter = tapY;
  root.add(object('wooden_bowl_01', .102, ix - .75, counter, iz, .3,-1,M.ceramicDark));
  for (const [dx,dz,dy,angle] of [[-.058,.022,.023,.8],[.052,-.015,.026,-.6],[-.008,-.064,.04,1],[.008,.038,.084,2]])
    root.add(object('lemon',.09,ix-.75+dx,counter+dy,iz+dz,angle));
  root.add(object('ceramic_vase_04',.266,10.48,y+.944,7.73,-.6));
  root.add(object('potted_plant_02',.36,8.225,y+.92,7.65));
  for(let i=0;i<4;i++){
    const dial=mesh(new THREE.CylinderGeometry(.019,.019,.016,24),M.bronzeInterior,7.47+i*.12,y+1.655,7.328,quiet);
    dial.rotation.x=Math.PI/2;root.add(dial);
  }
  // stools along the side that faces the room
  for (const x of [7.9, 8.7, 9.5]) {
    const s = stool(M);
    s.position.set(x, y, 5.42);
    root.add(s);
  }
  root.add(pendant(M, 8.0, y + 1.85, iz), pendant(M, 9.4, y + 1.85, iz));
}

// ---------------------------------------------------------------- lower level
function wall(root, M, mat, x0, z0, x1, z1, y0 = 0, y1 = LOWER.ceiling) {
  root.add(mesh(boxG(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
}

// A modern bedroom: one wall of reeded walnut, a bed that floats on a line of light,
// pendants instead of table lamps, and a linen window seat under the long view.
function bedroom(root, M, r, drapes) {
  const c = r.bedAt, z = 3.22, C = LOWER.ceiling, wallZ = LOWER.wallA[0];
  const x0 = r.pass[1], x1 = r.x1 - (r.n < 4 ? 0.08 : 0.02), wide = x1 - x0;

  // the wall behind the bed, floor to ceiling
  const reeds = mesh(reeded(wide, C, 0.042, 0.011), M.walnut, (x0 + x1) / 2, C / 2, wallZ - 0.012, quiet);
  reeds.rotation.y = Math.PI;
  root.add(reeds);
  root.add(mesh(boxG(wide, C, 0.01), M.basalt, (x0 + x1) / 2, C / 2, wallZ - 0.006, quiet));
  // light washing down the reeds from a slot in the ceiling
  root.add(mesh(boxG(wide - 0.1, 0.012, 0.03), M.roomGlow, (x0 + x1) / 2, C - 0.028, wallZ - 0.09, { cast: false, receive: false }));

  // headboard: three horizontal channels of boucle, wider than the bed
  for (let i = 0; i < 3; i++) {
    const strip = mesh(cushion(3.5, .127, .299, .021, .062, { wrinkle: .0024 }), M.boucleDark, c, 0.69 + i * 0.3, 4.37, quiet);
    strip.rotation.x = -Math.PI / 2;
    root.add(strip);
  }

  // the bed floats: a walnut platform on a dark recess, with light under its edge
  root.add(mesh(rbox(1.7, 0.1, 1.86, 0.006), M.soot, c, 0.075, z - 0.02, quiet));
  root.add(mesh(rbox(2.16, 0.13, 2.28, 0.012), M.walnut, c, 0.19, z, quiet));
  for (const [w, d, dx, dz] of [[1.8, 0.02, 0, -0.96], [0.02, 1.9, -0.88, -0.02], [0.02, 1.9, 0.88, -0.02]])
    root.add(mesh(boxG(w, 0.012, d), M.roomGlow, c + dx, 0.042, z + dz, { cast: false, receive: false }));
  root.add(mesh(cushion(1.96, 0.24, 2.1, 0.012, 0.05, { wrinkle: 0.001 }), M.linenSheet, c, 0.38, z, quiet));
  dressBed(root, M, c, r.n);

  for (const sx of [-1, 1]) {
    const n = c + sx * 1.36;
    // a walnut shelf hung off the wall, with a drawer and a bronze edge
    root.add(mesh(rbox(0.56, 0.11, 0.38, 0.006), M.walnut, n, 0.46, 4.27, quiet));
    root.add(mesh(rbox(0.58, 0.016, 0.4, 0.004), M.bronzeInterior, n, 0.523, 4.27, quiet));
    root.add(mesh(rbox(0.2, 0.024, 0.14, 0.004), M.linenClay, n - 0.06, 0.543, 4.25, quiet));
    root.add(mesh(rbox(0.18, 0.018, 0.13, 0.004), M.linenCharcoal, n - 0.06, 0.564, 4.25, quiet));
    // a glass globe on a bronze stem, dropped from the ceiling
    root.add(rod(M.bronzeInterior, [n, C, 4.08], [n, 1.44, 4.08], 0.004, 0.004, quiet));
    root.add(mesh(new THREE.SphereGeometry(0.095, 32, 24), M.roomShade, n, 1.35, 4.08, { cast: false, receive: false }));
    root.add(mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.03, 16), M.bronzeInterior, n, 1.45, 4.08, quiet));
  }

  // rug, and a long bench with a stitched channelled top on a bronze frame
  root.add(mesh(rbox(3.8, 0.02, 3.2, 0.008), M.wool, c, 0.03, 2.05, quiet));
  const bx = c, bz = 1.62;
  for (let i = 0; i < 6; i++) root.add(mesh(cushion(0.262, 0.085, 0.44, 0.014, 0.03, { wrinkle: 0.001, puff: 0.001 }), M.cognac, bx - 0.655 + i * 0.262, 0.43, bz, quiet));
  stitches(root, [bx - 0.75, 0.466, bz - 0.2], [bx + 0.75, 0.466, bz - 0.2], M.thread);
  for (const sx of [-1, 1]) {
    root.add(bar(M.bronzeInterior, [bx + sx * 0.72, 0.03, bz - 0.19], [bx + sx * 0.72, 0.385, bz - 0.19], 0.014, quiet));
    root.add(bar(M.bronzeInterior, [bx + sx * 0.72, 0.03, bz + 0.19], [bx + sx * 0.72, 0.385, bz + 0.19], 0.014, quiet));
    root.add(bar(M.bronzeInterior, [bx + sx * 0.72, 0.385, bz - 0.2], [bx + sx * 0.72, 0.385, bz + 0.2], 0.014, quiet));
  }
  root.add(bar(M.bronzeInterior, [bx - 0.73, 0.385, bz], [bx + 0.73, 0.385, bz], 0.014, quiet));

  // ---- the sea wall: plaster around the window, a stone sill, a linen window seat
  const sill0 = 1.375, head = 2.725, zS = -1.69;
  root.add(mesh(boxG(r.x1 - r.x0 - 0.02, sill0, 0.012), M.plaster, (r.x0 + r.x1) / 2, sill0 / 2, zS, quiet));
  root.add(mesh(boxG(r.x1 - r.x0 - 0.02, C - head, 0.012), M.plaster, (r.x0 + r.x1) / 2, (C + head) / 2, zS, quiet));
  const b0 = Math.max(r.x0, -7.5), b1 = Math.min(r.x1, 12.5);
  if (b0 > r.x0) root.add(mesh(boxG(b0 - r.x0, head - sill0, 0.012), M.plaster, (r.x0 + b0) / 2, (head + sill0) / 2, zS, quiet));
  if (b1 < r.x1) root.add(mesh(boxG(r.x1 - b1, head - sill0, 0.012), M.plaster, (b1 + r.x1) / 2, (head + sill0) / 2, zS, quiet));
  root.add(mesh(rbox(b1 - b0, 0.03, 0.2, 0.006), M.travertine, (b0 + b1) / 2, sill0 + 0.005, -1.62, quiet));
  root.add(mesh(boxG(r.x1 - r.x0 - 0.1, 0.012, 0.03), M.roomGlow, (r.x0 + r.x1) / 2, C - 0.028, -1.6, { cast: false, receive: false }));

  // sheers on a slim track, falling from the ceiling to just below the sill
  root.add(mesh(rbox(b1 - b0 + 0.2, 0.018, 0.03, 0.004), M.bronzeInterior, (b0 + b1) / 2, C - 0.02, -1.5, quiet));
  const half = (b1 - b0) / 2;
  for (const [pivot, dir] of [[b0, 1], [b1, -1]]) {
    const panel = mesh(drape(half, C - 1.3, dir), M.linen, pivot, C - 0.03, -1.5, { cast: false, receive: true });
    drapes.push(panel);
    root.add(panel);
  }

  const s0 = r.x0 + 1.85, s1 = r.x1 - 0.1, sc = (s0 + s1) / 2;
  root.add(mesh(rbox(s1 - s0, 0.36, 0.52, 0.008), M.walnut, sc, 0.22, -1.43, quiet));
  root.add(mesh(boxG(s1 - s0 - 0.04, 0.012, 0.015), M.roomGlow, sc, 0.044, -1.165, { cast: false, receive: false }));
  root.add(mesh(cushion(s1 - s0, 0.1, 0.54, 0.018, 0.035, { wrinkle: 0.0018 }), M.linenClay, sc, 0.45, -1.42, quiet));
  for(const [x,mat,part,angle] of [[s1-.43,M.linenSheet,1,.04],[s1-.85,M.linenCharcoal,0,.51]]){
    root.add(object('throw_pillows_01',.445,x,.488,-1.47,angle,part,mat));
  }

  // ---- the reading corner: lounge chair, a round table, a slim standing lamp
  const chair = object('modern_arm_chair_01',.86);
  chair.position.set(r.chairAt, 0.02, -0.45);
  chair.rotation.y = 0.72;
  chair.traverse((o) => { o.castShadow = false; });
  root.add(chair);
  const tx = r.chairAt + 0.02, tz = 0.5;
  root.add(mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.018, 48), M.travertine, tx, 0.47, tz, quiet));
  root.add(rod(M.bronzeInterior, [tx, 0.03, tz], [tx, 0.46, tz], 0.008, 0.008, quiet));
  root.add(mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.012, 32), M.bronzeInterior, tx, 0.034, tz, quiet));
  const lx = r.x0 + 0.34, lz = -1.3;
  root.add(rod(M.bronzeInterior, [lx, 0.03, lz], [lx, 1.56, lz], 0.006, 0.006, quiet));
  root.add(mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.012, 32), M.bronzeInterior, lx, 0.034, lz, quiet));
  root.add(mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.2, 40, 1, true), M.roomShade, lx, 1.62, lz, { cast: false, receive: false }));

  // ---- a large canvas on the side wall, slim-framed
  const cz = 1.3, side = r.x1 - (r.n < 4 ? 0.085 : 0.03);
  relief(root,M,side-.014,1.62,cz,-Math.PI/2,1.67,1.377,r.n+1);

  // recessed downlights
  for (const [ldx, ldz] of [[-1.2, 0.8], [1.2, 0.8]]) {
    root.add(mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.006, 24), M.roomGlow, c + ldx, C - 0.026, ldz, { cast: false, receive: false }));
    root.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.004, 32), M.bronzeInterior, c + ldx, C - 0.024, ldz, quiet));
  }
}

// A modern bathroom: quiet honed slabs on the walls and a dark stone floor, a glowing
// panel of backlit stone behind the tub, a floating reeded vanity and a round mirror.
function bathroom(root, M, r) {
  const [a, b] = r.bath;
  const z0 = LOWER.wallA[1], z1 = LOWER.wallB[0], C = LOWER.ceiling;
  const cx = (a + b) / 2, cz = (z0 + z1) / 2;
  const [d0, d1] = LOWER.bathDoor;
  root.add(mesh(boxG(b - a, 0.012, z1 - z0), M.slabDark, cx, 0.036, cz, quiet));
  root.add(mesh(boxG(b - a, C, 0.012), M.slab, cx, C / 2, z0 + 0.007, quiet));
  root.add(mesh(boxG(b - a, C, 0.012), M.slab, cx, C / 2, z1 - 0.007, quiet));
  root.add(mesh(boxG(0.012, C, z1 - z0), M.slab, b - 0.06, C / 2, cz, quiet));
  root.add(mesh(boxG(0.012, C, d0 - z0), M.slab, a + 0.007, C / 2, (z0 + d0) / 2, quiet));
  root.add(mesh(boxG(0.012, C, z1 - d1), M.slab, a + 0.007, C / 2, (d1 + z1) / 2, quiet));
  root.add(mesh(boxG(0.012, C - LOWER.doorHead, d1 - d0), M.slab, a + 0.007, (C + LOWER.doorHead) / 2, (d0 + d1) / 2, quiet));
  // ceiling slot of light around the room
  root.add(mesh(boxG(b - a - 0.2, 0.01, 0.024), M.roomGlow, cx, C - 0.028, z0 + 0.07, { cast: false, receive: false }));
  root.add(mesh(boxG(b - a - 0.2, 0.01, 0.024), M.roomGlow, cx, C - 0.028, z1 - 0.07, { cast: false, receive: false }));

  // the backlit stone: one panel, bronze-edged, glowing behind the tub
  const px = a + 2;
  root.add(mesh(boxG(2.3, 1.72, 0.016), M.backlit, px, 1.3, z0 + 0.02, { cast: false, receive: false }));
  for (const [w, h, dx, dy] of [[2.34, 0.018, 0, 0.87], [2.34, 0.018, 0, -0.87], [0.018, 1.76, 1.16, 0], [0.018, 1.76, -1.16, 0]])
    root.add(mesh(boxG(w, h, 0.03), M.bronzeInterior, px + dx, 1.3 + dy, z0 + 0.024, quiet));

  // a slim oval tub with a thin rim, and a bronze filler rising from the floor
  const profile = [[0, 0.045], [0.3, 0.045], [0.355, 0.1], [0.395, 0.34], [0.408, 0.585], [0.4, 0.598], [0.385, 0.59], [0.365, 0.34], [0.31, 0.15], [0.24, 0.11], [0, 0.1]].map(([x, y]) => new THREE.Vector2(x, y));
  const tub = mesh(new THREE.LatheGeometry(profile, 64), M.solid, a + 2, 0, 5.2, quiet);
  tub.scale.set(2.2, 1, 1);
  root.add(tub);
  const fx = a + 3.02;
  root.add(mesh(tube([[0, 0, 0], [0, 0.82, 0], [-0.02, 0.92, 0], [-0.1, 0.97, 0], [-0.22, 0.95, 0], [-0.26, 0.88, 0]], 0.0105), M.bronzeInterior, fx, 0.036, 5.2, quiet));
  root.add(mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.012, 24), M.bronzeInterior, fx, 0.048, 5.2, quiet));
  // folded towels on a small walnut stool
  const sx0 = a + 0.5, sz0 = 5;
  root.add(mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.38, 40), M.walnut, sx0, 0.23, sz0, quiet));
  for (let i = 0; i < 3; i++) root.add(mesh(cushion(0.34 - i * 0.012, 0.045, 0.26 - i * 0.008, 0.01, 0.02, { wrinkle: 0.0012 }), M.towel, sx0, 0.445 + i * 0.05, sz0, quiet));

  // floating vanity: reeded walnut, a stone top, a thin basin, a wall-set tap
  const vx = a + 2, vz = z1 - 0.26;
  root.add(mesh(rbox(1.7, 0.3, 0.48, 0.006), M.walnut, vx, 0.64, vz, quiet));
  const fr = mesh(reeded(1.68, 0.29, 0.026, 0.007), M.walnut, vx, 0.64, vz - 0.242, quiet);
  fr.rotation.y = Math.PI;
  root.add(fr);
  root.add(mesh(rbox(1.76, 0.035, 0.52, 0.006), M.slab, vx, 0.81, vz, quiet));
  root.add(mesh(boxG(1.6, 0.01, 0.015), M.roomGlow, vx, 0.48, vz - 0.14, { cast: false, receive: false }));
  const basinProfile = [[0, 0.82], [0.13, 0.82], [0.18, 0.86], [0.21, 0.925], [0.205, 0.93], [0.19, 0.925], [0.16, 0.87], [0.1, 0.845], [0, 0.84]].map(([x, y]) => new THREE.Vector2(x, y));
  root.add(mesh(new THREE.LatheGeometry(basinProfile, 48), M.slabDark, vx, 0, vz + 0.02, quiet));
  root.add(mesh(tube([[0,.01,.0],[0,.01,-.181],[0,.002,-.23],[0,-.045,-.236]],.013),M.bronzeInterior,vx,1.059,z1-.012,quiet));
  for (const dx of [-.145,0,.145]){
    root.add(rod(M.bronzeInterior,[vx+dx,1.069,z1-.01],[vx+dx,1.069,z1-.024],.033,.033,quiet));
    if(dx){
      root.add(rod(M.bronzeInterior,[vx+dx,1.069,z1-.024],[vx+dx,1.069,z1-.072],.019,.02,quiet));
      root.add(rod(M.bronzeInterior,[vx+dx,1.07,z1-.061],[vx+dx,1.119,z1-.061],.004,.004,quiet));
    }
  }
  root.add(mesh(new THREE.CylinderGeometry(.025,.025,.006,32),M.bronzeInterior,vx,.845,vz+.02,quiet));
  // round mirror with a halo of light behind it (the true reflection is in buildLowerLevel)
  const disc = mesh(new THREE.CircleGeometry(0.5, 64), M.mirror, vx, 1.68, z1 - 0.024, { cast: false, receive: false });
  disc.rotation.y = Math.PI;
  root.add(disc);
  root.add(mesh(new THREE.TorusGeometry(0.512, 0.009, 10, 80), M.roomGlow, vx, 1.68, z1 - 0.022, { cast: false, receive: false }));

  // wall-hung WC against a stone panel, with a bronze flush plate
  const tx = a + 0.46;
  root.add(mesh(rbox(0.46, 1.1, 0.14, 0.006), M.slab, tx, 0.55, z1 - 0.085, quiet));
  root.add(mesh(rbox(0.18, 0.1, 0.008, 0.002), M.bronzeInterior, tx, 0.98, z1 - 0.158, quiet));
  root.add(mesh(cushion(0.35, 0.26, 0.5, 0.008, 0.11, { wrinkle: 0, puff: 0.012 }), M.solid, tx, 0.36, z1 - 0.39, quiet));
  root.add(mesh(cushion(0.355, 0.024, 0.46, 0.003, 0.011, { wrinkle: 0 }), M.solid, tx, 0.505, z1 - 0.37, quiet));

  // walk-in shower: a bronze-framed pane, a stone bench, a square rain head, a line of light
  const sx = a + 3;
  if (b - sx > 0.6) {
    root.add(mesh(boxG(0.01, 2.2, 1.34), M.glass, sx + 0.05, 1.14, z0 + 0.69, quiet));
    root.add(mesh(boxG(0.022, 0.022, 1.36), M.bronzeInterior, sx + 0.05, 2.25, z0 + 0.69, quiet));
    root.add(mesh(boxG(0.022, 2.24, 0.022), M.bronzeInterior, sx + 0.05, 1.13, z0 + 1.37, quiet));
    const bench = b - sx - 0.1;
    root.add(mesh(rbox(bench, 0.44, 0.42, 0.008), M.slab, sx + 0.04 + bench / 2, 0.25, z1 - 0.23, quiet));
    root.add(mesh(rbox(0.3, 0.008, 0.3, 0.002), M.bronzeInterior, (sx + b) / 2 + 0.03, 2.42, cz - 0.2, quiet));
    root.add(rod(M.bronzeInterior, [(sx + b) / 2 + 0.03, 2.42, cz - 0.2], [(sx + b) / 2 + 0.03, C, cz - 0.2], 0.008, 0.008, quiet));
    root.add(mesh(boxG(0.012, 2.1, 0.022), M.roomGlow, b - 0.07, 1.2, z0 + 0.04, { cast: false, receive: false }));
    root.add(mesh(boxG(b - sx - 0.16, 0.006, 0.05), M.bronzeInterior, (sx + b) / 2 + 0.03, 0.044, z0 + 0.1, quiet));
  }
}

export function buildLowerLevel(root, M) {
  const drapes = [];
  const C = LOWER.ceiling, floorY = 0.02;
  const x0 = -9, x1 = 14.4, zS = -1.7, zN = 9.4;
  // floor and ceiling, each stopping at the stair opening
  const S = INSIDE_STAIR;
  for (const [mat, y] of [[M.floorOak, floorY], [M.ceiling, C - 0.012]]) {
    root.add(mesh(boxG(x1 - x0, 0.02, S.z0 - zS), mat, (x0 + x1) / 2, y, (zS + S.z0) / 2, quiet));
    root.add(mesh(boxG(x1 - x0, 0.02, zN - S.z1), mat, (x0 + x1) / 2, y, (S.z1 + zN) / 2, quiet));
    root.add(mesh(boxG(S.x0 - x0, 0.02, S.z1 - S.z0), mat, (x0 + S.x0) / 2, y, (S.z0 + S.z1) / 2, quiet));
    root.add(mesh(boxG(x1 - S.x1, 0.02, S.z1 - S.z0), mat, (S.x1 + x1) / 2, y, (S.z0 + S.z1) / 2, quiet));
  }
  // the floor runs under the stair too
  root.add(mesh(boxG(S.x1 - S.x0, 0.02, S.z1 - S.z0), M.floorOak, (S.x0 + S.x1) / 2, floorY, (S.z0 + S.z1) / 2, quiet));

  // plaster over the stone where the rooms need it
  root.add(mesh(boxG(0.02, C, zN - zS), M.plaster, x1 - 0.012, C / 2, (zS + zN) / 2, quiet));
  // ...including the north wall, around the front door
  const [d0, d1] = LOWER.door;
  root.add(mesh(boxG(d0 - x0, C, 0.02), M.plaster, (x0 + d0) / 2, C / 2, zN - 0.012, quiet));
  root.add(mesh(boxG(x1 - d1, C, 0.02), M.plaster, (d1 + x1) / 2, C / 2, zN - 0.012, quiet));
  root.add(mesh(boxG(d1 - d0, C - 2.4, 0.02), M.plaster, (d0 + d1) / 2, (C + 2.4) / 2, zN - 0.012, quiet));

  const doorGap = (r) => [r.pass[0] + 0.25, r.pass[0] + 1.25];
  const [aS, aN] = LOWER.wallA, [bS, bN] = LOWER.wallB;
  // the two long walls, with a door to each room's lobby
  for (const [zA, zB] of [[aS, aN], [bS, bN]]) {
    let from = x0;
    for (const r of LOWER_ROOMS) {
      const [d0, d1] = doorGap(r);
      if (d0 > from) wall(root, M, M.plaster, from, zA, d0, zB);
      wall(root, M, M.plaster, d0, zA, d1, zB, LOWER.doorHead, C);
      // every doorway is a walnut portal with a bronze head
      root.add(mesh(boxG(d1 - d0 + 0.1, 0.03, zB - zA + 0.05), M.bronzeInterior, (d0 + d1) / 2, LOWER.doorHead - 0.012, (zA + zB) / 2, quiet));
      for (const jx of [d0 + 0.012, d1 - 0.012]) root.add(mesh(uprightG(0.024, LOWER.doorHead, zB - zA + 0.05), M.walnut, jx, LOWER.doorHead / 2, (zA + zB) / 2, quiet));
      from = d1;
    }
    wall(root, M, M.plaster, from, zA, x1, zB);
  }

  LOWER_ROOMS.forEach((r, i) => {
    // between one room and the next, from the sea back to the corridor
    if (i > 0) wall(root, M, M.plaster, r.x0 - 0.08, zS, r.x0 + 0.08, aS);
    if (i > 0) wall(root, M, M.plaster, r.x0 - 0.05, aN, r.x0 + 0.05, bS);
    // the bathroom wall off the lobby, with its door
    const w0 = r.pass[1], w1 = r.bath[0];
    wall(root, M, M.plaster, w0, aN, w1, LOWER.bathDoor[0]);
    wall(root, M, M.plaster, w0, LOWER.bathDoor[1], w1, bS);
    wall(root, M, M.plaster, w0, LOWER.bathDoor[0], w1, LOWER.bathDoor[1], LOWER.doorHead, C);

    const suite=new THREE.Group();
    suite.name='suite-'+r.n;
    suite.userData.suite=r;
    bedroom(suite, M, r, drapes);
    // the lobby: a reeded walnut wardrobe, and a tall glowing sconce opposite
    const robe = mesh(reeded(1.36, 2.2, 0.03, 0.008), M.walnut, r.pass[1] - 0.012, 1.12, 4.98, quiet);
    robe.rotation.y = -Math.PI / 2;
    root.add(robe);
    root.add(mesh(rbox(0.012, 0.5, 0.018, 0.003), M.bronzeInterior, r.pass[1] - 0.04, 1.15, 5.04, quiet));
    const sconceX = r.x0 + 0.075 + (i === 0 ? 0 : 0.03);
    root.add(mesh(rbox(0.05, 0.62, 0.09, 0.012), M.roomShade, sconceX + 0.02, 1.62, 5.8, { cast: false, receive: false }));
    root.add(mesh(rbox(0.018, 0.68, 0.12, 0.004), M.bronzeInterior, sconceX - 0.012, 1.62, 5.8, quiet));
    bathroom(suite, M, r);
    amenities(suite,M,r);
    mergeStatic(suite,drapes);
    root.add(suite);
    // the lobby's own light
    root.add(mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.006, 24), M.roomGlow, r.x0 + 0.8, C - 0.026, 5.8, { cast: false, receive: false }));
  });

  // ---- the gallery. Long and windowless, so it is made warm on purpose: reeded walnut
  // down one side with light at its foot, an oak-slat ceiling, limewash washed from
  // above, a wool runner, and a wall of backlit stone to walk towards.
  const spans = [];
  {
    let from = x0;
    for (const r of LOWER_ROOMS) { const [a, b] = doorGap(r); if (a > from) spans.push([from, a]); from = b; }
    spans.push([from, x1]);
  }
  for (const [a, b] of spans) {
    const w = b - a, cx = (a + b) / 2;
    root.add(mesh(reeded(w, C - 0.09, 0.036, 0.01), M.walnut, cx, 0.09 + (C - 0.09) / 2, bN + 0.002, quiet));
    root.add(mesh(boxG(w, 0.08, 0.012), M.soot, cx, 0.06, bN + 0.002, quiet));
    root.add(mesh(boxG(w - 0.04, 0.008, 0.018), M.roomGlow, cx, 0.086, bN + 0.016, { cast: false, receive: false }));
  }
  // the north wall is washed with light from a slot along its head
  root.add(mesh(boxG(22.8, 0.012, 0.03), M.roomGlow, 2.7, C - 0.06, zN - 0.07, { cast: false, receive: false }));

  // oak slats overhead, dark behind them, with small warm lights between
  const slatTop = C - 0.016;
  root.add(mesh(boxG(x1 - x0, 0.008, zN - S.z1), M.soot, (x0 + x1) / 2, slatTop + 0.004, (S.z1 + zN) / 2, quiet));
  for (let x = x0 + 0.08; x < x1; x += 0.11) {
    const overStair = x > S.x0 - 0.05 && x < S.x1 + 0.05;
    const z0 = overStair ? S.z1 : bN, z1 = zN - 0.02;
    root.add(mesh(boxG(0.058, 0.05, z1 - z0), M.oak, x, slatTop - 0.025, (z0 + z1) / 2, quiet));
  }
  for (let x = -7.5; x < 14; x += 3) root.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 20), M.roomGlow, x + 0.024, slatTop - 0.056, 8.35, { cast: false, receive: false }));

  // the runner
  root.add(mesh(rbox(20.2, 0.016, 1.04, 0.006), M.woolWarm, 3.75, 0.034, 8.5, quiet));

  // relief artworks: raised stone and bronze on stretched linen, each under its own light
  const relief = (x, w, h, draw) => {
    const y = 1.56, z = zN - 0.035;
    root.add(mesh(boxG(w + 0.06, h + 0.06, 0.03), M.bronzeInterior, x, y, zN - 0.02, quiet));
    root.add(mesh(boxG(w, h, 0.03), M.linenClay, x, y, z, quiet));
    draw((dx, dy, pw, ph, mat, depth = 0.02) => root.add(mesh(rbox(pw, ph, depth, 0.003), mat, x + dx, y + dy, z - 0.015 - depth / 2, quiet)));
    root.add(rod(M.bronzeInterior, [x - w * 0.36, y + h / 2 + 0.16, z - 0.11], [x + w * 0.36, y + h / 2 + 0.16, z - 0.11], 0.009, 0.009, quiet));
    root.add(mesh(boxG(w * 0.7, 0.005, 0.012), M.roomGlow, x, y + h / 2 + 0.148, z - 0.11, { cast: false, receive: false }));
    root.add(rod(M.bronzeInterior, [x, y + h / 2 + 0.16, z - 0.11], [x, y + h / 2 + 0.06, zN - 0.02], 0.005, 0.005, quiet));
  };
  relief(-5.6, 2.2, 1.3, (add) => { add(-0.45, 0.05, 0.9, 0.8, M.travertine); add(0.42, -0.14, 0.78, 0.5, M.walnut); add(0.32, 0.32, 0.5, 0.05, M.bronzeInterior, 0.01); });
  relief(-1.3, 1.1, 1.5, (add) => { add(0, 0.28, 0.72, 0.5, M.linenCharcoal); add(0, -0.3, 0.72, 0.46, M.travertine); add(0, -0.02, 0.8, 0.03, M.bronzeInterior, 0.01); });
  relief(6.6, 2.4, 1.4, (add) => { add(-0.62, 0, 0.72, 1.06, M.walnut); add(0.2, 0.24, 0.72, 0.54, M.travertine); add(0.78, -0.2, 0.54, 0.62, M.linenCharcoal); add(0.14, -0.3, 0.6, 0.04, M.bronzeInterior, 0.01); });
  relief(11, 1.5, 1.5, (add) => { add(-0.26, 0.26, 0.6, 0.6, M.travertine); add(0.26, -0.26, 0.6, 0.6, M.walnut); add(0.26, 0.28, 0.42, 0.03, M.bronzeInterior, 0.01); });

  // a leather bench under the art
  const benchX = -1.9, benchZ = 9.1;
  for (let i = 0; i < 5; i++) root.add(mesh(cushion(0.44, 0.08, 0.42, 0.012, 0.028, { wrinkle: 0.001, puff: 0.001 }), M.cognac, benchX - 0.88 + i * 0.44, 0.45, benchZ, quiet));
  stitches(root, [benchX - 1.08, 0.482, benchZ - 0.19], [benchX + 1.08, 0.482, benchZ - 0.19], M.thread);
  for (const sx of [-1, 1]) for (const dz of [-0.17, 0.17]) root.add(bar(M.bronzeInterior, [benchX + sx * 1.04, 0.03, benchZ + dz], [benchX + sx * 1.04, 0.405, benchZ + dz], 0.014, quiet));
  root.add(bar(M.bronzeInterior, [benchX - 1.05, 0.405, benchZ - 0.17], [benchX + 1.05, 0.405, benchZ - 0.17], 0.014, quiet));
  root.add(bar(M.bronzeInterior, [benchX - 1.05, 0.405, benchZ + 0.17], [benchX + 1.05, 0.405, benchZ + 0.17], 0.014, quiet));

  // the far end: a wall of backlit stone, with a console and one tall vessel before it
  root.add(mesh(boxG(0.016, C - 0.24, zN - bN - 0.3), M.backlit, x1 - 0.03, 1.56, (bN + zN) / 2, { cast: false, receive: false }));
  for (const [dy, h] of [[C - 0.1, 0.02], [0.08, 0.02]]) root.add(mesh(boxG(0.03, h, zN - bN - 0.24), M.bronzeInterior, x1 - 0.034, dy, (bN + zN) / 2, quiet));
  root.add(mesh(rbox(0.4, 0.08, 1.3, 0.008), M.walnut, x1 - 0.26, 0.74, 8.2, quiet));
  root.add(mesh(rbox(0.02, 0.7, 1.26, 0.003), M.bronzeInterior, x1 - 0.42, 0.37, 8.2, quiet));
  const vessel = vase(M, M.ceramicDark, 0.72, 0.15); vessel.position.set(x1 - 0.26, 0.78, 8.35); root.add(vessel);

  // the near end, where the corridor stops against the spine wall: walnut, not raw stone
  const westEnd = mesh(reeded(zN - bN, C, 0.036, 0.01), M.walnut, x0 + 0.012, C / 2, (bN + zN) / 2, quiet);
  westEnd.rotation.y = Math.PI / 2;
  root.add(westEnd);

  // ---- the front door: a walnut-lined opening in the north wall, its glass leaf aside
  const { door } = LOWER;
  root.add(mesh(boxG(door[1] - door[0], 0.04, 0.68), M.travertine, (door[0] + door[1]) / 2, 0.04, 9.7, quiet));
  for (const x of door) root.add(mesh(rbox(0.05, 2.42, 0.1, 0.006), M.bronzeInterior, x, 1.21, 9.96));
  root.add(mesh(rbox(door[1] - door[0] + 0.05, 0.05, 0.1, 0.006), M.bronzeInterior, (door[0] + door[1]) / 2, 2.42, 9.96));
  for (const jx of [door[0] + 0.015, door[1] - 0.015]) root.add(mesh(uprightG(0.03, 2.4, 0.56), M.walnut, jx, 1.2, 9.66, quiet));
  root.add(mesh(boxG(door[1] - door[0], 0.03, 0.56), M.walnut, (door[0] + door[1]) / 2, 2.385, 9.66, quiet));
  root.add(mesh(boxG(door[1] - door[0], 2.34, 0.012), M.glass, door[1] + 0.82, 1.2, zN - 0.05, quiet));

  // ---- the inside stair: 22 oak treads on a steel spine, up from the corridor to
  // the living room, with glass around the opening at the top
  const steps = 22, run = (S.x1 - S.x0) / steps, rise = (FL - floorY) / steps;
  const midZ = (S.z0 + S.z1) / 2;
  for (let i = 0; i < steps; i++) {
    root.add(mesh(rbox(run + 0.03, 0.05, S.z1 - S.z0 - 0.06, 0.008), M.oak, S.x0 + (i + 0.5) * run, floorY + (i + 1) * rise - 0.025, midZ));
  }
  const slope = Math.hypot(S.x1 - S.x0, FL - floorY);
  const spine = mesh(boxG(slope, 0.2, 0.12), M.steel, (S.x0 + S.x1) / 2, (floorY + FL) / 2 - 0.13, midZ);
  spine.rotation.z = Math.atan2(FL - floorY, S.x1 - S.x0);
  root.add(spine);
  // a slim bronze balustrade down the open side, and a line of light along the wall
  const stairY = (x) => floorY + ((x - S.x0) / (S.x1 - S.x0)) * (FL - floorY);
  root.add(rod(M.bronzeInterior, [S.x0 - 0.1, stairY(S.x0) + 0.95, S.z1 - 0.02], [S.x1, stairY(S.x1) + 0.95, S.z1 - 0.02], 0.014, 0.014, quiet));
  for (let i = 0; i <= 11; i++) {
    const x = S.x0 + (i / 11) * (S.x1 - S.x0);
    root.add(rod(M.bronzeInterior, [x, stairY(x), S.z1 - 0.02], [x, stairY(x) + 0.95, S.z1 - 0.02], 0.006, 0.006, quiet));
  }
  const stairLight = mesh(boxG(slope, 0.01, 0.014), M.roomGlow, (S.x0 + S.x1) / 2, (floorY + FL) / 2 + 0.12, S.z0 + 0.04, { cast: false, receive: false });
  stairLight.rotation.z = Math.atan2(FL - floorY, S.x1 - S.x0);
  root.add(stairLight);
  // the opening through the floor is lined in walnut, so no raw stone shows
  const liningH = FL - C + 0.02, liningY = (FL + C) / 2;
  root.add(mesh(boxG(S.x1 - S.x0, liningH, 0.016), M.walnut, (S.x0 + S.x1) / 2, liningY, S.z0 + 0.008, quiet));
  root.add(mesh(boxG(S.x1 - S.x0, liningH, 0.016), M.walnut, (S.x0 + S.x1) / 2, liningY, S.z1 - 0.008, quiet));
  root.add(mesh(boxG(0.016, liningH, S.z1 - S.z0), M.walnut, S.x0 + 0.008, liningY, (S.z0 + S.z1) / 2, quiet));
  root.add(mesh(boxG(0.016, liningH, S.z1 - S.z0), M.walnut, S.x1 - 0.008, liningY, (S.z0 + S.z1) / 2, quiet));
  const glassRail = (x0, z0, x1, z1) => {
    const horizontal = Math.abs(z1 - z0) < 0.01;
    const w = horizontal ? x1 - x0 : 0.014, d = horizontal ? 0.014 : z1 - z0;
    const leaves=horizontal?5:1;
    const length=(horizontal?w:d)/leaves;
    for(let i=0;i<leaves;i++){
      const x=horizontal?x0+length*(i+.5):x0;
      const z=horizontal?z0:z0+length*(i+.5);
      root.add(mesh(boxG(horizontal?length-.006:.014,1.008,horizontal?.014:length-.006),M.glass,x,FL+.536,z,quiet));
    }
    root.add(mesh(rbox(horizontal?w:.04,.042,horizontal?.04:d,.003),M.bronzeInterior,(x0+x1)/2,FL+.041,(z0+z1)/2,quiet));
    root.add(mesh(rbox(horizontal ? w : 0.035, 0.018, horizontal ? 0.035 : d, 0.006), M.bronzeInterior, (x0 + x1) / 2, FL + 1.05, (z0 + z1) / 2, quiet));
  };
  glassRail(S.x0, S.z0, S.x1, S.z0);
  glassRail(S.x0, S.z0, S.x0, S.z1);

  // Two lights that travel with the visitor: the rooms are lit where you stand.
  // A fixed number of lights keeps every material's shader the same all the time.
  const near = new THREE.PointLight(0xffdcb4, 0, 16, 1.25);
  const fill = new THREE.PointLight(0xffe4c4, 0, 6, 1.6);
  near.position.set(0, -20, 0);
  fill.position.set(0, -20, 0);
  root.add(near, fill);

  // One true mirror, carried to whichever bathroom you are in, so it costs nothing
  // anywhere else. The other rooms are smoked bronze glass until you walk in.
  const mirror = new Reflector(new THREE.CircleGeometry(0.5, 64), {
    textureWidth: matchMedia('(pointer:coarse)').matches?384:720, textureHeight: matchMedia('(pointer:coarse)').matches?384:720, clipBias: 0.003, color: 0xd7d5ce, multisample: 0,
  });
  auraPatch(mirror.material,{mode:'reveal'});
  mirror.rotation.y = Math.PI;
  mirror.visible = false;
  mirror.userData.noAO = true;
  root.add(mirror);
  // what lies outside the walls has no place in the reflection, and it is the costly part
  let outside = [];
  const reflect = mirror.onBeforeRender;
  const lastMirror=new THREE.Matrix4().makeScale(0,0,0);
  let mirrorAt=-Infinity;
  mirror.onBeforeRender = (...args) => {
    const cam=args[2],now=performance.now();
    if(cam.isCubeCamera||lastMirror.equals(cam.matrixWorld)&&now-mirrorAt<300)return;
    lastMirror.copy(cam.matrixWorld);
    mirrorAt=now;
    const was = outside.map((o) => o.visible);
    outside.forEach((o) => { o.visible = false; });
    try {reflect.apply(mirror, args)}
    finally {outside.forEach((o, i) => { o.visible = was[i]; })}
  };

  function update(state, env, dt) {
    const inside = state && (state.level === 'lower' || (state.level === 'inside' && state.x < -3));
    const bath = inside && state.level === 'lower' && state.z > LOWER.wallA[1] && state.z < LOWER.wallB[0]
      ? LOWER_ROOMS.find((q) => state.x >= q.bath[0] && state.x <= q.bath[1]) : null;
    mirror.visible = !!bath;
    if (bath) mirror.position.set(bath.bath[0] + 2, 1.68, LOWER.wallB[0] - 0.03);
    const k = 1 - Math.exp(-dt * 6);
    const glow = inside ? (bath ? 1.65 : 1.2) + 1.25 * env.interior : 0;
    near.intensity += (glow - near.intensity) * k;
    fill.intensity += ((inside ? .28 : 0) - fill.intensity) * k;
    const on = inside ? 1 : 0;
    M.roomGlow.emissiveIntensity += (on * 3.4 - M.roomGlow.emissiveIntensity) * k;
    M.roomShade.emissiveIntensity += (on * 1.5 - M.roomShade.emissiveIntensity) * k;
    M.backlit.emissiveIntensity += (on * 0.62 - M.backlit.emissiveIntensity) * k;
    M.plaster.emissiveIntensity += (on * 0.018 - M.plaster.emissiveIntensity) * k;
    M.ceiling.emissiveIntensity += (on * 0.026 - M.ceiling.emissiveIntensity) * k;
    if (!inside) return;
    // the middle of whichever room you are in
    let cx = state.x, cz = 8.4;
    if (state.z < LOWER.wallA[0]) {
      const r = LOWER_ROOMS.find((q) => state.x <= q.x1) || LOWER_ROOMS[3];
      // Warm spill from the two linen reading pendants, independent
      // of the daylight entering through the opposite opening.
      near.position.set(r.bedAt-1.36,1.278,4.074);
      fill.position.set(r.bedAt+1.36,1.278,4.074);
      near.intensity=.155+env.interior*.37;
      fill.intensity=.123+env.interior*.30;
      near.color.setHex(0xffbf86);
      fill.color.setHex(0xffc28a);
      return;
    } else if(state.z>=LOWER.wallB[0]){
      near.position.set(13.68,2.77,8.23);
      fill.position.set(-6.48,2.64,8.37);
      near.intensity=1.16;
      fill.intensity=.94;
      near.color.setHex(0xffd5a5);
      fill.color.setHex(0xffdbac);
      return;
    } else if (state.z < LOWER.wallB[0]) {
      const r = LOWER_ROOMS.find((q) => state.x <= q.x1) || LOWER_ROOMS[3];
      cx = state.x > r.pass[1] ? (r.bath[0] + r.bath[1]) / 2 : (r.pass[0] + r.pass[1]) / 2; cz = 5.8;
    }
    near.color.setHex(0xffdcb4);
    fill.color.setHex(0xffe4c4);
    // Fixed ceiling luminaire and wall wash. Never drag a light through a
    // partition on a plan jump, or attach a highlight to the visitor.
    near.position.set(cx, C - .32, cz);
    fill.position.set(bath?bath.bath[0]+2:cx, bath?1.79:2.33, bath?6.58:5.11);
    fill.color.setHex(bath?0xffead5:0xffe4c4);
  }
  const suites=root.children.filter(c=>c.userData.suite);
  return { update, mirror, drapes, suites, setOutside: (list) => { outside = list; } };
}
