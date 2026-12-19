import {homeDrill,challenge} from './practice.js'
import {icon,btn,diagram,xBtn} from './ui.js'
import {mph,initialPosition,measure} from './physics.js'
import {videoView} from './video.js'
import {mapView} from './map.js'
import {liveView} from './live.js'
import {trackerView} from './camera.js'
import {historyView} from './history.js'

const $=id=>document.getElementById(id), main=$('main'), dialog=$('dialog')
document.querySelectorAll('[data-icon]').forEach(el=>el.replaceWith(document.createRange().createContextualFragment(icon(el.dataset.icon,el.dataset.icon==='help'?23:20))))
let page={}, modalAction=null, timer, saved=[], unit='km/h', persistent=true
try {
  unit=localStorage.getItem('sl-unit')==='mph'?'mph':'km/h'
  const prev=JSON.parse(localStorage.getItem('sl-history-v1')||'[]')
  if(Array.isArray(prev))saved=prev.filter(s=>s&&Number.isFinite(s.kmh)&&Number.isFinite(s.at)&&s.p&&s.t&&typeof s.key==='number')
} catch {persistent=false}
function toast(msg) {
  clearTimeout(timer); $('toast').textContent=msg; $('toast').hidden=false
  timer=setTimeout(()=>$('toast').hidden=true,4100)
}
function modal(title,markup,handler){
  modalAction=handler
  dialog.innerHTML=`<div class="modal-head"><h2 id="dialogtitle">${title}</h2>${xBtn('close','Close')}</div><div class="modal-body">${markup}</div>`
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()})
function persist(newList) {
  saved=newList
  try {localStorage.setItem('sl-history-v1',JSON.stringify(saved)); persistent=true}
  catch {persistent=false;toast('Storage unavailable. Results will only last until you close this page.')}
}
function write(p,t,prevKey){
  const key=prevKey??Date.now()
  const existing=saved.find(s=>s.key===key)
  const rec={key,at:existing?.at??Date.now(),p:{...p},t:{...t},...measure(p,t)}
  if(t.demo||rec.error)return
  persist(existing?saved.map(x=>x===existing?rec:x):[rec,...saved])
  if(persistent)toast(existing?'Serve updated':'Saved to history on this device')
  return key
}
function writeBatch(rows){
  let id=Date.now()
  const keys=new Set(saved.map(r=>r.key))
  const batch=[]
  for(const item of rows){
    if(item.key||item.t.demo||item.r.error||item.mode!=='mapped')continue
    while(keys.has(id))id++
    const key=id++
    batch.push({key,at:item.at,t:{...item.t},p:{...item.p},...measure(item.p,item.t)})
    item.key=key
  }
  persist([...batch,...saved].sort((a,b)=>b.at-a.at))
  if(persistent)toast(batch.length+' saved to History')
}
function changeUnit(u) {
  unit=u
  document.querySelectorAll('[data-action="unit"]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.arg===unit))
  try {localStorage.setItem('sl-unit',unit)} catch {}
  page.onUnit?.()
}
const ctx={$,main,toast,modal,go,write,writeBatch,persist,close:()=>dialog.close(),get unit(){return unit},get saved(){return saved},get persistent(){return persistent},
  speed:(k)=>Math.round(unit==='mph'?mph(k):k),pick,guide,manual}
const manualSteps=[
  ['Film your serve','Keep racquet contact and the first bounce in view.','Film in landscape from behind the baseline, a little to one side. Keep the phone still and make sure you can see both the top of the toss and the far service box. Use normal video at 60 fps if possible.'],
  ['Mark two frames','Find the moment of contact and the first bounce.','Scrub through the clip and use the step buttons. Mark the moment the ball leaves the strings, then mark the first frame where it touches the ground. A clear side angle helps if the player hides contact.'],
  ['Map the bounce','Tap where the ball landed to get your speed.','Choose the side you served from, tap the first bounce on the diagram and adjust your contact position. Save the result to compare speed and placement over time.']
]
const steps=[
  ['Set up side-on','Keep the toss, hit and rebound in view.', 'Place the phone in landscape on a stable support outside the sideline. Film across the court in good light. Keep the player, toss and first rebound in the same shot. A yellow ball is easiest to track.'],
  ['Track the ball','Watch the trail from contact to first bounce.', 'Open Live camera. Wait for “Ready to serve”, then serve one ball at a time. The camera looks for the change from toss to flight and the first rebound. Enable spoken speeds to hear the result.'],
  ['Check your speed','Review the bounce and save your result.', 'Use Calibrate court to mark the four corners of the combined service boxes once before serving. Without it the initial estimate assumes 17.4 m. Confirm your contact and bounce positions in Review & save.']
]
function home(){
  main.innerHTML=`<section class="hero">
      <div class="hero-text"><h1>Track your<br><em>serve speed</em></h1>
      <p>See the ball’s path and speed as you serve.</p></div>
      <div class="hero-cta">${btn('track','Live camera','video','primary')}${btn('import','Import video','upload')}</div>
    </section>
    ${homeDrill(ctx)}
    <section class="how">
      <div class="row spread"><h2>How it works</h2>${btn('trackDemo','Try demo','demo','plain lime')}</div>
      <div class="steps">${steps.map(([title,body],i)=>`<button class="step" data-action="step" data-arg="${i}">${diagram(i)}<span><strong>${title}</strong><span>${body}</span></span></button>`).join('')}</div>
    </section>
    <div class="foot row spread"><span>${icon('lock',17)} Videos stay on your device</span><button data-action="method">${icon('info',17)} How speed is calculated</button></div>`
  return {onUnit:home}
}
let pendingDrill=null
function pick(which,drill=null){
  pendingDrill=drill
  const input=$(which)
  input.value=''
  input.click()
}
for(const which of ['import','record']) {
  $(which).addEventListener('change',e=>{
    const file=e.target.files?.[0]
    if(file){const drill=pendingDrill;pendingDrill=null;dialog.close();go(page.name==='video'?'video':'track',{file,drill})}
    e.target.value=''
  })
}
function go(name,args={}){
  dialog.close()
  page.leave?.()
  main.className='wrap '+name
  const tab=name==='history'||args.from==='history'?'nHistory':name==='live'||args.from==='live'?'nLive':'nHome'
  document.querySelectorAll('#nav button').forEach(b=>b.id===tab?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'))
  page={name,...({home,track:trackerView,video:videoView,live:liveView,map:mapView,history:historyView}[name](ctx,args))}
  window.scrollTo(0,0)
  main.focus({preventScroll:true})
}
function navigate(name){
  if(name===page.name)return
  if(page.guard?.()){
    modal('Leave this measurement?',`<p>${page.guard()}</p><div class="actions">${btn('close','Stay')}${btn('leave','Leave','','danger')}</div>`,a=>{if(a==='leave')go(name)})
  }else if(name!==page.name)go(name)
}
function stepGuide(i){
  const [title,,body]=steps[i]
  modal(title,`<div class="step-large">${diagram(i)}</div><p>${body}</p><div class="actions">${btn('trackDemo','Try demo','demo','primary')}${btn('guide','Open guide','book')}</div>`)
}
const method=`<p>ServeLab estimates <b>average horizontal speed</b> from racquet contact to the first bounce. A radar gun near contact usually reads higher because the ball slows in flight.</p>
  <p>We measure the straight-line distance across the court from the spot below contact to the landing point, divide by flight time in seconds and multiply by 3.6 for km/h. The ball’s height and curved path are excluded.</p>
  <p>On a regulation court, the baseline is 11.885 m from the net, the service line is 6.40 m beyond it and the singles court is 8.23 m wide. Your positions matter. An extra metre in a 0.45 second flight changes the estimate by 8 km/h.</p>
  <p>Live camera estimates contact from the sudden change in the ball’s motion after the toss. It detects a bounce where the downward path turns upwards. It uses video timestamps. Calibrating the four service corners maps the ground at the bounce, while contact defaults to 0.5 m inside the baseline and 1 m from centre. Check both positions before saving.</p>
  <p>Use the same camera position, lighting and frame rate to track progress. The range on each result shows the effect of changing the distance and timing together. It’s an illustration, not a guarantee of accuracy.</p>
  <p class="refs"><a href="https://www.itftennis.com/media/7221/2026-rules-of-tennis-english.pdf" target="_blank" rel="noopener noreferrer">ITF Rules of Tennis, rule 1</a> · <a href="https://www.itftennis.com/media/2279/balls-ball-research.pdf" target="_blank" rel="noopener noreferrer">ITF ball research</a></p>`
function guide(section) {
  if(section==='method')return modal('How speed is calculated',method)
  modal('ServeLab guide',`<div class="guide">
  <details open><summary>Track a serve live</summary><p>${steps[0][2]}</p><p>${steps[1][2]}</p><p>${steps[2][2]}</p><p>Keep the phone still after calibration. Slow replay shows your latest tracked flight at quarter speed. Use Contact and Bounce to jump to each moment. The tracker can miss a blurred ball, follow another yellow object or misread a bounce. Check the trail and the two close-ups.</p></details>
  <details><summary>Use a recorded video</summary><p>Import a normal-speed side view to scan for the first complete serve. Choose Scan rest to find the other serves in that recording. The challenge scans the set automatically. Short clips work best. Choose the original file speed for a slow-motion export.</p><p>For other camera angles, tap Manual review to step through the video. ${manualSteps[1][2]}</p><p>${manualSteps[2][2]}</p>${page.name==='home'?btn('record','Record a clip','video','plain lime'):''}</details>
  <details><summary>Play the 10-serve challenge</summary><p>Pick a speed and serving side. Calibrate, then serve from that side. A point requires a mapped serve in the correct box at or above the target. Only the first ten mapped results count. Speeds are rounded for display, and scoring uses the unrounded estimate. Shots that the app misses are excluded. Check the result before saving, especially around a line.</p></details>
  <details><summary>Frame timing and slow motion</summary><p>We read frame timestamps when a supported MP4 or MOV file includes them. Otherwise choose the video’s playback frame rate for the step buttons. It sets the step size only.</p><p>For real-time clips use 1×. If the entire serve plays four times slower than real life, select 4× slower. Don’t use a clip that changes speed during the serve. If you know the original frame numbers and camera fps, use manual timing.</p>${btn('manual','Enter frame numbers','frame','plain lime')}</details>
  <details><summary>What does the speed mean?</summary>${method}</details>
  <details><summary>How does Live mic work?</summary><p>It listens for two sudden sounds on a quiet court. Set the phone position and target before you serve. We adjust for the time sound takes to reach the phone using 343 m/s, a 2.7 m contact height and a phone 1 m above ground.</p><p>Footsteps, echoes and play on nearby courts can all look like serves. Review each reading and adjust the actual bounce before saving. Video is the better choice for a personal best.</p></details>
  <details><summary>Install on your phone</summary><p><b>iPhone</b> · Open the link in Safari, choose Share, then Add to Home Screen. Turn on Open as Web App if prompted and tap Add.</p><p><b>Android</b> · Open in Chrome. From the menu, choose Install app, Install and create shortcut or Add to Home screen.</p><p>Open the app and sign in while online before practice. Use the same browser or installed app each time to keep your history together.</p></details>
  <details><summary>Privacy and storage</summary><p>Video and microphone processing happen on your device. ServeLab keeps only the measurements you save and your unit preference in this browser. History doesn’t sync between devices. Clearing site data or leaving private browsing can erase it. Export a CSV from History for a backup.</p></details>
  </div>${page.name==='home'?`<div class="actions">${btn('trackDemo','Try demo','demo','primary')}${btn('manual','Manual timing','clock')}</div>`:''}`)
}
function manual(values={}) {
  modal('Manual timing',`<p>Enter the frame numbers from your original recording. Use the capture frame rate, even if you watched it in slow motion.</p>
    <form id="manualForm">
      <div class="field-pair"><label>Contact frame<input id="cFrame" type="number" value="${values.a??''}" min="0" max="99999999" step="1" inputmode="numeric" required></label><label>Bounce frame<input id="bFrame" type="number" value="${values.b??''}" min="1" max="99999999" step="1" inputmode="numeric" required></label></div>
      <label>Recorded frames per second<input id="rate" type="number" min="10" max="2000" step="any" value="${values.fps??60}" inputmode="decimal" required></label>
      <div id="frameError" class="error" role="alert"></div>
      <button class="btn primary wide" type="submit">Map bounce</button>
    </form>`)
  $('manualForm').onsubmit=e=>{
    e.preventDefault()
    const a=+$('cFrame').value,b=+$('bFrame').value,fps=+$('rate').value
    if(b<=a){$('frameError').textContent='The bounce frame must come after contact.';return}
    const t={source:'frames',start:a/fps,end:b/fps,step:1/fps,factor:1}
    go('map',{p:values.p||initialPosition(),key:values.key,t,from:'frames',back:(p,key)=>manual({a,b,fps,p,key})})
  }
}
document.addEventListener('click',e=>{
  const target=e.target.closest('button[data-action]')
  if(!target||target.disabled)return
  const {action:a,arg:v}=target.dataset
  if(a==='close'){dialog.close();return}
  if(a==='unit'){changeUnit(v);return}
  if(a==='step'){stepGuide(+v);return}
  if(['home','live','history'].includes(a))return navigate(a)
  if(a==='guide'||a==='method')return guide(a)
  if(a==='challenge')return challenge(ctx)
  if(a==='manual')return manual()
  if(a==='record'||a==='import')return pick(a)
  if(a==='trackDemo')return go('track',{demo:true})
  if(a==='track')return go('track')
  if(a==='demo')return go('video',{demo:true})
  if(dialog.open&&modalAction)modalAction(a,v,target)
  else page.act?.(a,v,target)
})
changeUnit(unit)
go('home')
document.querySelector('.topbar').removeAttribute('inert')
if('serviceWorker' in navigator) window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}))
