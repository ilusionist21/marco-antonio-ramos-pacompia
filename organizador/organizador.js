import { accessGate, connections, mountConnections, prepareLogin, mcpUrl } from './acceso.js?v=14'
import { home, personalTasks, identity, remember, cloudProjects, focusState, wirePersonal } from './personal.js?v=12'
import { owner, states, projectStatus, storageKey, pending, cover, repoName, listPublic, readBackup, mergeRepos, serialize } from './datos.js?v=8'
import { confirmAction, notify, showError, isAlertOpen, preloadAlerts } from './avisos.js?v=2'

import { chatgptUrl, linkStatus, pair, disconnect, scheduleCatalog } from './conexion.js?v=2'
import {
  DEFAULT_TIMEZONE,
  apiRequest,
  applyCloudOverview,
  buildDailyRecommendation,
  computeProjectProgress,
  fetchCloudOverview,
  getEventBounds,
  hasActiveOwnerSession,
  loadOrchestratorState,
  loadPendingOps,
  localDateString,
  localInputToIso,
  loginOwnerSession,
  logoutOwnerSession,
  savePendingOps,
} from './orchestrator-store.js?v=13'
import {
  renderAgendaView,
  renderAICenterView,
  renderNotificationsView,
  renderAutomationsView,
  renderSettingsView,
} from './control-views.js?v=14'

const $ = selector => document.querySelector(selector)
const $$ = selector => document.querySelectorAll(selector)
const dialog = $('#dialog')
const search = $('#search')
const orchSections = {
  dashboard: ['Inicio', 'home', 'Tu día en Zafiro.'],
  connections: ['Conexiones', 'connections', 'WhatsApp, acceso móvil y asistentes de IA.'],
  agenda: ['Agenda', 'calendar', 'Explora tus actividades, compromisos y fechas de entrega.'],
  todo: ['Mis tareas', 'square-check-big', 'Tus pendientes personales y de proyectos, compartidos por MCP.'],
  memory: ['Memoria', 'brain', 'Lo que has guardado, decidido y aprendido.'],
  who: ['Quién soy', 'person', 'El contexto personal que tus asistentes pueden consultar.'],
  library: ['Mis proyectos', 'folders', 'Catálogo de GitHub compartido con tus asistentes.'],
  'ai-center': ['Centro de IA', 'layers-3', 'Roles y proveedores conectados a tu memoria.'],
  notifications: ['Notificaciones', 'bell', 'Novedades de GitHub, recordatorios, conflictos y alertas de cuota.'],
  automations: ['Automatizaciones', 'circle-play', 'Reglas automáticas CUANDO/ENTONCES y trabajos programados en la nube.'],
  settings: ['Configuración', 'settings-2', 'Perfil, zona horaria, modo de autonomía, integraciones y respaldo.'],
}
const views = {
  all: ['Repositorios', 'layout-grid'],
  stars: ['Favoritos', 'star'],
  tasks: ['Tareas locales', 'square-check-big'],
  notes: ['Notas locales', 'notebook-text']
}
const subtitles = {
  all: 'Organiza tus repositorios de GitHub con estados, avance, tareas y notas.',
  stars: 'Accede a los proyectos que marcaste con una estrella.',
  tasks: 'Consulta y completa las tareas de cada repositorio.',
  notes: 'Revisa tus ideas y decisiones por proyecto.'
}
let projects = []
let orchState = loadOrchestratorState()
let section = 'dashboard'
let agendaMode = 'monthly'
let view = 'all'
let mode = 'grid'
let selected = null
let snapshot = null
let restore = null
let editing = null
let busy = false
let projectsUnsaved = false
let pendingOpsUnsaved = false
let warningMessage = ''
let unsavedSummary = ''
const confirmedOpIds = new Set()
let opSeq = 0
const mobile = matchMedia('(max-width: 850px)')
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const marks = {
 connections:'M9 15l6-6M8 8l2-2a5 5 0 0 1 8 8l-2 2M16 16l-2 2a5 5 0 0 1-8-8l2-2',
 home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1Z',
 person:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2',
 calendar:'M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM3 10h18M8 3v4m8-4v4m-9 7h1m3 0h1m3 0h1m-9 3h1m3 0h1',
 brain:'M12 6a3 3 0 0 0-6 0v1a4 4 0 0 0-2 6 4 4 0 0 0 2 6 3 3 0 0 0 6-1ZM12 6a3 3 0 0 1 6 0v1a4 4 0 0 1 2 6 4 4 0 0 1-2 6 3 3 0 0 1-6-1ZM6 7l2 2m10-2-2 2M4 13h2m14 0h-2m-6-1-3 3m3-3 3 3',
 bell:'M18 9A6 6 0 0 0 6 9c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
 activity:'M2 12h5l3-8 4 16 3-8h5',
 'chevron-left':'m15 6-6 6 6 6'
}
const icon = name => Object.hasOwn(marks,name) ? `<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path d="${marks[name]}"/></svg>` : `<svg class="i" aria-hidden="true"><use href="recursos/iconos.svg#${name}"/></svg>`
const button = (action, image, label, extra = '') => `<button class="icon" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${icon(image)}</button>`
const option = (value, text, active) => `<option value="${esc(value)}" ${active === value ? 'selected' : ''}>${esc(text)}</option>`
const stateOptions = current => Object.entries(states).map(([key, text]) => option(key, text, current)).join('')
const projectLink = p => `https://github.com/${owner}/${p.name}`
const external = 'target="_blank" rel="noopener noreferrer"'
const langClass = { Python: 'python', HTML: 'html', JavaScript: 'javascript', CSS: 'css', TypeScript: 'typescript' }
const isCollection = () => view === 'tasks' || view === 'notes'
const findProject = id => projects.find(p => p.id === Number(id))
const sortByName = (a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' })

function announce(message, tone) {
  void notify({ text: message, tone })
}
function renderWarning() {
  const el = $('#warning')
  const msg = warningMessage || (projectsUnsaved
    ? (unsavedSummary || 'No se pudieron guardar los cambios en el navegador.') + ' Tus cambios siguen en memoria en esta pestaña.'
    : pendingOpsUnsaved
      ? (unsavedSummary || 'No se pudo guardar la cola de operaciones sin conexión en el navegador.') + ' Siguen en memoria en esta pestaña.'
      : '')
  el.hidden = !msg
  if (!msg) {
    el.replaceChildren()
  } else {
    const actions = []
    if (projectsUnsaved || pendingOpsUnsaved) {
      actions.push(`<button type="button" class="btn warning-btn" data-action="retry-save">${icon('refresh-cw')}Reintentar guardado</button>`)
    }
    if (projectsUnsaved) {
      actions.push(`<button type="button" class="btn warning-btn" data-action="download">${icon('download')}Descargar copia</button>`)
    }
    if (pendingOpsUnsaved) {
      actions.push(`<button type="button" class="btn warning-btn" data-action="download-pending">${icon('download')}Descargar pendientes</button>`)
    }
    el.innerHTML = `<span class="warning-text">${icon('info')}<span>${esc(msg)}</span></span>${actions.length ? `<div class="warning-actions">${actions.join('')}</div>` : ''}`
  }
  const unsaved = !!msg
  document.body.classList.toggle('unsaved', unsaved)
  if (unsaved) $('.storage').innerHTML = icon('info') + 'Sin guardar'
  updateStatus()
}
function warn(message) {
  warningMessage = message || ''
  renderWarning()
}
function save({ reason = '', schedule = true } = {}) {
  try {
    const value = serialize(projects)
    localStorage.setItem(storageKey, value)
    snapshot = value
    projectsUnsaved = false
    if (!pendingOpsUnsaved) unsavedSummary = ''
    warningMessage = ''
    renderWarning()
    if (schedule) scheduleCatalog()
    return true
  } catch {
    projectsUnsaved = true
    unsavedSummary = reason
      ? `No se pudo guardar ${reason} en el navegador.`
      : 'No se pudieron guardar los cambios en el navegador.'
    warningMessage = ''
    renderWarning()
    return false
  }
}
function theme(light) {
  document.documentElement.classList.toggle('light', light)
  $('#theme').innerHTML = icon(light ? 'moon' : 'sun')
  $('#theme').setAttribute('aria-label', light ? 'Tema oscuro' : 'Tema claro')
}
function preference(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(storageKey + ':' + key)
    localStorage.setItem(storageKey + ':' + key, value)
  } catch { /* The current tab still has its view preference. */ }
}
function age(date) {
  if (!date) return 'Sin actividad'
  const days = Math.floor((Date.now() - new Date(date)) / 86400000)
  if (days < 1) return 'Hoy'
  if (days === 1) return 'Ayer'
  if (days < 30) return `Hace ${days} días`
  if (days < 365) return days < 60 ? 'Hace 1 mes' : `Hace ${Math.floor(days / 30)} meses`
  return days < 730 ? 'Hace 1 año' : `Hace ${Math.floor(days / 365)} años`
}

function nav() {
  const unread = orchState.notifications.filter(n => !n.read).length
  const pool = orchState.gemini_pool
  const onlineAI = pool ? Number(pool.available_count ?? 0) : orchState.providers.filter(p => p.enabled && p.status === 'connected').length
  const totalAI = pool ? Number(pool.configured_count ?? 0) : orchState.providers.length
  const orchCounts = {
    notifications: unread || '',
    'ai-center': totalAI ? `${onlineAI}/${totalAI}` : '',
  }
  orchCounts.todo=orchState.loaded_from_cloud ? orchState.tasks.filter(t=>!['done','cancelled'].includes(t.status)).length : ''
  if (!orchState.loaded_from_cloud) orchCounts['ai-center']=''
  const system = new Set(['ai-center','notifications','automations','settings'])
  for (const keyNav of ['orch-nav','system-nav']) $('#'+keyNav).innerHTML = Object.entries(orchSections).filter(([k])=>k!=='library'&&system.has(k)===(keyNav==='system-nav')).map(([key, [title, image]]) =>
    `<button class="nav" data-orch="go" data-target="${key}" aria-current="${section === key ? 'page' : 'false'}">
    ${icon(image)}${title}${orchCounts[key] ? `<span>${orchCounts[key]}</span>` : ''}</button>`).join('')
  const counts = {
    all: projects.length,
    stars: projects.filter(p => p.star).length,
    tasks: projects.reduce((sum, p) => sum + pending(p), 0),
    notes: projects.reduce((sum, p) => sum + p.notes.length, 0)
  }
  $('#views').innerHTML = Object.entries(views).map(([key, [title, image]]) =>
    `<button class="nav" data-action="view" data-view="${key}" aria-current="${section === 'projects' && key === view ? 'page' : 'false'}">
    ${icon(image)}${title}<span>${counts[key]}</span></button>`).join('')
  if (orchState.loaded_from_cloud) {
    $('#views').querySelector('[data-view=all]').innerHTML=icon('layout-grid')+'Fichas locales<span>'+projects.length+'</span>'
    $('#views').insertAdjacentHTML('afterbegin',`<button class="nav" data-orch="go" data-target="library" aria-current="${section==='library'?'page':'false'}">${icon('folders')}Mis proyectos<span>${orchState.catalog.length}</span></button>`)
  }
  $('#statuses').innerHTML = Object.entries(states).map(([key, text]) =>
    `<button class="nav p-state-${key}" data-action="status" data-state="${key}" aria-pressed="${section === 'projects' && $('#state').value === key}">
    <i class="dot"></i>${text}<span>${projects.filter(p => p.state === key).length}</span></button>`).join('')
}
function stateSelect(p) {
  const st = projectStatus(p.state)
  return `<label class="badge p-state-${st.key}"><i class="dot"></i>${esc(st.label)}${icon('chevron-down')}
    <select aria-label="Estado de ${esc(p.name)}" data-status="${p.id}">${stateOptions(p.state)}</select></label>`
}
function favorite(p) {
  return button('star', 'star', (p.star ? 'Quitar de favoritos' : 'Añadir a favoritos') + ' · ' + p.name, `aria-pressed="${p.star}"`)
}
function metadata(p) {
  const lang = p.language ? `<span class="language ${langClass[p.language] || ''}"><i class="dot"></i>${esc(p.language)}</span>`
    : (p.fork ? `<span>${icon('git-fork')} Fork</span>` : `<span>${icon('folder-git-2')} GitHub</span>`)
  const date = p.pushed_at ? new Date(p.pushed_at).toLocaleDateString('es-PE', { dateStyle: 'long' }) : ''
  const arch = p.archived ? `<span class="p-badge p-state-archived"><i class="dot"></i>Archivado</span>` : ''
  return `<div class="metadata">${lang}<span class="middot">·</span><span title="Último envío a GitHub${date ? ' el ' + date : ''}">${age(p.pushed_at)}</span>${arch}</div>`
}
function card(p) {
  const total = p.tasks.length
  const prog = computeProjectProgress(p)
  const progHtml = `<div class="progress-wrap" title="Avance basado en tareas verificables">
    <progress class="progress-track" max="100" value="${prog.pct ?? 0}"></progress>
    <span>${esc(prog.label)}</span>
  </div>`
  return `<article class="project" data-id="${p.id}">
    <div class="cover"><img alt="" src="recursos/paisaje-${cover(p)}.webp" loading="lazy">
      ${p.private ? `<span class="private" title="Privado">${icon('lock')} Privado</span>` : ''}
      ${favorite(p)}
    </div>
    <div class="identity">
      <div class="name"><h2><button class="open" data-action="open" title="${p.name}">${p.name}</button></h2>
      <a class="external icon" href="${projectLink(p)}" ${external} aria-label="Abrir ${p.name} en GitHub" title="Abrir en GitHub">${icon('arrow-up-right')}</a></div>
      <p class="description">${esc(p.description || 'Añade una breve descripción del proyecto.')}</p>
      ${metadata(p)}
      ${progHtml}
    </div>
    <div class="summary">${stateSelect(p)}
      <button data-action="tasks" aria-label="Tareas de ${p.name}" title="Tareas completadas">${icon('square-check-big')}${total - pending(p)}/${total}</button>
      <button data-action="notes" aria-label="Notas de ${p.name}" title="Notas">${icon('sticky-note')}${p.notes.length}</button>
    </div>
  </article>`
}
function entry(item, kind, index) {
  const isTask = kind === 'tasks'
  const title = isTask ? 'tarea' : 'nota'
  const check = isTask ? `<input type="checkbox" data-check="${index}" ${item.done ? 'checked' : ''} aria-label="${item.done ? 'Reabrir' : 'Completar'} tarea">` : icon('sticky-note')
  return `<div class="entry" data-kind="${kind}" data-index="${index}">${check}
    <p class="${isTask && item.done ? 'completed' : ''}">${esc(item.text)}</p>
    ${button('edit', 'pencil', 'Editar ' + title)}${button('delete', 'trash-2', 'Eliminar ' + title)}</div>`
}
function matchedEntries(p, kind, q = '') {
  const projectMatch = fold(p.name).includes(q)
  return p[kind].map((item, i) => projectMatch || fold(item.text).includes(q) ? entry(item, kind, i) : '').join('')
}
function collection(p, q) {
  const rows = matchedEntries(p, view, q)
  if (!rows) return ''
  return `<section class="group" data-id="${p.id}">
    <h2><img src="recursos/paisaje-${cover(p)}.webp" alt=""><button data-action="${view}">${p.name}${icon('chevron-right')}</button></h2>
    ${rows}</section>`
}
function empty(filtered) {
  const label = { all: 'Añade un repositorio para empezar', stars: 'Marca una estrella para guardar un favorito',
    tasks: 'Aún no hay tareas', notes: 'Aún no hay notas' }
  const action = filtered ? 'clear' : view === 'all' ? 'add' : 'home'
  return `<div class="empty">${icon(filtered ? 'search' : views[view][1])}
    <h2>${filtered ? 'Sin resultados' : label[view]}</h2>
    <button class="btn" data-action="${action}">${filtered ? 'Limpiar filtros' : view === 'all' ? 'Añadir repositorio' : 'Ver mis proyectos'}</button></div>`
}
function renderKanban(visible) {
  return `<div class="kanban-board">${Object.entries(states).map(([key, label]) => {
    const col = visible.filter(p => p.state === key)
    return `<section class="kanban-col">
      <header class="kanban-head p-state-${key}"><span class="p-badge p-state-${key}"><i class="dot"></i>${esc(label)}</span><span class="kanban-count">${col.length}</span></header>
      ${col.map(card).join('') || '<p class="muted">Sin proyectos</p>'}
    </section>`
  }).join('')}</div>`
}
function currentContext(){return {projects,state:orchState,agendaMode,esc,icon,age}}
function render() {
  accessGate(orchState.loaded_from_cloud)
  document.body.dataset.section=section
  const account=$('#account')
  const logged=orchState.loaded_from_cloud
  account.dataset.orch=logged?'owner-logout':'owner-login'
  account.innerHTML=logged?icon('lock')+'Cerrar sesión':icon('key-round')+'Iniciar sesión'
  $('#cloud-refresh').hidden=!logged
  $('.heading').hidden=section==='dashboard'
  $('#main-logo').hidden=false
  $('.heading .actions').hidden=section!=='projects'
  $('.storage').hidden=section!=='projects'
  $('.only-projects').hidden=section!=='projects'
  nav()
  const isProjects = section === 'projects'
  $('.tools').hidden = !isProjects
  $('#content').hidden = !isProjects
  $('#orch-panel').hidden = isProjects
  if (!isProjects) {
    $('#filter-fields').hidden = true
    const [secTitle, , secSubtitle] = orchSections[section]
    $('#title').textContent = secTitle
    $('#subtitle').textContent = secSubtitle
    $('#section').textContent = secTitle
    $('#total').textContent = section === 'dashboard' ? projects.length : section === 'notifications' ? orchState.notifications.length : ''
    $('#total').hidden = !$('#total').textContent
    document.title = secTitle + ' · Zafiro'
    const ctx = currentContext()
    const viewsMap = {
      connections,
      dashboard: home,
      who: identity,
      library: cloudProjects,
      todo: personalTasks,
      agenda: renderAgendaView,
      'ai-center': renderAICenterView,
      memory: remember,
      notifications: renderNotificationsView,
      automations: renderAutomationsView,
      settings: renderSettingsView,
    }
    $('#orch-panel').innerHTML = (viewsMap[section] || home)(ctx)
    if(section==='connections' && logged)mountConnections(announce)
    return
  }
  $('#total').hidden = false
  $('#section').textContent = 'Proyectos'
  const kind = isCollection()
  const q = fold(search.value.trim())
  const language = $('#language').value, privacy = $('#privacy').value, state = $('#state').value
  const filtered = !!(language || privacy || state)
  const langSet = [...new Set(projects.map(p => p.language || 'Otros'))].sort()
  $('#language').innerHTML = option('', 'Todos') + langSet.map(lang => option(lang, lang, language)).join('')
  $('#title').textContent = views[view][0]
  $('#subtitle').textContent = subtitles[view]
  document.title = views[view][0] + ' · Zafiro'
  search.placeholder = 'Buscar ' + (view === 'all' ? 'proyectos' : views[view][0].toLowerCase()) + '…'
  $('.modes').hidden = kind
  $('#filters').classList.toggle('filtered', filtered)
  $$('.modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.action === mode))
  const visible = projects.filter(p =>
    (view !== 'stars' || p.star) && (!state || state === p.state) &&
    (!language || (p.language || 'Otros') === language) &&
    (!privacy || (p.private ? 'private' : 'public') === privacy) &&
    (kind || !q || [p.name, p.language, p.description, ...p.notes.map(n => n.text), ...p.tasks.map(t => t.text)].some(t => fold(t).includes(q))))
  const sort = $('#sort').value
  visible.sort((a, b) => {
    if (sort === 'name') return sortByName(a, b)
    if (sort === 'pending') return pending(b) - pending(a) || sortByName(a, b)
    return (Date.parse(b.pushed_at) || 0) - (Date.parse(a.pushed_at) || 0) || sortByName(a, b)
  })
  const html = kind ? visible.map(p => collection(p, q)).join('') : mode === 'kanban' ? renderKanban(visible) : visible.map(card).join('')
  $('#content').className = kind ? 'collections' : mode
  $('#content').innerHTML = html || empty(filtered || q)
  const count = kind ? $$('#content .entry').length : visible.length
  $('#total').textContent = count
  $('#results').textContent = count + ' resultados'
}
function showFilters(open) {
  $('#filter-fields').hidden = !open
  $('#filters').setAttribute('aria-expanded', open)
}
function resetFilters() {
  search.value = ''
  for (const id of ['#language', '#privacy', '#state']) $(id).value = ''
  showFilters(false)
}
function switchView(key) {
  section = 'projects'
  view = key
  resetFilters()
  render()
  menu(false)
  window.scrollTo(0, 0)
}
function switchSection(key) {
  section = key
  preference('section', key)
  render()
  menu(false)
  window.scrollTo(0, 0)
}


function showDialog(html, type = 'compact') {
  dialog.className = type
  dialog.innerHTML = html
  if (!dialog.open) {
    $('#toast').hidden = true
    dialog.showModal()
    dialog.scrollTop = 0
  }
}
function closeDialog() {
  dialog.close()
  editing = selected = restore = null
  dialog.replaceChildren()
}
function errorInDialog(message) {
  const error = $('#dialog .error')
  if (error) error.textContent = message
  else void showError({ text: message })
}
function editor(kind, p) {
  const task = kind === 'tasks'
  const limit = task ? 300 : 10000
  const add = task ? 'Añadir tarea' : 'Añadir nota'
  const edit = editing?.kind === kind
  const value = edit ? esc(p[kind][editing.index].text) : ''
  const attrs = `name="text" maxlength="${limit}" required aria-label="${add}"`
  const rows = matchedEntries(p, kind)
  return `<section class="editor" id="${kind}">
    <h3>${icon(task ? 'square-check-big' : 'sticky-note')}${views[kind][0]}
    <span>${task ? (p.tasks.length - pending(p)) + '/' : ''}${p[kind].length}</span></h3>
    <form data-kind="${kind}">
      ${task ? `<input ${attrs} placeholder="Nueva tarea…" value="${value}">` :
        `<textarea ${attrs} placeholder="Escribe una nota…" rows="3">${value}</textarea>`}
      <div class="editor-actions">
      ${edit ? '<button type="button" data-action="cancel-edit" class="text">Cancelar</button>' : ''}
      <button class="btn ${task ? 'primary' : ''}" aria-label="${edit ? 'Guardar cambios' : add}" type="submit">
      ${icon(edit ? 'check' : 'plus')}${task ? '' : edit ? 'Guardar cambios' : add}</button></div>
    </form>
    <div class="entries">${rows}</div>
  </section>`
}
function summaryEditor(p) {
  return `<div class="about">
    <button type="button" data-action="describe" aria-label="Editar descripción" title="Editar descripción">
      <span>${esc(p.description || 'Añade una breve descripción del proyecto.')}</span>${icon('pencil')}
    </button>
    <form id="describe" hidden>
      <textarea name="description" aria-label="Descripción breve" maxlength="240" rows="3" placeholder="¿De qué trata este proyecto?">${esc(p.description)}</textarea>
      <div class="editor-actions">
        <button class="text" type="button" data-action="cancel-description">Cancelar</button>
        <button class="btn primary" type="submit">${icon('check')}Guardar descripción</button>
      </div>
    </form>
  </div>`
}
function details(p, focus) {
  const same = selected === p && dialog.open && !!$('#tasks')
  const scroll = same ? dialog.scrollTop : 0
  const draftDescription = same && !$('#describe').hidden ? $('#describe textarea').value : null
  const drafts = same ? [$('#tasks input').value, $('#notes textarea').value] : ['', '']
  selected = p
  const unsavedBar = projectsUnsaved
    ? `<div class="dialog-unsaved" role="alert">${icon('info')}<span>Sin guardar en este navegador.</span><button type="button" class="btn warning-btn" data-action="retry-save">${icon('refresh-cw')}Reintentar</button><button type="button" class="btn warning-btn" data-action="download">${icon('download')}Copia</button></div>`
    : ''
  showDialog(`<div data-id="${p.id}">
    <div class="cover"><img alt="" src="recursos/paisaje-${cover(p)}.webp">${favorite(p)}${button('close', 'x', 'Cerrar')}</div>
    <div class="body">
      ${unsavedBar}
      <h2 id="dialog-title">${p.name}</h2>
      ${summaryEditor(p)}
      <div class="detail-meta">${stateSelect(p)}
        ${p.archived ? `<span class="p-badge p-state-archived"><i class="dot"></i>Archivado</span>` : ''}
        <span>${icon(p.private ? 'lock' : 'globe')}${p.private ? 'Privado' : 'Público'}</span>
        <a class="text" href="${projectLink(p)}" ${external}>GitHub ${icon('arrow-up-right')}</a>
      </div>
      ${editor('tasks', p)}${editor('notes', p)}
      <button class="text danger remove" data-action="remove">${icon('trash-2')} Quitar del organizador</button>
    </div>
  </div>`, 'details')
  for (const [i, field] of [$('#tasks input'), $('#notes textarea')].entries()) {
    if (drafts[i] && focus !== field.closest('section').id) field.value = drafts[i]
  }
  if (draftDescription !== null) {
    $('[data-action="describe"]').hidden = true
    $('#describe').hidden = false
    $('#describe textarea').value = draftDescription
  }
  dialog.scrollTop = scroll
  if (focus) {
    const field = $('#' + focus + ' [name="text"]')
    field.focus()
    field.setSelectionRange(field.value.length, field.value.length)
  } else if (!same) {
    $('#dialog [data-action="close"]').focus({ preventScroll: true })
  }
}
function compact(title, body) {
  showDialog(`<div class="body"><div class="modal-head"><h2 id="dialog-title">${title}</h2>${button('close', 'x', 'Cerrar')}</div>
    ${body}<p class="error" role="alert"></p></div>`)
}
function addDialog() {
  compact('Añadir repositorio', `<p>Añade un proyecto de <b>@${owner}</b> a este navegador. Los enlaces que escribas aquí se guardan localmente.</p>
    <form id="manual">
      <label for="repo">Nombre o enlace de GitHub</label>
      <input id="repo" autocomplete="off" placeholder="ilusionist21/mi-proyecto" required maxlength="160">
      <div class="split"><label><input type="checkbox" id="private" checked> Privado</label>
      <button class="btn primary" type="submit">${icon('plus')}Añadir</button></div>
    </form>
    <div class="block"><h3>Importar varios repositorios</h3>
      <p>Elige un archivo JSON con tus repositorios privados o públicos. Las tareas y notas existentes se conservan.</p>
      <button class="btn" data-action="import">${icon('file-up')}Importar archivo</button>
    </div>`)
  $('#repo').focus()
}
function updateStatus() {
  const button = $('.storage')
  const status = linkStatus()
  if (!document.body.classList.contains('unsaved') && status.connected) {
    button.dataset.action = 'mcp'
    button.title = status.message || 'Última sincronización del catálogo de IA · ' + status.date
    const label = status.busy ? 'Sincronizando…' : status.message ? 'IA pendiente' : 'IA al día'
    button.innerHTML = icon(status.message ? 'info' : 'cloud-check') + label
  } else {
    button.dataset.action = 'backup'
    button.title = 'Datos y copias'
    if (!document.body.classList.contains('unsaved')) button.innerHTML = icon('hard-drive') + 'Guardado local'
  }
  const area = $('#mcp-status')
  if (!area) return
  if (!status.connected) {
    area.innerHTML = `<p>Si quieres enviar también tus fichas locales, selecciona vincular-organizador.json.</p>
      <button class="btn primary" data-action="import">${icon('file-up')} Vincular navegador</button>`
    return
  }
  const label = status.conflict ? 'Reemplazar catálogo' : 'Actualizar ahora'
  area.innerHTML = `<h3>${status.busy ? 'Actualizando…' : 'Navegador vinculado'}</h3>
    <p>${status.count} fichas enviadas · ${esc(status.date)}</p>
    ${status.message ? '<p class="error">' + esc(status.message) + '</p>' : ''}
    <div class="stack">
      <button class="btn" data-action="publish" ${status.busy ? 'disabled' : ''}>${icon('refresh-cw')}${label}</button>
      <a class="btn primary" href="${chatgptUrl}" ${external}>Abrir en ChatGPT ${icon('arrow-up-right')}</a>
    </div>
    <p>Los cambios de este navegador se envían automáticamente. Los proyectos públicos de GitHub se revisan cada 12 horas.</p>
    <button class="text" data-action="disconnect" ${status.busy ? 'disabled' : ''}>Desvincular navegador</button>`
}

function mcpDialog() {
  compact('Acceso de IA', `<p>Zafiro comparte tu perfil, actividades, tareas y recuerdos con tus clientes MCP autorizados.</p>
    <p>Las tareas personales y los recuerdos se guardan en tu espacio privado. Las notas y listas locales de los repositorios siguen en este navegador. El vínculo del catálogo es independiente de tu inicio de sesión.</p>
    <div class="block" id="mcp-status"></div>`)
  updateStatus()
}

window.addEventListener('estado-mcp', updateStatus)
function backups() {
  compact('Datos y copias', `<p>Los datos del organizador se guardan en este navegador. Descarga una copia antes de borrar sus datos o cambiar de dispositivo. En «Acceso de IA» puedes revisar qué fichas se comparten.</p>
    <div class="stack"><button class="btn primary" data-action="download">${icon('download')}Descargar copia</button>
    <button class="btn" data-action="import">${icon('upload')}Importar archivo</button></div>
    <p>La copia incluye los datos privados. Guárdala en un lugar seguro.</p>
    <div class="block"><h3>Sincronización con GitHub</h3>
    <p>«Sincronizar» actualiza los repositorios públicos de @${owner}. Para los privados, importa la lista JSON actualizada. Ninguna acción modifica GitHub.</p>
    <p>Los proyectos nuevos con actividad en los últimos 30 días se marcan como activos. Los archivados quedan en pausa y los demás, por revisar.</p></div>`)
}
function download() {
  const url = URL.createObjectURL(new Blob([serialize(projects)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'proyectos-' + new Date().toISOString().slice(0, 10) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
function downloadPendingOps() {
  const ops = currentPendingOps()
  const payload = {
    format: 'zafiro-pending-ops-v1',
    exported_at: new Date().toISOString(),
    pending_ops: ops,
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'operaciones-pendientes-' + new Date().toISOString().slice(0, 10) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
async function importFile(file) {
  if (!file) return
  try {
    if (file.size > 6 * 1024 * 1024) throw Error('Elige un archivo JSON de hasta 6 MB.')
    const raw = JSON.parse((await file.text()).replace(/^\uFEFF/, ''))
    if (raw?.format === 'zafiro-enlace-v1' && $('#mcp-status')) {
      await pair(raw.key, projects)
      closeDialog()
      announce('Catálogo de IA vinculado con ' + projects.length + ' proyectos.')
      return
    }
    if (Array.isArray(raw)) {
      const merged = mergeRepos(projects, raw)
      const added = merged.length - projects.length
      projects = merged
      const saved = save({ reason: 'la lista importada' })
      closeDialog()
      switchView('all')
      if (saved) announce(`Lista importada. Proyectos añadidos: ${added}.`, 'success')
      else announce(`Lista cargada en memoria (${added} añadidos), pero no se pudo guardar en este navegador. Reintenta o descarga una copia antes de salir.`, 'error')
    } else {
      restore = readBackup(raw)
      compact('Restaurar copia', `<p>Se reemplazarán los datos de este navegador por los ${restore.length} proyectos de la copia, incluidas sus tareas y notas.</p>
        <div class="stack"><button class="btn" data-action="download">${icon('download')}Guardar una copia actual</button>
        <button class="btn primary" data-action="restore">Restaurar y reemplazar</button></div>`)
    }
  } catch (err) {
    errorInDialog(err instanceof SyntaxError ? 'El archivo no contiene JSON válido.' : err.message)
  }
}
async function sync() {
  if (busy) return
  busy = true
  $('#refresh').disabled = true
  try {
    const incoming = await listPublic()
    const newProjects = mergeRepos(projects, incoming)
    // Keep the same object while an open detail form still refers to this ID.
    projects = newProjects.map(item => {
      const old = findProject(item.id)
      return old ? Object.assign(old, item) : item
    })
    const saved = save({ reason: 'la sincronización de GitHub' })
    render()
    if (saved) announce(`GitHub actualizado. Repositorios públicos: ${incoming.length}.`, 'success')
    else announce(`Se consultaron ${incoming.length} repositorios públicos, pero no se pudieron guardar en este navegador. Reintenta o descarga una copia.`, 'warning')
  } catch {
    announce('No se pudo acceder a GitHub. Se conservan tus datos. Inténtalo más tarde.')
  } finally {
    busy = false
    $('#refresh').disabled = false
  }
}
function menu(open) {
  const small = mobile.matches
  if (!small && open === false) return
  const enabled = open ?? !document.body.classList.contains(small ? 'expanded' : 'collapsed')
  document.body.classList.toggle(small ? 'expanded' : 'collapsed', enabled)
  $('#toggle').setAttribute('aria-expanded', small ? enabled : !enabled)
  $('#shade').hidden = !small || !enabled
  $('.workspace').inert = small && enabled
  $('#sidebar').inert = small ? !enabled : enabled
  if (small && enabled) $('.brand button').focus()
}
function refreshProject(p, focus, reason = '') {
  const saved = save({ reason })
  render()
  if (p === selected) details(p, focus)
  return saved
}
async function editItem(p, row, remove) {
  const { kind, index } = row.dataset
  const idx = Number(index)
  const list = p[kind]
  const target = list[idx]
  if (!target) return
  if (remove) {
    const ok = await confirmAction({
      title: kind === 'tasks' ? '¿Eliminar esta tarea?' : '¿Eliminar esta nota?',
      text: 'Se quitará de esta ficha local. Puedes volver a añadirla cuando quieras.',
      confirmText: kind === 'tasks' ? 'Eliminar tarea' : 'Eliminar nota',
      cancelText: 'Cancelar',
      tone: 'danger',
    })
    if (!ok) return
    const currentIdx = list[idx] === target ? idx : list.indexOf(target)
    if (currentIdx === -1) return
    list.splice(currentIdx, 1)
    if (editing?.kind === kind) editing = null
    const saved = refreshProject(p, undefined, kind === 'tasks' ? 'la eliminación de la tarea' : 'la eliminación de la nota')
    if (saved) announce(kind === 'tasks' ? 'Tarea eliminada (local).' : 'Nota eliminada (local).', 'success')
    else announce(kind === 'tasks' ? 'La tarea se quitó solo en memoria: no se pudo guardar. Reintenta o descarga una copia.' : 'La nota se quitó solo en memoria: no se pudo guardar. Reintenta o descarga una copia.', 'error')
  } else {
    editing = { kind, index: idx }
    details(p, kind)
  }
}


document.addEventListener('click', async event => {
  const el = event.target.closest('[data-action]')
  if (!el) return
  const action = el.dataset.action
  const p = findProject(el.closest('[data-id]')?.dataset.id)
  switch (action) {
    case 'theme':
      theme(!document.documentElement.classList.contains('light'))
      preference('theme', document.documentElement.classList.contains('light') ? 'light' : 'dark')
      break
    case 'menu': menu(); break
    case 'view': switchView(el.dataset.view); break
    case 'home': switchView('all'); break
    case 'status': {
      const chosen = el.dataset.state === $('#state').value ? '' : el.dataset.state
      section = 'projects'
      view = 'all'
      resetFilters()
      $('#state').value = chosen
      showFilters(!!chosen)
      menu(false)
      render()
      window.scrollTo(0, 0)
      break
    }
    case 'sync': sync(); break
    case 'grid': case 'list': case 'kanban':
      mode = action
      preference('mode', mode)
      render()
      break
    case 'filters': showFilters($('#filter-fields').hidden); break
    case 'clear': resetFilters(); render(); break
    case 'star': {
      p.star = !p.star
      const saved = refreshProject(p, undefined, 'el cambio de favorito')
      if (!saved) announce('No se pudo guardar el cambio de favorito en este navegador. Reintenta o descarga una copia.', 'error')
      break
    }
    case 'open': details(p); break
    case 'describe':
      el.hidden = true
      $('#describe').hidden = false
      $('#describe textarea').focus()
      break
    case 'cancel-description': $('.about').outerHTML = summaryEditor(p); break
    case 'tasks': case 'notes': details(p, action); break
    case 'close': closeDialog(); break
    case 'edit': case 'delete': await editItem(p, el.closest('.entry'), action === 'delete'); break
    case 'cancel-edit': {
      const kind = editing.kind
      editing = null
      details(p, kind)
      break
    }
    case 'remove': {
      if (!p) break
      const ok = await confirmAction({
        title: '¿Quitar este proyecto de tus fichas?',
        text: 'Se eliminarán sus tareas y notas locales. El repositorio seguirá en GitHub y podrá reaparecer al sincronizar.',
        confirmText: 'Quitar ficha',
        cancelText: 'Cancelar',
        tone: 'danger',
      })
      if (!ok || !projects.includes(p)) break
      projects = projects.filter(item => item !== p)
      closeDialog()
      resetFilters()
      const saved = save({ reason: 'la eliminación de la ficha local' })
      render()
      if (saved) announce('Ficha local quitada.', 'success')
      else announce('La ficha se quitó solo en memoria: no se pudo guardar. Reintenta o descarga una copia antes de salir.', 'error')
      break
    }
    case 'add': addDialog(); break
    case 'mcp': menu(false); switchSection('connections'); $('#mcp-link')?.scrollIntoView({block:'center'}); break
    case 'publish':
      if (!linkStatus().conflict) {
        scheduleCatalog(true)
      } else {
        const ok = await confirmAction({
          title: '¿Reemplazar el catálogo de IA?',
          text: 'El catálogo remoto cambió en otro dispositivo. Si continúas, se sobrescribirá con las fichas de este navegador.',
          confirmText: 'Reemplazar catálogo',
          cancelText: 'Cancelar',
          tone: 'warning',
        })
        if (ok) scheduleCatalog(true)
      }
      break
    case 'disconnect': {
      const ok = await confirmAction({
        title: '¿Detener los envíos desde este navegador?',
        text: 'Las IA conservarán acceso al último catálogo enviado hasta que vuelvas a vincular.',
        confirmText: 'Detener envíos',
        cancelText: 'Cancelar',
        tone: 'danger',
      })
      if (ok) {
        disconnect()
        announce('Envíos detenidos en este navegador.', 'info')
      }
      break
    }
    case 'backup': menu(false); backups(); break
    case 'download': download(); break
    case 'download-pending': downloadPendingOps(); break
    case 'retry-save': {
      let okProjects = true
      let okQueue = true
      if (projectsUnsaved) {
        if (selected && dialog.open && $('#describe') && !$('#describe').hidden) {
          selected.description = $('#describe textarea').value.trim()
        }
        okProjects = save({ reason: 'los cambios pendientes' })
      }
      if (pendingOpsUnsaved) {
        const ops = currentPendingOps()
        okQueue = savePendingOps(ops)
        if (okQueue) {
          pendingOpsUnsaved = false
          if (!projectsUnsaved) {
            unsavedSummary = ''
            warningMessage = ''
          }
          renderWarning()
        } else {
          unsavedSummary = 'No se pudo guardar la cola de operaciones sin conexión en el navegador.'
          renderWarning()
        }
      }
      render()
      if (selected && dialog.open && $('#tasks')) {
        if (okProjects && $('#describe') && !$('#describe').hidden) {
          $('.about').outerHTML = summaryEditor(selected)
        }
        details(selected)
      }
      if (okProjects && okQueue) {
        announce('Cambios guardados en este navegador.', 'success')
      } else {
        announce('El navegador sigue sin poder guardar los cambios. Libera espacio o descarga una copia antes de salir.', 'error')
      }
      break
    }
    case 'import': $('#file').click(); break
    case 'restore': {
      if (!restore) break
      projects = restore
      const saved = save({ reason: 'la copia restaurada' })
      closeDialog()
      switchView('all')
      if (saved) announce('Copia restaurada.', 'success')
      else announce('No se pudo guardar la copia restaurada en este navegador. Reintenta o descarga una copia antes de salir.', 'error')
      break
    }
  }
})
document.addEventListener('change', event => {
  const el = event.target
  if (el.id === 'file') {
    importFile(el.files[0])
    el.value = ''
  } else if (el.hasAttribute('data-status')) {
    const p = findProject(el.dataset.status)
    if (p && Object.hasOwn(states, el.value)) {
      p.state = el.value
      el.closest('label').outerHTML = stateSelect(p)
      const saved = save({ reason: `el estado «${projectStatus(p.state).label}»` })
      render()
      if (selected === p && dialog.open && $('#tasks')) details(p)
      if (saved) announce(`Estado actualizado a ${projectStatus(p.state).label} (local).`, 'success')
      else announce(`No se pudo guardar el estado «${projectStatus(p.state).label}» en este navegador. Sigue «Sin guardar».`, 'error')
    }
  } else if (el.hasAttribute('data-check')) {
    const p = findProject(el.closest('[data-id]').dataset.id)
    p.tasks[el.dataset.check].done = el.checked
    const saved = refreshProject(p, undefined, 'el estado de la tarea')
    if (!saved) announce('No se pudo guardar el cambio de la tarea en este navegador. Reintenta o descarga una copia.', 'error')
  } else if (el.id === 'proj-day-picker') {
    focusState.projDay = el.value
    render()
  } else if (el.id === 'aiu-date-filter') {
    focusState.aiuDate = el.value
    render()
  } else if (el.id === 'aiu-project-filter') {
    focusState.aiuProject = el.value
    render()
  } else if (el.id === 'aiu-group-toggle') {
    focusState.aiuGroup = el.checked
    render()
  } else if (el.matches('#filter-fields select, #sort')) render()
})
dialog.addEventListener('submit', event => {
  event.preventDefault()
  const form = event.target
  if (form.id.startsWith('orch-') || form.id.startsWith('personal-')) return
  if (form.id === 'describe') {
    selected.description = form.elements.description.value.trim()
    const saved = save({ reason: 'la descripción' })
    render()
    if (saved) {
      $('.about').outerHTML = summaryEditor(selected)
      details(selected)
      announce('Cambios guardados (local).', 'success')
    } else {
      details(selected)
      announce('No se pudo guardar la descripción en este navegador. Tu borrador sigue aquí.', 'error')
    }
    return
  }
  if (form.id === 'manual') {
    try {
      const name = repoName($('#repo').value)
      if (projects.some(p => fold(p.name) === fold(name))) throw Error('Ya tienes este repositorio en el organizador.')
      projects = mergeRepos(projects, [{
        id: -Date.now(), full_name: owner + '/' + name, private: $('#private').checked
      }])
      const added = projects.find(p => fold(p.name) === fold(name)) || projects.at(-1)
      const saved = save({ reason: 'el repositorio añadido' })
      closeDialog()
      switchView('all')
      details(added)
      if (!saved) announce('El repositorio se añadió solo en memoria: no se pudo guardar en este navegador. Reintenta o descarga una copia.', 'error')
    } catch (err) { errorInDialog(err.message) }
    return
  }
  const kind = form.dataset.kind
  const field = form.elements.text
  const text = field.value.trim()
  if (!text) {
    field.focus()
    return
  }
  const wasEdit = editing?.kind === kind
  if (wasEdit) {
    selected[kind][editing.index].text = text
    editing = null
  } else selected[kind].push({ text, done: false })
  field.value = ''
  const saved = refreshProject(selected, kind, wasEdit ? (kind === 'tasks' ? 'la edición de la tarea' : 'la edición de la nota') : (kind === 'tasks' ? 'la nueva tarea' : 'la nueva nota'))
  if (saved) {
    announce(
      wasEdit
        ? (kind === 'tasks' ? 'Tarea actualizada (local).' : 'Nota actualizada (local).')
        : (kind === 'tasks' ? 'Tarea añadida (local).' : 'Nota añadida (local).'),
      'success'
    )
  } else {
    announce(
      kind === 'tasks'
        ? 'La tarea quedó solo en memoria: no se pudo guardar. Reintenta o descarga una copia.'
        : 'La nota quedó solo en memoria: no se pudo guardar. Reintenta o descarga una copia.',
      'error'
    )
  }
})
dialog.addEventListener('cancel', event => {
  event.preventDefault()
  if (isAlertOpen()) return
  closeDialog()
})
dialog.addEventListener('click', event => {
  if (isAlertOpen() || event.target !== dialog) return
  const box = dialog.getBoundingClientRect()
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeDialog()
})
$('#shade').addEventListener('click', () => menu(false))
mobile.addEventListener('change', () => {
  document.body.classList.remove('expanded', 'collapsed')
  $('.workspace').inert = false
  $('#sidebar').inert = mobile.matches
  $('#shade').hidden = true
  $('#toggle').setAttribute('aria-expanded', !mobile.matches)
})
search.addEventListener('input', render)
document.addEventListener('keydown', event => {
  if (dialog.open) return
  if (section==='projects' && event.key === '/' && !event.target.closest('input, textarea, select') && !event.ctrlKey && !event.metaKey) {
    event.preventDefault()
    menu(false)
    search.focus()
  }
  if (event.key === 'Escape') menu(false)
})
window.addEventListener('storage', event => {
  if (event.key !== storageKey || event.newValue === snapshot || !event.newValue) return
  try {
    projects = readBackup(JSON.parse(event.newValue))
    snapshot = event.newValue
    if (dialog.open) closeDialog()
    render()
    announce('Se actualizaron los datos desde otra pestaña.')
  } catch { warn('No se pudo leer la actualización de otra pestaña. Descarga una copia de tus datos.') }
})

async function start() {
  $$('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)))
  $('#state').innerHTML = option('', 'Todos') + stateOptions('')
  $('#sidebar').inert = mobile.matches
  $('#toggle').setAttribute('aria-expanded', !mobile.matches)
  theme(preference('theme') === 'light')
  const savedMode = preference('mode')
  mode = savedMode === 'list' || savedMode === 'kanban' ? savedMode : 'grid'
  const savedSection = preference('section')
  if (savedSection && (savedSection !=='library'||hasActiveOwnerSession()) && (savedSection === 'projects' || Object.hasOwn(orchSections, savedSection))) {
    section = savedSection
  }
  try { snapshot = localStorage.getItem(storageKey) } catch { /* save() warns about unavailable storage. */ }
  if (snapshot) {
    try { projects = readBackup(JSON.parse(snapshot)) }
    catch {
      warn('Los datos guardados no se pudieron leer. Importa una copia para restaurarlos.')
      return
    }
  } else {
    try {
      const response = await fetch('recursos/publicos.json')
      projects = mergeRepos([], await response.json())
      const saved = save({ reason: 'la lista inicial de repositorios' })
      if (!saved) announce('Se cargaron repositorios públicos en memoria, pero no se pudieron guardar en este navegador.', 'warning')
    } catch { announce('Pulsa «Sincronizar» para cargar tus repositorios públicos.') }
  }
  render()
  updateStatus()
  scheduleCatalog()
  void preloadAlerts()
  if (location.hash==='#whatsapp'||location.hash==='#conexiones') section='connections'
  await prepareLogin(refreshCloud)
}
start()

// ===== ZAFIRO ORCHESTRATOR CLOUD-SYNCED INTERACTIONS =====
function currentPendingOps() {
  const stored = loadPendingOps()
  const inMem = Array.isArray(orchState.pending_ops) ? orchState.pending_ops : []
  const seen = new Set()
  const merged = []
  for (const op of [...stored, ...inMem]) {
    const key = op?.id
    if (key && confirmedOpIds.has(key)) continue
    if (key && seen.has(key)) continue
    if (key) seen.add(key)
    merged.push(op)
  }
  return merged
}

function queuePendingOp(path, method, body, summary, errorMsg) {
  const ops = currentPendingOps()
  const id = typeof crypto?.randomUUID === 'function' ? 'op-' + crypto.randomUUID() : 'op-' + Date.now() + '-' + (++opSeq)
  ops.push({ id, path, method, body, summary, error: errorMsg, created_at: new Date().toISOString() })
  const persisted = savePendingOps(ops)
  orchState.pending_ops = ops
  pendingOpsUnsaved = !persisted
  if (!persisted) {
    unsavedSummary = 'Sin conexión y sin espacio local para guardar la operación pendiente.'
    warningMessage = ''
  } else if (!projectsUnsaved) {
    unsavedSummary = ''
    warningMessage = ''
  }
  renderWarning()
  render()
  return persisted
}

async function refreshCloud(showToast = false) {
  const res = await fetchCloudOverview()
  if (!res.ok) {
    if (res.reason === 'SESSION_EXPIRED') {
      orchState = loadOrchestratorState()
      render()
      announce(res.error || 'Tu sesión expiró.')
    } else if (showToast && res.error) {
      announce(res.error)
    }
    return false
  }
  if (!hasActiveOwnerSession()) return false
  orchState = applyCloudOverview(res.data, currentPendingOps())
  render()
  if (showToast) announce('Estado actualizado desde Supabase.')
  return true
}

async function mutateCloud(path, { method = 'POST', body, summary, successMsg }) {
  try {
    const data = await apiRequest(path, { method, body })
    await refreshCloud()
    if (successMsg) announce(successMsg, 'success')
    return { ok: true, data }
  } catch (err) {
    if (err.isOffline) {
      const persisted = queuePendingOp(path, method, body, summary, err.message)
      if (persisted) {
        announce('Sin conexión: la operación quedó pendiente en este navegador.', 'warning')
      } else {
        announce('Sin conexión y sin espacio local: el cambio NO quedó guardado. Reintenta o descarga pendientes antes de salir.', 'error')
      }
      return { ok: false, error: err.message, offline: true, persisted }
    } else if (err.code === 'SESSION_EXPIRED' || err.code === 'UNAUTHENTICATED') {
      orchState = loadOrchestratorState()
      render()
      announce(err.message, 'warning')
    } else {
      announce(err.message || 'El servidor rechazó la operación. Inténtalo nuevamente.', 'error')
    }
    return { ok: false, error: err.message }
  }
}

async function retryPendingOps() {
  const ops = currentPendingOps()
  if (!ops.length) return
  const remaining = []
  let okCount = 0
  let skippedConfirmed = 0
  for (const op of ops) {
    if (op?.id && confirmedOpIds.has(op.id)) {
      skippedConfirmed += 1
      continue
    }
    try {
      await apiRequest(op.path, { method: op.method, body: op.body })
      if (op?.id) confirmedOpIds.add(op.id)
      okCount += 1
    } catch (err) {
      remaining.push({ ...op, error: err.message })
    }
  }
  const queueSaved = savePendingOps(remaining)
  orchState.pending_ops = remaining
  pendingOpsUnsaved = !queueSaved
  if (!queueSaved) {
    unsavedSummary = okCount > 0 || skippedConfirmed > 0
      ? 'El servidor confirmó la operación, pero no se pudo actualizar la cola local. No se reenviará en esta pestaña.'
      : 'No se pudo actualizar la cola local de operaciones pendientes.'
    warningMessage = ''
  } else if (!projectsUnsaved) {
    unsavedSummary = ''
    warningMessage = ''
  }
  renderWarning()
  await refreshCloud()
  if (!queueSaved) {
    announce(
      okCount > 0
        ? `Servidor confirmó ${okCount} operación(es), pero no se pudo actualizar la cola local. No se reenviará en esta pestaña.`
        : `No se pudo actualizar la cola local (${remaining.length} pendiente(s)).`,
      'warning'
    )
  } else {
    announce(`Reintento completado: ${okCount} confirmada(s), ${remaining.length} pendiente(s).`, remaining.length ? 'warning' : 'success')
  }
}

document.addEventListener('click', async event => {
  const el = event.target.closest('[data-orch]')
  if (!el) return
  const act = el.dataset.orch
  if (el.tagName==='A') event.preventDefault()
  if(dialog.open && ['new-event','new-reminder','new-task'].includes(act)) closeDialog()
  if (!orchState.loaded_from_cloud && ['new-memory','new-event','new-decision','new-reminder','plan-auto'].includes(act)) return $('#account').click()
  const tz = orchState.profile.timezone || DEFAULT_TIMEZONE
  const todayLocal = (act==='new-event'||act==='new-reminder') && ['agenda','dashboard'].includes(section) && focusState.day ? focusState.day : localDateString(new Date(), tz)
  switch (act) {
    case 'go':
      switchSection(el.dataset.target)
      break
    case 'agenda-mode':
      agendaMode = el.dataset.mode || 'daily'
      render()
      break
    case 'owner-login':
      compact('Abrir mi espacio', `<p>Selecciona tu archivo de acceso privado. La sesión se mantendrá en esta pestaña durante 12 horas.</p>
        <form id="orch-login-form" class="settings-form">
          <label class="keybox">${icon('key-round')} Mi-Zafiro.key<input type="file" name="keyfile" id="owner-file" accept=".key,.txt"></label>
          <details><summary>Usar una clave de acceso</summary><label>Clave de propietario<input name="secret" type="password" autocomplete="current-password"></label></details>
          <button class="btn primary" type="submit">${icon('lock')} Iniciar sesión</button>
        </form>`)
      break
    case 'owner-logout':
      if (dialog.open) closeDialog()
      const revoke=logoutOwnerSession()
      orchState = loadOrchestratorState()
      focusState.day=''
      if(section==='library')section='dashboard'
      render()
      await revoke
      announce('Sesión de propietario cerrada y revocada.')
      break
    case 'refresh-cloud':
      await refreshCloud(true)
      break
    case 'retry-pending':
      await retryPendingOps()
      break
    case 'sync-google': {
      if(!orchState.google_oauth_configured){compact('Google Calendar', '<p>La conexión de Google Calendar aún no está autorizada en el servidor. Los bloques que crees aquí se guardan en tu agenda de Zafiro.</p>');break}
      el.disabled = true
      const res = await mutateCloud('/calendar/sync-google', {
        method: 'POST',
        summary: 'Sincronizar Google Calendar',
        successMsg: 'Google Calendar sincronizado en el servidor.',
      })
      el.disabled = false
      if (!res.ok) announce(res.error || 'Google Calendar pendiente de OAuth en Supabase Secrets.')
      break
    }
    case 'plan-auto': {
      el.disabled = true
      await mutateCloud('/calendar/plan', {
        method: 'POST',
        body: { date: todayLocal },
        summary: `Plan diario ${todayLocal}`,
        successMsg: `Propuesta de planificación diaria generada para ${todayLocal} (${tz}).`,
      })
      el.disabled = false
      break
    }
    case 'new-event':
      compact('Nuevo bloque en agenda', `<form id="orch-event-form" class="settings-form">
        <label>Título<input name="title" required placeholder="Ej. Sesión de desarrollo"></label>
        <label>Descripción<input name="description" placeholder="Opcional"></label>
        <div class="split">
          <label>Inicio (${esc(tz)})<input name="start" type="datetime-local" required value="${todayLocal}T16:00"></label>
          <label>Fin (${esc(tz)})<input name="end" type="datetime-local" required value="${todayLocal}T17:00"></label>
        </div>
        <button class="btn primary" type="submit">${icon('plus')}Guardar</button>
      </form>`)
      break
    case 'del-event': {
      const eventId = el.dataset.id
      const ok = await confirmAction({
        title: '¿Eliminar este bloque de agenda?',
        text: 'Se eliminará del servidor y dejará de aparecer en tu calendario.',
        confirmText: 'Eliminar bloque',
        cancelText: 'Cancelar',
        tone: 'danger',
      })
      if (!ok || !eventId) break
      await mutateCloud(`/calendar/events?id=${encodeURIComponent(eventId)}`, {
        method: 'DELETE',
        summary: 'Eliminar evento',
        successMsg: 'Bloque eliminado en Supabase.',
      })
      break
    }
    case 'new-reminder':
      compact('Nuevo recordatorio', `<form id="orch-rem-form" class="settings-form">
        <label>Recordatorio<input name="title" required placeholder="Ej. Revisar despliegue el viernes"></label>
        <label>Fecha y hora (${esc(tz)})<input name="remind_at" type="datetime-local" required value="${todayLocal}T18:00"></label>
        <button class="btn primary" type="submit">${icon('plus')}Guardar en servidor</button>
      </form>`)
      break
    case 'toggle-gemini-slot': {
      const slotKey = el.dataset.slotKey
      const slotLabel = String(slotKey || '').replace(/^gemini-/, 'Gemini ')
      const paused = el.dataset.paused === '1'
      const clearInvalid = el.dataset.clearInvalid === '1'
      await mutateCloud('/ai/gemini/slots/toggle', {
        method: 'POST',
        body: { slot_key: slotKey, paused, clear_invalid: clearInvalid },
        summary: `${paused ? 'Pausar' : 'Reactivar'} ${slotLabel}`,
        successMsg: paused ? `Clave ${slotLabel} pausada (los roles siguen intactos).` : `Clave ${slotLabel} reactivada en el turno.`,
      })
      break
    }
    case 'toggle-agent':
      await mutateCloud('/ai/agents/toggle', {
        method: 'POST',
        body: { slot_number: Number(el.dataset.slot), enabled: el.dataset.enabled === '1' },
        summary: `Cambiar estado del rol ${el.dataset.slot}`,
        successMsg: 'Estado del rol actualizado en el servidor.',
      })
      break
    case 'toggle-provider': {
      const wantEnable = el.dataset.enabled === '1'
      const res = await mutateCloud('/ai/providers/toggle', {
        method: 'POST',
        body: { slug: el.dataset.slug, enabled: wantEnable },
        summary: `Cambiar proveedor ${el.dataset.slug}`,
      })
      if (res.ok) {
        const creds = res.data?.credentials_present ?? 0
        announce(wantEnable && creds === 0
          ? `Proveedor ${el.dataset.slug} sin credencial en Supabase Secrets; permanece pendiente.`
          : `Estado de ${el.dataset.slug} confirmado en el servidor.`)
      }
      break
    }
    case 'test-provider': {
      el.disabled = true
      const res = await mutateCloud('/ai/providers/test', {
        method: 'POST',
        body: { slug: el.dataset.slug },
        summary: `Probar proveedor ${el.dataset.slug}`,
      })
      el.disabled = false
      if (res.ok) {
        announce(res.data?.ok
          ? (res.data?.deterministic ? 'Sin API verificada; respaldo local activo.' : `Prueba exitosa en ${res.data.keyLabel || res.data.providerSlug} (${res.data.latencyMs} ms).`)
          : (res.data?.message || res.data?.error || 'Proveedor pendiente de secreto en servidor.'))
      }
      break
    }
    case 'new-memory':
      compact('Guardar en memoria central', `<form id="orch-mem-form" class="settings-form">
        <label>Título<input name="title" required placeholder="Ej. Preferencia de arquitectura"></label>
        <label>Categoría<select name="category"><option value="personal">Personal</option><option value="project">Proyecto</option><option value="preference">Preferencia</option><option value="technical">Técnica</option><option value="fact">Hecho</option></select></label>
        <label>Privacidad<select name="privacy"><option value="personal">Personal</option><option value="public">Público</option><option value="private">Privado</option><option value="confidential">Solo yo</option></select></label>
        <label>Contenido<textarea name="content" rows="3" maxlength="3000" required></textarea></label><p>«Solo yo» reserva el recuerdo para la web. Los demás niveles están disponibles para tus asistentes autorizados.</p>
        <button class="btn primary" type="submit">${icon('save')}Guardar en servidor</button>
      </form>`)
      break
    case 'del-memory': {
      const memId = el.dataset.id
      const ok = await confirmAction({
        title: '¿Archivar este recuerdo?',
        text: 'Dejará de aparecer como activo en tu memoria central y para tus asistentes.',
        confirmText: 'Archivar recuerdo',
        cancelText: 'Cancelar',
        tone: 'danger',
      })
      if (!ok || !memId) break
      await mutateCloud(`/memories?id=${encodeURIComponent(memId)}`, {
        method: 'DELETE',
        summary: 'Archivar memoria',
        successMsg: 'Recuerdo archivado en Supabase.',
      })
      break
    }
    case 'new-decision':
      compact('Registrar decisión técnica', `<form id="orch-dec-form" class="settings-form">
        <label>Título<input name="title" required placeholder="Ej. Usar Supabase Edge Functions"></label>
        <label>Decisión<textarea name="decision" rows="2" required></textarea></label>
        <label>Justificación<textarea name="justification" rows="2"></textarea></label>
        <button class="btn primary" type="submit">${icon('save')}Registrar en servidor</button>
      </form>`)
      break
    case 'read-notif':
      await mutateCloud('/notifications/read', {
        method: 'POST',
        body: { id: el.dataset.id },
        summary: 'Marcar notificación leída',
      })
      break
    case 'mark-all-read':
      await mutateCloud('/notifications/read-all', {
        method: 'POST',
        body: {},
        summary: 'Marcar todas las notificaciones leídas',
        successMsg: 'Notificaciones marcadas como leídas en el servidor.',
      })
      break
    case 'new-automation':
      compact('Nueva automatización', `<form id="orch-auto-form" class="settings-form">
        <label>Nombre<input name="name" required placeholder="Ej. Alerta de entrega"></label>
        <label>CUANDO<select name="when"><option value="project.created">Se cree un proyecto en GitHub</option><option value="task.due_soon">Una tarea esté próxima a vencer</option><option value="project.inactive_14d">Un proyecto lleve 14 días inactivo</option></select></label>
        <label>ENTONCES<input name="then" required placeholder="Ej. Proponer bloque en agenda y notificar"></label>
        <button class="btn primary" type="submit">${icon('plus')}Crear en servidor</button>
      </form>`)
      break
    case 'toggle-auto':
      await mutateCloud('/automations', {
        method: 'PATCH',
        body: { id: el.dataset.id, enabled: el.dataset.enabled === '1' },
        summary: 'Cambiar regla automática',
        successMsg: 'Regla actualizada en el servidor.',
      })
      break
    case 'log-progress': {
      const preProj = el.dataset.project || ''
      compact('Registrar avance de proyecto', `<form id="orch-progress-form" class="settings-form">
        <label>Proyecto<select name="project_id" required>${(orchState.catalog || []).map(p => `<option value="${esc(p.id)}" ${preProj === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
        <label>Resumen del avance (diseño, reunión, investigación)<textarea name="summary" rows="3" maxlength="600" required></textarea></label>
        <label>Tipo de evidencia<select name="evidence_status"><option value="confirmed">Hecho confirmado</option><option value="proposed">Propuesta</option></select></label>
        <button class="btn primary" type="submit">${icon('save')}Guardar en bitácora</button>
      </form>`)
      break
    }
    case 'delegate-review': {
      await mutateCloud('/delegations/review', {
        method: 'POST',
        body: { id: el.dataset.id, reviewed: el.dataset.reviewed === '1' },
        summary: 'Marcar encargo revisado',
        successMsg: 'Encargo marcado como revisado por ti.',
      })
      break
    }
    case 'aiu-read': {
      await mutateCloud('/agents/updates/read', {
        method: 'POST',
        body: { id: el.dataset.id, read: true },
        summary: 'Marcar novedad leída',
        successMsg: 'Marcada como leída en Zafiro (no cambia el chat original).',
      })
      break
    }
    case 'aiu-create-task': {
      await mutateCloud('/agents/updates/create-task', {
        method: 'POST',
        body: { id: el.dataset.id },
        summary: 'Crear tarea desde novedad',
        successMsg: 'Tarea creada y vinculada a la novedad.',
      })
      break
    }
    case 'aiu-retry-wa': {
      await mutateCloud('/agents/updates/retry-outbox', {
        method: 'POST',
        body: { id: el.dataset.id },
        summary: 'Reintentar aviso WhatsApp',
        successMsg: 'Aviso vuelto a poner en cola para envío autorizado.',
      })
      break
    }
    case 'aiu-pref': {
      const field = el.dataset.field
      const val = el.dataset.val === '1'
      await mutateCloud('/agents/updates/source-prefs', {
        method: 'PATCH',
        body: { agent_slug: el.dataset.agent, [field]: val },
        summary: 'Preferencia de avisos IA',
        successMsg: field === 'muted'
          ? (val ? 'Origen silenciado (se siguen guardando las novedades).' : 'Silencio desactivado para este origen.')
          : (val ? 'Avisos por WhatsApp habilitados para este origen.' : 'Avisos por WhatsApp desactivados para este origen.'),
      })
      break
    }
    case 'delegate-timeline': {
      const id = el.dataset.id
      const del = (orchState.delegated_tasks || []).find(d => d.id === id)
      const reps = (orchState.external_agent_reports || []).filter(r => r.delegation_id === id).sort((a, b) => (b.event_seq || 0) - (a.event_seq || 0))
      compact(del ? `Cronología · ${esc(del.title)}` : 'Cronología', reps.length
        ? `<div class="mini-list">${reps.map(r => `<div class="mini-item"><div class="growz"><strong>#${r.event_seq} · ${esc(r.status)}${r.is_late ? ' (atrasado, sin retroceso)' : ''}</strong><small>Suceso: ${esc(r.occurred_at)} · Recibido: ${esc(r.received_at)}</small>${r.summary ? `<p class="muted prose">${esc(r.summary)}</p>` : ''}${r.blocker_or_decision ? `<p class="blocker-note">${esc(r.blocker_or_decision)}</p>` : ''}${r.result_url ? `<a class="linkz" target="_blank" rel="noopener noreferrer" href="${esc(r.result_url)}">Abrir resultado</a>` : ''}</div></div>`).join('')}</div>`
        : '<p class="muted">Sin informes detallados registrados.</p>')
      break
    }
    case 'watch-preview': {
      const wf = $('#orch-watch-form')
      if (!wf) break
      const fd = new FormData(wf)
      const kws = String(fd.get('keywords') || '').split(',').map(s => s.trim()).filter(Boolean)
      try {
        const prev = await apiRequest('/watches/preview', {
          method: 'POST',
          body: {
            url: String(fd.get('url') || ''),
            alias: String(fd.get('alias') || '') || undefined,
            filters: kws.length ? { keywords: kws } : {},
            include_current: fd.get('include_current') === '1',
            frequency_minutes: Number(fd.get('frequency_minutes') || 360),
            destination: String(fd.get('destination') || 'panel'),
          },
        })
        const box = $('#watch-preview-box')
        if (box) {
          box.hidden = false
          box.textContent = `Dominio: ${prev.domain} · Alias: ${prev.alias} · Cada ${prev.frequency_minutes} min · Destino: ${prev.destination === 'panel_whatsapp' ? 'Panel + WhatsApp' : 'Panel privado'} · Filtros: ${kws.length ? kws.join(', ') : 'ninguno (no se inventan)'} · Próxima: ${prev.next_run_at}`
        }
      } catch (err) {
        announce(err.message || 'URL no válida.', 'error')
      }
      break
    }
    case 'watch-save-source': {
      const wf = $('#orch-watch-form')
      if (!wf) break
      const fd = new FormData(wf)
      await mutateCloud('/sources', {
        method: 'POST',
        body: { url: String(fd.get('url') || ''), alias: String(fd.get('alias') || '') },
        summary: 'Guardar fuente',
        successMsg: 'Fuente guardada (sin activar vigilancia).',
      })
      break
    }
    case 'watch-toggle':
      await mutateCloud('/watches', {
        method: 'PATCH',
        body: { id: el.dataset.id, enabled: el.dataset.enabled === '1', has_history: el.dataset.history === '1' },
        summary: 'Cambiar estado de vigilancia',
        successMsg: el.dataset.enabled === '1' ? 'Vigilancia reactivada.' : 'Vigilancia en pausa (hallazgos conservados).',
      })
      break
    case 'watch-run':
      el.disabled = true
      await mutateCloud('/watches/run', {
        method: 'POST',
        body: { id: el.dataset.id },
        summary: 'Revisar vigilancia ahora',
        successMsg: 'Revisión ejecutada.',
      })
      el.disabled = false
      break
    case 'watch-del': {
      const ok = await confirmAction({ title: '¿Eliminar esta vigilancia?', text: 'Se eliminarán la regla y sus resultados guardados.', confirmText: 'Eliminar', cancelText: 'Cancelar', tone: 'danger' })
      if (!ok) break
      await mutateCloud(`/watches?id=${encodeURIComponent(el.dataset.id)}`, { method: 'DELETE', summary: 'Eliminar vigilancia', successMsg: 'Vigilancia eliminada.' })
      break
    }
    case 'source-del':
      await mutateCloud(`/sources?id=${encodeURIComponent(el.dataset.id)}`, { method: 'DELETE', summary: 'Eliminar fuente', successMsg: 'Fuente eliminada.' })
      break
    case 'export-all': {
      let payload
      if (hasActiveOwnerSession()) {
        try {
          payload = await apiRequest('/export')
        } catch (err) {
          announce(err.message || 'No se pudo exportar desde el servidor.')
          break
        }
      } else {
        payload = {
          format: 'organizador-marco-v1-local',
          exported_at: new Date().toISOString(),
          projects,
          note: 'Exportación solo local; inicia sesión de propietario para incluir datos de Supabase.',
        }
      }
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `zafiro-respaldo-${todayLocal}.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1500)
      announce(hasActiveOwnerSession() ? 'Copia completa descargada desde Supabase.' : 'Copia local de proyectos descargada.')
      break
    }
  }
})

document.addEventListener('submit', async event => {
  const form = event.target
  const tz = orchState.profile.timezone || DEFAULT_TIMEZONE
  if (form.id === 'orch-login-form') {
    event.preventDefault()
    const fd = new FormData(form)
    const btn = form.querySelector('button[type="submit"]')
    if (btn) btn.disabled = true
    try {
      const file=fd.get('keyfile')
      if(file?.size>512)throw Error('Selecciona el archivo Mi-Zafiro.key.')
      const secret=file?.size?(await file.text()).trim():String(fd.get('secret')||'').trim()
      if(!secret || (file?.size && !/^zow_[a-f0-9]{64}$/.test(secret)))throw Error('Selecciona tu archivo de acceso privado.')
      await loginOwnerSession(secret,'web-panel')
      form.reset()
      closeDialog()
      if(!await refreshCloud(true))announce('Vuelve a intentar la conexión desde Configuración.')
    } catch (err) {
      errorInDialog(err.message)
    } finally {
      if (btn) btn.disabled = false
    }
  } else if (form.id === 'orch-settings-form') {
    event.preventDefault()
    const fd = new FormData(form)
    await mutateCloud('/settings', {
      method: 'PATCH',
      body: {
        full_name: String(fd.get('full_name') || '').trim(),
        timezone: String(fd.get('timezone') || DEFAULT_TIMEZONE).trim(),
        work_start: String(fd.get('work_start') || '08:00'),
        work_end: String(fd.get('work_end') || '18:00'),
        autonomy_mode: String(fd.get('autonomy_mode') || 'asistido'),
      },
      summary: 'Guardar configuración',
      successMsg: 'Configuración confirmada en Supabase.',
    })
  } else if (form.id === 'orch-event-form') {
    event.preventDefault()
    const fd = new FormData(form)
    const startIso = localInputToIso(String(fd.get('start')), tz)
    const endIso = localInputToIso(String(fd.get('end')), tz)
    closeDialog()
    await mutateCloud('/calendar/events', {
      method: 'POST',
      body: {
        title: String(fd.get('title')),
        description: String(fd.get('description') || ''),
        start_at: startIso,
        end_at: endIso,
        status: 'confirmed',
      },
      summary: `Crear bloque ${fd.get('title')}`,
      successMsg: 'Bloque guardado en Supabase.',
    })
  } else if (form.id === 'orch-rem-form') {
    event.preventDefault()
    const fd = new FormData(form)
    const remindIso = localInputToIso(String(fd.get('remind_at')), tz)
    closeDialog()
    await mutateCloud('/reminders', {
      method: 'POST',
      body: { title: String(fd.get('title')), remind_at: remindIso },
      summary: `Recordatorio ${fd.get('title')}`,
      successMsg: 'Recordatorio guardado en Supabase.',
    })
  } else if (form.id === 'orch-mem-form') {
    event.preventDefault()
    const fd = new FormData(form)
    closeDialog()
    await mutateCloud('/memories', {
      method: 'POST',
      body: {
        title: String(fd.get('title')),
        category: String(fd.get('category')),
        privacy_level: String(fd.get('privacy')),
        content: String(fd.get('content')),
      },
      summary: `Guardar memoria ${fd.get('title')}`,
      successMsg: 'Recuerdo guardado en Supabase.',
    })
  } else if (form.id === 'orch-dec-form') {
    event.preventDefault()
    const fd = new FormData(form)
    closeDialog()
    await mutateCloud('/decisions', {
      method: 'POST',
      body: {
        title: String(fd.get('title')),
        decision: String(fd.get('decision')),
        justification: String(fd.get('justification') || ''),
      },
      summary: `Registrar decisión ${fd.get('title')}`,
      successMsg: 'Decisión registrada en Supabase.',
    })
  } else if (form.id === 'orch-auto-form') {
    event.preventDefault()
    const fd = new FormData(form)
    closeDialog()
    await mutateCloud('/automations', {
      method: 'POST',
      body: {
        name: String(fd.get('name')),
        trigger_event: String(fd.get('when')),
        then: String(fd.get('then')),
      },
      summary: `Crear automatización ${fd.get('name')}`,
      successMsg: 'Automatización guardada en Supabase.',
    })
  } else if (form.id === 'orch-progress-form') {
    event.preventDefault()
    const fd = new FormData(form)
    closeDialog()
    await mutateCloud('/projects/progress', {
      method: 'POST',
      body: {
        project_id: String(fd.get('project_id') || ''),
        summary: String(fd.get('summary') || ''),
        evidence_status: String(fd.get('evidence_status') || 'confirmed'),
      },
      summary: 'Registrar avance',
      successMsg: 'Avance guardado en la bitácora diaria.',
    })
  } else if (form.id === 'orch-watch-form') {
    event.preventDefault()
    const fd = new FormData(form)
    const kws = String(fd.get('keywords') || '').split(',').map(s => s.trim()).filter(Boolean)
    await mutateCloud('/watches', {
      method: 'POST',
      body: {
        url: String(fd.get('url') || ''),
        alias: String(fd.get('alias') || '') || undefined,
        filters: kws.length ? { keywords: kws } : {},
        include_current: fd.get('include_current') === '1',
        frequency_minutes: Number(fd.get('frequency_minutes') || 360),
        destination: String(fd.get('destination') || 'panel'),
      },
      summary: 'Crear vigilancia web',
      successMsg: 'Vigilancia creada (esperando primera lectura).',
    })
  } else if (form.id === 'orch-proactive-form') {
    event.preventDefault()
    const fd = new FormData(form)
    await mutateCloud('/notifications/proactive-prefs', {
      method: 'POST',
      body: {
        morning_briefing: { enabled: fd.has('morning_briefing_enabled'), time: String(fd.get('morning_briefing_time') || '07:30') },
        meeting_reminders: { enabled: fd.has('meeting_reminders_enabled'), minutes_before: Number(fd.get('meeting_reminders_minutes_before') || 15) },
        overdue_tasks: { enabled: fd.has('overdue_tasks_enabled'), time: String(fd.get('overdue_tasks_time') || '09:00') },
        new_repos: { enabled: fd.has('new_repos_enabled') },
        inactive_projects: { enabled: fd.has('inactive_projects_enabled'), days: Number(fd.get('inactive_projects_days') || 14), time: String(fd.get('inactive_projects_time') || '10:00') },
        evening_summary: { enabled: fd.has('evening_summary_enabled'), time: String(fd.get('evening_summary_time') || '21:00') },
        weekly_summary: { enabled: fd.has('weekly_summary_enabled'), day: String(fd.get('weekly_summary_day') || 'sunday'), time: String(fd.get('weekly_summary_time') || '19:00') },
        monthly_summary: { enabled: fd.has('monthly_summary_enabled'), day: Number(fd.get('monthly_summary_day') || 1), time: String(fd.get('monthly_summary_time') || '09:00') },
      },
      summary: 'Guardar preferencias proactivas',
      successMsg: 'Avisos proactivos guardados en Supabase.',
    })
  }
})

// Drag-and-drop rescheduling in Agenda view (persisted to orchestrator-api!)
let draggedEventId = null
document.addEventListener('dragstart', event => {
  const chip = event.target.closest('[data-drag-event]')
  if (chip) draggedEventId = chip.dataset.dragEvent
})
document.addEventListener('dragover', event => {
  const row = event.target.closest('[data-drop-hour]')
  if (row && draggedEventId) {
    event.preventDefault()
    row.classList.add('drag-over')
  }
})
document.addEventListener('dragleave', event => {
  const row = event.target.closest('[data-drop-hour]')
  if (row) row.classList.remove('drag-over')
})
document.addEventListener('drop', async event => {
  const row = event.target.closest('[data-drop-hour]')
  if (!row || !draggedEventId) return
  event.preventDefault()
  row.classList.remove('drag-over')
  const ev = orchState.calendar_events.find(x => x.id === draggedEventId)
  draggedEventId = null
  if (!ev || !orchState.loaded_from_cloud) return
  const tz = orchState.profile.timezone || DEFAULT_TIMEZONE
  const b = getEventBounds(ev)
  const newHour = row.dataset.dropHour.slice(0, 2)
  const durationMs = Math.max(30 * 60000, Date.parse(b.end) - Date.parse(b.start))
  const datePart = localDateString(b.start, tz)
  const newStartIso = localInputToIso(`${datePart}T${newHour}:00`, tz)
  const newEndIso = new Date(Date.parse(newStartIso) + durationMs).toISOString()
  await mutateCloud('/calendar/events', {
    method: 'PATCH',
    body: { id: ev.id, start_at: newStartIso, end_at: newEndIso, status: ev.status },
    summary: `Reprogramar ${ev.title}`,
    successMsg: `Bloque «${ev.title}» reprogramado a las ${newHour}:00 (${tz}).`,
  })
})

window.addEventListener('online', () => {
  if (hasActiveOwnerSession() && currentPendingOps().length) retryPendingOps()
})

wirePersonal({context:currentContext,render,compact,closeDialog,mutateCloud,announce,errorInDialog,switchSection,refreshCloud})
function checkSession(){
 if (!orchState.loaded_from_cloud) return
 if (!hasActiveOwnerSession()){
   if(dialog.open) closeDialog()
   orchState=loadOrchestratorState()
   render()
   announce('Tu sesión ha terminado.')
   return
 }
 if(!document.hidden&&!dialog.open&&!document.activeElement?.matches('input,textarea,select')&&Date.now()-Date.parse(orchState.last_cloud_sync_at)>60000) refreshCloud()
}
document.addEventListener('visibilitychange',checkSession)
setInterval(()=>{if(orchState.loaded_from_cloud&&!hasActiveOwnerSession())checkSession()},15000)
