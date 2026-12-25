export const DEFAULT_MODEL = 'groq:openai/gpt-oss-120b'

export const FALLBACK_OPENROUTER_MODEL = 'nvidia/nemotron-3.5-super-vl:free'

export const MODEL_GROUPS = [
  {
    label: 'Ultra-Fast',
    models: [
      {
        id: 'groq:openai/gpt-oss-20b',
        label: 'GPT-OSS 20B',
        shortLabel: 'GPT-OSS 20B',
        provider: 'Groq LPU',
        speed: '1,000 tok/s',
        context: '131K',
        contextLength: 131072,
        specialty: 'Everyday Fast',
        capabilities: { vision: false, reasoning: true, fast: true },
        quota5h: 150000,
      },
      {
        id: 'groq:openai/gpt-oss-120b',
        label: 'GPT-OSS 120B',
        shortLabel: 'GPT-OSS 120B',
        provider: 'Groq LPU',
        speed: '500 tok/s',
        context: '131K',
        contextLength: 131072,
        specialty: 'Flagship Reasoning',
        capabilities: { vision: false, reasoning: true, fast: true },
        quota5h: 50000,
      },
      {
        id: 'groq:qwen/qwen3.8-27b',
        label: 'Qwen 3.8 27B',
        shortLabel: 'Qwen 3.8 27B',
        provider: 'Groq LPU',
        speed: '450 tok/s',
        context: '131K',
        contextLength: 131072,
        specialty: 'Coding & Accuracy',
        capabilities: { vision: true, reasoning: true, fast: true },
        quota5h: 100000,
      },
    ],
  },
  {
    label: 'Long-Context Open Source',
    models: [
      {
        id: 'nvidia/nemotron-3.5-super-vl:free',
        label: 'Nemotron 3.5 Super VL',
        shortLabel: 'Nemotron 3.5 VL',
        provider: 'OpenRouter',
        speed: 'Free',
        context: '1M',
        contextLength: 1000000,
        specialty: 'All-Rounder & Vision',
        capabilities: { vision: true, reasoning: true, fast: false },
        quota5h: 120000,
      },
      {
        id: 'nvidia/nemotron-3.5-lightning:free',
        label: 'Nemotron 3.5 Lightning',
        shortLabel: 'Nemotron Lightning',
        provider: 'OpenRouter',
        speed: 'Fast MoE',
        context: '1M',
        contextLength: 1000000,
        specialty: 'Fast MoE',
        capabilities: { vision: false, reasoning: false, fast: true },
        quota5h: 150000,
      },
      {
        id: 'recursive/flint-v1.1:free',
        label: 'Flint 1.1',
        shortLabel: 'Flint 1.1',
        provider: 'OpenRouter',
        speed: 'Free',
        context: '262K',
        contextLength: 262144,
        specialty: 'Coding Agent',
        capabilities: { vision: false, reasoning: true, fast: false },
        quota5h: 80000,
      },
      {
        id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
        label: 'Nemotron 3 Nano Omni',
        shortLabel: 'Nemotron Nano Omni',
        provider: 'OpenRouter',
        speed: 'Fast',
        context: '256K',
        contextLength: 256000,
        specialty: 'Fast Reasoning',
        capabilities: { vision: false, reasoning: true, fast: true },
        quota5h: 100000,
      },
      {
        id: 'liquid/lfm-3-1.7b:free',
        label: 'LFM3 1.7B',
        shortLabel: 'LFM3 1.7B',
        provider: 'OpenRouter',
        speed: 'Instant',
        context: '262K',
        contextLength: 262144,
        specialty: 'Lightweight',
        capabilities: { vision: false, reasoning: false, fast: true },
        quota5h: 250000,
      },
      {
        id: 'openrouter/free',
        label: 'Auto Backup Router',
        shortLabel: 'Auto Router',
        provider: 'OpenRouter',
        speed: 'Auto',
        context: '200K',
        contextLength: 200000,
        specialty: 'Fallback',
        capabilities: { vision: true, reasoning: true, fast: false },
        quota5h: 150000,
      },
    ],
  },
]

export const MODELS = MODEL_GROUPS.flatMap((group) =>
  group.models.map((m) => ({ ...m, group: group.label })),
)

const MODEL_BY_ID = new Map(MODELS.map((m) => [m.id, m]))

export function getValidModelId(id) {
  if (typeof id === 'string' && MODEL_BY_ID.has(id)) return id
  return DEFAULT_MODEL
}

export function getModelMeta(id) {
  return MODEL_BY_ID.get(id) || MODEL_BY_ID.get(DEFAULT_MODEL)
}

export function groupModels(catalog = MODELS) {
  const groups = new Map()
  for (const model of catalog) {
    const key = model.group || 'Long-Context Open Source'
    const bucket = groups.get(key) || []
    bucket.push(model)
    groups.set(key, bucket)
  }
  return Array.from(groups.entries()).map(([label, models]) => ({ label, models }))
}

function formatContextBadge(contextLength) {
  const n = Number(contextLength) || 0
  if (n >= 1000000) return `${Math.round(n / 1000000)}M`
  if (n >= 1000) return `${Math.round(n / 1000)}K`
  return ''
}

function formatProviderName(provider) {
  const raw = String(provider || '').toLowerCase()
  if (raw === 'groq') return 'Groq LPU'
  if (raw === 'openrouter') return 'OpenRouter'
  return provider || 'OpenRouter'
}

export function mergeRemoteModels(remoteList) {
  if (!Array.isArray(remoteList) || remoteList.length === 0) return MODELS
  const merged = []
  const seen = new Set()

  for (const remote of remoteList) {
    if (!remote || typeof remote.id !== 'string' || !remote.id.trim()) continue
    const local = MODEL_BY_ID.get(remote.id)
    const providerLabel = local?.provider || formatProviderName(remote.provider)
    const groupLabel =
      local?.group || (String(remote.provider).toLowerCase() === 'groq' ? 'Ultra-Fast' : 'Long-Context Open Source')
    merged.push({
      id: remote.id,
      label: local?.label || remote.name || remote.id,
      shortLabel: local?.shortLabel || remote.name || remote.id,
      provider: providerLabel,
      speed: local?.speed || (remote.capabilities?.fast ? 'Fast' : 'Free'),
      context: local?.context || formatContextBadge(remote.contextLength),
      contextLength: remote.contextLength || local?.contextLength || 131072,
      specialty: local?.specialty || (remote.capabilities?.vision ? 'Vision & Chat' : 'General'),
      capabilities: remote.capabilities || local?.capabilities || {},
      quota5h: local?.quota5h || 100000,
      group: groupLabel,
    })
    seen.add(remote.id)
  }

  for (const local of MODELS) {
    if (!seen.has(local.id)) {
      merged.push(local)
    }
  }

  return merged
}
