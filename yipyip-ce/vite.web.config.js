// Web demo build: the extension app as a normal site (no crx plugin). Output: dist-web/.
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { serverUrl } from './src/lessons/serverUrl.js'
import { visualWorkerAssets } from './scripts/visual-worker.js'

const mediapipeAssets = () => ({
  name: 'mediapipe-assets',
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
  serverUrl(loadEnv(mode, process.cwd(), 'VITE_').VITE_AI_SERVER_URL) // fail fast on a bad URL
  return {
    publicDir: false,
    build: { outDir: 'dist-web', assetsInlineLimit: 0, rollupOptions: { input: 'web.html' } },
    plugins: [react(), mediapipeAssets(), visualWorkerAssets()],
  }
})
