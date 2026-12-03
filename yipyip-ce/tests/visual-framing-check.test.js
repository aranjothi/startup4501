import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act, isFocused } from './mount.js'
import VisualFramingCheck from '../src/visual/VisualFramingCheck.jsx'
import { FRAMING_CUTOUT } from '../src/visual/framing.js'
const element = props => React.createElement(VisualFramingCheck, { onBack() {}, onContinue() {}, ...props })
function click(node) { act(() => node.dispatchEvent(new MouseEvent('click', { bubbles: true }))) }

test('setup requires verified framing before continuing and provides a live preview', async () => {
  let continued = 0
  const view = await mount(element({ phase: 'checking', framing: { progress: .4, reason: 'Keep your shoulders in view.' }, onContinue: () => continued++ }))
  assert.ok(view.container.querySelector('video[autoplay][muted]') || view.container.querySelector('video'))
  assert.equal(view.container.querySelector('.visual-framing-continue').disabled, true)
  assert.equal(view.container.querySelector('path.visual-framing-outline').getAttribute('d'), FRAMING_CUTOUT.path)
  assert.equal(view.container.querySelectorAll('.visual-framing-outline').length, 1)
  assert.equal(view.container.querySelector('mask path').getAttribute('d'), FRAMING_CUTOUT.path)
  assert.match(view.container.textContent, /Keep your head and shoulders in view/)
  assert.match(view.container.textContent, /Keep your shoulders in view/)
  view.update(element({ phase: 'success', onContinue: () => continued++ }))
  assert.equal(view.container.querySelector('.visual-framing-camera').dataset.phase, 'success')
  assert.ok(view.container.querySelector('.visual-framing-check'))
  assert.equal(view.container.querySelector('.visual-framing-continue').disabled, true)
  view.update(element({ phase: 'ready', onContinue: () => continued++ }))
  click(view.container.querySelector('.visual-framing-continue'))
  assert.equal(continued, 1)
  view.unmount()
})
test('a reply can be kept without visuals during reframing, but retry waits for readiness', async () => {
  let kept = 0, retried = 0
  const props = { mode: 'reply', phase: 'checking', reason: 'your shoulders moved out of view', onKeepReply: () => kept++, onRetryReply: () => retried++ }
  const view = await mount(element(props))
  assert.match(view.container.textContent, /Visual feedback wasn’t saved for this reply because your shoulders moved out of view/)
  assert.equal(view.container.querySelector('.visual-framing-retry-reply').disabled, true)
  click(view.container.querySelector('.visual-framing-keep'))
  assert.equal(kept, 1)
  view.update(element({ ...props, phase: 'ready' }))
  click(view.container.querySelector('.visual-framing-retry-reply'))
  assert.equal(retried, 1)
  view.unmount()
})
test('dialog traps enabled actions, Escape returns, and focus restores on close', async () => {
  const outside = document.body.appendChild(document.createElement('button')); outside.focus()
  let backed = 0
  const view = await mount(element({ mode: 'reply', phase: 'checking', onBack: () => backed++ }))
  const first = view.container.querySelector('.visual-framing-back'), last = view.container.querySelector('.visual-framing-keep')
  assert.ok(isFocused(first)); last.focus()
  act(() => last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })))
  assert.ok(isFocused(first))
  act(() => first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })))
  assert.ok(isFocused(last))
  act(() => last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  assert.equal(backed, 1)
  view.update(element({ open: false }))
  assert.equal(view.container.textContent, '')
  assert.ok(isFocused(outside)); view.unmount(); outside.remove()
})
test('camera failures offer retry and busy prevents dialog actions', async () => {
  let retries = 0
  const view = await mount(element({ visual: { status: 'error', error: 'Camera disconnected.', retry: () => retries++ } }))
  assert.match(view.container.querySelector('[role="alert"]').textContent, /Camera disconnected/)
  click(view.container.querySelector('.visual-framing-camera-retry')); assert.equal(retries, 1)
  view.update(element({ mode: 'reply', busy: true, phase: 'ready' }))
  assert.ok([...view.container.querySelectorAll('button')].every(button => button.disabled))
  view.unmount()
})
