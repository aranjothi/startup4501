import test from 'node:test'
import assert from 'node:assert/strict'
import { createVisualReplySession } from '../src/visual/summary.js'
function observation(timestamp, { face = true, hand = true, body = false, bodyOffset = 0, bodyWidth = .4, visibility = .99, offset = 0, headOffset = 0, expression = .1, jaw = .1 } = {}) {
  const faceLandmarks = []
  faceLandmarks[0] = { x: .5, y: .5 }
  faceLandmarks[33] = { x: .4 + headOffset, y: .5 }
  faceLandmarks[263] = { x: .6 + headOffset, y: .5 }
  const pose = []
  pose[11] = { x: .5 - bodyWidth / 2 + bodyOffset, y: .6, visibility }
  pose[12] = { x: .5 + bodyWidth / 2 + bodyOffset, y: .6, visibility }
  return { timestamp, faceLandmarks: face ? [faceLandmarks] : [], poseLandmarks: body ? [pose] : [],
    faceBlendshapes: face ? [{ categories: [{ categoryName: 'browInnerUp', score: expression }, { categoryName: 'jawOpen', score: jaw }] }] : [],
    handLandmarks: hand ? [Array.from({ length: 21 }, (_, i) => ({ x: .2 + offset + (i % 5) * .02, y: .4 + Math.floor(i / 5) * .02 }))] : [],
    handedness: hand ? [[{ categoryName: 'Left', score: .99 }]] : [] }
}
function session() {
  let now = 0
  const reply = createVisualReplySession({ now: () => now })
  return { reply, time(value) { now = value } }
}
test('recorded replies produce bounded, aggregate face/hand feedback without retaining landmarks', () => {
  const f = session(); f.reply.status('recording')
  for (let i = 1; i <= 12; i++) f.reply.sample(observation(i * 200, { offset: i * .03, expression: i % 2 ? .15 : .5 }))
  f.time(2600); f.reply.status('transcribing'); f.reply.status('idle', 'complete')
  const summary = f.reply.take()
  assert.equal(summary.status, 'measured')
  assert.equal(summary.faceVisiblePercent, 100); assert.equal(summary.handsVisiblePercent, 100)
  assert.equal(summary.handMovement, 'observed'); assert.equal(summary.facialMovement, 'observed')
  assert.ok(summary.handMovementRatio > .5); assert.ok(summary.facialExpressionRange > .18)
  assert.doesNotMatch(JSON.stringify(summary), /landmarks|blendshapes|handedness|matrix|bitmap/i)
  assert.equal(f.reply.take(), null)
})

test('real shoulder movement is measured independently from a still head and stores only aggregate evidence', () => {
  const f = session(); f.reply.status('recording')
  for (let i = 1; i <= 12; i++) f.reply.sample(observation(i * 200, { body: true, bodyOffset: i % 2 ? .04 : 0 }))
  f.time(2600); f.reply.status('transcribing')
  const moving = f.reply.take()
  assert.equal(moving.status, 'measured')
  assert.equal(moving.headMovement, 'little')
  assert.equal(moving.bodyMovement, 'observed')
  assert.equal(moving.bodyMovementRatio, 1)
  assert.equal(moving.bodyVisiblePercent, 100)
  assert.equal(moving.bodySamples, 12)
  assert.equal(moving.bodyMovementPairs, 11)
  assert.doesNotMatch(JSON.stringify(moving), /landmarks|poseLandmarks|shoulder|center|bitmap/i)
})

test('body movement is normalized by shoulder width while jitter, missing pose and low confidence stay conservative', () => {
  for (const bodyWidth of [.2, .6]) {
    const f = session(); f.reply.status('recording')
    for (let i = 1; i <= 8; i++) f.reply.sample(observation(i * 200, { body: true, bodyWidth, bodyOffset: i % 2 ? bodyWidth * .1 : 0 }))
    f.time(1800); f.reply.status('transcribing')
    assert.equal(f.reply.take().bodyMovement, 'observed')
  }
  const still = session(); still.reply.status('recording')
  for (let i = 1; i <= 8; i++) still.reply.sample(observation(i * 200, { body: true, bodyOffset: i % 2 ? .001 : 0 }))
  still.time(1800); still.reply.status('transcribing')
  assert.equal(still.reply.take().bodyMovement, 'little')
  for (const options of [{ body: false }, { body: true, visibility: .2 }, { body: true, visibility: Infinity }, { body: true, bodyWidth: .001 }]) {
    const f = session(); f.reply.status('recording')
    for (let i = 1; i <= 8; i++) f.reply.sample(observation(i * 200, options))
    f.time(1800); f.reply.status('transcribing')
    const summary = f.reply.take()
    assert.equal(summary.bodyMovement, 'unobserved')
    assert.equal(summary.bodyMovementRatio, 0)
    assert.equal(summary.bodyVisiblePercent, 0)
    assert.equal(summary.bodyMovementPairs, 0)
  }
})

test('implausible shoulder jumps and invalid presence confidence do not become body movement evidence', () => {
  const f = session(); f.reply.status('recording')
  for (let i = 1; i <= 8; i++) f.reply.sample(observation(i * 200, { body: true, bodyWidth: .2, bodyOffset: i % 2 ? .3 : -.3 }))
  const invalid = observation(1800, { body: true })
  invalid.poseLandmarks[0][12].presence = NaN
  f.reply.sample(invalid)
  f.time(2000); f.reply.status('transcribing')
  const summary = f.reply.take()
  assert.equal(summary.bodyMovement, 'unobserved')
  assert.equal(summary.bodyMovementPairs, 0)
  assert.equal(summary.bodySamples, 8)
})

test('centered shoulder rolls and turns count as body movement while small endpoint jitter stays little', () => {
  for (const [axis, amount, expected] of [['y', .04, 'observed'], ['x', .04, 'observed'], ['y', .001, 'little']]) {
    const f = session(); f.reply.status('recording')
    for (let i = 1; i <= 8; i++) {
      const value = observation(i * 200, { body: true })
      // The shoulder midpoint stays fixed; only corresponding endpoints move.
      value.poseLandmarks[0][11][axis] += i % 2 ? amount : 0
      value.poseLandmarks[0][12][axis] -= i % 2 ? amount : 0
      f.reply.sample(value)
    }
    f.time(1800); f.reply.status('transcribing')
    const summary = f.reply.take()
    assert.equal(summary.bodyMovement, expected)
    assert.equal(summary.headMovement, 'little')
    assert.equal(summary.bodyMovementPairs, 7)
  }
})

test('shoulder identity swaps and implausible single-shoulder jumps do not manufacture body movement', () => {
  for (const mode of ['swap', 'single-jump']) {
    const f = session(); f.reply.status('recording')
    for (let i = 1; i <= 8; i++) {
      const value = observation(i * 200, { body: true, bodyWidth: .1 })
      const shoulders = value.poseLandmarks[0]
      if (i % 2) {
        if (mode === 'swap') [shoulders[11], shoulders[12]] = [shoulders[12], shoulders[11]]
        else shoulders[11].y += .4
      }
      f.reply.sample(value)
    }
    f.time(1800); f.reply.status('transcribing')
    const summary = f.reply.take()
    assert.equal(summary.bodyMovement, 'unobserved')
    assert.equal(summary.bodyMovementPairs, 0)
  }
})

test('missing frames, invalid body points and long gaps cannot turn reappearing shoulders into movement', () => {
  const f = session(); f.reply.status('recording')
  f.reply.sample(observation(200, { body: true }))
  f.reply.sample(observation(400))
  f.reply.sample(observation(600, { body: true, bodyOffset: .2 }))
  f.reply.sample(observation(2000, { body: true }))
  const invalid = observation(2200, { body: true })
  invalid.poseLandmarks[0][11].x = NaN
  f.reply.sample(invalid)
  f.reply.sample(observation(2400, { body: true, bodyOffset: .2 }))
  f.time(2600); f.reply.status('transcribing')
  const summary = f.reply.take()
  assert.equal(summary.bodyMovement, 'unobserved')
  assert.equal(summary.bodyMovementPairs, 0)
  assert.equal(summary.bodySamples, 4)
  assert.equal(summary.bodyVisiblePercent, 67)
})

test('body evidence alone cannot bypass the existing measurement-quality guard or leak through cancellation', () => {
  const f = session(); f.reply.status('recording')
  for (let i = 1; i <= 8; i++) f.reply.sample(observation(i * 200, { face: false, hand: false, body: true, bodyOffset: i % 2 ? .04 : 0 }))
  f.time(1800); f.reply.status('transcribing')
  assert.equal(f.reply.take().status, 'insufficient')
  f.reply.status('recording'); f.reply.sample(observation(2000, { body: true })); f.reply.status('idle', 'cancel')
  assert.equal(f.reply.take(), null)
})
test('jitter and speech-related jaw movement do not become invented gesture or expression improvements', () => {
  const f = session(); f.reply.status('recording')
  for (let i = 1; i <= 12; i++) f.reply.sample(observation(i * 200, { offset: i % 2 ? .0001 : 0, expression: i % 2 ? .101 : .1, jaw: i % 2 ? .1 : .9 }))
  f.time(2600); f.reply.status('transcribing')
  const summary = f.reply.take()
  assert.equal(summary.handMovement, 'little'); assert.equal(summary.facialMovement, 'little')
  assert.equal(summary.handMovementRatio, 0); assert.ok(summary.facialExpressionRange < .18)
})
test('missing hands remain unobserved and short or empty recordings return an explicit fallback', () => {
  const f = session(); f.reply.status('recording')
  for (let i = 1; i <= 8; i++) f.reply.sample(observation(i * 200, { hand: false }))
  f.time(1800); f.reply.status('transcribing')
  const summary = f.reply.take()
  assert.equal(summary.handMovement, 'unobserved'); assert.equal(summary.handMovementRatio, 0)
  f.reply.status('recording'); f.time(1850); f.reply.status('transcribing')
  assert.equal(f.reply.take().status, 'insufficient')
})
test('cancellation, errors, new recordings, and non-recording preview samples cannot leak into another reply', () => {
  const f = session()
  f.reply.sample(observation(200)); assert.equal(f.reply.take(), null)
  for (const reason of ['cancel', 'error']) {
    f.reply.status('recording'); f.reply.sample(observation(400))
    f.reply.status('idle', reason); assert.equal(f.reply.take(), null)
  }
  f.reply.status('recording'); f.reply.sample(observation(600)); f.reply.status('transcribing')
  f.reply.status('requesting'); assert.equal(f.reply.take(), null)
})
test('long detection gaps and invalid coordinates cannot manufacture movement or full-reply coverage', () => {
  const f = session(); f.reply.status('recording')
  f.reply.sample(observation(200)); f.reply.sample(observation(10000, { offset: 10 }))
  f.time(10200); f.reply.status('transcribing')
  assert.equal(f.reply.take().status, 'insufficient')
})
test('head position needs several valid frames before movement in frame can be assessed, tracked separately from hands and face expression', () => {
  const f = session(); f.reply.status('recording')
  for (let i = 1; i <= 12; i++) f.reply.sample(observation(i * 200, { headOffset: i * .03 }))
  f.time(2600); f.reply.status('transcribing')
  const moving = f.reply.take()
  assert.equal(moving.headMovement, 'observed'); assert.ok(moving.headMovementRatio > .5)

  const g = session(); g.reply.status('recording')
  for (let i = 1; i <= 12; i++) g.reply.sample(observation(i * 200, { headOffset: i % 2 ? .0001 : 0 }))
  g.time(2600); g.reply.status('transcribing')
  const still = g.reply.take()
  assert.equal(still.headMovement, 'little'); assert.equal(still.headMovementRatio, 0)

  const h = session(); h.reply.status('recording')
  for (let i = 1; i <= 8; i++) h.reply.sample(observation(i * 200, { face: false }))
  h.time(1800); h.reply.status('transcribing')
  assert.equal(h.reply.take().headMovement, 'unobserved')
})
