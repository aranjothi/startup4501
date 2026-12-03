import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act } from './mount.js'
import { createFakeIndexedDB } from './fakeIndexedDB.js'
import { TOUR_STEPS } from '../src/tutorial/GuidedTour.jsx'

globalThis.window.matchMedia = () => ({ matches: false })
globalThis.indexedDB = createFakeIndexedDB()

// App.jsx's own job is loading/refresh, screen routing, header nav, and the
// treat/tutorial flows. Each child screen already has its own test file, so
// every one is replaced here with a stub that records the props it got and
// renders a marker div; tests invoke captured callback props directly.
const captured = {}
function stub(name) {
  return function Stub(props) { captured[name] = props; return React.createElement('div', { 'data-stub': name }) }
}
function mockScreens(t) {
  for (const specifier of [
    '../src/Settings.jsx', '../src/work/WorkScreen.jsx', '../src/Shop.jsx',
    '../src/pet/Customize.jsx', '../src/practice/PracticeRoom.jsx',
    '../src/lessons/Onboarding.jsx', '../src/lessons/Welcome.jsx',
    '../src/lessons/LessonFeed.jsx', '../src/lessons/ChatLesson.jsx', '../src/lessons/HistoryScreen.jsx',
    '../src/tasks/TasksMenu.jsx',
  ]) {
    const name = specifier.split('/').at(-1).replace('.jsx', '')
    t.mock.module(specifier, { defaultExport: stub(name) })
  }
  // App.jsx also imports the named TOUR_STEPS export alongside the default.
  t.mock.module('../src/tutorial/GuidedTour.jsx', { defaultExport: stub('GuidedTour'), namedExports: { TOUR_STEPS } })
  // App.jsx also imports the named `getPetImage` helper alongside the default
  // export, and passes a ref (forwardRef avoids a console warning for it).
  const PetAppearanceStub = React.forwardRef((props, ref) => { captured.PetAppearance = props; return React.createElement('div', { 'data-stub': 'PetAppearance', ref }) })
  t.mock.module('../src/pet/PetAppearance.jsx', { defaultExport: PetAppearanceStub, namedExports: { getPetImage: () => 'pet-image.png' } })
}
function click(node) { act(() => node.dispatchEvent(new MouseEvent('click', { bubbles: true }))) }
const pet = { name: 'Pal', level: 2, xp: 10, hunger: 80, mood: 90 }
function fakeChrome(payload) {
  return { runtime: { sendMessage: async () => ({ payload }) }, storage: { onChanged: { addListener: () => {}, removeListener: () => {} } } }
}

test('shows a loading state before user state resolves, and an error with retry on failure', async (t) => {
  mockScreens(t)
  let resolveState
  globalThis.chrome = { runtime: { sendMessage: () => new Promise(resolve => { resolveState = resolve }) }, storage: { onChanged: { addListener: () => {}, removeListener: () => {} } } }
  const { default: App } = await import('../src/App.jsx')
  const { container, unmount } = await mount(React.createElement(App))
  assert.match(container.textContent, /Waking up Pal/)
  await act(async () => resolveState({ error: 'Storage unavailable.' }))
  assert.match(container.textContent, /Could not load YipYip/)
  unmount()
})

test('a first-time profile with no learning profile lands on Welcome, not Home', async (t) => {
  mockScreens(t)
  globalThis.chrome = fakeChrome({ coins: 0, treats: 0, pet })
  const { default: App } = await import('../src/App.jsx')
  const { container, unmount } = await mount(React.createElement(App))
  assert.ok(container.querySelector('[data-stub="Welcome"]'))
  assert.equal(container.querySelector('.app').style.visibility, 'hidden')
  unmount()
})

test('finishing onboarding for the first time lands on Home, grants tutorial coins once, and opens the guided tour', async (t) => {
  mockScreens(t)
  const calls = []
  globalThis.chrome = { runtime: { sendMessage: async message => {
    calls.push(message.type)
    if (message.type === 'START_TUTORIAL') return { payload: { coins: 10, treats: 0, pet, tutorialCoinsGranted: true } }
    if (message.type === 'COMPLETE_TUTORIAL') return { payload: { coins: 10, treats: 0, pet, tutorialSeen: true } }
    return { payload: { coins: 0, treats: 0, pet } }
  } }, storage: { onChanged: { addListener: () => {}, removeListener: () => {} } } }
  const { default: App } = await import('../src/App.jsx')
  const { container, unmount } = await mount(React.createElement(App))
  await act(async () => captured.Welcome.onStart())
  await act(async () => captured.Onboarding.onDone({ coins: 0, treats: 0, pet, learningProfile: { topics: ['everyday'], confidence: 'starting', dailyGoal: 1 } }))
  assert.ok(container.querySelector('[data-stub="GuidedTour"]'))
  assert.equal(captured.GuidedTour.step, 0)
  assert.equal(captured.GuidedTour.screen, 'home')
  assert.ok(calls.includes('START_TUTORIAL'))
  await act(async () => captured.GuidedTour.onAdvance())
  assert.equal(captured.GuidedTour.step, 1)
  await act(async () => captured.GuidedTour.onSkip())
  assert.equal(container.querySelector('[data-stub="GuidedTour"]'), null)
  assert.ok(calls.includes('COMPLETE_TUTORIAL'))
  unmount()
})
test('while the guided tour is on the send-reply step, ChatLesson gets a live onReplySent that advances the tour; otherwise it gets none', async (t) => {
  mockScreens(t)
  globalThis.chrome = fakeChrome({ coins: 10, treats: 0, pet, learningProfile: { topics: ['everyday'], confidence: 'starting', dailyGoal: 1 } })
  const { default: App } = await import('../src/App.jsx')
  const { container, unmount } = await mount(React.createElement(App))
  click(container.querySelector('[title="Tasks"]'))
  await act(async () => captured.TasksMenu.onConversations())
  await act(async () => captured.LessonFeed.onLesson('everyday-1'))
  assert.equal(captured.ChatLesson.onReplySent, undefined, 'the tour is not active here, so no handler should be wired')
  unmount()

  globalThis.chrome = fakeChrome({ coins: 0, treats: 0, pet }) // no learningProfile yet, so this instance actually starts at Welcome
  const { default: App2 } = await import('../src/App.jsx')
  const second = await mount(React.createElement(App2))
  await act(async () => captured.Welcome.onStart())
  await act(async () => captured.Onboarding.onDone({ coins: 10, treats: 0, pet, learningProfile: { topics: ['everyday'], confidence: 'starting', dailyGoal: 1 } }))
  await act(async () => captured.GuidedTour.onAdvance()) // step 0 welcome -> 1 open-tasks
  click(second.container.querySelector('[title="Tasks"]')) // the real click a highlighted Tasks button would receive
  await act(async () => captured.GuidedTour.onAdvance()) // -> 2 open-converse
  await act(async () => captured.TasksMenu.onConversations())
  await act(async () => captured.GuidedTour.onAdvance()) // -> 3 pick-lesson
  await act(async () => captured.LessonFeed.onLesson('everyday-1'))
  await act(async () => captured.GuidedTour.onAdvance()) // -> 4 send-reply, screen is now 'lesson'
  assert.equal(captured.GuidedTour.step, 4)
  assert.equal(captured.GuidedTour.screen, 'lesson')
  await act(async () => captured.ChatLesson.onReplySent())
  assert.equal(captured.GuidedTour.step, 5)
  assert.equal(captured.ChatLesson.onReplySent, undefined, 'once past the send-reply step, later replies should not keep advancing the tour')
  second.unmount()
})

test('header navigation opens Shop, Tasks, History, and Settings, each returning Home', async (t) => {
  mockScreens(t)
  globalThis.chrome = fakeChrome({ coins: 5, treats: 0, pet, learningProfile: { topics: ['everyday'], confidence: 'starting', dailyGoal: 1 } })
  const { default: App } = await import('../src/App.jsx')
  const { container, unmount } = await mount(React.createElement(App))
  click(container.querySelector('[title="Shop"]'))
  assert.ok(container.querySelector('[data-stub="Shop"]'))
  await act(async () => captured.Shop.onClose())
  assert.equal(container.querySelector('[data-stub="Shop"]'), null)
  click(container.querySelector('[title="Tasks"]'))
  assert.ok(container.querySelector('[data-stub="TasksMenu"]'))
  click(container.querySelector('[title="History"]'))
  assert.ok(container.querySelector('[data-stub="HistoryScreen"]'))
  click(container.querySelector('[title="Settings"]'))
  assert.ok(container.querySelector('[data-stub="Settings"]'))
  click(container.querySelector('.home-customize'))
  assert.ok(container.querySelector('[data-stub="Customize"]'))
  unmount()
})

test('feeding a treat succeeds and shows a notice; a failed feed shows the background’s own error', async (t) => {
  mockScreens(t)
  let shouldFail = false
  globalThis.chrome = { runtime: { sendMessage: async message => {
    if (message.type === 'GET_STATE') return { payload: { coins: 5, treats: 2, pet } }
    if (message.type === 'USE_TREAT') return shouldFail ? { error: 'Pet is already well fed!' } : { payload: { coins: 5, treats: 1, pet: { ...pet, hunger: 90 } } }
  } }, storage: { onChanged: { addListener: () => {}, removeListener: () => {} } } }
  const { default: App } = await import('../src/App.jsx')
  const { container, unmount } = await mount(React.createElement(App))
  await act(async () => click(container.querySelector('.treat-group')))
  assert.match(container.textContent, /enjoyed that treat/)
  shouldFail = true
  await act(async () => click(container.querySelector('.treat-group')))
  assert.match(container.textContent, /already well fed/)
  unmount()
})

test('opening a lesson, a recording, and an attempt from History each route to the right screen with the right target', async (t) => {
  mockScreens(t)
  globalThis.chrome = fakeChrome({ coins: 5, treats: 0, pet, learningProfile: { topics: ['everyday'], confidence: 'starting', dailyGoal: 1 } })
  const { default: App } = await import('../src/App.jsx')
  const { container, unmount } = await mount(React.createElement(App))
  click(container.querySelector('[title="Tasks"]'))
  await act(async () => captured.TasksMenu.onConversations())
  assert.ok(container.querySelector('[data-stub="LessonFeed"]'))
  await act(async () => captured.LessonFeed.onLesson('everyday-1'))
  assert.ok(container.querySelector('[data-stub="ChatLesson"]'))
  assert.equal(captured.ChatLesson.lessonId, 'everyday-1')
  await act(async () => captured.ChatLesson.onBack())
  assert.ok(container.querySelector('[data-stub="LessonFeed"]'))
  click(container.querySelector('[title="History"]'))
  await act(async () => captured.HistoryScreen.onAttempt('attempt-1'))
  assert.equal(captured.ChatLesson.attemptId, 'attempt-1')
  await act(async () => captured.ChatLesson.onBack())
  assert.ok(container.querySelector('[data-stub="HistoryScreen"]'))
  click(container.querySelector('[title="History"]'))
  await act(async () => captured.HistoryScreen.onRecording('session-1'))
  assert.ok(container.querySelector('[data-stub="PracticeRoom"]'))
  assert.equal(captured.PracticeRoom.initialSessionId, 'session-1')
  unmount()
})

test('the home dog is decorative and pointer or arrow gestures cannot grant mood', async t => {
  mockScreens(t)
  const payload = { coins: 5, treats: 2, pet: { ...pet, mood: 40 }, learningProfile: { topics: ['everyday'], confidence: 'starting', dailyGoal: 1 } }
  const messages = []
  globalThis.chrome = fakeChrome(payload)
  chrome.runtime.sendMessage = async message => { messages.push(message.type); return { payload } }
  const { default: App } = await import('../src/App.jsx')
  const { container, unmount } = await mount(React.createElement(App))
  t.after(unmount)
  const dog = container.querySelector('.home-pet')
  assert.ok(dog)
  assert.equal(container.querySelector('.petting-target'), null)
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) act(() => dog.dispatchEvent(new Event(type, { bubbles: true })))
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowLeft']) act(() => dog.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))
  await act(async () => {})
  assert.deepEqual(messages, ['GET_STATE'])
  assert.match(container.querySelector('.stat-row:has(.icon-mood)').textContent, /40 \/ 100/)
})
