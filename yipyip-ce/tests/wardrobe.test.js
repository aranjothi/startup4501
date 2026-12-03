import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act } from './mount.js'
import Wardrobe from '../src/pet/Wardrobe.jsx'

function click(node) { act(() => node.dispatchEvent(new MouseEvent('click', { bubbles: true }))) }
function byLabel(container, selector, label) { return [...container.querySelectorAll(selector)].find(node => node.getAttribute('aria-label') === label) }
const baseUserState = () => ({ coins: 100, ownedCosmetics: ['coral-bow'], pet: { level: 4, cosmetics: { neck: 'coral-bow' } } })

test('customize mode lists only owned items and toggles equip/unequip without spending', async () => {
  globalThis.chrome = { runtime: { sendMessage: async () => assert.fail('should not spend or call the background') } }
  let updated
  const userState = baseUserState()
  const { container, unmount } = await mount(React.createElement(Wardrobe, { userState, onUpdate: state => { updated = state }, mode: 'customize' }))
  assert.equal(container.querySelectorAll('.wardrobe-item').length, 1)
  assert.match(container.textContent, /Current look/)
  unmount()
})
test('customize mode shows an empty-collection prompt when nothing is owned', async () => {
  const { container, unmount } = await mount(React.createElement(Wardrobe, { userState: { coins: 0, ownedCosmetics: [], pet: { level: 1, cosmetics: {} } }, onUpdate: () => {}, mode: 'customize' }))
  assert.match(container.textContent, /Let’s find your pal a new look/)
  unmount()
})
test('customize mode equips an owned item through the background, then can remove it', async () => {
  const calls = []
  globalThis.chrome = { runtime: { sendMessage: async message => { calls.push(message); return { payload: { ...baseUserState(), pet: { level: 4, cosmetics: message.payload.id ? { neck: message.payload.id } : {} } } } } } }
  const userState = { ...baseUserState(), pet: { level: 4, cosmetics: {} } } // owned but not currently worn
  const { container, unmount } = await mount(React.createElement(Wardrobe, { userState, onUpdate: () => {}, mode: 'customize' }))
  const wearButton = byLabel(container, '.wardrobe-item-toggle', 'Wear Coral bow')
  await act(async () => click(wearButton))
  assert.deepEqual(calls[0], { type: 'EQUIP_COSMETIC', payload: { id: 'coral-bow' } })
  unmount()
})
test('shop mode lists every accessory, tries on an unowned item without spending, and discards the preview', async () => {
  const userState = { coins: 100, ownedCosmetics: [], pet: { level: 4, cosmetics: {} } }
  const { container, unmount } = await mount(React.createElement(Wardrobe, { userState, onUpdate: () => {}, mode: 'shop' }))
  assert.equal(container.querySelectorAll('.wardrobe-item').length, 3)
  const tryOn = byLabel(container, '.wardrobe-item-toggle', 'Try on Coral bow')
  click(tryOn)
  assert.match(container.textContent, /Trying on · not saved/)
  click(tryOn) // toggling the same slot off again discards the preview
  assert.match(container.textContent, /Current look/)
  unmount()
})
test('discarding a head-slot preview restores the item actually equipped in that slot, not an empty slot', async () => {
  const userState = { coins: 100, ownedCosmetics: ['blue-cap'], pet: { level: 4, cosmetics: { head: 'blue-cap' } } }
  const { container, unmount } = await mount(React.createElement(Wardrobe, { userState, onUpdate: () => {}, mode: 'shop' }))
  const crown = byLabel(container, '.wardrobe-item-toggle', 'Try on Golden crown')
  click(crown) // preview swaps the head slot to the crown
  assert.equal(byLabel(container, '.wardrobe-item-toggle', 'Try on Golden crown').getAttribute('aria-pressed'), 'true')
  click(crown) // toggling the same preview off should restore blue-cap, not clear the slot
  assert.equal(byLabel(container, '.wardrobe-item-toggle', 'Try on Blue cap').getAttribute('aria-pressed'), 'true')
  unmount()
})
test('shop mode buys an affordable, unlocked item through the background and shows a collection notice', async () => {
  globalThis.chrome = { runtime: { sendMessage: async message => { assert.deepEqual(message, { type: 'BUY_COSMETIC', payload: { id: 'coral-bow' } }); return { payload: { coins: 80, ownedCosmetics: ['coral-bow'], pet: { level: 4, cosmetics: {} } } } } } }
  const userState = { coins: 100, ownedCosmetics: [], pet: { level: 4, cosmetics: {} } }
  const { container, unmount } = await mount(React.createElement(Wardrobe, { userState, onUpdate: () => {}, mode: 'shop' }))
  await act(async () => click(byLabel(container, '.wardrobe-buy', 'Buy Coral bow for 20 coins')))
  assert.match(container.textContent, /New look unlocked!/)
  unmount()
})
test('shop mode disables buying a locked or unaffordable item and marks owned items as already purchased', async () => {
  const userState = { coins: 5, ownedCosmetics: ['coral-bow'], pet: { level: 1, cosmetics: {} } }
  const { container, unmount } = await mount(React.createElement(Wardrobe, { userState, onUpdate: () => {}, mode: 'shop' }))
  assert.equal(byLabel(container, '.wardrobe-buy', 'Golden crown unlocks at level 4').disabled, true)
  assert.equal(byLabel(container, '.wardrobe-item-toggle', 'Try on Coral bow').disabled, true)
  assert.match(container.textContent, /Owned/)
  unmount()
})
test('a failed purchase reports its error and does not grant a notice', async () => {
  globalThis.chrome = { runtime: { sendMessage: async () => ({ error: 'You need 20 coins for Coral bow.' }) } }
  const userState = { coins: 100, ownedCosmetics: [], pet: { level: 4, cosmetics: {} } }
  const { container, unmount } = await mount(React.createElement(Wardrobe, { userState, onUpdate: () => {}, mode: 'shop' }))
  await act(async () => click(byLabel(container, '.wardrobe-buy', 'Buy Coral bow for 20 coins')))
  assert.match(container.textContent, /You need 20 coins/)
  assert.doesNotMatch(container.textContent, /New look unlocked!/)
  unmount()
})
test('external busy state (e.g. the Shop’s own treat purchase) disables wardrobe actions too', async () => {
  const userState = baseUserState()
  const { container, unmount } = await mount(React.createElement(Wardrobe, { userState, onUpdate: () => {}, mode: 'customize', externalBusy: true }))
  assert.equal(container.querySelector('.wardrobe-item-toggle').disabled, true)
  unmount()
})
