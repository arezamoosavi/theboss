import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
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
// Identical local and production bundles must have the same build ID. Include
// the worker configuration so changes to the offline inventory also propagate.
const config = {
  AUDIO_CACHE: 'daymark-audio-v2',
  FILES: core,
  AUDIO: Object.fromEntries(audio.map((path) => [path, path + '?v=' + fingerprint([path])])),
}
const release = fingerprint(core, worker + JSON.stringify(config))
const html = readFileSync('dist/index.html', 'utf8')
writeFileSync(
  'dist/index.html',
  html.replace('</head>', '<meta name="daymark-release" content="' + release + '"></head>'),
)
console.log('Daymark build ' + release)
writeFileSync(
  'dist/sw.js',
  'const {RELEASE, CACHE, AUDIO_CACHE, FILES, AUDIO}=' +
    JSON.stringify({ RELEASE: release, CACHE: 'daymark-core-' + release, ...config }) +
    ';\n' +
    worker,
)
