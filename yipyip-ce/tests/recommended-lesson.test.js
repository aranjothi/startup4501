import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act } from './mount.js'
import RecommendedLesson from '../src/lessons/RecommendedLesson.jsx'

const PALETTE_BACKGROUNDS = ['#fff2c7', '#e5f5ed', '#e5efff', '#ffedf0']
const lesson = { id: 'everyday-1', title: 'Keep the conversation going', topicId: 'everyday' }

test('shows the lesson title with one of the playful palettes, and opens that lesson on click', async () => {
  let opened
  const { container, unmount } = await mount(React.createElement(RecommendedLesson, { lesson, onOpen: id => { opened = id } }))
  const button = container.querySelector('button.recommended-lesson')
  assert.match(button.textContent, /Keep the conversation going/)
  assert.ok(PALETTE_BACKGROUNDS.includes(button.style.getPropertyValue('--recommend-bg')))
  act(() => button.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  assert.equal(opened, 'everyday-1')
  unmount()
})
test('the chosen palette stays stable across re-renders with a new lesson object', async () => {
  const { container, update, unmount } = await mount(React.createElement(RecommendedLesson, { lesson, onOpen: () => {} }))
  const first = container.querySelector('button').style.getPropertyValue('--recommend-bg')
  update(React.createElement(RecommendedLesson, { lesson: { ...lesson, title: 'Updated title' }, onOpen: () => {} }))
  const second = container.querySelector('button').style.getPropertyValue('--recommend-bg')
  assert.equal(first, second)
  unmount()
})
