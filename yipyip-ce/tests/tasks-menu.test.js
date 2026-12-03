import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import TasksMenu from '../src/tasks/TasksMenu.jsx'

function find(node, label) {
  if (!React.isValidElement(node)) return
  if (node.type === 'button' && node.props['aria-label'] === label) return node
  for (const child of React.Children.toArray(node.props.children)) { const result = find(child, label); if (result) return result }
}
const menu = {
  render: props => renderToStaticMarkup(React.createElement(TasksMenu, props)),
  choose(label, props) {
    const button = find(TasksMenu(props), label)
    if (!button) throw new Error('Missing choice: ' + label)
    button.props.onClick()
  },
}

test('Tasks presents conversation practice and productivity as two clearly named choices', () => {
  const html = menu.render({ coins: 42 })
  assert.match(html, /aria-label="Tasks"/)
  assert.match(html, /Work on conversations/)
  assert.match(html, /Get tasks done/)
  assert.match(html, /aria-label="42 coins"/)
})
test('each Tasks choice opens its respective menu', () => {
  const opened = []
  const props = { onConversations: () => opened.push('practice'), onWork: () => opened.push('work') }
  menu.choose('Work on conversations', props)
  assert.deepEqual(opened, ['practice'])
  menu.choose('Get tasks done', props)
  assert.deepEqual(opened, ['practice', 'work'])
})
test('Tasks shows a resume hint when a work session is already saved', () => {
  const html = menu.render({ activeWork: { id: 'active-session', title: 'Read' } })
  assert.match(html, /Resume your work session/)
  assert.doesNotMatch(menu.render({}), /Resume your work session/)
})

test('Get tasks done has a Testing badge, including while a work session can resume', () => {
  for (const activeWork of [undefined, { id: 'active-session' }]) {
    const html = menu.render({ activeWork })
    assert.match(html, /tasks-menu-testing[^>]*>Testing</)
    assert.match(html, /aria-label="Get tasks done"/)
  }
})

test('Tasks pills include one short description each without an introductory paragraph', () => {
  const html = menu.render({})
  assert.match(html, /<strong>Converse<\/strong>/)
  assert.match(html, /<strong>Get tasks done<\/strong>/)
  assert.match(html, /<small>Build confidence, one chat at a time<\/small>/)
  assert.match(html, /<small>Make progress and earn rewards<\/small>/)
  assert.equal((html.match(/<small>/g) ?? []).length, 2)
  assert.doesNotMatch(html, /<p\b|What would you like to work on/)
})
