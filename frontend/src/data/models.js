export const DEFAULT_MODEL = 'openrouter/free'

const UTILITY_MODEL_PATTERN =
  /embed|rerank|guard|moderat|whisper|tts|lyria|audio-only|ocr/i

export const MODEL_GROUPS = [
  {
    label: 'Auto & Flagship',
    models: [
      {
        id: 'openrouter/free',
        label: 'Auto Router (200K)',
        shortLabel: 'Auto Router',
        provider: 'OpenRouter',
        context: '200K',
        contextLength: 200000,
        specialty: 'Smart fallback',
      },
      {
        id: '~z-ai/glm-latest:free',
        label: 'GLM Latest (1M)',
        shortLabel: 'GLM Latest',
        provider: 'Z.ai',
        context: '1M',
        contextLength: 1048576,
        specialty: 'Flagship',
      },
      {
        id: 'z-ai/glm-5.3:free',
        label: 'GLM 5.3 · Top Quality (1M)',
        shortLabel: 'GLM 5.3',
        provider: 'Z.ai',
        context: '1M',
        contextLength: 1048576,
        specialty: 'Top quality',
      },
    ],
  },
  {
    label: 'Reasoning & Coding',
    models: [
      {
        id: 'prime-intellect/intellect-4:free',
        label: 'INTELLECT-4 · Reasoning (1M)',
        shortLabel: 'INTELLECT-4',
        provider: 'Prime Intellect',
        context: '1M',
        contextLength: 1048576,
        specialty: 'Reasoning',
      },
      {
        id: 'nvidia/nemotron-3-ultra-550b-a55b:free',
        label: 'Nemotron 3 Ultra · Reasoning (1M)',
        shortLabel: 'Nemotron 3 Ultra',
        provider: 'NVIDIA',
        context: '1M',
        contextLength: 1000000,
        specialty: 'Deep analysis',
      },
      {
        id: '~recursive/flint-latest:free',
        label: 'Flint Latest · Coding (262K)',
        shortLabel: 'Flint Latest',
        provider: 'Recursive',
        context: '262K',
        contextLength: 262144,
        specialty: 'Coding',
      },
      {
        id: 'recursive/flint-v1.1:free',
        label: 'Flint 1.1 · Coding Agent (262K)',
        shortLabel: 'Flint 1.1',
        provider: 'Recursive',
        context: '262K',
        contextLength: 262144,
        specialty: 'Coding agent',
      },
      {
        id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
        label: 'Nemotron 3 Nano Omni · Reasoning (256K)',
        shortLabel: 'Nemotron 3 Nano',
        provider: 'NVIDIA',
        context: '256K',
        contextLength: 256000,
        specialty: 'Reasoning',
      },
    ],
  },
  {
    label: 'All-Rounder & Fast',
    models: [
      {
        id: 'google/gemma-4-31b-it:free',
        label: 'Gemma 4 31B · All-Rounder (262K)',
        shortLabel: 'Gemma 4 31B',
        provider: 'Google',
        context: '262K',
        contextLength: 262144,
        specialty: 'All-rounder',
      },
      {
        id: 'google/gemma-4-26b-a4b-it:free',
        label: 'Gemma 4 26B · Fast MoE (262K)',
        shortLabel: 'Gemma 4 26B',
        provider: 'Google',
        context: '262K',
        contextLength: 262144,
        specialty: 'Fast MoE',
      },
      {
        id: 'nvidia/nemotron-3.5-lightning:free',
        label: 'Nemotron 3.5 Lightning · Fast (1M)',
        shortLabel: 'Nemotron 3.5 Lightning',
        provider: 'NVIDIA',
        context: '1M',
        contextLength: 1000000,
        specialty: 'Fast',
      },
      {
        id: 'scaledown/toolcall:free',
        label: 'ScaleDown Toolcall (1M)',
        shortLabel: 'ScaleDown Toolcall',
        provider: 'ScaleDown',
        context: '1M',
        contextLength: 1000000,
        specialty: 'Structured',
      },
      {
        id: 'scaledown/toolcall-fast:free',
        label: 'ScaleDown Toolcall Fast (100K)',
        shortLabel: 'ScaleDown Fast',
        provider: 'ScaleDown',
        context: '100K',
        contextLength: 100000,
        specialty: 'Ultra-fast',
      },
    ],
  },
  {
    label: 'Vision & Lightweight',
    models: [
      {
        id: 'nvidia/nemotron-3.5-super-vl:free',
        label: 'Nemotron 3.5 Super VL · Vision & Docs (1M)',
        shortLabel: 'Nemotron 3.5 VL',
        provider: 'NVIDIA',
        context: '1M',
        contextLength: 1000000,
        specialty: 'Vision & docs',
      },
      {
        id: 'liquid/lfm-3-1.7b:free',
        label: 'LFM3 1.7B · Ultra-Light (262K)',
        shortLabel: 'LFM3 1.7B',
        provider: 'LiquidAI',
        context: '262K',
        contextLength: 262144,
        specialty: 'Ultra-light',
      },
    ],
  },
]

export const MODELS = MODEL_GROUPS.flatMap((group) =>
  group.models.map((m) => ({ ...m, group: group.label })),
)

const MODEL_BY_ID = new Map(MODELS.map((m) => [m.id, m]))

export function getValidModelId(id, catalog = MODELS) {
  if (typeof id !== 'string' || !id.trim()) return DEFAULT_MODEL
  if (catalog.some((m) => m.id === id) || MODEL_BY_ID.has(id)) return id
  return DEFAULT_MODEL
}

export function getModelMeta(id, catalog = MODELS) {
  return (
    catalog.find((m) => m.id === id) ||
    MODEL_BY_ID.get(id) ||
    MODEL_BY_ID.get(DEFAULT_MODEL)
  )
}

function formatContextLabel(length) {
  const num = Number(length)
  if (!Number.isFinite(num) || num <= 0) return ''
  if (num >= 1_000_000) return `${Math.round(num / 1_000_000)}M`
  if (num >= 1000) return `${Math.round(num / 1000)}K`
  return String(num)
}

function formatProviderName(modelId) {
  const raw = String(modelId || '')
    .replace(/^~/, '')
    .split('/')[0]
  if (!raw) return 'OpenRouter'
  const map = {
    openrouter: 'OpenRouter',
    'z-ai': 'Z.ai',
    nvidia: 'NVIDIA',
    google: 'Google',
    recursive: 'Recursive',
    liquid: 'LiquidAI',
    'prime-intellect': 'Prime Intellect',
    scaledown: 'ScaleDown',
    'meta-llama': 'Meta',
    deepseek: 'DeepSeek',
    qwen: 'Qwen',
    mistralai: 'Mistral',
  }
  return map[raw.toLowerCase()] || raw
}

function normalizeOpenRouterEntry(entry) {
  const id = String(entry?.id || '').trim()
  if (!id || UTILITY_MODEL_PATTERN.test(id)) return null
  const isFree =
    id === 'openrouter/free' ||
    id.endsWith(':free') ||
    (Number(entry?.pricing?.prompt) === 0 && Number(entry?.pricing?.completion) === 0)
  if (!isFree) return null

  const contextLength = Number(entry?.context_length ?? entry?.contextLength) || 0
  const context = entry?.context || formatContextLabel(contextLength)
  const cleanName = String(entry?.shortLabel || entry?.name || entry?.label || id)
    .replace(/^[^:]+:\s*/, '')
    .replace(/\s*\(free\)\s*$/i, '')
    .trim()

  return {
    id,
    label: context ? `${cleanName} (${context})` : cleanName,
    shortLabel: cleanName,
    provider: entry?.provider || formatProviderName(id),
    context,
    contextLength,
    specialty: 'Free live',
    group: 'Live Free Models',
  }
}

export function mergeModelCatalog(staticList, liveList) {
  if (!Array.isArray(liveList) || liveList.length === 0) return staticList
  const seen = new Set(staticList.map((m) => m.id))
  const extras = []

  for (const raw of liveList) {
    const normalized = normalizeOpenRouterEntry(raw)
    if (!normalized || seen.has(normalized.id)) continue
    seen.add(normalized.id)
    extras.push(normalized)
  }

  return extras.length > 0 ? [...staticList, ...extras] : staticList
}

export function groupModels(catalog) {
  const groups = new Map()
  for (const model of catalog) {
    const key = model.group || 'Live Free Models'
    const bucket = groups.get(key) || []
    bucket.push(model)
    groups.set(key, bucket)
  }
  return Array.from(groups.entries()).map(([label, models]) => ({ label, models }))
}

export async function fetchLiveFreeModels(apiBase) {
  const tryFetch = async (url, timeoutMs = 8000) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetch(url, { signal: controller.signal, cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } finally {
      clearTimeout(timer)
    }
  }

  // Prefer backend cached endpoint first
  if (apiBase) {
    try {
      const payload = await tryFetch(`${apiBase}/api/models`)
      if (Array.isArray(payload?.models) && payload.models.length > 0) {
        return {
          models: mergeModelCatalog(MODELS, payload.models),
          synced: true,
          source: payload.source || 'live',
        }
      }
    } catch {
      // Fall through to direct OpenRouter endpoint
    }
  }

  // Fallback directly to OpenRouter public models API
  try {
    const payload = await tryFetch('https://openrouter.ai/api/v1/models')
    if (Array.isArray(payload?.data) && payload.data.length > 0) {
      return {
        models: mergeModelCatalog(MODELS, payload.data),
        synced: true,
        source: 'openrouter',
      }
    }
  } catch {
    // Graceful fallback to static curated list
  }

  return {
    models: MODELS,
    synced: false,
    source: 'static',
  }
}
