// Run from the repository root in Node. Add --video to use ffmpeg to
// decode the bundled video three times, with its original 60 Hz timing.
import {readFileSync,existsSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {ServeTracker,BallPixels} from '../vision.js'
import {measure,initialPosition} from '../physics.js'
import {calibrate,projectBounce,sampleCorners} from '../scale.js'
import {findCourt} from '../lines.js'
import {score,canAutoSave} from '../practice.js'
const marks=sampleCorners(),map=calibrate(marks)
assert.ok(Math.abs(map(marks[1].x,marks[1].y).by-6.4)<.0001)
assert.throws(()=>calibrate([marks[0],marks[0],marks[2],marks[3]]))
const t={source:'track',precise:true,start:.5,end:.95,step:1/60}
const item={mode:'mapped',t,r:measure(initialPosition(),t)}
const session={autoSave:true}
assert.ok(canAutoSave(item,session))
for(const q of [{},{autoSave:false},{...session,demo:true},{...session,file:true}])assert.ok(!canAutoSave(item,q))
for(const q of [{t:{...t,demo:true}},{key:100}])assert.ok(!canAutoSave({...item,...q},session))
for(const q of [{mode:'outside'},{mode:'assumed'},{sensitive:true},{nearLine:true},{t:{...t,precise:false}},{r:{error:'missing'}}]){
  const sample={...item,...q}
  assert.ok(!canAutoSave(sample,session))
  assert.equal(score([sample],null).counted.length,0)
}
assert.equal(score([{...item,nearLine:true,mode:'checked'}],null).counted.length,1)
assert.equal(score(Array(11).fill(item),{target:100}).hits.length,10)
const js=readFileSync('sw.js','utf8'),cache=JSON.parse(js.match(/const local=(\[.*\])/)[1].replaceAll("'",'"'))
for(const path of cache)assert.ok(existsSync(path),path)
for(const path of readdirSync('.').filter(p=>p.endsWith('.js')&&p!=='sw.js'))assert.ok(cache.includes(path),path)
for(const path of ['camera.js','live.js','map.js'])assert.ok(readFileSync(path,'utf8').includes('Practice estimate'))
console.log('Passed scoring, saving, calibration, cache and labelling checks.')
if(process.argv.includes('--video')){
  const w=960,h=540,buf=Buffer.alloc(4*w*h),pix=new BallPixels(w,h),tracker=new ServeTracker()
  const source=spawn('ffmpeg',['-v','error','-stream_loop','2','-i','assets/sample.mp4','-vf','scale=960:540','-pix_fmt','rgba','-f','rawvideo','pipe:1'])
  const done=new Promise((ok,fail)=>{source.once('error',fail);source.once('close',ok)})
  let index=0,offset=0,found=0
  for await(const chunk of source.stdout){
    for(let i=0;i<chunk.length;){
      const n=Math.min(buf.length-offset,chunk.length-i)
      chunk.copy(buf,offset,i,i+n);offset+=n;i+=n
      if(offset<buf.length)continue
      offset=0
      const time=index++/60
      const {result}=tracker.push(time,pix.read(buf,tracker.region(time)))
      if(!result)continue
      const corners=findCourt(buf,w,h)
      assert.ok(corners,'Missing court outline')
      const p=projectBounce(result,corners,1)
      const timing={...t,start:result.hit.t,end:result.bounce.t,precise:result.precise}
      const r=measure(p.p,timing)
      console.log(++found,{kmh:r.kmh,ms:r.time*1000,precise:result.precise,nearLine:p.nearLine})
      assert.ok(Math.abs(r.kmh-139)<2&&Math.abs(r.time-.45)<.006)
      assert.ok(canAutoSave({...p,t:timing,r},session))
    }
  }
  assert.equal(await done,0)
  assert.equal(found,3)
}
