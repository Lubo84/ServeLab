// Synthetic sideline views with camera roll, foreshortening and partial
// occlusion by the net. Omit a required marking in the negative cases.
import {findCourt} from '../lines.js'
import assert from 'node:assert/strict'
const w=640,h=360
let count=0,falseHits=0,worst=0
function generate(index,missing){
  const data=new Uint8ClampedArray(w*h*4)
  const pitch=.15+.035*(index%3),turn=(Math.floor(index/3)%3-1)*.085
  const skew=(Math.floor(index/9)%2?1:-1)*(.025+(index%3)*.015)
  const lens=index<18?.08:.21
  const spot=(x,y)=>{
    const z=1/(1-lens*y+.025*x)
    return {x:w*(.50+(.237*x+skew*y)*z),y:h*(.605+(.48*pitch*y+x*turn*.44)*z)}
  }
  function line(a,b,thick=1.2){
    const dx=b.x-a.x,dy=b.y-a.y
    for(let y=Math.max(0,Math.floor(Math.min(a.y,b.y)-thick));y<=Math.min(h-1,Math.max(a.y,b.y)+thick);y++)
      for(let x=Math.max(0,Math.floor(Math.min(a.x,b.x)-thick));x<=Math.min(w-1,Math.max(a.x,b.x)+thick);x++){
        const t=Math.max(0,Math.min(1,((x+.5-a.x)*dx+(y+.5-a.y)*dy)/(dx**2+dy**2)))
        if(Math.hypot(x+.5-a.x-t*dx,y+.5-a.y-t*dy)<thick)data.set([211,223,235,255],(y*w+x)*4)
      }
  }
  for(const y of [-1.33,-1,1,1.33])line(spot(-1.7,y),spot(1.7,y))
  if(missing!==1)line(spot(-1,0),spot(1,0))
  if(missing!==2)line(spot(-1,-1),spot(-1,1))
  if(missing!==3)line(spot(1,-1),spot(1,1))
  for(let y=0;y<h;y++)data.fill(0,4*(y*w+303),4*(y*w+333))
  line({x:93,y:108},{x:112,y:83})
  return {data,truth:[spot(-1,-1),spot(1,-1),spot(1,1),spot(-1,1)]}
}
for(let i=0;i<36;i++){
  const {truth,data}=generate(i,0)
  const got=findCourt(data,w,h)
  if(got){
    count++
    const err=Math.max(...truth.map((p,j)=>Math.hypot(p.x-w*got[j].x,p.y-w*got[j].y)))
    if(err>3)console.log('Corner deviation',i,err)
    worst=Math.max(worst,err)
  }else if(process.argv.includes('--detail'))console.log('No suggestion',i)
  if(findCourt(generate(i,1+i%3).data,w,h))falseHits++
}
console.log({total:36,found:count,worstPixels:+worst.toFixed(3),incomplete:36,falseHits})
assert.ok(count>=30&&falseHits===0&&worst<3)
