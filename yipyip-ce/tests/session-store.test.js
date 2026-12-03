import test from 'node:test'
import assert from 'node:assert/strict'
import { createFakeIndexedDB } from './fakeIndexedDB.js'
globalThis.indexedDB = createFakeIndexedDB()
const { listSessions, getSession, deleteSession, saveSession } = await import('../src/practice/sessionStore.js')

test('a saved session and its recording blob can be listed and fetched back out, then deleted', async () => {
  await saveSession({ id: 'a', scenarioId: 'small-talk', createdAt: 1000, duration: 30, blob: 'blob-a' })
  await saveSession({ id: 'b', scenarioId: 'small-talk', createdAt: 2000, duration: 45, blob: 'blob-b' })
  const sessions = await listSessions()
  assert.deepEqual(sessions.map(session => session.id), ['b', 'a'])
  const loaded = await getSession('a')
  assert.equal(loaded.blob, 'blob-a')
  assert.equal(loaded.duration, 30)
  await deleteSession('a')
  assert.equal(await getSession('a'), undefined)
})
test('only the most recent 20 sessions are retained after a save prunes the rest', async () => {
  await deleteSession('b') // clean slate: isolate this test from the previous one's leftover session
  for (let i = 0; i < 25; i++) await saveSession({ id: `s${i}`, scenarioId: 'small-talk', createdAt: i, duration: 10, blob: `blob-${i}` })
  const sessions = await listSessions()
  assert.equal(sessions.length, 20)
  assert.equal(sessions[0].id, 's24')
  assert.equal(await getSession('s0'), undefined)
})
