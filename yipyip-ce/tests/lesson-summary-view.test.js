import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import LessonSummary from '../src/lessons/LessonSummary.jsx'
const render = props => renderToStaticMarkup(React.createElement(LessonSummary, props))
const baseSummary = { fillers: { total: 0, counts: {} }, bodyLanguage: null, lastFeedback: null }
test('shows the lesson title, engaged-reply count, and a continue action', () => {
  const html = render({ lesson: { title: 'Everyday chat' }, accepted: 3, requiredReplies: 3, summary: baseSummary, rewarded: false, reward: { coins: 10, xp: 30, mood: 5 }, onDone: () => {} })
  assert.match(html, /Everyday chat/)
  assert.match(html, /3 \/ 3 engaged replies/)
  assert.match(html, /Go home/)
  assert.doesNotMatch(html, /coins/)
})
test('shows earned rewards only when this attempt was actually rewarded', () => {
  const html = render({ lesson: { title: 'Everyday chat' }, accepted: 3, requiredReplies: 3, summary: baseSummary, rewarded: true, reward: { coins: 10, xp: 30, mood: 5 }, onDone: () => {} })
  assert.match(html, /\+10 coins/); assert.match(html, /\+30 XP/); assert.match(html, /\+5 mood/)
})
test('delivery tips join normal recap feedback, without an experimental score or separate section', () => {
  const withNotes = render({ lesson: { title: 'Interview prep' }, accepted: 3, requiredReplies: 3, rewarded: false, reward: { coins: 10, xp: 30, mood: 5 },
    summary: { fillers: { total: 4, counts: { um: 4 } }, deliveryFeedback: { strength: ['Your upper body stayed steady.'], next: ['Try one small gesture to emphasise a key point.'] }, lastFeedback: { strength: 'Good pacing.', improvement: 'Ask one more question.' } }, onDone: () => {} })
  assert.match(withNotes, /Recognized fillers · 4/)
  assert.doesNotMatch(withNotes, /Experimental|tracked replies|Measurements|body language/i)
  assert.match(withNotes, /small gesture/)
  assert.match(withNotes, /upper body stayed steady/)
  assert.match(withNotes, /Good pacing\./)
  assert.match(withNotes, /Ask one more question\./)
  const withoutNotes = render({ lesson: { title: 'Interview prep' }, accepted: 3, requiredReplies: 3, summary: baseSummary, rewarded: false, reward: { coins: 10, xp: 30, mood: 5 }, onDone: () => {} })
  assert.doesNotMatch(withoutNotes, /Recognized fillers|Experimental/)
})
test('an AI-reviewed overall overview takes the place of the last reply’s feedback when available', () => {
  const html = render({ lesson: { title: 'Interview prep' }, accepted: 3, requiredReplies: 3, rewarded: false, reward: { coins: 10, xp: 30, mood: 5 },
    summary: { ...baseSummary, lastFeedback: { strength: 'Should not show.', improvement: 'Should not show.' }, aiOverview: { overview: 'Overall recap text.', strength: 'AI-noted strength.', improvement: 'AI-noted improvement.' } }, onDone: () => {} })
  assert.match(html, /Overall/)
  assert.match(html, /Overall recap text\./)
  assert.match(html, /AI-noted strength\./)
  assert.match(html, /AI-noted improvement\./)
  assert.doesNotMatch(html, /Should not show\./)
})
test('falls back to the last reply’s feedback when no AI overview is available', () => {
  const html = render({ lesson: { title: 'Interview prep' }, accepted: 3, requiredReplies: 3, rewarded: false, reward: { coins: 10, xp: 30, mood: 5 },
    summary: { ...baseSummary, lastFeedback: { strength: 'Local strength.', improvement: 'Local improvement.' }, aiOverview: null }, onDone: () => {} })
  assert.doesNotMatch(html, /Overall</)
  assert.match(html, /Local strength\./)
  assert.match(html, /Local improvement\./)
})
