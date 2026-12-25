import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'

export const SCHEDULED_STORAGE_KEY = 'one7_ai_scheduled_prompts_v1'

function hasLocalNotifications() {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.isPluginAvailable('LocalNotifications')
    )
  } catch {
    return false
  }
}

export function loadScheduledPrompts() {
  try {
    const raw = localStorage.getItem(SCHEDULED_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((t) => t && typeof t.id === 'string' && typeof t.prompt === 'string')
      .map((t) => ({
        id: t.id,
        notifId: Number.isInteger(t.notifId) ? t.notifId : Math.floor(Math.random() * 1000000),
        title: String(t.title || t.prompt).slice(0, 80),
        prompt: String(t.prompt).slice(0, 400),
        time: /^\d{2}:\d{2}$/.test(t.time) ? t.time : '09:00',
        repeat: t.repeat === 'once' ? 'once' : 'daily',
        enabled: t.enabled !== false,
        lastRunDate: typeof t.lastRunDate === 'string' ? t.lastRunDate : '',
      }))
  } catch {
    return []
  }
}

export function saveScheduledPrompts(tasks) {
  try {
    localStorage.setItem(
      SCHEDULED_STORAGE_KEY,
      JSON.stringify(Array.isArray(tasks) ? tasks : []),
    )
  } catch {
    // Ignore storage errors
  }
}

export function getTodayKey(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function findDueScheduledPrompts(tasks, now = new Date()) {
  const today = getTodayKey(now)
  const currentMinutes = now.getHours() * 60 + now.getMinutes()
  return (Array.isArray(tasks) ? tasks : []).filter((task) => {
    if (!task.enabled) return false
    if (task.lastRunDate === today) return false
    const [hh, mm] = String(task.time || '09:00').split(':').map(Number)
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return false
    return currentMinutes >= hh * 60 + mm
  })
}

export async function scheduleTaskNotification(task) {
  if (!task || !task.enabled) return { scheduled: false }
  if (!hasLocalNotifications()) return { scheduled: false, mode: 'web' }

  try {
    const perm = await LocalNotifications.checkPermissions()
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions()
      if (req.display !== 'granted') return { scheduled: false, mode: 'denied' }
    }

    const [hour, minute] = String(task.time || '09:00').split(':').map(Number)
    await LocalNotifications.cancel({ notifications: [{ id: task.notifId }] }).catch(() => {})

    const schedule =
      task.repeat === 'daily'
        ? { on: { hour, minute }, repeats: true, allowWhileIdle: true }
        : (() => {
            const at = new Date()
            at.setHours(hour, minute, 0, 0)
            if (at.getTime() <= Date.now()) at.setDate(at.getDate() + 1)
            return { at, allowWhileIdle: true }
          })()

    await LocalNotifications.schedule({
      notifications: [
        {
          id: task.notifId,
          title: 'ONE7 AI',
          body: task.title || task.prompt,
          extra: { scheduledTaskId: task.id, prompt: task.prompt },
          schedule,
        },
      ],
    })
    return { scheduled: true, mode: 'native' }
  } catch {
    return { scheduled: false, mode: 'error' }
  }
}

export async function cancelTaskNotification(task) {
  if (!task || !hasLocalNotifications()) return
  try {
    await LocalNotifications.cancel({ notifications: [{ id: task.notifId }] })
  } catch {
    // Ignore cancel errors
  }
}

export function attachNotificationTapListener(onTapTask) {
  if (!hasLocalNotifications()) return () => {}
  const promise = LocalNotifications.addListener(
    'localNotificationActionPerformed',
    (action) => {
      const extra = action?.notification?.extra
      if (extra?.prompt) {
        onTapTask?.({ id: extra.scheduledTaskId, prompt: extra.prompt })
      }
    },
  )
  return () => {
    promise.then((handle) => handle?.remove?.()).catch(() => {})
  }
}
