import {btn,icon,xBtn,seg} from './ui.js'
import {clamp,court,measure,delay} from './physics.js'

const u=x=>180+x*30, v=y=>262-y*30
const range=(id,label,low,high,val,step)=>`<label class="slider"><span>${label}<output id="${id}Out"></output></span><input id="${id}" type="range" min="${low}" max="${high}" step="${step}" value="${val}"></label>`
export function targetMarkup(p,live=false) {
  return `<div class="row spread court-head"><b>Serve from</b>${seg('side',[[1,'Deuce'],[-1,'Ad']],p.side,'Serving side')}</div>
    <p class="small orientation" id="orientation"></p>
    <svg class="court" id="court" viewBox="0 0 360 292" role="img" aria-label="Choose a landing spot on the far court. You can also use the preset and position controls below.">
      <defs>
        <linearGradient id="surface" x2="0" y2="1"><stop stop-color="#193e70"/><stop offset="1" stop-color="#12518f"/></linearGradient>
        <pattern id="netting" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 0H5V5" stroke="#7087a1" stroke-width=".8" fill="none"/></pattern>
        <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V6" stroke="#c2fc46" stroke-opacity=".17" stroke-width="1.8"/></pattern>
      </defs>
      <rect width="360" height="292" rx="14" fill="#102442"/>
      <path d="M15.45 0H344.55V292H15.45Z" fill="url(#surface)"/>
      <rect id="boxFill" x="56.55" y="70" width="123.45" height="192" fill="#287dd2"/>
      <rect id="boxHatch" x="56.55" y="70" width="123.45" height="192" fill="url(#hatch)"/>
      <path d="M15.45 0V292M344.55 0V292M56.55 0V292M303.45 0V292M56.55 70H303.45M180 70V257" stroke="#e3eeff" stroke-width="2" fill="none"/>
      <g font-family="DM Sans,sans-serif" font-size="12.5" font-weight="700" letter-spacing="1.5" fill="#c9ddf5" text-anchor="middle"><text x="180" y="47">SERVICE LINE</text></g>
      <path d="M0 257H360V271H0Z" fill="#0e1929"/><rect y="257" width="360" height="14" fill="url(#netting)"/><path d="M0 257H360" stroke="white" stroke-width="3"/>
      <text x="180" y="286" text-anchor="middle" fill="#ebf3ff" font-size="12" font-weight="bold" letter-spacing="2">NET</text>
      <g id="dot"><path id="flight" fill="none" stroke="#d0ff58" stroke-width="2" stroke-dasharray="4 4"/>
        <g id="landing"><circle r="17" fill="#c2fc4633" stroke="#c2fc46" stroke-width="1.6"/><circle r="8" fill="#c2fc46" stroke="#0d2a1e" stroke-width="2"/></g>
      </g>
    </svg>
    <div class="presets">${['T','Body','Wide'].map((v,i)=>btn('preset',v,'','secondary sm',i)).join('')}</div>
    <details class="details-pos"><summary>Adjust ${live?'positions':'contact and bounce'}</summary>
      <p class="small">Estimate where the ball was directly above the court when it met the strings.</p>
      ${range('lateral','From the centre mark',0,5.5,p.lateral,.05)}
      ${range('forward','Inside the baseline',-.5,2,p.forward,.05)}
      ${range('bx','Bounce from centre',-5.9,5.9,p.bx,.05)}
      ${range('by','Bounce beyond net',0,8.7,p.by,.05)}
    </details>`
}
export function mountTarget(ctx,p,callback,picked,keepBounce=false){
  const {$}=ctx
  const svg=$('court')
  function refresh(){
    $('orientation').textContent=p.side===1?'Right of centre, serving to the left box.':'Left of centre, serving to the right box.'
    for(const el of ['boxFill','boxHatch'])$(el).setAttribute('x',p.side===1?56.55:180)
    document.querySelectorAll('[data-action="side"]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.arg===p.side))
    $('dot').style.display=picked?'':'none'
    $('landing').setAttribute('transform','translate('+u(p.bx)+' '+v(p.by)+')')
    const fraction=p.by/(court.half-p.forward+p.by)
    $('flight').setAttribute('d','M'+u(p.bx)+' '+v(p.by)+' L'+u(p.bx+(p.lateral*p.side-p.bx)*fraction)+' 262')
    for(const k of ['bx','by','lateral','forward']){
      $(k).value=p[k]
      $(k+'Out').textContent=(k==='bx'?Math.abs(p[k]):p[k]).toFixed(2)+' m'+(k==='bx'&&p[k]!==0?(p[k]<0?' left':' right'):'')
    }
    callback(picked)
  }
  function choose(x,y) {
    p.bx=clamp(Math.round(x*20)/20,-5.9,5.9)
    p.by=clamp(Math.round(y*20)/20,0,8.7)
    picked=true
    refresh()
  }
  function move(e) {
    const r=svg.getBoundingClientRect()
    choose(((e.clientX-r.left)*360/r.width-180)/30,(262-(e.clientY-r.top)*292/r.height)/30)
  }
  svg.onpointerdown=e=>{
    if(!e.isPrimary)return
    svg.setPointerCapture?.(e.pointerId)
    move(e)
  }
  svg.onpointermove=e=>{if(e.isPrimary&&svg.hasPointerCapture?.(e.pointerId)&&e.buttons)move(e)}
  for(const k of ['lateral','forward','bx','by'])$(k).oninput=e=>{
    p[k]=+e.target.value
    if(k==='bx'||k==='by')picked=true
    refresh()
  }
  refresh()
  return function(a,v){
    if(a==='side'&&p.side!==+v){
      p.side=+v;if(!keepBounce)p.bx=-p.bx
      refresh()
    }
    if(a==='preset')choose(-p.side*[.35,2,3.85][+v],5.75)
  }
}
export function mapView(ctx,args) {
  const {main,go,$,speed,toast}=ctx
  const {t,from,frame,back,another}=args, p={...args.p}
  const isLive=t.source==='live',past=from==='history',demo=t.demo,tracked=t.source==='track',reviewing=tracked&&!past
  let key=args.key,show=!!(demo||isLive||past||key||tracked&&t.mode==='mapped'),clean=past,last,dirty=false
  main.innerHTML=`
    <div class="page-head"><div id="mapTitle"><span class="eyebrow">${demo?'Demo · Sample result':past?'Saved measurement':isLive?'Live mic · Check reading':tracked?'Ball tracking · Check reading':'Serve analysis'}</span>
      <h1>${past?'Serve details':'Map the bounce'}</h1></div><div class="quick-result" id="quickResult" aria-live="polite"></div>${xBtn('exitMap','Close measurement')}</div>
    <div class="split map-grid">
      <div class="panel pad map-left">
        <p class="map-instruction">${demo?'The sample bounce is marked. Move it to see how distance changes the result.':isLive?'Check the two sounds were your serve. Move the dot to the actual bounce.':reviewing?(t.mode==='outside'?'Check the landing point. The track fell outside the mapped area.':t.mode==='mapped'?'Check the detected bounce and serving side. Adjust the dot and contact position before saving.':'Tap the actual bounce. The quick estimate used an assumed distance.'):'Tap the first bounce as seen from the server. Drag the dot to fine-tune.'}</p>
        ${targetMarkup(p)}
      </div>
      <div class="right-stack">
        <section class="panel pad result" id="result"></section>
        ${frame?`<div class="panel frame-ref"><div class="row spread"><b>${tracked?'Tracked path':'First bounce'}</b>${tracked?btn('back','Back to tracking','frame','plain'):btn('back','Edit timing','edit','plain')}</div><div id="still"></div></div>`:''}
      </div>
    </div>`
  if(frame){frame.setAttribute('aria-label','Selected bounce frame');$('still').appendChild(frame)}
  function draw(){
    const r=measure(p,t);last=r
    const title=show?(r.error?'Check timing':'Practice estimate'):'Waiting for a bounce'
    $('mapTitle').classList.toggle('with-result',!!show&&!r.error)
    $('quickResult').innerHTML=show&&!r.error?`<div><span class="eyebrow">${demo?'Demo · ':isLive?'Mic · ':''}Practice estimate</span><div class="quick-value"><strong>${speed(r.kmh)}</strong> ${ctx.unit} <span class="${r.inBox?'lime':'warn'}">${r.inBox?'In':'Fault'}</span></div></div>${btn('viewResult','Details','','secondary sm')}`:''
    const speedHTML=show&&!r.error?`<div class="speed"><strong>${speed(r.kmh)}</strong><b>${ctx.unit}</b></div>
       <div class="result-grid"><span><b>${r.distance.toFixed(2)} m</b>Distance</span><span><b>${Math.round(r.time*1000)} ms</b>Flight time</span><span><b class="${r.inBox?'lime':'warn'}">${r.inBox?'In':'Fault'}</b>Placement</span></div>
       <details class="sensitivity"><summary>${speed(r.slow)}–${speed(r.fast)} ${ctx.unit} · What could change it?</summary>
       <p>Changing the distance by 0.5 m and the flight time by ${isLive?'20 ms':`one timing step (about ${Math.round(r.delta*1000)} ms)`} could move this estimate across that range. Actual errors can be larger.</p>
       <p>${isLive?`The sounds were ${Math.round(t.gap*1000)} ms apart. The app subtracts the estimated sound delay of ${(delay(p,t.mic)*1000).toFixed(1)} ms for this phone position.`:`Contact at ${t.start.toFixed(3)} s, bounce at ${t.end.toFixed(3)} s. ${t.factor===1?'Original speed.':'Playback slowed by '+t.factor+'×.'}`}</p>
       ${btn('method','How speed is calculated','info','plain lime')}</details>`:
       r.error?`<p class="error">${r.error}</p>`:`<p>Tap the court or choose T, Body or Wide to see the speed. Adjust the starting position if you served further from the centre.</p>`
    $('result').innerHTML=`
      <div class="row spread"><span class="eyebrow">${title}</span>${icon('gauge',24)}</div>
      ${speedHTML}
      ${show&&!r.error?`<p class="small">${demo?'This simulated serve won’t be saved. ':''}Radar at contact usually reads higher.</p>`:''}
      <div class="result-actions">
      ${demo?`${btn('home','Measure my serve','video','primary wide')}${btn('back','Review demo','frame','plain')}`:
        `${!clean?btn('save',key?'Update serve':'Save serve','check','primary wide').replace('<button',(!show||r.error)?'<button disabled':'<button'):''}
         ${clean?`<p class="ok">${icon('check',18)} ${ctx.persistent?'Saved on this device':'Saved for this visit'}</p>`:''}
         ${clean&&another?btn('another','Next serve in clip','video','primary wide'):''}
         ${clean&&!past?btn(isLive||reviewing?'back':'home',isLive?'Return to readings':reviewing?'Back to tracking':'Measure another',isLive?'wave':reviewing?'frame':'gauge','secondary wide'):''}
         ${past?btn('exitMap','Back to history','history','secondary wide'):''}
         <div class="button-row">${!frame&&!past&&!clean?btn('back',isLive?'Return to readings':'Edit timing',isLive?'wave':'edit','plain'):''}
         ${clean?btn('share','Share result','share','plain'):''}
         ${clean&&!past?btn('history','History','history','plain'):''}
         ${past?btn('delete','Delete','trash','plain warn'):''}</div>`}
      </div>`
  }
  let mounted=false
  const mapAct=mountTarget(ctx,p,picked=>{show=picked;if(mounted){clean=false;dirty=true}draw()},show,tracked)
  mounted=true
  function leaveMap(){
    if(past||isLive||reviewing)back(p,key)
    else go('home')
  }
  function guard(){
    if(reviewing&&args.unreviewed?.())return 'Unsaved tracks will be discarded.'
    if(isLive&&!past&&args.unreviewed?.())return 'Unreviewed mic readings will be lost.'
    return !demo&&(dirty||(!clean&&!past&&!isLive))?'This unsaved measurement will be discarded.':''
  }
  async function share(){
    const text='ServeLab · '+speed(last.kmh)+' '+ctx.unit+' average · Practice estimate · '+last.distance.toFixed(2)+' m in '+Math.round(last.time*1000)+' ms · '+(last.inBox?'In':'Fault')+' · '+(isLive?'Microphone estimate':'Video estimate')
    try {
      if(navigator.share)await navigator.share({title:'ServeLab',text})
      else if(navigator.clipboard){await navigator.clipboard.writeText(text);toast('Result copied')}
      else throw Error()
    }catch(e){if(e.name!=='AbortError')ctx.modal('Share result','<p>'+text+'</p>')}
  }
  function act(a,v) {
    mapAct(a,v)
    if(a==='viewResult')$('result').scrollIntoView({block:'start'})
    if(a==='exitMap'){
      if(!guard()||((isLive||reviewing)&&!past&&!dirty))return leaveMap()
      ctx.modal('Leave this measurement?',`<p>This unsaved measurement will be discarded.</p><div class="actions">${btn('close','Stay')}${btn('discard','Discard','','danger')}</div>`,x=>{if(x==='discard')leaveMap()})
    }
    if(a==='back')back(p,key)
    if(a==='another')another(p)
    if(a==='share')share()
    if(a==='save'&&show&&!demo&&!last?.error&&!clean){
      key=ctx.write(p,tracked?{...t,mode:'checked'}:t,key)
      if(!key)return
      dirty=false;clean=true;draw()
      args.onSave?.(p,key)
    }
    if(a==='delete'&&past){
      ctx.modal('Delete this serve?',`<p>The reading will be removed from your history.</p><div class="actions">${btn('close','Cancel')}${btn('confirmDelete','Delete serve','trash','danger')}</div>`,x=>{
        if(x==='confirmDelete'){ctx.persist(ctx.saved.filter(r=>r.key!==key));back(p);toast('Serve removed')}
      })
    }
  }
  return {act,onUnit:draw,guard}
}
