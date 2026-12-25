const DB_NAME = 'one7_ai_space_db'
const STORE_NAME = 'artifacts'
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

export function inferArtifactType(html, language = 'html') {
  const lower = String(html || '').toLowerCase()
  if (String(language).toLowerCase() === 'svg' || /<svg\b/.test(lower) && !/<button\b|<input\b/.test(lower)) {
    return 'chart'
  }
  if (/flashcard|flip-card|flipcard/.test(lower)) return 'flashcards'
  if (/slide|presentation|deck/.test(lower)) return 'presentation'
  return 'page'
}

export function inferArtifactTitle(html, fallback = 'Saved Space Item') {
  const titleMatch = /<title[^>]*>([^<]{2,60})<\/title>/i.exec(String(html || ''))
  if (titleMatch) return titleMatch[1].trim()
  const h1Match = /<h1[^>]*>([^<]{2,60})<\/h1>/i.exec(String(html || ''))
  if (h1Match) return h1Match[1].trim()
  return fallback
}

export async function listSpaceArtifacts() {
  const db = await openDb()
  if (!db) {
    return Array.from(memoryCache.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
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

export async function saveSpaceArtifact({ title, html, language = 'html', type }) {
  const artifact = {
    id:
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `space-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    title: String(title || inferArtifactTitle(html)).trim().slice(0, 80) || 'Saved Space Item',
    html: String(html || ''),
    language: String(language || 'html').toLowerCase(),
    type: type || inferArtifactType(html, language),
    createdAt: Date.now(),
  }

  memoryCache.set(artifact.id, artifact)
  const db = await openDb()
  if (!db) return artifact

  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(artifact)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    } catch {
      resolve()
    }
  })
  return artifact
}

export async function deleteSpaceArtifact(id) {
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
