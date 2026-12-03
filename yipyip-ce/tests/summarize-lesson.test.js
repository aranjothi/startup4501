import test from 'node:test'
import assert from 'node:assert/strict'
import { buildLessonSummary } from '../src/lessons/summarizeLesson.js'

function reply(overrides = {}) {
  return { id: crypto.randomUUID(), role: 'user', validated: true, content: 'Hello there', source: 'typed', feedback: { strength: 'Clear.', improvement: 'Ask a follow-up.' }, ...overrides }
}

test('only validated user replies count toward the lesson summary', () => {
  const summary = buildLessonSummary([
    { id: '1', role: 'assistant', content: 'Hi' },
    reply({ id: '2' }),
    { id: '3', role: 'user', validated: false, content: 'draft' },
  ])
  assert.equal(summary.totalReplies, 1)
})
test('recognized fillers are tallied only across voice replies', () => {
  const summary = buildLessonSummary([
    reply({ id: '1', source: 'voice', content: 'um so I think uh yes' }),
    reply({ id: '2', source: 'typed', content: 'um this should not count' }),
  ])
  assert.equal(summary.fillers.total, 2)
  assert.deepEqual(summary.fillers.counts, { um: 1, uh: 1 })
})
test('the recap carries a practical takeaway from the latest measured voice reply, without scores', () => {
  const measured = { version: 1, status: 'measured', handMovement: 'little', facialMovement: 'observed', bodyMovement: 'little' }
  const withTracking = buildLessonSummary([
    reply({ id: '1', source: 'voice', visualSummary: measured }),
    reply({ id: '2', source: 'voice', visualSummary: { status: 'insufficient' } }),
  ])
  assert.match(withTracking.deliveryFeedback.next[0], /gesture/)
  assert.equal(withTracking.bodyLanguage, undefined)
  assert.equal(buildLessonSummary([reply({ id: '3' })]).deliveryFeedback, null)
  assert.equal(buildLessonSummary([reply({ visualSummary: measured })]).deliveryFeedback, null, 'typed replies cannot acquire camera advice')
})
test('the last validated reply’s feedback carries forward as the lesson’s takeaway', () => {
  const summary = buildLessonSummary([
    reply({ id: '1', feedback: { strength: 'First.', improvement: 'A' } }),
    reply({ id: '2', feedback: { strength: 'Second.', improvement: 'B' } }),
  ])
  assert.equal(summary.lastFeedback.strength, 'Second.')
  assert.equal(buildLessonSummary([]).lastFeedback, null)
})
