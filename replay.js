import {icon,btn} from './ui.js'
import {trace} from './trace.js'

// Scrub actual sampled video frames. Do not interpolate missed ball positions.
export function replay(ctx,item,moment){
  const {found,shots:{frames},hitTime,endTime}=item
  if(!frames?.length)return
  const {$}=ctx
  const last=frames.length-1
  let current=0,timer=0,playing=false,showPath=true
  const nearest=time=>frames.reduce((i,f,j)=>Math.abs(f.t-time)<Math.abs(frames[i].t-time)?j:i,0)
  const hit=nearest(hitTime),bounce=nearest(endTime)
  const text=item.r.error||item.mode==='outside'?'Check track':ctx.speed(item.r.kmh)+' '+ctx.unit
  ctx.modal('Slow replay',`<div class="replay-view">
    <div class="replay-media"><canvas id="replayFrame" width="960" height="${Math.round(960/item.aspect)}" aria-label="Captured flight frames"></canvas>
      <img id="detailZoom" alt="Ball close-up" hidden><span id="replayClock"></span><b>${text}</b></div>
    <div class="replay-play">
      <button id="prevSample" aria-label="Previous sample">${icon('back',19)}</button>
      <button id="togglePlay" class="round" aria-label="Play replay">${icon('play')}</button>
      <button id="nextSample" aria-label="Next sample">${icon('next',19)}</button>
      <input type="range" min="0" max="${last}" value="0" step="1" id="frameSeek" aria-label="Replay position">
      <span>¼×</span>
    </div>
    <div class="row spread replay-jump">
      ${btn('hit','Contact','pin','secondary sm')}${btn('bounce','Bounce','pin','secondary sm')}
      <label><input type="checkbox" checked id="drawFlight"> Trail</label>
    </div>
    <p class="small">Tap Contact or Bounce for a close-up of the nearest frame.</p>
  </div>`,a=>{if(a==='hit'||a==='bounce')jump(a==='hit'?hit:bounce)})
  const canvas=$('replayFrame'),slider=$('frameSeek'),play=$('togglePlay'),dialog=$('dialog')
  const g=canvas.getContext('2d')
  function render(){
    const {t,c}=frames[current]
    g.drawImage(c,0,0,canvas.width,canvas.height)
    const pts=found.path.filter(p=>p.t<=t+.0001)
    if(showPath&&current>=hit)trace(canvas,[found.hit,...pts],current>=bounce?found:null,false)
    const zoom=$('detailZoom')
    zoom.hidden=playing||current!==hit&&current!==bounce
    if(!zoom.hidden){
      zoom.src=current===hit?item.shots.contact:item.shots.bounce
      zoom.classList.toggle('on-left',(current===hit?found.hit:found.bounce).x>.5)
    }
    slider.value=current
    const ms=Math.round((t-hitTime)*1000)
    $('replayClock').textContent=current===hit?'Contact':current===bounce?'Bounce':(ms>0?'+':'')+ms+' ms'
    $('prevSample').disabled=current===0;$('nextSample').disabled=current===last
  }
  function toggle(on){
    playing=on;clearTimeout(timer)
    play.setAttribute('aria-label',on?'Pause replay':'Play replay')
    play.innerHTML=icon(on?'pause':'play',19)
    if(!on)render()
    if(on){
      if(current>=last)current=0
      tick()
    }
  }
  function tick(){
    if(!dialog.open||!canvas.isConnected||!playing)return
    render()
    if(current===last){toggle(false);return}
    timer=setTimeout(()=>{current++;tick()},Math.max(15,(frames[current+1].t-frames[current].t)*4000))
  }
  function jump(i){toggle(false);current=Math.max(0,Math.min(last,i));render()}
  play.onclick=()=>toggle(!playing)
  slider.oninput=()=>jump(+slider.value)
  $('prevSample').onclick=()=>jump(current-1)
  $('nextSample').onclick=()=>jump(current+1)
  $('drawFlight').onchange=e=>{showPath=e.target.checked;render()}
  dialog.addEventListener('close',()=>clearTimeout(timer),{once:true})
  if(moment==='hit'||moment==='bounce')jump(moment==='hit'?hit:bounce)
  else if(matchMedia('(prefers-reduced-motion: reduce)').matches)jump(hit)
  else toggle(true)
}
