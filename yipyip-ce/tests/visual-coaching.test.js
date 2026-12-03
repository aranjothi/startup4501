import test from 'node:test'
import assert from 'node:assert/strict'
import { buildVisualCoaching, buildDeliveryFeedback } from '../src/visual/coaching.js'

const measured = { version: 1, status: 'measured', handMovement: 'observed', handMovementRatio: .3, bodyMovement: 'little', bodyMovementRatio: .03, facialMovement: 'observed', facialExpressionRange: .4 }
test('integrated feedback prioritizes useful actions over a list of tracking observations', () => {
  const feedback = buildDeliveryFeedback({ ...measured, handMovement: 'unobserved', facialMovement: 'little' })
  assert.ok(feedback.next.length >= 1 && feedback.next.length <= 2)
  assert.match(feedback.next[0], /hands.*view.*gesture/i)
  assert.doesNotMatch(feedback.next.join(' '), /no hand movement|bad|poor|weren’t visible/i)
  assert.doesNotMatch(JSON.stringify(feedback), /percent|adequacy|engaged|developing/i)
  const still = buildDeliveryFeedback({ ...measured, handMovement: 'little' })
  assert.match(still.next[0], /gesture/i)
  assert.doesNotMatch(still.strength.join(' '), /hands moved/i)
  assert.deepEqual(buildDeliveryFeedback(null), { strength: [], next: [], note: null })
})
test('measured movement produces short observations and actionable practice tips for hands, body and face', () => {
  const tips = buildVisualCoaching(measured)
  assert.deepEqual(tips.map(item => item.label), ['Hands', 'Upper body', 'Face'])
  assert.match(tips[0].observation, /hands moved/i)
  assert.match(tips[1].observation, /steady/i)
  assert.match(tips[2].observation, /expression.*varied/i)
  for (const item of tips) {
    assert.ok(item.tip.length > 10 && item.tip.length <= 130)
    assert.ok(item.observation.length <= 110)
    assert.doesNotMatch(item.observation, /confident|nervous|anxious|bored|engaged|poor|wrong|uninterested/i)
  }
})
test('frequent hand/body movement gets different suggestions than a mostly still reply', () => {
  const busy = buildVisualCoaching({ ...measured, handMovementRatio: .9, bodyMovement: 'observed', bodyMovementRatio: .85 })
  const still = buildVisualCoaching({ ...measured, handMovement: 'little', handMovementRatio: 0, facialMovement: 'little' })
  assert.notEqual(busy[0].tip, still[0].tip)
  assert.match(busy[1].observation, /often/i)
  assert.notEqual(busy[1].tip, still[1].tip)
  assert.match(still[2].observation, /little/i)
})
test('unseen hands and legacy missing body measurements are unknown, not a negative judgment', () => {
  const old = { ...measured, handMovement: 'unobserved' }; delete old.bodyMovement
  const tips = buildVisualCoaching(old)
  assert.match(tips[0].observation, /not visible|weren’t visible/i)
  assert.match(tips[1].observation, /not enough|wasn’t enough/i)
  assert.doesNotMatch(tips[1].observation, /steady|shifted/)
  assert.match(tips[0].tip, /view|visible/i)
})
test('disabled, skipped and insufficient capture do not manufacture qualitative assessments', () => {
  for (const summary of [null, undefined, { version: 1, status: 'insufficient' }, { version: 2, status: 'measured' }]) assert.deepEqual(buildVisualCoaching(summary), [])
})
