import {btn,icon,seg} from './ui.js'

const courtLines=`<g stroke-linecap="round" stroke-linejoin="round" fill="none"><rect x="6" y="7" width="120" height="62" fill="#144382" stroke="#85baff" stroke-width="1.5"/><path d="M6 15H126M6 61H126M34 15V61M98 15V61M34 38H98" stroke="#e1eeff" stroke-width="1.6"/><path d="M66 4V72" stroke="#041630" stroke-width="5"/><path d="M65 4V72" stroke="#fff" stroke-width="2"/></g>`
const drillArt=`<svg class="court-picture" viewBox="0 0 158 106" fill="none" aria-hidden="true"><g transform="translate(10,15) skewX(-14) rotate(-11 68 44) translate(8,0)">${courtLines}<path d="M34 15H65V38H34Z" fill="#9bdfff" opacity=".17"/><circle cx="43" cy="24" r="20" fill="#d2ff3844"/><circle cx="43" cy="24" r="11" stroke="#d2ff38" stroke-width="1.5"/><circle cx="43" cy="24" r="4.6" fill="#dcff50"/><path d="M125 55Q73 -7 43 24" stroke="#dcff50" stroke-dasharray="3.7 4" stroke-width="2.4" stroke-linecap="round"/></g></svg>`
const rigArt=`<svg class="court-picture" viewBox="0 0 158 106" fill="none" aria-hidden="true"><g transform="translate(22 9) scale(.98 .7) skewX(-12)">${courtLines}</g><path d="M23 22L55 82H101L139 22Z" fill="#85cfff" opacity=".23"/><path d="M23 22L55 82M139 22L101 82" stroke="#7cbdff" stroke-dasharray="4 3"/><g stroke-linecap="round" stroke-linejoin="round"><path d="M59 101 77 81 98 101M78 81V101" stroke="#b7c9e1" stroke-width="3"/><rect x="53" y="59" width="51" height="28" rx="5" fill="#0b1521" stroke="#f0f5ff" stroke-width="2"/><rect x="56" y="62" width="45" height="22" rx="3" fill="#1b5da6"/><path d="M58 76H99M79 73V81" stroke="#fff"/><circle cx="96" cy="67" r="2" fill="#d5ff4b"/><path d="M60 72Q77 67 94 79" stroke="#d5ff4b" stroke-width="1.5"/></g></svg>`
export function landing(ctx){
  const {speed,unit,saved}=ctx
  const inside=saved.filter(r=>r.inBox&&r.t.source!=='live')
  const best=inside.reduce((n,r)=>Math.max(n,r.kmh),0)
  return `<section class="showcourt">
    <div class="court-photo" aria-hidden="true"><div class="focus-pip"></div></div>
    <div class="court-title">
      <h1>Serve<br><em>speed</em></h1>
      <p>Track from contact to bounce.</p>
      <button class="demo-link" data-action="trackDemo">${icon('play',13)}Try demo</button>
    </div>
    <div class="start-actions">${btn('track','Start camera','camera','primary')}
${btn('import','Import video','film','secondary')}</div>
  </section>
  <section class="court-grid" aria-label="Practice options">
    <button class="route route-game" data-action="challenge">${drillArt}<span><b>10-serve challenge</b><small>Land it in at your target speed.</small></span></button>
    <button class="route route-setup" data-action="placement">${rigArt}<span><b>Camera setup</b><small>See where to put your phone.</small></span></button>
  </section>
  ${saved.length?`<button class="recent-practice" data-action="history">${icon('chart',18)}<span>${best?'Fastest in · '+speed(best)+' '+unit:'Your practice'}</span><span>${saved.length} saved</span></button>`:''}
  <div class="local-note">${icon('lock',15)} Video stays on your device</div>`
}
export function settings(ctx){
  const {unit}=ctx
  ctx.modal('Settings & tools',`<div class="kit">
    <div class="row spread"><b>Speed units</b>${seg('unit',[['km/h','km/h'],['mph','mph']],unit,'Display speed in')}</div>
    ${btn('placement','Camera setup','camera','plain')+btn('guide','Help & installation','help','plain')+btn('method','How speed is calculated','gauge','plain')}
    <h3>Other ways to measure</h3>
    ${btn('live','Live mic','wave','plain')+btn('manual','Enter frame numbers','clock','plain')+btn('record','Record a clip','video','plain')}
    </div>`)
}
export function setup(ctx,fromCamera=false){
  ctx.modal('Camera setup',`<div class="how-court">
    <div class="how-visual">
      <svg viewBox="0 0 360 224" role="img" aria-label="Above the court. Set the phone halfway along the side of the court beyond the doubles lines, facing across the net.">
      <defs><linearGradient id="fov" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#b9e0ff" stop-opacity=".02"/><stop offset="1" stop-color="#6fc3ff" stop-opacity=".5"/></linearGradient></defs>
      <rect width="360" height="224" rx="15" fill="#0d2037"/><g transform="translate(42,4) scale(2.1 1.75)">${courtLines}</g>
      <path d="M180 188 18 36H342Z" fill="url(#fov)"/><path d="M180 188 18 36M180 188 342 36" stroke="#95d6ff" stroke-width="1.5" stroke-dasharray="5 5"/>
      <path d="M52 97Q147 29 238 53" stroke="#ddff52" stroke-width="2.7" stroke-dasharray="5 4" stroke-linecap="round" fill="none"/>
      <g fill="#dbff4a" stroke="#0c2037" stroke-width="2"><circle cx="52" cy="97" r="7"/><circle cx="238" cy="53" r="6"/></g>
      <rect x="160" y="173" width="40" height="21" rx="4" fill="#cffa48"/><rect x="163" y="176" width="34" height="15" rx="2" fill="#0d2037"/>
      <path d="M181 173V152M174 158 181 151 188 158" stroke="#cffa48" stroke-width="2" fill="none"/><text x="180" y="214" text-anchor="middle" fill="white" font-size="14" font-weight="bold">Phone</text></svg>
    </div>
    <div class="how-copy">
      <h3>Film from the side</h3><p>Set the phone sideways on a steady support outside the sideline, level with the net.</p>
      <h3>Check the whole flight fits</h3><p>Include the toss, contact and first rebound. Use a yellow ball in good light.</p>
      <h3>Mark the service boxes</h3><p>Tap <b>Set court</b>. Check the suggested outline or tap four corners. Turn on <b>Auto-save clear serves</b> for hands-free practice.</p>
      </div>
      <div class="how-buttons">${fromCamera?btn('close','Got it','check','primary wide'):btn('track','Start camera','camera','primary wide')+btn('tutorial','Practise setup','frame','plain')}</div>
    </div>`)
}
// Top-down view from the server. Show the point only after the bounce has been located.
export function called(item,drill){
 const {r,p,mode,sensitive,t}=item
 if(r.error||mode==='outside')return '<div class="verdict fault">Check the track</div>'
 if(mode==='assumed')return '<div class="verdict rough">Assumes<br>17.4 m</div>'
 const zone=['Down the T','Body','Wide'][Math.min(2,Math.floor(Math.abs(p.bx)*3/4.115))]
 const marker=r.inBox?'#ccff48':'#ff967e'
 const choice=p.side===1?32:100
 const x=100+p.bx*16.5,y=154-p.by*16.5
 const caution=mode!=='checked'&&(sensitive||item.nearLine||!t.precise)
 const status=caution?(item.nearLine?'Check line':'Check bounce'):!r.inBox?'Fault':drill?(r.kmh+1e-7>=drill.target?'Point':'Below target'):zone
 return `<div class="land-mini"><svg viewBox="0 0 200 164" role="img" aria-label="Estimated bounce as seen from the server">
   <rect x="9.5" width="181" height="164" rx="4" fill="#113057"/>
   <rect x="${choice}" y="48" width="68" height="106" fill="#235898"/>
   <path d="M10 0V164M190 0V164M32 0V164M168 0V164M32 48H168M100 48V154" fill="none" stroke="#c6dcfc" stroke-width="2"/>
   <path d="M2 154H198" stroke="#d8e9ff" stroke-width="4"/>
   <circle cx="${x}" cy="${y}" r="19" fill="${marker}" opacity=".26"/><circle cx="${x}" cy="${y}" r="9" fill="${marker}" stroke="#0b1a32" stroke-width="3"/>
 </svg><span class="${r.inBox&&!caution?'lime':'warn'}">${r.inBox&&!caution?'In · ':''}${status}</span></div>`
}
