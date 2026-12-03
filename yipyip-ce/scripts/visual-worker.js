import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const workerPath = '/mediapipe/vision.worker.js'

// MediaPipe's WASM loader uses importScripts and a global ModuleFactory. Ship
// the same classic IIFE worker in development and production so neither Vite's
// ESM dev imports nor a module-scoped WASM loader changes that contract.
export function visualWorkerAssets() {
  let compiled
  function compile() {
    return build({
      absWorkingDir: root, entryPoints: ['src/visual/vision.worker.js'], bundle: true,
      format: 'iife', platform: 'browser', target: 'es2022', write: false, metafile: true,
    }).then(result => ({
      source: result.outputFiles[0].text,
      inputs: new Set(Object.keys(result.metafile.inputs).map(path => resolve(root, path))),
    }))
  }
  function getBundle() { return compiled ??= compile() }
  return {
    name: 'visual-worker-assets',
    async configResolved() { await getBundle() },
    async buildStart() {
      // The extension's `vite build --watch` also needs to watch this separately
      // emitted worker; its URL is resolved at runtime instead of imported.
      compiled = compile()
      for (const path of (await compiled).inputs) this.addWatchFile(path)
    },
    async configureServer(server) {
      let watched = (await getBundle()).inputs
      server.watcher?.add([...watched])
      server.watcher?.on('change', async path => {
        if (!watched.has(resolve(path))) return
        const previous = compiled
        try {
          compiled = compile()
          watched = (await compiled).inputs
          server.watcher.add([...watched])
          server.ws.send({ type: 'full-reload', path: '*' })
        } catch (error) {
          compiled = previous
          server.config?.logger.error(`Couldn’t refresh camera tracking: ${error.message}`)
        }
      })
      // Match only the public worker URL. Project files and other paths stay
      // under Vite's normal access controls, including traversal-like requests.
      server.middlewares.use(async (request, response, next) => {
        if (request.url?.split('?')[0] !== workerPath) return next()
        try {
          const bundle = await getBundle()
          response.setHeader('Cache-Control', 'no-store')
          response.setHeader('Content-Type', 'application/javascript')
          response.end(bundle.source)
        } catch {
          response.statusCode = 500
          response.end('Camera tracking could not be prepared.')
        }
      })
    },
    async generateBundle() {
      const bundle = await getBundle()
      this.emitFile({ type: 'asset', fileName: workerPath.slice(1), source: bundle.source })
    },
  }
}
