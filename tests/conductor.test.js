import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attitude, tilt, Phrase } from '../src/conductor.js'

test('Calibration, dead zone, range and rotated screen', () => {
  const center = attitude(30, 0)
  assert.deepEqual(tilt(attitude(32, 2), center), { x: 0, y: 0 })
  assert.equal(tilt(attitude(30, -40), center).x, -1)
  assert.equal(tilt(attitude(58, 0), center).y, 1)
  assert.equal(tilt(attitude(30, 0, 90), attitude(0, 0, 90)).x, 1)
  assert.equal(tilt(attitude(0, 30, 90), attitude(0, 0, 90)).y, -1)
})
test('Open fifth, third confirmation, held nonchord tones and manual override', () => {
  const phrase = new Phrase()
  phrase.hear(60, 'auto')
  assert.equal(phrase.arrange(0, 0).label, 'C5')
  assert.equal(phrase.hear(67, 'auto'), 0)
  assert.equal(phrase.hear(63, 'auto'), 160)
  assert.equal(phrase.arrange(0, 0).label, 'C5')
  phrase.confirm(63)
  assert.equal(phrase.arrange(0, 0).label, 'Cm')
  assert.equal(phrase.arrange(1, 0).label, 'Cm')
  // Re-articulating the same pitch applies the new mode.
  phrase.hear(63, 'auto')
  assert.equal(phrase.arrange(1, 0).label, 'Es')
  assert.equal(phrase.hear(65, 'auto'), 650)
  assert.equal(phrase.arrange(0, 0).label, 'Cm')
  phrase.confirm(65)
  assert.equal(phrase.arrange(0, 0).label, 'F5')
})
test('Tilt changes mix continuously and keeps the selected root', () => {
  const p = new Phrase()
  p.hear(65, '21')
  assert.equal(p.arrange(0, 0).label, 'Am')
  assert.equal(p.arrange(1, 0).label, 'Am')
  p.hear(65, '21')
  assert.equal(p.arrange(1, 0).label, 'A')
  for (const axis of [-1, 1]) {
    const small = p.arrange(axis, -1),
      large = p.arrange(axis, 1)
    assert.deepEqual(small.voices, large.voices)
    assert.equal(small.gains.filter((level) => level > 0).length, 3)
    assert.equal(large.gains.filter((level) => level > 0).length, 6)
    assert.equal(small.gains[4], 0)
    assert.ok(large.gains[4] > p.arrange(axis, 0).gains[4])
  }
})
test('Held E keeps A minor until re-articulated in major', () => {
  const p = new Phrase()
  p.hear(60, 'auto')
  p.hear(64, 'auto')
  p.confirm(64)
  const left = p.arrange(-1, 0)
  assert.equal(left.key, 'A-Moll')
  assert.equal(left.label, 'Am')
  assert.ok(!left.voices.some((n) => n % 12 === 3))
  for (let i = 0; i < 100; i++) p.arrange(-0.6, i / 100)
  assert.deepEqual(p.harmony.history, [4, 0])
  assert.deepEqual(p.arrange(0, 0), left)
  assert.deepEqual(p.arrange(1, 0), left)
  p.hear(64, 'auto')
  assert.equal(p.arrange(1, 0).key, 'C-Dur')
  assert.equal(p.arrange(0, 0).label, 'C')
})
test('Directed harmony includes every melody pitch in the requested mode', () => {
  for (const x of [-1, 1]) {
    const p = new Phrase()
    for (let n = 48; n < 84; n++) {
      p.hear(n, 'auto')
      const c = p.arrange(x, 1)
      assert.ok(c.key.endsWith(x < 0 ? '-Moll' : '-Dur'))
      assert.equal(c.label.endsWith('m'), x < 0)
      assert.ok(c.voices.some((v) => v % 12 === n % 12))
      assert.ok(c.voices.every((v) => p.harmony.key.scale.includes(v % 12)))
    }
  }
})

test('Crossing either way waits for a new note, even through the center and preset updates', () => {
  for (const fixed of ['auto', '0', '12']) {
    for (const side of [-1, 1]) {
      const p = new Phrase()
      p.hear(60, fixed)
      const start = p.arrange(side, 0)
      for (const x of [side * 0.3, 0, -side * 0.1, -side, side, -side]) {
        assert.deepEqual(p.arrange(x, 0), start)
      }
      p.hear(60, fixed, false)
      const louder = p.arrange(-side, 1)
      assert.equal(louder.label, start.label)
      assert.ok(louder.gains[5] > start.gains[5])
      p.hear(67, fixed)
      assert.equal(p.arrange(-side, 0).label, side === 1 ? 'Cm' : 'C')
    }
  }
})
test('Root lock ignores passing notes but honors an explicit mode change', () => {
  const p = new Phrase()
  const center = new Phrase()
  for (const n of [60, 62, 64]) {
    p.hear(n, 'auto', true, true)
    assert.equal(p.arrange(1, 0).label, 'C')
    if (center.hear(n, 'auto', true, true)) center.confirm(n)
    assert.equal(center.arrange(0, 0).label, n === 64 ? 'C' : 'C5')
  }
  p.hear(60, 'auto', true, true)
  assert.match(p.arrange(-1, 0).key, /-Moll$/)
})

test('A cue changes the harmony in the same key with the baton centered or tilted', () => {
  for (const fixed of ['auto', '0']) {
    for (const x of [0, 1]) {
      const p = new Phrase()
      p.hear(60, fixed, true, true)
      p.arrange(x, 0)
      p.downbeat(69, fixed, x, true)
      const next = p.arrange(x, 0)
      assert.equal(next.label, 'F')
      assert.equal(next.key, 'C-Dur')
      p.hear(67, fixed, true, true)
      assert.equal(p.arrange(x, 1).label, 'F')
      p.downbeat(62, fixed, x, true)
      assert.equal(p.arrange(x, 0).label, 'G')
    }
  }
})
