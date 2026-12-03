import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { mount, act } from './mount.js'

let callbacks, recording = false, stopped = 0, latest
function sample(timestamp, good = true) {
  const face = Array.from({ length: 478 }, () => ({ x: .5, y: .25 }))
  face[10] = { x: .5, y: .13 }; face[152] = { x: .5, y: .37 }
  face[234] = { x: .4, y: .25 }; face[454] = { x: .6, y: .25 }
  const pose = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: .99 }))
  for (const [i, x, y] of [[11, .28, .56], [12, .72, .56], [23, .36, .87], [24, .64, .87]]) pose[i] = { x, y, visibility: .99 }
  return { timestamp, faceLandmarks: [face], poseLandmarks: good ? [pose] : [], handLandmarks: [] }
}
test('verified background tracking keeps summaries local, withholds an invalid reply, and resets when disabled', async t => {
  let now = 0
  t.mock.method(performance, 'now', () => now)
  t.mock.module('../src/visual/capture.js', { namedExports: { startVisualCapture: options => {
    callbacks = options; options.onState({ status: 'ready', error: '', handsVisible: null, videoWidth: 640, videoHeight: 480 })
    return { attach() {}, setRecording(value) { recording = value }, stop() { stopped++ } }
  } } })
  const { useVisualFeedback } = await import('../src/visual/useVisualFeedback.js')
  function Subject({ enabled }) { latest = useVisualFeedback(enabled); return null }
  const mounted = await mount(React.createElement(Subject, { enabled: true }))
  t.after(mounted.unmount)
  const observe = (time, good = true) => {
    now = time
    act(() => { const value = sample(time, good); callbacks.onObservation(value); if (recording) callbacks.onSample(value) })
  }
  for (let time = 0; time <= 1800; time += 200) observe(time)
  assert.equal(latest.phase, 'ready')
  assert.equal(latest.verified, false)
  act(() => assert.equal(latest.confirmFraming(), true))
  assert.equal(latest.verified, true)
  assert.equal(latest.takeFramingResult(), null)
  act(() => latest.onVoiceStatus('recording'))
  for (let time = 2000; time <= 3400; time += 200) observe(time)
  now = 3600; act(() => latest.onVoiceStatus('transcribing'))
  assert.equal(latest.takeFramingResult().ok, true)
  assert.equal(latest.takeSummary().status, 'measured')
  assert.equal(latest.takeFramingResult().ok, true, 'the reads are independent')
  act(() => latest.onVoiceStatus('recording'))
  observe(3800, false); observe(4400, false); observe(4600)
  now = 4800; act(() => latest.onVoiceStatus('transcribing'))
  assert.equal(latest.takeFramingResult().ok, false)
  assert.match(latest.takeFramingResult().reason, /shoulders/)
  assert.equal(latest.takeSummary(), null, 'invalid framing cannot produce confident movement feedback')
  assert.equal(latest.verified, true, 'framing failure never interrupts the current reply')
  act(() => latest.onVoiceStatus('recording'))
  observe(5000)
  now = 5100; act(() => callbacks.onGap({ reason: 'Camera tracking paused. Return to the lesson.', timestamp: now, immediate: true }))
  observe(5400)
  now = 5600; act(() => latest.onVoiceStatus('transcribing'))
  assert.match(latest.takeFramingResult().reason, /tracking paused while you were speaking/)
  assert.equal(latest.takeSummary(), null)
  mounted.update(React.createElement(Subject, { enabled: false }))
  act(() => latest.onVoiceStatus('recording'))
  act(() => latest.onVoiceStatus('transcribing'))
  assert.equal(latest.takeFramingResult(), null)
  assert.equal(latest.takeSummary(), null)
  assert.equal(stopped, 1)
})
