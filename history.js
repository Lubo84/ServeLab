import {icon,btn,seg,options} from './ui.js'
const fmt=(at,kind)=>new Date(at).toLocaleString('en-AU',kind==='date'?{weekday:'short',day:'numeric',month:'short',year:'numeric'}:{hour:'numeric',minute:'2-digit'})
const isMic=r=>r.t.source==='live'
const avg=rows=>rows.reduce((s,v)=>s+v.kmh,0)/rows.length
function placement(ctx,items){
  if(!items.length)return ''
  const inside=items.filter(r=>r.inBox)
  const zones=[[],[],[]]
  for(const r of inside)zones[Math.min(2,Math.floor(Math.abs(r.p.bx)*3/4.115))].push(r)
  const groups=zones.map((rows,i)=>`<div><b>${['T','Body','Wide'][i]}</b><span>${rows.length} in</span><strong>${rows.length?ctx.speed(avg(rows))+' '+ctx.unit:'—'}</strong></div>`).join('')
  const best=inside.reduce((best,r)=>!best||r.kmh>best.kmh?r:best,null)
  const displayed=items.slice(0,80)
  const pins=displayed.slice().reverse().map(r=>`<button data-action="view" data-arg="${r.key}" aria-label="Review landing at ${ctx.speed(r.kmh)} ${ctx.unit}, ${r.inBox?'in':'fault'}" class="landing-dot ${r.inBox?'good':'miss'} ${r===best?'top-dot':''}" style="left:${(220+33*r.p.bx)/4.4}%;top:${(309-33*r.p.by)/3.36}%"></button>`).join('')
  return `<section class="panel placement pad">
    <div class="map-visual"><div class="row spread"><h2>Placement</h2><span class="legend"><i></i> In <i></i> Fault</span></div>
    <div class="heat-court">
      <svg viewBox="0 0 440 336" role="img" aria-label="First bounce locations, looking towards the far service boxes from the baseline">
        <rect x="39" y="0" width="362" height="336" fill="#194b77"/>
        <rect x="84.2" y="97.8" width="271.6" height="211.2" fill="#245f93"/>
        <path d="M39 0V336M401 0V336M84.2 0V336M355.8 0V336M84.2 97.8H355.8M220 98V309" fill="none" stroke="#d7ecff" stroke-width="2"/>
        <path d="M129.5 98V309M174.75 98V309M265.25 98V309M310.5 98V309" stroke="#d7ecff55" stroke-dasharray="6 6"/>
        <path d="M20 309H420" stroke="#071323" stroke-width="10"/>
        <path d="M20 304H420" stroke="#f4fcff" stroke-width="2"/>
        <g fill="#d4e7f6" text-anchor="middle" font-size="12" letter-spacing="1.6" font-weight="700"><text x="220" y="60">SERVICE LINE</text><text x="152" y="331">DEUCE TARGET</text><text x="288" y="331">AD TARGET</text></g>
      </svg>${pins}</div>
      <p class="small">Tap a landing to review it. ${items.length>80?'Latest 80 shown.':''}</p>
    </div>
    <div class="zone-details"><span class="eyebrow">Average speed by placement</span>
    <div class="zone-table">${groups}</div>
    <p class="small">Each service box is split into thirds, from the centre line to the singles sideline. Averages include serves that landed in.</p>
    ${best?`<div class="pace-note">${icon('spark',24)}<span>Fastest in · ${ctx.speed(best.kmh)} ${ctx.unit}<small>${best.p.side===1?'Deuce':'Ad'} side · ${['Down the T','Body','Wide'][Math.min(2,Math.floor(Math.abs(best.p.bx)*3/4.115))]}</small></span></div>`:''}
    </div></section>`
}
export function historyView(ctx,{filter='all',date='all',side='both'}={}){
  const {main,$,go,speed}=ctx
  let list=[]
  function draw(){
    const showFilters=$('filters-panel')?.open
    const selection=[filter!=='all'?(filter==='live'?'Live mic':'Video'):'',side!=='both'?(side==='1'?'Deuce':'Ad'):'',date!=='all'?date:''].filter(Boolean)
    const rows=ctx.saved
    const days=[...new Set(rows.map(r=>fmt(r.at,'date')))]
    if(!days.includes(date))date='all'
    if(!rows.length){
      main.innerHTML=`<div class="page-head"><h1>History</h1></div>
        <section class="panel blank"><div class="blank-icon">${icon('history',46)}</div>
        <h2>Your first serve starts here</h2><p>Save a serve to track your fastest ball in, average speed and accuracy.</p>${btn('home','Measure a serve','video','primary')}</section>
        <p class="foot">${icon('lock',17)} History stays in this browser on this device.</p>`
      return
    }
    list=rows.filter(r=>(filter==='all'||(filter==='live')===isMic(r))&&(side==='both'||+side===r.p.side)&&(date==='all'||fmt(r.at,'date')===date))
    const inside=list.filter(r=>r.inBox)
    const best=inside.reduce((s,r)=>Math.max(s,r.kmh),0)
    const graph=list.slice(0,30).reverse(),top=Math.max(...graph.map(r=>r.kmh))
    const stats=[
      ['Best in',inside.length?speed(best):'–',ctx.unit],['Average in',inside.length?speed(avg(inside)):'–',ctx.unit],
      ['Serves in',list.length?Math.round(inside.length/list.length*100):'–','%'],['Total serves',list.length,'']
    ]
    main.innerHTML=`<div class="page-head"><h1>History</h1>${btn('csv','Export CSV','download','secondary sm').replace('<button',!list.length?'<button disabled':'<button')}</div>
    <details id="filters-panel" ${showFilters?'open':''}><summary>${icon('sliders',18)}${selection.join(' · ')||'All serves'}<b>Filter</b></summary><div class="filters">${seg('filter',[['all','All'],['video','Video'],['live','Live mic']],filter,'History source')}
      ${seg('filterSide',[['both','Both sides'],['1','Deuce'],['-1','Ad']],side,'Server side')}
      <select id="day" aria-label="Date">${options([['all','All dates'],...days.map(d=>[d,d])],date)}</select>
    </div></details>
    <p class="small">Practice estimates · Average speed from contact to bounce</p>
    <section class="panel summary">${stats.map(([label,n,unit])=>`<div><span>${label}</span><strong>${n}<small> ${unit}</small></strong></div>`).join('')}</section>
    ${list.length&&filter==='all'&&list.some(isMic)?'<p class="note">Includes experimental mic readings. Select Video for a more consistent comparison.</p>':''}
    ${placement(ctx,list)}
    ${graph.length>=2?`<section class="panel pad plot"><div class="row spread"><h2>Serve speeds</h2><span class="small">${graph.length===30?'Last 30':graph.length} serves · ${ctx.unit}</span></div>
      <div class="graph ${graph.length<=7?'full-numbers':graph.length<=15?'desktop-numbers':''}">${graph.map(r=>`<button class="${r.inBox?'in':''}" style="height:${r.kmh/top*100}%" data-action="view" data-arg="${r.key}" title="${speed(r.kmh)} ${ctx.unit} · ${r.inBox?'In':'Fault'}" aria-label="Review ${speed(r.kmh)} ${ctx.unit}, ${r.inBox?'in':'fault'}"><span>${speed(r.kmh)}</span></button>`).join('')}</div>
      <div class="row spread small"><span>Oldest</span><span class="legend"><i></i> In <i></i> Fault</span><span>Newest</span></div></section>`:''}
    <section class="panel serves">${list.map((r,i)=>`${i===0||fmt(list[i-1].at,'date')!==fmt(r.at,'date')?`<h3>${fmt(r.at,'date')}</h3>`:''}
      <button class="reading" data-action="view" data-arg="${r.key}"><span class="source">${icon(isMic(r)?'wave':'video')}<span>${r.t.source==='track'?'Tracked':r.t.source==='frames'?'Frames':isMic(r)?'Live mic':'Video'}<small>${fmt(r.at)}</small></span></span>
      <span class="place">${r.p.side>0?'Deuce':'Ad'}<small class="${r.inBox?'lime':'warn'}">${r.inBox?'In':'Fault'}</small></span><b>${speed(r.kmh)} <small>${ctx.unit}</small></b>${icon('edit',17)}</button>`).join('')||'<p class="pad">No serves match these filters.</p>'}</section>
    <div class="foot row spread"><span>${icon('lock',17)} ${ctx.persistent?'History stays in this browser.':'Browser storage is unavailable. Export before closing.'}</span><button data-action="clear">Clear history</button></div>`
    $('day').onchange=e=>{date=e.target.value;draw()}
  }
  function exportCsv(){
    const out=[['local_date','local_time','source','side','result','km_h','mph','distance_m','time_s','contact_x_m','from_baseline_m','bounce_x_m','past_net_m','start_video_s','end_video_s','slowdown','mic_position','sound_gap_s'],
      ...list.map(r=>[fmt(r.at,'date').replaceAll(',',''),fmt(r.at),r.t.source,r.p.side===1?'Deuce':'Ad',r.inBox?'In':'Fault',r.kmh.toFixed(2),(r.kmh/1.609344).toFixed(2),r.distance.toFixed(3),r.time.toFixed(5),r.p.lateral*r.p.side,r.p.forward,r.p.bx,r.p.by,r.t.start??'',r.t.end??'',r.t.factor??'',r.t.mic??'',r.t.gap??''])]
    const blob=new Blob([out.map(row=>row.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob); a.download='ServeLab-'+new Date().toISOString().slice(0,10)+'.csv'
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  draw()
  return {onUnit:draw,act(a,v){
    if(a==='filterSide'){side=v;draw()}
    if(a==='filter'){filter=v;draw()}
    if(a==='view'){
      const r=list.find(x=>x.key===+v)
      if(r)go('map',{...r,from:'history',back:()=>go('history',{filter,date,side})})
    }
    if(a==='csv')exportCsv()
    if(a==='clear')ctx.modal('Clear all history?',`<p>Delete ${ctx.saved.length===1?'the only saved serve':'all '+ctx.saved.length+' saved serves'} from this browser? This includes serves hidden by your filters.</p><div class="actions">${btn('close','Cancel')}${btn('clearAll','Delete all','trash','danger')}</div>`,a=>{
      if(a==='clearAll'){ctx.persist([]);ctx.close();draw();ctx.toast('History cleared')}
    })
  }}
}
