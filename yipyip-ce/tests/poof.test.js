import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Poof from '../src/pet/Poof.jsx'

test('renders every puff with its own position and rotation, hidden from assistive tech', () => {
  const html = renderToStaticMarkup(React.createElement(Poof, { onDone: () => {} }))
  assert.match(html, /aria-hidden="true"/)
  assert.equal((html.match(/--puff-x/g) ?? []).length, 9)
})
test('onDone fires only when the animation on the outer span itself ends, not a bubbled child event', () => {
  let done = false
  const element = Poof({ onDone: () => { done = true } })
  element.props.onAnimationEnd({ target: 'child', currentTarget: 'outer' })
  assert.equal(done, false)
  element.props.onAnimationEnd({ target: 'outer', currentTarget: 'outer' })
  assert.equal(done, true)
})
