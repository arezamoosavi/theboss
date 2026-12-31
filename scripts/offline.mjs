import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
// Stamp the shell once per production build. Static asset names and the user's
// storage key stay independent of this value.
const html = readFileSync('dist/index.html', 'utf8')
writeFileSync(
  'dist/index.html',
  html.replace('</head>', '<meta name="daymark-release" content="' + randomUUID() + '"></head>'),
)
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js')
  .map((f) => f.parentPath.slice(4) + '/' + f.name)
  .sort()
const worker = readFileSync('scripts/worker.js', 'utf8')
function fingerprint(paths, seed = '') {
  const hash = createHash('sha256').update(seed)
  for (const file of paths) hash.update(file).update(readFileSync('dist' + file))
  return hash.digest('hex').slice(0, 16)
}
const audio = files.filter((path) => path.startsWith('/audio/'))
const core = files.filter((path) => !audio.includes(path))
const config = {
  CACHE: 'daymark-core-' + fingerprint(core, worker),
  AUDIO_CACHE: 'daymark-audio-v2',
  FILES: core,
  AUDIO: Object.fromEntries(audio.map((path) => [path, path + '?v=' + fingerprint([path])])),
}
writeFileSync(
  'dist/sw.js',
  'const {CACHE, AUDIO_CACHE, FILES, AUDIO}=' + JSON.stringify(config) + ';\n' + worker,
)
