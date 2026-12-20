// Look for the two singles sidelines, centre service line and two service
// lines in a stationary, approximately level sideline view. All output
// coordinates use image width. Return no suggestion for incomplete geometry.
import {calibrate} from './scale.js'
export function findCourt(data,w,h){
  if(w<250||h<100||h>w)return null
  const mask=new Uint8Array(w*h)
  const lower=Math.floor(.23*h),xs=[],ys=[]
  for(let y=lower;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,j=4*i,r=data[j],g=data[j+1],b=data[j+2]
    if(Math.min(r,g,b)<118||Math.max(r,g,b)-Math.min(r,g,b)>88||r+g+b<440)continue
    mask[i]=1;xs.push(x+.5);ys.push(y+.5)
  }
  if(xs.length<.7*w||xs.length>.175*w*h)return null
  // Weighted least squares on the pixel centres around a Hough peak.
  function fit(u,v,m,b,range){
    let n=0,U=0,V=0,UU=0,UV=0
    for(let i=0;i<u.length;i++){
      const x=u[i],y=v[i],d=Math.abs(y-m*x-b)
      if(d>range)continue
      const a=1-.65*(d/range)**2
      n+=a;U+=a*x;V+=a*y;UU+=a*x*x;UV+=a*x*y
    }
    const den=n*UU-U*U
    if(den<=0)return {m,b}
    m=(n*UV-U*V)/den
    return {m,b:(V-m*U)/n}
  }
  const peaks=[]
  function votes(u,v,limit,step,bin,min,peaks){
    const off=Math.ceil((w+h*limit)/bin)+4,hist=new Int32Array(off*2)
    for(let k=-limit;k<=limit+.00001;k+=step){
      hist.fill(0)
      for(let i=0;i<u.length;i++)hist[off+Math.round((v[i]-k*u[i])/bin)]++
      for(let j=1;j<hist.length-1;j++){
        const n=hist[j]
        if(n<min||n<hist[j-1]||n<=hist[j+1])continue
        peaks.push({m:k,b:(j-off)*bin,n})
      }
    }
    peaks.sort((a,b)=>b.n-a.n)
  }
  votes(xs,ys,.15,.003,2.6,.18*w,peaks)
  const horizontal=[]
  for(let p of peaks.slice(0,160)){
    if(horizontal.length>=8)break
    if(horizontal.some(q=>Math.abs((q.m-p.m)*w/2+q.b-p.b)<4&&Math.abs(q.m-p.m)<.016))continue
    p=fit(xs,ys,p.m,p.b,2.6)
    p=fit(xs,ys,p.m,p.b,1.9)
    const mid=p.m*w/2+p.b
    if(horizontal.some(q=>Math.abs(q.mid-mid)<5))continue
    let hits=0
    for(let x=0;x<w;x+=3)hits+=present(x,p.m*x+p.b)
    if(hits<.20*w/3)continue
    horizontal.push({...p,mid})
  }
  horizontal.sort((a,b)=>a.mid-b.mid)
  // A white stripe should continue for most of the span. Allow a net
  // occlusion but require supporting pixels near both ends as well.
  function present(x,y,pad=1){
    x=Math.floor(x);y=Math.floor(y)
    for(let i=-pad;i<=pad;i++)for(let j=-pad;j<=pad;j++)
      if(mask[(y+i)*w+x+j])return 1
    return 0
  }
  function support(a,b,lo=0,hi=1){
    let hits=0
    for(let i=0;i<65;i++){
      const t=lo+(hi-lo)*i/64
      hits+=present(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t)
    }
    return hits/65
  }
  const suggestions=[]
  for(const far of horizontal)for(const near of horizontal){
    const height=near.mid-far.mid
    if(height<.032*w||height>.45*w)continue
    const middle=horizontal.filter(q=>q.mid>far.mid+.26*height&&q.mid<near.mid-.30*height)
    if(!middle.length)continue
    const u=[],v=[]
    for(let i=0;i<xs.length;i++){
      const x=xs[i],y=ys[i]
      if(y<far.m*x+far.b+2||y>near.m*x+near.b-2)continue
      if(horizontal.some(q=>Math.abs(y-q.m*x-q.b)<2.2))continue
      u.push(y-far.mid);v.push(x)
    }
    if(u.length<height*.95)continue
    const slopes=[]
    votes(u,v,4,Math.max(.01,1/height),3.5,Math.max(9,height*.43),slopes)
    const ends=[]
    const intersection=(p,q)=>{
      const x=(p.m*(q.b-far.mid)+p.b)/(1-p.m*q.m)
      return {x,y:q.m*x+q.b}
    }
    for(let p of slopes.slice(0,200)){
      if(ends.length>=14)break
      if(ends.some(q=>Math.abs(p.b-q.line.b)<5&&Math.abs((p.m-q.m)*height)<6))continue
      p=fit(u,v,p.m,p.b,4)
      p=fit(u,v,p.m,p.b,3)
      const a=intersection(p,far),b=intersection(p,near)
      if(Math.min(a.x,b.x)<1||Math.max(a.x,b.x)>w-1||b.y-a.y<.025*w)continue
      const weight=support(a,b)
      if(weight<.80||support(a,b,.03,.23)<.64||support(a,b,.77,.97)<.64)continue
      if(ends.some(q=>Math.abs(a.x-q.a.x)<6&&Math.abs(b.x-q.b.x)<6))continue
      ends.push({line:p,m:p.m,a,b,weight})
    }
    for(const l of ends)for(const r of ends){
      const fw=r.a.x-l.a.x,nw=r.b.x-l.b.x
      if(fw<.18*w||nw<fw*.94||nw>fw*2.65||nw>.92*w||height/nw>.77)continue
      if(Math.abs(l.m-r.m)>4.7)continue
      const farOK=support(l.a,r.a),nearOK=support(l.b,r.b)
      if(farOK<.5||nearOK<.5)continue
      const marks=[l.a,r.a,r.b,l.b].map(p=>({x:p.x/w,y:p.y/w}))
      let map
      try{map=calibrate(marks)}catch{continue}
      for(const mid of middle){
        const a=intersection(l.line,mid),b=intersection(r.line,mid)
        const err=Math.max(...[a,b].map(p=>Math.abs(map(p.x/w,p.y/w)?.bx??Infinity)))
        if(err>.45)continue
        const centre=support(a,b)
        // The centre service stripe ends at the two service lines.
        const beyond=support(a,b,-.13,-.025)+support(a,b,1.025,1.13)
        if(centre<.45||beyond>.78||support(a,b,0,.18)<.6||support(a,b,.82,1)<.6)continue
        if(support(l.a,l.b,-.14,-.055)+support(r.a,r.b,1.055,1.14)>1.25)continue
        suggestions.push({marks,quality:l.weight+r.weight+centre+farOK+nearOK-err-beyond*.6})
      }
    }
  }
  suggestions.sort((a,b)=>b.quality-a.quality)
  if(!suggestions.length||suggestions[0].quality<3.5)return null
  const best=suggestions[0]
  if(suggestions.some(q=>q!==best&&best.quality-q.quality<.18&&q.marks.some((p,i)=>Math.hypot(p.x-best.marks[i].x,p.y-best.marks[i].y)>.013)))return null
  return best.marks
}
