import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act, isFocused } from './mount.js'
import WorkModal from '../src/work/WorkModal.jsx'

globalThis.window.matchMedia = () => ({ matches: false })
function click(node) { act(() => node.dispatchEvent(new MouseEvent('click', { bubbles: true }))) }
function key(node, options) { act(() => node.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...options }))) }
const renderChildren = (close, closing) => React.createElement('button', { className: 'inner-action', onClick: close }, closing ? 'Closing…' : 'Inner action')

test('closing animates out before actually calling onClose, and runs an optional callback once closed', async () => {
  let closedAt = null, requested = false
  const { container, unmount } = await mount(React.createElement(WorkModal, { title: 'Create Task', busy: false, onRequestClose: () => { requested = true }, onClose: () => { closedAt = Date.now() }, children: renderChildren }))
  click(container.querySelector('.work-icon-button'))
  assert.equal(requested, true)
  assert.equal(closedAt, null, 'onClose should wait for the close animation')
  assert.match(container.querySelector('.work-modal-backdrop').className, /is-closing/)
  await act(async () => new Promise(resolve => setTimeout(resolve, 190)))
  assert.ok(closedAt)
  unmount()
})
test('reduced motion closes immediately instead of waiting out the animation', async () => {
  globalThis.window.matchMedia = () => ({ matches: true })
  let closed = false
  const { container, unmount } = await mount(React.createElement(WorkModal, { title: 'Create Task', busy: false, onClose: () => { closed = true }, children: renderChildren }))
  await act(async () => { click(container.querySelector('.work-icon-button')); await new Promise(resolve => setTimeout(resolve, 5)) })
  assert.equal(closed, true)
  unmount()
  globalThis.window.matchMedia = () => ({ matches: false })
})
test('busy blocks the backdrop, the close button, and Escape from closing the modal', async () => {
  let closed = false
  const { container, unmount } = await mount(React.createElement(WorkModal, { title: 'Create Task', busy: true, onClose: () => { closed = true }, children: renderChildren }))
  assert.equal(container.querySelector('.work-icon-button').disabled, true)
  click(container.querySelector('.work-modal-backdrop'))
  key(container.querySelector('[role="dialog"]'), { key: 'Escape' })
  await act(async () => new Promise(resolve => setTimeout(resolve, 190)))
  assert.equal(closed, false)
  assert.equal(container.querySelector('[aria-busy]').getAttribute('aria-busy'), 'true')
  unmount()
})
test('a second close request while already closing is ignored, not double-scheduled', async () => {
  let closeCount = 0
  const { container, unmount } = await mount(React.createElement(WorkModal, { title: 'Create Task', busy: false, onClose: () => { closeCount++ }, children: renderChildren }))
  click(container.querySelector('.work-icon-button'))
  click(container.querySelector('.inner-action')) // still present during the closing animation
  await act(async () => new Promise(resolve => setTimeout(resolve, 190)))
  assert.equal(closeCount, 1)
  unmount()
})
test('changing title refocuses the first focusable control inside, or the dialog itself when there is none', async () => {
  const withInput = (close) => React.createElement('input', {})
  const { container, update, unmount } = await mount(React.createElement(WorkModal, { title: 'Step 1', busy: false, onClose: () => {}, children: withInput }))
  assert.ok(isFocused(container.querySelector('input')))
  update(React.createElement(WorkModal, { title: 'Step 2', busy: false, onClose: () => {}, children: renderChildren }))
  assert.ok(isFocused(container.querySelector('[role="dialog"]')))
  unmount()
})
test('Tab wraps between the first and last visible focusable controls, skipping disabled ones', async () => {
  const twoButtons = () => React.createElement(React.Fragment, null,
    React.createElement('button', { key: 'a', className: 'a' }, 'A'),
    React.createElement('button', { key: 'b', className: 'b', disabled: true }, 'B (disabled)'),
    React.createElement('button', { key: 'c', className: 'c' }, 'C'),
  )
  const { container, unmount } = await mount(React.createElement(WorkModal, { title: 'Create Task', busy: false, onClose: () => {}, children: twoButtons }))
  // The modal's own header close button is part of the tab order too, so the full
  // (non-disabled, visible) sequence is: close button, .a, .c — not just .a/.c.
  const first = container.querySelector('.work-icon-button'), last = container.querySelector('.c')
  last.focus()
  key(container.querySelector('[role="dialog"]'), { key: 'Tab' })
  assert.ok(isFocused(first))
  key(container.querySelector('[role="dialog"]'), { key: 'Tab', shiftKey: true })
  assert.ok(isFocused(last))
  unmount()
})
test('on unmount, focus returns to whatever had it before, or the work-focus heading if that is gone', async () => {
  const outside = document.createElement('button')
  document.body.appendChild(outside)
  outside.focus()
  const first = await mount(React.createElement(WorkModal, { title: 'Create Task', busy: false, onClose: () => {}, children: renderChildren }))
  first.unmount()
  assert.ok(isFocused(outside))
  outside.remove()

  const panel = document.body.appendChild(document.createElement('div'))
  const focusArea = panel.appendChild(document.createElement('div'))
  focusArea.className = 'work-focus'
  const heading = focusArea.appendChild(document.createElement('h3'))
  heading.tabIndex = -1
  const disappearing = document.body.appendChild(document.createElement('button'))
  disappearing.focus()
  const second = await mount(React.createElement(WorkModal, { title: 'Create Task', busy: false, onClose: () => {}, children: renderChildren }), { parent: panel })
  disappearing.remove()
  second.unmount()
  assert.ok(isFocused(heading))
  panel.remove()
})
