import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act, setInputValue } from './mount.js'
import { createFakeIndexedDB } from './fakeIndexedDB.js'
import { conversationOutcome } from '../src/lessons/engagement.js'
import { getDraft } from '../src/lessons/lessonStore.js'

globalThis.indexedDB = createFakeIndexedDB()
globalThis.window.matchMedia = () => ({ matches: false })

const fakeVoice = { status: 'idle', error: '', start: () => {}, stop: () => {}, cancel: () => {} }
const fakeVisual = { status: 'tracking', error: '', handsVisible: null, previewRef: () => {}, overlayRef: () => {}, onVoiceStatus: () => {}, takeSummary: () => null, retry: () => {} }
// ChatLesson.jsx only ever gets re-bound to whichever mock was active the FIRST
// time it was imported in this process; later t.mock.module() calls for the
// same specifier don't retroactively change that binding. So the mock
// function registered below is the same every time, and tests that need to
// read what ChatLesson passed in do it through this shared, mutable holder.
const hookCapture = { onTranscript: null, framing: null }

function mockHooks(t) {
  Object.assign(fakeVisual, { verified: true, phase: 'ready', framing: { ok: true, progress: 1 }, takeFramingResult: () => ({ ok: true }), takeSummary: () => null, confirmFraming: () => true, recheckFraming: () => {} })
  Object.assign(fakeVoice, { status: 'idle', start() {}, cancel() {} })
  t.mock.module('../src/visual/VisualFramingCheck.jsx', { defaultExport: props => { hookCapture.framing = props; return React.createElement('div', { 'data-framing-mode': props.mode, role: 'dialog' }) } })
  t.mock.module('../src/lessons/useVoiceReply.js', { namedExports: { useVoiceReply: callback => { hookCapture.onTranscript = callback; return fakeVoice } } })
  t.mock.module('../src/visual/useVisualFeedback.js', { namedExports: { useVisualFeedback: () => fakeVisual } })
}
function mockFetch(responder) { globalThis.fetch = async (url, options) => responder(url, JSON.parse(options.body)) }
const turnResponse = (overrides = {}) => ({
  validation: { approved: true, attempts: 1 }, topicId: 'everyday', reply: 'What did you enjoy about it?',
  feedback: { strength: 'You shared a detail.', improvement: 'Invite a reply.', suggestion: 'Ask about their week.', evidenceQuote: 'busy' },
  engagement: { latest: 'engaged', previous: 'none' }, assessmentVersion: 2, outcome: 'continue', ...overrides,
})
const ok = body => ({ ok: true, json: async () => body })

function click(node) { act(() => node.dispatchEvent(new MouseEvent('click', { bubbles: true }))) }
async function loaded(container) {
  await act(async () => {}) // let the initial load effect settle
}

test('a fresh lesson loads its opening message and sends a typed reply that gets validated feedback', async (t) => {
  mockHooks(t)
  globalThis.chrome = { runtime: { sendMessage: async () => ({ payload: {} }) } }
  let turnCount = 0
  mockFetch((url, body) => {
    if (url.endsWith('/api/turn')) { turnCount++; return ok(turnResponse({ engagement: { latest: 'engaged', previous: body.messages.length > 2 ? 'engaged' : 'none' } })) }
    throw new Error('unexpected request: ' + url)
  })
  const { default: ChatLesson } = await import('../src/lessons/ChatLesson.jsx')
  const { container, unmount } = await mount(React.createElement(ChatLesson, {
    lessonId: 'everyday-1', coins: 5, fresh: true, tutorialActive: true, onBack: () => {}, onProgress: () => {}, onRestart: () => {}, onHome: () => {}, onCompleted: () => {},
  }))
  await loaded(container)
  assert.ok(container.querySelector('.conversation-tour-guide'))
  assert.equal(container.querySelector('.panel-body .conversation-tour-guide'), null, 'the tutorial reserves space outside the scrolling messages')
  assert.match(container.textContent, /How has your week been/)
  setInputValue(container.querySelector('#lesson-message'), 'My week was busy, but I enjoyed cooking.')
  await act(async () => container.querySelector('.lesson-composer').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  assert.equal(turnCount, 1)
  assert.match(container.textContent, /enjoyed cooking/)
  assert.match(container.textContent, /What did you enjoy about it/)
  assert.ok(container.querySelector('.reply-feedback'))
  assert.equal(container.querySelector('.visual-reply-feedback'), null, 'typed practice does not invent visual coaching')
  unmount()
})

test('completing a lesson shows the AI-reviewed summary before routing home, only on Continue', async (t) => {
  mockHooks(t)
  globalThis.chrome = { runtime: { sendMessage: async message => {
    if (message.type === 'GET_STATE') return { payload: {} }
    if (message.type === 'COMPLETE_LESSON') return { payload: { coins: 15 }, awarded: true }
    throw new Error('unexpected message: ' + message.type)
  } } }
  mockFetch((url, body) => {
    if (url.endsWith('/api/turn')) {
      const userTurns = body.messages.filter(m => m.role === 'user').length
      return ok(turnResponse({ engagement: { latest: 'engaged', previous: userTurns > 1 ? 'engaged' : 'none' } }))
    }
    if (url.endsWith('/api/lesson-summary')) return ok({ validation: { approved: true }, overview: 'You kept the exchange going well.', strength: 'You shared concrete details.', improvement: 'Ask one more open question.' })
    throw new Error('unexpected request: ' + url)
  })
  const { default: ChatLesson } = await import('../src/lessons/ChatLesson.jsx')
  let completed
  const { container, unmount } = await mount(React.createElement(ChatLesson, {
    lessonId: 'everyday-1', coins: 5, fresh: true, onBack: () => {}, onProgress: () => {}, onRestart: () => {}, onHome: () => {}, onCompleted: value => { completed = value },
  }))
  await loaded(container)
  for (const reply of ['My week was busy, but I enjoyed cooking.', 'I made a new pasta dish from scratch.', 'I would love to share the recipe sometime.']) {
    setInputValue(container.querySelector('#lesson-message'), reply)
    await act(async () => container.querySelector('.lesson-composer').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  }
  const finishButton = [...container.querySelectorAll('button')].find(button => button.textContent.includes('Complete lesson'))
  assert.ok(finishButton, 'expected a Complete lesson button once three replies are engaged')
  await act(async () => click(finishButton))
  assert.match(container.textContent, /Nice practice!/)
  assert.match(container.textContent, /You kept the exchange going well\./)
  const { listCompletions, getAttempt } = await import('../src/lessons/lessonStore.js')
  const savedCompletion = (await listCompletions()).find(item => item.summaryOverview?.overview === 'You kept the exchange going well.')
  assert.ok(savedCompletion, 'the reviewed overview must be stored for History')
  assert.equal((await getAttempt(savedCompletion.id)).summaryOverview.improvement, 'Ask one more open question.')
  assert.equal(completed, undefined, 'onCompleted should not fire until Continue is clicked')
  const continueButton = [...container.querySelectorAll('button')].find(button => button.textContent.includes('Go home'))
  click(continueButton)
  assert.equal(completed.notification.awarded, true)
  unmount()
})

test('two consecutive concerning replies pause the conversation and offer retry or home', async (t) => {
  mockHooks(t)
  globalThis.chrome = { runtime: { sendMessage: async () => ({ payload: {} }) } }
  mockFetch((url, body) => {
    if (url.endsWith('/api/turn')) {
      const engagement = { latest: 'off_topic', previous: body.messages.filter(m => m.role === 'user').length > 1 ? 'off_topic' : 'none' }
      return ok(turnResponse({ reply: 'Could you answer my last question?', engagement, outcome: conversationOutcome(engagement) }))
    }
    throw new Error('unexpected request: ' + url)
  })
  const { default: ChatLesson } = await import('../src/lessons/ChatLesson.jsx')
  let wentHome = false
  const { container, unmount } = await mount(React.createElement(ChatLesson, {
    lessonId: 'everyday-1', coins: 5, fresh: true, onBack: () => {}, onProgress: () => {}, onRestart: () => {}, onHome: () => { wentHome = true }, onCompleted: () => {},
  }))
  await loaded(container)
  for (const reply of ['asdkj random nonsense', 'more nonsense here']) {
    setInputValue(container.querySelector('#lesson-message'), reply)
    await act(async () => container.querySelector('.lesson-composer').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  }
  await act(async () => new Promise(resolve => setTimeout(resolve, 700))) // the pause dialog opens after a short delay
  assert.match(container.textContent, /Practice paused/)
  const homeButton = [...container.querySelectorAll('button')].find(button => button.textContent.includes('Go home'))
  click(homeButton)
  assert.equal(wentHome, true)
  unmount()
})

test('read-only review mode shows the saved conversation without composer or finish controls', async (t) => {
  mockHooks(t)
  const { saveAttempt } = await import('../src/lessons/lessonStore.js')
  const engaged = id => ({ id, role: 'user', content: 'A real reply', validated: true, assessmentVersion: 2, engagement: { latest: 'engaged', previous: 'none' }, outcome: 'continue', feedback: { strength: 'Good.', improvement: 'More.', suggestion: 'Try X.', evidenceQuote: 'real' } })
  const attempt = await saveAttempt({ id: 'review-attempt', lessonId: 'everyday-1', startedAt: Date.now(), messages: [
    { id: 'm1', role: 'assistant', content: 'Hey! It’s good to see you. How has your week been?' }, engaged('u1'),
    { id: 'm2', role: 'assistant', content: 'And?' }, engaged('u2'),
    { id: 'm3', role: 'assistant', content: 'More?' }, engaged('u3'),
  ] }, true)
  globalThis.chrome = { runtime: { sendMessage: async () => ({ payload: { rewardedLessonAttemptIds: [attempt.id] } }) } }
  const { default: ChatLesson } = await import('../src/lessons/ChatLesson.jsx')
  const { container, unmount } = await mount(React.createElement(ChatLesson, {
    attemptId: attempt.id, coins: 5, onBack: () => {}, onProgress: () => {}, onRestart: () => {}, onHome: () => {}, onCompleted: () => {},
  }))
  await loaded(container)
  assert.match(container.textContent, /Lesson complete!/)
  assert.equal(container.querySelector('#lesson-message'), null)
  assert.equal([...container.querySelectorAll('button')].some(button => button.textContent.includes('Collect reward')), false)
  unmount()
})

test('restarting a lesson abandons the current draft and asks to open a fresh attempt', async (t) => {
  mockHooks(t)
  globalThis.chrome = { runtime: { sendMessage: async () => ({ payload: {} }) } }
  mockFetch(() => { throw new Error('should not call the AI to just restart') })
  const { default: ChatLesson } = await import('../src/lessons/ChatLesson.jsx')
  let restarted
  const { container, unmount } = await mount(React.createElement(ChatLesson, {
    lessonId: 'everyday-1', coins: 5, fresh: true, onBack: () => {}, onProgress: () => {}, onRestart: id => { restarted = id }, onHome: () => {}, onCompleted: () => {},
  }))
  await loaded(container)
  const restartButton = [...container.querySelectorAll('button')].find(button => button.textContent.includes('Restart lesson'))
  await act(async () => click(restartButton))
  assert.equal(restarted, 'everyday-1')
  unmount()
})

test('a voice reply carries its body-language summary into the saved message', async (t) => {
  mockHooks(t)
  globalThis.chrome = { runtime: { sendMessage: async () => ({ payload: {} }) } }
  const measured = { version: 1, status: 'measured', faceVisiblePercent: 90, handsVisiblePercent: 60, handMovement: 'observed', handMovementRatio: .4, facialMovement: 'observed', facialExpressionRange: .25, headMovement: 'little', headMovementRatio: .05, bodyMovement: 'little', bodyMovementRatio: .02, bodyVisiblePercent: 95 }
  fakeVisual.takeSummary = () => measured
  mockFetch(() => ok(turnResponse({ engagement: { latest: 'engaged', previous: 'none' } })))
  const { default: ChatLesson } = await import('../src/lessons/ChatLesson.jsx')
  const { container, unmount } = await mount(React.createElement(ChatLesson, {
    lessonId: 'everyday-1', coins: 5, fresh: true, onBack: () => {}, onProgress: () => {}, onRestart: () => {}, onHome: () => {}, onCompleted: () => {},
  }))
  await loaded(container)
  click(container.querySelector('.demo-opt-in input'))
  await act(async () => hookCapture.framing.onContinue())
  await act(async () => hookCapture.onTranscript('I had a great week, thanks for asking.', true))
  assert.match(container.textContent, /Body language/)
  const feedback = container.querySelector('.reply-feedback')
  assert.match(feedback.querySelector('summary').textContent, /View feedback/)
  assert.ok(!feedback.querySelector('.visual-reply-feedback, .visual-measurements, section'), 'no separate delivery section or measurement disclosure')
  assert.equal(container.querySelector('.chat-message.user > .visual-reply-feedback'), null)
  assert.match(feedback.textContent, /gesture/i)
  assert.doesNotMatch(feedback.textContent, /Body language|Measurements|Experimental|tracked frames/i)
  const worked = feedback.querySelector('.feedback-strength')
  const next = feedback.querySelector('.feedback-next')
  const beforeNext = []
  for (let node = worked.nextElementSibling; node && node !== next; node = node.nextElementSibling) beforeNext.push(node.textContent)
  assert.match(beforeNext.join(' '), /hands moved/i)
  const nextTips = []
  for (let node = next.nextElementSibling; node?.tagName === 'P'; node = node.nextElementSibling) nextTips.push(node.textContent)
  assert.match(nextTips.join(' '), /gesture/i)
  const saved = await getDraft('everyday-1')
  fakeVisual.takeSummary = () => null
  unmount()
  const history = await mount(React.createElement(ChatLesson, { lessonId: 'everyday-1', attemptId: saved.id, coins: 5, onBack() {}, onProgress() {}, onRestart() {}, onHome() {}, onCompleted() {} }))
  await loaded(history.container)
  const savedFeedback = history.container.querySelector('.reply-feedback')
  assert.match(savedFeedback.textContent, /gesture/i)
  assert.doesNotMatch(savedFeedback.textContent, /Body language|Measurements|Experimental|tracked frames/i)
  history.unmount()
})
test('a reply the server cannot validate can be edited and resent instead of being stuck', async (t) => {
  mockHooks(t)
  globalThis.chrome = { runtime: { sendMessage: async () => ({ payload: {} }) } }
  let turnsSeen = 0, tutorialReplies = 0
  mockFetch(() => {
    turnsSeen++
    // The first candidate fails api.js's own client-side validation (missing feedback); the retried one succeeds.
    return turnsSeen === 1 ? ok({ validation: { approved: true }, topicId: 'everyday', reply: 'ok', engagement: { latest: 'engaged', previous: 'none' }, assessmentVersion: 2, outcome: 'continue' }) : ok(turnResponse({ engagement: { latest: 'engaged', previous: 'none' } }))
  })
  const { default: ChatLesson } = await import('../src/lessons/ChatLesson.jsx')
  const { container, unmount } = await mount(React.createElement(ChatLesson, {
    lessonId: 'everyday-1', coins: 5, fresh: true, onBack: () => {}, onProgress: () => {}, onRestart: () => {}, onHome: () => {}, onCompleted: () => {}, onReplySent: () => { tutorialReplies++ },
  }))
  await loaded(container)
  setInputValue(container.querySelector('#lesson-message'), 'My first attempt at a reply.')
  await act(async () => container.querySelector('.lesson-composer').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  assert.match(container.textContent, /Couldn’t check that reply/)
  assert.equal(tutorialReplies, 0, 'a failed reply must keep the tutorial on its practice step')
  const editButton = [...container.querySelectorAll('button')].find(button => button.textContent.includes('Edit message'))
  assert.ok(editButton, 'expected an Edit message action once the reply failed validation')
  click(editButton)
  assert.equal(container.querySelector('#lesson-message').value, 'My first attempt at a reply.')
  await act(async () => container.querySelector('.lesson-composer').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  assert.match(container.textContent, /What did you enjoy about it/)
  assert.equal(tutorialReplies, 1, 'the tutorial advances only after the successful reply is saved')
  unmount()
})

test('the local summary and Go home work while AI review is pending, and a late result cannot reopen it', async (t) => {
  mockHooks(t)
  let awarded = 0, resolveSummary, completed
  globalThis.chrome = { runtime: { sendMessage: async message => {
    if (message.type === 'COMPLETE_LESSON') { awarded++; return { payload: { coins: 15 }, awarded: true } }
    return { payload: {} }
  } } }
  mockFetch((url, body) => {
    if (url.endsWith('/api/lesson-summary')) return new Promise(resolve => { resolveSummary = resolve })
    const users = body.messages.filter(message => message.role === 'user').length
    return ok(turnResponse({ engagement: { latest: 'engaged', previous: users > 1 ? 'engaged' : 'none' } }))
  })
  const { default: ChatLesson } = await import('../src/lessons/ChatLesson.jsx')
  const { container, unmount } = await mount(React.createElement(ChatLesson, { lessonId: 'everyday-1', coins: 5, fresh: true, onBack() {}, onProgress() {}, onRestart() {}, onHome() {}, onCompleted: result => { completed = result } }))
  t.after(unmount)
  await loaded(container)
  for (const text of ['My week was busy.', 'I cooked pasta.', 'What about your week?']) {
    setInputValue(container.querySelector('#lesson-message'), text)
    await act(async () => container.querySelector('.lesson-composer').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  }
  await act(async () => click([...container.querySelectorAll('button')].find(button => button.textContent.includes('Complete lesson'))))
  assert.match(container.textContent, /Nice practice!/)
  assert.match(container.textContent, /You shared a detail/)
  const home = [...container.querySelectorAll('button')].find(button => button.textContent.includes('Go home'))
  assert.ok(home)
  assert.equal(home.disabled, false)
  click(home)
  assert.equal(completed.notification.awarded, true)
  await act(async () => resolveSummary(ok({ validation: { approved: true }, overview: 'Late AI result.', strength: 'A detail.', improvement: 'A next step.' })))
  assert.doesNotMatch(container.textContent, /Late AI result/)
  assert.equal(awarded, 1)
})

async function framingLesson(t) {
  mockHooks(t)
  globalThis.chrome = { runtime: { sendMessage: async () => ({ payload: {} }) } }
  const requests = []
  mockFetch((url, body) => { requests.push(body); return ok(turnResponse({ engagement: { latest: 'engaged', previous: 'none' } })) })
  const { default: ChatLesson } = await import('../src/lessons/ChatLesson.jsx')
  const props = { lessonId: 'everyday-1', coins: 5, fresh: true, onBack() {}, onProgress() {}, onRestart() {}, onHome() {}, onCompleted() {} }
  const view = await mount(React.createElement(ChatLesson, props))
  t.after(view.unmount)
  await loaded(view.container)
  const redraw = () => view.update(React.createElement(ChatLesson, props))
  return { ...view, redraw, requests }
}

test('enabling visuals gates recording behind framing and hides the preview after confirmation', async t => {
  const { container, redraw } = await framingLesson(t)
  let starts = 0
  fakeVoice.start = () => starts++
  fakeVisual.verified = false; fakeVisual.phase = 'checking'; fakeVisual.framing = { ok: false }
  click(container.querySelector('.demo-opt-in input'))
  assert.equal(container.querySelector('[data-framing-mode]').dataset.framingMode, 'setup')
  assert.ok(container.querySelector('.panel-body').hasAttribute('inert'))
  assert.equal(starts, 0)
  fakeVisual.phase = 'ready'; fakeVisual.framing = { ok: true }; fakeVisual.confirmFraming = () => { fakeVisual.verified = true; return true }
  redraw()
  await act(async () => hookCapture.framing.onContinue())
  assert.equal(container.querySelector('[data-framing-mode]'), null)
  assert.equal(container.querySelector('video'), null)
  click(container.querySelector('[aria-label="Record a voice reply"]'))
  assert.equal(starts, 1)
})
test('losing framing during speech waits for the final transcript and does not submit until a choice', async t => {
  const { container, redraw, requests } = await framingLesson(t)
  click(container.querySelector('.demo-opt-in input'))
  await act(async () => hookCapture.framing.onContinue())
  fakeVoice.status = 'recording'; redraw()
  fakeVisual.takeFramingResult = () => ({ ok: false, reason: 'your shoulders moved outside the guide' })
  fakeVisual.framing = { ok: false, reason: 'Move both shoulders inside the guide.' }; redraw()
  await act(async () => hookCapture.onTranscript('My week was busy.', false))
  assert.equal(container.querySelector('[data-framing-mode]'), null)
  assert.equal(requests.length, 0)
  fakeVoice.status = 'idle'
  await act(async () => hookCapture.onTranscript('My week was busy.', true))
  assert.equal(container.querySelector('[data-framing-mode]').dataset.framingMode, 'reply')
  assert.match(hookCapture.framing.reason, /shoulders/)
  assert.equal(requests.length, 0)
  assert.equal(container.querySelectorAll('.chat-message.user').length, 0)
  await act(async () => hookCapture.framing.onKeepReply())
  assert.equal(requests.length, 1)
  assert.equal(container.querySelectorAll('.chat-message.user').length, 1)
  assert.match(container.querySelector('.feedback-capture-note').textContent, /shoulders/)
  assert.ok(container.querySelector('.reply-feedback .feedback-capture-note'))
  assert.equal(container.querySelector('.visual-reply-feedback'), null)
  const saved = await getDraft('everyday-1')
  const sent = saved.messages.find(message => message.role === 'user')
  assert.equal(sent.visualSummary, undefined)
  assert.match(sent.visualOmission.reason, /shoulders/)
  assert.equal(requests[0].messages.at(-1).visualOmission, undefined, 'camera details stay local')
})
test('reframing and trying again discards the staged reply without saving or sending it', async t => {
  const { container, redraw, requests } = await framingLesson(t)
  let starts = 0
  fakeVoice.start = () => starts++
  click(container.querySelector('.demo-opt-in input'))
  await act(async () => hookCapture.framing.onContinue())
  fakeVisual.takeFramingResult = () => ({ ok: false, reason: 'your head moved outside the guide' })
  await act(async () => hookCapture.onTranscript('Discard this take.', true))
  assert.equal(requests.length, 0)
  fakeVisual.phase = 'ready'; fakeVisual.framing = { ok: true }; redraw()
  await act(async () => hookCapture.framing.onRetryReply())
  assert.equal(starts, 1)
  assert.equal(container.querySelector('#lesson-message').value, '')
  assert.equal(container.querySelectorAll('.chat-message.user').length, 0)
  fakeVisual.takeFramingResult = () => ({ ok: true })
  await act(async () => hookCapture.onTranscript('Keep this clear take.', true))
  assert.equal(requests.length, 1)
  assert.doesNotMatch(container.querySelector('.chat-messages').textContent, /Discard this take/)
  assert.match(container.querySelector('.chat-messages').textContent, /Keep this clear take/)
})
test('Back from a framing failure keeps the transcript as an unsent draft and stops visual capture', async t => {
  const { container, requests } = await framingLesson(t)
  click(container.querySelector('.demo-opt-in input'))
  await act(async () => hookCapture.framing.onContinue())
  fakeVisual.takeFramingResult = () => ({ ok: false, reason: 'the camera stopped receiving frames' })
  await act(async () => hookCapture.onTranscript('Keep my words as a draft.', true))
  await act(async () => hookCapture.framing.onBack())
  assert.equal(requests.length, 0)
  assert.equal(container.querySelector('#lesson-message').value, 'Keep my words as a draft.')
  assert.equal(container.querySelector('.demo-opt-in input').checked, false)
  assert.equal(container.querySelector('[data-framing-mode]'), null)
})
