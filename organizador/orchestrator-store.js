import { storageKey } from './datos.js';

export const ORCH_KEY = storageKey + ':orchestrator:v1';
export const ORCH_ENDPOINT = 'https://hmnqwxtzadmendahyvyf.supabase.co/functions/v1/orchestrator-api';

export const SYNC_LABELS = {
  available_for_query: 'Información disponible para consulta',
  pending_update: 'Actualización pendiente',
  sent: 'Información enviada',
  confirmed: 'Recepción confirmada',
  context_retrieved: 'Contexto recuperado por el agente',
  incompatible_direct_push: 'Integración incompatible con actualización directa',
  sync_error: 'Error de sincronización',
};

export const PRIVACY_LABELS = {
  public: 'Público',
  personal: 'Personal',
  private: 'Privado',
  confidential: 'Confidencial',
};

export function defaultOrchestratorState() {
  const today = new Date().toISOString().slice(0, 10);
  return {
    profile: {
      full_name: 'Marco Antonio Ramos Pacompia',
      github_username: 'ilusionist21',
      primary_language: 'es',
      timezone: 'America/Lima',
      autonomy_mode: 'asistido',
      work_start: '08:00',
      work_end: '18:00',
      rest_days: ['Domingo'],
      sync_frequency_minutes: 360,
    },
    providers: [
      { slug: 'gemini', name: 'Google Gemini (Free Tier)', model: 'gemini-2.5-flash', status: 'connected', enabled: true, calls_today: 0, daily_limit: 250, latency_ms: 420, last_error: '', privacy: ['public', 'personal', 'private'], mcp: false, memory: false },
      { slug: 'groq', name: 'Groq Cloud (Free Tier)', model: 'llama-3.3-70b-versatile', status: 'error', enabled: false, calls_today: 0, daily_limit: 200, latency_ms: null, last_error: 'Clave requiere renovación (HTTP 401)', privacy: ['public', 'personal'], mcp: false, memory: false },
      { slug: 'manus', name: 'Manus API', model: 'manus-1', status: 'unconfigured', enabled: false, calls_today: 0, daily_limit: 50, latency_ms: null, last_error: 'Pendiente de verificación en nube', privacy: ['public', 'personal'], mcp: true, memory: false },
      { slug: 'openai', name: 'OpenAI / Codex', model: 'gpt-4.1-mini', status: 'unconfigured', enabled: false, calls_today: 0, daily_limit: 100, latency_ms: null, last_error: 'Sin clave API configurada (usa MCP en Codex/ChatGPT)', privacy: ['public', 'personal', 'private'], mcp: true, memory: false },
      { slug: 'anthropic', name: 'Anthropic Claude', model: 'claude-sonnet-4-20250514', status: 'unconfigured', enabled: false, calls_today: 0, daily_limit: 100, latency_ms: null, last_error: 'Sin clave API configurada', privacy: ['public', 'personal', 'private'], mcp: true, memory: false },
      { slug: 'openrouter', name: 'OpenRouter (Free Models)', model: 'llama-3.3-70b-instruct:free', status: 'unconfigured', enabled: false, calls_today: 0, daily_limit: 150, latency_ms: null, last_error: 'Adaptador listo', privacy: ['public', 'personal'], mcp: false, memory: false },
      { slug: 'mistral', name: 'Mistral AI (Free Tier)', model: 'mistral-small-latest', status: 'unconfigured', enabled: false, calls_today: 0, daily_limit: 150, latency_ms: null, last_error: 'Adaptador listo', privacy: ['public', 'personal'], mcp: false, memory: false },
      { slug: 'deepseek', name: 'DeepSeek API', model: 'deepseek-chat', status: 'unconfigured', enabled: false, calls_today: 0, daily_limit: 100, latency_ms: null, last_error: 'Adaptador listo', privacy: ['public', 'personal'], mcp: false, memory: false },
    ],
    agents: [
      { slot: 1, code: 'coordinadora', name: 'IA 1 — Coordinadora', role: 'Interpretar solicitudes y distribuir tareas', provider: 'gemini', enabled: true, sync_status: 'available_for_query', requests: 0, pending_events: 0, last_context: null },
      { slot: 2, code: 'programadora', name: 'IA 2 — Programadora', role: 'Analizar proyectos y proponer soluciones técnicas', provider: 'gemini', enabled: true, sync_status: 'context_retrieved', requests: 0, pending_events: 0, last_context: null },
      { slot: 3, code: 'investigadora', name: 'IA 3 — Investigadora', role: 'Investigar información y organizar fuentes', provider: 'gemini', enabled: true, sync_status: 'available_for_query', requests: 0, pending_events: 0, last_context: null },
      { slot: 4, code: 'planificadora', name: 'IA 4 — Planificadora', role: 'Administrar agenda, prioridades y tiempos', provider: 'gemini', enabled: true, sync_status: 'available_for_query', requests: 0, pending_events: 0, last_context: null },
      { slot: 5, code: 'analista', name: 'IA 5 — Analista', role: 'Evaluar avances, dependencias y problemas', provider: 'gemini', enabled: true, sync_status: 'available_for_query', requests: 0, pending_events: 0, last_context: null },
      { slot: 6, code: 'creativa', name: 'IA 6 — Creativa', role: 'Proponer ideas, diseños y mejoras', provider: 'gemini', enabled: true, sync_status: 'available_for_query', requests: 0, pending_events: 0, last_context: null },
      { slot: 7, code: 'supervisora', name: 'IA 7 — Supervisora', role: 'Revisar resultados y detectar inconsistencias', provider: 'gemini', enabled: true, sync_status: 'incompatible_direct_push', requests: 0, pending_events: 0, last_context: null },
    ],
    calendar_events: [
      { id: 'ev-1', title: 'Revisar pendientes', project: 'General', start: `${today}T08:00`, end: `${today}T08:30`, source: 'internal', status: 'confirmed' },
      { id: 'ev-2', title: 'Desarrollo Zafiro Orchestrator', project: 'zafiro-orchestrator', start: `${today}T08:30`, end: `${today}T10:30`, source: 'internal', status: 'confirmed' },
      { id: 'ev-3', title: 'Descanso', project: 'Personal', start: `${today}T10:30`, end: `${today}T11:00`, source: 'internal', status: 'confirmed' },
      { id: 'ev-4', title: 'Revisar documentación e investigación', project: 'bely', start: `${today}T11:00`, end: `${today}T12:30`, source: 'internal', status: 'proposed' },
    ],
    reminders: [
      { id: 'rem-1', title: 'Verificar sincronización de repositorios privados', remind_at: `${today}T18:00`, status: 'pending' },
    ],
    memories: [
      { id: 'mem-1', category: 'personal', title: 'Perfil y horario principal', content: 'Marco Antonio Ramos Pacompia (@ilusionist21). Idioma principal: español. Zona horaria: America/Lima.', privacy: 'personal', agent: 'system', updated_at: new Date().toISOString() },
      { id: 'mem-2', category: 'preference', title: 'Presupuesto y uso gratuito', content: 'Presupuesto inicial y mensual de $0. Mantener desactivado cualquier consumo de pago en todas las APIs y nube.', privacy: 'personal', agent: 'system', updated_at: new Date().toISOString() },
    ],
    decisions: [
      { id: 'dec-1', project: 'zafiro-orchestrator', title: 'Arquitectura $0 en Supabase + GitHub Pages', decision: 'Usar Supabase PostgreSQL + Edge Functions + pg_cron y GitHub Pages sin servidor de pago.', justification: 'Mantiene operación 24/7 con PC apagada dentro de cuotas gratuitas reales.', status: 'active', agent: 'coordinadora', decided_at: new Date().toISOString() },
    ],
    summaries: [],
    notifications: [
      { id: 'not-1', category: 'system', priority: 'normal', title: 'Panel de control Zafiro Orchestrator activo', body: 'Conecta tu clave de propietario en «Acceso de IA» o configura Google Calendar en «Configuración» para sincronización en la nube.', read: false, created_at: new Date().toISOString() },
    ],
    automations: [
      { id: 'aut-1', name: 'Nuevo repositorio en GitHub', when: 'project.created', then: 'Registrar en memoria central, generar descripción en español y notificar a IA autorizadas', enabled: true, runs: 0 },
      { id: 'aut-2', name: 'Tarea próxima a vencer', when: 'task.due_soon', then: 'Buscar espacio libre en agenda y proponer sesión de trabajo', enabled: true, runs: 0 },
      { id: 'aut-3', name: 'Proyecto inactivo 14 días', when: 'project.inactive_14d', then: 'Generar recomendación de seguimiento en notificaciones', enabled: true, runs: 0 },
    ],
    jobs: [
      { key: 'check_reminders', title: 'Revisar recordatorios próximos', schedule: 'Cada 15 minutos', status: 'idle' },
      { key: 'process_pending_events', title: 'Procesar eventos pendientes', schedule: 'Cada 30 minutos', status: 'idle' },
      { key: 'check_integrations_health', title: 'Revisar novedades y errores de integración', schedule: 'Cada hora', status: 'idle' },
      { key: 'reconcile_github', title: 'Reconciliar información de GitHub', schedule: 'Cada 6 horas', status: 'idle' },
      { key: 'daily_morning_briefing', title: 'Preparar resumen del día', schedule: 'Diariamente 07:00', status: 'idle' },
      { key: 'daily_evening_review', title: 'Revisar pendientes y avances', schedule: 'Diariamente 21:00', status: 'idle' },
      { key: 'weekly_sunday_plan', title: 'Preparar planificación semanal', schedule: 'Cada domingo', status: 'idle' },
      { key: 'detect_inactive_projects', title: 'Detectar proyectos inactivos', schedule: 'Semanalmente', status: 'idle' },
    ],
  };
}

export function loadOrchestratorState() {
  try {
    const raw = localStorage.getItem(ORCH_KEY);
    if (!raw) return defaultOrchestratorState();
    return { ...defaultOrchestratorState(), ...JSON.parse(raw) };
  } catch {
    return defaultOrchestratorState();
  }
}

export function saveOrchestratorState(state) {
  try {
    localStorage.setItem(ORCH_KEY, JSON.stringify(state));
  } catch {
    /* localStorage quota exceeded */
  }
}

export async function fetchCloudOverview() {
  try {
    const link = JSON.parse(localStorage.getItem(storageKey + ':enlace-mcp') || 'null');
    if (!link?.key) return null;
    const res = await fetch(ORCH_ENDPOINT + '/overview', {
      headers: { Authorization: 'Bearer ' + link.key },
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export function detectLocalConflicts(events) {
  const active = events
    .filter((e) => e.status !== 'cancelled')
    .map((e) => ({ ...e, s: Date.parse(e.start), e: Date.parse(e.end) }))
    .filter((e) => Number.isFinite(e.s) && Number.isFinite(e.e))
    .sort((a, b) => a.s - b.s);
  const conflicts = [];
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      if (active[j].s >= active[i].e) break;
      conflicts.push({ a: active[i], b: active[j] });
    }
  }
  return conflicts;
}

export function computeProjectProgress(project) {
  if (!project.tasks || project.tasks.length === 0) {
    return { pct: null, label: 'Pendiente de estimación' };
  }
  const done = project.tasks.filter((t) => t.done).length;
  const pct = Math.round((done / project.tasks.length) * 100);
  return { pct, label: `${pct}% (${done}/${project.tasks.length})` };
}

export function buildDailyRecommendation(projects, state) {
  const openTasks = [];
  for (const p of projects) {
    p.tasks.forEach((t, idx) => {
      if (!t.done) {
        const baseScore = (p.star ? 30 : 10) + (p.state === 'active' ? 30 : 10) + Math.max(0, 20 - idx * 2);
        openTasks.push({
          project: p.name,
          text: t.text,
          score: baseScore,
          reason: p.star ? 'proyecto favorito y activo' : p.state === 'active' ? 'proyecto activo prioritario' : 'tarea pendiente en cola',
        });
      }
    });
  }
  openTasks.sort((a, b) => b.score - a.score);
  const today = new Date().toISOString().slice(0, 10);
  const todayEvents = state.calendar_events.filter((e) => e.start.startsWith(today) && e.status !== 'cancelled');
  return {
    openTasks,
    todayEvents,
    greeting: `Hola, Marco. Hoy tienes ${todayEvents.length} bloque(s) en agenda y ${openTasks.length} tarea(s) abierta(s).`,
    topAdvice: openTasks[0]
      ? `Te recomiendo empezar por «${openTasks[0].text}» en ${openTasks[0].project} (${openTasks[0].reason}).`
      : 'No tienes tareas pendientes urgentes. Buen momento para planificar la semana.',
  };
}
