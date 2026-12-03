// Shared React mounting helper for component tests that need real effects,
// refs, and DOM events (not just static markup). The jsdom window/document
// are installed globally by jsx-loader.mjs, before react-dom ever loads.
// Not a *.test.js file itself, so the test runner glob skips it.
import { act } from 'react'
import { createRoot } from 'react-dom/client'

export async function mount(element, { parent = document.body } = {}) {
  const container = parent.appendChild(document.createElement('div'))
  let root
  act(() => { root = createRoot(container); root.render(element) })
  await act(async () => {}) // flush effects scheduled by the initial render
  return {
    container,
    update: next => act(() => root.render(next)),
    unmount: () => { act(() => root.unmount()); container.remove() },
  }
}

// React patches <input>/<textarea> elements' own value setter to track
// changes; setting `.value` directly reuses that same patched setter in
// jsdom, so controlled fields still need the *native* prototype setter here
// to make React see the change.
export function setInputValue(node, value) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node), 'value').set
  act(() => {
    setter.call(node, value)
    node.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
// assert.equal(document.activeElement, node) is correct but dangerous: on
// failure, Node's assertion diff calls util.inspect on both DOM nodes, which
// can hang for tens of seconds on jsdom's circular, deeply-linked elements.
// Compare by reference directly instead, so a real mismatch fails fast.
export function isFocused(node) { return document.activeElement === node }
export { act }
