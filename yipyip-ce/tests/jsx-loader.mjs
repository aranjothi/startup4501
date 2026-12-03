// Registered via --import so test files can `import` .jsx components directly
// (and plain .css side-effect imports don't error), instead of each test
// bundling its subject through esbuild into a throwaway file. Node's test
// coverage can only attribute lines to files it loads itself, so direct
// imports are what make component coverage visible at all.
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { transformSync } from 'esbuild'
import { JSDOM } from 'jsdom'

// react-dom feature-detects a DOM at its OWN import time (`typeof window`),
// so these globals must exist before any test file gets a chance to import
// it — hence installing them here, in the loader that's --import'ed before
// every test file, rather than lazily from a test helper.
const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://example.com/' })
for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'getComputedStyle', 'DOMException']) {
  if (dom.window[key] !== undefined) Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true })
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
// jsdom doesn't implement these; components call them without feature-detecting.
dom.window.Element.prototype.scrollIntoView ??= () => {}
dom.window.HTMLMediaElement.prototype.play ??= () => Promise.resolve()
dom.window.HTMLMediaElement.prototype.pause ??= () => {}
// jsdom implements no rendering loop at all, so there's no real frame timing to hook into.
globalThis.requestAnimationFrame ??= callback => setTimeout(() => callback(Date.now()), 16)
globalThis.cancelAnimationFrame ??= id => clearTimeout(id)
// jsdom never lays out the page, so every element's rects are always empty;
// components that filter on "is this actually visible" (e.g. a focus trap
// skipping collapsed elements) would see nothing as visible. Treat
// everything as visible by default — tests that need the opposite can still
// override getClientRects on that one element.
dom.window.Element.prototype.getClientRects = function () { return this.__hiddenForTest ? [] : [{}] }

registerHooks({
  // Source files import './Foo' without an extension, relying on the bundler
  // to probe for it; Node's own resolver does not, so probe it here instead.
  resolve(specifier, context, nextResolve) {
    if (!specifier.startsWith('.')) return nextResolve(specifier, context)
    try { return nextResolve(specifier, context) }
    catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' && error.code !== 'ERR_UNSUPPORTED_DIR_IMPORT') throw error
      for (const ext of ['.jsx', '.js']) {
        try { return nextResolve(specifier + ext, context) } catch { /* try the next extension */ }
      }
      throw error
    }
  },
  load(url, context, nextLoad) {
    // Module mocking (--experimental-test-module-mocks) can decorate URLs
    // with its own query/hash for bookkeeping, even for specifiers nothing
    // mocked, so match against the clean path rather than the raw string.
    const clean = url.split('?')[0].split('#')[0]
    if (clean.endsWith('.jsx')) {
      const path = fileURLToPath(clean)
      const { code } = transformSync(readFileSync(path, 'utf8'), {
        loader: 'jsx', jsx: 'automatic', format: 'esm', sourcefile: path, sourcemap: 'inline', sourcesContent: false,
      })
      return { format: 'module', source: code, shortCircuit: true }
    }
    if (clean.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true }
    if (clean.endsWith('.png')) return { format: 'module', source: "export default 'test-image.png'", shortCircuit: true }
    return nextLoad(url, context)
  },
})
