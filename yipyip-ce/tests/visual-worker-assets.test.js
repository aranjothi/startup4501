import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import viteConfig from '../vite.config.js'

async function fixture() {
  const config = viteConfig({ mode: 'preview' })
  const plugin = config.plugins.find(value => value.name === 'visual-worker-assets')
  assert.ok(plugin, 'preview must serve the bundled classic worker')
  await plugin.configResolved()
  const handlers = [], watched = [], events = new Map(), reloads = []
  await plugin.configureServer({
    middlewares: { use: handler => handlers.push(handler) },
    watcher: { add: paths => watched.push(...paths), on: (name, callback) => events.set(name, callback) },
    ws: { send: value => reloads.push(value) },
    config: { logger: { error: error => assert.fail(error) } },
  })
  return { plugin, watched, events, reloads, async request(url) {
    let body, next = false
    const headers = {}
    const response = { setHeader: (name, value) => { headers[name] = value }, end: value => { body = value } }
    await handlers[0]({ url }, response, () => { next = true })
    return { body, headers, next }
  } }
}

test('preview serves a working classic worker and production emits the identical artifact', async () => {
  const f = await fixture()
  const served = await f.request('/mediapipe/vision.worker.js?fresh=1')
  assert.equal(served.next, false)
  assert.equal(served.headers['Content-Type'], 'application/javascript')
  assert.equal(served.headers['Cache-Control'], 'no-store')
  const context = { self: {}, console, TextDecoder, TextEncoder, URL }
  const classic = new vm.Script(served.body)
  classic.runInNewContext(context)
  assert.equal(typeof context.self.onmessage, 'function', 'the actual bundled handler must start without a module loader or DOM')
  const emitted = []
  const buildInputs = []
  await f.plugin.buildStart.call({ addWatchFile: path => buildInputs.push(path) })
  assert.ok(buildInputs.some(path => path.endsWith('/src/visual/vision.worker.js')), 'extension watch builds must observe the separately emitted worker')
  await f.plugin.generateBundle.call({ emitFile: value => emitted.push(value) })
  assert.equal(emitted.length, 1)
  assert.equal(emitted[0].fileName, 'mediapipe/vision.worker.js')
  assert.equal(emitted[0].source, served.body, 'dev and production must use the same classic-worker contract')
  assert.equal((await f.request('/mediapipe/../../.env')).next, true)
  assert.equal((await f.request('/mediapipe/vision.worker.js/extra')).next, true)
})

test('worker source and bundled dependencies trigger a refresh while visual-test retains its explicit detector substitute', async () => {
  const f = await fixture()
  const source = f.watched.find(path => path.endsWith('/src/visual/vision.worker.js'))
  assert.ok(source)
  assert.ok(f.watched.some(path => path.includes('/@mediapipe/tasks-vision/vision_bundle.mjs')))
  await f.events.get('change')(source)
  assert.equal(f.reloads.at(-1).type, 'full-reload')
  new vm.Script((await f.request('/mediapipe/vision.worker.js')).body)
  const config = viteConfig({ mode: 'visual-test' })
  assert.ok(config.plugins.some(value => value.name === 'visual-worker-assets'))
  assert.ok(config.resolve.alias.some(value => value.replacement.endsWith('/tests/visual-detector.js')))
})
