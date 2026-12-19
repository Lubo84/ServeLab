import {btn,icon,seg} from './ui.js'
import {clamp} from './physics.js'

export const courtBadge=`<svg viewBox="0 0 82 68" class="court-badge" aria-hidden="true">
  <g transform="rotate(-13 41 34)">
  <rect x="9" y="10" width="64" height="48" rx="5" fill="#204f81" stroke="#78a5d0" stroke-width="1.5"/>
  <path d="M10 16H72M10 52H72M20 16V52M62 16V52M20 34H62M41 8V60" stroke="#e3f0fd" stroke-width="1.4" fill="none"/>
  <path d="M11 45Q35 5 57 24" fill="none" stroke="#c2fc46" stroke-width="2.6" stroke-dasharray="5 4"/>
  <circle cx="57" cy="24" r="9" fill="#c2fc4633" stroke="#c2fc46"/><circle cx="57" cy="24" r="4.5" fill="#c2fc46"/>
  </g></svg>`

export function homeDrill(ctx){
  const saved=ctx.saved,inside=saved.filter(v=>v.inBox)
  const fastest=inside.reduce((p,r)=>Math.max(p,r.kmh),0)
  return `<div class="drill-row">
    <button class="drill-banner" data-action="challenge">${courtBadge}
    <span><b>10-serve challenge</b><small>How many can you land at pace?</small></span><i aria-hidden="true">→</i></button>
    ${saved.length?`<button class="best-banner" data-action="history">${icon('spark',28)}<span><b>${fastest?'Best in · '+ctx.speed(fastest)+' '+ctx.unit:'Your practice'}</b><small>${saved.length} saved · View placement</small></span><i aria-hidden="true">→</i></button>`:''}
    </div>`
}
export function challenge(ctx){
  const {$,speed,unit}=ctx
  let goal=speed(120),side=1,voice=true
  const best=ctx.saved.reduce((best,r)=>r.inBox?Math.max(best,r.kmh):best,0)
  if(best)goal=Math.round(speed(best*.9)/5)*5
  const update=()=>{
    goal=clamp(goal,speed(30),speed(260))
    $('pace').textContent=goal
    $('less').disabled=goal===speed(30);$('more').disabled=goal===speed(260)
  }
  ctx.modal('10-serve challenge',`<p>Score a point for every tracked serve that lands in the correct box at or above your target.</p>
  <div class="goal-setting">
    <div class="eyebrow">Target speed</div>
    <div class="goal-dial"><button id="less" aria-label="Reduce target by 5">−</button><div><strong id="pace"></strong> ${unit}</div><button id="more" aria-label="Raise target by 5">+</button></div>
    ${best?`<div class="small">Best in so far · ${speed(best)} ${unit}</div>`:''}
  </div>
  <div class="row spread"><b>Serve from</b>${seg('targetSide',[[1,'Deuce'],[-1,'Ad']],side,'Challenge side')}</div>
  <label class="switch">${icon('sound',19)} Read results aloud<input id="voiceGoal" type="checkbox" checked></label>
  <p class="small">Calibrate the court first. Serve from one side. Only mapped readings count, so a missed track earns a repeat. Check close calls after the set.</p>
  <div class="actions">${btn('openSet','Start with camera','video','primary wide')}${btn('setClip','Use a recorded set','upload','secondary wide')}</div>`,(a,v)=>{
    if(a==='targetSide'){
      side=+v
      document.querySelectorAll('[data-action="targetSide"]').forEach(el=>el.setAttribute('aria-pressed',String(+el.dataset.arg===side)))
    }
    if(a==='openSet'||a==='setClip'){
      const drill={target:unit==='mph'?goal*1.609344:goal,side,voice:voice&&a==='openSet',goal,unit}
      if(a==='setClip')ctx.pick('import',drill)
      else ctx.go('track',{drill})
    }
  })
  $('less').onclick=()=>{goal-=5;update()}
  $('more').onclick=()=>{goal+=5;update()}
  $('voiceGoal').onchange=e=>voice=e.target.checked
  update()
}
export const eligible=item=>!item.r.error&&['mapped','checked'].includes(item.mode)
export function readingLabel(item,drill){
  if(item.r.error)return 'Check timing'
  if(item.mode==='assumed')return 'Assumed distance'
  if(!eligible(item))return 'Check bounce'
  if(!item.r.inBox)return 'Fault'
  if(!drill)return 'In'
  return item.r.kmh+1e-7>=drill.target?'On target':'In, below target'
}
export function score(items,drill){
  const mapped=items.filter(eligible).reverse()
  const counted=drill?mapped.slice(0,10):mapped
  const inside=counted.filter(i=>i.r.inBox)
  const hits=inside.filter(i=>!drill||i.r.kmh+1e-7>=drill.target)
  const best=inside.reduce((max,i)=>Math.max(max,i.r.kmh),0)
  return {counted,inside,hits,best}
}
export function tally(ctx,s){
  const {drill,items}=s
  if(!drill)return ''
  const {counted,hits}=score(items,drill)
  const dots=Array.from({length:10},(_,i)=>!counted[i]?'':hits.includes(counted[i])?'hit':counted[i].r.inBox?'below':'out')
  return `<div class="drill-score" aria-live="polite">
    <div class="row spread"><b>${hits.length} point${hits.length===1?'':'s'} · ${counted.length}/10 serves</b><span>≥ ${drill.goal} ${drill.unit}</span></div>
    <div class="drill-ticks">${dots.map(v=>`<i class="${v}"></i>`).join('')}</div>
    ${counted.length===10?'<b class="lime">Set complete</b>':!s.marks&&!counted.length?'<b>Calibrate to start scoring</b>':''}
    </div>`
}
export function sessionPanel(ctx,s){
  const {speed,unit}=ctx
  const {counted,inside,hits,best}=score(s.items,s.drill)
  const available=s.items.filter(item=>eligible(item)&&!item.key).length
  if(!s.items.length||s.demo)return ''
  const pending=s.items.length-counted.length
  const stats=[['Best in',best?speed(best)+' '+unit:'—'],['In the box',counted.length?inside.length+' / '+counted.length:'—'],[s.drill?'On target':'Average in',s.drill?hits.length+' / '+counted.length:inside.length?speed(inside.reduce((t,i)=>t+i.r.kmh,0)/inside.length)+' '+unit:'—']]
  return `<section class="panel set-summary"><div class="row spread"><h2>${s.drill?'Challenge':'Session'} results</h2>${available?btn('batch','Save '+available+(available===1?' serve':' serves'),'check','primary sm'):''}</div>
    <div class="result-grid">${stats.map(([label,n])=>`<span><b>${n}</b>${label}</span>`).join('')}</div>
    ${pending?`<p class="small">${pending} awaiting review. Check the bounce to include ${pending===1?'it':'them'}.</p>`:''}
    ${s.drill?`<div class="marker-key"><span>On target</span><span>In, below target</span><span>Fault</span></div>`:''}
    </section>`
}
export function batchDialog(ctx,s,refresh){
  const list=s.items.filter(item=>eligible(item)&&!item.key)
  if(!list.length)return
  const caution=list.filter(i=>!i.t.precise||i.sensitive).length
  ctx.modal('Save mapped serves?',`<p>Check these ${list.length} readings before adding them to History. Untick any you want to review separately.</p>
  ${caution?`<p class="warn">${caution} with limited tracking or a sensitive court angle start unticked.</p>`:''}
  <div class="batch-list">${list.map((i,j)=>`<label><input type="checkbox" data-index="${j}" ${i.t.precise&&!i.sensitive?'checked':''}><span>#${s.items.length-s.items.indexOf(i)} · ${ctx.speed(i.r.kmh)} ${ctx.unit} · ${i.p.side>0?'Deuce':'Ad'}<small>${i.t.precise&&!i.sensitive?(s.drill?readingLabel(i,s.drill):'Mapped bounce'):'Check this reading'}</small></span><b class="${i.r.inBox?'lime':'warn'}">${i.r.inBox?'In':'Fault'}</b></label>`).join('')}</div>
  <p class="small">Only results are saved. Replays stay in this session.</p><div class="actions">${btn('confirmSet','Save selected','check','primary wide')}</div>`,a=>{
    if(a!=='confirmSet')return
    const rows=Array.from(document.querySelectorAll('.batch-list input:checked'),el=>list[+el.dataset.index])
    if(!rows.length)return
    ctx.writeBatch(rows)
    ctx.close();refresh()
  })
  const sync=()=>{const button=document.querySelector('[data-action="confirmSet"]');const n=document.querySelectorAll('.batch-list input:checked').length;button.textContent='Save selected ('+n+')';button.disabled=!n}
  document.querySelector('.batch-list').onchange=sync;sync()
}
