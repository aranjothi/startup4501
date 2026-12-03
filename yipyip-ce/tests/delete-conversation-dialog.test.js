import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act, isFocused } from './mount.js'
import DeleteConversationDialog from '../src/lessons/DeleteConversationDialog.jsx'

function click(node) { act(() => node.dispatchEvent(new MouseEvent('click', { bubbles: true }))) }
function key(node, options) { act(() => node.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...options }))) }

test('shows the conversation title, focuses the first button, and both actions call their own handler', async () => {
  let cancelled = false, confirmed = false
  const { container, unmount } = await mount(React.createElement(DeleteConversationDialog, { title: 'Keep the conversation going', busy: false, error: '', onCancel: () => { cancelled = true }, onConfirm: () => { confirmed = true } }))
  assert.match(container.textContent, /Keep the conversation going/)
  assert.ok(isFocused(container.querySelector('.history-delete-cancel')))
  click(container.querySelector('.history-delete-confirm'))
  assert.equal(confirmed, true)
  click(container.querySelector('.history-delete-cancel'))
  assert.equal(cancelled, true)
  unmount()
})
test('busy disables both actions, shows a deleting label, and surfaces a passed error', async () => {
  const { container, unmount } = await mount(React.createElement(DeleteConversationDialog, { title: 'x', busy: true, error: 'Could not delete.', onCancel: () => {}, onConfirm: () => {} }))
  assert.equal(container.querySelector('.history-delete-cancel').disabled, true)
  assert.equal(container.querySelector('.history-delete-confirm').disabled, true)
  assert.match(container.querySelector('.history-delete-confirm').textContent, /Deleting…/)
  assert.match(container.querySelector('[role="alert"]').textContent, /Could not delete\./)
  unmount()
})
test('clicking the backdrop cancels, but busy suppresses both the backdrop and Escape', async () => {
  let cancelCount = 0
  const idle = await mount(React.createElement(DeleteConversationDialog, { title: 'x', busy: false, error: '', onCancel: () => { cancelCount++ }, onConfirm: () => {} }))
  click(idle.container.querySelector('.history-delete-backdrop'))
  assert.equal(cancelCount, 1)
  key(idle.container.querySelector('[role="dialog"]'), { key: 'Escape' })
  assert.equal(cancelCount, 2)
  idle.unmount()
  const busy = await mount(React.createElement(DeleteConversationDialog, { title: 'x', busy: true, error: '', onCancel: () => { cancelCount++ }, onConfirm: () => {} }))
  click(busy.container.querySelector('.history-delete-backdrop'))
  key(busy.container.querySelector('[role="dialog"]'), { key: 'Escape' })
  assert.equal(cancelCount, 2, 'busy must suppress backdrop clicks and Escape alike')
  busy.unmount()
})
test('Tab wraps focus between the two actions in either direction', async () => {
  const { container, unmount } = await mount(React.createElement(DeleteConversationDialog, { title: 'x', busy: false, error: '', onCancel: () => {}, onConfirm: () => {} }))
  const [cancelBtn, confirmBtn] = container.querySelectorAll('button')
  confirmBtn.focus()
  key(container.querySelector('[role="dialog"]'), { key: 'Tab' })
  assert.ok(isFocused(cancelBtn))
  cancelBtn.focus()
  key(container.querySelector('[role="dialog"]'), { key: 'Tab', shiftKey: true })
  assert.ok(isFocused(confirmBtn))
  unmount()
})
test('on unmount, focus returns to whatever had it before, or to the daily-lessons heading if that is gone', async () => {
  const outside = document.createElement('button')
  document.body.appendChild(outside)
  outside.focus()
  const first = await mount(React.createElement(DeleteConversationDialog, { title: 'x', busy: false, error: '', onCancel: () => {}, onConfirm: () => {} }))
  first.unmount()
  assert.ok(isFocused(outside))
  outside.remove()

  const panel = document.body.appendChild(document.createElement('div'))
  panel.className = 'panel-screen'
  const dailyLessons = panel.appendChild(document.createElement('div'))
  dailyLessons.className = 'daily-lessons'
  const heading = dailyLessons.appendChild(document.createElement('h3'))
  heading.tabIndex = -1 // matches HistoryScreen's real heading, which is focusable but not tab-reachable
  const disappearing = document.createElement('button')
  document.body.appendChild(disappearing)
  disappearing.focus()
  const second = await mount(React.createElement(DeleteConversationDialog, { title: 'x', busy: false, error: '', onCancel: () => {}, onConfirm: () => {} }), { parent: panel })
  disappearing.remove() // no longer connected when the dialog unmounts
  second.unmount()
  assert.ok(isFocused(heading))
  panel.remove()
})
