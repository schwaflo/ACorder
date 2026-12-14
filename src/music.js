import { PitchDetector } from 'pitchy'

export const notes = ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'As', 'A', 'B', 'H']
export const frequency = (n) => 440 * 2 ** ((n - 69) / 12)
export const name = (n) => notes[n % 12] + (Math.floor(n / 12) - 1)
export const profiles = {
  Gesang: [75, 1200],
  Summen: [70, 800],
  Pfeifen: [350, 3600],
  Trompete: [145, 1600],
  Blasinstrument: [60, 2600],
  Klavier: [55, 2500],
}

export class Tracker {
  constructor(rate) {
    this.rate = rate
    this.size = rate > 60000 ? 4096 : 2048
    this.detector = PitchDetector.forFloat32Array(this.size)
    this.detector.minVolumeDecibels = -50
    this.reset()
  }
  reset() {
    this.last = this.candidate = null
    this.validUntil = 0
  }
  read(samples, time, profile, threshold) {
    const [min, max] = profiles[profile]
    let power = 0
    for (const x of samples) power += x * x
    const level = Math.sqrt(power / samples.length)
    const [hz, clarity] =
      level > 10 ** (threshold / 20) ? this.detector.findPitch(samples, this.rate) : [0, 0]
    if (hz >= min && hz <= max && clarity > 0.88) {
      const exact = 69 + 12 * Math.log2(hz / 440)
      const midi =
        this.last && Math.abs(exact - this.last.midi) < 0.64 ? this.last.midi : Math.round(exact)
      // Two consistent frames suppress attacks and brief octave errors.
      if (midi === this.candidate || midi === this.last?.midi) {
        this.last = { midi, hz, level }
        this.validUntil = time + 0.105
      }
      this.candidate = midi
    } else this.candidate = null
    if (time > this.validUntil) this.last = null
    return this.last
  }
}

const major = [0, 2, 4, 5, 7, 9, 11],
  minor = [0, 2, 3, 5, 7, 8, 10]
export const keys = [major, minor].flatMap((scale, mode) =>
  notes.map((n, root) => ({
    mode: mode ? 'Moll' : 'Dur',
    label: n + (mode ? '-Moll' : '-Dur'),
    scale: scale.map((x) => (x + root) % 12),
  })),
)
const relative = (a, b) => (((a - b) % 12) + 12) % 12
export class Harmony {
  history = []
  key = null
  chord = null

  remember(pc) {
    this.history = [pc, ...this.history].slice(0, 20)
  }

  infer(mode, pc) {
    // Recency, tonic/fifth emphasis and a switching cost keep ambiguous phrases stable.
    const score = (key) => {
      // Prefer a tonic chord that can carry both notes across a key change.
      const tonic = [key.scale[0], key.scale[2], key.scale[4]]
      const shared = mode && tonic.includes(pc) && tonic.includes(this.history[1])
      return this.history.reduce(
        (sum, n, i) => {
          const degree = key.scale.indexOf(n)
          return sum + (degree < 0 ? -4 : [1.1, 0, 0.35, 0, 0.65, 0, 0][degree]) * 0.94 ** i
        },
        (this.key === key ? 1.65 : 0) +
          (key.scale[0] === this.history.at(-1) ? 1 : 0) +
          (shared ? 0.4 : 0),
      )
    }
    // A directed key must include the current melody, even after a chromatic change.
    const options = mode ? keys.filter((k) => k.mode === mode && k.scale.includes(pc)) : keys
    return options.reduce((best, k) => (score(k) > score(best) ? k : best))
  }

  next(midi, fixed, remember = true, mode = null, hold = false) {
    const pc = midi % 12
    if (remember) this.remember(pc)
    if (keys[fixed]) mode = null
    if (
      hold &&
      this.chord &&
      this.key &&
      (!mode || this.key.mode === mode) &&
      (!keys[fixed] || keys[fixed] === this.key)
    )
      return this.voicing()
    this.key = keys[fixed] ?? this.infer(mode, pc)
    return this.choose(pc, { mode, tonicOnly: hold && keys[fixed] })
  }

  // A downbeat changes the chord within the current key. Never count the
  // spacebar as a pitch, and prefer another triad if the melody allows it.
  downbeat(midi, key = this.key, previous = this.chord?.tones[0], mode = null) {
    const pc = midi % 12
    this.remember(pc)
    this.key = key ?? this.infer(mode, pc)
    return this.choose(pc, { mode, previous, change: true })
  }

  choose(pc, { mode, tonicOnly = false, previous = this.chord?.tones[0], change = false }) {
    const { scale } = this.key
    const inKey = scale.includes(pc)
    // I, IV and V (i, iv and v in natural minor) cover all seven scale tones.
    const candidates = scale.flatMap((root, i) => {
      if (tonicOnly && i !== 0) return []
      if (mode && ![0, 3, 4].includes(i)) return []
      const tones = [root, scale[(i + 2) % 7], scale[(i + 4) % 7]]
      if ((mode || change) && inKey && !tones.includes(pc)) return []
      const quality =
        relative(tones[2], root) === 6 ? '°' : relative(tones[1], root) === 3 ? 'm' : ''
      if (change && quality === '°') return []
      const score =
        (tones.includes(pc) ? 10 : 0) +
        [3, 0, 0, 2, 2, 1, 0][i] +
        (root === previous ? (change ? (inKey ? -5 : 10) : 3) : 0) +
        (root === pc ? 1 : 0) +
        (relative(root, previous) === 5 ? 1.5 : 0) -
        (quality === '°' ? 2 : 0)
      return { tones, label: notes[root] + quality, score }
    })
    // A passing chromatic note keeps the accompaniment in the selected key.
    this.chord = candidates.sort((a, b) => b.score - a.score)[0]
    return this.voicing()
  }

  voicing() {
    const tones = this.chord.tones
    const bass = 36 + tones[0]
    const upper = tones.map((pc) => 53 + relative(pc, 53)).sort((a, b) => a - b)
    return { ...this.chord, key: this.key.label, voices: [bass, ...upper, upper[0] + 12] }
  }
}
