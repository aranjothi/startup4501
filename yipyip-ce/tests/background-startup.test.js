import test from 'node:test'
import assert from 'node:assert/strict'

let onInstalledHandler, onAlarmHandler
const calls = []
globalThis.chrome = {
  runtime: { id: 'yipyip-startup-test', onInstalled: { addListener(fn) { onInstalledHandler = fn } }, onStartup: { addListener() {} }, onMessage: { addListener() {} } },
  storage: { local: {
    get: async () => ({}),
    set: async () => {},
    remove: async (...args) => { calls.push(['remove', ...args]) },
  } },
  alarms: {
    onAlarm: { addListener(fn) { onAlarmHandler = fn } },
    clear: async name => calls.push(['clear', name]),
    get: async () => undefined,
    create: (name, options) => calls.push(['create', name, options]),
  },
  action: { setBadgeText: async () => {}, setIcon: async () => {} },
  sidePanel: { setOptions: async () => {}, setPanelBehavior: async () => {} },
}
await import('../src/background/index.js')

test('installing or starting the extension resets legacy alarms and schedules hunger decay once', async () => {
  // The real listener is `() => { initialize().catch(...) }`, a block body with no return,
  // so there's nothing to await directly; give the fire-and-forget promise a tick to finish.
  onInstalledHandler()
  await new Promise(resolve => setTimeout(resolve, 5))
  assert.ok(calls.some(call => call[0] === 'clear' && call[1] === 'taskComplete'))
  assert.ok(calls.some(call => call[0] === 'clear' && call[1] === 'uiTimerExpiry'))
  assert.ok(calls.some(call => call[0] === 'remove'))
  assert.ok(calls.some(call => call[0] === 'create' && call[1] === 'hungerDecay'))
})
test('an unrelated alarm is ignored, and the hunger-decay alarm persists the decayed pet state', async () => {
  let saved = null
  globalThis.chrome.storage.local.get = async () => ({ userState: { pet: { hunger: 50, mood: 50, lastDecayAt: Date.now() - 60000 } } })
  globalThis.chrome.storage.local.set = async value => { saved = value.userState }
  onAlarmHandler({ name: 'somethingElse' })
  await Promise.resolve()
  assert.equal(saved, null)
  onAlarmHandler({ name: 'hungerDecay' })
  await new Promise(resolve => setTimeout(resolve, 5))
  assert.ok(saved)
  assert.ok(saved.pet.hunger < 50)
})
