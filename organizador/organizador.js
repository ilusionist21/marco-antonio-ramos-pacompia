import { owner, states, storageKey, pending, cover, repoName, listPublic, readBackup, mergeRepos, serialize } from './datos.js'

import { chatgptUrl, linkStatus, pair, disconnect, scheduleCatalog } from './conexion.js'
import {
  loadOrchestratorState,
  saveOrchestratorState,
  fetchCloudOverview,
  computeProjectProgress,
  buildDailyRecommendation,
} from './orchestrator-store.js'
import {
  renderDashboardView,
  renderAgendaView,
  renderAICenterView,
  renderMemoryView,
  renderNotificationsView,
  renderAutomationsView,
  renderSettingsView,
} from './control-views.js'

const $ = selector => document.querySelector(selector)
const $$ = selector => document.querySelectorAll(selector)
const dialog = $('#dialog')
const search = $('#search')
const orchSections = {
  dashboard: ['Inicio', 'panels-top-left', 'Resumen general de tu asistente, agenda y siete inteligencias artificiales.'],
  agenda: ['Agenda', 'clock-3', 'Calendario inteligente, bloques de trabajo y detección de conflictos.'],
  'ai-center': ['Centro de IA', 'layers-3', 'Estado de los 7 roles lógicos, proveedores gratuitos y sincronización MCP.'],
  memory: ['Memoria central', 'book-marked', 'Contexto compartido, decisiones técnicas y resúmenes entre plataformas.'],
  notifications: ['Notificaciones', 'info', 'Novedades de GitHub, recordatorios, conflictos y alertas de cuota.'],
  automations: ['Automatizaciones', 'circle-play', 'Reglas automáticas CUANDO/ENTONCES y trabajos programados en la nube.'],
  settings: ['Configuración', 'settings-2', 'Perfil, zona horaria, modo de autonomía, integraciones y respaldo.'],
}
const views = {
  all: ['Proyectos', 'layout-grid'],
  stars: ['Favoritos', 'star'],
  tasks: ['Tareas', 'square-check-big'],
  notes: ['Notas', 'notebook-text']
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
let agendaMode = 'daily'
let view = 'all'
let mode = 'grid'
let selected = null
let snapshot = null
let toastTimer
let restore = null
let editing = null
let busy = false
const mobile = matchMedia('(max-width: 850px)')
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const icon = name => `<svg class="i" aria-hidden="true"><use href="recursos/iconos.svg#${name}"/></svg>`
const button = (action, image, label, extra = '') => `<button class="icon" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${icon(image)}</button>`
const option = (value, text, active) => `<option value="${esc(value)}" ${active === value ? 'selected' : ''}>${esc(text)}</option>`
const stateOptions = current => Object.entries(states).map(([key, text]) => option(key, text, current)).join('')
const projectLink = p => `https://github.com/${owner}/${p.name}`
const external = 'target="_blank" rel="noopener noreferrer"'
const langClass = { Python: 'python', HTML: 'html', JavaScript: 'javascript', CSS: 'css', TypeScript: 'typescript' }
const isCollection = () => view === 'tasks' || view === 'notes'
const findProject = id => projects.find(p => p.id === Number(id))
const sortByName = (a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' })

function announce(message) {
  const toast = $('#toast')
  clearTimeout(toastTimer)
  toast.textContent = message
  toast.hidden = false
  toastTimer = setTimeout(() => { toast.hidden = true }, 3800)
}
function warn(message) {
  $('#warning').textContent = message
  $('#warning').hidden = !message
  document.body.classList.toggle('unsaved', !!message)
  if (message) $('.storage').innerHTML = icon('info') + 'Sin guardar'
  updateStatus()
}
function save() {
  try {
    const value = serialize(projects)
    localStorage.setItem(storageKey, value)
    snapshot = value
    warn('')
    scheduleCatalog()
  } catch {
    warn('No se pudieron guardar los cambios en el navegador. Descarga una copia en «Datos y copias» antes de salir.')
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
  const onlineAI = orchState.providers.filter(p => p.enabled && p.status === 'connected').length
  const orchCounts = {
    notifications: unread || '',
    'ai-center': `${onlineAI}/${orchState.providers.length}`,
  }
  $('#orch-nav').innerHTML = Object.entries(orchSections).map(([key, [title, image]]) =>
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
  $('#statuses').innerHTML = Object.entries(states).map(([key, text]) =>
    `<button class="nav ${key}" data-action="status" data-state="${key}" aria-pressed="${section === 'projects' && $('#state').value === key}">
    <i class="dot"></i>${text}<span>${projects.filter(p => p.state === key).length}</span></button>`).join('')
}
function stateSelect(p) {
  return `<label class="badge ${p.state}"><i class="dot"></i>${states[p.state]}${icon('chevron-down')}
    <select aria-label="Estado de ${p.name}" data-status="${p.id}">${stateOptions(p.state)}</select></label>`
}
function favorite(p) {
  return button('star', 'star', (p.star ? 'Quitar de favoritos' : 'Añadir a favoritos') + ' · ' + p.name, `aria-pressed="${p.star}"`)
}
function metadata(p) {
  const lang = p.language ? `<span class="language ${langClass[p.language] || ''}"><i class="dot"></i>${esc(p.language)}</span>`
    : (p.fork ? `<span>${icon('git-fork')} Fork</span>` : `<span>${icon('folder-git-2')} GitHub</span>`)
  const date = p.pushed_at ? new Date(p.pushed_at).toLocaleDateString('es-PE', { dateStyle: 'long' }) : ''
  return `<div class="metadata">${lang}<span class="middot">·</span><span title="Último envío a GitHub${date ? ' el ' + date : ''}">${age(p.pushed_at)}</span></div>`
}
function card(p) {
  const total = p.tasks.length
  const prog = computeProjectProgress(p)
  const progHtml = `<div class="progress-wrap" title="Avance basado en tareas verificables">
    <div class="progress-track"><div class="progress-fill" style="width:${prog.pct ?? 0}%"></div></div>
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
      <header class="kanban-head"><i class="dot ${key}"></i>${esc(label)}<span>${col.length}</span></header>
      ${col.map(card).join('') || '<p class="muted">Sin proyectos</p>'}
    </section>`
  }).join('')}</div>`
}
function render() {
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
    document.title = secTitle + ' · Zafiro Orchestrator'
    const ctx = { projects, state: orchState, agendaMode, esc, icon, age }
    const viewsMap = {
      dashboard: renderDashboardView,
      agenda: renderAgendaView,
      'ai-center': renderAICenterView,
      memory: renderMemoryView,
      notifications: renderNotificationsView,
      automations: renderAutomationsView,
      settings: renderSettingsView,
    }
    $('#orch-panel').innerHTML = (viewsMap[section] || renderDashboardView)(ctx)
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
  document.title = views[view][0] + ' · Zafiro Orchestrator'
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
  else alert(message)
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
  showDialog(`<div data-id="${p.id}">
    <div class="cover"><img alt="" src="recursos/paisaje-${cover(p)}.webp">${favorite(p)}${button('close', 'x', 'Cerrar')}</div>
    <div class="body">
      <h2 id="dialog-title">${p.name}</h2>
      ${summaryEditor(p)}
      <div class="detail-meta">${stateSelect(p)}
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
    area.innerHTML = `<p>Selecciona el archivo de vinculación del propietario. Al vincular este navegador, sus fichas pasarán al catálogo de IA.</p>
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
  compact('Acceso de IA', `<p>ChatGPT y Codex pueden consultar tus proyectos mediante una clave de lectura, incluso con la PC apagada.</p>
    <p>El catálogo incluye nombre, descripción, estado, lenguaje, visibilidad, enlace y última actividad. Las tareas, las notas y los favoritos se quedan en el navegador.</p>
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
      save()
      closeDialog()
      switchView('all')
      announce(`Lista importada. Proyectos añadidos: ${added}.`)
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
    save()
    render()
    announce(`GitHub actualizado. Repositorios públicos: ${incoming.length}.`)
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
function refreshProject(p, focus) {
  save()
  render()
  if (p === selected) details(p, focus)
}
function editItem(p, row, remove) {
  const { kind, index } = row.dataset
  const list = p[kind]
  if (remove) {
    if (!confirm(kind === 'tasks' ? '¿Eliminar esta tarea?' : '¿Eliminar esta nota?')) return
    list.splice(index, 1)
    if (editing?.kind === kind) editing = null
    refreshProject(p)
  } else {
    editing = { kind, index: Number(index) }
    details(p, kind)
  }
}


document.addEventListener('click', event => {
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
    case 'star':
      p.star = !p.star
      refreshProject(p)
      break
    case 'open': details(p); break
    case 'describe':
      el.hidden = true
      $('#describe').hidden = false
      $('#describe textarea').focus()
      break
    case 'cancel-description': $('.about').outerHTML = summaryEditor(p); break
    case 'tasks': case 'notes': details(p, action); break
    case 'close': closeDialog(); break
    case 'edit': case 'delete': editItem(p, el.closest('.entry'), action === 'delete'); break
    case 'cancel-edit': {
      const kind = editing.kind
      editing = null
      details(p, kind)
      break
    }
    case 'remove':
      if (confirm(`¿Quitar ${p.name} y eliminar sus tareas y notas locales? El repositorio seguirá en GitHub. Si es público, volverá a aparecer al sincronizar.`)) {
        projects = projects.filter(item => item !== p)
        closeDialog()
        resetFilters()
        save()
        render()
      }
      break
    case 'add': addDialog(); break
    case 'mcp': menu(false); mcpDialog(); break
    case 'publish':
      if (!linkStatus().conflict || confirm('¿Reemplazar el catálogo de IA con las fichas de este navegador?')) scheduleCatalog(true)
      break
    case 'disconnect':
      if (confirm('¿Detener los envíos desde este navegador? Las IA conservarán acceso al último catálogo enviado.')) disconnect()
      break
    case 'backup': menu(false); backups(); break
    case 'download': download(); break
    case 'import': $('#file').click(); break
    case 'restore':
      projects = restore
      save()
      closeDialog()
      switchView('all')
      announce('Copia restaurada.')
      break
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
      save()
      render()
    }
  } else if (el.hasAttribute('data-check')) {
    const p = findProject(el.closest('[data-id]').dataset.id)
    p.tasks[el.dataset.check].done = el.checked
    refreshProject(p)
  } else if (el.matches('#filter-fields select, #sort')) render()
})
dialog.addEventListener('submit', event => {
  event.preventDefault()
  const form = event.target
  if (form.id === 'describe') {
    selected.description = form.elements.description.value.trim()
    $('.about').outerHTML = summaryEditor(selected)
    save()
    render()
    return
  }
  if (form.id === 'manual') {
    try {
      const name = repoName($('#repo').value)
      if (projects.some(p => fold(p.name) === fold(name))) throw Error('Ya tienes este repositorio en el organizador.')
      projects = mergeRepos(projects, [{
        id: -Date.now(), full_name: owner + '/' + name, private: $('#private').checked
      }])
      save()
      closeDialog()
      switchView('all')
      details(projects.at(-1))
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
  if (editing?.kind === kind) {
    selected[kind][editing.index].text = text
    editing = null
  } else selected[kind].push({ text, done: false })
  field.value = ''
  refreshProject(selected, kind)
})
dialog.addEventListener('cancel', event => { event.preventDefault(); closeDialog() })
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return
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
  if (event.key === '/' && !event.target.closest('input, textarea, select') && !event.ctrlKey && !event.metaKey) {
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
  if (savedSection && (savedSection === 'projects' || Object.hasOwn(orchSections, savedSection))) {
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
      save()
    } catch { announce('Pulsa «Sincronizar» para cargar tus repositorios públicos.') }
  }
  render()
  updateStatus()
  scheduleCatalog()
  fetchCloudOverview().then(cloud => {
    if (!cloud) return
    if (Array.isArray(cloud.ai_providers) && cloud.ai_providers.length) {
      orchState.providers = cloud.ai_providers.map(p => ({
        slug: p.slug,
        name: p.name,
        model: p.model,
        status: p.connection_status,
        enabled: p.enabled,
        calls_today: p.calls_today,
        daily_limit: p.daily_call_limit,
        latency_ms: p.avg_latency_ms,
        last_error: p.last_error || '',
        privacy: p.allowed_privacy_levels || ['public', 'personal'],
        mcp: p.supports_mcp,
        memory: p.supports_persistent_memory,
      }))
    }
    if (Array.isArray(cloud.ai_agents) && cloud.ai_agents.length) {
      orchState.agents = cloud.ai_agents.map(a => {
        const prov = cloud.ai_providers?.find(p => p.id === a.provider_id)
        return {
          slot: a.slot_number,
          code: a.code,
          name: a.name,
          role: a.responsibility,
          provider: prov?.slug || 'gemini',
          enabled: a.enabled,
          sync_status: 'available_for_query',
          requests: 0,
          pending_events: 0,
          last_context: null,
        }
      })
    }
    if (Array.isArray(cloud.notifications) && cloud.notifications.length) {
      orchState.notifications = cloud.notifications.map(n => ({
        id: n.id,
        category: n.category,
        priority: n.priority,
        title: n.title,
        body: n.body,
        read: Boolean(n.read_at),
        created_at: n.created_at,
      }))
    }
    saveOrchestratorState(orchState)
    render()
  })
}
start()

// ===== ZAFIRO ORCHESTRATOR INTERACTIONS =====
function saveOrch() {
  saveOrchestratorState(orchState)
  render()
}

document.addEventListener('click', event => {
  const el = event.target.closest('[data-orch]')
  if (!el) return
  const act = el.dataset.orch
  switch (act) {
    case 'go':
      switchSection(el.dataset.target)
      break
    case 'agenda-mode':
      agendaMode = el.dataset.mode || 'daily'
      render()
      break
    case 'plan-auto': {
      const today = new Date().toISOString().slice(0, 10)
      const rec = buildDailyRecommendation(projects, orchState)
      if (!rec.openTasks.length) {
        announce('No hay tareas abiertas para programar.')
        break
      }
      const nextTask = rec.openTasks[0]
      orchState.calendar_events.push({
        id: 'ev-' + Date.now(),
        title: `Bloque IA: ${nextTask.text.slice(0, 60)}`,
        project: nextTask.project,
        start: `${today}T15:00`,
        end: `${today}T16:00`,
        source: 'ia-planificadora',
        status: orchState.profile.autonomy_mode === 'autonomo' ? 'confirmed' : 'proposed',
      })
      saveOrch()
      announce('Propuesta de bloque generada por IA Planificadora.')
      break
    }
    case 'new-event':
      compact('Nuevo bloque en agenda', `<form id="orch-event-form" class="settings-form">
        <label>Título<input name="title" required placeholder="Ej. Revisar avances Zafiro"></label>
        <label>Proyecto<input name="project" value="General"></label>
        <div class="split">
          <label>Inicio<input name="start" type="datetime-local" required value="${new Date().toISOString().slice(0, 10)}T16:00"></label>
          <label>Fin<input name="end" type="datetime-local" required value="${new Date().toISOString().slice(0, 10)}T17:00"></label>
        </div>
        <button class="btn primary" type="submit">${icon('plus')}Añadir bloque</button>
      </form>`)
      break
    case 'del-event':
      orchState.calendar_events = orchState.calendar_events.filter(e => e.id !== el.dataset.id)
      saveOrch()
      break
    case 'new-reminder':
      compact('Nuevo recordatorio', `<form id="orch-rem-form" class="settings-form">
        <label>Recordatorio<input name="title" required placeholder="Ej. Revisar despliegue el viernes"></label>
        <label>Fecha y hora<input name="remind_at" type="datetime-local" required value="${new Date().toISOString().slice(0, 10)}T18:00"></label>
        <button class="btn primary" type="submit">${icon('plus')}Guardar recordatorio</button>
      </form>`)
      break
    case 'toggle-agent': {
      const a = orchState.agents.find(x => x.slot === Number(el.dataset.slot))
      if (a) { a.enabled = !a.enabled; saveOrch() }
      break
    }
    case 'sync-agent': {
      const a = orchState.agents.find(x => x.slot === Number(el.dataset.slot))
      if (a) {
        a.sync_status = 'context_retrieved'
        a.last_context = new Date().toISOString()
        a.pending_events = 0
        saveOrch()
        announce(`Contexto actualizado para ${a.name}.`)
      }
      break
    }
    case 'test-agent': {
      const a = orchState.agents.find(x => x.slot === Number(el.dataset.slot))
      const prov = orchState.providers.find(p => p.slug === a?.provider)
      announce(prov?.enabled ? `${a.name}: proveedor ${prov.name} listo.` : `${a?.name}: proveedor sin conexión activa (modo determinista activo).`)
      break
    }
    case 'toggle-provider': {
      const p = orchState.providers.find(x => x.slug === el.dataset.slug)
      if (p) {
        p.enabled = !p.enabled
        p.status = p.enabled ? 'connected' : 'disabled'
        saveOrch()
      }
      break
    }
    case 'new-memory':
      compact('Guardar en memoria central', `<form id="orch-mem-form" class="settings-form">
        <label>Título<input name="title" required placeholder="Ej. Preferencia de arquitectura"></label>
        <label>Categoría<select name="category"><option value="personal">Personal</option><option value="project">Proyecto</option><option value="preference">Preferencia</option><option value="technical">Técnica</option></select></label>
        <label>Privacidad<select name="privacy"><option value="personal">Personal</option><option value="public">Público</option><option value="private">Privado</option><option value="confidential">Confidencial</option></select></label>
        <label>Contenido<textarea name="content" rows="3" required></textarea></label>
        <button class="btn primary" type="submit">${icon('save')}Guardar recuerdo</button>
      </form>`)
      break
    case 'del-memory':
      orchState.memories = orchState.memories.filter(m => m.id !== el.dataset.id)
      saveOrch()
      break
    case 'new-decision':
      compact('Registrar decisión técnica', `<form id="orch-dec-form" class="settings-form">
        <label>Título<input name="title" required placeholder="Ej. Usar Supabase Edge Functions"></label>
        <label>Proyecto<input name="project" value="General"></label>
        <label>Decisión<textarea name="decision" rows="2" required></textarea></label>
        <label>Justificación<textarea name="justification" rows="2"></textarea></label>
        <button class="btn primary" type="submit">${icon('save')}Registrar decisión</button>
      </form>`)
      break
    case 'read-notif': {
      const n = orchState.notifications.find(x => x.id === el.dataset.id)
      if (n) { n.read = true; saveOrch() }
      break
    }
    case 'mark-all-read':
      orchState.notifications.forEach(n => { n.read = true })
      saveOrch()
      break
    case 'new-automation':
      compact('Nueva automatización', `<form id="orch-auto-form" class="settings-form">
        <label>Nombre<input name="name" required placeholder="Ej. Alerta de entrega"></label>
        <label>CUANDO<select name="when"><option value="project.created">Se cree un proyecto en GitHub</option><option value="task.due_soon">Una tarea esté próxima a vencer</option><option value="project.inactive_14d">Un proyecto lleve 14 días inactivo</option></select></label>
        <label>ENTONCES<input name="then" required placeholder="Ej. Proponer bloque en agenda y notificar"></label>
        <button class="btn primary" type="submit">${icon('plus')}Crear regla</button>
      </form>`)
      break
    case 'toggle-auto': {
      const a = orchState.automations.find(x => x.id === el.dataset.id)
      if (a) { a.enabled = !a.enabled; saveOrch() }
      break
    }
    case 'export-all': {
      const payload = {
        format: 'zafiro-orchestrator-backup-v1',
        exported_at: new Date().toISOString(),
        projects,
        orchestrator: orchState,
      }
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `zafiro-orchestrator-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1500)
      announce('Copia completa de Zafiro descargada.')
      break
    }
  }
})

document.addEventListener('submit', event => {
  const form = event.target
  if (form.id === 'orch-settings-form') {
    event.preventDefault()
    const fd = new FormData(form)
    orchState.profile.full_name = String(fd.get('full_name') || orchState.profile.full_name)
    orchState.profile.timezone = String(fd.get('timezone') || 'America/Lima')
    orchState.profile.work_start = String(fd.get('work_start') || '08:00')
    orchState.profile.work_end = String(fd.get('work_end') || '18:00')
    orchState.profile.autonomy_mode = String(fd.get('autonomy_mode') || 'asistido')
    saveOrch()
    announce('Configuración guardada.')
  } else if (form.id === 'orch-event-form') {
    event.preventDefault()
    const fd = new FormData(form)
    orchState.calendar_events.push({
      id: 'ev-' + Date.now(),
      title: String(fd.get('title')),
      project: String(fd.get('project') || 'General'),
      start: String(fd.get('start')),
      end: String(fd.get('end')),
      source: 'internal',
      status: 'confirmed',
    })
    closeDialog()
    saveOrch()
  } else if (form.id === 'orch-rem-form') {
    event.preventDefault()
    const fd = new FormData(form)
    orchState.reminders.push({
      id: 'rem-' + Date.now(),
      title: String(fd.get('title')),
      remind_at: String(fd.get('remind_at')),
      status: 'pending',
    })
    closeDialog()
    saveOrch()
  } else if (form.id === 'orch-mem-form') {
    event.preventDefault()
    const fd = new FormData(form)
    orchState.memories.unshift({
      id: 'mem-' + Date.now(),
      title: String(fd.get('title')),
      category: String(fd.get('category')),
      privacy: String(fd.get('privacy')),
      content: String(fd.get('content')),
      agent: 'usuario',
      updated_at: new Date().toISOString(),
    })
    closeDialog()
    saveOrch()
  } else if (form.id === 'orch-dec-form') {
    event.preventDefault()
    const fd = new FormData(form)
    orchState.decisions.unshift({
      id: 'dec-' + Date.now(),
      title: String(fd.get('title')),
      project: String(fd.get('project') || 'General'),
      decision: String(fd.get('decision')),
      justification: String(fd.get('justification') || ''),
      status: 'active',
      agent: 'usuario',
      decided_at: new Date().toISOString(),
    })
    closeDialog()
    saveOrch()
  } else if (form.id === 'orch-auto-form') {
    event.preventDefault()
    const fd = new FormData(form)
    orchState.automations.push({
      id: 'aut-' + Date.now(),
      name: String(fd.get('name')),
      when: String(fd.get('when')),
      then: String(fd.get('then')),
      enabled: true,
      runs: 0,
    })
    closeDialog()
    saveOrch()
  }
})

// Drag-and-drop rescheduling in Agenda view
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
document.addEventListener('drop', event => {
  const row = event.target.closest('[data-drop-hour]')
  if (!row || !draggedEventId) return
  event.preventDefault()
  row.classList.remove('drag-over')
  const ev = orchState.calendar_events.find(x => x.id === draggedEventId)
  draggedEventId = null
  if (!ev) return
  const newHour = row.dataset.dropHour.slice(0, 2)
  const durationMs = Math.max(30 * 60000, Date.parse(ev.end) - Date.parse(ev.start))
  const datePart = ev.start.slice(0, 10)
  const newStart = `${datePart}T${newHour}:00`
  const newEndDate = new Date(Date.parse(newStart) + durationMs)
  const hh = String(newEndDate.getHours()).padStart(2, '0')
  const mm = String(newEndDate.getMinutes()).padStart(2, '0')
  ev.start = newStart
  ev.end = `${datePart}T${hh}:${mm}`
  saveOrch()
  announce(`Bloque «${ev.title}» reprogramado a las ${newHour}:00.`)
})
