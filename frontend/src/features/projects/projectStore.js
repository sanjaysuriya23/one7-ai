import { supabase } from '../../lib/supabase'
import { isValidUuid } from '../../lib/chatSync'
import { deleteChatDocs, getChatDocs, replaceChatDocs } from '../../docStore'

export const PROJECTS_STORAGE_KEY = 'one7_ai_projects_v1'
export const CHAT_PROJECTS_STORAGE_KEY = 'one7_ai_chat_projects_v1'
const PROJECT_BUCKET = 'project-files'

export function projectDocKey(projectId) {
  return `project:${projectId}`
}

export function loadProjectsLocal() {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
      .map((p) => ({
        id: p.id,
        name: p.name.trim().slice(0, 80) || 'Untitled Project',
        description: typeof p.description === 'string' ? p.description.slice(0, 240) : '',
        instructions: typeof p.instructions === 'string' ? p.instructions.slice(0, 1500) : '',
        files: Array.isArray(p.files)
          ? p.files
              .filter((f) => f && typeof f.name === 'string')
              .map((f) => ({
                id: typeof f.id === 'string' ? f.id : crypto.randomUUID(),
                name: f.name.slice(0, 120),
                size: typeof f.size === 'number' ? f.size : 0,
                mimeType: typeof f.mimeType === 'string' ? f.mimeType : '',
                storagePath: typeof f.storagePath === 'string' ? f.storagePath : '',
              }))
          : [],
        updatedAt: typeof p.updatedAt === 'number' ? p.updatedAt : Date.now(),
      }))
  } catch {
    return []
  }
}

export function saveProjectsLocal(projects) {
  try {
    const stripped = (Array.isArray(projects) ? projects : []).map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description || '',
      instructions: p.instructions || '',
      updatedAt: p.updatedAt || Date.now(),
      files: Array.isArray(p.files)
        ? p.files.map((f) => ({
            id: f.id,
            name: f.name,
            size: f.size || 0,
            mimeType: f.mimeType || '',
            storagePath: f.storagePath || '',
          }))
        : [],
    }))
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(stripped))
  } catch {
    // Ignore storage quota errors
  }
}

export function loadChatProjectMap() {
  try {
    const raw = localStorage.getItem(CHAT_PROJECTS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

export function saveChatProjectMap(map) {
  try {
    localStorage.setItem(CHAT_PROJECTS_STORAGE_KEY, JSON.stringify(map || {}))
  } catch {
    // Ignore storage quota errors
  }
}

export async function saveProjectFilesLocal(projectId, docsWithText) {
  return replaceChatDocs(projectDocKey(projectId), docsWithText)
}

export async function getProjectFilesLocal(projectId) {
  if (!projectId) return []
  return getChatDocs(projectDocKey(projectId))
}

export async function deleteProjectFilesLocal(projectId) {
  if (!projectId) return
  return deleteChatDocs(projectDocKey(projectId))
}

export async function fetchCloudProjects(userId) {
  if (!supabase || !userId) return { data: [], error: null, unavailable: false }

  try {
    const { data: projRows, error: projError } = await supabase
      .from('projects')
      .select('id, name, description, instructions, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })

    if (projError) {
      return { data: [], error: projError, unavailable: true }
    }

    if (!projRows || projRows.length === 0) {
      return { data: [], error: null, unavailable: false }
    }

    const projectIds = projRows.map((p) => p.id)
    const { data: fileRows, error: fileError } = await supabase
      .from('project_files')
      .select('id, project_id, name, storage_path, mime_type, size_bytes, extracted_text')
      .in('project_id', projectIds)

    const filesByProject = new Map()
    const textsByProject = new Map()

    if (!fileError && Array.isArray(fileRows)) {
      for (const row of fileRows) {
        const metaList = filesByProject.get(row.project_id) || []
        metaList.push({
          id: row.id,
          name: row.name,
          size: Number(row.size_bytes) || 0,
          mimeType: row.mime_type || '',
          storagePath: row.storage_path || '',
        })
        filesByProject.set(row.project_id, metaList)

        if (typeof row.extracted_text === 'string' && row.extracted_text.trim()) {
          const textList = textsByProject.get(row.project_id) || []
          textList.push({
            id: row.id,
            name: row.name,
            type: 'document',
            text: row.extracted_text,
            size: Number(row.size_bytes) || row.extracted_text.length,
          })
          textsByProject.set(row.project_id, textList)
        }
      }
    }

    // Cache extracted text locally in IndexedDB without wiping existing local-only docs
    for (const [projId, docs] of textsByProject.entries()) {
      const existing = await getProjectFilesLocal(projId)
      if (existing.length === 0 && docs.length > 0) {
        await saveProjectFilesLocal(projId, docs)
      }
    }

    const projects = projRows.map((row) => ({
      id: row.id,
      name: row.name || 'Untitled Project',
      description: row.description || '',
      instructions: row.instructions || '',
      updatedAt: row.updated_at ? Date.parse(row.updated_at) : Date.now(),
      files: filesByProject.get(row.id) || [],
    }))

    return { data: projects, error: null, unavailable: false }
  } catch (err) {
    return { data: [], error: err, unavailable: true }
  }
}

export async function upsertCloudProject(userId, project) {
  if (!supabase || !userId || !project || !isValidUuid(project.id)) return { error: null }
  try {
    const { error } = await supabase.from('projects').upsert(
      {
        id: project.id,
        user_id: userId,
        name: project.name,
        description: project.description || '',
        instructions: project.instructions || '',
        updated_at: new Date(project.updatedAt || Date.now()).toISOString(),
      },
      { onConflict: 'id' },
    )
    return { error }
  } catch (err) {
    return { error: err }
  }
}

export async function deleteCloudProject(userId, projectId) {
  if (!supabase || !userId || !isValidUuid(projectId)) return { error: null }
  try {
    const { error } = await supabase
      .from('projects')
      .delete()
      .eq('id', projectId)
      .eq('user_id', userId)
    return { error }
  } catch (err) {
    return { error: err }
  }
}

export async function uploadCloudProjectFile({ userId, projectId, fileMeta, text, rawFile }) {
  if (!supabase || !userId || !isValidUuid(projectId) || !isValidUuid(fileMeta?.id)) {
    return { storagePath: '' }
  }
  let storagePath = ''
  try {
    if (rawFile) {
      const safeName = String(fileMeta.name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_')
      const candidatePath = `${userId}/${projectId}/${fileMeta.id}-${safeName}`
      const { error: uploadErr } = await supabase.storage
        .from(PROJECT_BUCKET)
        .upload(candidatePath, rawFile, { upsert: true })
      if (!uploadErr) {
        storagePath = candidatePath
      }
    }

    await supabase.from('project_files').upsert(
      {
        id: fileMeta.id,
        project_id: projectId,
        user_id: userId,
        name: fileMeta.name,
        storage_path: storagePath || null,
        mime_type: fileMeta.mimeType || rawFile?.type || 'application/octet-stream',
        size_bytes: fileMeta.size || 0,
        extracted_text: typeof text === 'string' ? text.slice(0, 45000) : '',
      },
      { onConflict: 'id' },
    )
  } catch {
    // Graceful fallback when Supabase migration/bucket is not yet applied
  }
  return { storagePath }
}

export async function deleteCloudProjectFile({ userId, fileId, storagePath }) {
  if (!supabase || !userId) return
  try {
    if (storagePath) {
      await supabase.storage.from(PROJECT_BUCKET).remove([storagePath])
    }
    if (isValidUuid(fileId)) {
      await supabase
        .from('project_files')
        .delete()
        .eq('id', fileId)
        .eq('user_id', userId)
    }
  } catch {
    // Graceful fallback
  }
}
