// All spatial input is in metres, viewed from the server. bx is signed
// (right positive), by is the depth past the net. Times are seconds.
export const court = { half: 11.885, width: 8.23, box: 6.4, alley: 5.485 }
export const initialPosition = () => ({side:1, lateral:1, forward:0.5, bx:-2, by:5.75})
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi))
export const mph = k => k / 1.609344
export function isIn(p) {
  return p.bx*p.side<=0 && Math.abs(p.bx)<=court.width/2 && p.by>=0 && p.by<=court.box
}
export function distance(p) {
  return Math.hypot(court.half - p.forward + p.by, p.bx - p.side*p.lateral)
}
// Microphone presets, 1 m high. Estimate the imbalance in propagation
// time from a 2.7 m high contact vs a ground bounce.
export function delay(p, mic) {
  const x = mic === 'back' ? 0 : mic === 'left' ? -6.4 : 6.4
  const y = mic === 'back' ? -3 : court.half
  const toFirst = Math.hypot(x-p.side*p.lateral,y-p.forward,1.7)
  const toLast = Math.hypot(x-p.bx,y-court.half-p.by,1)
  return (toLast-toFirst)/343
}
export function measure(p,t) {
  const d = distance(p)
  const dt = t.source==='live' ? t.gap-delay(p,t.mic) : (t.end-t.start)/(t.factor||1)
  const k = 3.6*d/dt
  if(!Number.isFinite(k) || !Number.isFinite(dt) || dt<=0) return {error:'Mark the first bounce after racquet contact.'}
  if(k<20 || k>280) return {error:'Check the timing, playback speed and bounce. This falls outside the 20–280 km/h measuring range.'}
  // A transparent sensitivity scenario, not a statistical confidence interval.
  const delta = t.source==='live' ? 0.02 : (t.step||1/30)/(t.factor||1)
  return {distance:d, time:dt, kmh:k, fast:3.6*(d+0.5)/(dt-delta), slow:3.6*(d-0.5)/(dt+delta), delta, inBox:isIn(p)}
}

// A streaming transient detector. Samples never leave the device. A short
// energy window plus first difference favours sharp attacks over wind.
export class Impacts {
  constructor(rate,send,level=1) {
    this.rate=rate; this.send=send; this.block=Math.round(rate*.004)
    this.index=0; this.last=0; this.sum=0; this.peak=0; this.noise=.001; this.short=.001
    this.lastHit=-1; this.scale=level; this.meter=0; this.reset()
  }
  reset() { this.ready=this.index/this.rate+.72; this.hit=null; this.quiet=0 }
  push(data) {
    for(let i=0;i<data.length;i++) {
      const x=data[i], high=x-this.last
      this.last=x; this.peak=Math.max(this.peak,Math.abs(x))
      this.sum+=x*x+high*high*2; this.index++
      if(this.index%this.block===0) {
        this.analyse(Math.sqrt(this.sum/this.block),this.peak,(this.index-this.block)/this.rate)
        this.sum=0; this.peak=0
      }
    }
  }
  analyse(r,pk,s) {
    const old=this.noise, short=this.short
    this.meter=Math.max(pk,this.meter*.92)
    if((this.index/this.block)%15===0) this.send({type:'level',value:this.meter,noise:old,ready:s>this.ready,hold:Math.max(0,this.quiet-s),waiting:!!this.hit})
    this.noise+=((r<old||s<this.ready-.2)?.045:.006)*(Math.min(r,old*6+.003)-old)
    this.short+=.15*(r-this.short)
    if(s<this.ready || s<this.quiet) return
    if(this.hit && s-this.hit.s>1.18) this.hit=null
    const second=!!this.hit
    const threshold=Math.max((second?.0045:.009)*this.scale,old*(second?3.2:4.8)*this.scale,short*1.78)
    if(r<threshold || pk<threshold*1.14 || s-this.lastHit<.12) return
    this.lastHit=s
    if(!second) {
      this.hit={s,r}
      return
    }
    const gap=s-this.hit.s
    // Ignore early echoes. Much stronger onsets can be new contacts.
    if(gap<.21 || r>this.hit.r*3) {
      if(r>this.hit.r*1.6) this.hit={s,r}
      return
    }
    this.send({type:'pair',gap})
    this.hit=null
    this.quiet=s+2.65
  }
}
