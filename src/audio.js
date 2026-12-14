import { Tracker, frequency } from './music.js'

export const ensembles = {
  Sinfonieorchester: ['horn', 'strings', 'horn', 'strings', 'strings'],
  Streichensemble: Array(5).fill('strings'),
  'Virtueller Chor': Array(5).fill('choir'),
  Blechbläser: Array(5).fill('horn'),
  'Ambient Pad': Array(5).fill('pad'),
}
const spectra = {
  strings: [1, 0.62, 0.49, 0.35, 0.21, 0.23, 0.14, 0.12, 0.08, 0.08, 0.04, 0.05],
  horn: [1, 0.75, 0.45, 0.18, 0.1, 0.07, 0.04, 0.02],
  pad: [1, 0.25, 0.12, 0.07],
  lead: [1, 0.24, 0.14, 0.06, 0.03],
}

export class Engine {
  constructor() {
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 }))
    const gain = (to, value = 1) => {
      const node = ctx.createGain()
      node.gain.value = value
      node.connect(to)
      return node
    }
    this.output = gain(ctx.destination)
    this.mix = ctx.createDynamicsCompressor()
    this.mix.threshold.value = -12
    this.mix.connect(this.output)
    this.recordMix = gain(this.mix)
    this.band = gain(this.recordMix, 0.7)
    this.expression = gain(this.band)
    this.wet = gain(this.recordMix, 0.2)
    const room = ctx.createConvolver()
    const impulse = ctx.createBuffer(2, ctx.sampleRate * 1.7, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const a = impulse.getChannelData(c)
      for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length) ** 3
    }
    room.buffer = impulse
    this.band.connect(room).connect(this.wet)
    this.direct = gain(this.output, 0)
    this.voice = gain(this.direct)
    this.tracker = new Tracker(ctx.sampleRate)
    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = this.tracker.size
    this.samples = new Float32Array(this.tracker.size)
    this.parts = []
    this.ready = ctx.audioWorklet.addModule(import.meta.env.BASE_URL + 'processor.js').then(() => {
      this.corrector = new AudioWorkletNode(ctx, 'corrector')
    })
  }
  wave(type, hz) {
    let spectrum = spectra[type]
    if (type === 'choir') {
      // Approximate open vowel with three formant bands.
      const peak = (x, w) => Math.exp(-((x / w) ** 2))
      spectrum = Array.from({ length: 36 }, (_, i) => {
        const f = hz * (i + 1)
        return (
          (0.36 + 2.2 * peak(f - 750, 135) + 1.4 * peak(f - 1200, 155) + peak(f - 2550, 250)) /
          (i + 1)
        )
      })
    }
    return this.ctx.createPeriodicWave(
      new Float32Array(spectrum.length + 1),
      new Float32Array([0, ...spectrum]),
    )
  }
  play(n, type, bus, level, pan, fast = false) {
    const ctx = this.ctx,
      t = ctx.currentTime
    const amp = ctx.createGain(),
      stereo = ctx.createStereoPanner()
    stereo.pan.value = pan
    amp.connect(stereo).connect(bus)
    amp.gain.setValueAtTime(0, t)
    amp.gain.setTargetAtTime(
      level,
      t,
      fast || type === 'lead' ? 0.005 : type === 'horn' ? 0.025 : 0.052,
    )
    const hz = frequency(n),
      wave = this.wave(type, hz)
    const oscillators = (type === 'lead' ? [0] : [-5, 5]).map((detune) => {
      const osc = ctx.createOscillator()
      osc.setPeriodicWave(wave)
      osc.frequency.value = hz
      osc.detune.value = detune
      osc.connect(amp)
      osc.start()
      return osc
    })
    // Give sustained voices a gentle, staggered vibrato.
    const vibrato = type === 'strings' || type === 'choir' ? ctx.createOscillator() : null
    if (vibrato) {
      const depth = ctx.createGain()
      vibrato.frequency.value = 4.8 + pan
      depth.gain.setValueAtTime(0, t)
      depth.gain.linearRampToValueAtTime(type === 'choir' ? 11 : 6, t + 0.45)
      vibrato.connect(depth)
      depth.connect(oscillators[0].detune)
      vibrato.start()
    }
    return {
      n,
      type,
      setLevel(value) {
        if (level === value) return
        level = value
        amp.gain.setTargetAtTime(value, ctx.currentTime, 0.045)
      },
      stop() {
        const now = ctx.currentTime
        amp.gain.setTargetAtTime(0, now, fast || type === 'lead' ? 0.018 : 0.055)
        oscillators.forEach((o) => o.stop(now + 0.35))
        vibrato?.stop(now + 0.35)
      },
    }
  }
  lead(n) {
    this.solo?.stop()
    this.solo = n == null ? null : this.play(n, 'lead', this.recordMix, 0.18, 0)
  }
  accompany(chord, preset, counter, onChange, fast) {
    this.fast = fast
    this.voicing = chord
    const voices = chord?.voices ?? []
    // Preserve the running counterline when only the mix or third changes.
    const lineKey = counter && chord ? (chord.gains ? 'open-' + voices[0] : chord.label) : null
    if (lineKey !== this.lineKey) {
      clearInterval(this.line)
      this.lineKey = lineKey
      this.step = -1
      if (lineKey)
        this.line = setInterval(() => {
          this.step = (this.step + 1) % 6
          this.renderParts()
          onChange()
        }, 480)
    }
    this.preset = preset
    this.renderParts()
  }
  renderParts() {
    const chord = this.voicing
    const voices = chord?.voices ?? []
    if (chord && this.step >= 0) {
      const [a, b, c] = voices.slice(1, 4)
      const pattern = chord.gains ? [b, a, b, a, a + 12, b] : [b, c, b, a, c, b]
      voices[4] = pattern[this.step] + 12
    }
    const types = ensembles[this.preset]
    const next = voices.map((n, i) => {
      const old = this.parts[i]
      const type = types[i] ?? types[1]
      const level = (i === 0 ? 0.086 : 0.061) * (chord.gains?.[i] ?? 1)
      if (old?.n === n && old.type === type) {
        old.setLevel(level)
        return old
      }
      return this.play(
        n,
        type,
        this.expression,
        level,
        [0, -0.55, 0.35, -0.25, 0.58, -0.65][i],
        this.fast,
      )
    })
    for (const part of this.parts) if (!next.includes(part)) part.stop()
    this.parts = next
  }
  attach(stream) {
    this.tracker.reset()
    this.mic = this.ctx.createMediaStreamSource(stream)
    this.mic.connect(this.analyser)
    this.mic.connect(this.corrector)
  }
  route(monitor, correct) {
    this.micSignal?.disconnect(this.voice)
    this.micSignal = correct ? this.corrector : this.mic
    this.micSignal?.connect(this.voice)
    this.direct.gain.setTargetAtTime(monitor ? 0.75 : 0, this.ctx.currentTime, 0.01)
  }
  read(profile, threshold, correct) {
    this.analyser.getFloatTimeDomainData(this.samples)
    const p = this.tracker.read(this.samples, this.ctx.currentTime, profile, threshold)
    if (correct) this.corrector.port.postMessage(p ? 1 - frequency(p.midi) / p.hz : 0)
    return p
  }
  detach() {
    this.mic?.mediaStream.getTracks().forEach((t) => t.stop())
    this.mic?.disconnect()
    this.corrector?.disconnect()
    this.micSignal = this.mic = null
  }
  record() {
    const worker = new Worker(new URL('./encoder.js', import.meta.url), { type: 'module' })
    worker.postMessage(this.ctx.sampleRate)
    const sink = new AudioWorkletNode(this.ctx, 'capture', {
      channelCount: 1,
      channelCountMode: 'explicit',
    })
    this.recordMix.connect(sink)
    this.voice.connect(sink)
    sink.connect(this.ctx.destination)
    const result = new Promise((resolve, reject) => {
      worker.onmessage = (e) => resolve(e.data)
      worker.onerror = reject
    })
    result.catch(() => {})
    sink.port.onmessage = ({ data }) => worker.postMessage(data, data ? [data.buffer] : [])
    return async () => {
      sink.port.postMessage('finish')
      try {
        return await result
      } finally {
        worker.terminate()
        this.voice.disconnect(sink)
        this.recordMix.disconnect(sink)
        sink.disconnect()
      }
    }
  }
}
