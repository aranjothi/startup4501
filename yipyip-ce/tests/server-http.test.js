import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from '../server/index.js'
import { getLesson } from '../src/lessons/catalog.js'

test('failed reply validation logs codes without user text or rejected AI drafts', async () => {
  const lesson = getLesson('everyday-1')
  const diagnostics = []
  const { server } = createServer({ allowedOrigins: [], generate: async () => ({}), onValidationFailure: detail => diagnostics.push(detail) })
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/turn`, {
      method: 'POST', headers: { Origin: 'http://localhost:4173', 'Content-Type': 'application/json' },
      body: JSON.stringify({ lessonId: lesson.id, messages: [{ role: 'assistant', content: lesson.opening }, { role: 'user', content: 'Private words about cooking.' }] }),
    })
    assert.equal(response.status, 503)
    assert.equal(diagnostics.length, 1)
    assert.ok(diagnostics[0].codes.includes('INVALID_REPLY'))
    assert.equal(JSON.stringify(diagnostics).includes('Private words'), false)
    assert.equal((await response.json()).error, 'Your message is saved. Let’s try getting that reply again.')
  } finally { await new Promise(resolve => server.close(resolve)) }
})

test('local web preview origins are accepted by default while other ports remain blocked', async () => {
  const { server } = createServer({ allowedOrigins: [] })
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/turn`
    for (const origin of ['http://localhost:4173', 'http://127.0.0.1:4173']) {
      const response = await fetch(url, { method: 'OPTIONS', headers: { Origin: origin } })
      assert.equal(response.status, 204)
      assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin)
    }
    assert.equal((await fetch(url, { method: 'OPTIONS', headers: { Origin: 'http://localhost:4174' } })).status, 403)
  } finally { await new Promise(resolve => server.close(resolve)) }
})

test('shared server accepts lessons and voice without a connection code and rejects unsafe origins', async () => {
  const lesson = getLesson('everyday-1')
  const { server } = createServer({ allowedOrigins: [], generate: async ({ messages }) => ({ topicId: lesson.topicId, engagement: { latest: 'engaged', previous: 'none' }, reply: 'What did you enjoy about it?', feedback: { strength: 'You shared a detail.', improvement: 'Invite a reply.', suggestion: 'Ask about their week.', evidenceQuote: messages.at(-1).content } }), evaluate: async ({ candidate }) => ({ approved: true, errors: [], engagement: candidate.engagement }), transcription: async () => 'A spoken reply.' })
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  try {
    const base = `http://127.0.0.1:${server.address().port}`
    const headers = { Origin: `chrome-extension://${'a'.repeat(32)}`, 'Content-Type': 'application/json' }
    const body = JSON.stringify({ lessonId: lesson.id, messages: [{ role: 'assistant', content: lesson.opening }, { role: 'user', content: 'I enjoyed cooking.' }] })
    const good = await fetch(`${base}/api/turn`, { method: 'POST', headers, body })
    assert.equal(good.status, 200)
    assert.equal((await good.json()).validation.approved, true)
    assert.equal((await fetch(`${base}/api/turn`, { method: 'POST', headers: { ...headers, Origin: 'https://unrelated.example' }, body })).status, 403)
    assert.equal((await fetch(`${base}/api/turn`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })).status, 403)
    const preflight = await fetch(`${base}/api/turn`, { method: 'OPTIONS', headers })
    assert.equal(preflight.status, 204)
    assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), headers.Origin)
    const audio = await fetch(`${base}/api/transcribe`, { method: 'POST', headers: { ...headers, 'Content-Type': 'audio/webm' }, body: new Uint8Array(200) })
    assert.equal((await audio.json()).text, 'A spoken reply.')
  } finally { await new Promise(resolve => server.close(resolve)) }
})

test('lesson summary endpoint validates the completed transcript and runs the independent review before returning', async () => {
  const lesson = getLesson('everyday-1')
  const { server } = createServer({ allowedOrigins: [], summarize: async () => ({ overview: 'A short, grounded recap.', strength: 'Shared a specific detail.', improvement: 'Ask a follow-up question next time.' }), reviewSummary: async () => ({ approved: true, errors: [] }) })
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  try {
    const base = `http://127.0.0.1:${server.address().port}`
    const headers = { Origin: `chrome-extension://${'a'.repeat(32)}`, 'Content-Type': 'application/json' }
    const messages = [{ role: 'assistant', content: lesson.opening }, { role: 'user', content: 'I enjoyed cooking.' }, { role: 'assistant', content: 'What did you cook?' }]
    const response = await fetch(`${base}/api/lesson-summary`, { method: 'POST', headers, body: JSON.stringify({ lessonId: lesson.id, messages }) })
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.validation.approved, true)
    assert.equal(body.overview, 'A short, grounded recap.')
  } finally { await new Promise(resolve => server.close(resolve)) }
})

test('an unknown path is reported as not found rather than falling through silently', async () => {
  const { server } = createServer({ allowedOrigins: [] })
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  try {
    const base = `http://127.0.0.1:${server.address().port}`
    const headers = { Origin: `chrome-extension://${'a'.repeat(32)}`, 'Content-Type': 'application/json' }
    const response = await fetch(`${base}/api/does-not-exist`, { method: 'POST', headers, body: '{}' })
    assert.equal(response.status, 404)
    assert.equal((await response.json()).error, 'Not found.')
  } finally { await new Promise(resolve => server.close(resolve)) }
})

test('configured shared server only accepts listed extension origins', async () => {
  const allowed = `chrome-extension://${'a'.repeat(32)}`
  const { server } = createServer({ allowedOrigins: [allowed], transcription: async () => 'A spoken reply.' })
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/transcribe`
    const headers = { Origin: allowed, 'Content-Type': 'audio/webm' }
    assert.equal((await fetch(url, { method: 'POST', headers, body: new Uint8Array(200) })).status, 200)
    for (const origin of [`chrome-extension://${'b'.repeat(32)}`, 'http://127.0.0.1:4173']) {
      assert.equal((await fetch(url, { method: 'POST', headers: { ...headers, Origin: origin }, body: new Uint8Array(200) })).status, 403)
    }
  } finally { await new Promise(resolve => server.close(resolve)) }
})

test('task planner validates descriptions and suggestions before returning an editable plan', async () => {
  let calls = 0
  const plan = { title: 'Clear my desk', description: 'Make room to work', minutes: 15, steps: ['Remove rubbish', 'Put supplies away'] }
  const { server } = createServer({ planTask: async () => { calls++; return calls === 1 ? plan : { ...plan, minutes: -1 } } })
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/task-plan`
    const post = description => fetch(url, { method: 'POST', headers: { Origin: 'http://127.0.0.1:4173', 'Content-Type': 'application/json' }, body: JSON.stringify({ description }) })
    assert.equal((await post('')).status, 400)
    assert.equal(calls, 0)
    const good = await post('I need to clean my desk')
    assert.equal(good.status, 200)
    assert.deepEqual(await good.json(), plan)
    assert.equal((await post('Clean my room')).status, 503)
  } finally { await new Promise(resolve => server.close(resolve)) }
})
