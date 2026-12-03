import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import PopupToggle, { openPanel } from '../src/popup/PopupToggle.jsx'

test('opening the panel closes the popup without reporting an error', async () => {
  let closed = false
  await openPanel({ onError: () => assert.fail('should not error'), open: async () => {}, onOpened: () => { closed = true } })
  assert.equal(closed, true)
})
test('a failure to open the panel is reported instead of closing the popup', async () => {
  let error
  await openPanel({ onError: message => { error = message }, open: async () => { throw new Error('No window focused.') }, onOpened: () => assert.fail('should not close') })
  assert.equal(error, 'No window focused.')
})
test('renders the Open YipYip action with no error showing until one occurs', () => {
  const html = renderToStaticMarkup(React.createElement(PopupToggle))
  assert.match(html, />Open YipYip</)
  assert.doesNotMatch(html, /role="alert"/)
})
