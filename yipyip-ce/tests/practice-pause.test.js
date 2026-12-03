import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act, isFocused } from './mount.js'
import PracticePause from '../src/lessons/PracticePause.jsx'

function click(node) { act(() => node.dispatchEvent(new MouseEvent('click', { bubbles: true }))) }

test('shows the feedback-driven improvement and suggestion, and retry starts a fresh attempt', async () => {
  let retried = false
  const feedback = { improvement: 'Answer the question directly.', suggestion: 'Mention one detail about your week.' }
  const { container, unmount } = await mount(React.createElement(PracticePause, { feedback, onRetry: () => { retried = true }, onHome: () => {}, busy: false, error: '' }))
  assert.equal(container.querySelector('#pause-description').textContent, feedback.improvement)
  assert.equal(container.querySelector('.pause-tip p').textContent, feedback.suggestion)
  click(container.querySelector('.journey-primary'))
  assert.equal(retried, true)
  unmount()
})
test('returning home is available, busy disables both actions, and an error is announced', async () => {
  let home = false
  const { container, unmount } = await mount(React.createElement(PracticePause, { feedback: {}, onRetry: () => assert.fail('busy should block retry'), onHome: () => { home = true }, busy: true, error: 'Could not start.' }))
  assert.equal(container.querySelector('.journey-primary').disabled, true)
  assert.equal(container.querySelector('.pause-home').disabled, true)
  assert.match(container.textContent, /Could not start\./)
  unmount()
  const ready = await mount(React.createElement(PracticePause, { feedback: {}, onRetry: () => {}, onHome: () => { home = true }, busy: false, error: '' }))
  click(ready.container.querySelector('.pause-home'))
  assert.equal(home, true)
  ready.unmount()
})
test('focuses the first button on mount, restores the prior focus on unmount, and traps Tab inside the dialog', async () => {
  const outside = document.createElement('button')
  document.body.appendChild(outside)
  outside.focus()
  const { container, unmount } = await mount(React.createElement(PracticePause, { feedback: {}, onRetry: () => {}, onHome: () => {}, busy: false, error: '' }))
  const buttons = [...container.querySelectorAll('button')]
  assert.ok(isFocused(buttons[0]))
  buttons.at(-1).focus()
  act(() => container.querySelector('[role="dialog"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })))
  assert.ok(isFocused(buttons[0]))
  buttons[0].focus()
  const shiftTab = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true })
  act(() => container.querySelector('[role="dialog"]').dispatchEvent(shiftTab))
  assert.ok(isFocused(buttons.at(-1)))
  unmount()
  assert.ok(isFocused(outside))
  outside.remove()
})
