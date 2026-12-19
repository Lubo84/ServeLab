import { Impacts } from './physics.js'
class Listen extends AudioWorkletProcessor {
  constructor(opts) {
    super()
    this.detect=new Impacts(sampleRate, msg=>this.port.postMessage(msg), opts.processorOptions.sensitivity)
    this.port.onmessage=()=>this.detect.reset()
  }
  process(inputs) {
    if(inputs[0]?.[0]) this.detect.push(inputs[0][0])
    return true
  }
}
registerProcessor('serve-timing',Listen)
