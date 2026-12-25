import { supabase } from '../../lib/supabase'
import { isValidUuid } from '../../lib/chatSync'

export const MEMORIES_STORAGE_KEY = 'one7_ai_memories_v1'
export const MEMORY_ENABLED_STORAGE_KEY = 'one7_ai_memory_enabled_v1'

export function loadMemoriesLocal() {
  try {
    const raw = localStorage.getItem(MEMORIES_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((m) => m && typeof m.id === 'string' && typeof m.content === 'string')
      .map((m) => ({
        id: m.id,
        content: m.content.trim().slice(0, 240),
        category: typeof m.category === 'string' ? m.category : 'general',
        enabled: m.enabled !== false,
        updatedAt: typeof m.updatedAt === 'number' ? m.updatedAt : Date.now(),
      }))
      .filter((m) => m.content.length > 0)
  } catch {
    return []
  }
}

export function saveMemoriesLocal(memories) {
  try {
    localStorage.setItem(
      MEMORIES_STORAGE_KEY,
      JSON.stringify(Array.isArray(memories) ? memories : []),
    )
  } catch {
    // Ignore storage quota errors
  }
}

export function loadMemoryEnabledLocal() {
  try {
    const raw = localStorage.getItem(MEMORY_ENABLED_STORAGE_KEY)
    if (raw === null) return true
    return raw !== 'false'
  } catch {
    return true
  }
}

export function saveMemoryEnabledLocal(enabled) {
  try {
    localStorage.setItem(MEMORY_ENABLED_STORAGE_KEY, enabled ? 'true' : 'false')
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchCloudMemories(userId) {
  if (!supabase || !userId) return { data: [], error: null, unavailable: false }
  try {
    const { data, error } = await supabase
      .from('memories')
      .select('id, content, category, enabled, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })

    if (error) {
      return { data: [], error, unavailable: true }
    }

    const mapped = (data || []).map((row) => ({
      id: row.id,
      content: row.content || '',
      category: row.category || 'general',
      enabled: row.enabled !== false,
      updatedAt: row.updated_at ? Date.parse(row.updated_at) : Date.now(),
    }))
    return { data: mapped, error: null, unavailable: false }
  } catch (err) {
    return { data: [], error: err, unavailable: true }
  }
}

export async function upsertCloudMemory(userId, memory) {
  if (!supabase || !userId || !memory || !isValidUuid(memory.id)) return { error: null }
  try {
    const { error } = await supabase.from('memories').upsert(
      {
        id: memory.id,
        user_id: userId,
        content: memory.content,
        category: memory.category || 'general',
        enabled: memory.enabled !== false,
        updated_at: new Date(memory.updatedAt || Date.now()).toISOString(),
      },
      { onConflict: 'id' },
    )
    return { error }
  } catch (err) {
    return { error: err }
  }
}

export async function deleteCloudMemory(userId, memoryId) {
  if (!supabase || !userId || !isValidUuid(memoryId)) return { error: null }
  try {
    const { error } = await supabase
      .from('memories')
      .delete()
      .eq('id', memoryId)
      .eq('user_id', userId)
    return { error }
  } catch (err) {
    return { error: err }
  }
}
