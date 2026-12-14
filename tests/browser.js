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
for (let i = 0; i < count; i++)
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
  await page.click('#record')
  await page.waitForSelector('#record.active')
  await page.click('#demo')
  await page.waitForFunction(() => document.querySelector('#tone').textContent === 'E4')
  await page.click('#demo')
  await page.keyboard.down('a')
  assert.equal(await page.textContent('#tone'), 'C4')
  await page.keyboard.up('a')
  await page.selectOption('#preset', 'Virtueller Chor')
  await page.locator('.toggle span').last().click()
  await page.click('#start')
  await page.waitForFunction(() => document.querySelector('#tone').textContent === 'A4')
  await page.click('[data-dialog="settings"]')
  await page.check('#correct')
  await page.check('#monitoring')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(800)
  await page.click('#start')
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
  if (process.argv.includes('--demo')) {
    await page.reload()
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
