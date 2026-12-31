import { ok, strictEqual } from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

const [stage, url, domain] = process.argv.slice(2)
process.chdir(stage)
const project = JSON.parse(readFileSync('.vercel/project.json', 'utf8'))
const output = '.vercel/output/'
const html = readFileSync(output + 'static/index.html', 'utf8')
const release = html.match(/name="daymark-release" content="([^"]+)"/)?.[1]
ok(release, 'No build ID in the staged app')
const files = [
  'config.json',
  ...readdirSync(output + 'static', { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => (entry.parentPath + '/' + entry.name).slice(output.length)),
]

function vercel(...args) {
  return JSON.parse(
    execFileSync('vercel', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }),
  )
}

// Check the deployment returned by this invocation, including protected projects.
// The files API identifies each uploaded file by its SHA-1 content digest.
function verify() {
  ok(url?.startsWith('https://'), 'Expected a deployment URL from Vercel')
  const deployment = vercel('inspect', url, '--json')
  strictEqual(deployment.name, project.projectName, 'Unexpected Vercel project')
  strictEqual(deployment.target, 'production', 'Deployment is not production')
  strictEqual(deployment.readyState, 'READY', 'Production deployment is not ready')
  ok(deployment.aliases?.includes(domain), domain + ' does not point to the new deployment')
  const uploaded = new Map()
  function collect(entries, prefix = '') {
    for (const entry of entries) {
      const path = prefix + entry.name
      if (entry.children) collect(entry.children, path + '/')
      else uploaded.set(path, entry.uid)
    }
  }
  collect(vercel('api', '/v6/deployments/' + deployment.id + '/files', '--raw'))
  for (const file of files) {
    const expected = createHash('sha1')
      .update(readFileSync(output + file))
      .digest('hex')
    strictEqual(uploaded.get('src/' + output + file), expected, 'Production file mismatch: ' + file)
  }
  console.log('Verified production build ' + release + ' · ' + files.length + ' files')
  console.log('Open https://' + domain + '/')
}

for (let attempt = 1; attempt <= 3; attempt++) {
  try {
    verify()
    break
  } catch (error) {
    if (attempt === 3 || error.message.startsWith('Production file mismatch')) {
      console.error('Upload finished but production verification failed. ' + error.message)
      process.exitCode = 1
      break
    }
    await delay(2000)
  }
}
