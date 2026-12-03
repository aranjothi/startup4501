import test from 'node:test'
import assert from 'node:assert/strict'
import { scoreAdequacy } from '../src/visual/adequacy.js'

test('unmeasured or missing replies cannot be scored', () => {
  assert.equal(scoreAdequacy(null), null)
  assert.equal(scoreAdequacy({ status: 'insufficient' }), null)
})
test('an engaged-looking reply scores above the midpoint', () => {
  const result = scoreAdequacy({ status: 'measured', faceVisiblePercent: 95, handsVisiblePercent: 70,
    handMovement: 'observed', handMovementRatio: .45, facialMovement: 'observed', facialExpressionRange: .3,
    headMovement: 'observed', headMovementRatio: .28 })
  assert.equal(result.label, 'engaged'); assert.ok(result.probability > .5)
})
test('a withdrawn-looking reply scores below the midpoint', () => {
  const result = scoreAdequacy({ status: 'measured', faceVisiblePercent: 35, handsVisiblePercent: 10,
    handMovement: 'unobserved', handMovementRatio: 0, facialMovement: 'little', facialExpressionRange: .04,
    headMovement: 'little', headMovementRatio: 0 })
  assert.equal(result.label, 'developing'); assert.ok(result.probability < .5)
})
test('frozen or erratic hand movement score lower than purposeful moderate movement, all else equal', () => {
  const base = { status: 'measured', faceVisiblePercent: 85, handsVisiblePercent: 80, handMovement: 'observed', facialMovement: 'observed', facialExpressionRange: .25, headMovement: 'observed', headMovementRatio: .28 }
  const moderate = scoreAdequacy({ ...base, handMovementRatio: .45 })
  const frozen = scoreAdequacy({ ...base, handMovementRatio: .02 })
  const erratic = scoreAdequacy({ ...base, handMovementRatio: .92 })
  assert.ok(moderate.probability > frozen.probability)
  assert.ok(moderate.probability > erratic.probability)
})
test('a stiff/frozen or swaying/restless head position scores lower than mild movement in frame, all else equal', () => {
  const base = { status: 'measured', faceVisiblePercent: 85, handsVisiblePercent: 80, handMovement: 'observed', handMovementRatio: .45, facialMovement: 'observed', facialExpressionRange: .25 }
  const mild = scoreAdequacy({ ...base, headMovement: 'observed', headMovementRatio: .28 })
  const frozen = scoreAdequacy({ ...base, headMovement: 'little', headMovementRatio: .01 })
  const swaying = scoreAdequacy({ ...base, headMovement: 'observed', headMovementRatio: .85 })
  assert.ok(mild.probability > frozen.probability)
  assert.ok(mild.probability > swaying.probability)
})
