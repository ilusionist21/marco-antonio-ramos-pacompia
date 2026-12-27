import { localDateString } from './orchestrator-store.js?v=17'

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

export function buildTaskLookup(tasks = []) {
  const map = new Map()
  for (const t of tasks || []) {
    if (t && t.id) map.set(t.id, t)
  }
  return map
}

/**
 * Checks strictly by provenance and relations whether an item belongs to a project,
 * GitHub automation, sync, watch, or external agent — NEVER by matching words inside user titles.
 */
export function isProjectProvenance(item, taskById = new Map()) {
  if (!item || typeof item !== 'object') return false
  if (item.project_id) return true
  if (item.task_id && taskById.get(item.task_id)?.project_id) return true
  const src = String(item.source || '').trim().toLowerCase()
  if (src && PROJECT_SOURCES.has(src)) return true
  const srcType = String(item.source_type || '').trim().toLowerCase()
  if (srcType && PROJECT_SOURCE_TYPES.has(srcType)) return true
  return false
}

export function isValidStamp(value) {
  return Boolean(value) && Number.isFinite(Date.parse(String(value)))
}

export function isPersonalEvent(ev, taskById = new Map()) {
  if (!ev || ev.status === 'cancelled') return false
  if (ev.external_provider === 'github') return false
  if (isProjectProvenance(ev, taskById)) return false
  return isValidStamp(ev.start_at || ev.start)
}

export function isPersonalReminder(rem, taskById = new Map()) {
  if (!rem || rem.status === 'cancelled') return false
  if (isProjectProvenance(rem, taskById)) return false
  return isValidStamp(rem.remind_at)
}

export function isPersonalTask(task) {
  if (!task || task.status === 'cancelled') return false
  return !isProjectProvenance(task)
}

export function isPersonalAgendaTask(task) {
  if (!isPersonalTask(task)) return false
  if (task.status === 'done') return false
  return isValidStamp(task.due_at)
}

export function isPersonalMemory(mem) {
  if (!mem || mem.is_active === false) return false
  return !isProjectProvenance(mem)
}

export function isProfileMemory(mem) {
  return isPersonalMemory(mem) && PROFILE_MEMORY_CATEGORIES.has(String(mem.category || ''))
}

export function isPersonalNote(mem) {
  return isPersonalMemory(mem) && !PROFILE_MEMORY_CATEGORIES.has(String(mem.category || ''))
}

/**
 * Single authoritative selector for the personal Agenda (Month, Week, Day, Today,
 * counters, dots, search, and detail view). Returns [] when disconnected from cloud.
 * Never includes repositories, GitHub activity, syncs, decisions, unscheduled notes,
 * undated tasks, cancelled items, or project-linked records.
 */
export function buildPersonalAgendaEntries(state, timeZone = 'America/Lima') {
  if (!state || !state.loaded_from_cloud) return []
  const tz = timeZone || state.profile?.timezone || 'America/Lima'
  const taskById = buildTaskLookup(state.tasks)
  const out = []

  for (const ev of state.calendar_events || []) {
    if (!isPersonalEvent(ev, taskById)) continue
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
      day,
      end: endDay >= day ? endDay : day,
      source: ev.external_provider === 'google_calendar' ? 'Google' : 'Personal',
    })
  }

  for (const rem of state.reminders || []) {
    if (!isPersonalReminder(rem, taskById)) continue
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
      privacy: rem.privacy_level || 'personal',
      day,
      end: day,
      source: rem.channel === 'whatsapp' ? 'WhatsApp' : 'Panel',
    })
  }

  for (const task of state.tasks || []) {
    if (!isPersonalAgendaTask(task)) continue
    const day = localDateString(new Date(Date.parse(task.due_at)), tz)
    out.push({
      type: 'due',
      id: task.id,
      title: task.title,
      info: task.description || '',
      when: task.due_at,
      endWhen: null,
      allDay: false,
      status: task.status || 'todo',
      day,
      end: day,
      source: 'Personal',
    })
  }

  return out.sort((a, b) => {
    const da = Date.parse(a.when)
    const db = Date.parse(b.when)
    if (da !== db) return da - db
    return String(a.id || '').localeCompare(String(b.id || ''))
  })
}

export function entriesOnDay(entries, day) {
  return (entries || []).filter((e) => e.day <= day && e.end >= day)
}

export function filterAgendaEntries(entries, query = '') {
  const norm = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  const q = norm(query)
  if (!q) return entries || []
  return (entries || []).filter((e) => norm(`${e.title} ${e.info}`).includes(q))
}

export function findAgendaEntry(entries, type, id) {
  return (entries || []).find((e) => e.type === type && String(e.id) === String(id)) || null
}

/**
 * Widget-friendly snapshot that mirrors the exact personal-only rules and additionally
 * strips `confidential` ("Solo yo") records so sensitive content never appears on the
 * Android home screen.
 */
export function buildWidgetPersonalSnapshot(state, timeZone = 'America/Lima') {
  if (!state || !state.loaded_from_cloud) {
    return { events: [], tasks: [], reminders: [], aiNoticesCount: 0 }
  }
  const taskById = buildTaskLookup(state.tasks)
  const isNotConf = (item) => String(item?.privacy_level || 'personal') !== 'confidential'
  const entries = buildPersonalAgendaEntries(state, timeZone)
  const events = entries.filter((e) => {
    if (e.type !== 'event') return false
    const raw = (state.calendar_events || []).find((x) => x.id === e.id)
    return raw ? isNotConf(raw) : true
  })
  const reminders = entries.filter((e) => {
    if (e.type !== 'reminder') return false
    const raw = (state.reminders || []).find((x) => x.id === e.id)
    return raw ? isNotConf(raw) && !['sent', 'delivered'].includes(String(raw.status)) : false
  })
  const tasks = entries.filter((e) => {
    if (e.type !== 'due') return false
    const raw = (state.tasks || []).find((x) => x.id === e.id)
    return raw ? isNotConf(raw) && !isProjectProvenance(raw, taskById) : false
  })
  const aiNoticesCount = (state.ai_updates || []).filter(
    (u) => !u.owner_read_at && String(u.privacy_level || 'private') !== 'confidential',
  ).length
  return { events, tasks, reminders, aiNoticesCount }
}
