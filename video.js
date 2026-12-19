import {btn,icon,xBtn,options} from './ui.js'
import {atFrame,frameIndex} from './timing.js'
import {clamp,initialPosition} from './physics.js'

export function videoView(ctx,args) {
  const {$,main,go,toast}=ctx
  const {demo=false,file,restore={},pos}=args
  let alive=true, ready=false, index=null, duration=0, fps=restore.fps||(demo?60:30)
  let start=restore.start??null, factor=restore.factor||1, current=0, raf, id, pending=false, fallback=false, seekTimer=0
  const url=demo?null:URL.createObjectURL(file)
  main.innerHTML=`
    <div class="page-head"><div><span class="eyebrow">${demo?'Demo · Simulated serve':'Video analysis'}</span><h1 id="stage"></h1></div>${xBtn('home','Exit video')}</div>
    <div class="split editor">
    <div class="panel player">
      <div class="screen"><video id="movie" playsinline muted preload="auto" disablepictureinpicture></video><div id="loading">Opening clip…</div>
      <div class="stamp" id="stamp"></div><button id="zoom" class="zoom-btn" data-action="zoom" aria-label="Zoom in on the video">${icon('zoom',17)} Tap to zoom</button></div>
      <div class="controls">
        <div class="row spread"><span id="tc">0.000 s</span><span class="dim" id="length"></span></div>
        <div class="rail"><input type="range" min="0" max="1" step="any" id="scrub" aria-label="Video time" value="0" disabled><span id="tick" hidden></span></div>
        <div class="row spread">
          <button id="play" data-action="play" class="icon-btn round" aria-label="Play clip" disabled>${icon('play')}</button>
          <div class="row nudge">
            <button data-action="stepBy" data-arg="-1" aria-label="Previous frame" class="icon-btn" disabled>${icon('back')}</button>
            <span id="stepText">1 frame</span>
            <button data-action="stepBy" data-arg="1" aria-label="Next frame" class="icon-btn" disabled>${icon('next')}</button>
          </div>
          <select class="compact" id="rateControl" aria-label="Review playback speed">${options([[.25,'0.25×'],[.5,'0.5×'],[1,'1×']],.5)}</select>
        </div>
      </div>
    </div>
    <section class="panel pad review">
      <div id="guideCue"></div>
      <div id="marked"></div>
      <button data-action="mark" id="mark" class="btn primary wide" disabled></button>
      <p class="error" role="alert" id="timingError"></p>
      <div id="settings">${demo?`<div class="note">${icon('info',19)}<span>Use the suggested frames to test the calculation. Demo serves stay out of your history.</span></div>`:`
        <label>Original clip<select id="factor">${options([[1,'Real time (normal video)'],[2,'Plays 2× slower'],[4,'Plays 4× slower'],[8,'Plays 8× slower'],[10,'Plays 10× slower'],[16,'Plays 16× slower'],[32,'Plays 32× slower']],factor)}</select></label>
        <p class="small">Choose how the file was saved. The review speed under the video has no effect on the result.</p>
        <div id="indexStatus" class="small"></div>`}</div>
      <div class="button-row">${btn('import','Change clip','upload','plain')}${!demo?btn('manual','Manual timing','clock','plain'):''}</div>
    </section></div>`
  const v=$('movie'), seek=$('scrub')
  const step=()=>index?.step||1/fps
  const frameAt=s=>index?atFrame(index.times,s):Math.max(0,Math.floor(s*fps+.00001))
  const frameTime=i=>index?index.times[clamp(i,0,index.times.length-1)]:clamp(i,0,Math.max(0,Math.ceil(duration*fps-.001)-1))/fps
  const frameDuration=s=>{const i=frameAt(s);return frameTime(i+1)-frameTime(i)||step()}
  function controls(){
    $('play').disabled=!ready
    main.querySelectorAll('[data-action="stepBy"]').forEach(b=>b.disabled=!ready)
    $('mark').disabled=!ready||pending
    seek.disabled=!ready
  }
  function show(){
    if(!alive||!ready)return
    const frame=frameAt(current)
    $('tc').textContent=current.toFixed(3)+' s'
    $('stamp').textContent=(index||demo?'Frame ':'Step ')+frame
    $('length').textContent=duration.toFixed(2)+' s'
    seek.value=current
    seek.style.setProperty('--at',100*current/duration+'%')
    $('tick').hidden=start==null
    if(start!=null)$('tick').style.left=100*start/duration+'%'
    $('stepText').textContent=index||demo?'1 frame':(1000/fps).toFixed(1)+' ms'
    if(demo && $('jump')){
      const near=Math.abs(current-(start==null?1.2:1.65))<.008
      $('jump').hidden=near
      $('cue').textContent=near?(start==null?'The ball is touching the strings. Mark contact to continue.':'The ball has just reached the court. Mark the bounce to continue.'):'Scrub to the right frame or use the demo cue below.'
    }
  }
  function render(){
    const hit=start==null
    $('stage').textContent=hit?'Find racquet contact':'Find the first bounce'
    $('mark').innerHTML=icon('pin')+(hit?'Mark contact':'Mark bounce')
    $('guideCue').innerHTML=`<p id="cue">${hit?'Pause when the ball meets the strings. Use the step buttons to fine-tune the timing.':'Step to the first frame where the ball touches the court. The suggested position is only a starting point.'}</p>${demo?btn('jump',hit?'Find contact for me':'Find bounce for me','frame','plain lime').replace('<button','<button id="jump"'):''}`
    $('marked').innerHTML=hit?'':`<div class="row spread contact"><span>${icon('check',18)} Contact at ${start.toFixed(3)} s</span>${btn('resetHit','Edit','','plain')}</div>`
    $('timingError').textContent=''
    show()
    controls()
  }
  function seekTo(time){
    if(!ready)return
    v.pause()
    current=frameTime(frameAt(clamp(time,0,duration)))
    pending=true;controls()
    v.currentTime=Math.min(duration-.0001,current+frameDuration(current)*.42)
    show()
    clearTimeout(seekTimer)
    seekTimer=setTimeout(()=>{if(alive&&!v.seeking){pending=false; controls()}},300)
  }
  function track(){
    if(!alive||v.paused||!ready)return
    current=frameTime(frameAt(v.currentTime));show()
    raf=requestAnimationFrame(track)
  }
  function playIcon(play){
    $('play').innerHTML=icon(play?'play':'pause')
    $('play').setAttribute('aria-label',play?'Play clip':'Pause clip')
  }
  function fail(message) {
    if(!alive)return
    ready=false
    main.innerHTML=`<div class="notice panel pad"><h2>We couldn’t open this clip</h2><p>${message}</p>
      <p>Try a short H.264 MP4 saved at normal speed. If you have the original frame numbers, enter them directly.</p><div class="actions">${btn('import','Choose video','upload','primary')}${btn('manual','Manual timing','clock')}</div>${btn('home','Back to Measure','','plain')}</div>`
  }
  function initialise(){
    if(ready||!alive||!v.videoWidth)return
    duration=v.duration
    if(!Number.isFinite(duration)||duration<=0)return
    ready=true
    seek.max=duration
    $('loading').hidden=true
    v.playbackRate=+ $('rateControl').value
    render()
    seekTo(restore.cursor??(demo?1.2:0))
    if(demo)return
    $('indexStatus').textContent='Checking video timestamps…'
    frameIndex(file,duration).then(idx=>{
      if(!alive||!ready)return
      if(idx&&start==null&&v.paused&&!restore.fpsOverride) {
        index=idx; fps=idx.fps
        seekTo(current)
      }else if(idx&&!restore.fpsOverride){index=idx;fps=idx.fps}
      if(index){
        $('indexStatus').innerHTML=`<span class="ok">${icon('check',16)} Frame times detected · ${fps.toFixed(1)} fps</span>`
      }else{
        $('indexStatus').innerHTML=`<label>Playback frame rate<select id="fps">${options([23.976,24,25,29.97,30,48,50,59.94,60,90,100,120,240].map(n=>[n,n+' fps']),fps)}</select></label><p>Frame times unavailable. The step buttons use this interval.</p>`
        $('fps').onchange=e=>{fps=+e.target.value;start=null;seekTo(current);render()}
      }
      show()
    })
  }
  v.onloadedmetadata=initialise
  v.ondurationchange=initialise
  v.onloadeddata=initialise
  v.onseeked=()=>{if(alive&&ready&&!v.seeking){pending=false;controls()}}
  v.onerror=()=>{
    if(!alive)return
    if(demo&&!fallback){fallback=true;ready=false;v.src='assets/sample.webm';return}
    fail('This browser may not support the video format.')
  }
  v.onpause=()=>{
    if(alive&&ready){
      cancelAnimationFrame(raf);playIcon(true)
      if(!pending){current=frameTime(frameAt(v.currentTime));show()}
    }
  }
  v.onplay=()=>{if(alive&&ready){playIcon(false);track()}}
  v.onended=()=>{if(alive&&ready)seekTo(duration)}
  seek.oninput=()=>seekTo(+seek.value)
  $('rateControl').onchange=e=>v.playbackRate=+e.target.value
  if(!demo)$('factor').onchange=e=>factor=+e.target.value
  id=setTimeout(()=>{if(alive&&!ready&&$('loading'))fail('This clip took too long to load or has no readable duration.')},18000)
  render()
  v.src=demo?'assets/sample.mp4':url
  let enlarged=false
  function zoom(e){
    if(!ready)return
    const r=v.parentElement.getBoundingClientRect()
    const x=e?(e.clientX-r.left)*100/r.width:50
    const y=e?(e.clientY-r.top)*100/r.height:50
    enlarged=!enlarged
    v.style.transformOrigin=x+'% '+y+'%'
    v.style.transform=enlarged?'scale(3)':'none'
    v.style.cursor=enlarged?'zoom-out':'zoom-in'
    $('zoom').innerHTML=icon(enlarged?'shrink':'zoom',17)+(enlarged?'Reset zoom':'Tap to zoom')
    $('zoom').setAttribute('aria-label',enlarged?'Reset zoom':'Zoom in on the video')
  }
  v.addEventListener('click',zoom)
  function mark(){
    if(!ready||pending)return
    if(!v.paused){current=frameTime(frameAt(v.currentTime));v.pause()}
    if(start==null) {
      if(current+.08*factor>duration){$('timingError').textContent='Choose an earlier frame so the bounce is visible.';return}
      start=current
      if(enlarged)zoom()
      seekTo(demo?1.65:Math.min(duration,start+.45*factor))
      render();return
    }
    const dt=(current-start)/factor
    if(dt<.08 || dt>4){
      $('timingError').textContent='Check that the bounce comes just after contact. For slow motion, check the clip speed.';return
    }
    let frame
    try {
      const c=document.createElement('canvas')
      c.width=Math.min(1280,v.videoWidth); c.height=Math.round(c.width*v.videoHeight/v.videoWidth)
      c.getContext('2d').drawImage(v,0,0,c.width,c.height)
      frame=c
    }catch{}
    const t={start,end:current,source:'video',factor,demo,step:(frameDuration(start)+frameDuration(current))/2}
    const reopen=(p,next,key)=>go('video',{demo,file,pos:p,key,restore:{start:next?null:start,cursor:next?Math.min(duration,current+.65):current,fps,factor,fpsOverride:!index}})
    go('map',{p:pos||initialPosition(),t,frame,key:args.key,from:'video',back:(p,key)=>reopen(p,false,key),another:current+1.1<duration?p=>reopen(p,true):null})
  }
  function act(a,arg) {
    if(!ready)return
    if(a==='play'){
      if(!v.paused){v.pause();return}
      if(current>=duration-step()*1.1)seekTo(0)
      v.play().catch(()=>{if(alive)toast('Use the timeline to step through this clip.')})
    }
    if(a==='stepBy')seekTo(frameTime(frameAt(current)+Number(arg)))
    if(a==='zoom')zoom()
    if(a==='resetHit'){if(enlarged)zoom();seekTo(start);start=null;render()}
    if(a==='jump')seekTo(start==null?1.2:1.65)
    if(a==='mark')mark()
  }
  return {act,guard:()=>!demo&&start!=null?'Your video timing will be discarded.':'',leave(){
    alive=false;clearTimeout(id);clearTimeout(seekTimer);cancelAnimationFrame(raf)
    v.pause();v.removeAttribute('src');v.load()
    if(url)URL.revokeObjectURL(url)
  }}
}
