import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act } from './mount.js'
import GuidedTour, { TOUR_STEPS } from '../src/tutorial/GuidedTour.jsx'

function click(node) { act(() => node.dispatchEvent(new MouseEvent('click', { bubbles: true }))) }
async function flush() { await act(async () => new Promise(resolve => requestAnimationFrame(resolve))) }

test('the tutorial cutout stays aligned when the phone is scaled down on mobile', async () => {
  const stage = document.body.appendChild(document.createElement('div'))
  stage.className = 'phone-screen'
  Object.defineProperties(stage, { offsetWidth: { value: 330 }, offsetHeight: { value: 650 } })
  stage.getBoundingClientRect = () => ({ top: 20, left: 10, width: 165, height: 325 })
  const target = stage.appendChild(document.createElement('button'))
  target.className = 'scaled-target'
  target.getBoundingClientRect = () => ({ top: 70, left: 30, width: 35, height: 15 })
  const steps = [{ kind: 'click', screen: 'home', selector: '.scaled-target', title: 'Tap here', body: 'Try it.' }]
  const { container, unmount } = await mount(React.createElement(GuidedTour, { step: 0, screen: 'home', steps, onAdvance() {}, onSkip() {} }), { parent: stage })
  try {
    await flush()
    const ring = container.querySelector('.tour-ring')
    assert.equal(ring.style.top, '96px')
    assert.equal(ring.style.left, '36px')
    assert.equal(ring.style.width, '78px')
    assert.equal(ring.style.height, '38px')
  } finally { unmount(); stage.remove() }
})

test('an info step shows a plain card with Next, and Skip is always available except on the last step', async () => {
  const steps = [{ id: 'a', kind: 'info', title: 'Hello', body: 'Welcome aboard.' }, { id: 'b', kind: 'info', title: 'Bye', body: 'All done.' }]
  let advanced = false, skipped = false
  const { container, update, unmount } = await mount(React.createElement(GuidedTour, { step: 0, screen: 'home', steps, onAdvance: () => { advanced = true }, onSkip: () => { skipped = true } }))
  assert.match(container.textContent, /Hello/)
  assert.match(container.textContent, /Welcome aboard\./)
  click([...container.querySelectorAll('button')].find(b => b.textContent === 'Next'))
  assert.equal(advanced, true)
  assert.ok([...container.querySelectorAll('button')].some(b => b.textContent.includes('Skip tutorial')))
  update(React.createElement(GuidedTour, { step: 1, screen: 'home', steps, onAdvance: () => {}, onSkip: () => { skipped = true } }))
  assert.match(container.textContent, /Bye/)
  assert.doesNotMatch(container.textContent, /Skip tutorial/)
  click([...container.querySelectorAll('button')].find(b => b.textContent === 'Finish'))
  assert.equal(skipped, true)
  unmount()
})

test('a click step highlights the real matching element on the right screen and advances only once it is actually clicked', async () => {
  const steps = [{ id: 'tap', kind: 'click', screen: 'home', selector: '.target', title: 'Tap here', body: 'Go on.' }]
  const stage = document.body.appendChild(document.createElement('div'))
  stage.className = 'phone-screen'
  stage.style.position = 'relative'
  const target = stage.appendChild(document.createElement('button'))
  target.className = 'target'
  const other = stage.appendChild(document.createElement('button'))
  other.className = 'other'
  let advances = 0
  const { container, unmount } = await mount(React.createElement(GuidedTour, { step: 0, screen: 'home', steps, onAdvance: () => { advances++ }, onSkip: () => {} }), { parent: stage })
  await flush()
  assert.match(container.textContent, /Tap here/)
  assert.ok(stage.querySelector('.tour-ring'))
  click(other)
  assert.equal(advances, 0, 'clicking something outside the highlighted target must not advance the tour')
  click(target)
  assert.equal(advances, 1)
  unmount()
  stage.remove()
})

test('a step is hidden entirely while its screen is not the current one', async () => {
  const steps = [{ id: 'tap', kind: 'click', screen: 'shop', selector: '.target', title: 'Tap here', body: 'Go on.' }]
  const { container, unmount } = await mount(React.createElement(GuidedTour, { step: 0, screen: 'home', steps, onAdvance: () => {}, onSkip: () => {} }))
  await flush()
  assert.equal(container.textContent, '')
  assert.equal(container.querySelector('.tour-ring'), null)
  unmount()
})

test('an external-kind step highlights its target but never advances on its own from a click', async () => {
  const steps = [{ id: 'reply', kind: 'external', screen: 'lesson', selector: '.composer', title: 'Say something', body: 'Send a reply.' }]
  const stage = document.body.appendChild(document.createElement('div'))
  stage.className = 'phone-screen'
  const composer = stage.appendChild(document.createElement('div'))
  composer.className = 'composer'
  let advances = 0
  const { container, unmount } = await mount(React.createElement(GuidedTour, { step: 0, screen: 'lesson', steps, onAdvance: () => { advances++ }, onSkip: () => {} }), { parent: stage })
  await flush()
  assert.match(container.textContent, /Say something/)
  click(composer)
  assert.equal(advances, 0)
  unmount()
  stage.remove()
})

test('the real step list opens on the welcome screen and moves through every recognizable target before ending on an info card', () => {
  assert.equal(TOUR_STEPS[0].kind, 'info')
  assert.equal(TOUR_STEPS.at(-1).kind, 'info')
  assert.ok(TOUR_STEPS.some(step => step.id === 'send-reply' && step.kind === 'external'))
  assert.ok(TOUR_STEPS.every(step => step.kind === 'info' || typeof step.selector === 'string'))
})

test('the dog guides every step, including the welcome card', async () => {
  const { container, unmount } = await mount(React.createElement(GuidedTour, { step: 0, screen: 'home', onAdvance() {}, onSkip() {} }))
  assert.equal(container.querySelector('.tour-dog')?.getAttribute('alt'), 'Your YipYip pal')
  assert.match(container.textContent, /1 of 13/)
  assert.doesNotMatch(container.textContent, /YipYip guide/i)
  assert.match(container.textContent, /I’ll show you around/)
  unmount()
})

test('lesson guidance occupies its own slot, leaving messages and the composer unobstructed', async () => {
  const stage = document.body.appendChild(document.createElement('div'))
  stage.className = 'phone-screen'
  stage.innerHTML = '<div class="conversation-tour-guide"></div><div class="chat-messages">How was your week?</div><form class="lesson-composer"><textarea></textarea></form>'
  const steps = [TOUR_STEPS.find(step => step.id === 'send-reply')]
  const { container, unmount } = await mount(React.createElement(GuidedTour, { step: 0, screen: 'lesson', steps, onAdvance() {}, onSkip() {} }), { parent: stage })
  await flush()
  assert.ok(stage.querySelector('.conversation-tour-guide .tour-dog'))
  assert.match(stage.querySelector('.conversation-tour-guide').textContent, /Read the message, then send your reply/)
  assert.equal(container.querySelector('.tour-callout'), null, 'no floating card over the conversation')
  assert.equal(container.querySelector('.tour-dim'), null, 'no click-blocking dimmers over messages or composer')
  assert.ok(container.querySelector('.tour-lesson-tint'))
  assert.ok(stage.querySelector('.conversation-tour-guide button'), 'Skip stays available in the guide')
  unmount()
  stage.remove()
})

test('a guide near the bottom of the screen is placed above its target', async () => {
  const stage = document.body.appendChild(document.createElement('div'))
  stage.className = 'phone-screen'
  stage.getBoundingClientRect = () => ({ top: 0, left: 0, width: 330, height: 650 })
  const target = stage.appendChild(document.createElement('button'))
  target.className = 'target'
  target.getBoundingClientRect = () => ({ top: 565, left: 220, width: 70, height: 45 })
  const steps = [{ id: 'tap', kind: 'click', screen: 'home', selector: '.target', title: 'Tap here', body: 'Go on.' }]
  const { container, unmount } = await mount(React.createElement(GuidedTour, { step: 0, screen: 'home', steps, onAdvance() {}, onSkip() {} }), { parent: stage })
  await flush()
  const guide = container.querySelector('.tour-callout')
  assert.ok(parseFloat(guide.style.top) < 565)
  assert.ok(parseFloat(guide.style.left) + 286 <= 330)
  unmount()
  stage.remove()
})
