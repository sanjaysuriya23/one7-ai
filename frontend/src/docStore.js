const DB_NAME = 'one7_ai_docs_db'
const STORE_NAME = 'chat_docs'
const DB_VERSION = 1

const memoryStore = new Map()
let dbPromise = null

function canUseIndexedDb() {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined'
  } catch {
    return false
  }
}

function openDb() {
  if (!canUseIndexedDb()) return Promise.resolve(null)
  if (dbPromise) return dbPromise

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'chatId' })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
      request.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })

  return dbPromise
}

function normalizeDocs(docs) {
  if (!Array.isArray(docs)) return []
  const seen = new Set()
  const result = []
  for (const doc of docs) {
    if (!doc || typeof doc.text !== 'string' || !doc.text.trim()) continue
    const name = String(doc.name || 'attachment').slice(0, 120)
    const key = `${name}:${doc.text.length}:${doc.text.slice(0, 80)}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push({
      id: typeof doc.id === 'string' && doc.id ? doc.id : `${name}-${doc.text.length}`,
      name,
      type: 'document',
      text: doc.text,
      size: typeof doc.size === 'number' ? doc.size : doc.text.length,
    })
  }
  return result
}

export async function saveChatDocs(chatId, docs) {
  if (!chatId) return []
  const normalized = normalizeDocs(docs)
  if (normalized.length === 0) return []

  const existing = memoryStore.get(chatId) || []
  const merged = normalizeDocs([...existing, ...normalized])
  memoryStore.set(chatId, merged)

  const db = await openDb()
  if (!db) return merged

  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      store.put({ chatId, docs: merged, updatedAt: Date.now() })
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    } catch {
      resolve()
    }
  })

  return merged
}

export async function replaceChatDocs(chatId, docs) {
  if (!chatId) return []
  const normalized = normalizeDocs(docs)
  if (normalized.length === 0) {
    await deleteChatDocs(chatId)
    return []
  }

  memoryStore.set(chatId, normalized)
  const db = await openDb()
  if (!db) return normalized

  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      store.put({ chatId, docs: normalized, updatedAt: Date.now() })
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    } catch {
      resolve()
    }
  })

  return normalized
}

export async function getChatDocs(chatId) {
  if (!chatId) return []
  const cached = memoryStore.get(chatId)
  if (cached && cached.length > 0) return cached

  const db = await openDb()
  if (!db) return []

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const store = tx.objectStore(STORE_NAME)
      const req = store.get(chatId)
      req.onsuccess = () => {
        const docs = normalizeDocs(req.result?.docs)
        if (docs.length > 0) {
          memoryStore.set(chatId, docs)
        }
        resolve(docs)
      }
      req.onerror = () => resolve([])
    } catch {
      resolve([])
    }
  })
}

export async function deleteChatDocs(chatId) {
  if (!chatId) return
  memoryStore.delete(chatId)

  const db = await openDb()
  if (!db) return

  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(chatId)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    } catch {
      resolve()
    }
  })
}

export async function clearAllChatDocs() {
  memoryStore.clear()

  const db = await openDb()
  if (!db) return

  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    } catch {
      resolve()
    }
  })
}
