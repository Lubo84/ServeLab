// Compare the same synthetic tracks in two app trees. No model is fitted here.
// The truth is generated in metres and seconds independently of either app.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const seed=Number(process.argv[3])||38741, pixels=process.argv.includes('--pixels')
if(!process.argv[2])throw Error('Pass a directory containing the earlier ServeLab release')
const load=async dir=>Object.assign({},...await Promise.all(['vision','scale','physics'].map(name=>import(pathToFileURL(resolve(dir,name+'.js'))))))
const before=await load(process.argv[2]),now=await load('.')
let state=seed
function rand(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
const between=(a,b)=>a+rand()*(b-a)
const width=640,height=360,noise=()=>between(-1,1)+between(-1,1)
const rates=[24,30,60,120]
function scene(i,negative=''){
  const fps=rates[i%4],dir=rand()<.5?1:-1,side=rand()<.5?-1:1
  const span=between(.026,.033),skew=between(-.007,.007),pitch=between(.009,.016)
  const lens=between(-.009,.009),tilt=between(-.001,.001)
  function project(lateral,depth,z=0){
    const k=1/(1+lens*depth-.017*lateral)
    return {x:.50+(depth*span+lateral*skew)*k,y:.405+(lateral*pitch+depth*tilt-z*.046)*k}
  }
  const marks=[[-6.4,-4.115],[6.4,-4.115],[6.4,4.115],[-6.4,4.115]].map(([d,l])=>project(l,d))
  const from=dir*(-11.885+between(.32,.68)),to=dir*between(3.2,6.35)
  const left=side*dir*between(.75,1.25),right=-side*dir*between(.2,4.10)
  const distance=Math.hypot(to-from,right-left),flight=between(.32,.76),speed=3.6*distance/flight
  const z=between(2.55,3.05),drag=between(.08,.24),origin=1+rand()/fps
  const jitter=between(.00012,.00086),missing=between(0,.035),frames=[]
  for(let f=Math.floor(fps*.75);f/fps<origin+flight+.21;f++){
    const t=f/fps+noise()*.03/fps,dt=t-origin,after=dt-flight,u=dt/flight
    const list=[]
    if(dt<0&&negative==='noToss'||after>0&&negative==='lost'||rand()<missing){}
    else{
      const progress=dt<0?dt*.03:after<=0||negative==='pass'?u+drag*u*(1-u):1+.68*(1-drag)*(u-1)
      const high=dt<0?z-dt*.9-4.9*dt*dt:after<=0||negative==='pass'?z*(1-u)+4.9*dt*(flight-dt):after*(.62*(z/flight+4.9*flight)-4.9*after)
      const p=project(left+(right-left)*progress,from+(to-from)*progress,high)
      list.push({x:p.x+noise()*jitter,y:p.y+noise()*jitter-.0033,r:.0033,q:.97,m:.88})
    }
    if(rand()<.42)list.push({x:rand(),y:rand()*.54,q:.68,m:.4,r:.003})
    frames.push({t,candidates:list,shake:negative==='shake'&&Math.abs(dt-.12)<.04?.4:0})
  }
  return {frames,marks,side,speed,fps,origin,flight}
}
function paint(list){
  const a=new Uint8ClampedArray(width*height*4)
  for(const p of list){
    const x=p.x*width,y=p.y*width
    for(let j=Math.max(0,Math.floor(y-3));j<=Math.min(height-1,y+3);j++)
      for(let i=Math.max(0,Math.floor(x-3));i<=Math.min(width-1,x+3);i++){
        const light=Math.min(1,p.r*width+.5-Math.hypot(i+.5-x,j+.5-y))
        if(light>0)a.set([224*light,248*light,42*light,255],4*(j*width+i))
      }
  }
  return a
}
function run(app,sim){
  const tracker=new app.ServeTracker(),sensor=pixels?new app.BallPixels(width,height):null
  for(const f of sim.frames){
    const det=sensor?sensor.read(paint(f.candidates),tracker.region(f.t),true):f
    const {result}=tracker.push(f.t,{...det,shake:f.shake})
    if(!result)continue
    const map=app.projectBounce(result,sim.marks,sim.side)
    if(map.mode!=='mapped')return null
    const r=app.measure(map.p,{start:result.hit.t,end:result.bounce.t,step:result.step,source:'track'})
    if(r.error)return null
    return {err:Math.abs(r.kmh-sim.speed),hit:1000*Math.abs(result.hit.t-sim.origin),bounce:1000*Math.abs(result.bounce.t-sim.origin-sim.flight)}
  }
  return null
}
const all=[],negatives=[],n=pixels?96:960
for(let i=0;i<n;i++){
  const sim=scene(i)
  all.push({fps:sim.fps,old:run(before,sim),current:run(now,sim)})
}
for(const condition of ['lost','pass','noToss','shake']){
  for(let i=0;i<(pixels?5:50);i++){
    const sim=scene(i,condition)
    negatives.push({condition,old:run(before,sim),current:run(now,sim)})
  }
}
const paired=all.filter(q=>q.old&&q.current)
function stats(a,key){
  const list=a.map(q=>q[key]).filter(Boolean)
  const avg=k=>+(list.reduce((s,v)=>s+v[k],0)/list.length).toFixed(4)
  return {n:list.length,mae:avg('err'),hitMs:avg('hit'),bounceMs:avg('bounce')}
}
const results={}
for(const key of ['old','current']){
  const falseHits=negatives.filter(q=>q[key])
  results[key]={total:stats(all,key),paired:stats(paired,key),falseHits:falseHits.length}
  if(process.argv.includes('--detail'))console.log(key,rates.map(rate=>stats(paired.filter(q=>q.fps===rate),key)),falseHits.map(q=>q.condition))
}
console.log({seed,pixels,n,controls:negatives.length,...results})
if(process.argv.includes('--check')){
  assert.ok(results.current.paired.mae<results.old.paired.mae,'paired errors increased')
  assert.ok(results.current.total.n>=results.old.total.n,'fewer tracks')
  assert.ok(results.current.falseHits<=results.old.falseHits,'more false positives')
}
