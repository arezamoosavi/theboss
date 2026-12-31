import { deepStrictEqual, ok } from 'node:assert/strict'
import { cpSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const stage = 'artifacts/vercel-app'
const output = join(stage, '.vercel/output')
const assets = join(output, 'static')
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))
const config = {
  version: 3,
  routes: [
    // Carry the Vite deployment's headers into the Build Output API configuration.
    ...readJson('vercel.json').headers.map(({ source, headers }) => {
      const src = {
        '/(.*)': '^/.*$',
        '/': '^/$',
        '/index.html': '^/index[.]html$',
        '/sw.js': '^/sw[.]js$',
      }[source]
      ok(src, 'Missing prebuilt header route for ' + source)
      return {
        src,
        headers: Object.fromEntries(headers.map(({ key, value }) => [key, value])),
        continue: true,
      }
    }),
    { src: '^/$', dest: '/index.html' },
    { handle: 'filesystem' },
    { src: '^/.*$', status: 404 },
  ],
}

const required = [
  'index.html',
  'sw.js',
  'manifest.webmanifest',
  'mark.svg',
  'night.svg',
  'dawn.svg',
  'coast.svg',
  'sunset.svg',
  'DM-Sans-LICENSE.txt',
  'InZone-LICENSE.txt',
  'icon-180.png',
  'icon-192.png',
  'icon-512.png',
  'break.webp',
  'focus.webp',
  'read.webp',
  'summit.webp',
  'walk.webp',
  'audio/afterhours-2.mp3',
  'audio/cabin.mp3',
  'audio/calm-1.mp3',
  'audio/daybreak.mp3',
  'audio/ember.mp3',
  'audio/focus-1.mp3',
  'audio/focus-2.mp3',
  'audio/focus-3.mp3',
  'audio/glass-tide.mp3',
  'audio/minimal.mp3',
  'audio/night-train.mp3',
  'audio/pebbles.mp3',
  'audio/rain.mp3',
  'audio/shore.mp3',
  'audio/sleep-2.mp3',
  'audio/stillwater.mp3',
]

function inventory(dir) {
  ok(lstatSync(dir).isDirectory(), 'Expected a real directory at ' + dir)
  const files = []
  function visit(folder) {
    for (const entry of readdirSync(join(dir, folder), { withFileTypes: true })) {
      const path = folder + entry.name
      if (entry.isDirectory() && (path === 'assets' || path === 'audio')) {
        visit(path + '/')
        continue
      }
      const bundled = /^assets\/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8,}\.(js|css|woff2)$/.test(path)
      ok(entry.isFile() && (required.includes(path) || bundled), 'Unexpected deployment entry: ' + path)
      files.push(path)
    }
  }
  visit('')
  for (const name of required) ok(files.includes(name), 'Missing PWA file: ' + name)
  const worker = readFileSync(join(dir, 'sw.js'), 'utf8')
  for (const name of files) {
    if (name !== 'sw.js')
      ok(worker.includes(JSON.stringify('/' + name)), 'Missing from offline cache: ' + name)
  }
  const html = readFileSync(join(dir, 'index.html'), 'utf8')
  const release = html.match(/name="daymark-release" content="([a-f0-9]{16})"/)?.[1]
  ok(release && worker.includes('"RELEASE":"' + release + '"'), 'HTML and worker must share a build ID')
  for (const ext of ['js', 'css']) {
    ok(
      files.some(
        (name) => name.endsWith('.' + ext) && name.startsWith('assets/') && html.includes('/' + name),
      ),
      'Missing built ' + ext + ' entry',
    )
  }
  return files.sort()
}

const source = inventory('dist')
for (const parent of ['artifacts', stage, join(stage, '.vercel')]) {
  if (!process.argv.includes('--check')) mkdirSync(parent, { recursive: true })
  ok(lstatSync(parent).isDirectory(), 'Expected a real directory at ' + parent)
}

if (!process.argv.includes('--check')) {
  // Replace only generated files. The CLI's sibling project.json must survive each build.
  rmSync(output, { recursive: true, force: true })
  mkdirSync(output)
  cpSync('dist', assets, { recursive: true })
  writeFileSync(join(output, 'config.json'), JSON.stringify(config, null, 2) + '\n')
  console.log('Prepared ' + output)
} else {
  ok(lstatSync(output).isDirectory())
  deepStrictEqual(readdirSync(output).sort(), ['config.json', 'static'])
  ok(lstatSync(join(output, 'config.json')).isFile())
  deepStrictEqual(readJson(join(output, 'config.json')), config)
  deepStrictEqual(inventory(assets), source)
  for (const name of source) {
    ok(
      readFileSync(join(assets, name)).equals(readFileSync(join('dist', name))),
      'Staged file differs from dist: ' + name,
    )
  }
  console.log('Verified ' + source.length + ' static files and Vercel routes in ' + output)
}
