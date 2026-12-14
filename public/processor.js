// Two overlapping delay taps shift the monitored voice by small intervals.
class Corrector extends AudioWorkletProcessor {
  constructor() {
    super()
    this.ring = new Float32Array(8192)
    this.head = this.phase = this.speed = this.target = 0
    this.port.onmessage = (e) => {
      this.target = e.data
    }
  }
  tap(phase) {
    const index = this.head - (phase * 0.036 + 0.002) * sampleRate
    const base = Math.floor(index)
    const frac = index - base
    return this.ring[base & 8191] * (1 - frac) + this.ring[(base + 1) & 8191] * frac
  }
  process(inputs, outputs) {
    const source = inputs[0][0]
    if (!source) return true
    const out = outputs[0][0]
    for (let i = 0; i < out.length; i++) {
      this.ring[this.head] = source[i]
      this.speed += (this.target - this.speed) * 0.0015
      this.phase = (1 + this.phase + this.speed / (sampleRate * 0.036)) % 1
      const w = 0.5 - 0.5 * Math.cos(this.phase * Math.PI * 2)
      out[i] = w * this.tap(this.phase) + (1 - w) * this.tap((this.phase + 0.5) % 1)
      this.head = (this.head + 1) & 8191
    }
    return true
  }
}
registerProcessor('corrector', Corrector)

class Capture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.data = new Float32Array(8192)
    this.used = 0
    this.port.onmessage = () => {
      this.port.postMessage(this.data.slice(0, this.used))
      this.port.postMessage(null)
      this.done = true
    }
  }
  process(inputs) {
    if (this.done) return false
    const source = inputs[0][0]
    if (source) {
      this.data.set(source, this.used)
      this.used += source.length
      if (this.used === this.data.length) {
        this.port.postMessage(this.data, [this.data.buffer])
        this.data = new Float32Array(8192)
        this.used = 0
      }
    }
    return true
  }
}
registerProcessor('capture', Capture)
