import test from 'node:test'
import assert from 'node:assert/strict'
import { Tracker, Harmony, frequency, keys, profiles } from '../src/music.js'
import { quantize, scoreABC, scoreXML } from '../src/notation.js'

function input(pitch, profile, amplitude = 0.1) {
  const tracker = new Tracker(48000)
  const data = Float32Array.from({ length: tracker.size }, (_, i) => {
    const phase = (i * 2 * Math.PI * pitch) / tracker.rate
    return amplitude * (Math.sin(phase) + 0.7 * Math.sin(2 * phase) + 0.4 * Math.sin(3 * phase))
  })
  const read = (time) => tracker.read(data, time, profile, -40)
  return { data, read }
}
test('Instrument profiles accept stable monophonic tones with harmonics', () => {
  for (const [i, profile] of Object.keys(profiles).entries()) {
    const n = [57, 48, 88, 67, 62, 45][i]
    const { read } = input(frequency(n), profile)
    assert.equal(read(0), null)
    assert.equal(read(0.015)?.midi, n, profile)
  }
})
test('Gate, range, release and held notes', () => {
  const { data, read } = input(440, 'Trompete')
  read(0)
  for (let i = 1; i < 501; i++) assert.equal(read(i * 0.015).midi, 69)
  data.fill(0)
  assert.equal(read(7.56).midi, 69)
  assert.equal(read(7.63), null)
  for (const s of [input(110, 'Pfeifen'), input(440, 'Gesang', 0.001)]) {
    s.read(0)
    assert.equal(s.read(0.015), null)
  }
})
test('All diatonic pitches belong to the selected chord in all 24 keys', () => {
  keys.forEach(({ scale, label }, i) => {
    const h = new Harmony()
    for (const n of scale) {
      const c = h.next(60 + n, String(i))
      assert.equal(c.key, label)
      assert.ok(c.tones.includes(n))
      assert.ok(c.voices.slice(1, 4).every((n) => n >= 53 && n < 65))
      assert.ok(c.voices.every((x) => c.tones.includes(x % 12)))
    }
  })
})
test('Key inference and cadence', () => {
  const harmony = new Harmony()
  const chords = [60, 64, 67, 65, 69, 71, 72].map((n) => harmony.next(n, 'auto'))
  assert.ok(chords.every((c) => c.key === 'C-Dur'))
  assert.deepEqual(
    chords.slice(-2).map((c) => c.label),
    ['G', 'C'],
  )
  for (const n of [66, 70, 73, 75, 77, 78, 70]) harmony.next(n, 'auto')
  assert.notEqual(harmony.key.label, 'C-Dur')
  const minor = new Harmony()
  for (const n of [69, 72, 76, 77, 74, 71, 69]) minor.next(n, 'auto')
  assert.equal(minor.key.label, 'A-Moll')
})
test('Score removes outer rests, preserves internal rests and ties across bars', () => {
  const score = quantize(
    [
      { at: 0 },
      { at: 1, midi: 61, chord: 'Cis' },
      { at: 4 },
      { at: 4.3, midi: 60, chord: 'C' },
      { at: 4.9 },
    ],
    6,
  )
  assert.deepEqual(
    score.map((e) => e.duration),
    [16, 4, 2, 4],
  )
  assert.match(scoreXML(score), /<tie type="start"\/>/)
  assert.match(scoreXML(score), /<measure number="2">/)
  assert.match(scoreABC(score), /\^C16- \| \^C4 z2 "C"=C4/)
  assert.deepEqual(quantize([{ at: 0 }], 10), [])
})
test('Anchor preserves C major through a run and uses the tonic of a fixed key', () => {
  const h = new Harmony()
  for (const n of [60, 62, 64, 65, 67, 65, 64, 62]) {
    assert.equal(h.next(n, 'auto', true, null, true).label, 'C')
  }
  assert.notEqual(h.next(62, 'auto').label, 'C')
  assert.equal(new Harmony().next(62, '21', true, null, true).label, 'Am')
})

test('Space requests a different diatonic chord instead of copying the melody as root', () => {
  const h = new Harmony()
  h.next(60, 'auto')
  const history = h.history.length
  assert.equal(h.downbeat(69).label, 'F')
  assert.equal(h.history.length, history + 1)
  assert.equal(h.next(64, 'auto', true, null, true).label, 'F')
  assert.equal(h.downbeat(62).label, 'G')
  assert.equal(h.downbeat(60).label, 'C')
  assert.equal(h.key.label, 'C-Dur')
  assert.equal(h.downbeat(61).label, 'C')
})
test('Cued chord stays in the fixed key and follows every scale tone', () => {
  keys.forEach((key, i) => {
    const h = new Harmony()
    h.next(60 + key.scale[0], String(i), true, null, true)
    for (const pc of key.scale) {
      const chord = h.downbeat(60 + pc)
      assert.equal(chord.key, key.label)
      assert.ok(chord.tones.includes(pc))
      assert.ok(chord.tones.every((n) => key.scale.includes(n)))
      assert.equal(h.next(60, String(i), true, null, true).label, chord.label)
    }
  })
})
