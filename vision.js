// ServeLab live tracking. All coordinates are in units of the image WIDTH
// on both axes, so distances and slopes are independent of resolution.
// The tracker never reads the demo file name, court geometry or target time.
import {clamp} from './physics.js'
const abs=Math.abs
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length
export function median(xs){
  if(!xs.length)return 0
  const a=xs.slice().sort((a,b)=>a-b),m=a.length>>1
  return a.length%2?a[m]:(a[m-1]+a[m])/2
}

// Find small yellow / green foreground components, including short streaks.
// Static objects remain available as toss evidence but cannot form a flight.
export class BallPixels {
  constructor(w,h){
    this.w=w;this.h=h
    this.seen=new Uint32Array(w*h)
    this.old=new Uint8Array(w*h*4)
    this.queue=new Int32Array(w*h)
    this.seeds=new Int32Array(w*h+32)
    this.round=0;this.previous=[]
  }
  // Camera reads are immutable. Callers using a reusable frame buffer
  // get an owned copy so the motion comparison survives their next write.
  read(data,region=null,immutable=false){
    const {old,queue,w,h,seeds,seen}=this,n=w*h,turn=++this.round
    let changed=0,size=0
    const ready=turn>1
    // Sample the entire view for camera motion, even while locked.
    if(ready)for(let i=1;i<data.length;i+=256)if(abs(data[i]-old[i])>36)changed++
    const shake=changed*64/n
    if(shake>.24){
      this.previous=[]
      if(immutable)this.old=data;else this.old=new Uint8Array(data)
      return {candidates:[],shake}
    }
    // Only the moving foreground and the last few toss candidates need
    // detailed colour work. Flood out from the seeds at full resolution.
    const left=region?Math.max(0,Math.floor(w*region.x0)):0
    const top=region?Math.max(0,Math.floor(w*region.y0)):0
    const right=region?Math.min(w,Math.ceil(w*region.x1)):w
    const bottom=region?Math.min(h,Math.ceil(w*region.y1)):h
    for(let y=top;y<bottom;y++){
      for(let a=y*w+left,b=y*w+right;a<b;a++){
        const j=4*a+1
        if(abs(data[j]-old[j])>11)seeds[size++]=a
      }
    }
    if(!region)for(const p of this.previous)seeds[size++]=p.seed
    const candidates=[]
    for(let i=0;i<size;i++){
      const seed=seeds[i]
      if(seen[seed]===turn)continue
      let head=0,tail=1,total=0,mx=0,my=0,x0=w,y0=h,x1=0,y1=0
      let mov=0,weight=0,peak=0,best=seed
      queue[0]=seed;seen[seed]=turn
      while(head<tail){
        const a=queue[head++],j=a*4
        const r=data[j],g=data[j+1],b=data[j+2],dg=g-old[j+1]
        let chroma=0
        if(g>=80&&r>=60&&g>=r*.77&&r>=g*.51&&g>b+22&&r>b+9)
          chroma=Math.min(255,((r+g)*.5-b)*1.65)
        if(chroma<35&&dg>17&&ready){
          const dr=r-old[j],db=b-old[j+2]
          if(dr>17&&db<8&&Math.min(dr,dg)-db>24&&dr+dg>48)
            chroma=Math.min(92,Math.min(dr,dg)-db+12)
        }
        if(chroma<35)continue
        const x=a%w,y=(a/w)|0,z=chroma*(g+32)
        total++;weight+=z;mx+=x*z;my+=y*z
        if(x<x0)x0=x
        if(x>x1)x1=x
        if(y<y0)y0=y
        if(y>y1)y1=y
        if(abs(dg)>17)mov++
        if(chroma>peak){best=a;peak=chroma}
        for(let v=Math.max(y-1,0);v<=Math.min(h-1,y+1);v++){
          let b=v*w+Math.max(0,x-1),end=v*w+Math.min(w-1,x+1)
          for(;b<=end;b++)if(seen[b]!==turn){
            seen[b]=turn
            queue[tail++]=b
          }
        }
      }
      const dx=x1-x0+1, dy=y1-y0+1
      if(total<2||total>.0013*n||dx>Math.max(18,.055*w)||dy>Math.max(14,.036*w)||dy>dx*5||dx>dy*16||total<dx*dy*.12)continue
      const ratio=mov/total
      const q=Math.min(1,total/6)*.22+Math.min(1,peak/140)*.4+.38*Math.min(1,ratio*2)
      candidates.push({x:(mx/weight+.5)/w,y:(my/weight+.5)/w,
        r:Math.min(dy/2,Math.sqrt(total/Math.PI))/w,q,m:ratio,seed:best})
    }
    if(immutable)this.old=data
    else {if(this.immutable)this.old=new Uint8Array(data);else old.set(data)}
    this.immutable=immutable
    candidates.sort((a,b)=>b.q-a.q)
    this.previous=candidates.slice(0,24)
    return {candidates:this.previous,shake}
  }
}
// Least-squares fit centred in time to avoid cancellation on long streams.
function line(arr,k){
  const t=mean(arr.map(p=>p.t)),v=mean(arr.map(p=>p[k]))
  let num=0,den=0
  for(const p of arr){num+=(p.t-t)*(p[k]-v);den+=(p.t-t)**2}
  const slope=den>1e-12?num/den:0
  return {at:s=>v+slope*(s-t),slope}
}
function crossing(a,b,t){return t+(b.at(t)-a.at(t))/(a.slope-b.slope)}
const delta=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const steps=p=>p.slice(1).map((v,i)=>v.t-p[i].t)

// Require independent evidence of the ball before it accelerates away.
// Find a slow toss close to the backwards projection of the first fast pair.
function tossFor(frames,a,b){
  const vx=(b.x-a.x)/(b.t-a.t),vy=(b.y-a.y)/(b.t-a.t)
  let found=[],last=null
  for(let i=frames.length-1;i>=0;i--){
    const f=frames[i],dt=a.t-f.t
    if(dt<=0)continue
    if(dt>.205)break
    if((!last&&dt>.087)||(last&&last.t-f.t>.088))break
    let best,cost=Infinity
    for(const p of f.c){
      const dt0=last?last.t-f.t:dt
      const back=(a.x-p.x)/vx
      if(!last&&(back<-.009||back>dt+.014||back>.078||abs(a.y-vy*back-p.y)>.012+.23*dt))continue
      if(last&&(abs(last.x-p.x)>.005+dt0*.18||abs(last.y-p.y)>.006+dt0*.48))continue
      const score=last?delta(p,last):abs(a.y-vy*back-p.y)+abs(a.x-p.x)*.26
      if(score<cost){best=p;cost=score}
    }
    if(best){last=best;found.unshift(last)}
  }
  if(found.length<3)return null
  const gap=found.at(-1).t-found[0].t
  if(found.length<5&&Math.max(...steps(found))>2.6*(b.t-a.t))return null
  if(gap<.04||abs(found.at(-1).x-found[0].x)>.006+gap*Math.min(.18,abs(vx)*.28))return null
  // A single stray point preceding a fast pass is not a toss.
  if(abs(line(found.slice(0,-1),'x').slope)>Math.min(.30,.52*abs(vx)))return null
  if(found.every(p=>p.m<.035)&&delta(found[0],found.at(-1))<.001)return null
  return found
}
function launch(track){
  const {pts,toss}=track
  const early=pts.slice(0,Math.min(4,pts.length))
  const x=line(early,'x'),y=line(early,'y'),before=line(toss.slice(-5),'x')
  const a=pts[0],last=toss.at(-1)
  const time=crossing(x,before,a.t)
  if(!Number.isFinite(time)||time<last.t-.024||time>a.t+.023||abs(x.slope)<.30)return null
  const t=clamp(time,last.t,a.t)
  if(abs(y.at(t)-last.y)>.024+.32*(t-last.t))return null
  return {x:x.at(t),y:y.at(t),t}
}

// Estimate the instant of a rebound by intersecting short down/up segments.
// A disappearing ball or a straight pass through the frame is not a bounce.
function rebound(pts){
  const n=pts.length
  if(n<7)return null
  let k=n-1
  for(let i=n-2;i>=Math.max(3,n-7);i--)if(pts[i].y>pts[k].y)k=i
  if(k>n-3||k<n-6||pts[k].y-pts[n-1].y<.0028)return null
  let best=null
  for(const cut of [k,k-1]){
    const inc=pts.slice(Math.max(0,cut-4),cut+1),out=pts.slice(cut+1)
    if(inc.length<4||out.length<2)continue
    const xi=line(inc,'x'),yi=line(inc,'y'),xo=line(out,'x'),yo=line(out,'y')
    if(yi.slope<.036||yo.slope>-.021||xi.slope*xo.slope<=0||abs(xo.slope/xi.slope)>1.38)continue
    const a=inc.at(-1),b=out[0]
    if(b.t-a.t>.09)continue
    const yt=crossing(yi,yo,a.t)
    if(yt<a.t-.018||yt>b.t+.018)continue
    const t=clamp(yt,a.t,b.t)
    const dx=abs(xi.at(t)-xo.at(t)),dy=abs(yi.at(t)-yo.at(t))
    if(dx>.023||dy>.009)continue
    const err=dx+dy+abs(yt-t)*.3
    if(!best||err<best.err)best={x:(xi.at(t)+xo.at(t))/2,y:(yi.at(t)+yo.at(t))/2,t,err,k,cut}
  }
  return best
}
// Refine the two events only after confirming the full flight. Short straight
// segments can bias the extrapolated time on a curved or decelerating path.
// Regress curvature orthogonally to the linear term to keep timestamps stable.
function curve(points,k){
  const ref=points[0].t
  const base=line(points,k)
  const square=points.map(p=>({t:p.t,u:(p.t-ref)**2})),trend=line(square,'u')
  const basis=t=>(t-ref)**2-trend.at(t)
  let numerator=0,denominator=0
  for(const p of points){
    const v=basis(p.t)
    numerator+=v*(p[k]-base.at(p.t))
    denominator+=v*v
  }
  const a=numerator/(denominator+1e-7)
  return {at:t=>base.at(t)+a*basis(t)}
}
function join(a,b,lo,hi){
  let diff=t=>a.at(t)-b.at(t)
  if(diff(lo)*diff(hi)>0)return abs(diff(lo))<abs(diff(hi))?lo:hi
  for(let i=0;i<12;i++){
    const mid=(lo+hi)/2
    if(diff(lo)*diff(mid)>0)lo=mid
    else hi=mid
  }
  return (lo+hi)/2
}
function refine(track,hit,bounce,step){
  const {pts,toss}=track,air=pts.slice(0,bounce.cut+1),out=pts.slice(bounce.cut+1)
  if(air.length<6)return
  // A frame just after contact can still be very close to the toss.
  // Test both assignments using the position residuals across the join.
  const before=toss.slice(-9),first=air.slice(0,Math.max(7,Math.ceil(.155/step)))
  let best=Infinity,chosen
  for(const cut of [-1,0,1]){
    const all=before.concat(first),i=before.length+cut
    const pre=all.slice(0,i),post=all.slice(i)
    if(pre.length<3||post.length<5)continue
    const a=line(pre,'x'),b=curve(post,'x')
    if(abs(a.slope)>.27)continue
    const t=join(a,b,pre.at(-1).t,post[0].t)
    const score=(a.at(t)-b.at(t))**2*2+all.reduce((s,p,j)=>s+(p.x-(j<i?a:b).at(p.t))**2,0)
    if(score<best&&abs(t-hit.t)<step*.72){
      chosen={t,x:b.at(t),y:curve(post,'y').at(t)};best=score
    }
  }
  if(chosen)Object.assign(hit,chosen)
  const tail=air.slice(-Math.max(7,Math.ceil(.16/step)))
  const x=curve(tail,'x'),y=curve(tail,'y'),up=line(out,'y')
  const t=join(y,up,tail.at(-1).t,out[0].t)
  if(abs(t-bounce.t)<step*.56&&abs(x.at(t)-line(out,'x').at(t))<.009){
    Object.assign(bounce,{t,x:x.at(t),y:y.at(t)})
  }
}
function assess(track){
  const {pts,toss}=track,hit=launch(track),bounce=rebound(pts)
  if(!hit||!bounce)return null
  const dt=bounce.t-hit.t, length=abs(bounce.x-hit.x)
  if(dt<.175||dt>1.42||length<.205||bounce.y-hit.y<.035||bounce.y-hit.y>length*1.15)return null
  const run=pts.slice(0,bounce.k+1)
  if(run.length<5||run.filter(p=>p.m>.06).length<run.length*.65)return null
  const gaps=steps(run),step=median(gaps),largest=Math.max(...gaps,run[0].t-toss.at(-1).t)
  if(largest>Math.min(.125,dt*.275)||step>.079)return null
  // The projected path must be smooth, but its apparent horizontal
  // velocity can vary markedly with perspective and ball deceleration.
  let residual=0
  for(let i=1;i<run.length-1;i++){
    const [a,b,c]=[run[i-1],run[i],run[i+1]]
    const f=(b.t-a.t)/(c.t-a.t)
    residual+=Math.hypot(b.x-a.x-(c.x-a.x)*f,b.y-a.y-(c.y-a.y)*f)
  }
  residual/=run.length-2
  if(residual>.009||residual>length*.025)return null
  const precise=run.length>=11&&largest<.06&&residual<.004&&bounce.err<.012&&toss.length>=3
  refine(track,hit,bounce,step)
  const path=pts.filter(p=>p.t>=hit.t-1e-6)
  return {hit,bounce,path,count:run.length,step,largest,residual,precise,
    radius:median(run.slice(-4).map(p=>p.r)),direction:Math.sign(bounce.x-hit.x)}
}

function extend(track,c,t){
  const a=track.pts,n=a.length,last=a[n-1],dt=t-last.t
  if(dt<=0||dt>.119)return false
  const tail=a.slice(-Math.min(4,n))
  const x=line(tail,'x'),y=line(tail,'y')
  const vx=x.slope,vy=y.slope
  let match,cost=Infinity
  for(const p of c){
    if(p.m<.035||p.q<.2)continue
    const dx=p.x-last.x,dy=p.y-last.y
    const progress=dx/(dt*vx)
    if(progress<.14||progress>1.85||Math.sign(dx)!==track.dir)continue
    const ex=abs(p.x-x.at(t)),ey=abs(p.y-y.at(t))
    const reboundPossible=n>=5&&vy>.022&&dy<.003
    if(ex>.008+abs(vx)*dt*(reboundPossible?.90:.55))continue
    if(ey>.005+dt*(reboundPossible?Math.min(1.1,.42+vy*2):.12+.45*abs(vy)))continue
    const score=ex+1.45*ey+.002*(1-p.q)
    if(score<cost){match=p;cost=score}
  }
  if(!match)return false
  a.push(match)
  return true
}

export class ServeTracker {
  constructor(){this.reset()}
  reset(){
    this.frames=[];this.tracks=[];this.lastT=-1;this.block=-1
    this.moving=false;this.reason='';this.reasonUntil=-1
  }
  // Predict a small search window only after multiple consistent positions.
  // Missing a frame, an ambiguous launch or a long gap reopens the full view.
  region(t){
    let chosen
    for(const tr of this.tracks){
      if(tr.pts.length<4||tr.pts.at(-1).t!==this.lastT||!launch(tr))continue
      if(chosen&&delta(chosen.at(-1),tr.pts.at(-1))>.015)return null
      if(!chosen||tr.pts.length>chosen.length)chosen=tr.pts
    }
    if(!chosen||t-this.lastT>.061||t<=this.lastT)return null
    const tail=chosen.slice(-4),a=tail.at(-1),x=line(tail,'x').at(t),y=line(tail,'y').at(t)
    const dx=.018+abs(x-a.x)*.86,dy=.016+abs(y-a.y)*1.8+(t-this.lastT)*.32
    return {x0:x-dx,x1:x+dx,y0:y-dy,y1:y+dy}
  }
  push(t,detection){
    if(!Number.isFinite(t)||t<=this.lastT)return {}
    this.lastT=t
    if(detection.shake>.24) {
      this.frames=[];this.tracks=[];this.block=t+.23
      this.reason='Camera moved. Keep it still.';this.reasonUntil=t+1
    }
    if(t<this.block)return {message:t<this.reasonUntil?this.reason:''}
    if(this.frames.length&&t-this.frames.at(-1).t>.15){this.frames=[];this.tracks=[]}
    const c=detection.candidates.map(p=>({...p,t}))
    const valid=[]
    for(const tr of this.tracks){
      const ps=tr.pts
      if(t-ps.at(-1).t>.113||t-ps[0].t>1.6) {
        if(ps.length>=6&&abs(ps.at(-1).x-ps[0].x)>.17){
          this.reason='Lost the ball before a clear rebound.';this.reasonUntil=t+1.3
        }
        continue
      }
      if(extend(tr,c,t)&&ps.length>=7){
        const result=assess(tr)
        if(result){
          this.frames=[];this.tracks=[];this.block=t+.85;this.reasonUntil=-1
          return {result,path:result.path}
        }
      }
      valid.push(tr)
    }
    this.tracks=valid
    // Two adjacent moving observations seed flight hypotheses. Confirm
    // launch against the slower toss before showing any trajectory.
    for(let j=this.frames.length-1;j>=Math.max(0,this.frames.length-3)&&this.tracks.length<14;j--){
      const prev=this.frames[j],dt=t-prev.t
      if(dt>.087)break
      for(const b of c){
        if(b.m<.05||b.q<.21||this.tracks.some(r=>r.pts.at(-1)===b))continue
        for(const a of prev.c){
          const vx=(b.x-a.x)/dt,vy=(b.y-a.y)/dt
          if(abs(vx)<.32||abs(vx)>5.3||abs(b.x-a.x)<.006||vy<-.35||vy>1.25||abs(vy)>abs(vx)*1.12)continue
          const toss=tossFor(this.frames,a,b)
          if(!toss)continue
          this.tracks.push({pts:[a,b],toss,dir:Math.sign(vx)})
          break
        }
      }
    }
    this.frames.push({t,c})
    while(t-this.frames[0].t>.28)this.frames.shift()
    let path=null
    for(const tr of this.tracks)if(tr.pts.length>=4&&(!path||tr.pts.length>path.length)&&launch(tr))path=tr.pts
    return {path,message:t<this.reasonUntil?this.reason:''}
  }
}
