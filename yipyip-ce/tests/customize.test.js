import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act } from './mount.js'
import Customize from '../src/pet/Customize.jsx'

test('shows the owned wardrobe for the pet and closes back out', async () => {
  const userState = { coins: 5, ownedCosmetics: ['coral-bow'], pet: { level: 4, cosmetics: { neck: 'coral-bow' } } }
  let closed = false
  const { container, unmount } = await mount(React.createElement(Customize, { userState, onClose: () => { closed = true }, onUpdate: () => {} }))
  assert.match(container.textContent, /Customize/)
  assert.equal(container.querySelectorAll('.wardrobe-item').length, 1)
  act(() => container.querySelector('.panel-back-btn').dispatchEvent(new MouseEvent('click', { bubbles: true })))
  await new Promise(resolve => setTimeout(resolve, 210))
  assert.equal(closed, true)
  unmount()
})
