import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const folder = await mkdtemp(join(tmpdir(), 'acorder-'))
console.log(folder)
const microphone = join(folder, 'tone.wav')
const sampleRate = 48000,
  count = sampleRate * 3
const data = Buffer.alloc(44 + count * 2)
data.write('RIFF')
data.writeUInt32LE(data.length - 8, 4)
data.write('WAVEfmt ', 8)
data.writeUInt32LE(16, 16)
data.writeUInt16LE(1, 20)
data.writeUInt16LE(1, 22)
data.writeUInt32LE(sampleRate, 24)
data.writeUInt32LE(sampleRate * 2, 28)
data.writeUInt16LE(2, 32)
data.writeUInt16LE(16, 34)
data.write('data', 36)
data.writeUInt32LE(count * 2, 40)
// Leave one second of silence to test sustain between microphone notes.
for (let i = 0; i < count - sampleRate; i++)
  data.writeInt16LE(Math.round(6000 * Math.sin((2 * Math.PI * 440 * i) / sampleRate)), 44 + i * 2)
await writeFile(microphone, data)

const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--use-file-for-fake-audio-capture=' + microphone,
  ],
})
const server = process.env.APP_URL
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4173 } })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  await page.goto(process.env.APP_URL ?? server.resolvedUrls.local[0])
  await page.waitForSelector('#keys button')
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: join(folder, 'studio.png'), fullPage: true })
  const backing = page.getByRole('switch', { name: 'Begleitung' })
  assert.equal(await backing.isChecked(), true)
  const lock = page.getByRole('switch', { name: 'Grundakkord halten' })
  assert.equal(await lock.isChecked(), true)
  const cue = page.locator('#beat')
  const pedal = page.getByRole('switch', { name: 'Pedalmodus' })
  assert.equal(await pedal.isChecked(), false)
  await pedal.click()
  await page.keyboard.press('a')
  await page.waitForTimeout(1400)
  assert.equal(await page.textContent('#tone'), 'C4')
  assert.equal(await page.textContent('#status'), 'Pedal')
  await page.keyboard.press('Space')
  await page.keyboard.press('a')
  assert.equal(await cue.getAttribute('aria-pressed'), 'false')
  assert.equal(await page.textContent('#chord'), 'F')
  await page.keyboard.press('s')
  assert.equal(await page.textContent('#tone'), 'D4')
  assert.equal(await page.locator('#keys .played').count(), 1)
  await pedal.click()
  assert.equal(await page.textContent('#tone'), '–')
  await lock.click()
  await lock.click()
  for (const key of ['a', 's', 'd']) {
    await page.keyboard.down(key)
    assert.equal(await page.textContent('#chord'), 'C')
    await page.keyboard.up(key)
  }
  await page.keyboard.down('d')
  await page.keyboard.down('Space')
  await page.keyboard.down('Space')
  assert.equal(await cue.getAttribute('aria-pressed'), 'true')
  assert.equal(await page.textContent('#chord'), 'C')
  await page.keyboard.up('Space')
  await page.keyboard.up('d')
  await page.waitForTimeout(1400)
  await page.keyboard.down('h')
  assert.equal(await page.textContent('#chord'), 'F')
  assert.equal(await page.textContent('#key'), 'C-Dur')
  assert.equal(await cue.getAttribute('aria-pressed'), 'false')
  await page.keyboard.up('h')
  await page.keyboard.press('Space')
  await page.keyboard.press('Escape')
  await page.keyboard.down('s')
  assert.equal(await page.textContent('#chord'), 'F')
  await page.keyboard.up('s')
  await page.keyboard.press('Space')
  await page.keyboard.down('s')
  assert.equal(await page.textContent('#chord'), 'G')
  await page.keyboard.up('s')
  await page.keyboard.press('Space')
  await page.keyboard.down('a')
  assert.equal(await page.textContent('#chord'), 'C')
  await page.keyboard.up('a')
  await lock.click()
  await page.keyboard.down('s')
  assert.notEqual(await page.textContent('#chord'), 'C')
  await page.keyboard.up('s')
  await lock.click()
  await page.click('#record')
  await page.waitForSelector('#record.active')
  await page.click('#demo')
  await page.waitForFunction(() => document.querySelector('#tone').textContent === 'E4')
  await page.click('#demo')
  await page.keyboard.down('a')
  assert.equal(await page.textContent('#tone'), 'C4')
  await backing.click()
  assert.equal(await page.locator('#keys .accompaniment').count(), 0)
  await backing.click()
  assert.ok((await page.locator('#keys .accompaniment').count()) > 0)
  await backing.click()
  assert.equal(await page.locator('#keys .accompaniment').count(), 0)
  assert.equal(await page.textContent('#tone'), 'C4')
  await page.keyboard.up('a')
  await backing.click()
  await page.selectOption('#preset', 'Virtueller Chor')
  await page.locator('.toggle span').last().click()
  await pedal.click()
  await page.click('#start')
  await page.waitForFunction(() => document.querySelector('#tone').textContent === 'A4')
  await page.keyboard.press('Space')
  assert.equal(await cue.getAttribute('aria-pressed'), 'true')
  await page.click('[data-dialog="settings"]')
  await page.check('#correct')
  await page.check('#monitoring')
  await page.keyboard.press('Escape')
  assert.equal(await cue.getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => document.querySelector('#status').textContent === 'Pedal')
  assert.equal(await page.textContent('#tone'), 'A4')
  await page.waitForFunction(() => document.querySelector('#status').textContent === 'Live')
  await page.click('#start')
  assert.equal(await page.textContent('#tone'), '–')
  await pedal.click()
  await page.click('#record')
  await page.click('#library')
  await page.waitForSelector('audio')
  for (const ext of ['mp3', 'musicxml']) {
    const download = page.waitForEvent('download')
    await page.click('a[download$="' + ext + '"]')
    await (await download).saveAs(join(folder, 'take.' + ext))
  }
  assert.ok(
    await page.evaluate(async () => {
      const audio = document.querySelector('audio')
      const decoded = await new AudioContext().decodeAudioData(
        await (await fetch(audio.src)).arrayBuffer(),
      )
      return decoded.duration > 1 && decoded.getChannelData(0).some((x) => x > 0.04)
    }),
  )
  await page.getByText('Noten', { exact: true }).click()
  await page.waitForSelector('.sheet svg')
  assert.ok((await page.locator('.sheet svg').first().boundingBox()).width > 300)
  await page.screenshot({ path: join(folder, 'sheet.png') })
  await page.click('#studio')
  for (const width of [390, 768, 1024]) {
    await page.setViewportSize({ width, height: 820 })
    await page.screenshot({ path: join(folder, width + '.png'), fullPage: true })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  // Synthetic orientation events exercise the device path without physical sensors.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.click('#conduct')
  await page.click('#sustain')
  assert.equal(await page.textContent('#chord'), 'C5')
  const orient = (beta, gamma) =>
    page.evaluate(
      ([beta, gamma]) => {
        for (let i = 0; i < 24; i++)
          window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta, gamma }))
      },
      [beta, gamma],
    )
  await orient(25, 0)
  await orient(25, -35)
  assert.equal(await page.textContent('#chord'), 'Cm')
  await orient(55, 40)
  assert.equal(await page.textContent('#chord'), 'Cm')
  assert.equal(await page.innerText('#pending'), 'Nächster Ton · Dur')
  assert.equal(await page.textContent('#tonality option[value=auto]'), 'Auto · Moll')
  assert.equal(await page.textContent('#strength'), '100 %')
  await page.screenshot({ path: join(folder, 'dirigent.png') })
  await page.click('#center')
  assert.equal(await page.textContent('#chord'), 'Cm')
  await page.click('#pad', { position: { x: 12, y: 55 } })
  assert.equal(await page.textContent('#chord'), 'Cm')
  assert.equal(await page.isVisible('#pending'), false)
  await page.focus('#pad')
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight')
  assert.equal(await page.textContent('#chord'), 'Cm')
  await page.click('#sustain')
  await page.click('#center')
  await orient(25, 0)
  await page.keyboard.press('a')
  await page.keyboard.down('d')
  assert.equal(await page.textContent('#chord'), 'C')
  await orient(25, -35)
  assert.equal(await page.textContent('#chord'), 'C')
  assert.equal(await page.innerText('#pending'), 'Nächster Ton · Moll')
  await page.keyboard.up('d')
  await page.keyboard.down('d')
  const minorKey = await page.textContent('#key')
  const minorChord = await page.textContent('#chord')
  assert.match(minorKey, /-Moll$/)
  assert.match(minorChord, /^(A|E|Cis)m$/)
  assert.equal(await page.isVisible('#pending'), false)
  assert.equal(await page.textContent('#tonality option[value=auto]'), 'Auto · Moll')
  await orient(25, 35)
  assert.equal(await page.textContent('#key'), minorKey)
  assert.equal(await page.textContent('#chord'), minorChord)
  assert.equal(await page.innerText('#pending'), 'Nächster Ton · Dur')
  await page.keyboard.up('d')
  await page.keyboard.down('d')
  assert.match(await page.textContent('#key'), /-Dur$/)
  assert.match(await page.textContent('#chord'), /^(C|E|A)$/)
  assert.equal(await page.isVisible('#pending'), false)
  await orient(25, 0)
  await page.keyboard.up('d')
  await page.keyboard.down('f')
  assert.equal(await page.textContent('#chord'), 'C')
  await lock.click()
  assert.equal(await page.textContent('#chord'), 'F5')
  await page.keyboard.up('f')
  await page.waitForTimeout(1400)
  await page.keyboard.down('s')
  assert.equal(await page.textContent('#chord'), 'D5')
  await page.keyboard.up('s')
  await page.click('#conduct')
  await page.reload()
  assert.equal(await backing.isChecked(), true)
  await page.evaluate(() =>
    Object.defineProperty(DeviceOrientationEvent, 'requestPermission', {
      value: async () => 'denied',
      configurable: true,
    }),
  )
  await page.click('#conduct')
  assert.match(await page.textContent('#motion'), /abgelehnt/)
  await page.click('#conduct')
  await page.setViewportSize({ width: 1366, height: 900 })
  // Record quick C-F-G-C changes without reverb masking short dropouts.
  await page.locator('#room').press('Home')
  await page.click('#record')
  await page.waitForSelector('#record.active')
  for (const sustain of [false, true]) {
    if (sustain) await pedal.click()
    for (const key of ['a', 'h', 's', 'a']) {
      if (key !== 'a' || (await page.textContent('#key')) !== '–')
        await page.keyboard.press('Space')
      await page.keyboard.down(key)
      await page.waitForTimeout(185)
      await page.keyboard.up(key)
      await page.waitForTimeout(20)
    }
  }
  await pedal.click()
  await page.waitForTimeout(500)
  await page.click('#record')
  await page.click('#library')
  await page.waitForSelector('audio')
  const envelope = await page.evaluate(async () => {
    const stream = await fetch(document.querySelector('audio').src)
    const decoded = await new AudioContext().decodeAudioData(await stream.arrayBuffer())
    const samples = decoded.getChannelData(0)
    const block = Math.round(decoded.sampleRate * 0.01)
    const peaks = []
    for (let i = 0; i + block <= samples.length; i += block) {
      let peak = 0
      for (let j = i; j < i + block; j++) peak = Math.max(peak, Math.abs(samples[j]))
      peaks.push(peak)
    }
    return peaks
  })
  const first = envelope.findIndex((x) => x > 0.04)
  const last = envelope.findLastIndex((x) => x > 0.04)
  assert.ok(last - first > 120)
  assert.ok(
    Math.min(...envelope.slice(first, last)) > 0.001,
    'Unexpected silence during chord changes',
  )
  assert.ok(Math.max(...envelope) < 1, 'Clipping during chord changes')
  assert.ok(Math.max(...envelope.slice(-10)) < 0.001, 'Stuck voice after release')
  if (process.argv.includes('--demo')) {
    await page.reload()
    assert.equal(await backing.isChecked(), true)
    await lock.click()
    await page.click('#record')
    await page.waitForSelector('#record.active')
    await page.click('#demo')
    await page.waitForFunction(
      () => document.querySelector('#status').textContent === 'Bereit',
      null,
      { timeout: 16000 },
    )
    await page.waitForTimeout(700)
    await page.click('#record')
    await page.click('#library')
    for (const ext of ['mp3', 'musicxml']) {
      const download = page.waitForEvent('download')
      await page.click('a[download$="' + ext + '"]')
      await (await download).saveAs(join(folder, 'ACorder.' + ext))
    }
    await page.getByText('Noten', { exact: true }).click()
    await page.waitForSelector('.sheet svg')
    await page.evaluate(() => document.querySelector('.take').classList.add('printing'))
    await page.pdf({
      path: join(folder, 'ACorder.pdf'),
      format: 'A4',
      margin: { top: '15mm', left: '15mm', right: '15mm', bottom: '15mm' },
    })
  }
  assert.deepEqual(errors, [])
  console.log('Browser checks passed')
} finally {
  await browser.close()
  await server?.close()
}
