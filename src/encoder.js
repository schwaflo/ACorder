import { Mp3Encoder } from '@breezystack/lamejs'

let encoder
const chunks = []
self.onmessage = ({ data }) => {
  if (typeof data === 'number') encoder = new Mp3Encoder(1, data, 160)
  else if (data) {
    const pcm = Int16Array.from(data, (x) => Math.max(-32768, Math.min(32767, x * 32767)))
    chunks.push(encoder.encodeBuffer(pcm))
  } else {
    chunks.push(encoder.flush())
    self.postMessage(new Blob(chunks, { type: 'audio/mpeg' }))
  }
}
