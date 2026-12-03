import test from 'node:test'
import assert from 'node:assert/strict'
import { assessFraming, createFramingSession, FRAMING_CUTOUT } from '../src/visual/framing.js'

export function framedObservation() {
  const face = Array.from({ length: 478 }, () => ({ x: .5, y: .25 }))
  face[10] = { x: .5, y: .13 }; face[152] = { x: .5, y: .37 }
  face[234] = { x: .40, y: .25 }; face[454] = { x: .60, y: .25 }
  const pose = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: .99, presence: .99 }))
  pose[11] = { x: .28, y: .56, visibility: .99 }; pose[12] = { x: .72, y: .56, visibility: .99 }
  pose[23] = { x: .36, y: .87, visibility: .99 }; pose[24] = { x: .64, y: .87, visibility: .99 }
  return { faceLandmarks: [face], poseLandmarks: [pose], handLandmarks: [] }
}
function fixture() {
  let now = 0
  const session = createFramingSession({ now: () => now })
  return { session, time(value) { now = value }, observe(value = framedObservation()) { return session.observe(value) }, verify() {
    for (now = 0; now <= 1800; now += 200) session.observe(framedObservation())
    now = 1800; assert.equal(session.confirm(), true)
  } }
}

test('framing requires a visible face, both confident shoulders and upper torso inside the same displayed cutout', () => {
  assert.equal(FRAMING_CUTOUT.head.cx, .5)
  assert.equal(assessFraming(framedObservation()).ok, true)
  const faceOnly = framedObservation(); delete faceOnly.poseLandmarks
  assert.equal(assessFraming(faceOnly).ok, false)
  const clipped = framedObservation(); clipped.poseLandmarks[0][12].x = .99
  assert.match(assessFraming(clipped).reason, /shoulders|back/i)
  const occluded = framedObservation(); occluded.poseLandmarks[0][11].visibility = .2
  assert.match(assessFraming(occluded).reason, /shoulders/i)
  const outside = framedObservation(); outside.faceLandmarks[0][10].y = -.05
  assert.equal(assessFraming(outside).ok, false)
  const malformed = framedObservation(); malformed.poseLandmarks[0][11].x = NaN
  assert.equal(assessFraming(malformed).ok, false)
})

test('a naturally seated face and upper body pass even when the waist is below the camera', () => {
  const observation = framedObservation()
  observation.faceLandmarks = [Array.from({ length: 478 }, (_, i) => ({ x: .479 + .122 * Math.cos(i / 478 * 2 * Math.PI), y: .385 + .182 * Math.sin(i / 478 * 2 * Math.PI) }))]
  observation.poseLandmarks[0][11] = { x: .726, y: .588, visibility: .996 }
  observation.poseLandmarks[0][12] = { x: .265, y: .601, visibility: .995 }
  observation.poseLandmarks[0][23] = { x: .69, y: 1.2, visibility: .2 }
  observation.poseLandmarks[0][24] = { x: .3, y: 1.2, visibility: .2 }
  assert.equal(assessFraming(observation).ok, true, 'the visible face/chest must not be rejected by a circle or hidden hips')
  observation.poseLandmarks[0] = observation.poseLandmarks[0].slice(0, 13)
  assert.equal(assessFraming(observation).ok, true, 'hip estimates are not required for upper-body practice')
})

test('the guide tolerates natural head shape but still rejects clipped faces, missing shoulders, and too little chest space', () => {
  const natural = framedObservation()
  natural.faceLandmarks[0][152].y = .58
  natural.poseLandmarks[0][11].y = .65; natural.poseLandmarks[0][12].y = .65
  assert.equal(assessFraming(natural).ok, true)
  const clipped = structuredClone(natural); clipped.faceLandmarks[0][234].x = -.02
  assert.equal(assessFraming(clipped).ok, false)
  const missing = structuredClone(natural); missing.poseLandmarks[0][12].visibility = .1
  assert.match(assessFraming(missing).reason, /shoulders/)
  const chestClipped = structuredClone(natural); chestClipped.poseLandmarks[0][11].y = .93; chestClipped.poseLandmarks[0][12].y = .93
  assert.match(assessFraming(chestClipped).reason, /upper body|chest/i)
})

test('verification needs sustained valid framing, a success flash, and explicit Continue', () => {
  const f = fixture()
  f.observe(); f.time(600); f.observe()
  assert.equal(f.session.state().phase, 'checking')
  assert.equal(f.session.confirm(), false)
  assert.equal(f.session.state().framing.progress, .6)
  f.time(1000); f.observe()
  assert.equal(f.session.state().phase, 'success')
  f.time(1600); f.observe(); assert.equal(f.session.confirm(), false)
  f.time(1800); f.observe()
  assert.equal(f.session.state().phase, 'ready')
  assert.equal(f.session.state().verified, false)
  assert.equal(f.session.confirm(), true)
  assert.equal(f.session.state().verified, true)
  f.session.recheck(); assert.equal(f.session.state().verified, false)
  f.observe(); assert.equal(f.session.state().framing.progress, 0)
})

test('lost framing and stale frames reset setup rather than allowing a stale Continue', () => {
  const f = fixture(); f.verify(); f.session.recheck()
  f.observe(); f.time(3000); f.observe()
  assert.equal(f.session.state().phase, 'checking', 'a long sampling gap breaks sustained verification')
  f.time(4000); f.observe(); f.time(4800); f.observe()
  f.observe({ faceLandmarks: [], poseLandmarks: [] })
  assert.equal(f.session.state().phase, 'checking')
  assert.equal(f.session.confirm(), false)
})

test('brief tracking misses are tolerated but prolonged loss stays invalid after returning to frame, without interrupting speech', () => {
  const f = fixture(); f.verify(); f.session.voiceStatus('recording')
  f.time(2000); f.observe()
  f.time(2200); f.observe({})
  f.time(2400); f.observe()
  f.time(2600); f.session.voiceStatus('transcribing')
  assert.equal(f.session.result().ok, true)
  f.session.voiceStatus('recording')
  f.time(2800); f.observe({})
  f.time(3400); f.observe({})
  assert.equal(f.session.state().verified, true, 'the gate must not interrupt the current recording')
  f.time(3600); f.observe()
  f.time(3800); f.session.voiceStatus('transcribing')
  assert.equal(f.session.result().ok, false)
  assert.match(f.session.result().reason, /head|frame|outline/i)
  assert.deepEqual(f.session.result(), f.session.result(), 'reading the result must not clear the summary guard')
  assert.doesNotMatch(JSON.stringify(f.session.result()), /landmarks|bitmap|visibility|poseLandmarks/)
})

test('camera gaps invalidate the completed reply, while cancellation and disabled use create no failure result', () => {
  const f = fixture(); assert.equal(f.session.result(), null)
  f.verify(); f.session.voiceStatus('recording')
  f.time(2000); f.observe(); f.time(2200); f.session.gap('Camera paused. Return to the lesson.')
  f.time(3000); f.session.voiceStatus('transcribing')
  assert.equal(f.session.result().ok, false)
  assert.match(f.session.result().reason, /tracking paused/)
  f.session.voiceStatus('requesting'); assert.equal(f.session.result(), null)
  f.session.voiceStatus('recording'); f.session.voiceStatus('idle', 'cancel')
  assert.equal(f.session.result(), null)
  f.session.reset(); assert.equal(f.session.result(), null)
})
