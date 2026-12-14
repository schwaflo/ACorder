// Approximate timing on a sixteenth-note grid, 100 bpm. Start at the first note.
const tick = 0.15
const values = {
  1: '16th',
  2: 'eighth',
  3: 'eighth',
  4: 'quarter',
  6: 'quarter',
  8: 'half',
  12: 'half',
  16: 'whole',
}
export function quantize(events, end) {
  const first = events.findIndex((e) => e.midi != null)
  if (first < 0) return []
  const start = events[first].at
  const sequence = events.slice(first)
  if (sequence.at(-1).midi == null) end = sequence.pop().at
  const result = []
  let cursor = 0
  for (const [i, event] of sequence.entries()) {
    const boundary = Math.round(((sequence[i + 1]?.at ?? end) - start) / tick)
    let remaining = boundary - cursor
    if (remaining <= 0 && result.length === 0 && i === sequence.length - 1) remaining = 1
    let continuation = false
    while (remaining > 0) {
      const inBar = cursor % 16
      const duration = [16, 12, 8, 6, 4, 3, 2, 1].find((n) => n <= remaining && n + inBar <= 16)
      const sounding = event.midi != null
      result.push({
        ...event,
        inBar,
        duration,
        tieIn: sounding && continuation,
        tieOut: sounding && duration < remaining,
      })
      remaining -= duration
      cursor += duration
      continuation = true
    }
  }
  for (let i = result.length - 1; i > 0; i--) {
    if (result[i].inBar && result[i].chord === result[i - 1].chord) result[i].chord = undefined
  }
  return result
}
function pitch(midi) {
  const n = midi % 12
  return {
    step: 'CCDDEFFGGAAB'[n],
    sharp: [1, 3, 6, 8, 10].includes(n),
    octave: Math.floor(midi / 12) - 1,
  }
}
export function scoreXML(score) {
  let bar = 0,
    body = ''
  for (const { midi, duration, chord, tieIn, tieOut, inBar } of score) {
    if (inBar === 0) {
      if (bar) body += '</measure>\n'
      body += '<measure number="' + ++bar + '">'
      if (bar === 1)
        body +=
          '<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><direction-type><words>ACorder</words></direction-type><sound tempo="100"/></direction>'
    }
    const { step, sharp, octave } = pitch(midi)
    if (chord && !tieIn)
      body +=
        '<direction placement="above"><direction-type><words>' +
        chord +
        '</words></direction-type></direction>'
    const note =
      midi == null
        ? '<rest/>'
        : `<pitch><step>${step}</step>${sharp ? '<alter>1</alter>' : ''}<octave>${octave}</octave></pitch>`
    const ties = (tag) =>
      (tieIn ? '<' + tag + ' type="stop"/>' : '') + (tieOut ? '<' + tag + ' type="start"/>' : '')
    const dot = [3, 6, 12].includes(duration) ? '<dot/>' : ''
    const marks = tieIn || tieOut ? '<notations>' + ties('tied') + '</notations>' : ''
    body += `<note>${note}<duration>${duration}</duration>${ties('tie')}<type>${values[duration]}</type>${dot}${marks}</note>\n`
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Melodie</part-name></score-part></part-list>
<part id="P1">${body}</measure></part></score-partwise>`
}

export function scoreABC(score) {
  let body = 'X:1\nM:4/4\nL:1/16\nQ:1/4=100\nK:C\n'
  let bars = 0
  const accidentals = new Set()
  for (const { midi, duration, chord, tieIn, tieOut, inBar } of score) {
    if (!inBar) {
      if (bars) body += bars % 2 === 0 ? '|\n' : '| '
      bars++
      accidentals.clear()
    }
    if (midi == null) {
      body += 'z' + duration + ' '
      continue
    }
    const { step, octave, sharp } = pitch(midi)
    const letter = step + (octave >= 4 ? "'".repeat(octave - 4) : ','.repeat(4 - octave))
    const accidental = sharp === accidentals.has(letter) ? '' : sharp ? '^' : '='
    if (sharp) accidentals.add(letter)
    else accidentals.delete(letter)
    if (chord && !tieIn) body += '"' + chord + '"'
    body += accidental + letter + duration + (tieOut ? '-' : '') + ' '
  }
  return body + '|]'
}
