// Local axes of AURA in metres. X lies 18.9° east of true north.
// The plot is a design study, independent of land registry boundaries.
export const site={lat:38.830778,lon:-9.46841,heading:18.9}
export const plot=[[-14,-11.6],[18.7,-11.6],[20,18],[6,17.65],[-14,16.5]]
export const bounds=[-9.47147,38.82967,-9.46647,38.83187]
export function pixel(x,z){
  const [lon,lat]=geo(x,z)
  const [w,s,e,n]=bounds
  return [(lon-w)*4096/(e-w),(n-lat)*2304/(n-s)]
}
const phi=site.lat*Math.PI/180,rad=site.heading*Math.PI/180
const e=1-.00669437999*Math.sin(phi)**2
const k=Math.PI/180*6378137/Math.sqrt(e)
const meridian=k*(1-.00669437999)/e,parallel=k*Math.cos(phi)
const c=Math.cos(rad),s=Math.sin(rad)
export function local(lat,lon){
  const n=(lat-site.lat)*meridian,a=(lon-site.lon)*parallel
  return [c*n+s*a,c*a-s*n]
}
export function geo(x,z){
  return [site.lon+(x*s+z*c)/parallel,site.lat+(x*c-z*s)/meridian]
}

// The same dimensioned envelope is used by the interactive scale model
// and Earth Pro. Keep the two separate deck slabs around the infinity pool.
export const tones={base:0xbba68c,stone:0xf4ebd8,wood:0x9d6943,glass:0x355456,steel:0x453e32,water:0x51c4bf,roof:0xf6f1e2,solar:0x404c50}
export function villa(box){
  box('base',28,3.6,11.7,1,1.8,4)
  box('glass',20,1.35,.1,2.5,2.05,-1.89)
  for(let n=0;n<9;n++)box('steel',.12,1.38,.13,-7.5+2.5*n,2.05,-1.96)
  box('stone',26,.45,14.4,3,3.825,2.8)
  box('stone',13.5,.45,3.6,-3.25,3.825,-6.2)
  box('base',13.5,1.5,3.6,10.25,3.3,-6.2)
  box('water',12.92,.025,3.23,10.25,4.06,-6.25)
  box('glass',20,3.45,12,1,5.775,2)
  box('wood',20,3.45,.35,1,5.775,8.175)
  for(let n=0;n<9;n++)box('steel',.09,3.45,.18,-9+n*2.5,5.775,-4)
  for(let n=1;n<5;n++)box('steel',.13,3.45,.11,11,5.775,-4+n*3)
  box('stone',24,.24,6,3,.12,13)
  for(let n=0;n<22;n++){
    const h=4.05-3.81*n/22
    box('stone',1.68,h,.292,13,h/2,10+(n+.5)*6.4/22)
  }
  box('steel',27.5,.23,19.5,3.75,7.61,.25)
  box('roof',27.5,.32,19.5,3.75,7.89,.25)
  box('base',1.2,9.5,26,-9.6,4.75,2)
  box('base',.8,7.5,6,17.1,3.75,4)
  box('wood',1.8,6.15,2.5,-8.1,7.125,5.75)
  for(let i=0;i<10;i++)for(let j=0;j<5;j++)
    box('solar',1.68,.06,1,3.75-7.4+i*1.78,8.08,.25-2.6+j*1.08)
}
