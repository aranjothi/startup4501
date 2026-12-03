import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { readFileSync } from 'node:fs'
import { mount, act } from './mount.js'
import PhoneViewport from '../src/components/PhoneViewport.jsx'

test('phone uses the same fixed frame and text size on mobile and desktop, without automatic fitting', async () => {
  const { container, unmount } = await mount(React.createElement(PhoneViewport, null, React.createElement('div', { className: 'phone-container' })))
  try {
    const fit = container.querySelector('.phone-fit')
    assert.equal(fit.getAttribute('style'), null)
    act(() => window.dispatchEvent(new Event('resize')))
    assert.equal(fit.getAttribute('style'), null)
    const css = readFileSync(new URL('../src/App.css', import.meta.url), 'utf8')
    assert.match(css, /\.phone-fit\s*\{[^}]*width:\s*360px;[^}]*height:\s*679px;/)
    assert.doesNotMatch(css, /--phone-scale|phone-viewport-landscape|pointer:\s*coarse/)
    assert.match(css, /\.phone-viewport\s*\{[^}]*overflow:\s*auto;/)
  } finally { unmount() }
})
