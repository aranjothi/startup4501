import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import HistoryScreen from '../src/lessons/HistoryScreen.jsx'
import { localDayKey } from '../src/lessons/calendar.js'
import { mount, act } from './mount.js'
import { createFakeIndexedDB } from './fakeIndexedDB.js'
import { saveAttempt, getAttempt } from '../src/lessons/lessonStore.js'
globalThis.indexedDB = createFakeIndexedDB()
const render = props => renderToStaticMarkup(React.createElement(HistoryScreen, props))
const defaults = { coins: 10, completions: [], legacySessions: [] }

test('History offers Conversations and Work tabs while retaining the conversation calendar', () => {
  const html = render(defaults)
  assert.match(html, /aria-label="History"/)
  assert.match(html, /role="tablist"/)
  assert.match(html, /role="tab"[^>]*aria-selected="true"[^>]*>Conversations</)
  assert.match(html, /role="tab"[^>]*aria-selected="false"[^>]*>Work</)
  assert.match(html, /role="tabpanel"/)
  assert.match(html, /Practice calendar/)
})
test('the Work tab displays sessions and saved checklist details within the shared History screen', () => {
  const html = render({ ...defaults, initialSection: 'work', work: { tasks: [], active: null, history: [
    { id: 'old', title: 'Older quiet session', taskId: null, seconds: 65, coins: 1, completedAt: 1000 },
    { id: 'new', title: 'Finished desk task', taskId: 'deleted-task', seconds: 90, plannedSeconds: 600, coins: 1, xp: 1, completedAt: 2000, checklist: { steps: ['Clear desk', 'Wipe desk'], completedSteps: [0] } },
  ] } })
  assert.match(html, /role="tab"[^>]*aria-selected="true"[^>]*>Work</)
  assert.match(html, /Saved work summary/)
  assert.ok(html.indexOf('Finished desk task') < html.indexOf('Older quiet session'))
  assert.match(html, /1m 30s/)
  assert.match(html, /10m/)
  assert.match(html, /1 of 2 steps done/)
  assert.match(html, /type="checkbox"[^>]*disabled=""/)
  assert.match(html, /2 coins/)
  assert.match(html, /2 XP/)
  assert.doesNotMatch(html, /aria-label="Work history"/)
  assert.doesNotMatch(html, /Practice calendar/)
  assert.doesNotMatch(html, /Finish &amp; collect/)
})
test('empty Work history and an active timer are handled without directing Back to a timer', () => {
  const html = render({ ...defaults, initialSection: 'work', work: { tasks: [], history: [], active: { id: 'active', runningSince: 1000 } } })
  assert.match(html, /Your progress starts here/)
  assert.match(html, /Your work session is still running/)
  assert.doesNotMatch(html, /Go back to return to your timer/)
})
test('conversation open/delete actions and earlier recordings remain in the Conversations tab', () => {
  const now = Date.now()
  const html = render({ ...defaults, completions: [{ id: 'attempt', lessonId: 'everyday-1', completedAt: now, dayKey: localDayKey(now) }], legacySessions: [{ id: 'recording', scenarioId: 'small-talk', createdAt: now, duration: 60 }] })
  assert.match(html, /Open Keep the conversation going/)
  assert.match(html, /Delete Keep the conversation going/)
  assert.match(html, /Earlier recordings/)
  assert.match(html, /Summary feedback/)
})

test('History reopens stored summaries and reconstructs older summaries offline without granting rewards', async () => {
  const { saveLessonOverview } = await import('../src/lessons/lessonStore.js')
  const messages = [1, 2, 3].map(id => ({ id: String(id), role: 'user', content: 'My week went well.', source: 'typed', validated: true, assessmentVersion: 2, engagement: { latest: 'engaged' }, outcome: 'continue', feedback: { strength: 'Saved local strength.', improvement: 'Ask a follow-up.' } }))
  const first = await saveAttempt({ id: 'history-summary-reviewed', lessonId: 'everyday-1', messages }, true)
  const older = await saveAttempt({ id: 'history-summary-older', lessonId: 'everyday-1', messages }, true)
  await saveLessonOverview(first.id, { overview: 'Your saved overall recap.', strength: 'Your saved strength.', improvement: 'Your saved next step.' })
  const previousFetch = globalThis.fetch, previousChrome = globalThis.chrome
  globalThis.fetch = () => { throw new Error('History must work offline') }
  globalThis.chrome = { runtime: { sendMessage() { throw new Error('History must not grant rewards') } } }
  const { container, unmount } = await mount(React.createElement(HistoryScreen, { ...defaults, completions: [first, older] }))
  try {
    await act(async () => container.querySelectorAll('.history-summary-link')[0].click())
    assert.match(container.textContent, /Your saved overall recap/)
    assert.match(container.textContent, /Your saved strength/)
    const back = [...container.querySelectorAll('button')].find(button => button.textContent.includes('Back to history'))
    assert.ok(back)
    act(() => back.click())
    await act(async () => container.querySelectorAll('.history-summary-link')[1].click())
    assert.match(container.textContent, /Saved local strength/)
    assert.match(container.textContent, /Ask a follow-up/)
    assert.equal((await getAttempt(first.id)).completedAt, first.completedAt)
  } finally { unmount(); globalThis.fetch = previousFetch; globalThis.chrome = previousChrome }
})
