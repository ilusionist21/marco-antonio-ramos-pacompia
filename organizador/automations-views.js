import {
  AUTOMATION_STATUS_META,
  DEFAULT_TIMEZONE,
  WATCH_STATUS_LABELS,
  formatLocalDateTime,
} from './orchestrator-store.js?v=22'

export const autoUiState = {
  tab: 'rules', // 'rules' | 'watches' | 'history' | 'system'
  subView: 'active', // 'active' | 'trash'
  selectedIds: new Set(),
  historyFilter: 'all', // 'all' | 'dry_run' | 'failed' | 'system'
  builderOpen: false,
  editingId: null,
  nlText: '',
  nlProposal: null,
  watchPreview: null,
  maintPreview: null,
}

const TRIGGER_LABELS = {
  'project.created': 'Cuando se crea un proyecto en GitHub',
  'task.due_soon': 'Cuando una tarea está próxima a vencer',
  'project.inactive': 'Cuando un proyecto lleva días sin actividad',
  'project.inactive_14d': 'Cuando un proyecto lleva días sin actividad',
  'schedule.pending_projects': 'Resumen periódico de proyectos pendientes',
  'schedule.unfinished_tasks': 'Resumen diario de tareas sin terminar',
  'schedule.summary_daily': 'Resumen diario de tareas y proyectos',
  'delegation.completed': 'Cuando una IA externa termina un encargo',
  'web_watch.check': 'Vigilancia web de novedades y convocatorias',
}

const CHANNEL_LABELS = {
  panel: 'Panel',
  whatsapp: 'WhatsApp',
  panel_whatsapp: 'Panel + WhatsApp',
  none: 'Solo registrar',
}

const DAY_LABELS = {
  monday: 'Lunes', tuesday: 'Martes', wednesday: 'Miércoles',
  thursday: 'Jueves', friday: 'Viernes', saturday: 'Sábado', sunday: 'Domingo',
}

function statusPill(status, esc) {
  const key = AUTOMATION_STATUS_META[status] ? status : 'unconfigured'
  const meta = AUTOMATION_STATUS_META[key]
  return `<span class="auto-badge ${meta.cls}"><i class="dot"></i>${esc(meta.label)}</span>`
}

function scheduleLabel(rule) {
  const spec = rule.schedule_spec || {}
  if (rule.trigger_kind === 'event') return 'Al ocurrir el evento'
  if (spec.kind === 'daily') return `Diario · ${spec.time || '08:00'} (Lima)`
  if (spec.kind === 'weekly') return `${DAY_LABELS[spec.day] || 'Lunes'} · ${spec.time || '08:00'} (Lima)`
  const mins = Number(spec.minutes || 60)
  if (mins === 1440) return 'Todos los días'
  if (mins > 1440 && mins % 1440 === 0) return `Cada ${mins / 1440} días`
  if (mins === 60) return 'Cada hora'
  if (mins > 60 && mins % 60 === 0) return `Cada ${mins / 60} horas`
  return `Cada ${mins} min`
}

const ACTIONS_BY_TRIGGER = {
  'project.created': [
    ['create_onboarding_memory', 'Crear memoria inicial solo si falta'],
    ['notify_panel', 'Crear aviso sin duplicar la sincronización'],
  ],
  'task.due_soon': [
    ['suggest_free_slot', 'Sugerir bloque libre (sin crear cita)'],
    ['notify_panel', 'Crear aviso'],
  ],
  'project.inactive': [
    ['suggest_next_step', 'Añadir recomendación de siguiente paso'],
    ['notify_panel', 'Crear aviso'],
  ],
  'schedule.pending_projects': [
    ['count_active_projects', 'Contar proyectos activos o por revisar'],
    ['notify_panel', 'Crear aviso'],
  ],
  'schedule.unfinished_tasks': [
    ['count_open_tasks', 'Contar tareas abiertas'],
    ['notify_panel', 'Crear aviso'],
  ],
  'schedule.summary_daily': [
    ['daily_counts_summary', 'Resumir tareas y proyectos'],
    ['notify_panel', 'Crear aviso'],
  ],
  'delegation.completed': [
    ['notify_panel', 'Crear aviso cuando entregue la IA'],
  ],
  'web_watch.check': [
    ['dispatch_web_watch', 'Comprobar vigilancia web vinculada'],
  ],
}

const LEGACY_ACTION_MAP = {
  register_memory: 'create_onboarding_memory',
  create_notification: 'notify_panel',
  find_free_slot: 'suggest_free_slot',
  create_followup_recommendation: 'suggest_next_step',
}

function activeActionKeys(rule) {
  const normTrig = rule?.trigger_event === 'project.inactive_14d' ? 'project.inactive' : (rule?.trigger_event || 'task.due_soon')
  const allowed = (ACTIONS_BY_TRIGGER[normTrig] || []).map(([k]) => k)
  if (!Array.isArray(rule?.actions) || rule.actions.length === 0) return new Set(allowed)
  const out = new Set()
  for (const item of rule.actions) {
    const raw = typeof item === 'string' ? item.toLowerCase() : String(item?.type || '').toLowerCase()
    const mapped = LEGACY_ACTION_MAP[raw] || raw
    if (allowed.includes(mapped)) out.add(mapped)
  }
  return out.size > 0 ? out : new Set(allowed)
}

function ruleSummaryText(rule) {
  const cond = rule.conditions || {}
  if (rule.trigger_event === 'task.due_soon') {
    return `Si faltan menos de ${cond.hours_before || 48} h y sigue abierta, busca un bloque libre sin crear citas automáticas.`
  }
  if (rule.trigger_event === 'project.inactive' || rule.trigger_event === 'project.inactive_14d') {
    return `Si lleva ${cond.inactive_days || 14} días sin actividad${cond.keyword ? ` («${cond.keyword}»)` : ''}, sugiere un siguiente paso.`
  }
  if (rule.trigger_event === 'project.created') {
    return 'La sincronización de GitHub registra el repositorio y sus tareas/aviso; el motor asegura memoria si falta y evita duplicar avisos (no genera descripciones IA desde SQL).'
  }
  if (rule.trigger_event === 'delegation.completed') {
    return `Avisa cuando ${cond.agent ? cond.agent : 'cualquier IA externa'} entregue un encargo.`
  }
  return rule.description || TRIGGER_LABELS[rule.trigger_event] || 'Regla programada'
}

function renderRuleCard(a, { esc, icon, tz, disabledAttr, isTrash }) {
  const checked = autoUiState.selectedIds.has(a.id) ? 'checked' : ''
  const nextTxt = a.next_run_at ? formatLocalDateTime(a.next_run_at, tz) : (a.trigger_kind === 'event' ? 'En espera de evento' : '—')
  const lastTxt = a.last_run_at ? formatLocalDateTime(a.last_run_at, tz) : 'Sin ejecuciones'
  const canToggle = !a.is_system && !isTrash
  return `
  <article class="orch-card auto-card ${checked ? 'is-selected' : ''}" data-rule-id="${esc(a.id)}">
    <div class="auto-card-top">
      <label class="auto-check" title="Seleccionar">
        <input type="checkbox" data-auto-select="${esc(a.id)}" ${checked} ${disabledAttr}>
      </label>
      <div class="growz">
        <div class="auto-title-row">
          <h4>${esc(a.name)}</h4>
          ${statusPill(a.status, esc)}
        </div>
        <p class="muted prose">${esc(ruleSummaryText(a))}</p>
      </div>
    </div>
    <dl class="auto-meta">
      <div><dt>Cuando</dt><dd>${esc(TRIGGER_LABELS[a.trigger_event] || a.trigger_event)}</dd></div>
      <div><dt>Frecuencia</dt><dd>${esc(scheduleLabel(a))}</dd></div>
      <div><dt>Aviso</dt><dd>${esc(CHANNEL_LABELS[a.notify_channel] || 'Panel')}</dd></div>
      <div><dt>Última</dt><dd>${esc(lastTxt)}</dd></div>
      <div><dt>Próxima</dt><dd>${esc(nextTxt)}</dd></div>
      <div><dt>Ejecuciones</dt><dd>${Number(a.run_count ?? a.runs ?? 0)}</dd></div>
    </dl>
    ${a.last_error ? `<p class="auto-err">${icon('info')}${esc(a.last_error)}</p>` : ''}
    <div class="auto-actions">
      ${isTrash ? `
        <button class="btn" data-auto-act="restore" data-id="${esc(a.id)}" ${disabledAttr}>${icon('undo-2')}Restaurar</button>
        <button class="btn danger" data-auto-act="hard-delete" data-id="${esc(a.id)}" ${disabledAttr}>${icon('trash-2')}Borrar definitivo</button>
      ` : `
        <button class="btn" data-auto-act="run-dry" data-id="${esc(a.id)}" ${disabledAttr}>${icon('eye')}Probar sin cambios</button>
        <button class="btn" data-auto-act="run-manual" data-id="${esc(a.id)}" ${disabledAttr}>${icon('circle-play')}Ejecutar ahora</button>
        ${canToggle ? `<button class="btn" data-auto-act="${a.enabled ? 'pause' : 'reactivate'}" data-id="${esc(a.id)}" ${disabledAttr}>${icon(a.enabled ? 'pause' : 'circle-play')}${a.enabled ? 'Pausar' : 'Reactivar'}</button>` : ''}
        <button class="btn" data-auto-act="edit" data-id="${esc(a.id)}" ${disabledAttr}>${icon('pencil')}Editar</button>
        <button class="btn" data-auto-act="duplicate" data-id="${esc(a.id)}" ${disabledAttr}>${icon('copy')}Duplicar</button>
        <button class="btn" data-auto-act="history" data-id="${esc(a.id)}" ${disabledAttr}>${icon('clock-3')}Historial</button>
        <button class="btn danger" data-auto-act="trash" data-id="${esc(a.id)}" ${disabledAttr}>${icon('trash-2')}Eliminar</button>
      `}
    </div>
  </article>`
}

function renderBuilderForm({ state, esc, icon, disabledAttr }) {
  const editing = autoUiState.editingId
    ? (state.automations || []).find(a => a.id === autoUiState.editingId)
    : null
  const trig = editing?.trigger_event === 'project.inactive_14d' ? 'project.inactive' : (editing?.trigger_event || 'task.due_soon')
  const spec = editing?.schedule_spec || {}
  const cond = editing?.conditions || {}
  const chosenActions = activeActionKeys(editing || { trigger_event: trig })
  const actionOptions = ACTIONS_BY_TRIGGER[trig] || []
  const watches = state.web_watches || []
  return `
  <article class="orch-card auto-builder">
    <div class="card-head">
      <h3>${editing ? 'Editar automatización' : 'Constructor visual · CUANDO / SI / FRECUENCIA / ENTONCES / AVISAR POR'}</h3>
      <button class="btn" data-auto-act="close-builder">${icon('x')}Cerrar</button>
    </div>
    <form id="auto-builder-form" class="settings-form">
      <input type="hidden" name="id" value="${esc(editing?.id || '')}">
      <div class="split">
        <label>Nombre claro<input name="name" required maxlength="100" value="${esc(editing?.name || '')}" placeholder="Ej. Revisar tareas antes de vencer" ${disabledAttr}></label>
        <label>5. AVISAR POR
          <select name="notify_channel" ${disabledAttr}>
            ${Object.entries(CHANNEL_LABELS).map(([k, lbl]) => `<option value="${k}" ${(editing?.notify_channel || 'panel') === k ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
          </select>
        </label>
      </div>
      <div class="builder-flow">
        <label><span><strong>1. CUANDO</strong> (disparador seguro)</span>
          <select name="trigger_event" ${disabledAttr}>
            ${Object.entries(TRIGGER_LABELS).filter(([k]) => k !== 'project.inactive_14d').map(([k, lbl]) => `<option value="${k}" ${trig === k ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
          </select>
        </label>
        <div class="split">
          <label><span><strong>2. SI</strong> · Horas antes (tareas)</span><input name="hours_before" type="number" min="1" max="336" value="${esc(cond.hours_before ?? 48)}" ${disabledAttr}></label>
          <label><span><strong>2. SI</strong> · Días inactivo (proyectos)</span><input name="inactive_days" type="number" min="1" max="365" value="${esc(cond.inactive_days ?? 14)}" ${disabledAttr}></label>
        </div>
        <div class="split">
          <label>Palabra clave o proyecto (opcional)<input name="keyword" maxlength="80" value="${esc(cond.keyword || '')}" placeholder="Ej. tesis" ${disabledAttr}></label>
          <label>Agente IA (opcional)<input name="agent" maxlength="40" value="${esc(cond.agent || '')}" placeholder="Ej. muse, dot o vacío = todos" ${disabledAttr}></label>
        </div>
        <div class="split">
          <label><span><strong>3. FRECUENCIA</strong> (ciclo de 15 min)</span>
            <select name="sched_kind" ${disabledAttr}>
              <option value="interval" ${(spec.kind || 'interval') === 'interval' ? 'selected' : ''}>Intervalo regular</option>
              <option value="daily" ${spec.kind === 'daily' ? 'selected' : ''}>Todos los días (Lima)</option>
              <option value="weekly" ${spec.kind === 'weekly' ? 'selected' : ''}>Cada semana (Lima)</option>
            </select>
          </label>
          <label>Cada cuántos minutos (intervalo)<input name="sched_minutes" type="number" min="15" max="10080" value="${esc(spec.minutes ?? 60)}" ${disabledAttr}></label>
        </div>
        <div class="split">
          <label>Día semanal<select name="sched_day" ${disabledAttr}>${Object.entries(DAY_LABELS).map(([k, lbl]) => `<option value="${k}" ${(spec.day || 'monday') === k ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}</select></label>
          <label>Hora en Lima (precisión 15 min)<input name="sched_time" type="time" value="${esc(spec.time || '08:00')}" ${disabledAttr}></label>
        </div>
        <label>Vigilancia web vinculada (solo para «Vigilancia web»)
          <select name="watch_id" ${disabledAttr}>
            <option value="">Sin vincular (quedará «Sin configurar»)</option>
            ${watches.map(w => `<option value="${esc(w.id)}" ${editing?.watch_id === w.id ? 'selected' : ''}>${esc(w.alias)} — ${esc(w.url)}</option>`).join('')}
          </select>
        </label>
        <div>
          <strong>4. ENTONCES</strong> <small class="muted">(acciones reales implementadas)</small>
          <div class="action-checks">
            ${actionOptions.map(([k, lbl]) => `<label class="inline-chk"><input type="checkbox" name="actions" value="${esc(k)}" ${chosenActions.has(k) ? 'checked' : ''} ${disabledAttr}>${esc(lbl)}</label>`).join('')}
          </div>
        </div>
      </div>
      <label>Descripción breve<input name="description" maxlength="400" value="${esc(editing?.description || '')}" placeholder="Qué debe hacer Zafiro y por qué" ${disabledAttr}></label>
      <div class="quick-row lower">
        <label class="inline-chk"><input type="checkbox" name="enabled" ${!editing || editing.enabled ? 'checked' : ''} ${disabledAttr}>Activar al guardar</label>
        <button class="btn primary" type="submit" ${disabledAttr}>${icon('save')}${editing ? 'Guardar cambios' : 'Crear automatización'}</button>
      </div>
    </form>
  </article>`
}

function renderRulesTab({ state, esc, icon, tz, disabledAttr }) {
  const isTrash = autoUiState.subView === 'trash'
  const rules = isTrash ? (state.automations_trash || []) : (state.automations || []).filter(a => !a.is_system)
  const trashCount = (state.automations_trash || []).length
  const selCount = [...autoUiState.selectedIds].filter(id => rules.some(r => r.id === id)).length
  const prop = autoUiState.nlProposal

  return `
  <article class="orch-card nl-box">
    <form id="auto-nl-form" class="nl-form">
      <div class="growz">
        <label for="auto-nl-input"><strong>Crear o gestionar con lenguaje natural</strong></label>
        <input id="auto-nl-input" name="text" maxlength="380" value="${esc(autoUiState.nlText)}" placeholder="Ej. Todos los lunes a las 8am dime qué proyectos tengo pendientes" ${disabledAttr}>
      </div>
      <button class="btn primary" type="submit" ${disabledAttr}>${icon('activity')}Interpretar</button>
    </form>
    ${prop ? `
      <div class="nl-proposal">
        <p><strong>${esc(prop.used_ai ? 'Propuesta interpretada por Gemini (capa gratuita)' : 'Propuesta estructurada')}</strong> · ${esc(prop.message)}</p>
        <div class="auto-actions">
          ${prop.intent === 'create' && prop.draft && !prop.needs_url ? `<button class="btn primary" data-auto-act="confirm-nl-create" ${disabledAttr}>${icon('check')}Confirmar y guardar</button>` : ''}
          ${prop.intent === 'pause_proposal' && prop.matched_rules?.length ? prop.matched_rules.map(m => `<button class="btn" data-auto-act="pause" data-id="${esc(m.id)}" ${disabledAttr}>Pausar «${esc(m.name)}»</button>`).join('') : ''}
          ${prop.intent === 'delete_proposal' && prop.matched_rules?.length ? prop.matched_rules.map(m => `<button class="btn danger" data-auto-act="trash" data-id="${esc(m.id)}" ${disabledAttr}>Mover «${esc(m.name)}» a papelera</button>`).join('') : ''}
          <button class="btn" data-auto-act="clear-nl">Descartar</button>
        </div>
      </div>` : ''}
  </article>

  <div class="orch-toolbar auto-toolbar">
    <div class="seg-group" role="tablist" aria-label="Vista de reglas">
      <button class="btn ${!isTrash ? 'primary' : ''}" data-auto-act="subview" data-sub="active">Activas (${(state.automations || []).filter(a => !a.is_system).length})</button>
      <button class="btn ${isTrash ? 'primary' : ''}" data-auto-act="subview" data-sub="trash">Papelera (${trashCount})</button>
    </div>
    <button class="btn primary" data-auto-act="open-builder" ${disabledAttr}>${icon('plus')}Constructor visual</button>
  </div>

  ${selCount > 0 ? `
    <div class="bulk-bar">
      <span><strong>${selCount}</strong> seleccionada(s)</span>
      ${isTrash
        ? `<button class="btn" data-auto-act="bulk-restore" ${disabledAttr}>Restaurar</button><button class="btn danger" data-auto-act="bulk-hard-delete" ${disabledAttr}>Borrar definitivo</button>`
        : `<button class="btn" data-auto-act="bulk-pause" ${disabledAttr}>Pausar</button><button class="btn" data-auto-act="bulk-reactivate" ${disabledAttr}>Reactivar</button><button class="btn danger" data-auto-act="bulk-trash" ${disabledAttr}>Mover a papelera</button>`}
      <button class="btn" data-auto-act="clear-sel">Limpiar</button>
    </div>` : ''}

  ${autoUiState.builderOpen ? renderBuilderForm({ state, esc, icon, disabledAttr }) : ''}

  <div class="auto-grid">
    ${rules.map(a => renderRuleCard(a, { esc, icon, tz, disabledAttr, isTrash })).join('') ||
      `<article class="orch-card"><p class="muted">${isTrash ? 'La papelera de automatizaciones está vacía.' : (state.loaded_from_cloud ? 'Todavía no tienes reglas personales. Usa el constructor visual o escribe en lenguaje natural.' : 'Inicia sesión para consultar tus automatizaciones.')}</p></article>`}
  </div>`
}

function renderWatchesTab({ state, esc, icon, tz, disabledAttr }) {
  const watches = state.web_watches || []
  const sources = state.saved_sources || []
  const results = state.web_watch_results || []
  const cronReady = Boolean(state.watch_worker_ready)

  return `
  ${!cronReady ? `
    <div class="scope-banner warn-banner">
      ${icon('info')}
      <span><strong>Vigilancia automática sin configurar:</strong> falta vincular el secreto interno de cron entre Supabase Vault y Edge Secrets. Puedes guardar fuentes, previsualizar y ejecutar revisiones manualmente ahora mismo.</span>
    </div>` : ''}

  <div class="orch-grid">
    <article class="orch-card">
      <div class="card-head"><h3>Nueva vigilancia web</h3></div>
      <form id="auto-watch-form" class="settings-form">
        <label>Enlace público (https://)<input name="url" type="url" required placeholder="https://ejemplo.org/convocatorias" ${disabledAttr}></label>
        <div class="split split-alias">
          <label>Nombre personalizado<input name="alias" maxlength="80" placeholder="Ej. Convocatorias UNA Puno" ${disabledAttr}></label>
          <label>Frecuencia (min)<input name="frequency_minutes" type="number" min="30" max="10080" value="360" ${disabledAttr}></label>
        </div>
        <label>Palabras clave (opcional, separadas por coma)<input name="keywords" placeholder="inteligencia artificial, informática" ${disabledAttr}></label>
        <div class="split">
          <label>Aviso por
            <select name="destination" ${disabledAttr}>
              <option value="panel">Solo panel</option>
              <option value="panel_whatsapp">Panel + WhatsApp</option>
            </select>
          </label>
          <label>Primera lectura
            <select name="include_current" ${disabledAttr}>
              <option value="0">Solo novedades futuras</option>
              <option value="1">Incluir vigentes ahora</option>
            </select>
          </label>
        </div>
        <div class="quick-row lower">
          <button class="btn" type="button" data-auto-act="preview-watch" ${disabledAttr}>${icon('eye')}Previsualizar</button>
          <button class="btn primary" type="submit" ${disabledAttr}>${icon('plus')}Guardar vigilancia</button>
        </div>
      </form>
      ${autoUiState.watchPreview ? `<p class="muted preview-note">${esc(autoUiState.watchPreview)}</p>` : ''}
    </article>

    <article class="orch-card">
      <div class="card-head"><h3>Fuentes guardadas (${sources.length})</h3></div>
      <form id="auto-source-form" class="settings-form compact-form">
        <div class="split">
          <label>Alias<input name="alias" required maxlength="80" placeholder="Portal laboral" ${disabledAttr}></label>
          <label>URL pública<input name="url" type="url" required placeholder="https://..." ${disabledAttr}></label>
        </div>
        <button class="btn" type="submit" ${disabledAttr}>${icon('book-marked')}Guardar fuente</button>
      </form>
      <div class="mini-list">
        ${sources.map(s => `
          <div class="mini-item">
            <div class="growz">
              <strong>${esc(s.alias)}</strong>
              <small>${esc(s.domain)} · ${esc(s.url)}</small>
            </div>
            <button class="btn danger" data-auto-act="delete-source" data-id="${esc(s.id)}" ${disabledAttr}>Quitar</button>
          </div>`).join('') || '<p class="muted">Sin fuentes guardadas aún.</p>'}
      </div>
    </article>
  </div>

  <article class="orch-card">
    <div class="card-head"><h3>Vigilancias activas (${watches.length})</h3></div>
    <div class="mini-list">
      ${watches.map(w => `
        <div class="mini-item watch-row">
          <div class="growz">
            <strong>${esc(w.alias)}</strong> ${statusPill(w.enabled ? (cronReady ? 'active' : 'unconfigured') : 'paused', esc)}
            <small>${esc(w.url)} · Cada ${w.frequency_minutes} min · Estado: ${esc(WATCH_STATUS_LABELS[w.status] || w.status)}</small>
            ${w.last_error ? `<small class="auto-err">${esc(w.last_error)}</small>` : ''}
          </div>
          <div class="auto-actions">
            <button class="btn" data-auto-act="run-watch" data-id="${esc(w.id)}" ${disabledAttr}>${icon('refresh-cw')}Revisar ahora</button>
            <button class="btn" data-auto-act="toggle-watch" data-id="${esc(w.id)}" data-enabled="${w.enabled ? '0' : '1'}" ${disabledAttr}>${w.enabled ? 'Pausar' : 'Activar'}</button>
            <button class="btn danger" data-auto-act="delete-watch" data-id="${esc(w.id)}" ${disabledAttr}>Eliminar</button>
          </div>
        </div>`).join('') || '<p class="muted">Aún no hay vigilancias registradas.</p>'}
    </div>
  </article>

  <article class="orch-card">
    <div class="card-head"><h3>Resultados anteriores y novedades (${results.length})</h3></div>
    <div class="mini-list">
      ${results.slice(0, 25).map(r => `
        <div class="mini-item">
          <div class="growz">
            <strong>${esc(r.title)}</strong>
            <p class="muted">${esc(r.entity || '')}${r.deadline_text ? ` · Cierre: ${esc(r.deadline_text)}` : ''}</p>
            <small>${esc(r.change_kind || 'baseline')} · ${esc(formatLocalDateTime(r.first_seen_at, tz))}</small>
          </div>
          ${r.direct_url ? `<a class="btn" href="${esc(r.direct_url)}" target="_blank" rel="noopener noreferrer">Abrir enlace</a>` : ''}
        </div>`).join('') || '<p class="muted">Sin hallazgos todavía.</p>'}
    </div>
  </article>`
}

function renderHistoryTab({ state, esc, tz }) {
  const autoById = new Map((state.automations || []).concat(state.automations_trash || []).map(a => [a.id, a.name]))
  const filter = autoUiState.historyFilter
  const autoRuns = (state.automation_runs || []).map(r => ({
    kind: 'rule',
    mode: r.mode,
    name: autoById.get(r.automation_id) || 'Regla personal',
    status: r.status,
    summary: r.error_message || r.summary || '—',
    at: r.started_at,
    duration_ms: r.duration_ms,
    extra: r.notifications_created ? `${r.notifications_created} aviso(s)` : '',
  }))
  const sysRuns = (state.job_runs || []).map(r => ({
    kind: 'system',
    mode: 'system',
    name: r.job_key,
    status: r.status,
    summary: r.error_message || r.summary || '—',
    at: r.started_at,
    duration_ms: null,
    extra: 'Sistema',
  }))
  const all = [...autoRuns, ...sysRuns]
    .sort((a, b) => (Date.parse(b.at || 0) || 0) - (Date.parse(a.at || 0) || 0))
    .filter(r => {
      if (filter === 'dry_run') return r.mode === 'dry_run'
      if (filter === 'failed') return r.status === 'failed'
      if (filter === 'system') return r.kind === 'system'
      return true
    })
  const modeLabel = { auto: 'Automática', manual: 'Manual', dry_run: 'Simulación', system: 'Sistema' }

  return `
  <div class="orch-toolbar">
    <div class="seg-group">
      ${[['all', 'Todas'], ['dry_run', 'Simulaciones'], ['failed', 'Errores'], ['system', 'Sistema']].map(([k, lbl]) =>
        `<button class="btn ${filter === k ? 'primary' : ''}" data-auto-act="hist-filter" data-filter="${k}">${lbl}</button>`).join('')}
    </div>
  </div>
  <article class="orch-card">
    <div class="card-head"><h3>Historial de ejecuciones (${all.length})</h3></div>
    <div class="table-wrap">
      <table class="auto-table">
        <thead><tr><th>Fecha (Lima)</th><th>Regla / Proceso</th><th>Modo</th><th>Estado</th><th>Resultado</th></tr></thead>
        <tbody>
          ${all.slice(0, 80).map(r => `
            <tr>
              <td class="num">${esc(formatLocalDateTime(r.at, tz))}</td>
              <td><strong>${esc(r.name)}</strong>${r.extra ? `<br><small class="muted">${esc(r.extra)}</small>` : ''}</td>
              <td>${esc(modeLabel[r.mode] || r.mode)}</td>
              <td>${esc(r.status)}${r.duration_ms !== null && r.duration_ms !== undefined ? ` · ${r.duration_ms} ms` : ''}</td>
              <td>${esc(r.summary)}</td>
            </tr>`).join('') || '<tr><td colspan="5" class="muted">Sin registros para este filtro todavía.</td></tr>'}
        </tbody>
      </table>
    </div>
  </article>`
}

function renderSystemTab({ state, esc, icon, tz, disabledAttr }) {
  const pol = state.maintenance_policy || {
    enabled: false, notifications_trash_days: 30, automation_runs_days: 30, watch_results_days: 90, temp_audio_immediate: true,
  }
  const mp = autoUiState.maintPreview

  return `
  <div class="scope-banner">
    ${icon('check-circle-2')}
    <span><strong>Procesos protegidos del sistema:</strong> estas tareas internas mantienen la sincronización, la salud y las automatizaciones. No se pueden eliminar desde las reglas personales.</span>
  </div>

  <article class="orch-card">
    <div class="card-head"><h3>Trabajos internos en la nube (${(state.jobs || []).length})</h3></div>
    <div class="mini-list">
      ${(state.jobs || []).map(j => {
        const isWatch = j.job_key === 'check_web_watches'
        const pendingCron = isWatch && !state.watch_worker_ready
        const st = pendingCron ? 'unconfigured' : (j.last_status === 'success' ? 'active' : j.last_status === 'failed' ? 'error' : 'waiting')
        return `
        <div class="mini-item">
          <div class="growz">
            <strong>${esc(j.title || j.job_key)}</strong> ${statusPill(st, esc)}
            <small>${esc(j.interval_label || j.cron_expression || '')} · Última: ${esc(formatLocalDateTime(j.last_run_at, tz))}${j.next_run_at ? ` · Próxima: ${esc(formatLocalDateTime(j.next_run_at, tz))}` : ''}</small>
            ${pendingCron ? `<small class="auto-err">Falta configurar el secreto de cron para ejecutar automáticamente.</small>` : ''}
            ${j.last_error ? `<small class="auto-err">${esc(j.last_error)}</small>` : ''}
          </div>
          <span class="pill-lock">${icon('lock')}Solo lectura</span>
        </div>`
      }).join('') || '<p class="muted">Inicia sesión para consultar los procesos internos.</p>'}
    </div>
  </article>

  <article class="orch-card">
    <div class="card-head">
      <div><h3>Limpieza automática (Fileman)</h3><small class="muted">Estado actual: Desactivada en desarrollo · sin purga automática programada</small></div>
    </div>
    <p class="muted prose">La papelera conserva elementos hasta que exista un trabajo programado aprobado. Nunca se eliminan memorias, notas, agenda, proyectos, tareas, originales de informes ni credenciales.</p>
    <form id="auto-maint-form" class="settings-form">
      <div class="split">
        <label>Referencia papelera de notificaciones y reglas (días)<input name="notifications_trash_days" type="number" min="7" max="365" value="${esc(pol.notifications_trash_days ?? 30)}" ${disabledAttr}></label>
        <label>Referencia historial técnico (días)<input name="automation_runs_days" type="number" min="7" max="365" value="${esc(pol.automation_runs_days ?? 30)}" ${disabledAttr}></label>
      </div>
      <div class="split">
        <label>Referencia resultados web no guardados (días)<input name="watch_results_days" type="number" min="14" max="365" value="${esc(pol.watch_results_days ?? 90)}" ${disabledAttr}></label>
        <label class="inline-chk"><input type="checkbox" name="temp_audio_immediate" ${pol.temp_audio_immediate !== false ? 'checked' : ''} ${disabledAttr}>Limpiar audios temporales al terminar</label>
      </div>
      <div class="quick-row lower">
        <span class="pill-lock">${icon('lock')}Purga automática desactivada</span>
        <button class="btn" type="button" data-auto-act="preview-maint" ${disabledAttr}>${icon('eye')}Simular limpieza</button>
        <button class="btn primary" type="submit" ${disabledAttr}>${icon('save')}Guardar plazos de referencia</button>
      </div>
    </form>
    ${mp ? `<p class="muted preview-note">Simulación: papelera notificaciones (${mp.candidates?.notifications_trash ?? 0}), papelera reglas (${mp.candidates?.automations_trash ?? 0}), historial antiguo (${mp.candidates?.automation_runs ?? 0}), resultados web (${mp.candidates?.watch_results ?? 0}). Sin borrados ejecutados.</p>` : ''}
  </article>

  <article class="orch-card">
    <div class="card-head"><h3>Avisos proactivos por WhatsApp (8 categorías)</h3><small class="muted">Inician desactivados hasta tu autorización</small></div>
    <form id="orch-proactive-form" class="settings-form">
      ${(() => {
        const p = state.proactive_prefs || {}
        const row = (key, label, extraHtml) => {
          const cfg = p[key] || { enabled: false }
          return `<div class="mini-item proactive-row">
            <label class="growz proactive-label">
              <input type="checkbox" name="${key}_enabled" ${cfg.enabled ? 'checked' : ''} ${disabledAttr}>
              <span><strong>${esc(label)}</strong><br><small class="muted">Estado: ${cfg.enabled ? 'Activado' : 'Desactivado'}</small></span>
            </label>
            <div class="proactive-controls">${extraHtml(cfg)}</div>
          </div>`
        }
        return [
          row('morning_briefing', 'Resumen diario por la mañana', c => `<input aria-label="Hora mañana" type="time" name="morning_briefing_time" value="${esc(c.time || '07:30')}" ${disabledAttr}>`),
          row('meeting_reminders', 'Recordatorios antes de reuniones', c => `<input aria-label="Minutos antes" class="proactive-num" type="number" min="5" max="120" name="meeting_reminders_minutes_before" value="${esc(c.minutes_before ?? 15)}" ${disabledAttr}> <small class="muted">min</small>`),
          row('overdue_tasks', 'Avisos de tareas vencidas', c => `<input aria-label="Hora vencidas" type="time" name="overdue_tasks_time" value="${esc(c.time || '09:00')}" ${disabledAttr}>`),
          row('new_repos', 'Notificación de repositorios nuevos', () => `<small class="muted">Al detectar evento</small>`),
          row('inactive_projects', 'Proyectos sin actividad', c => `<input aria-label="Días inactividad" class="proactive-days" type="number" min="3" max="90" name="inactive_projects_days" value="${esc(c.days ?? 14)}" ${disabledAttr}> <input aria-label="Hora inactivos" type="time" name="inactive_projects_time" value="${esc(c.time || '10:00')}" ${disabledAttr}>`),
          row('evening_summary', 'Resumen nocturno', c => `<input aria-label="Hora noche" type="time" name="evening_summary_time" value="${esc(c.time || '21:00')}" ${disabledAttr}>`),
          row('weekly_summary', 'Resumen semanal', c => `<select aria-label="Día semanal" name="weekly_summary_day" ${disabledAttr}>${['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].map((d,i)=>`<option value="${d}" ${(c.day||'sunday')===d?'selected':''}>${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'][i]}</option>`).join('')}</select> <input aria-label="Hora semanal" type="time" name="weekly_summary_time" value="${esc(c.time || '19:00')}" ${disabledAttr}>`),
          row('monthly_summary', 'Resumen mensual', c => `<input aria-label="Día del mes" class="proactive-days" type="number" min="1" max="28" name="monthly_summary_day" value="${esc(c.day ?? 1)}" ${disabledAttr}> <input aria-label="Hora mensual" type="time" name="monthly_summary_time" value="${esc(c.time || '09:00')}" ${disabledAttr}>`),
        ].join('')
      })()}
      <div class="quick-row lower">
        <button class="btn primary" type="submit" ${disabledAttr}>${icon('save')}Guardar avisos proactivos</button>
      </div>
    </form>
  </article>`
}

export function renderAutomationsCenter({ state, esc, icon }) {
  const tz = state.profile?.timezone || DEFAULT_TIMEZONE
  const disabledAttr = state.loaded_from_cloud ? '' : 'disabled'
  const tab = autoUiState.tab
  const tabs = [
    ['rules', 'Mis automatizaciones', 'circle-play'],
    ['watches', 'Vigilancia web', 'globe'],
    ['history', 'Historial de ejecuciones', 'clock-3'],
    ['system', 'Procesos del sistema', 'settings-2'],
  ]
  const body = tab === 'watches'
    ? renderWatchesTab({ state, esc, icon, tz, disabledAttr })
    : tab === 'history'
      ? renderHistoryTab({ state, esc, tz })
      : tab === 'system'
        ? renderSystemTab({ state, esc, icon, tz, disabledAttr })
        : renderRulesTab({ state, esc, icon, tz, disabledAttr })

  return `
  <section class="orch-stack">
    <nav class="auto-tabs" role="tablist" aria-label="Secciones de automatizaciones">
      ${tabs.map(([k, lbl, ic]) =>
        `<button type="button" role="tab" aria-selected="${tab === k}" class="auto-tab ${tab === k ? 'is-active' : ''}" data-auto-act="tab" data-tab="${k}">${icon(ic)}<span>${esc(lbl)}</span></button>`
      ).join('')}
    </nav>
    ${body}
  </section>`
}
