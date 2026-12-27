import { storageKey } from './datos.js?v=8'

export const ORCH_KEY = storageKey + ':orchestrator:v2'
export const PENDING_KEY = storageKey + ':orchestrator:pending:v1'
export const SESSION_KEY = storageKey + ':owner-session:v1'
export const ORCH_ENDPOINT = 'https://hmnqwxtzadmendahyvyf.supabase.co/functions/v1/orchestrator-api'
export const DEFAULT_TIMEZONE = 'America/Lima'

export const SYNC_LABELS = {
  available_for_query: 'Disponible para consulta',
  pending_update: 'Actualización pendiente',
  sent: 'Enviada',
  confirmed: 'Recepción confirmada',
  context_retrieved: 'Contexto recuperado',
  incompatible_direct_push: 'Sin envío directo',
  sync_error: 'Error de sincronización',
}

export const PROVIDER_STATUS_LABELS = {
  connected: 'Conectado y verificado',
  pending_secret: 'Pendiente de clave en servidor',
  degraded: 'Degradado',
  quota_exhausted: 'Cuota agotada',
  disabled: 'Desactivado',
  unconfigured: 'Sin configurar',
  error: 'Error de conexión',
}

export const PRIVACY_LABELS = {
  public: 'Público',
  personal: 'Personal',
  private: 'Privado',
  confidential: 'Confidencial',
}

export const INTEGRATION_STATUS_LABELS = {
  connected: 'Conectado',
  pending_auth: 'Pendiente de autorización',
  degraded: 'Degradado',
  unverified: 'Sin verificar',
  error: 'Error',
}

export const DELEGATION_STATUS_LABELS = {
  recibida: 'Recibida',
  en_curso: 'En curso',
  bloqueada: 'Bloqueada',
  entregada: 'Entregada (sin revisar)',
  fallida: 'Fallida',
  cancelada: 'Cancelada',
}

export const WATCH_STATUS_LABELS = {
  awaiting_first_read: 'Esperando primera lectura',
  active: 'Activa',
  paused: 'En pausa',
  no_changes: 'Sin cambios',
  error: 'Error',
  needs_intervention: 'Requiere intervención',
}

export const AI_UPDATE_TYPE_LABELS = {
  new_conversation: 'Conversación nueva',
  thread_reply: 'Respuesta en hilo',
  result_available: 'Resultado disponible',
  decision_needed: 'Decisión pendiente',
  general_notice: 'Aviso general',
}

export const AI_UPDATE_WA_LABELS = {
  not_requested: 'Sin aviso por WhatsApp',
  pending: 'En cola WhatsApp',
  processing: 'Enviando por WhatsApp',
  sent: 'Enviado por WhatsApp',
  delivered: 'Entregado por WhatsApp',
  skipped_muted: 'Origen silenciado',
  skipped_privacy: 'Omitido por privacidad',
  skipped_owner_source: 'Anotado por Marco',
  cancelled: 'Cancelado antes del envío',
  failed: 'Fallo de envío (recuperable)',
}

/**
 * Neutral, unauthenticated initial state: NO private repo names, NO emails,
 * NO sample appointments, and NO hardcoded «Conectado» statuses.
 */
export function defaultOrchestratorState() {
  return {
    loaded_from_cloud: false,
    catalog: [],
    last_cloud_sync_at: null,
    billing_status: 'unknown_unverified',
    cost_usd: null,
    google_oauth_configured: false,
    watch_worker_ready: null,
    credential_counts: {},
    profile: {
      full_name: '',
      github_username: 'ilusionist21',
      primary_language: 'es',
      timezone: DEFAULT_TIMEZONE,
      autonomy_mode: 'asistido',
      work_start: '08:00',
      work_end: '18:00',
      rest_days: ['Domingo'],
      sync_frequency_minutes: 360,
    },
    proactive_prefs: {
      morning_briefing: { enabled: false, time: '07:30' },
      meeting_reminders: { enabled: false, minutes_before: 15 },
      overdue_tasks: { enabled: false, time: '09:00' },
      new_repos: { enabled: false },
      inactive_projects: { enabled: false, days: 14, time: '10:00' },
      evening_summary: { enabled: false, time: '21:00' },
      weekly_summary: { enabled: false, day: 'sunday', time: '19:00' },
      monthly_summary: { enabled: false, day: 1, time: '09:00' },
    },
    providers: [],
    agents: [],
    gemini_pool: null,
    agent_sync_state: [],
    agent_usage: [],
    calendar_events: [],
    reminders: [],
    tasks: [],
    memories: [],
    decisions: [],
    summaries: [],
    notifications: [],
    automations: [],
    jobs: [],
    job_runs: [],
    daily_plans: [],
    weekly_plans: [],
    integrations: [
      { service: 'github', display_name: 'GitHub (@ilusionist21)', status: 'unverified', account_label: '', last_verified_at: null },
      { service: 'github_pages', display_name: 'GitHub Pages', status: 'unverified', account_label: '', last_verified_at: null },
      { service: 'supabase', display_name: 'Supabase', status: 'unverified', account_label: '', last_verified_at: null },
      { service: 'google_calendar', display_name: 'Google Calendar API', status: 'unverified', account_label: '', last_verified_at: null },
    ],
    system_health: [],
    daily_activity: [],
    activity_reliable_from: null,
    delegated_tasks: [],
    external_agent_reports: [],
    saved_sources: [],
    web_watches: [],
    web_watch_results: [],
    web_watch_runs: [],
    ai_updates: [],
    ai_updates_summary: null,
    ai_update_source_prefs: [],
    connected_clients: [],
    pending_ops: [],
  }
}

export function localDateString(input = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const date = input instanceof Date ? input : new Date(input)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const y = parts.find(p => p.type === 'year')?.value
  const m = parts.find(p => p.type === 'month')?.value
  const d = parts.find(p => p.type === 'day')?.value
  return `${y}-${m}-${d}`
}

export function localDayBounds(dateStr, timeZone = DEFAULT_TIMEZONE) {
  const noonUtc = Date.parse(`${dateStr}T12:00:00Z`)
  const offsetParts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'shortOffset',
    hour: '2-digit',
  }).formatToParts(new Date(noonUtc))
  const tzName = offsetParts.find(p => p.type === 'timeZoneName')?.value || 'GMT-5'
  const match = tzName.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/)
  let offsetMinutes = -300
  if (match) {
    const sign = match[1] === '-' ? -1 : 1
    offsetMinutes = sign * (Number(match[2]) * 60 + Number(match[3] || 0))
  } else if (tzName === 'GMT' || tzName === 'UTC') {
    offsetMinutes = 0
  }
  const midnightUtcMs = Date.parse(`${dateStr}T00:00:00Z`)
  const startMs = midnightUtcMs - offsetMinutes * 60000
  return { startMs, endMs: startMs + 86400000 }
}

export function getEventBounds(ev) {
  return {
    start: ev.start_at || ev.start || '',
    end: ev.end_at || ev.end || '',
  }
}

export function eventOverlapsLocalDay(ev, dateStr, timeZone = DEFAULT_TIMEZONE) {
  if (ev.status === 'cancelled') return false
  const { start, end } = getEventBounds(ev)
  const s = Date.parse(start)
  let e = Date.parse(end)
  if (!Number.isFinite(s) || !Number.isFinite(e)) return false
  if (e <= s) e = s + 1
  const bounds = localDayBounds(dateStr, timeZone)
  return s < bounds.endMs && e > bounds.startMs
}

export function formatLocalTime(iso, timeZone = DEFAULT_TIMEZONE) {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return ''
  return new Intl.DateTimeFormat('es-PE', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(d)
}

export function formatLocalDateTime(iso, timeZone = DEFAULT_TIMEZONE) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return '—'
  return new Intl.DateTimeFormat('es-PE', {
    timeZone,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(d)
}

export function localInputToIso(value, timeZone = DEFAULT_TIMEZONE) {
  if (!value) return ''
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(value)) return new Date(value).toISOString()
  // Interpret YYYY-MM-DDTHH:mm strictly in the profile timezone (default America/Lima UTC-5)
  const datePart = value.slice(0, 10)
  const timePart = value.slice(11, 16) || '00:00'
  const [hh, mm] = timePart.split(':').map(Number)
  const bounds = localDayBounds(datePart, timeZone)
  return new Date(bounds.startMs + (hh * 60 + mm) * 60000).toISOString()
}

export function loadPendingOps() {
  try {
    const raw = localStorage.getItem(PENDING_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function savePendingOps(ops) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(ops))
    return true
  } catch {
    return false
  }
}

export function getOwnerSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed?.token || !parsed?.expires_at || Date.parse(parsed.expires_at) <= Date.now()) {
      sessionStorage.removeItem(SESSION_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function clearOwnerSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY)
  } catch {
    /* ignore */
  }
  try {
    window.ZafiroAndroid?.onSessionCleared?.()
  } catch {
    /* ignore outside Android WebView */
  }
}

export function hasActiveOwnerSession() {
  return Boolean(getOwnerSession())
}

export async function loginOwnerSession(secret, label = 'web-panel') {
  const res = await fetch(ORCH_ENDPOINT + '/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret, label }),
    redirect: 'error',
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Error(data.error || `Error de autenticación (HTTP ${res.status}).`)
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: data.token, expires_at: data.expires_at }))
  return data
}

export async function logoutOwnerSession() {
  const sess = getOwnerSession()
  clearOwnerSession()
  if (!sess?.token) return
  try {
    await fetch(ORCH_ENDPOINT + '/auth/logout', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + sess.token },
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    /* local session already cleared */
  }
}

export function resolveApiUrl(path, method = 'GET') {
  if (path === '/import-browser') {
    return ORCH_ENDPOINT.replace(/orchestrator-api$/, 'zafiro-browser-import')
  }
  const cleanPath = String(path || '').split('?')[0]
  const m = String(method || 'GET').toUpperCase()
  const isPersonalCrud =
    (cleanPath === '/calendar/events' && m === 'PATCH') ||
    (cleanPath === '/reminders' && (m === 'PATCH' || m === 'DELETE')) ||
    (cleanPath === '/tasks' && (m === 'PATCH' || m === 'DELETE'))
  if (isPersonalCrud) {
    return ORCH_ENDPOINT.replace(/orchestrator-api$/, 'zafiro-personal-crud') + path
  }
  return ORCH_ENDPOINT + path
}

export async function apiRequest(path, { method = 'GET', body } = {}) {
  const sess = getOwnerSession()
  if (!sess?.token) {
    const err = new Error('Inicia sesión de propietario para guardar o consultar datos en la nube.')
    err.code = 'UNAUTHENTICATED'
    throw err
  }
  const headers = { Authorization: 'Bearer ' + sess.token }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  let res
  try {
    const endpoint = resolveApiUrl(path, method)
    res = await fetch(endpoint, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(16000),
    })
  } catch (networkErr) {
    const err = new Error('Sin conexión con el servidor. La operación quedó pendiente en este navegador.')
    err.isOffline = true
    err.cause = networkErr
    throw err
  }
  const data = await res.json().catch(() => ({}))
  if (res.status === 401) {
    clearOwnerSession()
    const err = new Error('Tu sesión de propietario expiró. Inicia sesión nuevamente.')
    err.code = 'SESSION_EXPIRED'
    throw err
  }
  if (!res.ok) {
    const err = new Error(data.error || `Error del servidor (HTTP ${res.status}).`)
    err.status = res.status
    err.payload = data
    throw err
  }
  return data
}

export async function fetchCloudOverview() {
  if (!hasActiveOwnerSession()) return { ok: false, reason: 'unauthenticated' }
  try {
    const data = await apiRequest('/overview')
    return { ok: true, data }
  } catch (err) {
    return { ok: false, reason: err.code || (err.isOffline ? 'offline' : 'error'), error: err.message }
  }
}

export function applyCloudOverview(cloud, pendingOps = []) {
  const base = defaultOrchestratorState()
  const prof = cloud.profile || {}
  const prefs = cloud.preferences || {}
  const wh = prefs.work_hours || {}
  const providersById = new Map((cloud.ai_providers || []).map(p => [p.id, p]))
  const usageByAgent = new Map()
  for (const u of cloud.agent_usage || []) {
    if (u.agent_id) usageByAgent.set(u.agent_id, (usageByAgent.get(u.agent_id) || 0) + 1)
  }
  const syncByClient = new Map((cloud.agent_sync_state || []).map(s => [s.client_name, s]))

  return {
    ...base,
    loaded_from_cloud: true,
    last_cloud_sync_at: new Date().toISOString(),
    billing_status: cloud.billing_status || 'unknown_unverified',
    cost_usd: cloud.cost_usd ?? null,
    google_oauth_configured: Boolean(cloud.google_oauth_configured),
    watch_worker_ready: typeof cloud.watch_worker_ready === 'boolean' ? cloud.watch_worker_ready : null,
    credential_counts: cloud.credential_counts || {},
    catalog:cloud.projects || [],
    profile: {
      ...prof,
      full_name: prof.full_name || '',
      github_username: prof.github_username || 'ilusionist21',
      primary_language: prof.primary_language || 'es',
      timezone: prof.timezone || DEFAULT_TIMEZONE,
      autonomy_mode: prefs.autonomy_mode || 'asistido',
      work_start: wh.start || '08:00',
      work_end: wh.end || '18:00',
      rest_days: prefs.rest_days || ['Domingo'],
      sync_frequency_minutes: prefs.sync_frequency_minutes || 360,
    },
    proactive_prefs: {
      ...base.proactive_prefs,
      ...(prefs.notification_prefs?.proactive || {}),
    },
    providers: (cloud.ai_providers || []).map(p => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      model: p.model,
      status: p.connection_status,
      enabled: Boolean(p.enabled),
      calls_today: p.calls_today ?? 0,
      daily_call_limit: p.daily_call_limit ?? 0,
      latency_ms: p.avg_latency_ms ?? null,
      last_success_at: p.last_success_at || null,
      last_error: p.last_error || '',
      privacy: p.allowed_privacy_levels || ['public', 'personal'],
      mcp: Boolean(p.supports_mcp),
      memory: Boolean(p.supports_persistent_memory),
      credentials_present: (cloud.credential_counts || {})[p.slug] ?? 0,
    })),
    agents: (cloud.ai_agents || []).map(a => {
      const prov = providersById.get(a.provider_id)
      const sync = syncByClient.get(a.code)
      return {
        id: a.id,
        slot: a.slot_number,
        code: a.code,
        name: a.name,
        role: a.responsibility,
        provider: prov?.slug || 'sin asignar',
        enabled: Boolean(a.enabled),
        sync_status: sync?.sync_status || 'available_for_query',
        requests: usageByAgent.get(a.id) || 0,
        pending_events: sync?.pending_events_count ?? 0,
        last_context: sync?.last_context_retrieved_at || null,
      }
    }),
    agent_sync_state: cloud.agent_sync_state || [],
    gemini_pool: cloud.gemini_pool || null,
    agent_usage: cloud.agent_usage || [],
    calendar_events: (cloud.calendar_events || []).map(e => ({
      ...e,
      project_id: e.project_id ?? null,
      task_id: e.task_id ?? null,
      source: e.source || 'panel',
      source_type: e.source_type || '',
      privacy_level: e.privacy_level || 'personal',
      start: e.start_at,
      end: e.end_at,
      project: e.project_id ? ((cloud.projects || []).find(p => p.id === e.project_id)?.name || 'Proyecto') : 'General',
    })),
    reminders: (cloud.reminders || []).map(r => ({
      ...r,
      project_id: r.project_id ?? null,
      task_id: r.task_id ?? null,
      calendar_event_id: r.calendar_event_id ?? null,
      privacy_level: r.privacy_level || 'personal',
    })),
    tasks: (cloud.tasks || []).map(t => ({
      ...t,
      project_id: t.project_id ?? null,
      source: t.source || 'panel',
      source_type: t.source_type || '',
      privacy_level: t.privacy_level || 'personal',
    })),
    memories: (cloud.memories || []).map(m => ({
      id: m.id,
      category: m.category,
      project_id: m.project_id ?? null,
      source_type: m.source_type || 'explicit',
      is_active: m.is_active !== false,
      title: m.title,
      content: m.content,
      privacy: m.privacy_level || 'personal',
      agent: m.source_agent || 'system',
      updated_at: m.updated_at,
    })),
    decisions: (cloud.decisions || []).map(d => ({
      id: d.id,
      project_id: d.project_id ?? null,
      project: d.project_id ? ((cloud.projects || []).find(p => p.id === d.project_id)?.name || 'Proyecto') : 'General',
      title: d.title,
      decision: d.decision,
      justification: d.justification || '',
      status: d.status,
      agent: d.source_agent || 'system',
      decided_at: d.decided_at,
    })),
    summaries: cloud.conversation_summaries || [],
    notifications: (cloud.notifications || []).map(n => ({
      id: n.id,
      category: n.category,
      priority: n.priority,
      title: n.title,
      body: n.body,
      read: Boolean(n.read_at),
      created_at: n.created_at,
    })),
    automations: (cloud.automations || []).map(a => ({
      id: a.id,
      name: a.name,
      when: a.trigger_event,
      then: Array.isArray(a.actions) ? a.actions.join(', ') : String(a.description || ''),
      enabled: Boolean(a.enabled),
      runs: a.run_count ?? 0,
    })),
    jobs: cloud.scheduled_jobs || [],
    job_runs: cloud.job_runs || [],
    daily_plans: cloud.daily_plans || [],
    weekly_plans: cloud.weekly_plans || [],
    integrations: (cloud.integrations || []).map(i => ({
      service: i.service,
      display_name: i.display_name || i.service,
      status: i.status || 'unverified',
      account_label: i.account_label || '',
      last_verified_at: i.last_verified_at || null,
      last_error: i.last_error || '',
    })),
    system_health: cloud.system_health || [],
    daily_activity: cloud.daily_activity || [],
    activity_reliable_from: cloud.activity_reliable_from || null,
    delegated_tasks: cloud.delegated_tasks || [],
    external_agent_reports: cloud.external_agent_reports || [],
    saved_sources: cloud.saved_sources || [],
    web_watches: cloud.web_watches || [],
    web_watch_results: cloud.web_watch_results || [],
    web_watch_runs: cloud.web_watch_runs || [],
    ai_updates: cloud.ai_updates || [],
    ai_updates_summary: cloud.ai_updates_summary || null,
    ai_update_source_prefs: cloud.ai_update_source_prefs || [],
    connected_clients: cloud.connected_clients || [],
    pending_ops: pendingOps,
  }
}

export function loadOrchestratorState() {
  return { ...defaultOrchestratorState(), pending_ops: loadPendingOps() }
}

export function saveOrchestratorState(_state) {
  // Owner cloud state is NEVER persisted to public/permanent localStorage; only pending offline ops are stored.
}

export function detectLocalConflicts(events) {
  const active = events
    .filter(e => e.status !== 'cancelled')
    .map(e => {
      const { start, end } = getEventBounds(e)
      return { ...e, s: Date.parse(start), e: Date.parse(end) }
    })
    .filter(e => Number.isFinite(e.s) && Number.isFinite(e.e))
    .sort((a, b) => a.s - b.s)
  const conflicts = []
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      if (active[j].s >= active[i].e) break
      conflicts.push({ a: active[i], b: active[j] })
    }
  }
  return conflicts
}

export function computeProjectProgress(project) {
  if (!project.tasks || project.tasks.length === 0) {
    return { pct: null, label: 'Pendiente de estimación' }
  }
  const done = project.tasks.filter(t => t.done).length
  const pct = Math.round((done / project.tasks.length) * 100)
  return { pct, label: `${pct}% (${done}/${project.tasks.length})` }
}

export function buildDailyRecommendation(projects, state, timeZone = DEFAULT_TIMEZONE) {
  const openTasks = state.loaded_from_cloud ? (state.tasks || []).filter(t=>!['done','cancelled'].includes(t.status)).map(t=>({
    project: state.catalog?.find(p=>p.id===t.project_id)?.name || 'Personal',
    text:t.title, score:t.priority_score || 0, reason:t.score_explanation || 'pendiente'
  })) : []
  for (const p of state.loaded_from_cloud ? [] : projects) {
    ;(p.tasks || []).forEach((t, idx) => {
      if (!t.done) {
        const baseScore = (p.star ? 30 : 10) + (p.state === 'active' ? 30 : 10) + Math.max(0, 20 - idx * 2)
        openTasks.push({
          project: p.name,
          text: t.text,
          score: baseScore,
          reason: p.star ? 'proyecto favorito y activo' : p.state === 'active' ? 'proyecto activo prioritario' : 'tarea pendiente en cola',
        })
      }
    })
  }
  openTasks.sort((a, b) => b.score - a.score)
  const today = localDateString(new Date(), timeZone)
  const todayEvents = (state.calendar_events || []).filter(e => eventOverlapsLocalDay(e, today, timeZone))
  const greetName = state.profile?.full_name ? state.profile.full_name.split(' ')[0] : ''
  const cloudTasksOpen = (state.tasks || []).filter(t => !['done','cancelled'].includes(t.status)).length
  return {
    today,
    openTasks,
    cloudTasksOpen,
    todayEvents,
    greeting: greetName
      ? `Hola, ${greetName}. Hoy (${today}) tienes ${todayEvents.length} bloque(s) en agenda y ${openTasks.length} tarea(s) pendiente(s).`
      : `Resumen del ${today} (${timeZone}): ${todayEvents.length} bloque(s) en agenda y ${openTasks.length} tarea(s) pendiente(s).`,
    topAdvice: openTasks[0]
      ? `Prioridad sugerida · «${openTasks[0].text}» en ${openTasks[0].project} (${openTasks[0].reason}).`
      : state.loaded_from_cloud
        ? 'Estás al día con tus tareas.'
        : 'Inicia sesión de propietario para cargar tu agenda, memoria, tareas en la nube y estado real de las siete IA.',
  }
}
