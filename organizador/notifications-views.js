import {
  DEFAULT_TIMEZONE,
  NOTIFICATION_CATEGORIES,
  formatLocalDateTime,
  localDateString,
  mapNotificationCategory,
} from './orchestrator-store.js?v=22'

export const notifUiState = {
  view: 'inbox', // 'inbox' | 'archived' | 'trash'
  q: '',
  category: '',
  priority: '',
  source: '',
  date: '',
  unreadOnly: false,
  selectedIds: new Set(),
}

const PRIORITY_LABELS = {
  urgent: 'Urgente',
  high: 'Alta',
  normal: 'Normal',
  low: 'Baja',
}

function relativeTime(iso) {
  const ms = Date.parse(iso || '')
  if (!Number.isFinite(ms)) return ''
  const diffMin = Math.floor((Date.now() - ms) / 60000)
  if (diffMin < 1) return 'Hace un momento'
  if (diffMin < 60) return `Hace ${diffMin} min`
  const diffH = Math.floor(diffMin / 60)
  if (diffH < 24) return `Hace ${diffH} h`
  const diffD = Math.floor(diffH / 24)
  if (diffD === 1) return 'Ayer'
  if (diffD < 7) return `Hace ${diffD} días`
  return ''
}

function groupBucket(iso, tz) {
  const day = localDateString(iso ? new Date(iso) : new Date(), tz)
  const today = localDateString(new Date(), tz)
  const yesterday = localDateString(new Date(Date.now() - 86400000), tz)
  const weekAgo = localDateString(new Date(Date.now() - 7 * 86400000), tz)
  if (day === today) return 'Hoy'
  if (day === yesterday) return 'Ayer'
  if (day >= weekAgo) return 'Esta semana'
  return 'Anteriores'
}

function fold(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

function sourceIconName(agent) {
  const a = String(agent || '').toLowerCase()
  if (a === 'muse' || a === 'dot' || a === 'chatgpt' || a === 'codex' || a === 'ai_agent') return 'activity'
  if (a === 'github') return 'folder-git-2'
  if (a === 'web_watch') return 'globe'
  if (a === 'automation') return 'circle-play'
  return 'bell'
}

export function renderNotificationsCenter({ state, esc, icon }) {
  const tz = state.profile?.timezone || DEFAULT_TIMEZONE
  const disabledAttr = state.loaded_from_cloud ? '' : 'disabled'
  const all = (state.notifications || []).map(n => ({
    ...n,
    category: mapNotificationCategory(n.category),
    source_agent: n.source_agent || 'zafiro',
    source_label: n.source_label || 'Zafiro',
  }))

  const counts = {
    inbox: all.filter(n => !n.deleted_at && !n.archived_at).length,
    unread: all.filter(n => !n.deleted_at && !n.archived_at && !n.read).length,
    archived: all.filter(n => !n.deleted_at && Boolean(n.archived_at)).length,
    trash: all.filter(n => Boolean(n.deleted_at)).length,
  }

  const sources = [...new Map(all.map(n => [n.source_agent, n.source_label])).entries()]
  const qFold = fold(notifUiState.q)

  const filtered = all.filter(n => {
    if (notifUiState.view === 'inbox' && (n.deleted_at || n.archived_at)) return false
    if (notifUiState.view === 'archived' && (n.deleted_at || !n.archived_at)) return false
    if (notifUiState.view === 'trash' && !n.deleted_at) return false
    if (notifUiState.category && n.category !== notifUiState.category) return false
    if (notifUiState.priority && String(n.priority).toLowerCase() !== notifUiState.priority) return false
    if (notifUiState.source && n.source_agent !== notifUiState.source) return false
    if (notifUiState.unreadOnly && n.read) return false
    if (notifUiState.date && localDateString(new Date(n.created_at), tz) !== notifUiState.date) return false
    if (qFold && !fold(`${n.title} ${n.body} ${n.source_label}`).includes(qFold)) return false
    return true
  })

  const selCount = [...notifUiState.selectedIds].filter(id => filtered.some(n => n.id === id)).length
  const buckets = { Hoy: [], Ayer: [], 'Esta semana': [], Anteriores: [] }
  for (const n of filtered) buckets[groupBucket(n.created_at, tz)].push(n)

  const isTrash = notifUiState.view === 'trash'
  const isArch = notifUiState.view === 'archived'

  return `
  <section class="orch-stack">
    <nav class="auto-tabs" role="tablist" aria-label="Bandejas de notificaciones">
      <button type="button" role="tab" aria-selected="${notifUiState.view === 'inbox'}" class="auto-tab ${notifUiState.view === 'inbox' ? 'is-active' : ''}" data-notif-act="view" data-view="inbox">${icon('folder-open')}<span>Bandeja (${counts.inbox}${counts.unread ? ` · ${counts.unread} sin leer` : ''})</span></button>
      <button type="button" role="tab" aria-selected="${isArch}" class="auto-tab ${isArch ? 'is-active' : ''}" data-notif-act="view" data-view="archived">${icon('archive')}<span>Archivadas (${counts.archived})</span></button>
      <button type="button" role="tab" aria-selected="${isTrash}" class="auto-tab ${isTrash ? 'is-active' : ''}" data-notif-act="view" data-view="trash">${icon('trash-2')}<span>Papelera (${counts.trash})</span></button>
    </nav>

    <article class="orch-card">
      <div class="notif-filters">
        <input type="search" id="notif-search" value="${esc(notifUiState.q)}" placeholder="Buscar por título, contenido u origen…" aria-label="Buscar notificaciones" ${disabledAttr}>
        <select id="notif-cat" aria-label="Filtrar categoría" ${disabledAttr}>
          <option value="">Todas las categorías</option>
          ${Object.entries(NOTIFICATION_CATEGORIES).map(([k, v]) => `<option value="${k}" ${notifUiState.category === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
        </select>
        <select id="notif-prio" aria-label="Filtrar prioridad" ${disabledAttr}>
          <option value="">Toda prioridad</option>
          ${Object.entries(PRIORITY_LABELS).map(([k, v]) => `<option value="${k}" ${notifUiState.priority === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}
        </select>
        <select id="notif-source" aria-label="Filtrar origen" ${disabledAttr}>
          <option value="">Todo origen</option>
          ${sources.map(([k, lbl]) => `<option value="${esc(k)}" ${notifUiState.source === k ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
        </select>
        <input type="date" id="notif-date" value="${esc(notifUiState.date)}" aria-label="Filtrar fecha" ${disabledAttr}>
        <label class="inline-chk"><input type="checkbox" id="notif-unread" ${notifUiState.unreadOnly ? 'checked' : ''} ${disabledAttr}>Solo sin leer</label>
      </div>

      <div class="notif-global-actions">
        ${!isTrash ? `
          <button class="btn" data-notif-act="read-all" ${disabledAttr}>${icon('check-check')}Marcar todas leídas</button>
          <button class="btn" data-notif-act="empty-read" ${disabledAttr}>${icon('trash-2')}Eliminar leídas</button>
          <button class="btn danger" data-notif-act="empty-inbox" ${disabledAttr}>${icon('trash-2')}Vaciar bandeja</button>
        ` : ''}
        <button class="btn" data-notif-act="select-visible" ${disabledAttr}>${icon('list-checks')}Seleccionar visibles</button>
        <small class="muted safe-note">${icon('info')}Eliminar una notificación nunca borra proyectos, tareas, citas, memorias ni informes originales.${state.notifications_has_more ? ` Mostrando ${all.length} de ${state.notifications_total_available}; las acciones masivas operan sobre toda la bandeja real.` : ''}</small>
      </div>

      ${selCount > 0 ? `
        <div class="bulk-bar">
          <span><strong>${selCount}</strong> seleccionada(s)</span>
          ${isTrash ? `
            <button class="btn" data-notif-act="bulk-restore" ${disabledAttr}>Restaurar</button>
            <button class="btn danger" data-notif-act="bulk-hard-delete" ${disabledAttr}>Borrar definitivo</button>
          ` : `
            <button class="btn" data-notif-act="bulk-read" ${disabledAttr}>Leídas</button>
            <button class="btn" data-notif-act="bulk-unread" ${disabledAttr}>No leídas</button>
            <button class="btn" data-notif-act="${isArch ? 'bulk-unarchive' : 'bulk-archive'}" ${disabledAttr}>${isArch ? 'Desarchivar' : 'Archivar'}</button>
            <button class="btn danger" data-notif-act="bulk-trash" ${disabledAttr}>Eliminar</button>
          `}
          <button class="btn" data-notif-act="clear-sel">Limpiar</button>
        </div>` : ''}
    </article>

    ${Object.entries(buckets).filter(([, list]) => list.length > 0).map(([label, list]) => `
      <article class="orch-card">
        <div class="card-head"><h3>${esc(label)}</h3><small class="muted">${list.length}</small></div>
        <div class="mini-list">
          ${list.map(n => {
            const catMeta = NOTIFICATION_CATEGORIES[n.category] || NOTIFICATION_CATEGORIES.system
            const rel = relativeTime(n.created_at)
            const checked = notifUiState.selectedIds.has(n.id) ? 'checked' : ''
            return `
            <div class="notif-row ${n.read ? 'is-read' : 'is-unread'}">
              <label class="auto-check"><input type="checkbox" data-notif-select="${esc(n.id)}" ${checked} ${disabledAttr}></label>
              <span class="notif-origin-icon">${icon(sourceIconName(n.source_agent))}</span>
              <div class="growz">
                <div class="notif-head">
                  <span class="notif-source-pill">${esc(n.source_label)}${n.source_verified ? '' : ' (no verificado)'}</span>
                  <span class="notif-cat-pill">${esc(catMeta.label)}</span>
                  <span class="notif-prio prio-${esc(n.priority)}">${esc(PRIORITY_LABELS[n.priority] || 'Normal')}</span>
                  <small class="muted">${esc(rel || formatLocalDateTime(n.created_at, tz))}</small>
                </div>
                <strong>${esc(n.title)}</strong>
                <p class="muted prose">${esc(n.body)}</p>
              </div>
              <div class="auto-actions">
                ${isTrash ? `
                  <button class="btn" data-notif-act="restore" data-id="${esc(n.id)}" ${disabledAttr}>Restaurar</button>
                  <button class="btn danger" data-notif-act="hard-delete" data-id="${esc(n.id)}" ${disabledAttr}>Definitivo</button>
                ` : `
                  <button class="btn" data-notif-act="${n.read ? 'unread' : 'read'}" data-id="${esc(n.id)}" ${disabledAttr}>${n.read ? 'No leída' : 'Leída'}</button>
                  <button class="btn" data-notif-act="${isArch ? 'unarchive' : 'archive'}" data-id="${esc(n.id)}" ${disabledAttr}>${isArch ? 'Sacar' : 'Archivar'}</button>
                  <button class="btn danger" data-notif-act="trash" data-id="${esc(n.id)}" ${disabledAttr}>Eliminar</button>
                `}
              </div>
            </div>`
          }).join('')}
        </div>
      </article>`).join('') ||
      `<article class="orch-card"><p class="muted">${state.loaded_from_cloud ? 'No hay notificaciones en esta vista con los filtros actuales.' : 'Inicia sesión para consultar tus notificaciones.'}</p></article>`}
  </section>`
}
