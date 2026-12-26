import {
  DEFAULT_TIMEZONE,
  INTEGRATION_STATUS_LABELS,
  PRIVACY_LABELS,
  PROVIDER_STATUS_LABELS,
  SYNC_LABELS,
  buildDailyRecommendation,
  computeProjectProgress,
  detectLocalConflicts,
  eventOverlapsLocalDay,
  formatLocalDateTime,
  formatLocalTime,
  getEventBounds,
  getOwnerSession,
  localDateString,
} from './orchestrator-store.js'

function renderAuthBanner(state, esc, icon) {
  const sess = getOwnerSession()
  const pendingHtml = (state.pending_ops || []).length
    ? `<div class="alert-banner pending-banner" role="status">
        ${icon('info')}
        <div style="flex:1"><strong>Operaciones pendientes sin conexión (${state.pending_ops.length}):</strong>
          No se han confirmado en Supabase todavía.</div>
        <button class="btn" data-orch="retry-pending">${icon('refresh-cw')}Reintentar envío</button>
      </div>`
    : ''

  if (!sess) {
    return `${pendingHtml}<div class="session-bar">
      ${icon('lock')}
      <div style="flex:1">
        <strong>Sesión de propietario no iniciada</strong>
        <p class="muted">Los datos personales, la agenda, la memoria y las métricas del servidor se cargan únicamente tras autenticar tu sesión temporal (12&nbsp;h, solo en esta pestaña).</p>
      </div>
      <button class="btn primary" data-orch="owner-login">Iniciar sesión</button>
    </div>`
  }

  const expiresLabel = formatLocalDateTime(sess.expires_at, state.profile.timezone || DEFAULT_TIMEZONE)
  return `${pendingHtml}<div class="session-bar active">
    ${icon('cloud-check')}
    <div style="flex:1">
      <strong>Sesión de propietario activa</strong>
      <small>Vence: ${esc(expiresLabel)} · Última carga: ${esc(formatLocalDateTime(state.last_cloud_sync_at, state.profile.timezone || DEFAULT_TIMEZONE))}</small>
    </div>
    <div class="quick-row">
      <button class="btn" data-orch="refresh-cloud">${icon('refresh-cw')}Actualizar</button>
      <button class="btn" data-orch="owner-logout">Cerrar sesión</button>
    </div>
  </div>`
}

function billingLabel(state) {
  if (state.cost_usd === null || state.billing_status === 'unknown_unverified') {
    return 'Desconocido (sin telemetría de facturación)'
  }
  return `$${state.cost_usd}`
}

export function renderDashboardView({ projects, state, esc, icon, age }) {
  const tz = state.profile.timezone || DEFAULT_TIMEZONE
  const rec = buildDailyRecommendation(projects, state, tz)
  const activeCount = projects.filter(p => p.state === 'active').length
  const privateCount = projects.filter(p => p.private).length
  const verifiedProviders = state.providers.filter(p => p.enabled && p.status === 'connected').length
  const totalCreds = Object.values(state.credential_counts || {}).reduce((sum, n) => sum + Number(n || 0), 0)
  const unreadNotifs = state.notifications.filter(n => !n.read).length
  const latestPlan = state.daily_plans[0]

  return `
  <section class="orch-stack">
    ${renderAuthBanner(state, esc, icon)}
    <div class="orch-grid">
      <article class="orch-card span-2 hero-card">
        <div class="card-head">
          <div>
            <span class="pill-sapphire">Modo ${esc(state.profile.autonomy_mode)} · Coste: ${esc(billingLabel(state))}</span>
            <h2>${esc(rec.greeting)}</h2>
            <p class="muted prose">${esc(rec.topAdvice)}</p>
          </div>
          <div class="quick-row">
            <button class="btn primary" data-orch="go" data-target="agenda">${icon('clock-3')}Abrir agenda</button>
            <button class="btn" data-action="sync">${icon('refresh-cw')}Sincronizar públicos</button>
            <button class="btn" data-orch="export-all">${icon('download')}Exportar</button>
          </div>
        </div>
        <div class="kpi-strip">
          <div class="kpi"><strong>${projects.length}</strong><span>Repositorios (${privateCount} privados)</span></div>
          <div class="kpi"><strong>${activeCount}</strong><span>Proyectos activos</span></div>
          <div class="kpi"><strong>${state.loaded_from_cloud ? rec.cloudTasksOpen : '—'}</strong><span>Tareas nube abiertas</span></div>
          <div class="kpi"><strong>${state.loaded_from_cloud ? `${state.agents.length} / ${verifiedProviders} / ${totalCreds}` : '—'}</strong><span>Roles / APIs activas / Credenciales</span></div>
          <div class="kpi"><strong>${state.loaded_from_cloud ? unreadNotifs : '—'}</strong><span>Alertas sin leer</span></div>
        </div>
      </article>

      <article class="orch-card">
        <div class="card-head"><h3>${icon('clock-3')}Agenda de hoy (${esc(rec.today)})</h3><button class="text" data-orch="go" data-target="agenda">Abrir agenda</button></div>
        <div class="mini-list">
          ${rec.todayEvents.length ? rec.todayEvents.map(ev => {
            const b = getEventBounds(ev)
            const timeText = ev.all_day ? 'Todo el día' : `${formatLocalTime(b.start, tz)}–${formatLocalTime(b.end, tz)}`
            return `<div class="mini-item">
              <span class="time-tag">${esc(timeText)}</span>
              <div><strong>${esc(ev.title)}</strong><small>${esc(ev.project || 'General')} · ${esc(ev.external_provider === 'google_calendar' ? 'Google' : 'Interno')} · ${esc(ev.status === 'proposed' ? 'Propuesto' : 'Confirmado')}</small></div>
            </div>`
          }).join('') : `<p class="muted">${state.loaded_from_cloud ? 'Sin compromisos registrados para hoy.' : 'Inicia sesión para consultar tu agenda real.'}</p>`}
        </div>
      </article>

      <article class="orch-card">
        <div class="card-head"><h3>${icon('square-check-big')}Tareas prioritarias</h3><button class="text" data-action="view" data-view="tasks">Ver locales</button></div>
        <div class="mini-list">
          ${state.loaded_from_cloud && state.tasks.length
            ? state.tasks.filter(t => t.status === 'todo' || t.status === 'in_progress').slice(0, 5).map(t => `
              <div class="mini-item">
                <span class="score-pill">${esc(Math.round(Number(t.priority_score || 0)))}</span>
                <div><strong>${esc(t.title)}</strong><small>${esc(t.score_explanation || 'Prioridad calculada en nube.')}</small></div>
              </div>`).join('')
            : rec.openTasks.slice(0, 5).map(t => `
              <div class="mini-item">
                <span class="score-pill">${t.score}</span>
                <div><strong>${esc(t.text)}</strong><small>${esc(t.project)} · ${esc(t.reason)} (local)</small></div>
              </div>`).join('') || '<p class="muted">Sin tareas pendientes.</p>'}
        </div>
      </article>

      <article class="orch-card">
        <div class="card-head"><h3>${icon('layers-3')}Roles lógicos (${state.agents.length || 0})</h3><button class="text" data-orch="go" data-target="ai-center">Gestionar</button></div>
        <div class="mini-list">
          ${state.agents.length ? state.agents.map(a => `
            <div class="mini-item">
              <span class="dot ${a.enabled ? 'active' : 'paused'}"></span>
              <div><strong>${esc(a.name)}</strong><small>${esc(a.provider)} · ${esc(SYNC_LABELS[a.sync_status] || a.sync_status)}</small></div>
            </div>`).join('') : '<p class="muted">Inicia sesión para consultar roles, proveedores y credenciales.</p>'}
        </div>
      </article>

      <article class="orch-card">
        <div class="card-head"><h3>${icon('folder-git-2')}Actividad reciente del catálogo</h3><button class="text" data-action="view" data-view="all">Catálogo</button></div>
        <div class="mini-list">
          ${projects.slice(0, 5).map(p => {
            const prog = computeProjectProgress(p)
            return `<div class="mini-item">
              <span class="dot ${esc(p.state)}"></span>
              <div><strong>${esc(p.name)}</strong><small>${esc(age(p.pushed_at))} · Avance: ${esc(prog.label)}</small></div>
            </div>`
          }).join('') || '<p class="muted">Sin proyectos cargados aún.</p>'}
        </div>
        ${latestPlan ? `<p class="muted" style="margin-top:12px">Último plan diario (${esc(latestPlan.plan_date)}): ${esc(latestPlan.explanation || 'Generado.')}</p>` : ''}
      </article>
    </div>
  </section>`
}

function renderEventChip(ev, tz, esc, icon) {
  const b = getEventBounds(ev)
  const label = ev.all_day ? 'Todo el día' : `${formatLocalTime(b.start, tz)}–${formatLocalTime(b.end, tz)}`
  const originTag = ev.external_provider === 'google_calendar' ? 'Google' : 'Interno'
  const sampleTag = ev.is_sample ? ' · Muestra' : ''
  return `<div class="event-chip ${ev.status === 'proposed' ? 'proposed' : ''} ${ev.status === 'cancelled' ? 'cancelled' : ''}" draggable="${ev.status !== 'cancelled'}" data-drag-event="${esc(ev.id)}">
    <div>
      <strong>${esc(ev.title)}</strong>
      <small>${esc(label)} · ${esc(ev.project || 'General')} · ${esc(originTag)}${sampleTag}</small>
    </div>
    ${ev.status !== 'cancelled' ? `<button class="icon" data-orch="del-event" data-id="${esc(ev.id)}" title="Eliminar bloque">${icon('trash-2')}</button>` : ''}
  </div>`
}

export function renderAgendaView({ state, agendaMode = 'daily', esc, icon }) {
  const tz = state.profile.timezone || DEFAULT_TIMEZONE
  const today = localDateString(new Date(), tz)
  const conflicts = detectLocalConflicts(state.calendar_events)
  const hours = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00']
  const disabledAttr = state.loaded_from_cloud ? '' : 'disabled'

  let calendarHtml = ''
  if (agendaMode === 'daily') {
    const todayEvents = state.calendar_events.filter(e => eventOverlapsLocalDay(e, today, tz))
    const allDay = todayEvents.filter(e => e.all_day)
    calendarHtml = `
      ${allDay.length ? `<div class="all-day-row"><span class="hour-col">Día</span><div class="slot-body">${allDay.map(ev => renderEventChip(ev, tz, esc, icon)).join('')}</div></div>` : ''}
      <div class="schedule-slots">
        ${hours.map(h => {
          const hh = h.slice(0, 2)
          const slotEvents = todayEvents.filter(e => !e.all_day && formatLocalTime(getEventBounds(e).start, tz).slice(0, 2) === hh)
          return `<div class="time-row" data-drop-hour="${h}">
            <span class="hour-col">${h}</span>
            <div class="slot-body">
              ${slotEvents.map(ev => renderEventChip(ev, tz, esc, icon)).join('') || '<span class="slot-empty">Disponible</span>'}
            </div>
          </div>`
        }).join('')}
      </div>`
  } else if (agendaMode === 'weekly') {
    const baseMs = Date.parse(`${today}T12:00:00Z`)
    const days = Array.from({ length: 7 }, (_, i) => localDateString(new Date(baseMs + i * 86400000), tz))
    calendarHtml = `<div class="week-grid">
      ${days.map(d => {
        const list = state.calendar_events.filter(e => eventOverlapsLocalDay(e, d, tz))
        return `<div class="day-col">
          <header><strong>${esc(d)}</strong><span>${list.length}</span></header>
          <div class="slot-body">${list.map(ev => renderEventChip(ev, tz, esc, icon)).join('') || '<span class="slot-empty">Libre</span>'}</div>
        </div>`
      }).join('')}
    </div>`
  } else {
    const [year, month] = today.split('-').map(Number)
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
    const cells = Array.from({ length: daysInMonth }, (_, i) => `${year}-${String(month).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`)
    calendarHtml = `<div class="month-grid">
      ${cells.map(d => {
        const count = state.calendar_events.filter(e => eventOverlapsLocalDay(e, d, tz)).length
        return `<div class="month-cell ${d === today ? 'today' : ''}"><strong>${Number(d.slice(8))}</strong>${count ? `<span class="time-tag">${count}</span>` : ''}</div>`
      }).join('')}
    </div>`
  }

  return `
  <section class="orch-stack">
    ${renderAuthBanner(state, esc, icon)}
    <div class="orch-toolbar">
      <div class="modes" role="group" aria-label="Vista de agenda">
        <button class="btn ${agendaMode === 'daily' ? 'primary' : ''}" data-orch="agenda-mode" data-mode="daily">Diaria</button>
        <button class="btn ${agendaMode === 'weekly' ? 'primary' : ''}" data-orch="agenda-mode" data-mode="weekly">Semanal</button>
        <button class="btn ${agendaMode === 'monthly' ? 'primary' : ''}" data-orch="agenda-mode" data-mode="monthly">Mensual</button>
      </div>
      <div class="quick-row">
        <button class="btn" data-orch="sync-google" ${disabledAttr}>${icon('refresh-cw')}Sincronizar Google</button>
        <button class="btn" data-orch="plan-auto" ${disabledAttr}>${icon('circle-play')}Planificar día</button>
        <button class="btn primary" data-orch="new-event" ${disabledAttr}>${icon('plus')}Nuevo bloque</button>
      </div>
    </div>

    ${conflicts.length ? `
      <div class="alert-banner" role="alert">
        ${icon('info')}
        <div>
          <strong>Conflicto detectado (${conflicts.length}):</strong>
          «${esc(conflicts[0].a.title)}» coincide con «${esc(conflicts[0].b.title)}». Arrastra un bloque a otra hora para reprogramarlo en el servidor.
        </div>
      </div>` : ''}

    <div class="orch-grid">
      <article class="orch-card span-2">
        <div class="card-head">
          <h3>Calendario (${esc(agendaMode === 'daily' ? `Hoy ${today} · ${tz}` : agendaMode === 'weekly' ? `Próximos 7 días · ${tz}` : `Mes actual · ${tz}`)})</h3>
          <span class="muted">${state.google_oauth_configured ? 'Google OAuth configurado en servidor' : 'Google Calendar en servidor: pendiente de OAuth'}</span>
        </div>
        ${calendarHtml}
      </article>

      <article class="orch-card">
        <div class="card-head"><h3>${icon('clock-3')}Recordatorios (${state.reminders.length})</h3><button class="text" data-orch="new-reminder" ${disabledAttr}>+ Añadir</button></div>
        <div class="mini-list">
          ${state.reminders.map(r => `
            <div class="mini-item">
              <span class="dot ${r.status === 'sent' ? 'done' : 'active'}"></span>
              <div><strong>${esc(r.title)}</strong><small>${esc(formatLocalDateTime(r.remind_at, tz))} · ${esc(r.status)}</small></div>
            </div>`).join('') || `<p class="muted">${state.loaded_from_cloud ? 'Sin recordatorios registrados.' : 'Inicia sesión para ver tus recordatorios.'}</p>`}
        </div>
      </article>

      <article class="orch-card">
        <div class="card-head"><h3>${icon('book-marked')}Planes recientes</h3></div>
        <div class="mini-list">
          ${state.daily_plans.slice(0, 3).map(dp => `
            <div class="mini-item column">
              <div class="item-top"><span class="pill-sapphire">Diario · ${esc(dp.plan_date)}</span><small>${esc(dp.available_minutes ?? 0)} min libres</small></div>
              <p class="muted">${esc(dp.explanation || 'Plan registrado.')}</p>
            </div>`).join('') || '<p class="muted">Sin planes diarios registrados aún.</p>'}
          ${state.weekly_plans.slice(0, 1).map(wp => `
            <div class="mini-item column">
              <div class="item-top"><span class="pill-sapphire">Semanal · ${esc(wp.week_start)}</span></div>
              <p class="muted">${esc(wp.explanation || 'Plan semanal registrado.')}</p>
            </div>`).join('')}
        </div>
      </article>
    </div>
  </section>`
}

export function renderAICenterView({ state, esc, icon }) {
  const tz = state.profile.timezone || DEFAULT_TIMEZONE
  const totalCreds = Object.values(state.credential_counts || {}).reduce((sum, n) => sum + Number(n || 0), 0)
  const disabledAttr = state.loaded_from_cloud ? '' : 'disabled'

  return `
  <section class="orch-stack">
    ${renderAuthBanner(state, esc, icon)}
    <div class="kpi-strip orch-card" style="grid-template-columns:repeat(4,minmax(0,1fr))">
      <div class="kpi"><strong>${state.agents.length}</strong><span>Roles lógicos</span></div>
      <div class="kpi"><strong>${state.providers.length}</strong><span>Proveedores configurables</span></div>
      <div class="kpi"><strong>${totalCreds}</strong><span>Credenciales en Supabase Secrets</span></div>
      <div class="kpi"><strong>${state.agent_usage.length}</strong><span>Operaciones registradas</span></div>
    </div>

    <div class="orch-card">
      <div class="card-head">
        <div>
          <h3>Roles lógicos de inteligencia artificial</h3>
          <p class="muted prose">Cada rol es configurable y usa respaldo determinista cuando ninguna API gratuita está disponible en la nube.</p>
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
              <span>Proveedor: <b>${esc(a.provider)}</b></span>
              <span>Sincronización: <b>${esc(SYNC_LABELS[a.sync_status] || a.sync_status)}</b></span>
              <span>Ejecuciones: <b>${a.requests}</b> · Pendientes: <b>${a.pending_events}</b></span>
            </div>
          </article>`).join('') : '<p class="muted">Inicia sesión para consultar y administrar los siete roles.</p>'}
      </div>
    </div>

    <div class="orch-card">
      <div class="card-head">
        <div>
          <h3>Proveedores y credenciales</h3>
          <p class="muted">Facturación: ${esc(billingLabel(state))}. Todo consumo de pago permanece bloqueado.</p>
        </div>
      </div>
      <div class="cards-3">
        ${state.providers.length ? state.providers.map(p => `
          <article class="sub-card">
            <div class="card-head">
              <strong>${esc(p.name)}</strong>
              <span class="dot ${p.status === 'connected' ? 'active' : p.status === 'error' || p.status === 'degraded' ? 'paused' : 'review'}"></span>
            </div>
            <p class="muted">Modelo: ${esc(p.model)}</p>
            <div class="meta-rows">
              <span>Estado: <b>${esc(PROVIDER_STATUS_LABELS[p.status] || p.status)}</b></span>
              <span>Credenciales en servidor: <b>${p.credentials_present}</b></span>
              <span>Uso hoy: <b>${p.calls_today}/${p.daily_call_limit}</b></span>
              <span>Último éxito: <b>${esc(formatLocalDateTime(p.last_success_at, tz))}</b></span>
              ${p.last_error ? `<span class="error">${esc(p.last_error)}</span>` : ''}
            </div>
            <div class="quick-row">
              <button class="btn" data-orch="toggle-provider" data-slug="${esc(p.slug)}" data-enabled="${p.enabled ? '0' : '1'}" ${disabledAttr}>${p.enabled ? 'Desactivar' : 'Activar'}</button>
              <button class="btn" data-orch="test-provider" data-slug="${esc(p.slug)}" ${disabledAttr}>${icon('check-circle-2')}Probar en nube</button>
            </div>
          </article>`).join('') : '<p class="muted">Inicia sesión para revisar proveedores y secretos.</p>'}
      </div>
    </div>

    <div class="orch-card">
      <div class="card-head"><h3>Clientes MCP y estado de novedades</h3></div>
      <div class="mini-list">
        ${state.agent_sync_state.length ? state.agent_sync_state.map(s => `
          <div class="mini-item">
            <span class="dot ${s.sync_status === 'confirmed' ? 'active' : s.sync_status === 'sync_error' ? 'paused' : 'review'}"></span>
            <div style="flex:1">
              <strong>${esc(s.client_name)}</strong>
              <small>${esc(SYNC_LABELS[s.sync_status] || s.sync_status)} · ${s.supports_direct_push ? 'Envío directo' : 'Solo consulta bajo demanda'} · Confirmado hasta seq #${s.last_confirmed_seq ?? 0} · Pendientes: ${s.pending_events_count ?? 0}</small>
            </div>
          </div>`).join('') : '<p class="muted">Sin registros de clientes aún.</p>'}
      </div>
    </div>

    <div class="orch-card">
      <div class="card-head"><h3>Últimas operaciones de IA</h3></div>
      ${state.agent_usage.length ? `
        <div class="table-wrap">
          <table class="usage-table">
            <thead><tr><th>Fecha</th><th>Cliente / Rol</th><th>Operación</th><th>Modelo</th><th>Resultado</th><th>Coste</th></tr></thead>
            <tbody>
              ${state.agent_usage.slice(0, 12).map(u => `
                <tr>
                  <td>${esc(formatLocalDateTime(u.created_at, tz))}</td>
                  <td>${esc(u.client_name || '—')}</td>
                  <td>${esc(u.operation || '—')}</td>
                  <td>${esc(u.model_used || 'local')}</td>
                  <td>${u.success ? 'OK' : esc(u.error_message || 'Error')}</td>
                  <td>${u.cost_usd === null || u.cost_usd === undefined ? 'Desconocido' : `$${u.cost_usd}`}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>` : '<p class="muted">Sin llamadas de generación registradas en la nube todavía.</p>'}
    </div>
  </section>`
}

export function renderMemoryView({ state, esc, icon }) {
  const tz = state.profile.timezone || DEFAULT_TIMEZONE
  const disabledAttr = state.loaded_from_cloud ? '' : 'disabled'
  return `
  <section class="orch-stack">
    ${renderAuthBanner(state, esc, icon)}
    <div class="orch-toolbar">
      <button class="btn primary" data-orch="new-memory" ${disabledAttr}>${icon('plus')}Guardar recuerdo</button>
      <button class="btn" data-orch="new-decision" ${disabledAttr}>${icon('book-marked')}Registrar decisión técnica</button>
    </div>
    <div class="orch-grid">
      <article class="orch-card">
        <div class="card-head"><h3>Memoria central (${state.memories.length})</h3></div>
        <div class="mini-list">
          ${state.memories.map(m => `
            <div class="mini-item column">
              <div class="item-top">
                <span class="pill-sapphire">${esc(m.category)} · ${esc(PRIVACY_LABELS[m.privacy] || m.privacy)}</span>
                <small>Por: ${esc(m.agent)} · ${esc(formatLocalDateTime(m.updated_at, tz))}</small>
                <button class="icon" data-orch="del-memory" data-id="${esc(m.id)}" title="Archivar" ${disabledAttr}>${icon('trash-2')}</button>
              </div>
              <strong>${esc(m.title)}</strong>
              <p class="muted prose">${esc(m.content)}</p>
            </div>`).join('') || `<p class="muted">${state.loaded_from_cloud ? 'Sin recuerdos guardados aún.' : 'Inicia sesión para consultar la memoria central.'}</p>`}
        </div>
      </article>

      <article class="orch-card">
        <div class="card-head"><h3>Decisiones técnicas (${state.decisions.length})</h3></div>
        <div class="mini-list">
          ${state.decisions.map(d => `
            <div class="mini-item column">
              <div class="item-top">
                <span class="pill-sapphire">${esc(d.project || 'General')} · ${esc(d.status)}</span>
                <small>Por: ${esc(d.agent)}</small>
              </div>
              <strong>${esc(d.title)}</strong>
              <p class="muted prose">${esc(d.decision)}${d.justification ? ' — ' + esc(d.justification) : ''}</p>
            </div>`).join('') || `<p class="muted">${state.loaded_from_cloud ? 'Sin decisiones registradas.' : 'Inicia sesión para consultar decisiones.'}</p>`}
        </div>
      </article>
    </div>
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
            <div style="flex:1">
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
              <div style="flex:1">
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
          ${state.jobs.map(j => `
            <div class="mini-item">
              <span class="dot ${j.last_status === 'success' ? 'active' : j.last_status === 'failed' ? 'paused' : 'review'}"></span>
              <div style="flex:1">
                <strong>${esc(j.title || j.job_key)}</strong>
                <small>${esc(j.schedule_cron || '')} · Estado: ${esc(j.last_status || 'sin ejecutar')} · Última: ${esc(formatLocalDateTime(j.last_run_at, tz))}</small>
              </div>
            </div>`).join('') || '<p class="muted">Inicia sesión para consultar los trabajos programados en PostgreSQL.</p>'}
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
  return `
  <section class="orch-stack">
    ${renderAuthBanner(state, esc, icon)}
    <div class="orch-grid">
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
        <div class="quick-row" style="margin-top:16px">
          <button class="btn primary" data-orch="export-all">${icon('download')}Exportar copia</button>
          <button class="btn" data-action="mcp">${icon('cloud-check')}Publicar fichas MCP</button>
        </div>
      </article>
    </div>
  </section>`
}
