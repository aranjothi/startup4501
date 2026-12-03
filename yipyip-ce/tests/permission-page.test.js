import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

globalThis.location = { search: '?id=test-id&audio=true&video=false' }
// The shared jsdom document (installed by jsx-loader.mjs) has no #root element, so the
// module's own createRoot-on-import guard stays a no-op here.
const { PermissionPage, requestPermission } = await import('../src/media/PermissionPage.jsx')

test('without an id or any requested device, the request is refused before opening a channel', () => {
  let error
  let openedChannel = false
  const openChannel = () => { openedChannel = true; return { postMessage() {}, close() {} } }
  requestPermission({ id: '', audio: true, video: false, label: 'Microphone' }, { setError: value => { error = value }, openChannel })
  assert.equal(error, 'Open device access from a YipYip lesson.')
  assert.equal(openedChannel, false)
  requestPermission({ id: 'x', audio: false, video: false, label: 'Microphone' }, { setError: value => { error = value }, openChannel })
  assert.equal(openedChannel, false)
})
test('granted access posts a status to the matching channel and stops every track without recording', async () => {
  const stopped = []
  const posted = []
  const cleanup = requestPermission({ id: 'abc', audio: true, video: false, label: 'Microphone' }, {
    setError: () => assert.fail('should not error on a granted request'),
    getUserMedia: async () => ({ getTracks: () => [{ stop: () => stopped.push(true) }, { stop: () => stopped.push(true) }] }),
    openChannel: name => { assert.equal(name, 'yipyip-media-abc'); return { postMessage: message => posted.push(message), close() {} } },
  })
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.deepEqual(posted, [{ id: 'abc', status: 'granted' }])
  assert.deepEqual(stopped, [true, true])
  cleanup()
})
test('a denied request reports a readable error and posts the failure, never granting silently', async () => {
  const denied = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })
  const posted = []
  let error
  requestPermission({ id: 'xyz', audio: true, video: false, label: 'Microphone' }, {
    setError: value => { error = value },
    getUserMedia: async () => { throw denied },
    openChannel: () => ({ postMessage: message => posted.push(message), close() {} }),
  })
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.match(error, /wasn.t allowed/)
  assert.deepEqual(posted, [{ id: 'xyz', status: 'error', name: 'NotAllowedError', message: 'Permission denied' }])
})
test('cleanup suppresses a late result from reaching an unmounted request, and closes the channel', async () => {
  let closed = false
  const posted = []
  const cleanup = requestPermission({ id: 'late', audio: true, video: false, label: 'Microphone' }, {
    setError: () => assert.fail('should not run after cleanup'),
    getUserMedia: () => new Promise(resolve => setTimeout(() => resolve({ getTracks: () => [] }), 5)),
    openChannel: () => ({ postMessage: message => posted.push(message), close: () => { closed = true } }),
  })
  cleanup()
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.deepEqual(posted, [])
  assert.equal(closed, true)
})
test('the page renders the requested device label, icon, and default prompt before any result arrives', () => {
  const html = renderToStaticMarkup(React.createElement(PermissionPage))
  assert.match(html, /Microphone access/)
  assert.match(html, /Choose Allow or Block/)
  assert.match(html, />Cancel</)
})
