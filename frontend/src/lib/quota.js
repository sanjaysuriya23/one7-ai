import { getModelMeta } from '../data/models'

export const FIVE_HOURS_MS = 5 * 60 * 60 * 1000
const QUOTA_STORAGE_PREFIX = 'one7_ai_token_quota_v1_'

function getStorageKey(scope) {
  return `${QUOTA_STORAGE_PREFIX}${scope || 'local'}`
}

export function estimateTokens(text) {
  const len = String(text || '').length
  if (len === 0) return 0
  return Math.max(1, Math.ceil(len / 4))
}

export function loadQuotaMap(scope) {
  try {
    const raw = localStorage.getItem(getStorageKey(scope))
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed
  } catch {
    return {}
  }
}

export function saveQuotaMap(scope, map) {
  try {
    localStorage.setItem(getStorageKey(scope), JSON.stringify(map || {}))
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function formatResetDuration(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000))
  if (totalSeconds <= 0) return 'now'
  if (totalSeconds < 60) return `${totalSeconds}s`
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.ceil((totalSeconds % 3600) / 60)
  if (hours > 0 && minutes === 60) return `${hours + 1}h 0m`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

export function getModelQuotaStatus(modelId, quotaMap = {}, now = Date.now()) {
  const meta = getModelMeta(modelId)
  const limit = meta?.quota5h || 100000
  const entry = quotaMap?.[modelId]

  if (!entry || typeof entry !== 'object') {
    return {
      limit,
      used: 0,
      remaining: limit,
      percentRemaining: 100,
      resetInMs: 0,
      resetLabel: '',
      exhausted: false,
    }
  }

  const windowStart = Number(entry.windowStart) || 0
  const resetAt = Number(entry.resetAt) || windowStart + FIVE_HOURS_MS

  // Auto-reset once the 5-hour rolling window has elapsed
  if (now >= resetAt) {
    return {
      limit,
      used: 0,
      remaining: limit,
      percentRemaining: 100,
      resetInMs: 0,
      resetLabel: '',
      exhausted: false,
    }
  }

  const used = Math.min(limit, Math.max(0, Number(entry.used) || 0))
  const remaining = Math.max(0, limit - used)
  const resetInMs = Math.max(0, resetAt - now)
  const exhausted = Boolean(entry.exhausted) || remaining <= 0

  return {
    limit,
    used: exhausted ? limit : used,
    remaining: exhausted ? 0 : remaining,
    percentRemaining: exhausted
      ? 0
      : Math.max(0, Math.min(100, Math.round((remaining / limit) * 100))),
    resetInMs,
    resetLabel: formatResetDuration(resetInMs),
    exhausted,
  }
}

export function applyModelUsage(quotaMap, modelId, tokenDelta, now = Date.now()) {
  const meta = getModelMeta(modelId)
  const limit = meta?.quota5h || 100000
  const existing = quotaMap?.[modelId]
  const existingResetAt = existing
    ? Number(existing.resetAt) || (Number(existing.windowStart) || 0) + FIVE_HOURS_MS
    : 0
  const isExpired = !existing || now >= existingResetAt

  const windowStart = isExpired ? now : Number(existing.windowStart) || now
  const resetAt = isExpired ? now + FIVE_HOURS_MS : existingResetAt
  const prevUsed = isExpired ? 0 : Math.max(0, Number(existing.used) || 0)
  const nextUsed = Math.min(limit, prevUsed + Math.max(0, Math.round(tokenDelta)))

  return {
    ...(quotaMap || {}),
    [modelId]: {
      windowStart,
      resetAt,
      used: nextUsed,
      exhausted: nextUsed >= limit,
    },
  }
}

export function applyModelExhausted(quotaMap, modelId, resetInSeconds, now = Date.now()) {
  const meta = getModelMeta(modelId)
  const limit = meta?.quota5h || 100000
  const fallbackMs = FIVE_HOURS_MS
  const durationMs =
    Number.isFinite(Number(resetInSeconds)) && Number(resetInSeconds) > 0
      ? Number(resetInSeconds) * 1000
      : fallbackMs

  return {
    ...(quotaMap || {}),
    [modelId]: {
      windowStart: now,
      resetAt: now + durationMs,
      used: limit,
      exhausted: true,
    },
  }
}

export function buildQuotaExhaustedMessage(modelName, resetLabel) {
  const label = resetLabel || '5h 0m'
  return `Your tokens for ${modelName} have been completed. Your limit will reset in ${label}. You can switch to another available model in the selector to keep chatting.`
}
