// The offline cache includes public application code and visual assets
// only. Never cache recordings, measurements, sign-in flows or redirects.
const cacheName='servelab-courtside-4'
const local=['./','index.html','app.js','camera.js','lines.js','practice.js','replay.js','decoder.js','scale.js','trace.js','vision.js','ui.js','video.js','map.js','live.js','history.js','listener.js','timing.js','physics.js','style.css','manifest.webmanifest','assets/mark.svg','courtside.js','court.css','assets/serve-contact.webp','assets/sample.mp4','assets/sample.webm','assets/DMSans_400Regular.woff2','assets/DMSans_700Bold.woff2','assets/BarlowCondensed_700Bold_Italic.woff2','assets/icon-180.png','assets/icon-192.png','assets/icon-512.png']
const allowed=new Set(local.map(path=>new URL(path,self.registration.scope).href))
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(cacheName)
  await Promise.allSettled([...allowed].map(async url=>{
    const res=await fetch(url,{cache:'reload'})
    if(res.ok&&!res.redirected&&res.type==='basic')await cache.put(url,res)
  }))
  await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const old=await caches.keys()
  await Promise.all(old.filter(k=>(k==='servelab-3'||k.startsWith('servelab-courtside-'))&&k!==cacheName).map(k=>caches.delete(k)))
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!allowed.has(e.request.url)||e.request.headers.has('range'))return
  e.respondWith((async()=>{
    try{return await fetch(e.request)}
    catch{return (await caches.match(e.request))||Response.error()}
  })())
})
