import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
function run(env) {
  return spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, ...env } })
}
function waitFor(stream, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    let buffer = ''
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for output. Saw: ${buffer}`)), timeoutMs)
    stream.on('data', chunk => {
      buffer += chunk.toString()
      if (predicate(buffer)) { clearTimeout(timer); resolve(buffer) }
    })
  })
}

test('run directly, the server listens on the configured local port and logs its key status', async () => {
  const child = run({ YIPYIP_PORT: '28787', YIPYIP_HOST: '127.0.0.1', YIPYIP_ALLOWED_ORIGINS: '' })
  try {
    const output = await waitFor(child.stdout, text => text.includes('listening on') && (text.includes('OpenAI key loaded.') || text.includes('Add OPENAI_API_KEY')))
    assert.match(output, /listening on 127\.0\.0\.1:28787/)
    assert.match(output, /OpenAI key loaded\.|Add OPENAI_API_KEY/)
  } finally { child.kill(); await new Promise(resolve => child.on('exit', resolve)) }
})
test('run directly against a non-local host without an allowlist, the server refuses to start', async () => {
  const child = run({ YIPYIP_HOST: '0.0.0.0', YIPYIP_ALLOWED_ORIGINS: '', YIPYIP_PORT: '28788' })
  const [code, stderr] = await new Promise(resolve => {
    let err = ''
    child.stderr.on('data', chunk => { err += chunk.toString() })
    child.on('exit', exitCode => resolve([exitCode, err]))
  })
  assert.notEqual(code, 0)
  assert.match(stderr, /Set YIPYIP_ALLOWED_ORIGINS/)
})
