import test from 'node:test'
import assert from 'node:assert/strict'
import { loadVisualDetector } from '../src/visual/detector.js'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
const flush = () => new Promise(resolve => setImmediate(resolve))
function fixture() {
  let worker, terminated = 0, bitmapsClosed = 0
  const sent = []
  const environment = { chrome: { runtime: { getURL: path => `chrome-extension://test/${path}` } }, setTimeout, clearTimeout,
    createImageBitmap: async () => ({ close() { bitmapsClosed++ } }),
    Worker: class { constructor(url, options) { worker = this; this.url = url; this.options = options } postMessage(message) { sent.push(message) } terminate() { terminated++ } } }
  return { environment, sent, get worker() { return worker }, get terminated() { return terminated }, get bitmapsClosed() { return bitmapsClosed }, receive(data) { worker.onmessage({ data }) } }
}
test('the real factory loads the packaged classic worker instead of serving source imports to it', async () => {
  const f = fixture()
  const loading = loadVisualDetector({ environment: f.environment })
  assert.equal(f.worker.url, 'chrome-extension://test/mediapipe/vision.worker.js')
  assert.equal(f.worker.options.type, 'classic')
  f.receive({ type: 'ready' })
  const detector = await loading
  detector.close()
  assert.equal(f.terminated, 1)
})
test('detector worker loads bundled assets and returns face and hand observations for transferred frames', async () => {
  const f = fixture(), loading = loadVisualDetector({ environment: f.environment, createWorker: () => new f.environment.Worker() })
  assert.match(f.sent[0].assets.hands, /^chrome-extension:\/\/test\/mediapipe\/hand_landmarker.task$/)
  assert.match(f.sent[0].assets.pose, /^chrome-extension:\/\/test\/mediapipe\/pose_landmarker_lite.task$/)
  f.receive({ type: 'ready' }); const detector = await loading
  const pending = detector.detect({}, 200); await flush()
  const request = f.sent.at(-1)
  assert.equal(request.type, 'frame'); assert.equal(request.timestamp, 200)
  const observation = { faceLandmarks: [[{}]], handLandmarks: [[{}]] }
  f.receive({ type: 'result', id: request.id, observation })
  assert.deepEqual(await pending, observation)
  detector.close(); assert.equal(f.terminated, 1)
})

test('the inference worker detects local body pose alongside face and hands and releases failed models', async () => {
  const source = readFileSync(new URL('../src/visual/vision.worker.js', import.meta.url), 'utf8').replace(/^import .* from '@mediapipe\/tasks-vision'\n/, '')
  const sent = [], options = {}, calls = [], closed = []
  let failPose = false, bitmapClosed = 0
  const detector = (name, result) => ({ createFromOptions: async (vision, value) => {
    options[name] = value
    return { detectForVideo(bitmap, timestamp) { calls.push([name, timestamp]); if (name === 'pose' && failPose) throw new Error('failed'); return result }, close() { closed.push(name) } }
  } })
  const scope = { self: { postMessage(value) { sent.push(value) } }, FilesetResolver: { forVisionTasks: async () => ({}) },
    FaceLandmarker: detector('face', { faceLandmarks: [[{ x: .5 }]], faceBlendshapes: [], facialTransformationMatrixes: [] }),
    HandLandmarker: detector('hands', { landmarks: [], handedness: [] }),
    PoseLandmarker: detector('pose', { landmarks: [[{ x: .3, y: .4, visibility: .95 }]] }),
  }
  vm.runInNewContext(source, scope)
  await scope.self.onmessage({ data: { type: 'init', assets: { wasm: '/wasm', face: '/face', hands: '/hands', pose: '/pose' } } })
  assert.equal(options.pose.baseOptions.modelAssetPath, '/pose')
  assert.equal(options.pose.baseOptions.delegate, 'CPU')
  assert.equal(options.pose.runningMode, 'VIDEO')
  assert.equal(options.pose.numPoses, 1)
  assert.equal(options.pose.outputSegmentationMasks, false)
  await scope.self.onmessage({ data: { type: 'frame', id: 1, timestamp: 200, bitmap: { close() { bitmapClosed++ } } } })
  assert.deepEqual(calls, [['face', 200], ['hands', 200], ['pose', 200]])
  assert.equal(sent.at(-1).observation.poseLandmarks[0][0].visibility, .95)
  assert.equal(bitmapClosed, 1)
  failPose = true
  await scope.self.onmessage({ data: { type: 'frame', id: 2, timestamp: 400, bitmap: { close() { bitmapClosed++ } } } })
  assert.equal(sent.at(-1).type, 'error')
  assert.deepEqual(closed.sort(), ['face', 'hands', 'pose'])
  assert.equal(bitmapClosed, 2)
})
test('aborting model startup terminates its worker and rejects readiness', async () => {
  const f = fixture(), controller = new AbortController()
  const loading = loadVisualDetector({ environment: f.environment, createWorker: () => new f.environment.Worker(), signal: controller.signal })
  controller.abort(); await assert.rejects(loading, { name: 'AbortError' })
  assert.equal(f.terminated, 1)
})
test('closing in-flight detection rejects pending results and terminates the worker once', async () => {
  const f = fixture(), loading = loadVisualDetector({ environment: f.environment, createWorker: () => new f.environment.Worker() })
  f.receive({ type: 'ready' }); const detector = await loading
  const pending = detector.detect({}, 100); await flush()
  detector.close(); detector.close()
  await assert.rejects(pending, { name: 'AbortError' }); assert.equal(f.terminated, 1)
})
