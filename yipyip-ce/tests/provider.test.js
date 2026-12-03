import test from 'node:test'
import assert from 'node:assert/strict'
import { generateTurn, evaluateTurn, generateLessonSummary, evaluateLessonSummary, generateTaskPlan, transcribe } from '../server/provider.js'

const originalFetch = global.fetch
test.afterEach(() => {
  global.fetch = originalFetch
  for (const key of ['OPENAI_API_KEY', 'OPENAI_MODEL', 'OPENAI_REVIEW_MODEL']) delete process.env[key]
})
function mockFetch(responder) {
  const calls = []
  global.fetch = async (url, options) => { calls.push({ url, options }); return responder(url, options) }
  return calls
}
const okResponse = body => ({ ok: true, status: 200, json: async () => body })
const completed = payload => okResponse({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(payload) }] }] })

test('AI coaching and task suggestions use an encouraging tone while keeping concise, grounded feedback', async () => {
  process.env.OPENAI_API_KEY = 'test-key'
  const calls = mockFetch(async () => completed({}))
  await generateTurn({})
  await generateLessonSummary({})
  await generateTaskPlan({})
  for (const call of calls) {
    const { instructions } = JSON.parse(call.options.body)
    assert.match(instructions, /warm, upbeat, and encouraging/i)
    assert.match(instructions, /avoid empty praise/i)
  }
  assert.match(JSON.parse(calls[0].options.body).instructions, /at most 320 characters/)
  assert.match(JSON.parse(calls[0].options.body).instructions, /For longer user replies, focus on one useful point/)
  assert.match(JSON.parse(calls[1].options.body).instructions, /at most 200 characters/)
})

test('without a configured API key, every call fails fast without attempting a request', async () => {
  delete process.env.OPENAI_API_KEY
  let called = false
  global.fetch = async () => { called = true; return okResponse({}) }
  await assert.rejects(generateTurn({}), /AI_NOT_CONFIGURED/)
  assert.equal(called, false)
})
test('a network failure or a non-ok response both surface as AI_UNAVAILABLE', async () => {
  process.env.OPENAI_API_KEY = 'test-key'
  global.fetch = async () => { throw new Error('network down') }
  await assert.rejects(generateTurn({}), /AI_UNAVAILABLE/)
  global.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) })
  await assert.rejects(generateTurn({}), /AI_UNAVAILABLE/)
})
test('a model response that never completes is rejected as invalid output', async () => {
  process.env.OPENAI_API_KEY = 'test-key'
  global.fetch = async () => okResponse({ status: 'incomplete' })
  await assert.rejects(generateTurn({}), /INVALID_MODEL_OUTPUT/)
})
test('generateTurn posts to the Responses API with the configured model and parses the reply', async () => {
  process.env.OPENAI_API_KEY = 'test-key'; process.env.OPENAI_MODEL = 'gpt-test'
  const calls = mockFetch(async () => completed({ topicId: 'x', reply: 'hi', feedback: {}, engagement: {} }))
  const result = await generateTurn({ lesson: { topicId: 'x' }, messages: [] })
  assert.equal(result.reply, 'hi')
  assert.equal(calls[0].url, 'https://api.openai.com/v1/responses')
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-key')
  assert.equal(JSON.parse(calls[0].options.body).model, 'gpt-test')
})
test('correction attempts anchor coaching to the real user reply instead of a rejected assistant draft', async () => {
  process.env.OPENAI_API_KEY = 'test-key'
  const calls = mockFetch(async () => completed({ reply: 'Hello' }))
  const messages = [{ role: 'assistant', content: 'How was your week?' }, { role: 'user', content: 'I cooked pasta.', source: 'typed' }]
  await generateTurn({ messages, candidate: { reply: 'I went hiking.' }, errors: ['UNSUPPORTED_QUOTE'], assessment: { latest: 'engaged', previous: 'none' } })
  const input = JSON.parse(JSON.parse(calls[0].options.body).input)
  assert.deepEqual(input.latestUserResponse, messages[1])
  assert.equal(input.candidate, undefined)
  assert.deepEqual(input.errors, ['UNSUPPORTED_QUOTE'])
  assert.equal(input.assessment.latest, 'engaged')
  await evaluateTurn({ messages, candidate: { reply: 'I went hiking.' } })
  const reviewInput = JSON.parse(JSON.parse(calls[1].options.body).input)
  assert.deepEqual(reviewInput.latestUserResponse, messages[1])
  assert.equal(reviewInput.candidate.reply, 'I went hiking.')
})
test('evaluateTurn uses the configured reviewer or its independent low-cost default', async () => {
  process.env.OPENAI_API_KEY = 'test-key'; process.env.OPENAI_MODEL = 'gpt-main'; process.env.OPENAI_REVIEW_MODEL = 'gpt-review'
  let calls = mockFetch(async () => completed({ approved: true, errors: [], engagement: {} }))
  await evaluateTurn({})
  assert.equal(JSON.parse(calls[0].options.body).model, 'gpt-review')
  delete process.env.OPENAI_REVIEW_MODEL
  calls = mockFetch(async () => completed({ approved: true, errors: [], engagement: {} }))
  await evaluateTurn({})
  assert.equal(JSON.parse(calls[0].options.body).model, 'gpt-6-luna')
  assert.deepEqual(JSON.parse(calls[0].options.body).reasoning, { effort: 'none' })
})
test('review accepts natural on-topic exchanges and reserves rejection for substantive problems', async () => {
  process.env.OPENAI_API_KEY = 'test-key'
  const calls = mockFetch(async () => completed({ approved: true, errors: [], engagement: {} }))
  await evaluateTurn({})
  const { instructions } = JSON.parse(calls[0].options.body)
  assert.match(instructions, /Reject only substantive problems/i)
  assert.match(instructions, /Do not reject for style preferences/i)
  assert.match(instructions, /When relevance is ambiguous, prefer engaged/i)
  assert.match(instructions, /do not require the short quote to support every point/i)
})
test('generateLessonSummary uses the main model and evaluateLessonSummary uses the review model', async () => {
  process.env.OPENAI_API_KEY = 'test-key'; process.env.OPENAI_MODEL = 'gpt-main'; process.env.OPENAI_REVIEW_MODEL = 'gpt-review'
  let calls = mockFetch(async () => completed({ overview: 'o', strength: 's', improvement: 'i' }))
  const summary = await generateLessonSummary({})
  assert.equal(summary.overview, 'o')
  assert.equal(JSON.parse(calls[0].options.body).model, 'gpt-main')
  calls = mockFetch(async () => completed({ approved: true, errors: [] }))
  await evaluateLessonSummary({})
  assert.equal(JSON.parse(calls[0].options.body).model, 'gpt-review')
})
test('generateTaskPlan parses a plan from the model output', async () => {
  process.env.OPENAI_API_KEY = 'test-key'
  mockFetch(async () => completed({ title: 't', description: 'd', minutes: 10, steps: ['a'] }))
  const plan = await generateTaskPlan({ description: 'x' })
  assert.equal(plan.title, 't')
})
test('transcribe posts multipart form data and returns trimmed text, rejecting empty or overlong results', async () => {
  process.env.OPENAI_API_KEY = 'test-key'
  let calls = mockFetch(async () => okResponse({ text: '  hello there  ' }))
  assert.equal(await transcribe(new Uint8Array([1, 2, 3]), 'audio/webm'), 'hello there')
  assert.equal(calls[0].url, 'https://api.openai.com/v1/audio/transcriptions')
  assert.ok(calls[0].options.body instanceof FormData)
  mockFetch(async () => okResponse({ text: '   ' }))
  await assert.rejects(transcribe(new Uint8Array([1]), 'audio/webm'), /TRANSCRIPTION_FAILED/)
  mockFetch(async () => okResponse({ text: 'x'.repeat(4001) }))
  await assert.rejects(transcribe(new Uint8Array([1]), 'audio/webm'), /TRANSCRIPTION_FAILED/)
})
