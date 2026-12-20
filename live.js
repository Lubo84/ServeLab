import {icon,btn,options} from './ui.js'
import {initialPosition,measure,Impacts} from './physics.js'
import {mountTarget,targetMarkup} from './map.js'

export function liveView(ctx,{state}={}){
  const {$,main,go,toast,speed}=ctx
  const s=state||{p:initialPosition(),mic:'right',readings:[],sensitivity:1,voice:false}
  let audio,node,source,stream,lock,detect,active=false,requesting=false,alive=true,turn=0
  const micOptions=[['right','Right net post'],['left','Left net post'],['back','3 m behind baseline centre']]
  main.innerHTML=`<div class="page-head"><div><span class="eyebrow">Experimental</span><h1>Live mic</h1></div>${btn('liveHelp','Setup','info','plain')}</div>
    <div class="split live-split">
      <div class="right-stack">
        <div class="panel pad mic-face" id="micFace">
          <div class="row spread"><span class="eyebrow" role="status" id="status">Mic off</span>${icon('wave',25)}</div>
          <div id="latest"></div>
          <div class="meter" aria-hidden="true"><div id="signal"></div></div>
          <div id="preflight">
            <p>Place your phone outside the court by a net post, about 1 m high. Pick the matching position and your target below.</p>
            <label>Phone position<select id="micPos">${options(micOptions,s.mic)}</select></label>
            <label>Microphone sensitivity<select id="sensitivity">${options([[1,'Normal'],[.65,'High · missing bounces'],[1.6,'Low · picking up noise']],s.sensitivity)}</select></label>
          </div>
          <label class="switch">${icon('sound',20)} Read speeds aloud<input id="voice" type="checkbox" ${s.voice?'checked':''}></label>
          <button id="listen" class="btn primary wide" data-action="listen">${icon('mic')} Start listening</button>
          <div class="error" id="micError" role="alert"></div>
          <p class="small" id="micNote">Two sharp sounds can trigger a reading. Check each estimate against your actual bounce before saving.</p>
        </div>
        <div id="readings"></div>
      </div>
      <div class="panel pad map-left micTarget" id="liveMap"><h2>Target bounce</h2>
        <p class="small">Choose where you’re aiming. The mic estimates time only.</p>
        ${targetMarkup(s.p,true)}
      </div>
    </div>`
  const targetAction=mountTarget(ctx,s.p,()=>{},true)
  function readings(){
    const r=s.readings[0]
    $('latest').innerHTML=`<div class="speed"><strong>${r?speed(r.kmh):'– –'}</strong><b>${ctx.unit}</b></div><span class="small">${r?'Practice estimate · average':'Waiting for your first serve'}</span>`
    $('readings').innerHTML=!r?'':`<section class="panel serves"><h3>${active?'Stop to review readings':'Review readings'} · ${s.readings.length}</h3>${s.readings.map((o,i)=>`<div class="mic-reading"><div><b>${speed(o.kmh)} ${ctx.unit}</b><small>${Math.round(o.time*1000)} ms · ${o.p.side>0?'Deuce':'Ad'}</small></div>
        ${o.key?'<span class="ok">Saved</span>':`<button data-action="review" data-arg="${i}" class="btn secondary sm" ${active||requesting?'disabled':''}>Review</button>`}
        <button class="icon-btn" aria-label="Dismiss reading" data-action="dismiss" data-arg="${i}" ${active||requesting?'disabled':''}>${icon('x',19)}</button></div>`).join('')}</section>`
  }
  function updateMic(){
    if(!alive)return
    const listening=active||requesting
    $('preflight').hidden=listening;$('liveMap').hidden=listening
    $('micFace').classList.toggle('listening',listening)
    $('listen').className='btn wide '+(listening?'danger':'primary')
    $('listen').innerHTML=icon(listening?'stop':'mic')+(requesting?'Cancel':active?'Stop listening':'Start listening')
    $('status').classList.remove('ready')
    $('status').textContent=requesting?'Starting microphone…':active?'Wait · Checking noise…':'Mic off'
    $('micNote').textContent=listening?'Wait for “Ready to serve” before each serve. Allow at least four seconds between serves. Keep this screen open.':'Two sharp sounds can trigger a reading. Check each estimate against your actual bounce before saving.'
    $('signal').style.transform='scaleX(0)'
    readings()
  }
  function speak(r,example=false){
    if(!s.voice||!('speechSynthesis' in window))return
    try {
      const u=new SpeechSynthesisUtterance(example?'Voice on':String(speed(r.kmh)))
      u.lang='en-AU'
      const voices=speechSynthesis.getVoices()
      const local=voices.find(v=>v.localService&&v.lang.startsWith('en'))
      if(local)u.voice=local
      u.rate=1.15
      u.onerror=()=>{if(alive)toast('Spoken results are unavailable. Check media volume and browser settings.')}
      speechSynthesis.speak(u)
    }catch{}
  }
  function handle(m){
    if(!active||!alive)return
    if(m.type==='level'){
      $('signal').style.transform='scaleX('+Math.min(1,Math.sqrt(m.value)*1.9)+')'
      const msg=!m.ready?'Wait · Checking noise…':m.hold>0?'Wait · '+Math.ceil(m.hold)+' s':m.waiting?'Listening for bounce':m.noise>.035?'Noisy court':'Ready to serve'
      if($('status').textContent!==msg){
        $('status').textContent=msg
        $('status').classList.toggle('ready',msg==='Ready to serve')
      }
    }else if(m.type==='pair'){
      const t={source:'live',gap:m.gap,mic:s.mic},p={...s.p},r=measure(p,t)
      if(r.error||r.kmh<35||r.kmh>245)return
      s.readings.unshift({p,t,...r})
      readings();speak(r)
    }
  }
  function stop(error=''){
    ++turn
    active=false;requesting=false
    if(node){if(node.port)node.port.onmessage=null;else node.onaudioprocess=null;node.disconnect()}
    source?.disconnect()
    stream?.getTracks().forEach(tr=>{tr.onended=null;tr.stop()})
    audio?.close().catch(()=>{})
    lock?.release().catch(()=>{})
    node=source=audio=stream=lock=detect=null
    if(s.voice)window.speechSynthesis?.cancel()
    if(alive){$('micError').textContent=error;updateMic()}
  }
  async function start(){
    const Audio=window.AudioContext||window.webkitAudioContext
    if(!navigator.mediaDevices?.getUserMedia||!Audio){
      stop('Microphone access is unavailable. Open the link directly in Safari or Chrome, or try a video.')
      return
    }
    const id=++turn
    window.scrollTo(0,0)
    requesting=true;$('micError').textContent=''
    updateMic()
    try{
      const ac=audio=new Audio()
      const resume=ac.resume().catch(()=>{})
      const st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false})
      if(id!==turn||!alive){st.getTracks().forEach(t=>t.stop());return}
      stream=st
      await resume
      if(id!==turn)return
      source=ac.createMediaStreamSource(st)
      if(ac.audioWorklet){
        try{
          await ac.audioWorklet.addModule('./listener.js')
          if(id!==turn)return
          node=new AudioWorkletNode(ac,'serve-timing',{processorOptions:{sensitivity:s.sensitivity}})
          node.port.onmessage=e=>handle(e.data)
          node.onprocessorerror=()=>{if(id===turn)stop('Mic interrupted. Restart listening or use video.')}
        }catch{}
      }
      if(id!==turn)return
      if(!node) {
        detect=new Impacts(ac.sampleRate,handle,s.sensitivity)
        node=ac.createScriptProcessor(1024,1,1)
        node.onaudioprocess=e=>detect?.push(e.inputBuffer.getChannelData(0))
      }
      if(ac.state!=='running')throw Error('suspended')
      const silent=ac.createGain();silent.gain.value=0
      source.connect(node);node.connect(silent);silent.connect(ac.destination)
      st.getAudioTracks()[0].onended=()=>stop('Microphone disconnected.')
      requesting=false;active=true;updateMic()
      if(navigator.wakeLock)navigator.wakeLock.request('screen').then(w=>{if(id===turn)lock=w;else w.release()}).catch(()=>{})
    }catch(err){
      if(id!==turn)return
      stop(err.name==='NotFoundError'?'No microphone was found on this device. Try recording a video on your phone instead.':err.name==='NotAllowedError'?'Mic access was blocked. Allow it in browser settings or open the site directly in Safari or Chrome. You can still measure a video.':'The microphone couldn’t start. Close other recording apps and try again, or import a video.')
    }
  }
  $('micPos').onchange=e=>s.mic=e.target.value
  $('sensitivity').onchange=e=>s.sensitivity=+e.target.value
  $('voice').onchange=e=>{
    s.voice=e.target.checked
    if(s.voice&&!window.speechSynthesis){toast('Speech is not available in this browser.');s.voice=false;e.target.checked=false}
    if(s.voice) speak({kmh:0},true)
  }
  const hide=()=>{if(document.hidden&&(active||requesting))stop('Listening paused while the app was in the background.')}
  document.addEventListener('visibilitychange',hide)
  readings()
  return {guard:()=>active||requesting?'The microphone will stop and unreviewed readings will be lost.':s.readings.some(r=>!r.key)?'Unreviewed readings will be lost.':'',
    leave(){alive=false;stop();document.removeEventListener('visibilitychange',hide)},
    onUnit:readings,act(a,v) {
      if(a==='liveHelp')ctx.modal('Set up Live mic',`<p>Use a quiet outdoor court and keep the phone outside the playing area. Left and right are from the server’s point of view. The net post positions are about 6.4 m from the centre. For the rear position, line the phone up with the centre mark, 3 m behind the baseline.</p>
      <p>The mic listens for the hit and first bounce. It estimates how long sound took to reach your phone from each point. Your chosen target supplies the distance.</p><p>Practise one serve at a time. After stopping, dismiss false detections and review the actual bounce for each serve you want to keep. No audio recording is saved.</p>`)
      if(a==='listen'){if(active||requesting)stop();else start();return}
      if(active||requesting)return
      if(a==='dismiss'){s.readings.splice(+v,1);readings()}
      if(a==='review'){
        const o=s.readings[+v]
        if(!o)return
        go('map',{p:o.p,t:o.t,key:o.key,from:'live',unreviewed:()=>s.readings.some(r=>!r.key),back:()=>go('live',{state:s}),onSave:(p,key)=>{Object.assign(o,{p:{...p},key,...measure(p,o.t)})}})
      }
      targetAction(a,v)
    }}
}
