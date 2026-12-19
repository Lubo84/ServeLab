import {readingLabel,score,tally,sessionPanel,batchDialog} from './practice.js'
import {replay} from './replay.js'
import {btn,icon,seg,xBtn,options} from './ui.js'
import {decodeClip} from './decoder.js'
import {frameIndex} from './timing.js'
import {measure,clamp} from './physics.js'
import {ServeTracker,BallPixels,median} from './vision.js'
import {calibrate,sampleCorners,projectBounce} from './scale.js'
import {canvasOf,trace,clear,Capture,drawMarks,targets,scaleSketch} from './trace.js'

const sec=t=>t.toFixed(3)+' s'
export function trackerView(ctx,args) {
  const {main,$,speed,toast,go}=ctx
  const s=args.session||{file:args.file,demo:!!args.demo,side:args.drill?.side||1,voice:!!args.drill?.voice,drill:args.drill,items:[],factor:1,marks:args.demo?sampleCorners():null}
  const {file,demo}=s, camera=!demo&&!file
  const clipURL=file?URL.createObjectURL(file):null
  const track=new ServeTracker()
  let alive=true,playing=false,scaling=false,active=false,opening=false,stream=null,lock=null,token=0
  let pix,analysis,context,cap,w=0,h=0,schedule=0,raf=0,timeout,openingTimer,fallback=false
  let prevTime=-1,rateSamples=[],lastRate=0,lastResult=-10,lastAttempt=-1,stamps=[],drag=null,wasRunning=false
  let seeking=false,frameNo=0,missed=false,index=null,reader=null,baseTime=null,slowFeed=false
  let scanner=null,fromTime=0,endOfClip=false,overlayDirty=false,scanTick=-1,group=s.group||0
  let all=!!(s.drill&&file),lastPreview=-1
  const finished=()=>s.drill&&score(s.items,s.drill).counted.length>=10
  const label=s.drill?'10-serve challenge':demo?'Demo · Simulated video':camera?'Live camera · Beta':'Video tracking · Beta'
  main.innerHTML=`
    <div class="page-head track-head"><div><span class="eyebrow">${label}</span><h1>${camera?'Track your serve':demo?'Watch it track':'Track a clip'}</h1></div>
      <div class="row">${btn('trackingHelp','Setup','info','plain')}${xBtn('home','Exit tracking')}</div>
    </div>
    <div class="track-layout">
      <div class="track-feed">
        <div class="panel feed-panel">
          <div class="scene" id="scene">
            <video id="lens" playsinline muted preload="auto" disablepictureinpicture></video>
            <canvas id="freeze" hidden></canvas>
            <img id="lastFrame" alt="Flight path over the first bounce frame" hidden>
            <canvas id="overlay" aria-label="Detected ball path"></canvas>
            <div id="feedCover">${icon('frame',48)}<p id="feedCoverText">Opening ${camera?'camera':'video'}…</p></div>
          </div>
          <div class="feed-state"><span id="feedState" role="status">Starting…</span><span id="fpsRead"></span></div>
          <div class="feed-actions" id="feedActions"></div>
        </div>
        <div id="readingStrip"></div>
      </div>
      <div class="panel track-stats pad" id="trackStats"></div>
    </div>
    <div id="sessionLog"></div>
    <div class="foot row spread"><span>${icon('lock',17)} Video stays on your device</span>${btn('method','How speed is calculated','info','plain')}</div>`
  const v=$('lens'),ov=$('overlay'),scene=$('scene'),cover=$('feedCover'),stats=$('trackStats'),frozenCanvas=$('freeze')
  v.muted=true;v.playsInline=true
  function status(label,mode='') {
    if(!alive)return
    const el=$('feedState')
    if(el.textContent!==label)el.textContent=label
    if(el.className!==mode)el.className=mode
  }
  function setCover(title){
    cover.hidden=!title
    $('feedCoverText').textContent=title||''
  }
  function showVideo(){
    $('lastFrame').hidden=true
    ov.hidden=false;frozenCanvas.hidden=true;v.style.visibility='visible'
  }
  function showShot(item){
    if(!item)return
    const img=$('lastFrame')
    img.src=item.shots.full;img.hidden=false
    v.style.visibility='hidden';ov.hidden=true;frozenCanvas.hidden=true
    scene.style.aspectRatio=String(item.aspect)
    scene.style.setProperty('--video-ratio',String(item.aspect))
    scene.classList.toggle('portrait',item.aspect<1)
    setCover('')
  }
  function stopLoop(){
    playing=false;seeking=false
    scanner?.abort();scanner=null
    if(reader){reader.cancel().catch(()=>{});reader=null}
    if(schedule&&v.cancelVideoFrameCallback)v.cancelVideoFrameCallback(schedule)
    cancelAnimationFrame(raf);clearTimeout(timeout)
    schedule=0;raf=0
    v.onseeked=null
    if(!camera)v.pause()
  }
  function release(){
    ++token;stopLoop();clearTimeout(openingTimer)
    opening=false;active=false
    if(stream){
      for(const channel of stream.getTracks()){channel.onended=null;channel.stop()}
      stream=null;v.srcObject=null
    }
    lock?.release().catch(()=>{});lock=null
    cap=null;pix=null
    if(s.voice)window.speechSynthesis?.cancel()
  }
  function actionRow(){
    $('sessionLog').hidden=scaling
    if(scaling){
      $('feedActions').innerHTML=`${btn('undoCorner','Undo','','plain').replace('<button',stamps.length?'<button':'<button disabled')}${btn('cancelScale','Cancel','','secondary sm')}${btn('useScale','Use court','check','primary sm').replace('<button',stamps.length===4?'<button':'<button disabled')}`
      return
    }
    let buttons=''
    if(camera){
      buttons=active||opening?btn('stopCamera',opening?'Cancel':'Stop camera','stop','secondary sm'):btn('startCamera','Open camera','video','primary sm')
      if(active||s.items[0]?.shots.frames&&!opening)buttons+=btn('scale',s.marks?'Recalibrate':'Calibrate court','frame','secondary sm')
      if(!active&&!opening&&!s.items.length)buttons+=btn(s.drill?'importDrill':'import','Import video','upload','secondary sm')
      if(finished())buttons=(s.items.some(o=>!o.key)?btn('jumpSet','Review set','check','primary sm'):btn('challenge','New challenge','spark','primary sm'))+(s.items[0]?.shots.frames?btn('scale','Recalibrate','frame','secondary sm'):'')
    }else{
      buttons=btn('replay',playing?'Restart':demo?'Replay demo':'Scan again','demo','secondary sm')
      if(file&&!playing&&s.items.length&&!endOfClip&&!finished())buttons=btn('findNext','Scan rest','next','primary sm')
      if(file&&playing&&all&&s.items.length)buttons=btn('stopScan','Stop scan','stop','secondary sm')
      if(finished())buttons=s.items.some(o=>!o.key)?btn('jumpSet','Review set','check','primary sm'):btn('challenge','New challenge','spark','primary sm')
      if(!demo&&v.videoWidth&&!(playing&&all&&s.items.length))buttons+=btn('scale',s.marks?'Recalibrate':'Calibrate court','frame','secondary sm')
      if(!playing||!all||!s.items.length)buttons+=btn('manualVideo','Manual review','edit','plain')
    }
    $('feedActions').innerHTML=buttons
  }
  function guide(){
    ctx.modal('Set up live tracking',`<p><b>Film from the side.</b> Set a phone in landscape on a fixed support outside the playing area. Stand back until the player, toss, opposite service box and the start of the rebound all fit. Use bright light and a yellow ball. Keep the phone level.</p>
    <p><b>Calibrate if you can.</b> Mark the four outside corners of the service boxes. This lets the app estimate where the ball landed. If you skip it, the first speed uses a 17.4 m flight. Select the serving side and check the positions when you review.</p>
    <p>Wait until the camera is ready. Serve one ball at a time with a few seconds between serves. Keep the camera still. If it moves or zooms, calibrate again.</p>
    <p>ServeLab looks for the toss, the ball accelerating away from the racquet, then a visible rebound. It infers contact from the change in motion. It can miss a fast or obscured ball. The estimated speed is the average up to the first bounce.</p>
    <p>For a clip, use normal speed with a steady side view and leave a moment before the toss and after the bounce. Use Manual review if the ball gets lost.</p>`)
  }
  function optionsHTML(){
    return `<div class="camera-options">
      <div class="row spread"><b>Serve from</b>${s.drill?'<b class="lime">'+(s.side===1?'Deuce':'Ad')+'</b>':seg('camSide',[[1,'Deuce'],[-1,'Ad']],s.side,'Serving side')}</div>
      <div class="small">${s.side===1?'Right':'Left'} of centre, facing the net</div>
      ${camera?`<label class="switch">${icon('sound',20)} Read speeds aloud<input id="say" type="checkbox" ${s.voice?'checked':''}></label>`:''}
      ${file?`<label>Original video speed<select id="clipFactor">${options([[1,'Normal speed'],[2,'Plays 2× slower'],[4,'Plays 4× slower'],[8,'Plays 8× slower']],s.factor)}</select></label>`:''}
      </div>`
  }
  function bindOptions(){
    if($('say'))$('say').onchange=e=>{
      s.voice=e.target.checked
      if(!window.speechSynthesis){s.voice=false;e.target.checked=false;toast('Spoken speeds are unavailable.')}
      if(s.voice)speak('Voice on')
      else window.speechSynthesis?.cancel()
    }
    if($('clipFactor'))$('clipFactor').onchange=e=>{
      const value=+e.target.value
      if(s.items.length>1){
        e.target.value=s.factor
        ctx.modal('Rescan this recording?',`<p>Changing the playback speed replaces all unsaved tracks in this clip. Your History stays unchanged.</p><div class="actions">${btn('close','Cancel')}${btn('rescan','Rescan','','primary')}</div>`,a=>{if(a==='rescan'){ctx.close();s.factor=value;restartClip()}})
      }else{s.factor=value;restartClip()}
    }
  }
  function speak(words){
    if(!s.voice||!window.speechSynthesis)return
    try{
      const u=new SpeechSynthesisUtterance(String(words));u.lang='en-AU'
      const voice=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith('en'))
      if(voice)u.voice=voice
      window.speechSynthesis.cancel();window.speechSynthesis.speak(u)
    }catch{}
  }
  function initial(){
    if(scaling)return
    $('readingStrip').innerHTML=''
    if(demo){
      stats.innerHTML=`<div class="row spread"><span class="eyebrow">Tracking demo</span>${icon('frame',24)}</div>
        <h2>Follow the ball</h2><p>The app reads each frame of a simulated serve. The lime trail shows the ball’s flight. The blue section confirms the rebound.</p>
        <div class="timeline"><span id="sHit">Contact</span><span id="sFly">Flight</span><span id="sBounce">Bounce</span></div>
        <p class="small">The demo court is already calibrated. Timing comes from the video.</p>`
    }else{
      stats.innerHTML=`<div class="row spread"><span class="eyebrow">${s.marks?'Court calibrated':'Quick estimate'}</span>${icon('gauge',25)}</div>
      <h2>${s.marks?'Watch for the trail':'Set up side-on'}</h2>
      <p>${s.marks?'Keep the phone still. The app can now map the first bounce.':'Keep the phone still in landscape. Include the toss, hit and first rebound. Use a yellow ball in bright light.'}</p>
      <div class="distance-note">${icon('pin',20)}<span>${s.marks?'Distance uses the mapped bounce and an assumed contact position.':'Assumes a 17.4 m flight. Calibrate to map the actual bounce.'}</span></div>
      ${optionsHTML()}
      ${!camera?`<p class="small">Check the original video speed. Slow-motion files need a correction.</p>`:''}`
    }
    if(s.drill)stats.insertAdjacentHTML('afterbegin',tally(ctx,s))
    bindOptions();log()
  }
  function log(){
    const list=$('sessionLog')
    const showList=s.items.length>1||s.items.length===1&&!$('readingStrip').childElementCount
    const summary=!active&&!playing&&!scaling&&s.items.length>1?sessionPanel(ctx,s):''
    list.innerHTML=summary+(!showList?'':`<section class="panel serves"><h3>Tracked serves · ${s.items.length}</h3>
      ${s.items.map((r,i)=>`<div class="mic-reading"><span><b>${r.r.error||r.mode==='outside'?'Check':speed(r.r.kmh)+' '+ctx.unit}</b><small>#${s.items.length-i} · ${readingLabel(r,s.drill)} · ${Math.round(1000*r.dt)} ms</small></span>
      ${r.key?'<span class="ok">Saved</span>':btn('reviewTrack','Review','','secondary sm',i)}
      <button class="icon-btn" data-action="forgetTrack" data-arg="${i}" aria-label="Dismiss reading">${icon('x',18)}</button></div>`).join('')}</section>`)
  }
  function display(item=s.items[0]){
    if(!item)return initial()
    const {r,mode,sensitive,hitTime,endTime,shots,t}=item
    const mapped=mode==='mapped'||mode==='checked',outside=mode==='outside'
    const label=mode==='checked'?'Reviewed position':mapped?'Mapped bounce':outside?'Check bounce':'Assumed distance'
    const valid=!r.error&&!outside
    const warning=!valid||sensitive||!t.precise||!mapped
    const check=mode==='checked'?'Saved using your reviewed positions.':outside?'The bounce falls outside the calibrated area. Check the court and mark the landing point.':r.error?'The timing or distance looks unusual. Check the flight.':!mapped?'Speed assumes a 17.4 m flight. Confirm the bounce on the court before saving.':sensitive?'A small change in the image moves the landing point substantially. Check your bounce.':!t.precise?'Fewer clear frames. Check the contact and bounce before saving.':'Distance uses the mapped bounce and an assumed contact position.'
    stats.innerHTML=`
      <div class="row spread"><span class="eyebrow">${!valid?'Check this track':active?'Last serve · Average':'Average serve speed'}</span>${icon('gauge',24)}</div>
      ${valid?`<div class="speed"><strong>${speed(r.kmh)}</strong><b>${ctx.unit}</b></div>`:''}
      ${tally(ctx,s)}
      <div class="row track-badges"><span class="${warning?'warn':'lime'}">${label}</span><span>${t.samples} ball positions</span></div>
      <div class="result-grid"><span><b>${valid?r.distance.toFixed(2)+' m':'—'}</b>Distance</span><span><b>${Math.round(1000*item.dt)} ms</b>Flight time</span><span><b>${valid?speed(r.slow)+'–'+speed(r.fast):'—'}</b>Range · ${ctx.unit}</span></div>
      <p class="small">${demo?'Simulated video. ':''}${check}</p>
      ${valid?`<details class="range-help"><summary>What does the range mean?</summary><p class="small">The range shows how speed changes if distance shifts by half a metre and timing by about ${Math.round(1000*r.delta)} ms. It doesn’t cover a missed hit, a false bounce or all position errors.</p></details>`:''}
      ${demo?btn('track','Use live camera','video','primary wide'):item.key?'<p class="ok">Saved in History</p>':btn('reviewTrack','Review & save','pin','primary wide',s.items.indexOf(item))}
      ${!demo&&camera&&active?`<p class="small">Keep serving. Stop the camera to see your session.</p>${optionsHTML()}`:''}
      ${file?`<div class="camera-options"><label>Original video speed<select id="clipFactor">${options([[1,'Normal speed'],[2,'Plays 2× slower'],[4,'Plays 4× slower'],[8,'Plays 8× slower']],s.factor)}</select></label></div>`:''}`
    $('readingStrip').innerHTML=`<div class="contact-sheet">
        <figure><img src="${shots.contact}" alt="Close-up of the estimated contact"><figcaption><b>Contact</b><span>${sec(hitTime)}</span></figcaption></figure>
        <figure><img src="${shots.bounce}" alt="Close-up of the estimated bounce"><figcaption><b>Bounce</b><span>${sec(endTime)}</span></figcaption></figure>
      </div>${shots.frames?.length?btn('watchReplay','Slow replay','play','secondary wide watch-replay'):''}`
    bindOptions()
  }
  function message(title,copy){
    stats.innerHTML=`<span class="eyebrow">No reading</span><h2>${title}</h2><p>${copy}</p>
      <div class="recovery">${camera?btn(s.drill?'recordDrill':'record','Record a clip','video','primary wide'):btn('manualVideo','Mark frames manually','frame','primary wide')}
        ${camera?btn('trackDemo','Try demo','demo','plain lime'):btn('import','Change video','upload','plain lime')}</div>`
  }
  function failed(note){
    if(!alive)return
    release();scaling=false;scene.classList.remove('calibrating')
    if(camera){s.marks=null;log()}
    status(camera?'Camera off':'Video unavailable')
    setCover(camera?'Camera unavailable':'Couldn’t play this video')
    actionRow()
    message(camera?'Try a video clip':'Try another format',note)
  }
  function dimensions(){
    if(!v.videoWidth||!v.videoHeight)return false
    const ratio=v.videoHeight/v.videoWidth
    const width=Math.min(v.videoWidth,Math.round(960/Math.max(1,ratio)))
    w=width;h=Math.round(w*ratio)
    scene.style.aspectRatio=w+'/'+h
    scene.style.setProperty('--video-ratio',String(w/h))
    scene.classList.toggle('portrait',h>w)
    ov.width=w;ov.height=h
    analysis=canvasOf(w,h);context=analysis.getContext('2d',{willReadFrequently:true,alpha:false})
    return true
  }
  function resetTrack(){
    track.reset()
    pix=new BallPixels(w,h);cap=new Capture(w,h)
    rateSamples=[];baseTime=null;slowFeed=false;prevTime=-1;lastResult=-10;lastAttempt=-1;missed=false
    $('fpsRead').textContent='';lastRate=0
    clear(ov)
  }
  function readyText(){
    if(s.drill&&!s.marks)return 'Calibrate to begin'
    if(camera&&slowFeed)return 'Low frame rate. Try recording a clip.'
    return h>w?'Turn the phone sideways for a wider view':camera?'Ready to serve':demo?'Reading demo frames':'Looking for a serve'
  }
  function complete(found){
    const map=projectBounce(found,s.marks,s.side),shots=cap.snapshots(found)
    const t={source:'track',demo,mode:map.mode,samples:found.count,precise:found.precise,
      start:found.hit.t*s.factor,end:found.bounce.t*s.factor,step:Math.max(found.step,found.largest*.75)*s.factor,factor:s.factor}
    const r=measure(map.p,t)
    const item={...map,r,t,found,group,at:Date.now(),dt:found.bounce.t-found.hit.t,hitTime:found.hit.t,endTime:found.bounce.t,aspect:w/h,shots}
    if(s.items.length)s.items[0].shots.frames=null
    s.items.unshift(item)
    if(file&&v.duration-found.bounce.t*s.factor<.97*s.factor)endOfClip=true
    lastResult=prevTime;missed=false
    if(file&&all&&!finished()&&!endOfClip){
      actionRow()
      stats.innerHTML=`<div class="eyebrow">Scanning recording</div><h2>${s.items.length} tracked so far</h2>${tally(ctx,s)}
        <p>${!r.error&&map.mode!=='outside'?speed(r.kmh)+' '+ctx.unit+' · ':''}${Math.round(item.dt*1000)} ms in flight</p><p class="small">Stop the scan at any time to review the serves found so far.</p>`
      $('sessionLog').hidden=true
      status('Looking for the next serve','locked')
      return
    }
    if(!camera){stopLoop();showShot(item);actionRow()}
    if(camera&&finished()){
      stopCamera('Set complete · 10 mapped serves')
      const n=score(s.items,s.drill).hits.length
      speak('Set complete. '+n+' out of ten.')
      return
    }
    status(finished()?'Set complete · 10 mapped serves':'Contact and bounce detected','locked')
    display(item);log()
    if(camera&&!r.error&&map.mode!=='outside'){
      const units=ctx.unit==='mph'?'miles per hour':'kilometres per hour'
      const verdict=s.drill?(r.inBox?(r.kmh>=s.drill.target?'Point. ':'In. '):'Fault. '):map.mode==='assumed'?'Rough estimate. ':''
      speak(verdict+speed(r.kmh)+' '+units)
    }
  }
  function evaluate(t,src=v){
    if(camera&&Number.isFinite(t)){
      if(baseTime===null)baseTime=t
      t-=baseTime
    }
    if(!Number.isFinite(t)||t<0||prevTime>=0&&t-prevTime<.001||!playing||!pix||v.readyState<2)return
    if(prevTime>=0){
      rateSamples.push(t-prevTime)
      if(rateSamples.length>24)rateSamples.shift()
      if(rateSamples.length>3&&t>lastRate+.24) {
        const rate=Math.round(1/median(rateSamples))
        $('fpsRead').textContent=rate+(seeking&&!index&&!demo?' scans/s':' fps')
        slowFeed=rate<18;lastRate=t
      }
    }
    prevTime=t
    if(camera&&s.drill&&!s.marks){status(readyText(),'uncertain');return}
    const rotation=scanner&&src!==v?index.plan.rotation:0
    if(rotation){
      context.save()
      context.translate(w/2,h/2)
      context.rotate(rotation*Math.PI/2)
      const [dw,dh]=rotation%2?[h,w]:[w,h]
      context.drawImage(src,-dw/2,-dh/2,dw,dh)
      context.restore()
    }else context.drawImage(src,0,0,w,h)
    if(scanner&&t-lastPreview>.06){
      if(frozenCanvas.hidden){frozenCanvas.width=w;frozenCanvas.height=h;frozenCanvas.hidden=false}
      frozenCanvas.getContext('2d').drawImage(analysis,0,0)
      lastPreview=t
    }
    const raw=context.getImageData(0,0,w,h)
    const det=pix.read(raw.data,track.region(t),true)
    cap.frame(analysis,t)
    if(det.shake>.24&&!demo){
      s.group=++group
      clear(ov);overlayDirty=false
    }
    if(det.shake>.24&&s.marks&&!demo){
      if(file&&s.drill){
        stopLoop();s.marks=null;showVideo()
        if(s.items.length){showShot(s.items[0]);display();log()}
        else message('Camera moved','Use a steady recording for a challenge, or try manual review.')
        status('View changed · Scan stopped','uncertain');endOfClip=true;actionRow();return
      }
      s.marks=null;actionRow();toast('View changed. Calibrate again for mapped bounces.')
      initial()
    }
    const {result,path,message:reason}=track.push(t,det)
    if(result){overlayDirty=true;trace(ov,path,result);complete(result);return}
    if(path){
      cap.follow(path)
      lastAttempt=t;overlayDirty=true;trace(ov,path)
      status('Tracking ball','locked')
      if(demo&&$('sHit')){$('sHit').className='seen';$('sFly').className='seen'}
      return
    }
    if(t-lastResult<(camera?2.25:.36))return
    if(reason){status(reason,'uncertain');missed=true}
    else if(t-lastAttempt>.25)status(readyText(),h>w||camera&&slowFeed?'uncertain':'locked')
    if(overlayDirty&&t-lastAttempt>.22){clear(ov);overlayDirty=false}
    if(file&&playing&&t>scanTick+.18){
      scanTick=t
      $('feedState').textContent='Scanning · '+Math.min(99,Math.floor(100*t*s.factor/v.duration))+'%'
    }
  }
  function analyse(t){
    try{evaluate(t)}
    catch(err){console.error('Tracking interrupted',err);failed('This browser could not read the video frames. Try the original MP4 or manual timing.')}
  }
  function cycle(){
    if(!alive||!playing||scaling)return
    if(v.requestVideoFrameCallback){
      schedule=v.requestVideoFrameCallback((now,meta)=>{
        if(!playing||!alive||scaling)return
        analyse(meta.mediaTime/s.factor)
        cycle()
      })
    }else{
      raf=requestAnimationFrame(()=>{
        if(!playing||!alive||scaling)return
        analyse(v.currentTime/s.factor)
        cycle()
      })
    }
  }

  // A camera frame carries its own capture timestamp. When the API is
  // available, read it directly rather than waiting for the display to paint.
  // Browsers without this API use the inline video's frame callbacks.
  async function cameraLoop(){
    if(!window.MediaStreamTrackProcessor){cycle();return}
    let current
    try{
      const proc=new window.MediaStreamTrackProcessor({track:stream.getVideoTracks()[0],maxBufferSize:3})
      current=reader=proc.readable.getReader()
      while(playing&&alive&&current===reader){
        const {value:frame,done}=await current.read()
        if(current!==reader||!playing||!alive){frame?.close();return}
        if(done)break
        try{
          if(!Number.isFinite(frame.timestamp))throw Error('Missing frame timestamp')
          evaluate(frame.timestamp/1e6,frame)
        }finally{frame.close()}
      }
    }catch{/* Unavailable or unreadable camera frames. Use the video element. */}
    if(current!==undefined&&reader!==current)return
    if(reader){reader.cancel().catch(()=>{});reader=null}
    if(!playing||!alive||!active||scaling)return
    resetTrack();cycle()
  }

  async function startCamera(){
    if(active||opening)return
    if(!navigator.mediaDevices?.getUserMedia){
      failed('Open the link directly in Safari or Chrome to use the camera. You can also record with your phone and import the video.');return
    }
    const id=++token
    s.group=++group;s.marks=null;opening=true;scaling=false
    showVideo();setCover('Allow camera access to start')
    status('Opening camera');actionRow();initial()
    try{
      const input=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:60}},audio:false})
      if(!alive||token!==id){input.getTracks().forEach(tr=>tr.stop());return}
      stream=input
      v.srcObject=stream
      stream.getVideoTracks()[0].onended=()=>{if(id===token)stopCamera('Camera disconnected')}
      await v.play()
      if(token!==id||!alive)return
      if(!dimensions())throw Error('No video')
      active=true;opening=false;playing=true
      setCover('');resetTrack();actionRow();status(readyText());cameraLoop()
      if(navigator.wakeLock)navigator.wakeLock.request('screen').then(l=>{if(id!==token)l.release();else lock=l}).catch(()=>{})
    }catch(e){
      if(id!==token||!alive)return
      failed(e.name==='NotAllowedError'?'Camera access is blocked. Open this site in Safari or Chrome and allow the camera, or import a clip.':e.name==='NotFoundError'?'This browser has no camera. Use a phone or import a clip to track a serve.':'Close other camera apps and try again. You can also import the original video.')
    }
  }
  function stopCamera(note='Camera off'){
    release();scaling=false;s.marks=null;scene.classList.remove('calibrating')
    if(!alive)return
    if(s.items.length){showShot(s.items[0]);display();log()}
    else{clear(ov);setCover(note);initial()}
    $('fpsRead').textContent=''
    actionRow();status(note)
  }
  function clipEnded(){
    if(!alive||!playing||camera)return
    stopLoop();endOfClip=true;frozenCanvas.hidden=true
    if(s.items.length){
      showShot(s.items[0]);display();log();actionRow();status('End of video · Last serve shown');return
    }
    status('No complete track','uncertain');actionRow()
    message('No clear bounce',missed?'The ball disappeared before the first rebound. Try manual review to pinpoint it.':'Use a bright, steady side view with the full toss and first rebound visible. Check the original video speed or mark the frames manually.')
    if(file){stats.insertAdjacentHTML('beforeend',optionsHTML());bindOptions()}
  }
  // Advance short recordings one frame at a time. Some phones can decode a
  // file much faster than they can display and analyse its frames together.
  // Use the source presentation timestamps, even for variable frame rates.
  function scanFrames(){
    const rate=demo?60:60/s.factor
    const times=index?.times
    const at=i=>times?(times[i]??v.duration):i/rate
    frameNo=times?Math.max(0,times.findIndex(t=>t>=fromTime)):Math.ceil(rate*fromTime)
    seeking=true
    const next=()=>{
      if(!alive||!playing||!seeking||scaling)return
      const t=at(frameNo)
      if(t>=v.duration-.0001){clipEnded();return}
      v.currentTime=t+Math.min(v.duration-t,at(frameNo+1)-t)*.4
    }
    v.onseeked=()=>{
      if(!alive||!seeking||!playing||scaling)return
      const current=at(frameNo)
      analyse(current/s.factor)
      if(!playing)return
      frameNo++
      if(times){
        while(frameNo<times.length-1&&(at(frameNo)-current)/s.factor<1/70)frameNo++
      }
      timeout=setTimeout(next,demo?17:0)
    }
    next()
  }
  async function quickScan(){
    const op=scanner=new AbortController()
    let last=-1
    const guard=setTimeout(()=>{
      if(scanner===op){op.abort();scanner=null;normalScan()}
    },4000)
    let ok=false
    try{
      ok=await decodeClip(file,index.plan,fromTime,op.signal,(time,src)=>{
        if(!alive||!playing||scanner!==op||time>=v.duration||time-last<s.factor/70)return
        clearTimeout(guard)
        last=time
        evaluate(time/s.factor,src)
      })
    }catch{/* Keep the seek-based scanner available. */}
    clearTimeout(guard)
    if(!alive||!playing||op.signal.aborted||scanner!==op)return
    scanner=null
    if(ok&&last>=0)clipEnded()
    else normalScan()
  }
  function restartClip(next=false){
    if(!alive||!v.videoWidth||camera)return
    lastPreview=-1
    fromTime=next&&s.items.length?s.items[0].t.end+.38*s.factor:0
    endOfClip=false
    stopLoop();showVideo();setCover('')
    if(!next)s.items=[]
    dimensions();resetTrack();playing=true;scanTick=-1;actionRow();initial()
    status(readyText(),'locked')
    if(file&&index?.plan&&globalThis.VideoDecoder){quickScan();return}
    normalScan()
  }
  function normalScan(){
    if(!alive||!v.videoWidth||camera)return
    if(s.items.length&&all&&prevTime>fromTime/s.factor){
      fromTime=s.items[0].t.end+.38*s.factor
    }
    showVideo();resetTrack();scanTick=-1
    if(demo||Number.isFinite(v.duration)&&(v.duration-fromTime)/s.factor<=25){scanFrames();return}
    v.playbackRate=s.factor>1?1:.5
    v.currentTime=fromTime
    const id=++token
    v.play().then(()=>{if(id===token&&playing&&alive&&!scaling)cycle()}).catch(e=>{
      if(id!==token||!alive||!playing||scaling)return
      stopLoop();status('Tap Scan again to start');actionRow()
    })
  }
  function loadClip(){
    v.onloadeddata=async()=>{
      if(!alive||!v.videoWidth)return
      clearTimeout(openingTimer)
      if(file)index=await frameIndex(file,v.duration,true)
      if(!alive)return
      if(s.drill&&!s.marks&&!s.items.length){
        dimensions();setCover('');startScale();return
      }
      if(args.session&&s.items.length){
        dimensions();showShot(s.items[0]);display();log();actionRow();status('Track ready','locked')
      }else restartClip()
    }
    v.onerror=()=>{
      if(!alive)return
      if(demo&&!fallback){fallback=true;v.src='assets/sample.webm';return}
      failed('Use a short H.264 MP4 or try measuring by frame numbers from the original video.')
    }
    v.onended=clipEnded
    openingTimer=setTimeout(()=>{if(alive&&v.readyState<2)failed('No readable video frames arrived. Try a shorter MP4 or manual timing.')},20000)
    v.src=demo?'assets/sample.mp4':clipURL
  }
  function updateScale(error=''){
    const n=stamps.length
    status(n===4?'Check the four corners':(n+1)+' of 4 · Tap the '+targets[n]+' corner')
    stats.innerHTML=`<span class="eyebrow">Court calibration</span>
      <h2>${n<4?'Tap the '+targets[n]+' corner':'Check the outline'}</h2>
      ${scaleSketch(n)}
      <p class="small">Mark where the two service lines meet the singles sidelines. Far means furthest from the phone. Ignore the doubles alleys.</p>
      <p class="small">Drag to magnify, then release. ${s.items.length?'This will update unsaved tracks from this view. Only apply if the phone stayed still.':''}</p>
      ${error?'<p class="error" role="alert">'+error+'</p>':''}`
    actionRow();drawMarks(ov,stamps)
  }
  function startScale(){
    const prior=s.items[0]
    const priorFrame=prior?.shots.frames?.reduce((best,e)=>!best||Math.abs(e.t-prior.endTime)<Math.abs(best.t-prior.endTime)?e:best,null)?.c
    const src=!playing&&priorFrame?priorFrame:scanner&&prevTime>=0?analysis:v
    if(src===v&&(!v.videoWidth||v.readyState<2)){toast('Wait for a clear video frame, then try again.');return}
    if(src!==v&&!w){
      w=960;h=Math.round(w/prior.aspect);ov.width=w;ov.height=h
    }
    wasRunning=playing;stopLoop();scaling=true;stamps=[];drag=null;showVideo()
    frozenCanvas.width=w;frozenCanvas.height=h
    frozenCanvas.getContext('2d').drawImage(src,0,0,w,h)
    frozenCanvas.hidden=false;scene.classList.add('calibrating')
    $('readingStrip').innerHTML='';$('fpsRead').textContent=''
    updateScale();window.scrollTo(0,0)
  }
  function doneScale(apply){
    if(apply){
      try{calibrate(stamps)}catch(e){updateScale(e.message);return}
      s.marks=stamps.slice()
    }
    scaling=false;scene.classList.remove('calibrating');drag=null;frozenCanvas.hidden=true;clear(ov);window.scrollTo(0,0)
    // Calibration changes geometry only. Keep observations and timings.
    if(apply&&s.items.length){
      const batch=active?group:s.items[0].group
      for(const item of s.items){
        if(item.key||item.group!==batch)continue
        const map=projectBounce(item.found,s.marks,item.p.side)
        Object.assign(item,map,{sensitive:!!map.sensitive,r:measure(map.p,item.t)})
        item.t.mode=map.mode
      }
    }
    if(file&&s.drill&&!s.marks&&!s.items.length){go('home');return}
    if(camera&&active&&finished()){stopCamera('Set complete');return}
    if(camera&&active){
      resetTrack();playing=true;status(readyText());cameraLoop()
      if(apply&&s.drill)speak('Ready to serve')
      if(s.items.length&&s.items[0].group===group){display();log()}else initial()
      actionRow()
    }else if(!wasRunning&&s.items.length){
      showShot(s.items[0]);display();actionRow();log();status('Track ready','locked')
    }else restartClip(s.items.length>0)
  }
  function getMark(e){
    const box=ov.getBoundingClientRect()
    return {x:clamp((e.clientX-box.left)/box.width,0,1),y:clamp((e.clientY-box.top)/box.width,0,h/w)}
  }
  ov.onpointerdown=e=>{
    if(!scaling||!e.isPrimary||stamps.length===4)return
    drag=e.pointerId;ov.setPointerCapture?.(drag)
    drawMarks(ov,stamps,getMark(e),frozenCanvas)
  }
  ov.onpointermove=e=>{if(scaling&&drag===e.pointerId)drawMarks(ov,stamps,getMark(e),frozenCanvas)}
  ov.onpointerup=e=>{
    if(!scaling||drag!==e.pointerId)return
    stamps.push(getMark(e));drag=null;updateScale()
  }
  ov.onpointercancel=()=>{drag=null;if(scaling)updateScale()}
  function review(item){
    if(!item)return
    const still=document.createElement('img')
    still.src=item.shots.full;still.alt='Tracked path from contact to bounce';still.className='traced-still'
    go('map',{p:item.p,t:item.t,key:item.key,from:'track',frame:still,
      back:()=>go('track',{session:s}),unreviewed:()=>s.items.filter(o=>!o.key).length,
      onSave:(p,key)=>{Object.assign(item,{p:{...p},key,r:measure(p,item.t),mode:'checked'})}})
  }
  const hide=()=>{if(document.hidden&&camera&&(active||opening))stopCamera('Camera stopped while away')}
  document.addEventListener('visibilitychange',hide)
  v.onresize=()=>{
    if(!active||!v.videoWidth||Math.abs(v.videoHeight/v.videoWidth-h/w)<.015)return
    s.group=++group;s.marks=null;scaling=false;scene.classList.remove('calibrating');showVideo();stopLoop()
    dimensions();resetTrack();playing=true;cameraLoop();actionRow();initial()
    toast('View changed. Calibrate again for mapped bounces.')
  }
  initial()
  if(camera){
    if(args.session)stopCamera(finished()?'Set complete':'Camera off')
    else {if(s.voice)speak('Calibrate the court to begin.');startCamera()}
  }else loadClip()
  log()
  function guard(){
    if(!demo&&s.items.some(o=>!o.key))return 'Unsaved tracks will be discarded.'
    if(active||opening)return 'Leaving stops the camera.'
    return ''
  }
  return {guard,leave(){
      alive=false;release();document.removeEventListener('visibilitychange',hide)
      v.onerror=v.onloadeddata=v.onresize=v.onended=null
      v.removeAttribute('src');v.load()
      if(clipURL)URL.revokeObjectURL(clipURL)
    },onUnit(){
      if(!scaling&&s.items.length&&$('readingStrip').childElementCount)display()
      log()
    },act(a,val) {
      if(a==='trackingHelp')guide()
      if(a==='batch')batchDialog(ctx,s,()=>{display();actionRow();log()})
      if(a==='recordDrill'||a==='importDrill')ctx.pick(a==='recordDrill'?'record':'import',{...s.drill,voice:false})
      if(a==='watchReplay'&&s.items[0])replay(ctx,s.items[0])
      if(a==='startCamera')startCamera()
      if(a==='stopCamera')stopCamera()
      if(a==='replay'){
        if(s.items.length>1&&s.items.some(i=>!i.key)){
          ctx.modal('Scan again?',`<p>Starting again will replace your unsaved tracks for this recording.</p><div class="actions">${btn('close','Cancel')}${btn('resetClip','Scan again','','primary')}</div>`,a=>{if(a==='resetClip'){ctx.close();restartClip()}})
        }else restartClip()
      }
      if(a==='findNext'){all=true;restartClip(true)}
      if(a==='stopScan'&&s.items.length){
        stopLoop();showShot(s.items[0]);actionRow();display();log();status('Scan paused')
      }
      if(a==='jumpSet')$('sessionLog').scrollIntoView({block:'start'})
      if(a==='scale')startScale()
      if(a==='useScale')doneScale(true)
      if(a==='cancelScale')doneScale(false)
      if(a==='undoCorner'){stamps.pop();updateScale()}
      if(a==='reviewTrack')review(s.items[+val])
      if(a==='forgetTrack'&&!scaling){
        s.items.splice(+val,1)
        if(s.items.length){display();if(!playing)showShot(s.items[0])}
        else if(active){initial();clear(ov)}
        else stopCamera()
        log();actionRow()
      }
      if(a==='camSide'){
        s.side=+val
        if(!camera&&s.items[0]&&!s.items[0].key){
          const item=s.items[0]
          if(item.mode==='assumed')item.p.bx=-2*s.side
          item.p.side=s.side;item.r=measure(item.p,item.t)
          display()
        }else document.querySelectorAll('[data-action="camSide"]').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.arg===s.side))
        const caption=document.querySelector('.camera-options .small')
        if(caption)caption.textContent=(s.side===1?'Right':'Left')+' of centre, facing the net'
      }
      if(a==='manualVideo'){
        const item=s.items[0]
        const open=()=>go('video',{file,demo,restore:{cursor:item?.t.start||0,factor:s.factor}})
        if(s.items.length>1&&s.items.some(i=>!i.key)){
          ctx.modal('Switch to manual review?',`<p>Unsaved tracks from this clip will be discarded. You can save the set first.</p><div class="actions">${btn('close','Stay')}${btn('changeMode','Switch','','secondary')}</div>`,a=>{if(a==='changeMode')open()})
        }else open()
      }
    }}
}
