/**
 * Browser half: the module-loader factory must return the slots plugin and
 * register the sidebar entry plus the matching main panel key.
 */
import assert from 'node:assert/strict'

let loaded
globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      loaded = definition
    },
  },
}

const React = {
  createElement: () => null,
  useState: () => [undefined, () => {}],
  useEffect: () => {},
  useRef: () => ({ current: null }),
  useCallback: (fn) => fn,
  Fragment: 'fragment',
}

await import('../client.js')

assert.equal(loaded.id, 'dsh-sheets', 'client module id must equal the package name')

const module = loaded.factory((name) => {
  if (name === 'react') return React
  throw new Error(`unexpected client dependency: ${name}`)
})

const registrations = []
const ctx = {
  slots: {
    inject(_ownerKey, callback) {
      callback()
    },
    register(options, component) {
      registrations.push({ options, component })
    },
  },
}

module.apply(ctx)

assert.deepEqual(module.inject, ['slots'], 'client plugin injects slots')
const sidebar = registrations.find((entry) => entry.options.name === 'sidebar.panellist')
const main = registrations.find((entry) => entry.options.name === 'main')
assert.ok(sidebar, 'sidebar entry is registered')
assert.equal(sidebar.options.id, 'sheets', 'sidebar entry id')
assert.equal(typeof sidebar.options.label, 'function', 'sidebar label is a function')
assert.equal(sidebar.options.label(), '表格')
assert.ok(main, 'main panel is registered')
assert.equal(main.options.key, 'sheets', 'main panel key matches the sidebar id')
assert.equal(typeof main.component, 'function', 'main panel component is a function')
assert.equal(typeof sidebar.component, 'function', 'sidebar icon component is a function')

console.log('ok - client registers sidebar entry and main panel')
