// Vite owns only the backend it starts. A separately started backend stays running.
export async function startPreviewBackend(apiUrl, { log = console.log } = {}) {
  const url = new URL(apiUrl)
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const external = { owned: false, close: async () => {} }
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '::1'].includes(host)) {
    log(`Using AI backend at ${url.origin}`)
    return external
  }
  const { createServer } = await import('../server/index.js')
  const { server } = createServer()
  const connections = new Set()
  server.on('connection', socket => {
    connections.add(socket)
    socket.once('close', () => connections.delete(socket))
  })
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(Number(url.port || 80), host, () => { server.removeListener('error', reject); resolve() })
    })
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error
    let running = false
    try {
      const response = await fetch(new URL('/api/health', url), {
        headers: { Origin: 'http://localhost:4173' }, signal: AbortSignal.timeout(2000),
      })
      running = response.ok && (await response.json()).service === 'yipyip'
    } catch { /* Report the occupied port below without changing its process. */ }
    if (!running) throw new Error(`AI backend port ${url.port || 80} is already in use. If this is an older YipYip backend, restart it to update; otherwise free the port or set VITE_AI_SERVER_URL.`)
    log(`Using running YipYip backend at ${url.origin}`)
    return external
  }
  log(`AI backend started at ${url.origin}`)
  if (!process.env.OPENAI_API_KEY) log('Add OPENAI_API_KEY to .env and restart preview to enable AI.')
  return { owned: true, server, close: async () => {
    if (!server.listening) return
    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve())
      // This also closes voice upgrades, which closeAllConnections excludes.
      for (const socket of connections) socket.destroy()
    })
  } }
}

// Vite creates the replacement server BEFORE closing the old server. Keep a
// process-wide lease across config-module reloads so closing the old preview
// cannot stop a backend still used by its replacement.
const registryKey = Symbol.for('yipyip.preview.backends')
async function acquireBackend(apiUrl) {
  const registry = globalThis[registryKey] ??= new Map()
  let entry = registry.get(apiUrl)
  if (!entry) {
    entry = { users: 0, ready: startPreviewBackend(apiUrl) }
    registry.set(apiUrl, entry)
  }
  entry.users++
  try { await entry.ready }
  catch (error) {
    entry.users--
    if (registry.get(apiUrl) === entry) registry.delete(apiUrl)
    throw error
  }
  let released = false
  return async () => {
    if (released) return
    released = true
    if (--entry.users === 0) {
      registry.delete(apiUrl)
      await (await entry.ready).close()
    }
  }
}

export function previewBackend(apiUrl) {
  // A plugin object can also be reused by an inline Vite config on restart.
  // Vite closes the older instance first, so release leases in that order.
  const leases = []
  return {
    name: 'preview-backend', apply: 'serve',
    async configureServer() { leases.push(await acquireBackend(apiUrl)) },
    async closeBundle() { await leases.shift()?.() },
  }
}
