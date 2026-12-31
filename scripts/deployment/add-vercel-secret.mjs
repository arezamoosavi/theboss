import { spawnSync } from 'node:child_process'
import { stdin, stderr } from 'node:process'
import { createInterface } from 'node:readline'

function fail(message, code = 1) {
  stderr.write(message + '\n')
  process.exit(code)
}

if (!stdin.isTTY) fail('Run this command in an interactive terminal.')

async function ask(message) {
  const prompt = createInterface({
    input: stdin,
    output: stderr,
    terminal: true,
  })
  const answer = await new Promise((resolve) => {
    prompt.once('close', () => resolve(undefined))
    prompt.question(message, resolve)
  })
  prompt.close()
  return answer
}

const key = await ask('Environment variable name: ')
if (key === undefined) fail('Cancelled.', 130)
if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key.trim()))
  fail('Use a variable name with letters, digits, and underscores.')

const pasteStart = Buffer.from('\x1b[200~')
const pasteEnd = Buffer.from('\x1b[201~')

function readSecret() {
  return new Promise((resolve) => {
    const bytes = []
    let pending = Buffer.alloc(0)
    let pasting = false
    function finish(value) {
      stdin.off('data', readPaste)
      stdin.setRawMode(false)
      stdin.pause()
      process.off('SIGINT', cancel)
      process.off('SIGTERM', cancel)
      process.off('SIGHUP', cancel)
      stderr.write('\x1b[?2004l\n')
      resolve(value)
    }
    function cancel() {
      finish(undefined)
    }
    function readPaste(chunk) {
      const input = pending.length ? Buffer.concat([pending, chunk]) : chunk
      pending = Buffer.alloc(0)
      for (let offset = 0; offset < input.length; offset++) {
        const byte = input[offset]
        if (byte === 27) {
          const marker = pasting ? pasteEnd : pasteStart
          const prefix = input.subarray(offset, offset + marker.length)
          if (prefix.equals(marker.subarray(0, prefix.length))) {
            if (prefix.length < marker.length) {
              pending = prefix
              return
            }
            pasting = !pasting
            offset += marker.length - 1
            continue
          }
        }
        if (byte === 3) return cancel()
        if (!pasting && (byte === 13 || byte === 10)) return finish(Buffer.from(bytes))
        bytes.push(byte)
      }
    }
    stdin.setRawMode(true)
    process.once('SIGINT', cancel)
    process.once('SIGTERM', cancel)
    process.once('SIGHUP', cancel)
    stdin.on('data', readPaste)
    stdin.resume()
    stderr.write('\x1b[?2004hPaste the value (hidden), then press Enter.\n')
  })
}

let value = await readSecret()
if (value === undefined) fail('Cancelled.', 130)
const pasted = value.toString('utf8').trim()
const quote = pasted[0]
if (pasted.length >= 2 && (quote === '"' || quote === "'") && pasted.endsWith(quote)) {
  const answer = await ask('Remove the surrounding quotes? [Y/n] ')
  if (answer === undefined) fail('Cancelled.', 130)
  if (!/^(n|no)$/i.test(answer.trim())) {
    let unwrapped = pasted.slice(1, -1)
    if (key.trim() === 'GOOGLE_CLOUD_SERVICE_ACCOUNT_JSON' && quote === '"') {
      try {
        const decoded = JSON.parse(pasted)
        if (typeof decoded === 'string') unwrapped = decoded
      } catch {
        // A shell-style wrapper can surround JSON without escaping its inner quotes.
      }
    }
    value = Buffer.from(unwrapped)
  }
}
if (!value.length) fail('The value is empty.')

const result = spawnSync(
  'vercel',
  [
    'env',
    'add',
    key.trim(),
    '--environment',
    'production',
    '--sensitive',
    '--cwd',
    process.argv[2],
    ...(process.env.OVERWRITE === '1' ? ['--force'] : []),
  ],
  { input: value, stdio: ['pipe', 'inherit', 'inherit'] },
)
if (result.error) fail('Could not run the Vercel CLI.')
process.exitCode = result.status ?? 1
