const DB_NAME = 'one7_ai_library_db'
const STORE_NAME = 'items'
const DB_VERSION = 1

const memoryCache = new Map()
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
      const req = window.indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return dbPromise
}

function makeId(prefix = 'lib') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export async function listLibraryItems() {
  const db = await openDb()
  if (!db) {
    return Array.from(memoryCache.values()).sort(
      (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
    )
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).getAll()
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? req.result : []
        for (const item of items) {
          if (item?.id) memoryCache.set(item.id, item)
        }
        resolve(items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)))
      }
      req.onerror = () => resolve([])
    } catch {
      resolve([])
    }
  })
}

export async function saveLibraryItem(input) {
  if (!input || !input.kind) return null
  const item = {
    id: input.id || makeId(input.kind),
    kind: input.kind, // 'file' | 'image' | 'flashcards' | 'meeting'
    name: String(input.name || input.title || 'Untitled').trim().slice(0, 120),
    mimeType: String(input.mimeType || '').slice(0, 80),
    text: typeof input.text === 'string' ? input.text : '',
    size: Number(input.size) || 0,
    prompt: typeof input.prompt === 'string' ? input.prompt.slice(0, 600) : '',
    dataUrl: typeof input.dataUrl === 'string' ? input.dataUrl : '',
    cards: Array.isArray(input.cards) ? input.cards : [],
    report: input.report && typeof input.report === 'object' ? input.report : null,
    transcript: typeof input.transcript === 'string' ? input.transcript : '',
    durationSec: Number(input.durationSec) || 0,
    dataAnalysisSummary: input.dataAnalysisSummary || null,
    favorite: Boolean(input.favorite),
    createdAt: Number(input.createdAt) || Date.now(),
  }

  memoryCache.set(item.id, item)
  const db = await openDb()
  if (!db) return item

  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(item)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    } catch {
      resolve()
    }
  })
  return item
}

export async function toggleLibraryFavorite(id) {
  if (!id) return null
  const existing = memoryCache.get(id)
  let target = existing || null

  if (!target) {
    const all = await listLibraryItems()
    target = all.find((x) => x.id === id) || null
  }
  if (!target) return null

  const updated = { ...target, favorite: !target.favorite }
  return saveLibraryItem(updated)
}

export async function deleteLibraryItem(id) {
  if (!id) return
  memoryCache.delete(id)
  const db = await openDb()
  if (!db) return
  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    } catch {
      resolve()
    }
  })
}
