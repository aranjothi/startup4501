// A minimal in-memory IndexedDB stand-in shared by store-level tests. Not a
// *.test.js file itself, so the test runner glob skips it.
export function createFakeIndexedDB() {
  const databases = new Map()
  function storeApi(stores, storeName, pending) {
    const store = stores.get(storeName)
    function req(run) {
      const request = {}
      pending.push(new Promise(done => {
        queueMicrotask(() => {
          try { request.result = run(); request.onsuccess?.() }
          catch (error) { request.error = error; request.onerror?.() }
          done()
        })
      }))
      return request
    }
    return {
      get: key => req(() => store.records.get(key)),
      getAll: () => req(() => [...store.records.values()]),
      put: (value, key) => req(() => { const id = key ?? value[store.keyPath]; store.records.set(id, value); return id }),
      delete: key => req(() => { store.records.delete(key) }),
    }
  }
  return {
    open(name, version) {
      const request = {}
      queueMicrotask(() => {
        const firstOpen = !databases.has(name)
        if (firstOpen) databases.set(name, new Map())
        const stores = databases.get(name)
        const db = {
          createObjectStore(storeName, { keyPath } = {}) { stores.set(storeName, { keyPath, records: new Map() }); return storeApi(stores, storeName, []) },
          transaction(names, mode) {
            const pending = []
            const tx = { objectStore: storeName => storeApi(stores, storeName, pending), oncomplete: null, onerror: null, onabort: null, error: null }
            // Only resolve once every request opened against this transaction has settled, including
            // ones created from inside another request's own onsuccess handler (chained gets/puts).
            queueMicrotask(async () => {
              let settled = -1
              while (settled < pending.length) { settled = pending.length; await Promise.all(pending) }
              tx.oncomplete?.()
            })
            return tx
          },
        }
        request.result = db
        if (firstOpen) request.onupgradeneeded?.({ target: request })
        request.onsuccess?.()
      })
      return request
    },
  }
}
