// Web demo only: a minimal stand-in for the chrome.* APIs the extension uses,
// so the same app and background logic run as a normal web page.
const PREFIX = 'yipyip:'
const listeners = set => ({ addListener: fn => set.add(fn), removeListener: fn => set.delete(fn), hasListener: fn => set.has(fn) })
const noop = async () => {}

const changeListeners = new Set()
const read = key => {
  const raw = localStorage.getItem(PREFIX + key)
  return raw === null ? undefined : JSON.parse(raw)
}
const keysOf = keys => keys == null
  ? Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).map(k => k.slice(PREFIX.length))
  : typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys)

const local = {
  async get(keys) {
    const result = {}
    for (const key of keysOf(keys)) {
      const value = read(key) ?? (keys && typeof keys === 'object' && !Array.isArray(keys) ? keys[key] : undefined)
      if (value !== undefined) result[key] = value
    }
    return result
  },
  async set(items) {
    const changes = {}
    for (const [key, newValue] of Object.entries(items)) {
      changes[key] = { oldValue: read(key), newValue }
      localStorage.setItem(PREFIX + key, JSON.stringify(newValue))
    }
    changeListeners.forEach(fn => fn(changes, 'local'))
  },
  async remove(keys) {
    for (const key of keysOf(keys)) localStorage.removeItem(PREFIX + key)
  },
}

const messageListeners = new Set()
const RUNTIME_ID = 'yipyip-web'
// Mirrors chrome.runtime.sendMessage: the first listener that returns true answers via respond().
function sendMessage(message) {
  return new Promise((resolve, reject) => {
    let answered = false
    const respond = value => { if (!answered) { answered = true; resolve(value) } }
    try {
      for (const fn of messageListeners) fn(message, { id: RUNTIME_ID }, respond)
    } catch (error) { reject(error) }
  })
}

const alarmListeners = new Set()
const alarms = new Map()

globalThis.chrome = {
  storage: { local, onChanged: listeners(changeListeners) },
  runtime: {
    id: RUNTIME_ID,
    sendMessage,
    getURL: path => new URL(`/${path}`, location.origin).href,
    onMessage: listeners(messageListeners),
    onInstalled: listeners(new Set()),
    onStartup: listeners(new Set()),
  },
  alarms: {
    async get(name) { return alarms.get(name)?.alarm },
    async create(name, { periodInMinutes = 1 } = {}) {
      clearInterval(alarms.get(name)?.timer)
      const alarm = { name, periodInMinutes }
      alarms.set(name, { alarm, timer: setInterval(() => alarmListeners.forEach(fn => fn(alarm)), periodInMinutes * 60000) })
    },
    async clear(name) { clearInterval(alarms.get(name)?.timer); return alarms.delete(name) },
    onAlarm: listeners(alarmListeners),
  },
  // Extension-only UI surfaces do nothing on the web.
  sidePanel: { setOptions: noop, setPanelBehavior: noop, open: noop },
  action: { setBadgeText: noop, setIcon: noop, setBadgeBackgroundColor: noop },
}
