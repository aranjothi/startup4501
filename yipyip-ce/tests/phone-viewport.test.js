import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act } from './mount.js'
import PhoneViewport, { fitPhone } from '../src/components/PhoneViewport.jsx'

test('the complete phone fits portrait screens, including browser chrome and safe-area padding', () => {
  for (const [width, height, inset] of [[320, 568, 8], [360, 640, 8], [375, 667, 8], [390, 664, 24], [393, 852, 24], [430, 932, 34]]) {
    const availableWidth = width - 2 * inset, availableHeight = height - 2 * inset
    const fit = fitPhone(availableWidth, availableHeight)
    assert.ok(fit.width <= availableWidth + .001, `${width}: horizontal clipping`)
    assert.ok(fit.height <= availableHeight + .001, `${height}: vertical clipping`)
    assert.ok(Math.abs(fit.width / fit.height - 360 / 679) < .0001)
  }
  assert.equal(fitPhone(1200, 900).scale, 1, 'desktop does not enlarge the artwork')
})

test('landscape keeps the phone readable and allows vertical scrolling, never horizontal overflow', () => {
  const fit = fitPhone(651, 304, true)
  assert.equal(fit.scale, 1)
  assert.equal(fit.height, 679)
  assert.ok(fit.width <= 651)
  assert.equal(fitPhone(280, 200, true).width, 280)
})

test('viewport resizing updates the layout footprint and removes its observer on unmount', async () => {
  let notify, disconnected = false
  const previous = window.ResizeObserver
  window.ResizeObserver = class {
    constructor(callback) { notify = callback }
    observe() {}
    disconnect() { disconnected = true }
  }
  const { container, unmount } = await mount(React.createElement(PhoneViewport, null, React.createElement('div', { className: 'phone-container' })))
  const viewport = container.querySelector('.phone-viewport')
  Object.defineProperties(viewport, { clientWidth: { configurable: true, value: 304 }, clientHeight: { configurable: true, value: 552 } })
  act(() => notify())
  const fit = container.querySelector('.phone-fit')
  assert.ok(parseFloat(fit.style.width) <= 304)
  assert.ok(parseFloat(fit.style.height) <= 552)
  Object.defineProperty(viewport, 'clientHeight', { value: 430 })
  act(() => notify())
  assert.ok(parseFloat(fit.style.height) <= 430)
  unmount()
  assert.equal(disconnected, true)
  window.ResizeObserver = previous
})
