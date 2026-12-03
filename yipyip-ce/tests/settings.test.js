import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act, setInputValue } from './mount.js'
import Settings from '../src/Settings.jsx'

const userState = { coins: 12, pet: { name: 'Pal' } }
function click(node) { act(() => node.dispatchEvent(new MouseEvent('click', { bubbles: true }))) }

test('renaming the pet saves the new name and applies the returned state', async () => {
  globalThis.chrome = { runtime: { sendMessage: async message => {
    assert.equal(message.type, 'RENAME_PET')
    assert.equal(message.payload.name, 'New Pal')
    return { payload: { coins: 12, pet: { name: 'New Pal' } } }
  } } }
  let applied
  const { container, unmount } = await mount(React.createElement(Settings, { userState, onClose: () => {}, onApply: state => { applied = state }, onPreferences: () => {} }))
  setInputValue(container.querySelector('#pet-name'), 'New Pal')
  await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  assert.equal(applied.pet.name, 'New Pal')
  unmount()
})
test('a failed save reports its error and leaves the form usable again', async () => {
  globalThis.chrome = { runtime: { sendMessage: async () => ({ error: 'Could not save.' }) } }
  const { container, unmount } = await mount(React.createElement(Settings, { userState, onClose: () => {}, onApply: () => assert.fail('should not apply'), onPreferences: () => {} }))
  await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  assert.match(container.querySelector('[role="alert"]').textContent, /Could not save\./)
  assert.equal(container.querySelector('.settings-apply-btn').disabled, false)
  unmount()
})
test('opening lesson preferences and closing settings both call their own handler', async () => {
  let opened = false, closed = false
  const { container, unmount } = await mount(React.createElement(Settings, { userState, onClose: () => { closed = true }, onApply: () => {}, onPreferences: () => { opened = true } }))
  click(container.querySelector('.preferences-button'))
  assert.equal(opened, true)
  click(container.querySelector('.panel-back-btn'))
  await new Promise(resolve => setTimeout(resolve, 210)) // PanelScreen animates the close before calling onBack
  assert.equal(closed, true)
  unmount()
})
