import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Notification from '../src/rewards/RewardNotification.jsx'
const render = reward => renderToStaticMarkup(React.createElement(Notification, { reward, onDone: () => {} }))
test('phone reward notification announces the task or conversation and exact coin and XP awards', () => {
  for (const reward of [{ title: 'Task complete!', coins: 1, xp: 1, awarded: true }, { title: 'Conversation complete!', coins: 10, xp: 30, awarded: true }]) {
    const html = render(reward)
    assert.match(html, /role="status" aria-live="polite" aria-atomic="true"/)
    assert.ok(html.includes(reward.title))
    assert.ok(html.includes(`+${reward.coins} `))
    assert.ok(html.includes(`+${reward.xp} XP`))
    assert.match(html, /reward-notification-in/)
  }
})
test('already collected rewards are acknowledged without claiming a second award', () => {
  const html = render({ title: 'Conversation complete!', coins: 0, xp: 0, awarded: false })
  assert.match(html, /Rewards already collected/)
  assert.doesNotMatch(html, /\+10|\+30/)
})
