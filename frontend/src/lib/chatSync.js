import { supabase } from './supabase'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isValidUuid(id) {
  return typeof id === 'string' && UUID_RE.test(id)
}

export async function fetchCloudConversations(userId) {
  if (!supabase || !userId) return { data: [], error: null }

  const { data: convRows, error: convError } = await supabase
    .from('conversations')
    .select('id, title, model, updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })

  if (convError) {
    return { data: [], error: convError }
  }

  if (!convRows || convRows.length === 0) {
    return { data: [], error: null }
  }

  const conversationIds = convRows.map((row) => row.id)
  const { data: msgRows, error: msgError } = await supabase
    .from('messages')
    .select('id, conversation_id, role, content, created_at')
    .in('conversation_id', conversationIds)
    .order('created_at', { ascending: true })

  if (msgError) {
    return { data: [], error: msgError }
  }

  const messagesByConv = new Map()
  for (const row of msgRows || []) {
    const bucket = messagesByConv.get(row.conversation_id) || []
    bucket.push({
      id: row.id,
      role: row.role,
      content: row.content || '',
      streaming: false,
    })
    messagesByConv.set(row.conversation_id, bucket)
  }

  const conversations = convRows.map((row) => ({
    id: row.id,
    title: row.title || 'New Chat',
    model: row.model || 'openrouter/free',
    updatedAt: row.updated_at ? Date.parse(row.updated_at) : Date.now(),
    messages: messagesByConv.get(row.id) || [],
  }))

  return { data: conversations, error: null }
}

export async function upsertCloudConversation({ id, userId, title, model, updatedAt }) {
  if (!supabase || !userId || !isValidUuid(id)) return { error: null }

  const { error } = await supabase.from('conversations').upsert(
    {
      id,
      user_id: userId,
      title: title || 'New Chat',
      model: model || 'openrouter/free',
      updated_at: new Date(updatedAt || Date.now()).toISOString(),
    },
    { onConflict: 'id' },
  )

  if (error) {
    console.warn('[ONE7 AI] Failed to upsert cloud conversation:', error.message)
  }
  return { error }
}

export async function updateCloudConversation({ id, userId, title, model, updatedAt }) {
  if (!supabase || !userId || !isValidUuid(id)) return { error: null }

  const patch = {
    updated_at: new Date(updatedAt || Date.now()).toISOString(),
  }
  if (typeof title === 'string') patch.title = title
  if (typeof model === 'string') patch.model = model

  const { error } = await supabase
    .from('conversations')
    .update(patch)
    .eq('id', id)
    .eq('user_id', userId)

  if (error) {
    console.warn('[ONE7 AI] Failed to update cloud conversation:', error.message)
  }
  return { error }
}

export async function insertCloudMessage({ id, conversationId, role, content }) {
  if (!supabase || !isValidUuid(conversationId) || !isValidUuid(id)) {
    return { error: null }
  }

  const { error } = await supabase.from('messages').insert({
    id,
    conversation_id: conversationId,
    role,
    content,
  })

  if (error) {
    console.warn('[ONE7 AI] Failed to insert cloud message:', error.message)
  }
  return { error }
}

export async function deleteCloudConversation(conversationId, userId) {
  if (!supabase || !userId || !isValidUuid(conversationId)) return { error: null }

  const { error } = await supabase
    .from('conversations')
    .delete()
    .eq('id', conversationId)
    .eq('user_id', userId)

  if (error) {
    console.warn('[ONE7 AI] Failed to delete cloud conversation:', error.message)
  }
  return { error }
}

export async function clearAllCloudConversations(userId) {
  if (!supabase || !userId) return { error: null }

  const { error } = await supabase
    .from('conversations')
    .delete()
    .eq('user_id', userId)

  if (error) {
    console.warn('[ONE7 AI] Failed to clear cloud conversations:', error.message)
  }
  return { error }
}
