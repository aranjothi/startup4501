import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Summary from '../src/visual/VisualReplyFeedback.jsx'
import Controls, { VisualTrackingPreview } from '../src/visual/VisualFeedbackControls.jsx'
const renderSummary = summary => renderToStaticMarkup(React.createElement(Summary, { summary }))
const render = props => renderToStaticMarkup(React.createElement(React.Fragment, null, React.createElement(Controls, props), React.createElement(VisualTrackingPreview, props)))
test('tracking is optional; turning it on never embeds a persistent camera preview', () => {
  assert.doesNotMatch(render({}), /<video/)
  const html = render({ enabled: true, visual: { status: 'off', verified: false } })
  assert.match(html, /Check framing/)
  assert.doesNotMatch(html, /<video|<canvas/)
})
test('verified tracking stays hidden and reports readiness without invented coaching', () => {
  const html = render({ enabled: true, visual: { status: 'tracking', verified: true, framing: { ok: true } } })
  assert.match(html, /preview hidden/)
  assert.match(html, /role="status"/)
  assert.doesNotMatch(html, /<video|<canvas|relaxed|upright|confident|natural gestures|poor|score/i)
})
test('a camera failure offers a framing recheck and never interrupts an active voice reply', () => {
  const visual = { status: 'error', error: 'Camera disconnected.' }
  assert.match(render({ enabled: true, visual }), /Retry framing/)
  const recording = render({ enabled: true, visual, recording: true, disabled: true })
  assert.match(recording, /quietly during your reply/)
  assert.doesNotMatch(recording, /Camera disconnected|role="alert"/)
  assert.match(recording, /disabled/)
})

test('recorded replies provide inline practice advice without a separate section or measurements', () => {
  const html = renderSummary({ version: 1, status: 'measured', faceVisiblePercent: 100, handsVisiblePercent: 0, handMovement: 'unobserved', facialMovement: 'little' })
  assert.match(html, /hands.*view.*gesture/i)
  assert.doesNotMatch(html, /<section|<h4|<details|Measurements|100%|Body language|Hands not visible/i)
  assert.doesNotMatch(html, /poor|confident|relaxed|upright/i)
})
test('experimental adequacy labels and raw tracking values are never shown', () => {
  const html = renderSummary({ version: 1, status: 'measured', faceVisiblePercent: 95, handsVisiblePercent: 70, handMovement: 'observed', handMovementRatio: .45, facialMovement: 'observed', facialExpressionRange: .3 })
  assert.doesNotMatch(html, /Experimental|engaged|developing|95%|70%|Measurements/i)
  assert.doesNotMatch(html, /poor|confident|relaxed|upright/i)
})
test('an insufficiently measured reply shows no adequacy estimate', () => {
  assert.doesNotMatch(renderSummary({ version: 1, status: 'insufficient' }), /Experimental|engaged|developing/)
})
test('short or failed visual capture shows explicit feedback instead of disappearing', () => {
  assert.match(renderSummary({ version: 1, status: 'insufficient' }), /tracking.*too brief/i)
  assert.equal(renderSummary(null), '')
})
test('a skipped framing result shows its saved reason without measurements or an adequacy estimate', () => {
  const html = renderToStaticMarkup(React.createElement(Summary, { omission: { reason: 'your shoulders moved outside the guide' } }))
  assert.match(html, /Camera feedback wasn’t used for this reply/)
  assert.match(html, /shoulders moved outside/)
  assert.doesNotMatch(html, /Experimental|engaged|developing|tracked frames/)
})
