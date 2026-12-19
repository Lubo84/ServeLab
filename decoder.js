// Local MP4/MOV fast path for AVC and HEVC, including phone rotation.
// Profile compatibility in an HEVC codec string reverses the hvcC bit order.
export function hevcCodec(description,tag){
  const d=new Uint8Array(description)
  if(d.length<23||d[0]!==1)return null
  const profile=['','A','B','C'][d[1]>>6]+String(d[1]&31)
  const tier=(d[1]&32?'H':'L')+d[12]
  let flags=0
  for(let i=0;i<32;i++)flags|=((d[2+(i>>3)]>>(7-i%8))&1)<<i
  const constraints=[...d.subarray(6,12)]
  while(constraints.length&&!constraints.at(-1))constraints.pop()
  const hex=n=>n.toString(16).toUpperCase()
  return [tag,profile,hex(flags>>>0),tier,...constraints.map(n=>hex(n).padStart(2,'0'))].join('.')
}
// Reject unfamiliar tables and use the browser's normal media controls instead.
export function packets({tr,tbl,m,one,pts,hz,start,wait,file}){
  try{
    const read=i=>m.getUint32(i)
    const hdr=one(tr,'tkhd')
    if(!hdr)return null
    const mat=hdr.start+(m.getUint8(hdr.start)===1?52:40)
    const axes=[0,4,12,16].map(i=>m.getInt32(mat+i)/65536).join(',')
    const rotation=['1,0,0,1','0,1,-1,0','-1,0,0,-1','0,-1,1,0'].indexOf(axes)
    if(rotation<0)return null
    const table=(tag,width)=>{
      const h=one(tbl,tag)
      if(!h)return null
      const n=read(h.start+4)
      if(!n||n>300000||h.start+8+n*width>h.end)throw Error()
      return {n,at:i=>h.start+8+i*width}
    }
    const sd=table('stsd',8)
    if(sd?.n!==1)return null
    const entry=sd.at(0)
    const kind=String.fromCharCode(...new Uint8Array(m.buffer,entry+4,4))
    if(!['avc1','hvc1','hev1'].includes(kind))return null
    const end=entry+read(entry)
    if(end>one(tbl,'stsd').end||end<entry+86)return null
    const configBox=one({start:entry+86,end},kind==='avc1'?'avcC':'hvcC')
    if(!configBox||configBox.end-configBox.start<7)return null
    const description=m.buffer.slice(configBox.start,configBox.end)
    const codec=kind!=='avc1'?hevcCodec(description,kind):'avc1.'+[...new Uint8Array(description,1,3)].map(n=>n.toString(16).padStart(2,'0')).join('')
    if(!codec)return null
    const config={codec,description,codedWidth:m.getUint16(entry+32),codedHeight:m.getUint16(entry+34)}
    if(!config.codedWidth||!config.codedHeight||config.codedWidth*config.codedHeight>9000000)return null
    const sizes=one(tbl,'stsz'),map=table('stsc',12)
    const small=table('stco',4),offsets=small||table('co64',8),sync=table('stss',4)
    if(!sizes||!map||!offsets||read(sizes.start+8)!==pts.length||read(map.at(0))!==1)return null
    const fixed=read(sizes.start+4)
    if(!fixed&&sizes.start+12+4*pts.length>sizes.end)return null
    const frames=[]
    let k=0,s=0
    for(let c=0;c<offsets.n;c++){
      if(k+1<map.n&&read(map.at(k+1))===c+1)k++
      if(read(map.at(k)+8)!==1)return null
      const count=read(map.at(k)+4)
      if(!count||frames.length+count>pts.length)return null
      let offset=small?read(offsets.at(c)):Number(m.getBigUint64(offsets.at(c)))
      for(let f=0;f<count;f++){
        const n=frames.length,size=fixed||read(sizes.start+12+n*4)
        if(!size||size>16e6||!Number.isSafeInteger(offset)||offset+size>file.size)return null
        const key=!sync||s<sync.n&&read(sync.at(s))===n+1
        if(key)s++
        frames.push({key,offset,size,t:(pts[n]-start)/hz+wait})
        offset+=size
      }
    }
    if(frames.length!==pts.length||!frames[0].key||sync&&s!==sync.n)return null
    return {config,frames,rotation}
  }catch{return null}
}

// A rolling window bounds reads even on long recordings. VideoDecoder
// outputs frames in presentation order, including streams with B-frames.
export async function decodeClip(file,plan,startTime,signal,analyse){
  const {config,frames}=plan
  if(!globalThis.VideoDecoder||!(await VideoDecoder.isConfigSupported(config)).supported||signal.aborted)return false
  let fault,buffer,lo=0,hi=0,first=0
  for(let n=0;n<frames.length;n++)if(frames[n].key&&frames[n].t<=startTime)first=n
  const decoder=new VideoDecoder({
    output(frame){
      try{
        if(!signal.aborted&&!fault&&frame.timestamp/1e6>=startTime-.0001)analyse(frame.timestamp/1e6,frame)
      }catch(e){fault=e}finally{frame.close()}
    },
    error(e){fault=e}
  })
  const stop=()=>{if(decoder.state!=='closed')decoder.close()}
  signal.addEventListener('abort',stop,{once:true})
  try{
    decoder.configure(config)
    for(let i=first;i<frames.length&&!signal.aborted;i++){
      const {offset,size,key,t}=frames[i]
      if(!buffer||offset<lo||offset+size>hi){
        lo=offset
        hi=Math.min(file.size,lo+Math.max(size,2*1024*1024))
        buffer=await file.slice(lo,hi).arrayBuffer()
      }
      while(decoder.decodeQueueSize>6&&!signal.aborted&&!fault)await new Promise(res=>setTimeout(res,3))
      if(signal.aborted||fault)break
      decoder.decode(new EncodedVideoChunk({type:key?'key':'delta',timestamp:Math.round(t*1e6),data:new Uint8Array(buffer,offset-lo,size)}))
    }
    if(!signal.aborted&&!fault)await decoder.flush()
    return !fault
  }catch{return false}
  finally{signal.removeEventListener('abort',stop);stop()}
}
