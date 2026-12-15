import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Engine, ensembles } from '../src/audio.js'
import { Harmony } from '../src/music.js'

function instrument() {
  const engine = Object.create(Engine.prototype)
  engine.parts = []
  engine.play = (n, type) => {
    assert.ok(type)
    return {
      n,
      type,
      setMix() {},
      stop() {
        this.stopped = true
      },
    }
  }
  return engine
}

test('C to F carries the shared C4 across voice slots, including short key-up gaps', () => {
  for (const preset of Object.keys(ensembles)) {
    for (const gap of [true, false]) {
      const engine = instrument()
      const h = new Harmony()
      const play = (chord) => engine.accompany(chord, preset, false, () => {}, true)
      play(h.next(60, '0'))
      const original = engine.parts
      const shared = original.find((p) => p.n === 60)
      if (gap) play(null)
      play(h.downbeat(69))
      assert.equal(
        engine.parts.find((p) => p.n === 60),
        shared,
      )
      assert.ok(!shared.stopped)
      assert.ok(original.filter((p) => p !== shared).every((p) => p.stopped))
      assert.deepEqual(engine.parts.map((p) => p.type).sort(), [...ensembles[preset]].sort())
      assert.equal(new Set(engine.parts).size, engine.parts.length)
    }
  }
})

test('Shared pitches survive only once and a real release stops every part', async () => {
  const engine = instrument()
  const play = (voices) =>
    engine.accompany(voices ? { voices } : null, 'Streichensemble', false, () => {}, true)
  play([60, 60, 67])
  const original = engine.parts
  play([60, 67, 72])
  assert.equal(original.filter((p) => p.stopped).length, 1)
  const final = engine.parts
  play(null)
  await new Promise((resolve) => setTimeout(resolve, 85))
  assert.equal(engine.parts.length, 0)
  assert.ok(final.every((p) => p.stopped))
})
