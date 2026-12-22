export const DEFAULT_MODEL = 'groq:openai/gpt-oss-20b'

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
