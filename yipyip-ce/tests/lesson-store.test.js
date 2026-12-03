import test from 'node:test'
import assert from 'node:assert/strict'
import { createFakeIndexedDB } from './fakeIndexedDB.js'
globalThis.indexedDB = createFakeIndexedDB()
const { getAttempt, listCompletions, getDraft, saveAttempt, saveLessonOverview, deleteAttempt } = await import('../src/lessons/lessonStore.js')
const { getLesson } = await import('../src/lessons/catalog.js')

const lesson = getLesson('everyday-1')
function engagedReply(id) {
  return { id, role: 'user', content: 'A real reply', validated: true, assessmentVersion: 2, engagement: { latest: 'engaged', previous: 'none' }, outcome: 'continue', feedback: { strength: 'Good.' } }
}

test('a new draft is saved, fetched back by ID, and found as the latest draft for its lesson', async () => {
  const draft = { id: 'draft-1', lessonId: lesson.id, startedAt: 1000, messages: [{ id: 'm1', role: 'assistant', content: lesson.opening }] }
  const saved = await saveAttempt(draft)
  assert.ok(saved.updatedAt)
  assert.equal((await getAttempt('draft-1')).id, 'draft-1')
  assert.equal((await getDraft(lesson.id)).id, 'draft-1')
  assert.equal(await getDraft('missing-lesson'), undefined)
})
test('completing an attempt requires enough engaged replies and stamps a completion day key', async () => {
  const incomplete = { id: 'draft-1', lessonId: lesson.id, startedAt: 1000, messages: [{ id: 'm1', role: 'assistant', content: lesson.opening }] }
  await assert.rejects(saveAttempt(incomplete, true), /Complete three engaged replies/)
  const ready = { id: 'draft-1', lessonId: lesson.id, startedAt: 1000, messages: [
    { id: 'm1', role: 'assistant', content: lesson.opening }, engagedReply('u1'),
    { id: 'm2', role: 'assistant', content: 'And?' }, engagedReply('u2'),
    { id: 'm3', role: 'assistant', content: 'More?' }, engagedReply('u3'),
  ] }
  const completed = await saveAttempt(ready, true)
  assert.ok(completed.completedAt)
  assert.ok(completed.dayKey)
})
test('a completed attempt cannot be silently overwritten by a later unrelated save', async () => {
  const stillTrying = { id: 'draft-1', lessonId: lesson.id, startedAt: 1000, messages: [{ id: 'm1', role: 'assistant', content: lesson.opening }] }
  const result = await saveAttempt(stillTrying)
  assert.ok(result.completedAt)
})
test('listCompletions returns only completed attempts, newest first, without their message bodies', async () => {
  const second = { id: 'draft-2', lessonId: lesson.id, startedAt: 2000, messages: [
    { id: 'm1', role: 'assistant', content: lesson.opening }, engagedReply('u1'),
    { id: 'm2', role: 'assistant', content: 'And?' }, engagedReply('u2'),
    { id: 'm3', role: 'assistant', content: 'More?' }, engagedReply('u3'),
  ] }
  // saveAttempt stamps completedAt from the real clock; force it strictly later than draft-1's.
  await new Promise(resolve => setTimeout(resolve, 2))
  await saveAttempt(second, true)
  const completions = await listCompletions()
  assert.deepEqual(completions.map(item => item.id), ['draft-2', 'draft-1'])
  assert.ok(completions.every(item => !('messages' in item)))
})

test('saving a reviewed summary preserves the completed conversation and cannot resurrect deleted history', async () => {
  const original = await getAttempt('draft-1')
  const overview = { overview: 'You kept the conversation going.', strength: 'You shared a detail.', improvement: 'Ask a follow-up.' }
  assert.equal(await saveLessonOverview(original.id, overview), true)
  const updated = await getAttempt(original.id)
  assert.deepEqual(updated.summaryOverview, overview)
  assert.equal(updated.completedAt, original.completedAt)
  assert.deepEqual(updated.messages, original.messages)
  await assert.rejects(saveLessonOverview(original.id, { overview: 'Incomplete' }), /could not be saved/)
  await saveAttempt({ id: 'summary-draft', lessonId: lesson.id, messages: [] })
  assert.equal(await saveLessonOverview('summary-draft', overview), false)
  await deleteAttempt('summary-draft')
  assert.equal(await saveLessonOverview('summary-draft', overview), false)
  assert.equal(await getAttempt('summary-draft'), undefined)
  await saveAttempt({ ...original, id: 'deleted-completed-summary', completedAt: undefined }, true)
  await deleteAttempt('deleted-completed-summary')
  assert.equal(await saveLessonOverview('deleted-completed-summary', overview), false)
  assert.equal(await getAttempt('deleted-completed-summary'), undefined)
})
