import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { startPreviewBackend, previewBackend } from '../scripts/preview-backend.js'
import { createServer as createViteServer } from 'vite'

const origin = 'http://localhost:4173'
const health = server => fetch(`http://127.0.0.1:${server.address().port}/api/health`, { headers: { Origin: origin } })

test('preview starts its own backend and stops it when closed', async () => {
  const backend = await startPreviewBackend('http://127.0.0.1:0', { log() {} })
  assert.equal(backend.owned, true)
  const response = await health(backend.server)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { service: 'yipyip' })
  await backend.close()
  assert.equal(backend.server.listening, false)
})

test('preview reuses a running YipYip backend without taking ownership or stopping it', async () => {
  const first = await startPreviewBackend('http://127.0.0.1:0', { log() {} })
  try {
    const reused = await startPreviewBackend(`http://127.0.0.1:${first.server.address().port}`, { log() {} })
    assert.equal(reused.owned, false)
    await reused.close()
    assert.equal((await health(first.server)).status, 200)
  } finally { await first.close() }
})

test('an unrelated service using the backend port is left alone and reported clearly', async () => {
  const server = http.createServer((req, res) => { res.writeHead(200); res.end('{}') })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    await assert.rejects(startPreviewBackend(`http://127.0.0.1:${server.address().port}`, { log() {} }), /already in use/)
    assert.equal(server.listening, true)
  } finally { await new Promise(resolve => server.close(resolve)) }
})

test('hosted backends are used directly without starting a local server', async () => {
  const backend = await startPreviewBackend('https://api.example.com', { log() {} })
  assert.equal(backend.owned, false)
  assert.equal(backend.server, undefined)
  await backend.close()
})

test('Vite automatically starts the backend and releases its port when the preview closes', async () => {
  const allocation = await startPreviewBackend('http://127.0.0.1:0', { log() {} })
  const url = `http://127.0.0.1:${allocation.server.address().port}`
  await allocation.close()
  const vite = await createViteServer({ configFile: false, plugins: [previewBackend(url)], server: { middlewareMode: true }, logLevel: 'silent' })
  try {
    assert.deepEqual(await (await fetch(`${url}/api/health`, { headers: { Origin: origin } })).json(), { service: 'yipyip' })
    await vite.restart()
    assert.deepEqual(await (await fetch(`${url}/api/health`, { headers: { Origin: origin } })).json(), { service: 'yipyip' })
  } finally { await vite.close() }
  const replacement = await startPreviewBackend(url, { log() {} })
  assert.equal(replacement.owned, true)
  await replacement.close()
})

test('a replacement preview keeps the backend alive when Vite closes the old preview', async () => {
  const allocation = await startPreviewBackend('http://127.0.0.1:0', { log() {} })
  const url = `http://127.0.0.1:${allocation.server.address().port}`
  await allocation.close()
  const oldPreview = previewBackend(url)
  const newPreview = previewBackend(url)
  await oldPreview.configureServer()
  await newPreview.configureServer()
  try {
    await oldPreview.closeBundle()
    const response = await fetch(`${url}/api/health`, { headers: { Origin: origin } })
    assert.equal(response.status, 200)
  } finally { await newPreview.closeBundle() }
  const replacement = await startPreviewBackend(url, { log() {} })
  assert.equal(replacement.owned, true)
  await replacement.close()
})
