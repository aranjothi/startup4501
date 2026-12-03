import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { build } from 'esbuild'
import viteConfig from '../vite.config.js'
import { createFakeIndexedDB } from './fakeIndexedDB.js'

async function fixture(live, query = '', { initialState, indexedDB } = {}) {
  const result = await build({ entryPoints: ['tests/browser-fixture.js'], bundle: true, format: 'iife', write: false,
    define: { __YIPYIP_LIVE_PREVIEW__: JSON.stringify(live) } })
  const fetch = async () => Response.json({ real: true })
  const getUserMedia = async () => ({ real: true })
  class WebSocket {}
  const window = { location: { search: query }, fetch, WebSocket, addEventListener() {} }
  const navigator = { mediaDevices: { getUserMedia } }
  const storage = new Map(initialState ? [['yipyip-lessons-test-state', JSON.stringify(initialState)]] : [])
  const context = { window, navigator, URLSearchParams, URL, Response, EventTarget, structuredClone, indexedDB, location: { origin: 'http://localhost:4173' }, localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }, setTimeout, clearTimeout }
  vm.runInNewContext(result.outputFiles[0].text, context)
  return { window, navigator, fetch, getUserMedia, WebSocket }
}

test('localhost preview preserves real HTTP, voice WebSockets, and media access by default', async () => {
  const state = await fixture(true)
  assert.equal(state.window.fetch, state.fetch)
  assert.equal(state.window.WebSocket, state.WebSocket)
  assert.equal(state.navigator.mediaDevices.getUserMedia, state.getUserMedia)
  assert.equal(typeof state.window.chrome.runtime.sendMessage, 'function')
  for (const path of ['turn', 'lesson-summary', 'task-plan', 'transcribe']) {
    assert.deepEqual(await (await state.window.fetch(`http://127.0.0.1:8787/api/${path}`)).json(), { real: true })
  }
})

test('web feeding preserves treats when the pet is full, and naming matches the extension', async () => {
  const { window } = await fixture(true, '', { initialState: { coins: 20, treats: 2, pet: { name: 'Pal', level: 1, xp: 0, hunger: 100, mood: 80 } } })
  const send = window.chrome.runtime.sendMessage
  assert.match((await send({ type: 'USE_TREAT' })).error, /already well fed/)
  assert.equal((await send({ type: 'GET_STATE' })).payload.treats, 2)
  assert.equal((await send({ type: 'RENAME_PET', payload: { name: '   ' } })).payload.pet.name, 'Pal')
  assert.equal((await send({ type: 'RENAME_PET', payload: { name: '  Sunny  ' } })).payload.pet.name, 'Sunny')
})

test('web rewards, naming, and purchases serialize without losing each other’s saved changes', async () => {
  const indexedDB = createFakeIndexedDB()
  const attempt = { id: 'preview-complete', lessonId: 'everyday-1', completedAt: Date.now(), dayKey: '2026-12-03', messages: Array.from({ length: 3 }, () => ({ role: 'user', content: 'A real reply', validated: true, assessmentVersion: 2, engagement: { latest: 'engaged' }, outcome: 'continue', feedback: { strength: 'A detail.' } })) }
  await new Promise(resolve => {
    const request = indexedDB.open('dopal-lessons', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('attempts', { keyPath: 'id' })
    request.onsuccess = () => {
      const transaction = request.result.transaction('attempts', 'readwrite')
      transaction.objectStore('attempts').put(attempt)
      transaction.oncomplete = resolve
    }
  })
  const { window } = await fixture(true, '', { indexedDB, initialState: { coins: 20, treats: 1, pet: { name: 'Pal', level: 1, xp: 0, hunger: 70, mood: 40 } } })
  const send = window.chrome.runtime.sendMessage
  const retired = await send({ type: 'PET_PET' })
  assert.equal(retired.payload.pet.mood, 40, 'a stale petting client cannot increase mood')
  await Promise.all([send({ type: 'COMPLETE_LESSON', payload: { attemptId: attempt.id } }), send({ type: 'RENAME_PET', payload: { name: 'Sunny' } }), send({ type: 'BUY_TREAT' })])
  const state = (await send({ type: 'GET_STATE' })).payload
  assert.equal(state.coins, 20)
  assert.equal(state.treats, 2)
  assert.equal(state.pet.xp, 30)
  assert.equal(state.pet.mood, 45)
  assert.equal(state.pet.name, 'Sunny')
  assert.ok(state.rewardedLessonAttemptIds.includes(attempt.id))
})

test('the web tutorial grants starter coins once and saves completion', async () => {
  const { window } = await fixture(true)
  const send = window.chrome.runtime.sendMessage
  assert.equal((await send({ type: 'START_TUTORIAL' })).payload.coins, 10)
  assert.equal((await send({ type: 'START_TUTORIAL' })).payload.coins, 10)
  assert.equal((await send({ type: 'COMPLETE_TUTORIAL' })).payload.tutorialSeen, true)
  assert.equal((await send({ type: 'GET_STATE' })).payload.tutorialSeen, true)
})

test('explicit mock mode and the static test harness retain deterministic responses and media', async () => {
  for (const [live, query] of [[true, '?mock=1'], [false, '']]) {
    const state = await fixture(live, query)
    assert.notEqual(state.window.fetch, state.fetch)
    assert.notEqual(state.window.WebSocket, state.WebSocket)
    assert.notEqual(state.navigator.mediaDevices.getUserMedia, state.getUserMedia)
    const plan = await (await state.window.fetch('http://127.0.0.1:8787/api/task-plan')).json()
    assert.equal(plan.title, 'Tidy my room')
  }
})

test('Vite preview serves the real camera models and WASM runtime at their browser URLs', () => {
  const config = viteConfig({ mode: 'preview' })
  const middleware = []
  config.plugins.find(plugin => plugin.name === 'mock-browser-apis').configureServer({ middlewares: { use: (...args) => middleware.push(args) } })
  const serveAsset = middleware[0][0]
  for (const path of ['/mediapipe/face_landmarker.task', '/mediapipe/hand_landmarker.task', '/mediapipe/pose_landmarker_lite.task', '/mediapipe/wasm/vision_wasm_internal.wasm', '/mediapipe/wasm/vision_wasm_internal.js']) {
    let body, type
    serveAsset({ url: path }, { setHeader: (_, value) => { type = value }, end: value => { body = value } }, () => assert.fail('asset not served'))
    assert.ok(body.length > 1000)
    if (path.endsWith('.wasm')) assert.equal(type, 'application/wasm')
  }
  let passedThrough = false
  serveAsset({ url: '/mediapipe/../../.env' }, {}, () => { passedThrough = true })
  assert.equal(passedThrough, true)
})

test('preview refreshes its browser shim when a bundled rule changes', async () => {
  const config = viteConfig({ mode: 'preview' })
  const plugin = config.plugins.find(plugin => plugin.name === 'mock-browser-apis')
  await plugin.configResolved()
  let watched = [], change
  const sent = []
  plugin.configureServer({
    middlewares: { use() {} },
    watcher: { add: paths => { watched = paths }, on: (event, callback) => { if (event === 'change') change = callback } },
    ws: { send: value => sent.push(value) },
  })
  assert.ok(watched.some(path => path.endsWith('/tests/browser-fixture.js')))
  const cosmeticRule = watched.find(path => path.endsWith('/src/pet/cosmetics.js'))
  assert.ok(cosmeticRule)
  await change(cosmeticRule)
  assert.equal(sent.at(-1).type, 'full-reload')
})
