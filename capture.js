class Capture extends AudioWorkletProcessor {
  constructor(){
    super()
    this.pcm = new Int16Array(15*16000)
    this.n = 0
    this.port.onmessage = () => this.finish()
  }
  finish(){
    if (!this.pcm) return
    const data = this.pcm.slice(0,this.n)
    this.pcm = null
    this.port.postMessage(data,[data.buffer])
  }
  process([channels]){
    if (!this.pcm) return false
    if (channels.length) for (const x of channels[0]){
      this.pcm[this.n++] = Math.max(-32768,Math.min(32767,x*32768))
      if (this.n === this.pcm.length){ this.finish(); return false }
    }
    return true
  }
}
registerProcessor("capture",Capture)
