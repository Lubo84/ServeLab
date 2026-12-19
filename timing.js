import {packets} from './decoder.js'
// Read just the MP4/MOV movie metadata from local files. Avoid reading
// the entire movie into memory. Missing/fragmented tables fall back to
// the user-selected playback frame interval.
export async function frameIndex(file,duration,fast=false) {
  if (!file || !Number.isFinite(duration)) return null
  const read = async (a,b) => new DataView(await file.slice(a,b).arrayBuffer())
  function box(v,i,limit) {
    if (i+8>limit) return null
    const tag=String.fromCharCode(...new Uint8Array(v.buffer,i+4,4))
    let len=v.getUint32(i), h=8
    if(len===1) {len=Number(v.getBigUint64(i+8)); h=16}
    if(!len) len=limit-i
    if(!Number.isSafeInteger(len)||len<h||len>limit-i)return null
    return {tag,start:i+h,end:i+len}
  }
  try {
    let offset=0, m
    for(let j=0;j<128&&offset+8<=file.size;j++) {
      const b=box(await read(offset,offset+16),0,file.size-offset)
      if(!b)return null
      if(b.tag==='moov') {
        if(b.end-b.start>12e6) return null
        m=await read(offset+b.start,offset+b.end)
        break
      }
      offset+=b.end
    }
    if(!m) return null
    function children(parent,tag) {
      const out=[]
      if(!parent)return out
      for(let i=parent.start; i<parent.end;) {
        const b=box(m,i,parent.end)
        if(!b)break
        if(b.tag===tag)out.push(b)
        i=b.end
      }
      return out
    }
    const one=(p,t)=>children(p,t)[0]
    const root={start:0,end:m.byteLength}
    if(one(root,'mvex'))return null
    const timescale=header=>m.getUint32(header.start+(m.getUint8(header.start)===1?20:12))
    for(const tr of children(root,'trak')) {
      const media=one(tr,'mdia'), h=one(media,'hdlr')
      if(!h || m.getUint32(h.start+8)!==0x76696465) continue
      const hz=timescale(one(media,'mdhd'))
      if(!hz) return null
      const tbl=one(one(media,'minf'),'stbl'), decode=one(tbl,'stts'), comp=one(tbl,'ctts')
      if(!decode) return null
      const pts=[]
      let t=0
      function entries(b,callback) {
        const count=m.getUint32(b.start+4)
        if(b.start+8+count*8>b.end||count>300000)throw Error()
        for(let i=b.start+8;i<b.start+8+count*8;i+=8) {
          const repeat=m.getUint32(i)
          const val=m.getUint8(b.start)===1?m.getInt32(i+4):m.getUint32(i+4)
          callback(repeat,val)
        }
      }
      entries(decode,(n,step)=>{
        if(pts.length+n>300000||step<=0)throw Error()
        for(let j=0;j<n;j++){pts.push(t); t+=step}
      })
      if(comp) {
        let a=0
        entries(comp,(n,shift)=>{
          if(a+n>pts.length)throw Error()
          for(let j=0;j<n;j++)pts[a++]+=shift
        })
        if(a!==pts.length) return null

      }
      if(pts.length<3)return null
      const step=t/hz/pts.length
      if(step<1/500||step>1/8) return null
      let start=pts[0], wait=0
      const edit=one(one(tr,'edts'),'elst')
      if(edit) {
        const n=m.getUint32(edit.start+4), wide=m.getUint8(edit.start)===1
        if(n>2) return null
        for(let i=0;i<n;i++){
          const a=edit.start+8+i*(wide?20:12)
          const offset=wide?Number(m.getBigInt64(a+8)):m.getInt32(a+4)
          if(m.getUint32(a+(wide?16:8))!==65536)return null
          if(offset===-1&&i===0)wait=(wide?Number(m.getBigUint64(a)):m.getUint32(a))/timescale(one(root,'mvhd'))
          else if(i===n-1)start=offset
          else return null
        }
      }
      const plan=fast?packets({tr,tbl,m,one,pts,hz,start,wait,file}):null
      if(comp)pts.sort((a,b)=>a-b)
      const times=pts.map(v=>(v-start)/hz+wait).filter(x=>x>=-.0001&&x<duration-.0001)
      if(times.length<3 || times[0]>.12 || Math.abs(times.at(-1)+step-duration)>.15) return null
      times[0]=Math.max(0,times[0])
      if(times.some((x,i)=>!Number.isFinite(x)||(i&&x<=times[i-1])))return null
      return {times,step,fps:1/step,plan}
    }
  } catch { /* Browser time controls still work without an index. */ }
  return null
}
export function atFrame(times,t) {
  let a=0,b=times.length
  while(a+1<b) {
    const mid=(a+b)>>1
    if(times[mid]<=t+.000001)a=mid
    else b=mid
  }
  return a
}
