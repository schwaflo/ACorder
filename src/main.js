import {
  createIcons,
  createElement,
  Wand,
  Crosshair,
  AudioLines,
  Library,
  CircleQuestionMark,
  Settings,
  Play,
  Mic,
  Activity,
  SlidersHorizontal,
  ChevronDown,
  Sparkles,
  Volume2,
  Waves,
  Piano,
  Minus,
  Plus,
  Keyboard,
  Headphones,
  X,
  Square,
  Wind,
  Users,
  Music,
  Music2,
  MicVocal,
  Speech,
} from 'lucide'
import { Phrase, directedMode, setupConductor } from './conductor.js'
import { Engine, ensembles } from './audio.js'
import { Harmony, profiles, keys, name, frequency } from './music.js'
import { scoreXML, scoreABC, quantize } from './notation.js'
import { visualize } from './wave.js'

createIcons({
  icons: {
    Wand,
    Crosshair,
    AudioLines,
    Library,
    CircleQuestionMark,
    Settings,
    Play,
    Mic,
    Activity,
    SlidersHorizontal,
    ChevronDown,
    Sparkles,
    Volume2,
    Waves,
    Piano,
    Minus,
    Plus,
    Keyboard,
    Headphones,
    X,
  },
})
const $ = (id) => document.getElementById(id)
const { instrument, preset, tonality, counter, volume, room, gate, correct, monitoring } =
  Object.fromEntries([...document.querySelectorAll('input[id],select')].map((e) => [e.id, e]))
for (const n of Object.keys(profiles)) instrument.add(new Option(n))
for (const n of Object.keys(ensembles)) preset.add(new Option(n))
keys.forEach(({ label }, i) => tonality.add(new Option(label, i)))
function icons() {
  $('sourceIcon').replaceChildren(
    createElement([MicVocal, Speech, Wind, Music, Wind, Piano][instrument.selectedIndex]),
  )
  $('bandIcon').replaceChildren(
    createElement([Music, Music2, Users, Music, AudioLines][preset.selectedIndex]),
  )
}
icons()
let engine,
  mode = 'idle',
  harmony = new Harmony(),
  current = null,
  chord = null,
  loop,
  session = 0
let octave = 4,
  take,
  takeCount = 0,
  toastTimer,
  pressed
const idle = () => mode === 'idle'
const backing = $('backing')
const lock = $('lock')
const pedal = $('pedal')
let sustained = false
pedal.onclick = () => {
  toggle(pedal)
  if (sustained) update(null)
  if (mode === 'mic' || mode === 'keyboard') $('keys').focus({ preventScroll: true })
}
const isOn = (button) => button.getAttribute('aria-checked') === 'true'
function toggle(button) {
  const enabled = !isOn(button)
  button.setAttribute('aria-checked', String(enabled))
  button.textContent = enabled ? 'An' : 'Aus'
}
const backingOn = () => isOn(backing)
backing.onclick = () => {
  toggle(backing)
  mix()
  if (engine) playBacking()
  lightKeys()
}
function message(text) {
  $('toast').textContent = text
  $('toast').hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('toast').hidden = true), 5500)
}
function mix() {
  for (const slider of [volume, room, gate]) {
    const min = Number(slider.min)
    slider.style.setProperty(
      '--value',
      ((slider.value - min) / ((slider.max || 100) - min)) * 100 + '%',
    )
    slider.closest('label').querySelector('output').value =
      slider.value + (slider === gate ? ' dB' : ' %')
  }
  if (!engine) return
  engine.band.gain.setTargetAtTime(
    backingOn() ? volume.value / 100 : 0,
    engine.ctx.currentTime,
    0.015,
  )
  engine.wet.gain.setTargetAtTime(backingOn() ? room.value / 65 : 0, engine.ctx.currentTime, 0.015)
}
for (const slider of [volume, room, gate]) slider.oninput = mix
mix()
function init() {
  if (!engine) {
    engine = new Engine()
    engine.ready.catch(() =>
      message('Audioprozessor nicht verfügbar. Bitte über HTTPS oder localhost öffnen.'),
    )
    mix()
  }
  engine.ctx.resume()
  return engine
}
function buttons() {
  $('sustain').setAttribute('aria-pressed', mode === 'hold')
  $('sustain').textContent = mode === 'hold' ? 'C stoppen' : 'C halten'
  for (const [id, on, text] of [
    ['start', mode === 'mic', 'Mikrofon'],
    ['demo', mode === 'demo', 'Demo'],
  ]) {
    const b = $(id)
    b.replaceChildren(
      createElement(on ? Square : id === 'start' ? Mic : Play),
      document.createTextNode(
        text + (on ? ' stoppen' : id === 'start' ? ' starten' : ' abspielen'),
      ),
    )
  }
  $('status').textContent = {
    idle: 'Bereit',
    hold: 'Halteton',
    mic: 'Live',
    demo: 'Demo',
    keyboard: 'Klaviatur',
    waiting: 'Zugriff …',
  }[mode]
  $('start').disabled = mode === 'waiting'
}
function lightKeys() {
  document.querySelectorAll('#keys button').forEach((button) => {
    const n = Number(button.dataset.n)
    button.classList.toggle('played', current?.midi === n)
    button.classList.toggle(
      'accompaniment',
      backingOn() && !!chord?.voices.some((v, i) => v === n && (chord.gains?.[i] ?? 1) > 0.04),
    )
  })
}
function updateModeLabel() {
  const requested = conducting ? directedMode(tiltX) : null
  const direction = conducting && current ? directedMode(phrase.noteX) : requested
  const pending = $('pending')
  pending.hidden = requested === direction
  $('motion').hidden = !pending.hidden
  if (!pending.hidden) {
    const text = 'Nächster Ton · ' + (requested ?? 'Mitte')
    if (pending.textContent !== text) pending.textContent = text
  }
  const label = direction ? 'Auto · ' + direction : 'Automatisch'
  if (tonality.options[0].text !== label) tonality.options[0].text = label
}
function show() {
  updateModeLabel()
  $('tone').textContent = current ? name(current.midi) : '–'
  $('frequency').textContent = current ? Math.round(current.hz) + ' Hz' : '–'
  $('chord').textContent = chord?.label ?? '–'
  $('key').textContent = conducting
    ? (chord?.key ?? keys[tonality.value]?.label ?? '–')
    : ((keys[tonality.value] ?? harmony.key)?.label ?? '–')
  lightKeys()
}
function logNote() {
  if (take)
    take.events.push({
      at: engine.ctx.currentTime - take.start,
      midi: current?.midi,
      chord: chord?.label,
    })
}
let conducting = false,
  phrase = new Phrase(),
  decision,
  resetPhrase,
  tiltX = 0,
  tiltY = 0
const beat = $('beat')
let armed = false
function setBeat(value) {
  armed = value
  beat.setAttribute('aria-pressed', String(value))
  beat.querySelector('b').textContent = value ? 'Nächster Ton' : 'Akkordwechsel'
  $('chordTitle').textContent = value ? 'Wechsel bereit' : 'Akkord'
  // Preserve the key when the player takes a breath after a cue.
  if (value) clearTimeout(resetPhrase)
  else if (!current) scheduleReset()
}
beat.onclick = () => setBeat(!armed)
function scheduleReset() {
  clearTimeout(resetPhrase)
  if (armed || !(conducting || isOn(lock))) return
  resetPhrase = setTimeout(() => {
    reset()
    harmony = new Harmony()
    show()
  }, 1300)
}
function reset() {
  clearTimeout(decision)
  clearTimeout(resetPhrase)
  phrase = new Phrase()
}
function pianoInput() {
  return mode === 'keyboard' || (mode === 'mic' && instrument.value === 'Klavier')
}
function playBacking() {
  engine.accompany(
    backingOn() ? chord : null,
    preset.value,
    counter.checked,
    lightKeys,
    pianoInput(),
  )
}
function gesture() {
  if (!conducting || !current) return
  const next = phrase.arrange(tiltX, tiltY)
  const changed = next.label !== chord.label
  const keyChanged = next.key !== chord.key
  chord = next
  playBacking()
  if (changed || keyChanged) show()
  else lightKeys()
  if (changed) logNote()
}
const closeConductor = setupConductor(
  (enabled) => {
    $('toast').hidden = true
    conducting = enabled
    tiltX = tiltY = 0
    if (!enabled && mode === 'hold') stop()
    reset()
    harmony = new Harmony()
    configure()
  },
  (x, y) => {
    if (tiltX === x && tiltY === y) return
    tiltX = x
    tiltY = y
    gesture()
    updateModeLabel()
  },
)
$('sustain').onclick = () => {
  if (mode === 'hold') return stop()
  begin('hold')
  play(60)
}
function conductedNote(p, change, strike) {
  clearTimeout(decision)
  if (!p) return null
  const fixed = mode === 'hold' ? 'auto' : tonality.value
  const delay = strike
    ? phrase.downbeat(p.midi, fixed, tiltX, isOn(lock))
    : phrase.hear(p.midi, fixed, change, isOn(lock))
  if (delay && pianoInput()) phrase.confirm(p.midi)
  else if (delay)
    decision = setTimeout(() => {
      phrase.confirm(p.midi)
      gesture()
    }, delay)
  return phrase.arrange(tiltX, tiltY)
}
function update(p, force = false) {
  // Silence releases the physical key, but not the sounding note. Preset
  // changes must neither retrigger a held note nor consume a queued beat.
  if (!p && current && isOn(pedal) && (mode === 'keyboard' || mode === 'mic')) {
    if (!sustained) {
      sustained = true
      clearTimeout(decision)
      if (mode === 'mic') engine.lead(current.midi)
      $('status').textContent = 'Pedal'
    }
    return
  }
  const reattack = sustained && !force
  if (reattack) {
    sustained = false
    $('status').textContent = mode === 'mic' ? 'Live' : p ? 'Klaviatur' : 'Bereit'
  }
  const change = reattack || current?.midi !== p?.midi
  current = p
  if (p) {
    engine.expression.gain.setTargetAtTime(
      Math.min(1.35, 0.35 + Math.sqrt(p.level) * 2.1),
      engine.ctx.currentTime,
      0.065,
    )
    $('frequency').textContent = Math.round(p.hz) + ' Hz'
  }
  if (!change && !force) return
  if (change) engine.lead(mode === 'mic' ? null : p?.midi)
  clearTimeout(resetPhrase)
  const strike = armed && change && p != null
  if (strike) setBeat(false)
  if (!p) scheduleReset()
  if (conducting) chord = conductedNote(p, change, strike)
  else if (!p) chord = null
  else if (strike) chord = harmony.downbeat(p.midi, keys[tonality.value] ?? harmony.key)
  else chord = harmony.next(p.midi, tonality.value, change, null, isOn(lock))
  playBacking()
  show()
  if (change || take?.events.at(-1)?.chord !== chord?.label) logNote()
}
instrument.onchange = () => {
  engine?.tracker.reset()
  configure()
}
function configure() {
  icons()
  if (current) update(current, true)
  else show()
}
lock.onclick = () => {
  toggle(lock)
  if (!current) {
    reset()
    harmony = new Harmony()
  }
  configure()
}
tonality.onchange = () => {
  reset()
  harmony.key = null
  harmony.chord = null
  configure()
}
preset.onchange = configure
document.querySelector('fieldset').onchange = configure
function route() {
  if (mode === 'mic') engine.route(monitoring.checked, correct.checked)
}
monitoring.onchange = correct.onchange = route
function stop() {
  if (armed) setBeat(false)
  reset()
  ++session
  clearTimeout(loop)
  pressed = null
  if (mode === 'mic') engine.detach()
  mode = 'idle'
  update(null)
  buttons()
}
function begin(source) {
  const cueAtStart = armed
  stop()
  if (cueAtStart) setBeat(true)
  init()
  mode = source
  harmony = new Harmony()
  show()
  buttons()
  document.querySelectorAll('audio').forEach((a) => a.pause())
}
$('start').onclick = async () => {
  if (mode === 'mic') return stop()
  if (!navigator.mediaDevices?.getUserMedia)
    return message('Das Mikrofon benötigt HTTPS oder localhost.')
  begin('waiting')
  const id = session
  let stream
  try {
    await engine.ready
    if (session !== id) return
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        autoGainControl: false,
        noiseSuppression: false,
        echoCancellation: false,
        channelCount: 1,
      },
    })
    if (session !== id) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    engine.attach(stream)
    stream.getAudioTracks()[0].onended = () => {
      if (session === id) stop()
    }
    mode = 'mic'
    if (document.activeElement === $('start')) $('keys').focus({ preventScroll: true })
    route()
    buttons()
    loop = setInterval(
      () => update(engine.read(instrument.value, Number(gate.value), correct.checked)),
      15,
    )
  } catch (e) {
    stream?.getTracks().forEach((t) => t.stop())
    if (id !== session) return
    stop()
    message(
      e.name === 'NotAllowedError'
        ? 'Bitte erlaube den Mikrofonzugriff in den Browser-Einstellungen.'
        : 'Kein Mikrofon verfügbar. Prüfe dein Eingabegerät oder spiele mit der Klaviatur.',
    )
  }
}
function play(midi, level = 0.12) {
  update({ midi, hz: frequency(midi), level })
}
$('demo').onclick = () => {
  if (mode === 'demo') return stop()
  begin('demo')
  const song = [
    [60, 2],
    [64, 1],
    [67, 1],
    [72, 3],
    [71, 1],
    [69, 2],
    [65, 2],
    [62, 3],
    [64, 1],
    [67, 2],
    [71, 2],
    [74, 2],
    [72, 1],
    [71, 1],
    [72, 8],
  ]
  let i = 0
  let next = engine.ctx.currentTime
  function step() {
    // Stay on the audio clock even while the device is starting up.
    const wait = next - engine.ctx.currentTime
    if (wait > 0.005) {
      loop = setTimeout(step, Math.min(300, wait * 1000))
      return
    }
    if (i === song.length) return stop()
    const [n, d] = song[i++]
    play(n, 0.07 + d * 0.016)
    next += d * 0.3
    loop = setTimeout(step, d * 300)
  }
  step()
}
const letters = 'AWSEDFTGZHUJK'
function keyboard() {
  $('keys').replaceChildren()
  $('oct').textContent = octave
  $('down').disabled = octave === 2
  $('up').disabled = octave === 6
  let whites = 0
  for (let i = 0; i <= 24; i++) {
    const n = 12 * (octave + 1) + i
    const button = document.createElement('button')
    button.dataset.n = n
    button.setAttribute('aria-label', name(n))
    if ([1, 3, 6, 8, 10].includes(n % 12)) {
      button.className = 'black'
      button.style.left = (whites / 15) * 100 + '%'
    } else {
      whites++
      button.textContent = letters[i] ?? (n % 12 === 0 ? name(n) : '')
    }
    button.onpointerdown = (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      press(n, e.pointerId)
    }
    button.onlostpointercapture = (e) => release(e.pointerId)
    button.onclick = (e) => {
      if (!e.detail) {
        press(n, button)
        setTimeout(() => release(button), 500)
      }
    }
    $('keys').append(button)
  }
  lightKeys()
}
function press(n, id) {
  // Give the keyboard focus so Space won't activate the last clicked button.
  if (document.activeElement !== $('keys')) $('keys').focus({ preventScroll: true })
  if (mode !== 'keyboard') begin('keyboard')
  $('status').textContent = 'Klaviatur'
  pressed = id
  play(n)
}
function release(id) {
  if (pressed !== id) return
  pressed = null
  $('status').textContent = 'Bereit'
  update(null)
}
$('down').onclick = () => {
  octave--
  keyboard()
}
$('up').onclick = () => {
  octave++
  keyboard()
}
keyboard()
window.onkeydown = (e) => {
  if (
    e.metaKey ||
    e.altKey ||
    e.ctrlKey ||
    $('live').hidden ||
    document.querySelector('dialog[open]') ||
    e.target.matches('select,textarea,[contenteditable=true]')
  )
    return
  if (e.code === 'Space' || e.key === ' ') {
    if (e.target.closest('button:not(#beat),input,a,summary')) return
    e.preventDefault()
    if (!e.repeat) setBeat(!armed)
    return
  }
  if (e.repeat) return
  if (e.key === 'Escape' && armed) setBeat(false)
  const idx = letters.indexOf(e.key.toUpperCase())
  if (idx >= 0) press(12 * (octave + 1) + idx, e.code)
}
window.onkeyup = (e) => release(e.code)
window.onblur = () => {
  if (mode === 'keyboard') stop()
}
visualize($('wave'), () => ({
  active: !idle() && (mode !== 'keyboard' || !!current),
  hz: current?.hz,
  level: current?.level ?? 0,
}))

function clock(seconds) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
function addTake(blob, recording, duration) {
  const row = document.createElement('article')
  row.className = 'take panel'
  const title = 'Aufnahme ' + ++takeCount
  const audio = new Audio(URL.createObjectURL(blob))
  audio.controls = true
  audio.onplay = () =>
    document.querySelectorAll('audio').forEach((a) => {
      if (a !== audio) a.pause()
    })
  row.append(title, audio)
  const link = (data, label, ext) => {
    const a = document.createElement('a')
    a.className = 'btn'
    a.href = URL.createObjectURL(data)
    a.download = title + '.' + ext
    a.textContent = label
    row.append(a)
  }
  link(blob, 'MP3', 'mp3')
  const score = quantize(recording.events, duration)
  if (score.length) {
    link(new Blob([scoreXML(score)], { type: 'application/xml' }), 'MusicXML', 'musicxml')
    const toggle = document.createElement('button')
    toggle.className = 'btn'
    toggle.textContent = 'Noten'
    const sheet = document.createElement('section')
    sheet.className = 'sheet'
    sheet.hidden = true
    sheet.innerHTML =
      '<button class="btn">Drucken / PDF</button><p>Notenskizze mit Akkordsymbolen · 4/4, 100 BPM, auf Sechzehntel gerundet</p><div></div>'
    row.append(toggle, sheet)
    toggle.onclick = async () => {
      sheet.hidden = !sheet.hidden
      if (sheet.hidden || sheet.querySelector('svg')) return
      const { default: renderAbc } = await import('abcjs/src/api/abc_tunebook_svg.js')
      renderAbc(sheet.querySelector('div'), scoreABC(score), {
        responsive: 'resize',
        oneSvgPerLine: true,
        staffwidth: 760,
      })
    }
    sheet.querySelector('button').onclick = () => {
      row.classList.add('printing')
      window.print()
      row.classList.remove('printing')
    }
  }
  document.querySelector('.empty')?.remove()
  $('list').prepend(row)
}
async function finish() {
  const recording = take
  if (!recording) return
  const duration = engine.ctx.currentTime - recording.start
  take = null
  clearInterval(recording.timer)
  $('record').disabled = true
  $('record').classList.remove('active')
  $('record').querySelector('span').textContent = 'Aufnehmen'
  $('record').title = 'Aufnahme starten'
  try {
    addTake(await recording.end(), recording, duration)
    message('Aufnahme im Tab „Aufnahmen“ verfügbar.')
  } catch {
    message('Aufnahme konnte nicht gespeichert werden.')
  } finally {
    $('record').disabled = false
    $('timer').textContent = '00:00'
  }
}
$('record').onclick = async () => {
  if (take) return finish()
  $('record').disabled = true
  try {
    await init().ready
    if ($('live').hidden) return
    take = {
      start: engine.ctx.currentTime,
      events: [],
      end: engine.record(),
      timer: setInterval(() => {
        $('timer').textContent = clock(engine.ctx.currentTime - take.start)
      }, 250),
    }
    logNote()
    $('record').classList.add('active')
    $('record').querySelector('span').textContent = 'Stopp'
    $('record').title = 'Aufnahme stoppen'
    if (!current && mode !== 'mic')
      message('Aufnahme läuft. Starte das Mikrofon, die Demo oder spiele auf der Klaviatur.')
  } catch {
    message('Aufnahme benötigt einen aktuellen Browser und HTTPS oder localhost.')
  } finally {
    $('record').disabled = false
  }
}
for (const button of document.querySelectorAll('[data-dialog]'))
  button.onclick = () => $(button.dataset.dialog).showModal()
function page(library) {
  if (library) {
    stop()
    closeConductor()
    finish()
  } else document.querySelectorAll('audio').forEach((a) => a.pause())
  $('studio').classList.toggle('selected', !library)
  $('library').classList.toggle('selected', library)
  $('live').hidden = library
  $('takes').hidden = !library
}
$('library').onclick = () => page(true)
$('studio').onclick = () => page(false)
window.addEventListener('pagehide', () => {
  stop()
  closeConductor()
})
