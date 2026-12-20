import {findCourt} from './lines.js'
import {clearTrack,canAutoSave,readingLabel,score,tally,sessionPanel,batchDialog} from './practice.js'
import {called} from './courtside.js'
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
  const tutorial=!!args.tutorial
  const {file,demo}=s, camera=!demo&&!file
  const clipURL=file?URL.createObjectURL(file):null
  const track=new ServeTracker()
  let alive=true,playing=false,scaling=false,active=false,opening=false,stream=null,lock=null,token=0
  let pix,analysis,context,cap,w=0,h=0,schedule=0,raf=0,timeout,openingTimer,fallback=false
  let prevTime=-1,rateSamples=[],lastRate=0,lastResult=-10,lastAttempt=-1,stamps=[],drag=null,wasRunning=false
  let seeking=false,frameNo=0,missed=false,index=null,reader=null,baseTime=null,slowFeed=false
  let scanner=null,fromTime=0,endOfClip=false,overlayDirty=false,scanTick=-1,group=s.group||0
  let all=!!file,lastPreview=-1,suggested=false
  s.origin??={forward:.5,lateral:1}
  let draft
  const finished=()=>s.drill&&score(s.items,s.drill).counted.length>=10
  const label=tutorial?'Setup · Demo':s.drill?'10-serve challenge':demo?'Serve demo':camera?'Live practice':'Video review'
  main.innerHTML=`
    <div class="page-head track-head"><div class="measure-heading">${xBtn('home','Exit tracking')}<h1>${label}</h1></div>
      <div class="row session-tools">
        ${camera?'<button id="board-toggle" class="board-toggle" aria-pressed="false" data-action="bigScreen" hidden>Scoreboard</button>':''}
        ${camera?`<button id="announce" class="announcer" data-action="announce" aria-pressed="${s.voice}" aria-label="Read speeds aloud"></button>`:''}
        <button data-action="switchUnits" class="track-unit" aria-label="Change speed units">${ctx.unit}</button>
        ${camera?btn('placement','Setup','help','plain'):btn('trackingHelp','Help','help','plain')}
      </div>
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
        </div>
        <div id="readingStrip"></div>
      </div>
      <div class="track-side">
        <div class="track-stats" id="trackStats"></div>
        <div class="feed-actions" id="feedActions"></div>
      </div>
    </div>
    ${camera?'<section id="board" aria-label="Scoreboard" hidden></section>':''}
    <div id="sessionLog"></div>
    <div class="foot row spread"><span>${icon('lock',17)} Video stays on your device</span>${btn('method','How speed is calculated','info','plain')}</div>`
  const v=$('lens'),ov=$('overlay'),scene=$('scene'),cover=$('feedCover'),stats=$('trackStats'),frozenCanvas=$('freeze')
  v.muted=true;v.playsInline=true
  function audioState(){
    if(!$('announce'))return
    $('announce').setAttribute('aria-pressed',String(s.voice))
    $('announce').innerHTML=icon(s.voice?'sound':'muted',19)+(s.voice?'Sound on':'Sound off')
  }
  audioState()
  let boardOpen=false
  function largeResult(){
    if(!boardOpen)return
    const item=s.items[0]?.group===group?s.items[0]:null
    const valid=item&&!item.r.error&&item.mode!=='outside'
    const rough=item?.mode==='assumed'
    const warning=valid&&item.mode!=='checked'&&(item.sensitive||item.nearLine||!item.t.precise)
    const words=!item?'Serve when ready':!valid?'Check the track':rough?'Assumes 17.4 m':warning?(item.nearLine?'Check line':'Check bounce'):readingLabel(item,s.drill)
    const cls=(!valid&&item||rough||warning||valid&&!item.r.inBox)?'warn':'lime'
    const drill=s.drill?score(s.items,s.drill):null
    const label=drill?drill.hits.length+' pts · '+drill.counted.length+'/10':s.items.length?'Serve '+s.items.length:'Live camera'
    $('board').innerHTML=`<div class="big-output" role="status"><strong class="${cls}">${valid?speed(item.r.kmh):'–'}</strong><b>${ctx.unit}<small>avg</small></b></div>
        <div class="board-info"><span>${label}</span><b class="${cls}">${words}</b>
        <small>Practice estimate${item?.key?ctx.persistent?' · Saved':' · This visit':''}</small>
        <small id="board-status">${$('feedState').textContent}</small>
        ${btn('stopCamera','Stop','stop','secondary sm')}</div>`
  }
  function switchBoard(on){
    if(!camera)return
    boardOpen=on
    $('board').hidden=!on
    main.classList.toggle('show-board',on)
    const layout=main.querySelector('.track-layout')
    layout.inert=on
    if(on)layout.setAttribute('aria-hidden','true')
    else layout.removeAttribute('aria-hidden')
    $('board-toggle').setAttribute('aria-pressed',String(on))
    $('board-toggle').textContent=on?'Camera view':'Scoreboard'
    if(on){largeResult();window.scrollTo(0,0)}
  }
  function status(label,mode='') {
    if(!alive)return
    const el=$('feedState')
    if(el.textContent!==label){
      el.textContent=label
      if(boardOpen&&$('board-status'))$('board-status').textContent=label
    }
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
    if(camera){
      $('board-toggle').hidden=scaling||!active||!!(s.drill&&!s.marks)
      if(boardOpen&&$('board-toggle').hidden)switchBoard(false)
    }
    main.classList.toggle('setting-court',scaling)
    main.classList.toggle('shooting',active)
    main.classList.toggle('scanning',!camera&&playing)
    main.classList.toggle('in-drill',!!s.drill)
    if(scaling){
      $('feedActions').innerHTML=`${btn('undoCorner',suggested?'Manual':'Undo','','plain').replace('<button',stamps.length?'<button':'<button disabled')}${btn('cancelScale','Cancel','','secondary sm')}${btn('useScale',tutorial?'Try serve':'Use court','check','primary sm').replace('<button',stamps.length===4?'<button':'<button disabled')}`
      return
    }
    let buttons=''
    if(camera){
      buttons=active||opening?btn('stopCamera',opening?'Cancel':'Stop','stop','secondary sm'):btn('startCamera','Open camera','video','primary sm')
      if(active||s.items[0]?.shots.frames&&!opening&&!s.items[0].key)buttons+=btn('scale',s.marks?'Reset court':'Set court','frame',s.marks?'secondary sm':active?'primary sm':'secondary sm')
      if(!active&&!opening&&!s.items.length)buttons+=btn(s.drill?'importDrill':'import','Import video','upload','secondary sm')
      if(finished())buttons=(s.items.some(o=>!o.key)?btn('jumpSet','Review set','check','primary sm'):btn('challenge','New challenge','spark','primary sm'))+(s.items[0]?.shots.frames?btn('scale','Reset court','frame','secondary sm'):'')
    }else{
      buttons=btn('replay',playing?'Restart':demo?'Replay demo':'Scan again','demo','secondary sm')
      if(file&&!playing&&s.items.length&&!endOfClip&&!finished())buttons=btn('findNext','Scan rest','next','primary sm')
      if(file&&playing&&all&&s.items.length)buttons=btn('stopScan','Stop scan','stop','secondary sm')
      if(finished())buttons=s.items.some(o=>!o.key)?btn('jumpSet','Review set','check','primary sm'):btn('challenge','New challenge','spark','primary sm')
      if(!demo&&v.videoWidth&&!(playing&&all&&s.items.length)&&(!s.items.length||s.items.some(i=>!i.key)))buttons+=btn('scale',s.marks?'Reset court':'Set court','frame','secondary sm')
      if(!demo&&!s.items.length&&!playing)buttons+=btn('manualVideo','Manual review','edit','plain')
      if(demo||file&&playing&&!all)buttons=''
      if(file&&!playing&&s.items.length&&endOfClip&&!finished())buttons=buttons.replace(btn('replay','Scan again','demo','secondary sm'),'')
    }
    $('feedActions').innerHTML=buttons
  }
  function guide(){
    ctx.modal('Set up live tracking',`<p><b>Film from the side.</b> Set a phone in landscape on a fixed support outside the playing area. Stand back until the player, toss, opposite service box and the start of the rebound all fit. Use bright light and a yellow ball. Keep the phone level.</p>
    <p><b>Calibrate if you can.</b> Check the four suggested corners of the service boxes or mark them manually. This lets the app estimate where the ball landed. If you skip it, the first speed uses a 17.4 m flight. Select the serving side and check the positions when you review.</p>
    <p>Wait until the camera is ready. Serve one ball at a time with a few seconds between serves. Keep the camera still. If it moves or zooms, calibrate again.</p>
    <p>ServeLab looks for the toss, the ball accelerating away from the racquet, then a visible rebound. It infers contact from the change in motion. It can miss a fast or obscured ball. The estimated speed is the average up to the first bounce.</p>
    <p>For a clip, use normal speed with a steady side view and leave a moment before the toss and after the bounce. Use Manual review if the ball gets lost.</p>`)
  }
  function optionsHTML(){
    return `<div class="camera-options">
      <div class="row spread"><b>Serve from</b>${s.drill?'<b class="lime">'+(s.side===1?'Deuce':'Ad')+'</b>':seg('camSide',[[1,'Deuce'],[-1,'Ad']],s.side,'Serving side')}</div>
      <div class="small">${s.side===1?'Right':'Left'} of centre, facing the net</div>
      ${file?factorControl():''}</div>`
  }
  function factorControl(){
    return `<label class="recording-speed">Original video speed<select id="clipFactor">${options([[1,'Normal speed'],[2,'Plays 2× slower'],[4,'Plays 4× slower'],[8,'Plays 8× slower']],s.factor)}</select></label>`
  }
  function bindOptions(){
    if($('clipFactor'))$('clipFactor').onchange=e=>{
      const value=+e.target.value
      if($('dialog').open)$('dialog').close()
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
    if(boardOpen)switchBoard(false)
    $('readingStrip').innerHTML=''
    stats.innerHTML=demo?
      `<div class="watching"><span class="eyebrow">Practice video</span><h2>Watch the ball</h2><p>Follow the lime trail from the racquet to the first bounce.</p>
        <div class="timeline"><span id="sHit">Contact</span><span id="sFly">Flight</span><span id="sBounce">Bounce</span></div></div>`:
      camera?`<div class="getting-ready">
       <span class="eyebrow">${s.marks?(s.autoSave?'Court set · Auto-save on':'Court set'):s.drill?'Set court to begin':'Camera setup'}</span>
       <h2>${s.marks?'Ready to serve':'Film from the side'}</h2>
       <p>${s.marks?'Keep the phone still. Leave a few seconds between serves.':'Turn the phone sideways. Fit the toss, hit and first rebound in view.'}</p>
       ${!s.marks?`<div class="court-tip">${icon('frame',19)} <span>${s.drill?'Set the court to start scoring.':'Set the court for placement. Otherwise speed assumes 17.4 m.'}</span></div>`:''}
       ${optionsHTML()}</div>`:
       `<span class="eyebrow">Reading video</span><h2>Finding your serve</h2><p>Looking for the toss, contact and first bounce.</p>${optionsHTML()}`
    if(s.drill&&s.marks)stats.insertAdjacentHTML('afterbegin',tally(ctx,s))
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
  function canSave(item){
    return !demo&&item&&!item.key&&clearTrack(item)
  }
  function display(item=s.items[0]){
    if(!item)return initial()
    largeResult()
    const {r,mode,shots,t,hitTime,endTime,sensitive}=item
    const valid=!r.error&&mode!=='outside'
    const rough=mode==='assumed'
    const needsCheck=mode!=='checked'&&(!valid||rough||sensitive||item.nearLine||!t.precise)
    const cta=demo?btn('track','Start camera','camera','primary wide'):item.key?btn('reviewTrack','Saved · View','check','secondary wide',s.items.indexOf(item)):canSave(item)?btn('saveNow','Save serve','check','primary wide'):btn('reviewTrack',rough||mode==='outside'?'Mark bounce':'Review & save','pin','primary wide',s.items.indexOf(item))
    const note=demo?'Simulated video':r.error?'Check timing':!valid?'Check landing':rough?'Quick estimate':needsCheck?(item.nearLine?'Check line':'Check serve'):mode==='checked'?'Reviewed':'Court mapped'
    stats.innerHTML=`<div class="readout">
       <div class="row spread topline"><span class="eyebrow">Practice estimate</span>
         <span class="trust ${needsCheck?'caution':''}">${note}</span></div>
       <div class="speed-row">
         ${valid?`<div class="speed"><strong>${speed(r.kmh)}</strong><b>${ctx.unit}</b></div>`:'<h2>Check serve</h2>'}
         ${called(item,s.drill)}
       </div>
       ${tally(ctx,s)}
       ${!valid?`<p class="signal-note">${r.error?'Check the video timing before saving.':'The landing fell outside the mapped court.'}</p>`:''}
       ${valid?`<div class="flight-pair"><span>${icon('clock',16)} ${Math.round(1000*item.dt)} ms</span><span>${icon('pin',16)} ${rough?'~17.4':r.distance.toFixed(2)} m</span>
       ${!s.drill?`<span class="samples">${t.samples} positions</span>`:''}</div>`:''}
       <div class="readout-buttons">${cta}${btn('explain','Details','info','secondary wide')}</div>
       ${canSave(item)?`<div class="verify-serve">${btn('reviewTrack','Adjust bounce or contact','edit','plain',0)}</div>`:''}
       ${active&&!s.drill?`<p class="ongoing">${s.autoSave?'Auto-save on. ':''}Keep serving. Stop to review the set.</p>`:''}
       </div>`
    $('readingStrip').innerHTML=shots.frames?.length?`<div class="replay-strip">
      ${btn('watchReplay','Slow replay','play','secondary')}
      <button data-action="still" data-arg="hit" class="thumb"><img src="${shots.contact}" alt=""><span>Contact<small>${sec(hitTime)}</small></span></button>
      <button data-action="still" data-arg="bounce" class="thumb"><img src="${shots.bounce}" alt=""><span>Bounce<small>${sec(endTime)}</small></span></button>
    </div>`:''
  }
  function explain(item){
    if(!item)return
    const {r,t,mode,sensitive,dt}=item
    const mapped=mode==='mapped'||mode==='checked',valid=!r.error&&mode!=='outside'
    const note=mode==='checked'?'Uses the positions you reviewed.':!mapped?mode==='outside'?'The ball landed outside the area the camera could map. Check the bounce before saving.':'The distance is a default. Mark the landing to improve the estimate.':item.nearLine?'The bounce is close to a line. Review it before scoring.':sensitive?'Small changes to the image shift the estimated bounce a long way. Check the dot.':!t.precise?'Fewer clear positions than usual. Check the two frames before saving.':'The first bounce is mapped against the court. Check close calls yourself.'
    ctx.modal('Serve details',`<div class="flight-details"><span class="eyebrow">Practice estimate</span>
      ${valid?`<div class="row spread"><b>${speed(r.kmh)} ${ctx.unit} average</b><span class="${mapped?'lime':'warn'}">${mapped?readingLabel(item,null):'Rough estimate'}</span></div>
      <p>${r.distance.toFixed(2)} m over ${Math.round(1000*dt)} ms from contact to bounce. ${note}</p>
      <p>Assumed contact is ${item.p.forward.toFixed(2)} m inside the baseline and ${item.p.lateral.toFixed(2)} m from centre on the ${item.p.side===1?'deuce':'ad'} side.</p>
      <h3>What might change the estimate?</h3><p>Moving the distance by 0.5 m and the timing by ${Math.round(1000*r.delta)} ms gives ${speed(r.slow)}–${speed(r.fast)} ${ctx.unit}. A missed hit or bounce can cause a larger difference.</p>`:`<p>${r.error||note}</p>`}
      ${file?factorControl():''}
      ${!demo?btn('adjust','Review positions','pin','secondary wide'):''}
      ${!camera?`<div class="row">${btn('again',demo?'Replay demo':'Scan again','demo','plain')}${btn('man','Manual review','edit','plain')}</div>`:''}
      ${btn('method','How speed is calculated','info','plain lime')}
    </div>`,a=>{
      if(a==='adjust'&&s.items.includes(item)){ctx.close();review(item)}
      if(a==='again'||a==='man'){ctx.close();controls.act(a==='again'?'replay':'manualVideo')}
    })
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
    const map=projectBounce(found,s.marks,s.side,s.origin),shots=cap.snapshots(found)
    const t={source:'track',demo,mode:map.mode,samples:found.count,precise:found.precise,
      start:found.hit.t*s.factor,end:found.bounce.t*s.factor,step:Math.max(found.step,found.largest*.75)*s.factor,factor:s.factor}
    const r=measure(map.p,t)
    const item={...map,r,t,found,group,at:Date.now(),dt:found.bounce.t-found.hit.t,hitTime:found.hit.t,endTime:found.bounce.t,aspect:w/h,shots}
    // Preserve a single sharp frame for court detection after scanning.
    shots.court=canvasOf(w,h)
    shots.court.getContext('2d').drawImage(analysis,0,0)
    if(s.items.length){s.items[0].shots.frames=null;s.items[0].shots.court=null}
    if(camera&&active&&canAutoSave(item,s))item.key=ctx.write(item.p,item.t)
    s.items.unshift(item)
    if(file&&v.duration-found.bounce.t*s.factor<.42*s.factor)endOfClip=true
    lastResult=prevTime;missed=false
    if(file&&all&&!finished()&&!endOfClip){
      actionRow()
      stats.innerHTML=`<div class="eyebrow">Scanning recording</div><h2>${s.items.length} tracked so far</h2>${tally(ctx,s)}
        <p>${!r.error&&map.mode!=='outside'?speed(r.kmh)+' '+ctx.unit+' · Practice estimate · ':''}${Math.round(item.dt*1000)} ms in flight</p><p class="small">Stop the scan at any time to review the serves found so far.</p>`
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
      const verdict=!clearTrack(item)&&map.mode!=='assumed'?'Review this serve. ':s.drill?(r.inBox?(r.kmh>=s.drill.target?'Point. ':'In. '):'Fault. '):map.mode==='assumed'?'Rough estimate. ':''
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
      s.group=++group;s.autoSave=false
      if(boardOpen)switchBoard(false)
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
    s.group=++group;s.marks=null;s.autoSave=false;opening=true;scaling=false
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
      if(tutorial||s.drill&&!s.marks&&!s.items.length){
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
    $('teachingSpot')?.remove()
    if(tutorial&&n<4){
      const target=sampleCorners()[n]
      scene.insertAdjacentHTML('beforeend',`<button aria-label="Mark ${targets[n]} corner" id="teachingSpot" style="left:${target.x*100}%;top:${target.y*100*w/h}%"><span>${n+1}</span></button>`)
      $('teachingSpot').onclick=()=>{if(scaling&&stamps.length===n){stamps.push(target);updateScale()}}
    }
    status(n===4?'Check the four corners':(n+1)+' of 4 · Tap the '+targets[n]+' corner')
    stats.innerHTML=`<div class="corner-steps"><span class="eyebrow">${n===4?(suggested?'Corners detected':'Court outline'):'Corner '+(n+1)+' of 4'}</span>
      <h2>${n<4?'Tap the '+targets[n]+' corner':'Check the outline'}</h2>
      ${n<4||tutorial?scaleSketch(n):''}
      ${error?'<p class="error" role="alert">'+error+'</p>':`<p class="small">${tutorial?(n===4?'All four corners set. Watch how the app maps the bounce.':'Tap the ring on the video. In this demo, each tap snaps to the correct intersection.'):n===4?(suggested?'Check the green outline matches the service boxes. Choose Manual to correct it.':s.items.length?'Updates unsaved serves from this angle.':'Check the outline follows the service boxes.'):'Find where the service line meets the singles sideline. Hold to zoom.'}</p>`}</div>`
    if(n===4&&!tutorial){
      const position=(id,label,min,max)=>`<label class="slider"><span>${label}<output id="${id}Value">${draft[id].toFixed(2)} m</output></span><input type="range" id="${id}" min="${min}" max="${max}" step="0.05" value="${draft[id]}"></label>`
      stats.insertAdjacentHTML('beforeend',`<div class="court-confirm">
        ${camera&&active?`<label class="switch">Auto-save clear serves<input type="checkbox" id="autoSave" ${draft.autoSave?'checked':''}></label>`:''}
        <details><summary>Contact spot</summary>
          <p class="small">Estimate where the racquet meets the ball above the court. Applies to this setup.</p>
          ${position('lateral','From centre',0,5.5)}${position('forward','Inside baseline',-.5,2)}
        </details></div>`)
      if($('autoSave'))$('autoSave').onchange=e=>{draft.autoSave=e.target.checked}
      for(const id of ['lateral','forward'])$(id).oninput=e=>{
        draft[id]=+e.target.value;$(id+'Value').textContent=draft[id].toFixed(2)+' m'
      }
    }
    actionRow();drawMarks(ov,stamps)
  }
  function startScale(){
    const prior=s.items[0]
    const priorFrame=prior?.shots.court||prior?.shots.frames?.reduce((best,e)=>!best||Math.abs(e.t-prior.endTime)<Math.abs(best.t-prior.endTime)?e:best,null)?.c
    const src=!playing&&priorFrame?priorFrame:scanner&&prevTime>=0?analysis:v
    if(src===v&&(!v.videoWidth||v.readyState<2)){toast('Wait for a clear video frame, then try again.');return}
    if(src!==v&&!w){
      w=960;h=Math.round(w/prior.aspect);ov.width=w;ov.height=h
    }
    wasRunning=playing;stopLoop();scaling=true;stamps=[];drag=null;showVideo()
    suggested=false;draft={...s.origin,autoSave:!!s.autoSave}
    frozenCanvas.width=w;frozenCanvas.height=h
    frozenCanvas.getContext('2d').drawImage(src,0,0,w,h)
    frozenCanvas.hidden=false;scene.classList.add('calibrating')
    $('readingStrip').innerHTML='';$('fpsRead').textContent=''
    if(!tutorial){
      try{
        const data=frozenCanvas.getContext('2d').getImageData(0,0,w,h).data
        stamps=findCourt(data,w,h)||[]
        suggested=stamps.length===4
      }catch{stamps=[]}
    }
    updateScale();window.scrollTo(0,0)
  }
  function doneScale(apply){
    if(tutorial&&!apply){go('home');return}
    $('teachingSpot')?.remove()
    if(apply){
      try{calibrate(stamps)}catch(e){updateScale(e.message);return}
      s.marks=stamps.slice()
      s.origin={lateral:draft.lateral,forward:draft.forward}
      s.autoSave=camera&&active&&draft.autoSave
    }
    scaling=false;scene.classList.remove('calibrating');drag=null;frozenCanvas.hidden=true;clear(ov);window.scrollTo(0,0)
    // Calibration changes geometry only. Keep observations and timings.
    if(apply&&s.items.length){
      const batch=active?group:s.items[0].group
      for(const item of s.items){
        if(item.key||item.group!==batch)continue
        const map=projectBounce(item.found,s.marks,item.p.side,s.origin)
        Object.assign(item,map,{nearLine:!!map.nearLine,sensitive:!!map.sensitive,r:measure(map.p,item.t)})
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
    if(tutorial){toast('Tap the numbered ring on the court.');return}
    drag=e.pointerId;ov.setPointerCapture?.(drag)
    drawMarks(ov,stamps,getMark(e),frozenCanvas)
  }
  ov.onpointermove=e=>{if(scaling&&drag===e.pointerId)drawMarks(ov,stamps,getMark(e),frozenCanvas)}
  ov.onpointerup=e=>{
    if(!scaling||drag!==e.pointerId||tutorial)return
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
    s.group=++group;s.marks=null;s.autoSave=false;scaling=false;scene.classList.remove('calibrating');showVideo();stopLoop()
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
  const controls={guard,leave(){
      alive=false;release();document.removeEventListener('visibilitychange',hide)
      v.onerror=v.onloadeddata=v.onresize=v.onended=null
      v.removeAttribute('src');v.load()
      if(clipURL)URL.revokeObjectURL(clipURL)
    },onUnit(){
      document.querySelector('.track-unit').textContent=ctx.unit
      if(!scaling&&s.items.length&&$('readingStrip').childElementCount)display()
      log()
    },act(a,val) {
      if(a==='trackingHelp')guide()
      if(a==='bigScreen')switchBoard(!boardOpen)
      if(a==='announce'){
        s.voice=!s.voice
        if(s.voice&&!window.speechSynthesis){s.voice=false;toast('Spoken speeds are unavailable.')}
        if(s.voice)speak('Sound on')
        else window.speechSynthesis?.cancel()
        audioState()
      }
      if(a==='explain')explain(s.items[0])
      if(a==='saveNow'){
        const item=s.items[0]
        if(!canSave(item))return
        item.key=ctx.write(item.p,item.t)
        display(item);log();actionRow()
      }
      if(a==='still'&&s.items[0])replay(ctx,s.items[0],val)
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
      if(a==='undoCorner'){if(suggested)stamps=[];else stamps.pop();suggested=false;updateScale()}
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
  return controls
}
