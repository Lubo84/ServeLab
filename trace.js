// Render the observed trajectory. The faint continuation beyond the
// contact-to-bounce segment shows the samples that confirmed a rebound.
const lime='#c2fc46', blue='#64d9ff'
export function clear(canvas){canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height)}
export function trace(canvas,path,result,clearFirst=true) {
  const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  if(clearFirst)clear(canvas)
  if(!path?.length)return
  g.save()
  const line=(pts,c,thick)=>{
    if(!pts.length)return
    g.beginPath()
    for(const p of pts)g.lineTo(w*p.x,w*p.y)
    g.lineJoin='round';g.lineCap='round';g.strokeStyle='#06142d96';g.lineWidth=thick+2;g.stroke()
    g.lineWidth=thick;g.strokeStyle=c;g.stroke()
  }
  const last=path.at(-1)
  const marker=(p,name,c)=>{
    const x=p.x*w,y=p.y*w
    g.beginPath();g.arc(x,y,w*.013,0,Math.PI*2)
    g.strokeStyle='#0d172a';g.lineWidth=w*.006;g.stroke()
    g.strokeStyle=c;g.lineWidth=w*.003;g.stroke()
    if(!name)return
    const font=Math.round(w*.024)
    g.font='bold '+font+'px sans-serif'
    const box=g.measureText(name).width+font
    const bx=Math.max(4,Math.min(w-box-4,x-box/2)),by=y<w*.12||name==='Bounce'&&y<h-w*.12?y+font*1.2:y-font*2.8
    g.fillStyle='#071323e6'
    g.beginPath()
    if(g.roundRect)g.roundRect(bx,by,box,font*1.58,font*.37)
    else g.rect(bx,by,box,font*1.58)
    g.fill();g.fillStyle=c;g.fillText(name,bx+font*.5,by+font*1.11)
  }
  const air=result?[result.hit,...path.filter(p=>p.t>result.hit.t&&p.t<result.bounce.t),result.bounce]:path
  if(result)line([result.bounce,...path.filter(p=>p.t>result.bounce.t)],blue,w*.0025)
  line(air,lime,w*.0032)
  for(const p of air){g.beginPath();g.arc(p.x*w,p.y*w,w*.0031,0,Math.PI*2);g.fillStyle='#f6ffe1';g.fill()}
  if(result){
    marker(result.hit,'Contact',lime)
    marker(result.bounce,'Bounce',blue)
  }else marker(last,null,lime)
  g.restore()
}
export function canvasOf(w,h) {
  const c=document.createElement('canvas');c.width=w;c.height=h;return c
}
// The rolling preview is held in memory only for the latest replay.
export class Capture {
  constructor(w,h){
    this.ring=[];this.index=0
    this.w=Math.min(w,Math.floor(480/Math.max(1,h/w)))
    this.h=Math.round(h/w*this.w)
    this.first=null
  }
  frame(src,t){
    const i=this.index++%15
    if(!this.ring[i]||this.ring[i].held)this.ring[i]={c:canvasOf(this.w,this.h)}
    const elt=this.ring[i]
    elt.t=t;elt.c.getContext('2d').drawImage(src,0,0,this.w,this.h)
  }
  nearest(t){return this.ring.reduce((a,b)=>Math.abs(a.t-t)<Math.abs(b.t-t)?a:b)}
  follow(points) {
    if(!points?.length)return
    const start=points[0].t
    if(this.first?.t!==start)this.first={t:start,frames:[]}
    const frames=this.first.frames
    for(const f of this.ring.slice().sort((a,b)=>a.t-b.t)){
      if(f.t<start-.14||f.t<=(frames.at(-1)?.t??-1))continue
      f.held=true;frames.push(f)
    }
    if(frames.length>54)this.first.frames=frames.filter((v,i)=>i%2===0||i>frames.length-4)
  }
  snapshots(result) {
    this.follow(result.path)
    const frames=this.first.frames.filter(f=>f.t>=result.hit.t-.11)
    const end=this.nearest(result.bounce.t)
    const start=(this.first?.frames||[]).reduce((a,b)=>Math.abs(a.t-result.hit.t)<Math.abs(b.t-result.hit.t)?a:b,this.nearest(result.hit.t))
    const full=canvasOf(960,Math.round(960*this.h/this.w))
    full.getContext('2d').drawImage(end.c,0,0,full.width,full.height)
    trace(full,result.path,result,false)
    function crop(c,p){
      const w=320,h=174,out=canvasOf(w,h),g=out.getContext('2d')
      const scale=2.3*600/c.width
      g.fillStyle='#060c15';g.fillRect(0,0,w,h)
      g.drawImage(c,w/2-p.x*c.width*scale,h/2-p.y*c.width*scale,c.width*scale,c.height*scale)
      g.lineWidth=2;g.strokeStyle='#ffffffca'
      g.beginPath();g.arc(w/2,h/2,28,0,Math.PI*2);g.stroke()
      return out.toDataURL('image/jpeg',.9)
    }
    this.first=null
    return {frames,full:full.toDataURL('image/jpeg',.93),contact:crop(start.c,result.hit),bounce:crop(end.c,result.bounce)}
  }
}
export const targets=['far left','far right','near right','near left']
export function scaleSketch(i) {
  const pts=[[79,20],[187,20],[213,95],[53,95]]
  return `<svg viewBox="0 0 266 114" class="scale-sketch" role="img" aria-label="Court seen from the side. Mark the four corners of the combined service boxes, starting at the back left and going clockwise.">
    <path d="M48 9H218L264 107H2Z" fill="#152b44" stroke="#6080a0"/>
    <path d="M43 20H223L258 95H8Z" fill="#1b467b" stroke="#e4edf9" stroke-width="1.5"/>
    <path d="M79 20H187L213 95H53Z" fill="#2b68a8" stroke="#e4edf9" stroke-width="1.5"/>
    <path d="M66 56H200M133 6V109" stroke="white" stroke-width="2"/>
    <path d="M133 6V109" stroke="#0f1a2b" stroke-width="5" stroke-dasharray="2 2"/>
    ${pts.map(([x,y],j)=>`<circle cx="${x}" cy="${y}" r="10" fill="${i===j?lime:j<i?blue:'#0b1829'}" stroke="#fcfdff"/><text x="${x}" y="${y+4}" fill="${j<=i?'#071225':'white'}" text-anchor="middle" font-size="12" font-weight="bold">${j+1}</text>`).join('')}
  </svg>`
}
export function drawMarks(canvas,pts,ghost,src){
  const g=canvas.getContext('2d'),w=canvas.width
  clear(canvas)
  const all=ghost?[...pts,ghost]:pts
  g.save()
  g.strokeStyle=lime;g.lineWidth=2.6
  g.beginPath()
  for(const p of all)g.lineTo(p.x*w,p.y*w)
  if(all.length===4)g.closePath()
  g.fillStyle='#c2fc461a';if(all.length===4)g.fill()
  g.stroke()
  for(let i=0;i<all.length;i++){
    const {x,y}=all[i]
    g.beginPath();g.arc(x*w,y*w,10,0,2*Math.PI)
    g.lineWidth=3;g.strokeStyle='#102234';g.stroke()
    g.strokeStyle=lime;g.lineWidth=2;g.stroke()
    g.fillStyle='white';g.beginPath();g.arc(x*w,y*w,2.5,0,2*Math.PI);g.fill()
  }
  if(ghost){
    const x=ghost.x*w,y=ghost.y*w,r=Math.min(canvas.height*.19,w*.105)
    const bx=x<w*.5?w-r-10:r+10,by=canvas.height-r-10
    g.beginPath();g.arc(bx,by,r,0,2*Math.PI);g.fillStyle='black';g.fill();g.strokeStyle=lime;g.stroke();g.clip()
    g.drawImage(src,bx-x*3,by-y*3,w*3,canvas.height*3)
    g.strokeStyle=lime;g.lineWidth=2;g.beginPath();g.moveTo(bx-18,by);g.lineTo(bx+18,by);g.moveTo(bx,by-18);g.lineTo(bx,by+18);g.stroke()
  }
  g.restore()
}
