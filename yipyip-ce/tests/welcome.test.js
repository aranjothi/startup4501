import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Welcome from '../src/lessons/Welcome.jsx'

function findButton(node) {
  if (!React.isValidElement(node)) return
  if (node.type === 'button') return node
  for (const child of React.Children.toArray(node.props.children)) { const found = findButton(child); if (found) return found }
}

test('introduces YipYip and its primary action starts onboarding', () => {
  const html = renderToStaticMarkup(React.createElement(Welcome, { onStart: () => {} }))
  assert.match(html, /aria-label="Welcome to YipYip"/)
  assert.match(html, /Practice everyday/)
  let started = false
  findButton(Welcome({ onStart: () => { started = true } })).props.onClick()
  assert.equal(started, true)
})
