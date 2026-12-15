import { Harmony, keys, notes } from './music.js'

const clamp = (x) => Math.min(1, Math.max(-1, x))
const rad = Math.PI / 180
// Project gravity onto the screen axes. This also handles the beta/gamma flip
// some phones report when the screen passes through vertical.
export function attitude(beta, gamma, angle = 0) {
  const x = Math.sin(gamma * rad) * Math.cos(beta * rad)
  const y = Math.sin(beta * rad)
  const z = Math.cos(gamma * rad) * Math.cos(beta * rad)
  const right = x * Math.cos(angle * rad) + y * Math.sin(angle * rad)
  const up = y * Math.cos(angle * rad) - x * Math.sin(angle * rad)
  return { roll: Math.asin(clamp(right)) / rad, pitch: Math.atan2(up, z) / rad }
}
export function tilt(position, origin) {
  const scale = (d) => (Math.abs(d) <= 3 ? 0 : Math.sign(d) * Math.min(1, (Math.abs(d) - 3) / 24))
  return {
    x: scale(position.roll - origin.roll),
    y: scale(((position.pitch - origin.pitch + 540) % 360) - 180),
  }
}

const centerWidth = 0.045
export function directedMode(x) {
  return Math.abs(x) < centerWidth ? null : x < 0 ? 'Moll' : 'Dur'
}

export class Phrase {
  harmony = new Harmony()
  direction = null
  noteX = null
  automatic = true
  root = null
  quality = 0
  // Keep the key and the sounding chord separate: e.g. F major in C major.
  downbeat(midi, fixed, x, hold) {
    const side = directedMode(x)
    const key = this.soundingKey ?? keys[fixed] ?? (this.root === null ? null : keys[this.root])
    if (!key || (side && side !== key.mode)) {
      // A simultaneous mode gesture takes priority over the old key.
      return this.hear(midi, fixed, true, hold)
    }
    this.automatic = !keys[fixed]
    this.hold = hold
    this.noteX = side ? x : 0
    const chord = this.harmony.downbeat(midi, key, this.soundingRoot, side)
    this.beat = {
      side,
      root: chord.tones[0],
      quality: chord.tones[1] === (chord.tones[0] + 3) % 12 ? -1 : 1,
      key,
    }
    return 0
  }

  // Return the confirmation delay, or zero when no decision is pending.
  hear(midi, fixed, remember = true, hold = false) {
    this.hold = hold
    if (remember) {
      this.noteX = null
      if (!hold) this.beat = null
    }
    this.automatic = !keys[fixed]
    if (this.automatic && (remember || !this.harmony.history.length)) {
      this.harmony.remember(midi % 12)
      this.direction = null
    }
    if (keys[fixed]) {
      this.root = keys[fixed].scale[0]
      this.quality = Number(fixed) < 12 ? 1 : -1
      return 0
    }
    if (this.beat) return 0
    const pc = midi % 12
    this.root ??= pc
    const interval = (pc - this.root + 12) % 12
    if (interval === 0 || interval === 7) return 0
    if (hold && this.quality) return 0
    if (interval === 3 || interval === 4)
      return this.quality === Math.sign(interval - 3.5) ? 0 : 160
    return hold ? 0 : 650
  }
  confirm(midi) {
    const pc = midi % 12
    const interval = (pc - this.root + 12) % 12
    if (interval === 3 || interval === 4) this.quality = interval === 3 ? -1 : 1
    else if (interval !== 0 && interval !== 7) {
      this.root = pc
      this.quality = 0
    }
  }
  fixedColor(x) {
    return this.quality === 0
      ? x
      : x * this.quality >= 0
        ? this.quality * (0.75 + 0.25 * Math.abs(x))
        : Math.abs(x) < 0.25
          ? 0.75 * this.quality * (1 - 4 * Math.abs(x))
          : (Math.sign(x) * (Math.abs(x) - 0.25)) / 0.75
  }
  arrange(requestedX, y) {
    // Latch the side for this note. An open fifth can still acquire its first
    // third, and tilting farther on that side can bring it forward.
    if (this.noteX === null || (this.noteX === 0 && !this.quality && !this.beat)) {
      this.noteX = directedMode(requestedX) ? requestedX : 0
    } else if (this.noteX * requestedX > 0 && Math.abs(requestedX) > Math.abs(this.noteX)) {
      this.noteX = requestedX
    }
    const x = this.noteX
    const side = directedMode(x)
    if (this.beat && side !== this.beat.side) this.beat = null
    const mode = this.automatic ? side : null
    // Re-evaluate only on note or mode changes, never on every sensor frame.
    if (!this.beat && mode && mode !== this.direction) {
      this.harmony.next(this.harmony.history[0], 'auto', false, mode, this.hold)
    }
    this.direction = mode
    const root = this.beat?.root ?? (mode ? this.harmony.chord.tones[0] : this.root)
    const color = this.beat
      ? this.beat.quality * (Math.abs(x) || 1)
      : this.automatic
        ? mode
          ? x
          : this.quality
        : this.fixedColor(x)
    const size = (y + 1) / 2
    const bass = 36 + root
    const minor = color < 0
    const open = Math.abs(color) < centerWidth
    this.soundingRoot = root
    this.soundingKey =
      this.beat?.key ?? (mode ? this.harmony.key : open ? null : keys[root + (minor ? 12 : 0)])
    return {
      label: notes[root] + (open ? '5' : minor ? 'm' : ''),
      key: this.soundingKey?.label ?? 'Offen',
      voices: [bass, bass + 12, bass + 19, bass + (minor ? 15 : 16), bass + 24, bass + 31],
      gains: [
        Math.min(1, size * 1.6),
        1,
        0.6 + 0.4 * size,
        open ? 0 : Math.abs(color) * (0.7 + 0.3 * size),
        size ** 1.5,
        Math.max(0, (size - 0.55) / 0.45) * 0.55,
      ],
    }
  }
}

export function setupConductor(onToggle, onMove) {
  const $ = (id) => document.getElementById(id)
  const pad = $('pad'),
    switcher = $('conduct'),
    panel = $('conductor')
  let permissionGranted = false
  let version = 0,
    timer,
    origin,
    last,
    rotation,
    x = 0,
    y = 0
  function move(a, b) {
    x = clamp(a)
    y = clamp(b)
    pad.style.setProperty('--x', x * 44 + 50 + '%')
    pad.style.setProperty('--y', 50 - y * 39 + '%')
    $('strength').textContent = Math.round((y + 1) * 50) + ' %'
    onMove(x, y)
  }
  function sensor(e) {
    if (!Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return
    const angle = screen.orientation?.angle ?? window.orientation ?? 0
    last = attitude(e.beta, e.gamma, angle)
    if (!origin || rotation !== angle) {
      clearTimeout(timer)
      origin = last
      rotation = angle
      $('motion').textContent = 'Neigung aktiv · Handy leicht schräg halten'
      move(0, 0)
      return
    }
    const target = tilt(last, origin)
    const smooth = (a, b) => (Math.abs(a - b) < 0.008 ? b : a + 0.28 * (b - a))
    move(smooth(x, target.x), smooth(y, target.y))
  }
  function detach() {
    version++
    clearTimeout(timer)
    window.removeEventListener('deviceorientation', sensor)
    origin = last = null
  }
  function manual(text) {
    detach()
    $('motion').textContent = text
  }
  async function connect() {
    detach()
    const id = version
    const api = window.DeviceOrientationEvent
    if (!api || !window.isSecureContext) return manual('Ohne Sensor · Punkt im Feld bewegen')
    $('motion').textContent = 'Handy in Ausgangslage halten …'
    try {
      if (!permissionGranted && typeof api.requestPermission === 'function') {
        const granted = await api.requestPermission()
        if (id !== version) return
        if (granted !== 'granted') return manual('Zugriff abgelehnt · Punkt im Feld bewegen')
        permissionGranted = true
      }
      window.addEventListener('deviceorientation', sensor)
      timer = setTimeout(() => {
        $('motion').textContent = 'Keine Sensordaten · Punkt im Feld bewegen'
      }, 2200)
    } catch {
      if (id === version) manual('Sensor gesperrt · Punkt im Feld bewegen')
    }
  }
  function close() {
    if (panel.hidden) return
    detach()
    panel.hidden = true
    switcher.setAttribute('aria-expanded', 'false')
    onToggle(false)
  }
  switcher.onclick = () => {
    if (!panel.hidden) return close()
    panel.hidden = false
    switcher.setAttribute('aria-expanded', 'true')
    onToggle(true)
    move(0, 0)
    connect()
  }
  $('center').onclick = () => {
    move(0, 0)
    if (last) origin = last
    else connect()
  }
  function drag(e) {
    const r = pad.getBoundingClientRect()
    move(
      ((e.clientX - r.left) / r.width - 0.5) / 0.44,
      (0.5 - (e.clientY - r.top) / r.height) / 0.39,
    )
  }
  pad.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    manual('Manuell · „Zentrieren“ aktiviert die Neigung')
    pad.setPointerCapture(e.pointerId)
    drag(e)
  }
  pad.onpointermove = (e) => {
    if (pad.hasPointerCapture(e.pointerId)) drag(e)
  }
  pad.onkeydown = (e) => {
    const change = {
      ArrowUp: [0, 0.1],
      ArrowDown: [0, -0.1],
      ArrowLeft: [-0.1, 0],
      ArrowRight: [0.1, 0],
    }[e.key]
    if (!change) return
    e.preventDefault()
    manual('Manuell · „Zentrieren“ aktiviert die Neigung')
    move(x + change[0], y + change[1])
  }
  return close
}
