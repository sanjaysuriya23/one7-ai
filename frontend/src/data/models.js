export const DEFAULT_MODEL = 'openrouter/free'

export const MODEL_GROUPS = [
  {
    label: 'Auto & Flagship',
    models: [
      {
        id: 'openrouter/free',
        label: 'Auto Router (200K)',
        shortLabel: 'Auto Router',
        context: '200K',
      },
      {
        id: 'z-ai/glm-5.3:free',
        label: 'GLM 5.3 · Top Quality (1M)',
        shortLabel: 'GLM 5.3',
        context: '1M',
      },
    ],
  },
  {
    label: 'Reasoning & Coding',
    models: [
      {
        id: 'nvidia/nemotron-3-ultra-550b-a55b:free',
        label: 'Nemotron 3 Ultra · Reasoning (1M)',
        shortLabel: 'Nemotron 3 Ultra',
        context: '1M',
      },
      {
        id: 'recursive/flint-v1.1:free',
        label: 'Flint 1.1 · Coding Agent (262K)',
        shortLabel: 'Flint 1.1',
        context: '262K',
      },
      {
        id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
        label: 'Nemotron 3 Nano Omni · Reasoning (256K)',
        shortLabel: 'Nemotron 3 Nano',
        context: '256K',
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
        context: '262K',
      },
      {
        id: 'google/gemma-4-26b-a4b-it:free',
        label: 'Gemma 4 26B · Fast MoE (262K)',
        shortLabel: 'Gemma 4 26B',
        context: '262K',
      },
      {
        id: 'nvidia/nemotron-3.5-lightning:free',
        label: 'Nemotron 3.5 Lightning · Fast (1M)',
        shortLabel: 'Nemotron 3.5 Lightning',
        context: '1M',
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
        context: '1M',
      },
      {
        id: 'liquid/lfm-3-1.7b:free',
        label: 'LFM3 1.7B · Ultra-Light (262K)',
        shortLabel: 'LFM3 1.7B',
        context: '262K',
      },
    ],
  },
]

export const MODELS = MODEL_GROUPS.flatMap((group) => group.models)

const MODEL_ID_SET = new Set(MODELS.map((m) => m.id))

export function getValidModelId(id) {
  return typeof id === 'string' && MODEL_ID_SET.has(id) ? id : DEFAULT_MODEL
}
