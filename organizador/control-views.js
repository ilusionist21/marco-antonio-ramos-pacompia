import {calendar, focusState} from './personal.js?v=22'
import {
  ALL_DAY_HOURS,
  buildLookupBundle,
  buildPersonalAgendaEntries,
  entriesOnDay,
  filterAgendaEntries,
  getWeekDays,
  isPersonalEvent,
  isPersonalReminder,
} from './personal-filter.js?v=5'
import {
  DEFAULT_TIMEZONE,
  INTEGRATION_STATUS_LABELS,
  PROVIDER_STATUS_LABELS,
  SYNC_LABELS,
  WATCH_STATUS_LABELS,
  detectLocalConflicts,
  formatLocalDateTime,
  formatLocalTime,
  getOwnerSession,
  localDateString,
} from './orchestrator-store.js?v=22'

function renderAuthBanner(state, esc, icon) {
  const sess = getOwnerSession()
  const pendingHtml = (state.pending_ops || []).length
    ? `<div class="alert-banner pending-banner" role="status">
        ${icon('info')}
        <div class="growz"><strong>Operaciones pendientes sin conexión (${state.pending_ops.length}):</strong>
          No se han confirmado en Supabase todavía.</div>
        <button class="btn" data-orch="retry-pending">${icon('refresh-cw')}Reintentar envío</button>
      </div>`
    : ''

  if (!sess) {
    return `${pendingHtml}<div class="session-bar">
      ${icon('lock')}
      <div class="growz">
        <strong>Sesión de propietario no iniciada</strong>
        <p class="muted">Los datos personales, la agenda, la memoria y las métricas del servidor se cargan únicamente tras autenticar tu sesión temporal (12&nbsp;h, solo en esta pestaña).</p>
      </div>
      <button class="btn primary" data-orch="owner-login">Iniciar sesión</button>
    </div>`
  }

  return pendingHtml
}

function billingLabel(state) {
  if (state.cost_usd === null || state.billing_status === 'unknown_unverified') {
    return 'Desconocido (sin telemetría de facturación)'
  }
  return `$${state.cost_usd}`
}

function renderAgendaChip(entry, tz, esc, icon) {
  const isEvent = entry.type === 'event'
  const isReminder = entry.type === 'reminder'
  const timeLabel = entry.dateOnly
    ? 'Sin hora'
    : entry.allDay
      ? 'Todo el día'
      : isEvent && entry.endWhen
        ? `${formatLocalTime(entry.when, tz)}–${formatLocalTime(entry.endWhen, tz)}`
        : formatLocalTime(entry.when, tz)
  const typeLabel = isEvent ? 'Cita' : isReminder ? 'Recordatorio' : 'Vencimiento'
  const editAct = isEvent ? 'edit-event' : isReminder ? 'edit-reminder' : 'edit-task'
  const cancelAct = isEvent ? 'cancel-event' : isReminder ? 'cancel-reminder' : 'del-task'
  return `<div class="event-chip ${entry.status === 'proposed' ? 'proposed' : ''} chip-${esc(entry.type)}" ${isEvent ? `draggable="true" data-drag-event="${esc(entry.id)}"` : ''}>
    <button type="button" class="event-chip-main" data-z="detail" data-entry-type="${esc(entry.type)}" data-entry-id="${esc(entry.id)}">
      <strong>${esc(entry.title)}</strong>
      <small>${esc(timeLabel)} · ${esc(typeLabel)}</small>
    </button>
    <div class="event-chip-actions">
      <button type="button" class="icon" data-z="${editAct}" data-id="${esc(entry.id)}" title="Editar" aria-label="Editar ${esc(entry.title)}">${icon('pencil')}</button>
      <button type="button" class="icon" data-z="${cancelAct}" data-id="${esc(entry.id)}" title="${isEvent || isReminder ? 'Cancelar' : 'Retirar'}" aria-label="${isEvent || isReminder ? 'Cancelar' : 'Retirar'} ${esc(entry.title)}">${icon('trash-2')}</button>
    </div>
  </div>`
}

export function renderAgendaView({ state, projects, agendaMode = 'monthly', esc, icon }) {
  const tz = state.profile.timezone || DEFAULT_TIMEZONE
  const today = localDateString(new Date(), tz)
  const selectedDay = focusState.day || today
  focusState.day = selectedDay
  const lookups = buildLookupBundle(state)
  const personalEventsOnly = (state.loaded_from_cloud ? state.calendar_events : []).filter(e => isPersonalEvent(e, lookups))
  const conflicts = detectLocalConflicts(personalEventsOnly)
  const personalEntries = filterAgendaEntries(buildPersonalAgendaEntries(state, tz), focusState.agendaSearch)
  const personalActiveReminders = (state.loaded_from_cloud ? state.reminders : []).filter(
    r => isPersonalReminder(r, lookups) && ['pending', 'processing', 'failed', 'snoozed'].includes(r.status)
  )
  const disabledAttr = state.loaded_from_cloud ? '' : 'disabled'
  const searchHtml = `<label class="zfind agenda-search">${icon('search')}<input type="search" id="agenda-search" value="${esc(focusState.agendaSearch)}" placeholder="Buscar en mi agenda personal…" aria-label="Buscar en mi agenda personal"></label>`

  let calendarHtml = ''
  if (agendaMode === 'daily') {
    const dayEntries = entriesOnDay(personalEntries, selectedDay)
    const ongoingOrAllDay = dayEntries.filter(e => e.allDay || e.day < selectedDay)
    calendarHtml = `
      <div class="calnav daily-nav" style="margin-bottom:12px">
        <button type="button" data-z="day-step" data-delta="-1" aria-label="Día anterior">${icon('chevron-left')}</button>
        <button type="button" data-z="today">Hoy</button>
        <button type="button" data-z="day-step" data-delta="1" aria-label="Día siguiente">${icon('chevron-right')}</button>
        <strong style="margin-left:8px;font-size:14px">${esc(selectedDay)}</strong>
      </div>
      ${searchHtml}
      ${ongoingOrAllDay.length ? `<div class="all-day-row ongoing-row"><span class="hour-col">En curso</span><div class="slot-body">${ongoingOrAllDay.map(e => renderAgendaChip(e, tz, esc, icon)).join('')}</div></div>` : ''}
      <div class="schedule-slots">
        ${ALL_DAY_HOURS.map(h => {
          const hh = h.slice(0, 2)
          const slotEntries = dayEntries.filter(e => !e.allDay && e.day === selectedDay && formatLocalTime(e.when, tz).slice(0, 2) === hh)
          return `<div class="time-row" data-drop-date="${esc(selectedDay)}" data-drop-hour="${h}">
            <span class="hour-col">${h}</span>
            <div class="slot-body">
              ${slotEntries.map(e => renderAgendaChip(e, tz, esc, icon)).join('') || '<span class="slot-empty">Disponible</span>'}
            </div>
          </div>`
        }).join('')}
      </div>`
  } else if (agendaMode === 'weekly') {
    const days = getWeekDays(selectedDay)
    calendarHtml = `
      <div class="calnav daily-nav" style="margin-bottom:12px">
        <button type="button" data-z="week-step" data-delta="-7" aria-label="Semana anterior">${icon('chevron-left')}</button>
        <button type="button" data-z="today">Hoy</button>
        <button type="button" data-z="week-step" data-delta="7" aria-label="Semana siguiente">${icon('chevron-right')}</button>
        <strong style="margin-left:8px;font-size:14px">${esc(days[0])} – ${esc(days[6])}</strong>
      </div>
      ${searchHtml}
      <div class="week-grid">
      ${days.map(d => {
        const list = entriesOnDay(personalEntries, d)
        return `<div class="day-col ${d === selectedDay ? 'is-selected-day' : ''}">
          <header><button type="button" class="linkz" data-z="day" data-id="${esc(d)}"><strong>${esc(d)}</strong></button><span>${list.length}</span></header>
          <div class="slot-body">${list.map(e => renderAgendaChip(e, tz, esc, icon)).join('') || '<span class="slot-empty">Libre</span>'}</div>
        </div>`
      }).join('')}
    </div>`
  } else {
    calendarHtml = calendar({ state, projects, esc, icon })
  }
  return `
  <section class="orch-stack">
    ${renderAuthBanner(state, esc, icon)}
    <div class="orch-toolbar">
      <div class="modes" role="group" aria-label="Vista de agenda">
        <button class="btn ${agendaMode === 'monthly' ? 'primary' : ''}" data-orch="agenda-mode" data-mode="monthly">Mensual</button>
        <button class="btn ${agendaMode === 'weekly' ? 'primary' : ''}" data-orch="agenda-mode" data-mode="weekly">Semanal</button>
        <button class="btn ${agendaMode === 'daily' ? 'primary' : ''}" data-orch="agenda-mode" data-mode="daily">Diaria</button>
      </div>
      <div class="quick-row">
        ${state.google_oauth_configured ? `<button class="btn" data-orch="sync-google" ${disabledAttr}>${icon('refresh-cw')}Sincronizar Google</button>` : ''}
        <button class="btn" data-z="new-reminder" ${disabledAttr}>${icon('bell')}Recordatorio</button>
        <button class="btn primary" data-z="new-event" ${disabledAttr}>${icon('plus')}Nueva cita</button>
      </div>
    </div>

    ${conflicts.length ? `
      <div class="alert-banner" role="alert">
        ${icon('info')}
        <div>
          <strong>Conflicto en tu agenda (${conflicts.length}):</strong>
          «${esc(conflicts[0].a.title)}» coincide con «${esc(conflicts[0].b.title)}». Puedes reprogramar cualquiera desde editar o arrastrándola en la vista diaria.
        </div>
      </div>` : ''}

    <div class="orch-grid">
      <article class="orch-card span-2">
        <div class="card-head">
          <h3>Agenda personal (${esc(agendaMode === 'daily' ? `${selectedDay} · ${tz}` : agendaMode === 'weekly' ? `Semana de ${selectedDay} · ${tz}` : tz)})</h3>
          <span class="muted">Solo compromisos personales</span>
        </div>
        ${calendarHtml}
      </article>

      <article class="orch-card">
        <div class="card-head"><h3>${icon('clock-3')}Recordatorios (${personalActiveReminders.length})</h3><button class="text" data-z="new-reminder" ${disabledAttr}>+ Añadir</button></div>
        <div class="mini-list">
          ${personalActiveReminders.slice(0, 6).map(r => {
            const stLabel = { pending: 'Pendiente', processing: 'Enviando', sent: 'Enviado', delivered: 'Entregado', failed: 'Error', cancelled: 'Cancelado' }[r.status] || r.status
            const dotCls = r.status === 'failed' ? 'error' : 'active'
            const locked = Boolean(r.send_started_at) || ['sent', 'delivered'].includes(r.status)
            return `
            <div class="mini-item">
              <span class="dot ${dotCls}"></span>
              <div class="growz"><strong>${esc(r.title)}</strong><small>${esc(formatLocalDateTime(r.remind_at, tz))} · ${esc(stLabel)}${r.channel === 'whatsapp' ? ' · WhatsApp' : ' · Panel'}</small></div>
              ${!locked ? `<button type="button" class="icon" data-z="edit-reminder" data-id="${esc(r.id)}" aria-label="Editar ${esc(r.title)}" title="Editar">${icon('pencil')}</button>` : ''}
            </div>`
          }).join('') || `<p class="muted">${state.loaded_from_cloud ? 'Sin recordatorios personales activos.' : 'Inicia sesión para ver tus recordatorios.'}</p>`}
        </div>
        ${state.loaded_from_cloud ? `<div class="lower"><button class="linkz" data-orch="go" data-target="reminders">Gestionar todos los recordatorios ${icon('arrow-right')}</button></div>` : ''}
      </article>
    </div>
  </section>`
}

const GEMINI_SLOT_META = {
  available: { label: 'Disponible', cls: 'p-state-active' },
  cooldown: { label: 'En espera', cls: 'p-state-review' },
  degraded: { label: 'Degradada', cls: 'p-state-review' },
  paused: { label: 'Pausada', cls: 'p-state-paused' },
  invalid: { label: 'Inválida', cls: 'p-state-error' },
  duplicate: { label: 'Duplicada', cls: 'p-state-review' },
  unconfigured: { label: 'Sin configurar', cls: 'p-state-unknown' },
  retired: { label: 'Retirada', cls: 'p-state-archived' },
}

function slotCountLabel(today, total, lastAt) {
  if ((total === null || total === undefined) || (Number(total) === 0 && !lastAt)) return 'Sin datos'
  return `${Number(today ?? 0)} / ${Number(total ?? 0)}`
}

function slotAlias(slotKey) {
  if (!slotKey) return 'Sin atribuir'
  const m = String(slotKey).match(/^gemini-(\d+)$/)
  return m ? `Gemini ${m[1]}` : String(slotKey)
}

export function renderAICenterView({ state, esc, icon }) {
  const tz = state.profile.timezone || DEFAULT_TIMEZONE
  const disabledAttr = state.loaded_from_cloud ? '' : 'disabled'
  const pool = state.gemini_pool
  const hasPool = Boolean(pool && Array.isArray(pool.slots))
  const slots = hasPool ? pool.slots : []
  const geminiProv = state.providers.find(p => p.slug === 'gemini')
  const otherProviders = state.providers.filter(p => p.slug !== 'gemini')
  const modelName = pool?.model || geminiProv?.model || 'Sin datos'
  const availLabel = hasPool ? `${pool.available_count} / ${pool.configured_count}` : 'Sin datos'
  const globalUsageLabel = hasPool
    ? `${pool.calls_today} / ${pool.daily_call_limit}`
    : geminiProv
      ? `${geminiProv.calls_today} / ${geminiProv.daily_call_limit}`
      : 'Sin datos'
  const lastUsedLabel = pool?.last_used_label
    ? `${pool.last_used_label}`
    : 'Sin datos'
  const lastUsedSub = pool?.last_used_at ? formatLocalDateTime(pool.last_used_at, tz) : 'Sin turnos atribuidos aún'
  const predictedLabel = hasPool
    ? (pool.predicted_next_label || 'Ninguna elegible')
    : 'Sin datos'
  const unattrCalls = Number(pool?.legacy_unattributed_calls ?? 0)
  const unattrRows = Number(pool?.unattributed_usage_rows ?? 0)

  return `
  <section class="orch-stack">
    ${renderAuthBanner(state, esc, icon)}

    <article class="orch-card">
      <div class="card-head">
        <div>
          <h3>Gemini · Rotación por turnos</h3>
          <p class="muted prose">Zafiro es un solo asistente. Sus claves de Gemini se turnan una por mensaje (round robin); cada turno conserva la misma clave en todas sus rondas internas y respeta el límite global diario sin multiplicarlo.</p>
        </div>
        <button class="btn" data-orch="test-provider" data-slug="gemini" ${disabledAttr}>${icon('check-circle-2')}Probar rotación en nube</button>
      </div>

      ${hasPool && !pool.cursor_available ? `<div class="alert-banner pending-banner" role="status">${icon('info')}<div class="growz"><strong>Cursor compartido no disponible:</strong> No se creó un reparto alterno en memoria; Zafiro usará respaldo local hasta recuperar el servidor.</div></div>` : ''}

      <div class="kpi-strip kpi-z gemini-kpi">
        <div class="kpi"><strong>${esc(modelName)}</strong><span>Modelo configurado</span></div>
        <div class="kpi"><strong>${esc(availLabel)}</strong><span>Claves disponibles / configuradas</span></div>
        <div class="kpi"><strong>${esc(globalUsageLabel)}</strong><span>Llamadas globales hoy (UTC)${hasPool ? ` · ${pool.turns_today} turnos` : ''}</span></div>
        <div class="kpi"><strong>${esc(lastUsedLabel)}</strong><span>Última clave usada · ${esc(lastUsedSub)}</span></div>
        <div class="kpi"><strong>${esc(predictedLabel)}</strong><span>Siguiente prevista (no reserva turno al abrir)</span></div>
      </div>

      <p class="muted gemini-note">
        Recargar esta pantalla no consume Gemini ni avanza el turno. Facturación: ${esc(billingLabel(state))}. Todo consumo de pago permanece bloqueado.
        ${unattrCalls > 0 || unattrRows > 0 ? ` Hay ${unattrCalls > 0 ? `${unattrCalls} llamada(s) globales previas` : `${unattrRows} registro(s) previos`} sin dato de clave («Sin atribuir»).` : ''}
      </p>

      ${slots.length ? `
        <div class="table-wrap gemini-table-wrap">
          <table class="usage-table gemini-table">
            <thead>
              <tr>
                <th>Clave</th>
                <th>Estado</th>
                <th title="Hoy / Total">Turnos</th>
                <th title="Hoy / Total">Llamadas</th>
                <th>Última vez</th>
                <th>Disponible</th>
                <th>Control</th>
              </tr>
            </thead>
            <tbody>
              ${slots.map(s => {
                const meta = GEMINI_SLOT_META[s.status] || GEMINI_SLOT_META.unknown
                const canToggle = s.configured && s.status !== 'duplicate'
                const toggleLabel = s.owner_paused ? 'Reactivar clave' : 'Pausar clave'
                const nextAvail = s.cooldown_until
                  ? esc(formatLocalDateTime(s.cooldown_until, tz))
                  : s.status === 'paused'
                    ? 'Hasta reactivar'
                    : s.status === 'invalid'
                      ? 'Revisar secreto'
                      : '—'
                const lastAct = s.last_call_at ? esc(formatLocalDateTime(s.last_call_at, tz)) : 'Sin datos'
                const isNext = pool?.predicted_next_slot_key === s.slot_key
                return `
                  <tr>
                    <td class="gemini-slot-name" data-label="Clave"><strong>${esc(s.display_label)}</strong>${isNext ? '<span class="pill-next">Previsión</span>' : ''}</td>
                    <td data-label="Estado">
                      <span class="p-badge ${meta.cls}"><i class="dot"></i>${esc(meta.label)}</span>
                      ${s.last_error_code && s.status !== 'available' ? `<small class="slot-err">${esc(s.last_error_code)}</small>` : ''}
                    </td>
                    <td data-label="Turnos">${esc(slotCountLabel(s.turns_today, s.turns_total, s.last_turn_at))}</td>
                    <td data-label="Llamadas">${esc(slotCountLabel(s.calls_today, s.calls_total, s.last_call_at))}</td>
                    <td data-label="Última actividad">${lastAct}</td>
                    <td data-label="Disponible de nuevo">${nextAvail}</td>
                    <td data-label="Control">
                      ${canToggle ? `<button class="btn slot-btn" data-orch="toggle-gemini-slot" data-slot-key="${esc(s.slot_key)}" data-paused="${s.owner_paused ? '0' : '1'}" data-clear-invalid="${s.status === 'invalid' && s.owner_paused ? '1' : '0'}" ${disabledAttr}>${toggleLabel}</button>` : '<span class="muted">—</span>'}
                    </td>
                  </tr>`
              }).join('')}
            </tbody>
          </table>
        </div>` : `<p class="muted">${state.loaded_from_cloud ? 'Sin claves de Gemini registradas en el servidor todavía.' : 'Inicia sesión de propietario para consultar el reparto y estado real de las claves de Gemini.'}</p>`}
    </article>

    <article class="orch-card">
      <div class="card-head">
        <div>
          <h3>Roles lógicos (especialidades internas)</h3>
          <p class="muted prose">Los roles definen instrucciones y permisos internos. Nunca eligen ni bloquean una clave de Gemini; pausar un rol es independiente de pausar una clave.</p>
        </div>
      </div>
      <div class="cards-3">
        ${state.agents.length ? state.agents.map(a => `
          <article class="sub-card">
            <div class="card-head">
              <strong>${esc(a.name)}</strong>
              <button class="btn" data-orch="toggle-agent" data-slot="${a.slot}" data-enabled="${a.enabled ? '0' : '1'}" ${disabledAttr}>${a.enabled ? 'Activo' : 'Pausado'}</button>
            </div>
            <p class="muted">${esc(a.role)}</p>
            <div class="meta-rows">
              <span>Sincronización: <b>${esc(SYNC_LABELS[a.sync_status] || a.sync_status)}</b></span>
              <span>Operaciones registradas: <b>${a.requests}</b> · Pendientes: <b>${a.pending_events}</b></span>
            </div>
          </article>`).join('') : '<p class="muted">Inicia sesión para administrar las especialidades internas.</p>'}
      </div>
    </article>

    <article class="orch-card">
      <div class="card-head"><h3>Clientes MCP y estado de novedades</h3></div>
      <div class="mini-list">
        ${state.agent_sync_state.length ? state.agent_sync_state.map(s => `
          <div class="mini-item">
            <span class="dot ${s.sync_status === 'confirmed' ? 'active' : s.sync_status === 'sync_error' ? 'paused' : 'review'}"></span>
            <div class="growz">
              <strong>${esc(s.client_name)}</strong>
              <small>${esc(SYNC_LABELS[s.sync_status] || s.sync_status)} · ${s.supports_direct_push ? 'Envío directo' : 'Solo consulta bajo demanda'} · Confirmado hasta seq #${s.last_confirmed_seq ?? 0} · Pendientes: ${s.pending_events_count ?? 0}</small>
            </div>
          </div>`).join('') : '<p class="muted">Sin registros de clientes aún.</p>'}
      </div>
    </article>

    <article class="orch-card">
      <div class="card-head"><h3>Últimas operaciones de IA</h3></div>
      ${state.agent_usage.length ? `
        <div class="table-wrap">
          <table class="usage-table usage-history-table">
            <thead><tr><th>Fecha</th><th>Clave</th><th>Cliente / Rol</th><th>Operación</th><th>Modelo</th><th>Llamadas</th><th>Resultado</th><th>Coste</th></tr></thead>
            <tbody>
              ${state.agent_usage.slice(0, 15).map(u => `
                <tr>
                  <td data-label="Fecha">${esc(formatLocalDateTime(u.created_at, tz))}</td>
                  <td data-label="Clave">${u.deterministic ? 'Local' : esc(slotAlias(u.key_slot_key))}</td>
                  <td data-label="Cliente / Rol">${esc(u.client_name || '—')}</td>
                  <td data-label="Operación">${esc(u.operation || '—')}</td>
                  <td data-label="Modelo">${esc(u.model_used || 'local')}</td>
                  <td data-label="Llamadas">${u.http_calls ?? (u.deterministic ? 0 : '—')}</td>
                  <td data-label="Resultado">${u.success ? 'OK' : esc(u.error_message || 'Error')}</td>
                  <td data-label="Coste">${u.cost_usd === null || u.cost_usd === undefined ? 'Desconocido' : `$${u.cost_usd}`}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>` : '<p class="muted">Sin llamadas de generación registradas en la nube todavía.</p>'}
    </article>

    ${otherProviders.length ? `
      <details class="orch-card other-providers">
        <summary>Otros proveedores configurables (inactivos · ${otherProviders.length})</summary>
        <p class="muted prose">Ninguno está habilitado ni realiza llamadas automáticas. Zafiro mantiene el consumo de pago bloqueado.</p>
        <div class="cards-3">
          ${otherProviders.map(p => `
            <article class="sub-card">
              <div class="card-head">
                <strong>${esc(p.name)}</strong>
                <span class="p-badge p-state-unknown"><i class="dot"></i>${esc(PROVIDER_STATUS_LABELS[p.status] || p.status)}</span>
              </div>
              <div class="meta-rows">
                <span>Modelo: <b>${esc(p.model)}</b></span>
                <span>Credenciales: <b>${p.credentials_present}</b></span>
              </div>
            </article>`).join('')}
        </div>
      </details>` : ''}
  </section>`
}

export function renderNotificationsView({ state, esc, icon }) {
  const tz = state.profile.timezone || DEFAULT_TIMEZONE
  const disabledAttr = state.loaded_from_cloud ? '' : 'disabled'
  return `
  <section class="orch-stack">
    ${renderAuthBanner(state, esc, icon)}
    <article class="orch-card">
      <div class="card-head">
        <h3>Centro de notificaciones (${state.notifications.length})</h3>
        <button class="btn" data-orch="mark-all-read" ${disabledAttr}>${icon('check-check')}Marcar todo leído</button>
      </div>
      <div class="mini-list">
        ${state.notifications.map(n => `
          <div class="mini-item ${n.read ? '' : 'unread'}">
            <span class="dot ${n.priority === 'high' || n.priority === 'urgent' ? 'paused' : 'active'}"></span>
            <div class="growz">
              <strong>${esc(n.title)}</strong>
              <p class="muted prose">${esc(n.body)}</p>
              <small>${esc(n.category)} · ${esc(formatLocalDateTime(n.created_at, tz))}</small>
            </div>
            ${!n.read ? `<button class="btn" data-orch="read-notif" data-id="${esc(n.id)}" ${disabledAttr}>Leída</button>` : ''}
          </div>`).join('') || `<p class="muted">${state.loaded_from_cloud ? 'Sin notificaciones.' : 'Inicia sesión para consultar tus alertas.'}</p>`}
      </div>
    </article>
  </section>`
}

export function renderAutomationsView({ state, esc, icon }) {
  const tz = state.profile.timezone || DEFAULT_TIMEZONE
  const disabledAttr = state.loaded_from_cloud ? '' : 'disabled'
  return `
  <section class="orch-stack">
    ${renderAuthBanner(state, esc, icon)}
    <div class="orch-toolbar">
      <button class="btn primary" data-orch="new-automation" ${disabledAttr}>${icon('plus')}Nueva regla CUANDO / ENTONCES</button>
    </div>
    <div class="orch-grid">
      <article class="orch-card">
        <div class="card-head"><h3>Reglas automáticas (${state.automations.length})</h3></div>
        <div class="mini-list">
          ${state.automations.map(a => `
            <div class="mini-item">
              <div class="growz">
                <strong>${esc(a.name)}</strong>
                <p class="muted">${esc(a.then)}</p>
                <small>Disparador: ${esc(a.when)} · Ejecuciones: ${a.runs}</small>
              </div>
              <button class="btn" data-orch="toggle-auto" data-id="${esc(a.id)}" data-enabled="${a.enabled ? '0' : '1'}" ${disabledAttr}>${a.enabled ? 'Activa' : 'Pausada'}</button>
            </div>`).join('') || '<p class="muted">Sin reglas cargadas.</p>'}
        </div>
      </article>

      <article class="orch-card">
        <div class="card-head"><h3>Trabajos programados (pg_cron)</h3></div>
        <div class="mini-list">
          ${state.jobs.map(j => {
            const res = j.last_result && typeof j.last_result === 'object' ? j.last_result : null
            const isWatchJob = j.job_key === 'check_web_watches'
            const resNote = res && isWatchJob && Number.isFinite(res.due_watches)
              ? ` · Vencidas: ${res.due_watches} · HTTP: ${res.http_calls ?? 0}`
              : ''
            const workerPending = isWatchJob && state.watch_worker_ready === false
            const statusText = workerPending
              ? 'Programador activo · conexión del trabajador pendiente'
              : (j.last_status || 'sin ejecutar')
            const dotCls = workerPending ? 'review' : (j.last_status === 'success' ? 'active' : j.last_status === 'failed' ? 'paused' : 'review')
            const nextTxt = j.next_run_at ? ` · Próxima: ${formatLocalDateTime(j.next_run_at, tz)}` : ''
            return `
            <div class="mini-item">
              <span class="dot ${dotCls}"></span>
              <div class="growz">
                <strong>${esc(j.title || j.job_key)}</strong>
                <small>${esc(j.cron_expression || j.schedule_cron || '')} · Estado: ${esc(statusText)} · Última: ${esc(formatLocalDateTime(j.last_run_at, tz))}${esc(nextTxt)}${esc(resNote)}</small>
                ${j.last_error ? `<small class="slot-err">${esc(j.last_error)}</small>` : ''}
              </div>
            </div>`
          }).join('') || '<p class="muted">Inicia sesión para consultar los trabajos programados en PostgreSQL.</p>'}
        </div>
      </article>

      <article class="orch-card span-2">
        <div class="card-head"><h3>Avisos proactivos por WhatsApp (8 categorías)</h3><small class="muted">Todos inician desactivados hasta tu autorización</small></div>
        <form id="orch-proactive-form" class="settings-form">
          ${(() => {
            const p = state.proactive_prefs || {}
            const row = (key, label, extraHtml) => {
              const cfg = p[key] || { enabled: false }
              return `<div class="mini-item proactive-row">
                <label class="growz proactive-label">
                  <input type="checkbox" name="${key}_enabled" ${cfg.enabled ? 'checked' : ''} ${disabledAttr}>
                  <span><strong>${esc(label)}</strong><br><small class="muted">Canal: WhatsApp · Estado: ${cfg.enabled ? 'Activado' : 'Desactivado'}</small></span>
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
      </article>

      <article class="orch-card span-2">
        <div class="card-head">
          <div><h3>Vigilancia web y fuentes guardadas</h3><small class="muted">Revisa páginas públicas por lotes (por defecto cada 6 h en ${esc(tz)}). Los datos externos nunca ejecutan órdenes.</small></div>
        </div>
        <form id="orch-watch-form" class="settings-form watch-form">
          <div class="split">
            <label>Enlace público<input name="url" type="url" placeholder="https://ejemplo.org/convocatorias" required ${disabledAttr}></label>
            <label>Alias de la fuente<input name="alias" maxlength="80" placeholder="Ej. Bolsa universidad" ${disabledAttr}></label>
          </div>
          <div class="split">
            <label>Palabras clave (opcional, separadas por coma)<input name="keywords" placeholder="Sin filtro = todas las convocatorias" ${disabledAttr}></label>
            <label>Frecuencia (minutos)<input name="frequency_minutes" type="number" min="30" max="10080" value="360" ${disabledAttr}></label>
          </div>
          <div class="split">
            <label>Destino de avisos
              <select name="destination" ${disabledAttr}>
                <option value="panel">Solo panel privado</option>
                <option value="panel_whatsapp">Panel + WhatsApp autorizado</option>
              </select>
            </label>
            <label>Primera lectura
              <select name="include_current" ${disabledAttr}>
                <option value="0">Solo nuevas tras referencia inicial</option>
                <option value="1">Mostrar también vigentes en la primera lectura</option>
              </select>
            </label>
          </div>
          <div class="quick-row">
            <button type="button" class="btn" data-orch="watch-preview" ${disabledAttr}>Vista previa</button>
            <button type="button" class="btn" data-orch="watch-save-source" ${disabledAttr}>Guardar solo fuente</button>
            <button type="submit" class="btn primary" ${disabledAttr}>${icon('plus')}Activar vigilancia</button>
          </div>
          <div id="watch-preview-box" class="muted" hidden></div>
        </form>

        <div class="watch-sections">
          <div>
            <h4>Vigilancias (${(state.web_watches || []).length})</h4>
            <div class="mini-list">
              ${(state.web_watches || []).map(w => {
                const stLbl = WATCH_STATUS_LABELS[w.status] || w.status
                const stCls = w.status === 'active' ? 'p-state-active' : w.status === 'paused' ? 'p-state-paused' : w.status === 'error' || w.status === 'needs_intervention' ? 'p-state-error' : 'p-state-review'
                return `<div class="mini-item watch-row">
                  <div class="growz">
                    <div class="item-top"><span class="p-badge ${stCls}"><i class="dot"></i>${esc(stLbl)}</span><small>${esc(w.destination === 'panel_whatsapp' ? 'Panel + WhatsApp' : 'Panel privado')} · cada ${esc(w.frequency_minutes)} min</small></div>
                    <strong>${esc(w.alias)}</strong>
                    <small>${esc(w.url)} · Último éxito: ${esc(formatLocalDateTime(w.last_success_at, tz))} · Próxima: ${esc(formatLocalDateTime(w.next_run_at, tz))}</small>
                    ${w.last_error ? `<small class="slot-err">${esc(w.last_error)}</small>` : ''}
                  </div>
                  <div class="delegation-actions">
                    <button type="button" class="btn" data-orch="watch-run" data-id="${esc(w.id)}" ${disabledAttr}>Revisar</button>
                    <button type="button" class="btn" data-orch="watch-toggle" data-id="${esc(w.id)}" data-enabled="${w.enabled ? '0' : '1'}" data-history="${w.last_success_at ? '1' : '0'}" ${disabledAttr}>${w.enabled ? 'Pausar' : 'Reactivar'}</button>
                    <button type="button" class="icon" data-orch="watch-del" data-id="${esc(w.id)}" title="Eliminar vigilancia" ${disabledAttr}>${icon('trash-2')}</button>
                  </div>
                </div>`
              }).join('') || '<p class="muted">Sin vigilancias activas todavía.</p>'}
            </div>
          </div>

          <div>
            <h4>Fuentes guardadas (${(state.saved_sources || []).length})</h4>
            <div class="mini-list">
              ${(state.saved_sources || []).map(src => `
                <div class="mini-item">
                  <div class="growz">
                    <strong>${esc(src.alias)}</strong>
                    <small>${esc(src.domain)} · ${esc(src.url)}</small>
                  </div>
                  <button type="button" class="icon" data-orch="source-del" data-id="${esc(src.id)}" title="Eliminar fuente" ${disabledAttr}>${icon('trash-2')}</button>
                </div>`).join('') || '<p class="muted">Sin fuentes guardadas aún.</p>'}
            </div>
          </div>

          <div>
            <h4>Resultados recientes (${(state.web_watch_results || []).length})</h4>
            <div class="mini-list">
              ${(state.web_watch_results || []).slice(0, 12).map(res => {
                const cLabel = { baseline: 'Referencia', new: 'Nueva', deadline_changed: 'Plazo cambiado', updated: 'Actualizada' }[res.change_kind] || res.change_kind
                return `<div class="mini-item">
                  <div class="growz">
                    <div class="item-top"><span class="p-badge ${res.change_kind === 'new' ? 'p-state-done' : res.change_kind === 'deadline_changed' ? 'p-state-review' : 'p-state-unknown'}"><i class="dot"></i>${esc(cLabel)}</span><small>Detectado: ${esc(formatLocalDateTime(res.first_seen_at, tz))}${res.published_at ? ' · Publicado: ' + esc(formatLocalDateTime(res.published_at, tz)) : ''}</small></div>
                    <strong>${esc(res.title)}</strong>
                    <small>${esc([res.entity, res.deadline_text ? 'Cierre: ' + res.deadline_text : 'Cierre no indicado'].filter(Boolean).join(' · '))}</small>
                    ${res.requirements ? `<p class="muted prose">${esc(res.requirements)}</p>` : ''}
                  </div>
                  <a class="btn" href="${esc(res.direct_url)}" target="_blank" rel="noopener noreferrer">Abrir ${icon('arrow-up-right')}</a>
                </div>`
              }).join('') || '<p class="muted">Sin hallazgos registrados aún.</p>'}
            </div>
          </div>
        </div>
      </article>

      <article class="orch-card span-2">
        <div class="card-head"><h3>Historial de ejecuciones (job_runs)</h3></div>
        ${state.job_runs.length ? `
          <div class="table-wrap">
            <table class="usage-table">
              <thead><tr><th>Trabajo</th><th>Inicio</th><th>Estado</th><th>Resumen</th></tr></thead>
              <tbody>
                ${state.job_runs.slice(0, 15).map(r => `
                  <tr>
                    <td>${esc(r.job_key)}</td>
                    <td>${esc(formatLocalDateTime(r.started_at, tz))}</td>
                    <td>${esc(r.status)}</td>
                    <td>${esc(r.summary || r.error_message || '—')}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>` : '<p class="muted">Sin ejecuciones registradas aún.</p>'}
      </article>
    </div>
  </section>`
}

export function renderSettingsView({ state, esc, icon }) {
  const p = state.profile
  const tz = p.timezone || DEFAULT_TIMEZONE
  const disabledAttr = state.loaded_from_cloud ? '' : 'disabled'
  const isLightTheme = document.documentElement.classList.contains('light')
  const neuronsApi = window.ZafiroNeurons
  const reducedMotion = Boolean(neuronsApi?.isReducedMotion?.())
  const neuronsPaused = Boolean(neuronsApi?.isPaused?.())
  const neuronsLabel = reducedMotion
    ? 'Desactivada por movimiento reducido del sistema'
    : neuronsPaused
      ? 'Pausada (puedes reactivarla cuando quieras)'
      : 'Activa en el fondo de todas las secciones'
  return `
  <section class="orch-stack">
    ${renderAuthBanner(state, esc, icon)}
    <div class="orch-grid">
      <article class="orch-card">
        <div class="card-head"><h3>${icon('sun')}Apariencia</h3></div>
        <div class="appearance-row">
          <div>
            <strong>Tema visual</strong>
            <small>Actualmente en ${isLightTheme ? 'modo claro' : 'modo oscuro'}</small>
          </div>
          <button type="button" class="btn" data-action="theme">${icon(isLightTheme ? 'moon' : 'sun')}${isLightTheme ? 'Cambiar a oscuro' : 'Cambiar a claro'}</button>
        </div>
        <div class="appearance-row">
          <div>
            <strong>Animación neuronal</strong>
            <small>${esc(neuronsLabel)}</small>
          </div>
          <button type="button" class="btn ${neuronsPaused ? '' : 'primary'}" data-orch="toggle-neurons" aria-pressed="${!neuronsPaused && !reducedMotion}" ${reducedMotion ? 'disabled' : ''}>${neuronsPaused ? 'Reanudar animación' : 'Pausar animación'}</button>
        </div>
      </article>

      <article class="orch-card">
        <div class="card-head"><h3>${icon('settings-2')}Perfil y autonomía</h3></div>
        <form id="orch-settings-form" class="settings-form">
          <label>Nombre completo<input name="full_name" value="${esc(p.full_name)}" placeholder="Se carga al iniciar sesión" ${disabledAttr}></label>
          <label>Zona horaria<input name="timezone" value="${esc(p.timezone)}" ${disabledAttr}></label>
          <div class="split">
            <label>Inicio jornada<input name="work_start" type="time" value="${esc(p.work_start)}" ${disabledAttr}></label>
            <label>Fin jornada<input name="work_end" type="time" value="${esc(p.work_end)}" ${disabledAttr}></label>
          </div>
          <label>Nivel de autonomía
            <select name="autonomy_mode" ${disabledAttr}>
              <option value="sugerencias" ${p.autonomy_mode === 'sugerencias' ? 'selected' : ''}>Sugerencias (espera aprobación)</option>
              <option value="asistido" ${p.autonomy_mode === 'asistido' ? 'selected' : ''}>Asistido (recomendado)</option>
              <option value="autonomo" ${p.autonomy_mode === 'autonomo' ? 'selected' : ''}>Autónomo (solo reglas autorizadas)</option>
            </select>
          </label>
          <button class="btn primary" type="submit" ${disabledAttr}>${icon('save')}Guardar en servidor</button>
        </form>
      </article>

      <article class="orch-card">
        <div class="card-head"><h3>${icon('database')}Integraciones y respaldo</h3></div>
        <div class="mini-list">
          ${state.integrations.map(i => `
            <div class="mini-item">
              <span class="dot ${i.status === 'connected' ? 'active' : i.status === 'error' ? 'paused' : 'review'}"></span>
              <div>
                <strong>${esc(i.display_name || i.service)}</strong>
                <small>${esc(INTEGRATION_STATUS_LABELS[i.status] || i.status)}${i.account_label ? ' · ' + esc(i.account_label) : ''} · Verificado: ${esc(formatLocalDateTime(i.last_verified_at, tz))}</small>
              </div>
            </div>`).join('')}
        </div>
        <div class="quick-row lower">
          <button class="btn primary" data-orch="export-all">${icon('download')}Exportar copia</button>
          <button class="btn" data-action="mcp">${icon('cloud-check')}Publicar fichas MCP</button>
        </div>
      </article>
    </div>
  </section>`
}
