import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act } from './mount.js'
import Onboarding from '../src/lessons/Onboarding.jsx'

function click(node) { act(() => node.dispatchEvent(new MouseEvent('click', { bubbles: true }))) }

test('a topic must be chosen before continuing, and the step indicator advances', async () => {
  const { container, unmount } = await mount(React.createElement(Onboarding, { coins: 0, onDone: () => {}, onBack: () => {} }))
  const continueButton = [...container.querySelectorAll('button')].find(button => button.textContent.includes('Continue'))
  assert.equal(continueButton.disabled, true)
  click(container.querySelector('[data-topic="everyday"]'))
  assert.equal(continueButton.disabled, false)
  click(container.querySelector('[data-topic="everyday"]')) // toggling off removes it again
  assert.equal(continueButton.disabled, true)
  click(container.querySelector('[data-topic="everyday"]'))
  click(continueButton)
  assert.match(container.querySelector('.icon-heading').textContent, /Find your rhythm/)
  unmount()
})
test('confidence and daily goal are selectable, and finishing posts the chosen profile', async () => {
  globalThis.chrome = { runtime: { sendMessage: async message => {
    assert.equal(message.type, 'SET_LEARNING_PROFILE')
    assert.deepEqual(message.payload, { topics: ['everyday'], confidence: 'confident', dailyGoal: 3 })
    return { payload: { learningProfile: message.payload } }
  } } }
  let done
  const { container, unmount } = await mount(React.createElement(Onboarding, { coins: 0, onDone: state => { done = state }, onBack: () => {} }))
  click(container.querySelector('[data-topic="everyday"]'))
  click([...container.querySelectorAll('button')].find(button => button.textContent.includes('Continue')))
  click(container.querySelector('input[value="confident"]'))
  click([...container.querySelectorAll('.lesson-segments button')].find(button => button.textContent.startsWith('3')))
  await act(async () => click([...container.querySelectorAll('button')].find(button => button.textContent.includes('Save preferences'))))
  assert.deepEqual(done, { learningProfile: { topics: ['everyday'], confidence: 'confident', dailyGoal: 3 } })
  unmount()
})
test('a failed save shows its error and leaves the step in place for another attempt', async () => {
  globalThis.chrome = { runtime: { sendMessage: async () => ({ error: 'Choose at least one topic and a daily goal.' }) } }
  const { container, unmount } = await mount(React.createElement(Onboarding, { profile: { topics: ['everyday'], confidence: 'starting', dailyGoal: 1 }, coins: 0, onDone: () => assert.fail('should not complete'), onBack: () => {} }))
  click([...container.querySelectorAll('button')].find(button => button.textContent.includes('Continue')))
  await act(async () => click([...container.querySelectorAll('button')].find(button => button.textContent.includes('Save preferences'))))
  assert.match(container.querySelector('[role="alert"]').textContent, /Choose at least one topic/)
  unmount()
})
test('back returns to step one from step two, and calls onBack from step one when provided', async () => {
  let wentBack = false
  const { container, unmount } = await mount(React.createElement(Onboarding, { profile: { topics: ['everyday'], confidence: 'starting', dailyGoal: 1 }, coins: 0, onDone: () => {}, onBack: () => { wentBack = true } }))
  click([...container.querySelectorAll('button')].find(button => button.textContent.includes('Continue')))
  click(container.querySelector('.panel-back-btn'))
  assert.match(container.querySelector('.icon-heading').textContent, /What would you like to work on/)
  click(container.querySelector('.panel-back-btn'))
  assert.equal(wentBack, true)
  unmount()
})
test('the back button is disabled on the first step when there is nowhere to go back to', async () => {
  const { container, unmount } = await mount(React.createElement(Onboarding, { coins: 0, onDone: () => {} }))
  assert.equal(container.querySelector('.panel-back-btn').disabled, true)
  unmount()
})
