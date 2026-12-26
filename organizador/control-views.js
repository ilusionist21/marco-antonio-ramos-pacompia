import {
  PRIVACY_LABELS,
  SYNC_LABELS,
  buildDailyRecommendation,
  computeProjectProgress,
  detectLocalConflicts,
} from './orchestrator-store.js';

export function renderDashboardView({ projects, state, esc, icon, age }) {
  const rec = buildDailyRecommendation(projects, state);
  const activeCount = projects.filter((p) => p.state === 'active').length;
  const privateCount = projects.filter((p) => p.private).length;
  const onlineProviders = state.providers.filter((p) => p.enabled && p.status === 'connected').length;
  const unreadNotifs = state.notifications.filter((n) => !n.read).length;

  return `
  <section class="orch-grid">
    <article class="orch-card span-2 hero-card">
      <div class="card-head">
        <div>
          <span class="pill-sapphire">Modo ${esc(state.profile.autonomy_mode)} · Coste $0/mes</span>
          <h2>${esc(rec.greeting)}</h2>
          <p class="muted">${esc(rec.topAdvice)}</p>
        </div>
        <div class="quick-row">
          <button class="btn primary" data-orch="go" data-target="agenda">${icon('clock-3')}Planificar día</button>
          <button class="btn" data-action="sync">${icon('refresh-cw')}Sincronizar GitHub</button>
          <button class="btn" data-orch="export-all">${icon('download')}Exportar todo</button>
        </div>
      </div>
      <div class="kpi-strip">
        <div class="kpi"><strong>${projects.length}</strong><span>Repositorios (${privateCount} privados)</span></div>
        <div class="kpi"><strong>${activeCount}</strong><span>Proyectos activos</span></div>
        <div class="kpi"><strong>${rec.openTasks.length}</strong><span>Tareas abiertas</span></div>
        <div class="kpi"><strong>${onlineProviders}/${state.providers.length}</strong><span>APIs activas</span></div>
        <div class="kpi"><strong>${unreadNotifs}</strong><span>Alertas sin leer</span></div>
      </div>
    </article>

    <article class="orch-card">
      <div class="card-head"><h3>${icon('clock-3')}Agenda de hoy</h3><button class="text" data-orch="go" data-target="agenda">Abrir agenda</button></div>
      <div class="mini-list">
        ${rec.todayEvents.length ? rec.todayEvents.map((ev) => `
          <div class="mini-item">
            <span class="time-tag">${esc(ev.start.slice(11, 16))}–${esc(ev.end.slice(11, 16))}</span>
            <div><strong>${esc(ev.title)}</strong><small>${esc(ev.project)} · ${esc(ev.status === 'proposed' ? 'Propuesto' : 'Confirmado')}</small></div>
          </div>`).join('') : '<p class="muted">Sin compromisos hoy.</p>'}
      </div>
    </article>

    <article class="orch-card">
      <div class="card-head"><h3>${icon('square-check-big')}Tareas prioritarias</h3><button class="text" data-action="view" data-view="tasks">Ver todas</button></div>
      <div class="mini-list">
        ${rec.openTasks.slice(0, 5).map((t) => `
          <div class="mini-item">
            <span class="score-pill">${t.score}</span>
            <div><strong>${esc(t.text)}</strong><small>${esc(t.project)} · ${esc(t.reason)}</small></div>
          </div>`).join('') || '<p class="muted">Sin tareas pendientes.</p>'}
      </div>
    </article>

    <article class="orch-card">
      <div class="card-head"><h3>${icon('layers-3')}Estado de las 7 IA</h3><button class="text" data-orch="go" data-target="ai-center">Gestionar</button></div>
      <div class="mini-list">
        ${state.agents.map((a) => `
          <div class="mini-item">
            <span class="dot ${a.enabled ? 'active' : 'paused'}"></span>
            <div><strong>${esc(a.name)}</strong><small>${esc(a.provider)} · ${esc(SYNC_LABELS[a.sync_status] || a.sync_status)}</small></div>
          </div>`).join('')}
      </div>
    </article>

    <article class="orch-card">
      <div class="card-head"><h3>${icon('folder-git-2')}Actividad reciente en GitHub</h3><button class="text" data-action="view" data-view="all">Catálogo</button></div>
      <div class="mini-list">
        ${projects.slice(0, 5).map((p) => {
          const prog = computeProjectProgress(p);
          return `<div class="mini-item">
            <span class="dot ${esc(p.state)}"></span>
            <div><strong>${esc(p.name)}</strong><small>${esc(age(p.pushed_at))} · Avance: ${esc(prog.label)}</small></div>
          </div>`;
        }).join('')}
      </div>
    </article>
  </section>`;
}

export function renderAgendaView({ state, agendaMode = 'daily', esc, icon }) {
  const conflicts = detectLocalConflicts(state.calendar_events);
  const hours = ['08:00', '09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00', '17:00', '18:00'];
  const today = new Date().toISOString().slice(0, 10);

  return `
  <section class="orch-stack">
    <div class="orch-toolbar">
      <div class="modes" role="group" aria-label="Vista de agenda">
        <button class="btn ${agendaMode === 'daily' ? 'primary' : ''}" data-orch="agenda-mode" data-mode="daily">Diaria</button>
        <button class="btn ${agendaMode === 'weekly' ? 'primary' : ''}" data-orch="agenda-mode" data-mode="weekly">Semanal</button>
        <button class="btn ${agendaMode === 'monthly' ? 'primary' : ''}" data-orch="agenda-mode" data-mode="monthly">Mensual</button>
      </div>
      <button class="btn" data-orch="plan-auto">${icon('circle-play')}Generar propuesta IA</button>
      <button class="btn primary" data-orch="new-event">${icon('plus')}Nuevo bloque</button>
    </div>

    ${conflicts.length ? `
      <div class="alert-banner" role="alert">
        ${icon('info')}
        <div>
          <strong>Conflicto detectado (${conflicts.length}):</strong>
          «${esc(conflicts[0].a.title)}» coincide con «${esc(conflicts[0].b.title)}». Arrastra uno de los bloques a otro horario libre para resolverlo.
        </div>
      </div>` : ''}

    <div class="orch-grid">
      <article class="orch-card span-2">
        <div class="card-head">
          <h3>Calendario (${agendaMode === 'daily' ? `Hoy ${today}` : agendaMode === 'weekly' ? 'Semana actual' : 'Resumen mensual'})</h3>
          <span class="muted">Arrastra y suelta un bloque sobre otra hora para reprogramar</span>
        </div>
        <div class="schedule-slots">
          ${hours.map((h) => {
            const slotEvents = state.calendar_events.filter((e) => e.start.slice(11, 13) === h.slice(0, 2));
            return `<div class="time-row" data-drop-hour="${h}">
              <span class="hour-col">${h}</span>
              <div class="slot-body">
                ${slotEvents.map((ev) => `
                  <div class="event-chip ${ev.status === 'proposed' ? 'proposed' : ''}" draggable="true" data-drag-event="${esc(ev.id)}">
                    <div>
                      <strong>${esc(ev.title)}</strong>
                      <small>${esc(ev.start.slice(11, 16))}–${esc(ev.end.slice(11, 16))} · ${esc(ev.project)}</small>
                    </div>
                    <button class="icon" data-orch="del-event" data-id="${esc(ev.id)}" title="Eliminar bloque">${icon('trash-2')}</button>
                  </div>`).join('') || '<span class="slot-empty">Espacio disponible</span>'}
              </div>
            </div>`;
          }).join('')}
        </div>
      </article>

      <article class="orch-card">
        <div class="card-head"><h3>${icon('clock-3')}Recordatorios</h3><button class="text" data-orch="new-reminder">+ Añadir</button></div>
        <div class="mini-list">
          ${state.reminders.map((r) => `
            <div class="mini-item">
              <span class="dot active"></span>
              <div><strong>${esc(r.title)}</strong><small>${esc(r.remind_at.replace('T', ' '))} · ${esc(r.status)}</small></div>
            </div>`).join('') || '<p class="muted">Sin recordatorios pendientes.</p>'}
        </div>
      </article>
    </div>
  </section>`;
}

export function renderAICenterView({ state, esc, icon }) {
  return `
  <section class="orch-stack">
    <div class="orch-card">
      <div class="card-head">
        <div>
          <h3>7 Roles lógicos de inteligencia artificial</h3>
          <p class="muted">Cada rol puede asignarse a cualquier proveedor gratuito. El sistema opera en modo determinista aunque todas las APIs estén desconectadas.</p>
        </div>
      </div>
      <div class="cards-3">
        ${state.agents.map((a) => `
          <article class="sub-card">
            <div class="card-head">
              <strong>${esc(a.name)}</strong>
              <button class="btn" data-orch="toggle-agent" data-slot="${a.slot}">${a.enabled ? 'Activo' : 'Pausado'}</button>
            </div>
            <p class="muted">${esc(a.role)}</p>
            <div class="meta-rows">
              <span>Proveedor: <b>${esc(a.provider)}</b></span>
              <span>Sincronización: <b>${esc(SYNC_LABELS[a.sync_status] || a.sync_status)}</b></span>
              <span>Eventos pendientes: <b>${a.pending_events}</b> · Solicitudes: <b>${a.requests}</b></span>
            </div>
            <div class="quick-row">
              <button class="btn" data-orch="sync-agent" data-slot="${a.slot}">${icon('refresh-cw')}Sincronizar</button>
              <button class="btn" data-orch="test-agent" data-slot="${a.slot}">${icon('check-circle-2')}Comprobar</button>
            </div>
          </article>`).join('')}
      </div>
    </div>

    <div class="orch-card">
      <div class="card-head"><h3>Adaptadores de proveedores (Coste $0 garantizado)</h3></div>
      <div class="cards-3">
        ${state.providers.map((p) => `
          <article class="sub-card">
            <div class="card-head">
              <strong>${esc(p.name)}</strong>
              <span class="dot ${p.status === 'connected' ? 'active' : p.status === 'error' ? 'paused' : 'review'}"></span>
            </div>
            <p class="muted">Modelo: ${esc(p.model)}</p>
            <div class="meta-rows">
              <span>Estado: <b>${esc(p.status)}</b></span>
              <span>Uso hoy: <b>${p.calls_today}/${p.daily_call_limit}</b></span>
              <span>Privacidad: <b>${esc(p.privacy.join(', '))}</b></span>
              <span>MCP: <b>${p.mcp ? 'Sí' : 'No'}</b> · Memoria: <b>${p.memory ? 'Sí' : 'Vía Zafiro'}</b></span>
              ${p.last_error ? `<span class="error">${esc(p.last_error)}</span>` : ''}
            </div>
            <button class="btn" data-orch="toggle-provider" data-slug="${esc(p.slug)}">${p.enabled ? 'Desactivar' : 'Activar'}</button>
          </article>`).join('')}
      </div>
    </div>
  </section>`;
}

export function renderMemoryView({ state, esc, icon }) {
  return `
  <section class="orch-stack">
    <div class="orch-toolbar">
      <button class="btn primary" data-orch="new-memory">${icon('plus')}Guardar recuerdo</button>
      <button class="btn" data-orch="new-decision">${icon('book-marked')}Registrar decisión técnica</button>
    </div>
    <div class="orch-grid">
      <article class="orch-card">
        <div class="card-head"><h3>Memoria central compartida (${state.memories.length})</h3></div>
        <div class="mini-list">
          ${state.memories.map((m) => `
            <div class="mini-item column">
              <div class="item-top">
                <span class="pill-sapphire">${esc(m.category)} · ${esc(PRIVACY_LABELS[m.privacy] || m.privacy)}</span>
                <small>Por: ${esc(m.agent)}</small>
                <button class="icon" data-orch="del-memory" data-id="${esc(m.id)}" title="Eliminar">${icon('trash-2')}</button>
              </div>
              <strong>${esc(m.title)}</strong>
              <p class="muted">${esc(m.content)}</p>
            </div>`).join('')}
        </div>
      </article>

      <article class="orch-card">
        <div class="card-head"><h3>Decisiones técnicas e historial (${state.decisions.length})</h3></div>
        <div class="mini-list">
          ${state.decisions.map((d) => `
            <div class="mini-item column">
              <div class="item-top">
                <span class="pill-sapphire">${esc(d.project || 'General')} · ${esc(d.status)}</span>
                <small>Por: ${esc(d.agent)}</small>
              </div>
              <strong>${esc(d.title)}</strong>
              <p class="muted">${esc(d.decision)}${d.justification ? ' — ' + esc(d.justification) : ''}</p>
            </div>`).join('')}
        </div>
      </article>
    </div>
  </section>`;
}

export function renderNotificationsView({ state, esc, icon }) {
  return `
  <section class="orch-card">
    <div class="card-head">
      <h3>Centro de notificaciones (${state.notifications.length})</h3>
      <button class="btn" data-orch="mark-all-read">${icon('check-check')}Marcar todo leído</button>
    </div>
    <div class="mini-list">
      ${state.notifications.map((n) => `
        <div class="mini-item ${n.read ? '' : 'unread'}">
          <span class="dot ${n.priority === 'high' || n.priority === 'urgent' ? 'paused' : 'active'}"></span>
          <div style="flex:1">
            <strong>${esc(n.title)}</strong>
            <p class="muted">${esc(n.body)}</p>
            <small>${esc(n.category)} · ${esc(new Date(n.created_at).toLocaleString('es-PE'))}</small>
          </div>
          ${!n.read ? `<button class="btn" data-orch="read-notif" data-id="${esc(n.id)}">Leída</button>` : ''}
        </div>`).join('') || '<p class="muted">Sin notificaciones.</p>'}
    </div>
  </section>`;
}

export function renderAutomationsView({ state, esc, icon }) {
  return `
  <section class="orch-stack">
    <div class="orch-toolbar">
      <button class="btn primary" data-orch="new-automation">${icon('plus')}Nueva regla CUANDO / ENTONCES</button>
    </div>
    <div class="orch-grid">
      <article class="orch-card">
        <div class="card-head"><h3>Reglas automáticas</h3></div>
        <div class="mini-list">
          ${state.automations.map((a) => `
            <div class="mini-item">
              <div style="flex:1">
                <strong>${esc(a.name)}</strong>
                <p class="muted">${esc(a.then)}</p>
                <small>Disparador: ${esc(a.when)} · Ejecuciones: ${a.runs}</small>
              </div>
              <button class="btn" data-orch="toggle-auto" data-id="${esc(a.id)}">${a.enabled ? 'Activa' : 'Pausada'}</button>
            </div>`).join('')}
        </div>
      </article>

      <article class="orch-card">
        <div class="card-head"><h3>Calendario de procesos en la nube</h3></div>
        <div class="mini-list">
          ${state.jobs.map((j) => `
            <div class="mini-item">
              <span class="dot active"></span>
              <div><strong>${esc(j.title)}</strong><small>${esc(j.schedule)} · Estado: ${esc(j.status)}</small></div>
            </div>`).join('')}
        </div>
      </article>
    </div>
  </section>`;
}

export function renderSettingsView({ state, esc, icon }) {
  const p = state.profile;
  return `
  <section class="orch-grid">
    <article class="orch-card">
      <div class="card-head"><h3>${icon('settings-2')}Perfil y autonomía</h3></div>
      <form id="orch-settings-form" class="settings-form">
        <label>Nombre completo<input name="full_name" value="${esc(p.full_name)}"></label>
        <label>Zona horaria<input name="timezone" value="${esc(p.timezone)}"></label>
        <div class="split">
          <label>Inicio jornada<input name="work_start" type="time" value="${esc(p.work_start)}"></label>
          <label>Fin jornada<input name="work_end" type="time" value="${esc(p.work_end)}"></label>
        </div>
        <label>Nivel de autonomía
          <select name="autonomy_mode">
            <option value="sugerencias" ${p.autonomy_mode === 'sugerencias' ? 'selected' : ''}>Sugerencias (espera aprobación)</option>
            <option value="asistido" ${p.autonomy_mode === 'asistido' ? 'selected' : ''}>Asistido (recomendado)</option>
            <option value="autonomo" ${p.autonomy_mode === 'autonomo' ? 'selected' : ''}>Autónomo (solo reglas autorizadas)</option>
          </select>
        </label>
        <button class="btn primary" type="submit">${icon('save')}Guardar configuración</button>
      </form>
    </article>

    <article class="orch-card">
      <div class="card-head"><h3>${icon('database')}Integraciones y respaldo</h3></div>
      <div class="mini-list">
        <div class="mini-item"><span class="dot active"></span><div><strong>GitHub (@ilusionist21)</strong><small>Conectado · Sync público + webhook/Actions</small></div></div>
        <div class="mini-item"><span class="dot active"></span><div><strong>Supabase (ZAFIRO)</strong><small>Proyecto hmnqwxtzadmendahyvyf</small></div></div>
        <div class="mini-item"><span class="dot active"></span><div><strong>Google Calendar API</strong><small>Conectado · marcoantoniramos4@gmail.com</small></div></div>
      </div>
      <div class="quick-row" style="margin-top:16px">
        <button class="btn primary" data-orch="export-all">${icon('download')}Exportar copia completa</button>
        <button class="btn" data-action="mcp">${icon('cloud-check')}Acceso MCP</button>
      </div>
    </article>
  </section>`;
}
