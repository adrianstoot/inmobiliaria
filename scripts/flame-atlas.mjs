// Larvis, Kaminfeuer (CC BY-SA 4.0). See public/licenses/Fire.txt.
// Sample only the flame region. Retain the temporal luminance of each frame.
import {execFileSync} from 'node:child_process'
import {writeFile} from 'node:fs/promises'
import sharp from 'sharp'
const w=256,h=192,n=256
const rgb=execFileSync('ffmpeg',['-v','error','-i','output/source/kamin.webm','-vf','crop=640:480:270:4,scale=256:192:flags=lanczos','-frames:v','256','-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:48000000})
const data=Buffer.alloc(w*h*n),levels=[]
for(let f=0;f<n;f++){
  let energy=0
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=((f*h+y)*w+x)*3
    const l=rgb[i]*.48+rgb[i+1]*.45+rgb[i+2]*.07
    const lum=Math.max(0,(l-30)*1.12)
    const v=Math.round(Math.min(255,lum)*Math.min(1,x/18,(w-1-x)/19,(h-1-y)/14,y/13))
    data[(Math.floor(f/16)*h+y)*w*16+(f%16)*w+x]=v
    energy+=v*v/65025
  }
  levels.push(energy/(w*h))
}
const mean=levels.reduce((a,b)=>a+b)/n
await writeFile('src/world/combustion.json',JSON.stringify(levels.map(v=>+(v/mean).toFixed(3))))
const atlas=sharp(data,{raw:{width:w*16,height:h*16,channels:1}}).toColourspace('b-w')
await atlas.clone().webp({quality:91}).toFile('public/assets/fire.webp')
await atlas.resize(2048).webp({quality:84}).toFile('public/assets/fire-small.webp')
console.log(mean,Math.min(...levels)/mean,Math.max(...levels)/mean)
