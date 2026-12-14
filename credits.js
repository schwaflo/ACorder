import { readFileSync, writeFileSync } from 'node:fs'

const deps = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages
let credits = 'ACorder uses LAME for MP3 encoding. https://lame.sourceforge.net/\n'
credits += 'Encoder source: https://github.com/shijinyu/lamejs\n'
credits += 'https://www.gnu.org/licenses/lgpl-3.0.txt\n'
for (const [dir, entry] of Object.entries(deps)) {
  if (!dir || entry.dev) continue
  const name = dir.slice('node_modules/'.length)
  const file = name === 'abcjs' ? 'LICENSE.md' : name === 'fft.js' ? 'README.md' : 'LICENSE'
  let license = readFileSync(dir + '/' + file, 'utf8')
  if (name === 'fft.js') license = license.split('#### LICENSE').at(-1)
  credits +=
    '\n' +
    name +
    ' ' +
    entry.version +
    ' (' +
    entry.license +
    ')\n' +
    entry.resolved +
    '\n\n' +
    license +
    '\n'
}
writeFileSync('public/credits.txt', credits)
