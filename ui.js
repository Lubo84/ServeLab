const icons={
  sliders:'<path d="M4 6h4m5 0h7M4 12h11m5 0h0M4 18h2m6 0h8"/><circle cx="10.5" cy="6" r="2.3"/><circle cx="17.5" cy="12" r="2.3"/><circle cx="9" cy="18" r="2.3"/>',
  film:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M2 9h20M7 4l3 5m4-5 3 5M10 12v5l4-2.5Z"/>',
  chart:'<path d="M4 20V12m8 8V4m8 16V8" stroke-width="3"/>',
  camera:'<path d="M3 7V4a1 1 0 0 1 1-1h3m10 0h3a1 1 0 0 1 1 1v3M3 17v3a1 1 0 0 0 1 1h3m10 0h3a1 1 0 0 0 1-1v-3"/><circle cx="12" cy="12" r="5.1" fill="currentColor" stroke="none"/>',
  muted:'<path d="M4 9h3l5-5v16l-5-5H4zM16 10l5 5m-5 0 5-5"/>',
  more:'<circle cx="5" cy="12" r="1.25"/><circle cx="12" cy="12" r="1.25"/><circle cx="19" cy="12" r="1.25"/>',
  racquet:'<path d="M3 21l5-5 1-7m-1 7 7-1"/><ellipse cx="15" cy="9" rx="7.8" ry="5.65" transform="rotate(-45 15 9)"/><path d="m3 21 3-3" stroke-width="3.4"/>',
  
  zoom:'<circle cx="10" cy="10" r="7"/><path d="m15.5 15.5 6 6M10 7v6M7 10h6"/>',
  shrink:'<circle cx="10" cy="10" r="7"/><path d="m15.5 15.5 6 6M7 10h6"/>',
  gauge:'<path d="M3.8 18.7a10 10 0 1 1 16.4 0z"/><path d="m12 14 4.8-5.5M5.3 12l1.8.4m.7-5 1.1 1.3m3.1-3v1.8"/><circle cx="12" cy="14" r="1" fill="currentColor"/>',
  wave:'<path d="M2 10v4m4-8v12m4-15v18m4-13v8m4-11v14m4-9v4"/>',
  history:'<path d="M3 10a9.25 9.25 0 1 1 1.8 7.7M3 4v6h6m3-3v5l3.5 2"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9.2 9a2.85 2.85 0 1 1 4.2 2.3c-1 .6-1.4.86-1.4 2.2M12 17h.01"/>',
  video:'<rect x="2" y="5" width="14" height="14" rx="2.4"/><path d="m16 10 6-3.5v11L16 14z"/>',
  upload:'<path d="M12 16V3m-5 5 5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v1"/>',
  book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  demo:'<circle cx="12" cy="12" r="9.5"/><path d="M10 8.6v6.8l5.5-3.4Z" fill="currentColor" stroke-width="1.2"/>',
  play:'<path d="M6 4v16l14-8Z" fill="currentColor"/>',
  pause:'<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  stop:'<rect x="5" y="5" width="14" height="14" rx="1" fill="currentColor"/>',
  back:'<path d="M5 5v14M19 5v14l-10-7Z"/>',next:'<path d="M19 5v14M5 5v14l10-7Z"/>',
  x:'<path d="m5 5 14 14M5 19 19 5"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  clock:'<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l3 2"/>',
  pin:'<circle cx="12" cy="12" r="7.5"/><path d="M12 1v5m11 6h-5m-6 11v-5M1 12h5"/><circle cx="12" cy="12" r="1"/>',
  mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-4 0h8"/>',
  download:'<path d="M12 3v12m5-5-5 5-5-5m-4 5v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
  trash:'<path d="M3 6h18m-15 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7"/>',
  edit:'<path d="M5 15 17 3a2 2 0 0 1 4 4L9 19l-6 2zM15 5l4 4"/>',
  share:'<circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><circle cx="5" cy="12" r="3"/><path d="m8 11 7-5M8 13l7 5"/>',
  info:'<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5m0-9v.1"/>',
  spark:'<path d="M3 17 10 10l4 4 7-9M4 4v4M2 6h4"/>',
  sound:'<path d="M4 9h3l5-5v16l-5-5H4zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  frame:'<path d="M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M8 21H4a1 1 0 0 1-1-1v-4m13 5h4a1 1 0 0 0 1-1v-4"/><circle cx="12" cy="12" r="4"/>'
}
export function icon(name,size=21) {return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85">${icons[name]||''}</svg>`}
export const btn=(action,title,ic='',classes='secondary',arg='')=>`<button type="button" class="btn ${classes}" data-action="${action}" data-arg="${arg}">${ic?icon(ic):''}${title}</button>`
export const xBtn=(action,label)=>`<button data-action="${action}" class="icon-btn" aria-label="${label}">${icon('x')}</button>`
export const seg=(action,values,active,label,extra='')=>`<div class="seg ${extra}" role="group" aria-label="${label}">${values.map(([v,n])=>`<button type="button" data-action="${action}" data-arg="${v}" aria-pressed="${v===active}">${n}</button>`).join('')}</div>`
export const options=(list,value)=>list.map(([k,v])=>`<option value="${k}" ${k===value?'selected':''}>${v}</option>`).join('')
export function diagram(n) {
  const lime='#c2fc46',grey='#8d9ba9',white='#e1e8ef',blue='#5e9bf7'
  const ball=(x,y,r)=>`<g transform="translate(${x} ${y}) scale(${r/10})"><circle r="10" fill="${lime}"/><path d="M-5 -9Q3 -2 -10 2M5 9Q-3 2 10 -2" stroke="#354b23" stroke-width="1.5"/></g>`
  const art=[
    `<rect x="11" y="20" width="98" height="58" rx="9" fill="#0c111a" stroke="${grey}" stroke-width="2.3"/>
    <rect x="16" y="25" width="88" height="48" rx="5" fill="#1c3451"/>
    <path d="M16 52H104V69Q104 73 99 73H21Q16 73 16 68Z" fill="#245894"/>
    <path d="M28 72L46 52H74L92 72M35 64H85M60 52V64" stroke="#9bc3fa" stroke-width="1.4"/>
    <path d="M32 55H88M32 55V61M88 55V61" stroke="${white}" stroke-width="2"/>
    <circle cx="94" cy="34" r="3.5" fill="#ff746b"/><rect x="18" y="43" width="3" height="12" rx="1.5" fill="#0c111a"/>
    <path d="M51 79 39 94M69 79 81 94M60 79V95" stroke="${grey}" stroke-width="3"/>${ball(39,40,7)}`,
    `<rect x="7" y="26" width="106" height="53" rx="7" stroke="${grey}" stroke-width="2" fill="#1c2a3d"/>
    <path d="M41 27V78M79 27V78" stroke="${grey}" stroke-width="2"/>
    <path d="M13 33h94M13 72h94" stroke="#708399" stroke-width="4" stroke-dasharray="5 6" stroke-linecap="butt"/>
    <path d="M10 63H110" stroke="${blue}" stroke-width="2"/>
    <circle cx="23" cy="45" r="5" fill="${grey}"/><circle cx="96" cy="58" r="5" fill="${grey}"/>
    <rect x="41" y="22" width="38" height="61" rx="4" stroke="${lime}" stroke-width="2.4" fill="#213552"/>
    <path d="M43 63H77" stroke="${blue}" stroke-width="2"/>${ball(60,51,9)}
    <path d="M56 13H64L60 18ZM56 92H64L60 87Z" fill="${lime}"/>`,
    `<path d="M5 83 28 26H92L115 83Z" fill="#1f4773" stroke="#82a9e1" stroke-width="1.8"/>
    <path d="M18 83 36 26M102 83 84 26M60 36V64M13 61H107M24 36H96" stroke="#d6e9ff" stroke-width="1.5"/>
    <path d="M11 62V50M109 62V50M11 52H109V61H11Z" stroke="#93adc6" stroke-width="1.5" fill="#121d31"/>
    <path d="M28 76Q36 5 78 43" stroke="${lime}" stroke-width="2.6" stroke-dasharray="4 5"/>
    <ellipse cx="78" cy="43" rx="14" ry="6" stroke="${lime}" stroke-width="1.6"/>
    <ellipse cx="78" cy="43" rx="6" ry="3" fill="${lime}"/>${ball(47,32,7)}`
  ]
  return `<svg class="diagram" viewBox="0 0 120 104" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${art[n]}</svg>`
}
