import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act } from './mount.js'
import Shop from '../src/Shop.jsx'

function click(node) { act(() => node.dispatchEvent(new MouseEvent('click', { bubbles: true }))) }
const userState = { coins: 20, ownedCosmetics: [], pet: { level: 1, cosmetics: {} } }

test('buying a treat spends coins through the background and applies the result', async () => {
  globalThis.chrome = { runtime: { sendMessage: async message => { assert.equal(message.type, 'BUY_TREAT'); return { type: 'BUY_TREAT_SUCCESS', payload: { coins: 10, treats: 1 } } } } }
  let updated
  const { container, unmount } = await mount(React.createElement(Shop, { userState, onClose: () => {}, onUpdate: state => { updated = state } }))
  await act(async () => click(container.querySelector('.shop-buy-btn')))
  assert.deepEqual(updated, { coins: 10, treats: 1 })
  unmount()
})
test('a treat purchase that fails on the background reports its error', async () => {
  globalThis.chrome = { runtime: { sendMessage: async () => ({ error: 'You need 10 coins for a treat.' }) } }
  const { container, unmount } = await mount(React.createElement(Shop, { userState, onClose: () => {}, onUpdate: () => assert.fail('should not update') }))
  await act(async () => click(container.querySelector('.shop-buy-btn')))
  assert.match(container.querySelector('.shop-error').textContent, /You need 10 coins/)
  unmount()
})
test('an unaffordable treat cannot be bought, and the wardrobe accessories section is shown beneath it', async () => {
  const { container, unmount } = await mount(React.createElement(Shop, { userState: { ...userState, coins: 0 }, onClose: () => {}, onUpdate: () => {} }))
  assert.equal(container.querySelector('.shop-buy-btn').disabled, true)
  assert.match(container.textContent, /Accessories/)
  assert.ok(container.querySelector('.wardrobe-items'))
  unmount()
})
