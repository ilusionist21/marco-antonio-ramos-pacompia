import { localDateString } from './orchestrator-store.js?v=22'

const PROJECT_SOURCES = new Set([
  'github',
  'github-actions-sync',
  'github-onboarding',
  'sync',
  'watch',
  'external_agent',
])

const PROJECT_SOURCE_TYPES = new Set([
  'github',
  'system',
  'conversation_summary',
  'external_agent',
  'watch',
])

const PROFILE_MEMORY_CATEGORIES = new Set(['preference', 'instruction', 'fact'])

const PRIVACY_RANK = {
  public: 0,
  personal: 1,
  private: 2,
  confidential: 3,
}

export const ALL_DAY_HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0') + ':00')

export function buildTaskLookup(tasks = []) {
  const map = new Map()
  for (const t of tasks || []) {
    if (t && t.id) map.set(String(t.id), t)
  }
  return map
}

export function buildEventLookup(events = []) {
  const map = new Map()
  for (const e of events || []) {
    if (e && e.id) map.set(String(e.id), e)
  }
  return map
}

export function buildLookupBundle(state = {}) {
  return {
    taskById: buildTaskLookup(state?.tasks),
    eventById: buildEventLookup(state?.calendar_events),
  }
}

function normalizeLookups(lookupsOrTaskMap) {
  if (!lookupsOrTaskMap) return { taskById: new Map(), eventById: new Map() }
  if (lookupsOrTaskMap instanceof Map) {
    return { taskById: lookupsOrTaskMap, eventById: new Map() }
  }
  return {
    taskById: lookupsOrTaskMap.taskById || new Map(),
    eventById: lookupsOrTaskMap.eventById || new Map(),
  }
}

function maxPrivacy(a, b) {
  const ra = PRIVACY_RANK[String(a || 'personal').toLowerCase()] ?? PRIVACY_RANK.confidential
  const rb = PRIVACY_RANK[String(b || 'personal').toLowerCase()] ?? PRIVACY_RANK.confidential
  return ra >= rb ? String(a || 'personal').toLowerCase() : String(b || 'personal').toLowerCase()
}

/**
 * Full cycle-safe transitive provenance check across relations:
 * - item.project_id
 * - item.source / item.source_type / item.external_provider
 * - item.task_id -> task (checks project_id, source, source_type, and recurses)
 * - item.calendar_event_id -> calendar_event (checks project_id, source, source_type, task_id -> task, and recurses)
 * Fails closed if a non-null task_id or calendar_event_id target is missing from loaded context.
 * NEVER matches words inside user titles.
 */
export function hasProjectRelation(item, lookupsOrTaskMap = null, visited = new Set(), depth = 0) {
  if (!item || typeof item !== 'object') return false
  if (depth > 16) return true
  const lookups = normalizeLookups(lookupsOrTaskMap)

  if (item.project_id) return true
  if (String(item.external_provider || '').trim().toLowerCase() === 'github') return true
  const src = String(item.source || '').trim().toLowerCase()
  if (src && PROJECT_SOURCES.has(src)) return true
  const srcType = String(item.source_type || '').trim().toLowerCase()
  if (srcType && PROJECT_SOURCE_TYPES.has(srcType)) return true

  if (item.task_id) {
    const tid = String(item.task_id)
    const key = 't:' + tid
    if (!visited.has(key)) {
      visited.add(key)
      const linkedTask = lookups.taskById.get(tid)
      if (!linkedTask) return true // fail closed when parent task is absent
      if (hasProjectRelation(linkedTask, lookups, visited, depth + 1)) return true
    }
  }

  if (item.calendar_event_id) {
    const eid = String(item.calendar_event_id)
    const key = 'e:' + eid
    if (!visited.has(key)) {
      visited.add(key)
      const linkedEvent = lookups.eventById.get(eid)
      if (!linkedEvent) return true // fail closed when parent event is absent
      if (hasProjectRelation(linkedEvent, lookups, visited, depth + 1)) return true
    }
  }

  return false
}

// Kept as alias for clarity across callers
export function isProjectProvenance(item, lookupsOrTaskMap = null) {
  return hasProjectRelation(item, lookupsOrTaskMap)
}

/**
 * Computes effective privacy level by taking the strictest rank across the item
 * and every ancestor linked via task_id or calendar_event_id (cycle-safe).
 */
export function effectivePrivacyLevel(item, lookupsOrTaskMap = null, visited = new Set(), depth = 0) {
  if (!item || typeof item !== 'object') return 'personal'
  if (depth > 16) return 'confidential'
  const lookups = normalizeLookups(lookupsOrTaskMap)
  let eff = String(item.privacy_level || item.privacy || 'personal').toLowerCase()
  if (!(eff in PRIVACY_RANK)) eff = 'confidential'

  if (item.task_id) {
    const tid = String(item.task_id)
    const key = 't:' + tid
    if (!visited.has(key)) {
      visited.add(key)
      const linkedTask = lookups.taskById.get(tid)
      if (!linkedTask) return 'confidential'
      eff = maxPrivacy(eff, effectivePrivacyLevel(linkedTask, lookups, visited, depth + 1))
    }
  }

  if (item.calendar_event_id) {
    const eid = String(item.calendar_event_id)
    const key = 'e:' + eid
    if (!visited.has(key)) {
      visited.add(key)
      const linkedEvent = lookups.eventById.get(eid)
      if (!linkedEvent) return 'confidential'
      eff = maxPrivacy(eff, effectivePrivacyLevel(linkedEvent, lookups, visited, depth + 1))
    }
  }

  return eff
}

export function isValidStamp(value) {
  return Boolean(value) && Number.isFinite(Date.parse(String(value)))
}

export function isPersonalEvent(ev, lookups = null) {
  if (!ev || ev.status === 'cancelled') return false
  if (hasProjectRelation(ev, lookups)) return false
  return isValidStamp(ev.start_at || ev.start)
}

export function isPersonalReminder(rem, lookups = null) {
  if (!rem || rem.status === 'cancelled') return false
  if (hasProjectRelation(rem, lookups)) return false
  return isValidStamp(rem.remind_at)
}

export function isPersonalTask(task, lookups = null) {
  if (!task || task.status === 'cancelled') return false
  return !hasProjectRelation(task, lookups)
}

export function extractTaskDateOnly(task) {
  if (!task || typeof task !== 'object') return null
  if (typeof task.due_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(task.due_date)) {
    return task.due_date
  }
  if (Array.isArray(task.tags)) {
    for (const tag of task.tags) {
      if (typeof tag === 'string') {
        const m = /^date_only:(\d{4}-\d{2}-\d{2})$/.exec(tag)
        if (m) return m[1]
      }
    }
  }
  return null
}

export function isPersonalAgendaTask(task, lookups = null) {
  if (!isPersonalTask(task, lookups)) return false
  if (task.status === 'done') return false
  return isValidStamp(task.due_at) || extractTaskDateOnly(task) !== null
}

export function isPersonalMemory(mem, lookups = null) {
  if (!mem || mem.is_active === false) return false
  return !hasProjectRelation(mem, lookups)
}

export function isProfileMemory(mem, lookups = null) {
  return isPersonalMemory(mem, lookups) && PROFILE_MEMORY_CATEGORIES.has(String(mem.category || ''))
}

export function isPersonalNote(mem, lookups = null) {
  return isPersonalMemory(mem, lookups) && !PROFILE_MEMORY_CATEGORIES.has(String(mem.category || ''))
}

/**
 * Single authoritative selector for the personal Agenda (Month, Week, Day, Today,
 * counters, dots, search, and detail view). Returns [] when disconnected from cloud.
 */
export function buildPersonalAgendaEntries(state, timeZone = 'America/Lima') {
  if (!state || !state.loaded_from_cloud) return []
  const tz = timeZone || state.profile?.timezone || 'America/Lima'
  const lookups = buildLookupBundle(state)
  const out = []

  for (const ev of state.calendar_events || []) {
    if (!isPersonalEvent(ev, lookups)) continue
    const startIso = ev.start_at || ev.start
    const rawEndIso = ev.end_at || ev.end || startIso
    const startMs = Date.parse(startIso)
    let endMs = Date.parse(rawEndIso)
    if (!Number.isFinite(endMs) || endMs <= startMs) endMs = startMs + 1
    const day = localDateString(new Date(startMs), tz)
    const endDay = localDateString(new Date(endMs - 1), tz)
    out.push({
      type: 'event',
      id: ev.id,
      title: ev.title,
      info: ev.description || '',
      when: startIso,
      endWhen: rawEndIso,
      allDay: Boolean(ev.all_day),
      status: ev.status || 'confirmed',
      privacy: effectivePrivacyLevel(ev, lookups),
      day,
      end: endDay >= day ? endDay : day,
      source: ev.external_provider === 'google_calendar' ? 'Google' : 'Personal',
    })
  }

  for (const rem of state.reminders || []) {
    if (!isPersonalReminder(rem, lookups)) continue
    const day = localDateString(new Date(Date.parse(rem.remind_at)), tz)
    out.push({
      type: 'reminder',
      id: rem.id,
      title: rem.title,
      info: rem.message || '',
      when: rem.remind_at,
      endWhen: null,
      allDay: false,
      status: rem.status || 'pending',
      channel: rem.channel || 'panel',
      privacy: effectivePrivacyLevel(rem, lookups),
      day,
      end: day,
      source: rem.channel === 'whatsapp' ? 'WhatsApp' : 'Panel',
    })
  }

  for (const task of state.tasks || []) {
    if (!isPersonalAgendaTask(task, lookups)) continue
    const dateOnly = !isValidStamp(task.due_at) ? extractTaskDateOnly(task) : null
    if (dateOnly) {
      out.push({
        type: 'due',
        id: task.id,
        title: task.title,
        info: task.description || '',
        when: null,
        endWhen: null,
        allDay: true,
        dateOnly: true,
        status: task.status || 'todo',
        privacy: effectivePrivacyLevel(task, lookups),
        day: dateOnly,
        end: dateOnly,
        source: 'Personal',
      })
      continue
    }
    const day = localDateString(new Date(Date.parse(task.due_at)), tz)
    out.push({
      type: 'due',
      id: task.id,
      title: task.title,
      info: task.description || '',
      when: task.due_at,
      endWhen: null,
      allDay: false,
      dateOnly: false,
      status: task.status || 'todo',
      privacy: effectivePrivacyLevel(task, lookups),
      day,
      end: day,
      source: 'Personal',
    })
  }

  return out.sort((a, b) => {
    if (a.day !== b.day) return a.day < b.day ? -1 : 1
    if (Boolean(a.allDay) !== Boolean(b.allDay)) return a.allDay ? -1 : 1
    const da = a.when ? Date.parse(a.when) : 0
    const db = b.when ? Date.parse(b.when) : 0
    if (da !== db) return da - db
    return String(a.id || '').localeCompare(String(b.id || ''))
  })
}

export function entriesOnDay(entries, day) {
  return (entries || []).filter((e) => e.day <= day && e.end >= day)
}

export function addDaysIso(dayStr, offsetDays) {
  return new Date(Date.parse(`${dayStr}T12:00:00Z`) + offsetDays * 86400000).toISOString().slice(0, 10)
}

/**
 * Returns the 7 days (Mon..Sun) of the week containing `anchorDayStr`.
 */
export function getWeekDays(anchorDayStr) {
  const wd = (new Date(`${anchorDayStr}T12:00:00Z`).getUTCDay() + 6) % 7 // Mon=0..Sun=6
  const monday = addDaysIso(anchorDayStr, -wd)
  return Array.from({ length: 7 }, (_, i) => addDaysIso(monday, i))
}

export function filterAgendaEntries(entries, query = '') {
  const norm = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  const q = norm(query)
  if (!q) return entries || []
  return (entries || []).filter((e) => norm(`${e.title} ${e.info}`).includes(q))
}

export function findAgendaEntry(entries, type, id) {
  const normType = type === 'task' ? 'due' : type
  return (entries || []).find((e) => e.type === normType && String(e.id) === String(id)) || null
}

/**
 * Widget-friendly snapshot that mirrors full transitive provenance rules AND strips
 * any item whose effective (own or inherited) privacy is `confidential` ("Solo yo").
 */
export function buildWidgetPersonalSnapshot(state, timeZone = 'America/Lima') {
  if (!state || !state.loaded_from_cloud) {
    return { events: [], tasks: [], reminders: [], aiNoticesCount: 0 }
  }
  const entries = buildPersonalAgendaEntries(state, timeZone)
  const isNotConf = (e) => String(e?.privacy || 'personal') !== 'confidential'
  const events = entries.filter((e) => e.type === 'event' && isNotConf(e))
  const reminders = entries.filter(
    (e) => e.type === 'reminder' && isNotConf(e) && !['sent', 'delivered', 'dismissed'].includes(String(e.status)),
  )
  const tasks = entries.filter((e) => e.type === 'due' && isNotConf(e))
  const aiNoticesCount = (state.ai_updates || []).filter(
    (u) => !u.owner_read_at && String(u.privacy_level || 'private') !== 'confidential',
  ).length
  return { events, tasks, reminders, aiNoticesCount }
}
