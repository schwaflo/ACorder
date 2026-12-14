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
