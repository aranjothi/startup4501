import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { crx } from '@crxjs/vite-plugin'
import manifest from './manifest.json' with { type: 'json' }
import { serverUrl } from './src/lessons/serverUrl.js'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { build as esbuildBuild } from 'esbuild'
import { previewBackend } from './scripts/preview-backend.js'
import { visualWorkerAssets } from './scripts/visual-worker.js'

// Dev-only: supplies Chrome APIs in a regular browser. AI and media stay real
// by default; ?mock=1 enables the deterministic test harness.
function mockBrowserApis() {
  let fixtureCode, watched = new Set()
  async function rebuildFixture() {
    const result = await esbuildBuild({ entryPoints: ['tests/browser-fixture.js'], bundle: true, format: 'iife', write: false, metafile: true, define: { __YIPYIP_LIVE_PREVIEW__: 'true' } })
    fixtureCode = result.outputFiles[0].text
    watched = new Set(Object.keys(result.metafile.inputs).map(path => resolve(path)))
  }
  return {
    name: 'mock-browser-apis',
    async configResolved() { await rebuildFixture() },
    configureServer(server) {
      server.watcher?.add([...watched])
      server.watcher?.on('change', async path => {
        if (!watched.has(resolve(path))) return
        try {
          await rebuildFixture()
          server.watcher.add([...watched])
          server.ws.send({ type: 'full-reload', path: '*' })
        } catch (error) { server.config?.logger.error(`Couldn’t refresh browser support: ${error.message}`) }
      })
      // Production emits these assets at build time; the dev server must serve
      // them too for real camera detection. Only these bundled files are public.
      const assets = new Map([
        ...['face_landmarker.task', 'hand_landmarker.task', 'pose_landmarker_lite.task'].map(name => [`/mediapipe/${name}`, `assets/mediapipe/${name}`]),
        ...['vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'vision_wasm_nosimd_internal.js', 'vision_wasm_nosimd_internal.wasm'].map(name => [`/mediapipe/wasm/${name}`, `node_modules/@mediapipe/tasks-vision/wasm/${name}`]),
      ])
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0]
        const file = assets.get(path)
        if (!file) return next()
        response.setHeader('Content-Type', file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.js') ? 'application/javascript' : 'application/octet-stream')
        response.end(readFileSync(new URL(file, import.meta.url)))
      })
      server.middlewares.use('/test-fixture.js', (request, response) => {
        response.setHeader('Cache-Control', 'no-store')
        response.setHeader('Content-Type', 'application/javascript')
        response.end(fixtureCode)
      })
    },
    transformIndexHtml(html) { return html.replace('<head>', '<head><script src="/test-fixture.js"></script>') },
  }
}

// Only ship the detector assets; retired permission pages stay disconnected.
const workCameraAssets = () => ({
  name: 'work-camera-assets',
  generateBundle() {
    const wasm = 'node_modules/@mediapipe/tasks-vision/wasm/'
    for (const file of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'vision_wasm_nosimd_internal.js', 'vision_wasm_nosimd_internal.wasm']) {
      this.emitFile({ type: 'asset', fileName: `mediapipe/wasm/${file}`, source: readFileSync(new URL(wasm + file, import.meta.url)) })
    }
    for (const model of ['face_landmarker.task', 'hand_landmarker.task', 'pose_landmarker_lite.task']) {
      this.emitFile({ type: 'asset', fileName: `mediapipe/${model}`, source: readFileSync(new URL(`assets/mediapipe/${model}`, import.meta.url)) })
    }
  },
})

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const apiUrl = serverUrl(env.VITE_AI_SERVER_URL)
  return {
  resolve: { alias: mode === 'camera-test' ? [{ find: './faceDetector.js', replacement: fileURLToPath(new URL('tests/work-camera-detector.js', import.meta.url)) }] : mode === 'visual-test' ? [{ find: './detector.js', replacement: fileURLToPath(new URL('tests/visual-detector.js', import.meta.url)) }] : [] },
  publicDir: false,
  build: { assetsInlineLimit: 0, rollupOptions: { input: { main: 'index.html', mediaPermission: 'media-permission.html' } } },
  plugins: [
    react(),
    workCameraAssets(),
    visualWorkerAssets(),
    // crx rewires the page for loading as an unpacked extension; that's not
    // wanted (and actively conflicts with our own HTML injection) when
    // previewing as a plain page, so the two are mutually exclusive.
    ...(mode === 'preview' ? [mockBrowserApis(), previewBackend(apiUrl)] : [crx({ manifest: { ...manifest, host_permissions: [`${apiUrl}/*`] } })]),
  ],
  server: mode === 'preview' ? { port: 4173, strictPort: true } : undefined,
  }
})
