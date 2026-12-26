export const owner = 'ilusionist21'
export const states = {
  active: 'Activo',
  review: 'Por revisar',
  paused: 'Suspendido',
  done: 'Completado'
}
export const projectStatusMeta = {
  active: { key: 'active', label: 'Activo', dark: '#4ADE80', light: '#116537' },
  paused: { key: 'paused', label: 'Suspendido', dark: '#60A5FA', light: '#1E50B3' },
  review: { key: 'review', label: 'Por revisar', dark: '#FBBF24', light: '#854300' },
  done: { key: 'done', label: 'Completado', dark: '#C4B5FD', light: '#6B36B0' },
  archived: { key: 'archived', label: 'Archivado', dark: '#B2BCCB', light: '#485667' },
  unknown: { key: 'unknown', label: 'Sin estado', dark: '#B4B4BE', light: '#52525B' }
}
export function projectStatus(value, isArchived = false) {
  if (isArchived === true || value === 'archived') return projectStatusMeta.archived
  if (typeof value === 'string' && Object.hasOwn(projectStatusMeta, value)) return projectStatusMeta[value]
  return projectStatusMeta.unknown
}
export const backupFormat = 'organizador-marco-v1'
export const storageKey = 'marco:organizador:proyectos:v1'
const covers = new Map([
  ['observatorio-chabely', 0], ['zword-citas', 1], ['javier-elias-mamani-gamarra', 2],
  ['marco-antonio-ramos-pacompia', 3], ['ilusionist21.github.io', 4],
  ['pages-perfil-marco', 5], ['baileys-quickstart', 6]
])

function stableHash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function cover(project) {
  const name = String(project?.name || '').trim().toLowerCase()
  if (covers.has(name)) return covers.get(name)
  if (name) return stableHash(name) % 8
  return 0
}
export function initialState(repo) {
  if (repo.archived) return 'paused'
  return Date.now() - Date.parse(repo.pushed_at) <= 30 * 86400000 ? 'active' : 'review'
}
export function pending(project) {
  return project.tasks.filter(task => !task.done).length
}
export function repoName(input) {
  const name = input.trim().replace(/^https:\/\/github\.com\//i, '').replace(/\/$/, '')
    .replace(/\.git$/i, '').replace(/^ilusionist21\//i, '')
  if (!/^[a-zA-Z0-9_.-]{1,100}$/.test(name) || /^\.+$/.test(name)) {
    throw Error('Escribe el nombre o enlace de un repositorio de @' + owner + '.')
  }
  return name
}
function assert(valid) {
  if (!valid) throw Error('Los datos no corresponden a una lista de @' + owner + ' ni a una copia válida.')
}
function validateRepo(repo) {
  assert(typeof repo.full_name === 'string' && repo.full_name.toLowerCase().startsWith(owner + '/'))
  const name = repoName(repo.full_name)
  assert(Number.isSafeInteger(repo.id) && repo.id !== 0 && typeof repo.private === 'boolean')
  assert(repo.language == null || (typeof repo.language === 'string' && repo.language.length <= 60))
  assert(repo.pushed_at == null || (typeof repo.pushed_at === 'string' && Number.isFinite(Date.parse(repo.pushed_at))))
  return {
    id: repo.id, name, language: repo.language || '', private: repo.private, fork: !!repo.fork,
    pushed_at: repo.pushed_at || null, archived: !!repo.archived,
    description: typeof repo.description === 'string' ? repo.description.trim().slice(0, 240) : ''
  }
}

// Only GitHub metadata is merged. A rename keeps the numeric ID and all local work.
export function mergeRepos(existing, incoming) {
  assert(Array.isArray(incoming))
  const next = existing.slice()
  for (const item of incoming) {
    const repo = validateRepo(item)
    let idx = next.findIndex(p => p.id === repo.id)
    if (idx === -1) idx = next.findIndex(p => p.id < 0 && p.name.toLowerCase() === repo.name.toLowerCase())
    if (idx === -1) {
      next.push({ ...repo, state: initialState(repo), star: false, tasks: [], notes: [] })
    } else {
      const description = next[idx].description || repo.description
      next[idx] = { ...next[idx], ...repo, description }
    }
  }
  return next
}

function entries(items, max) {
  assert(Array.isArray(items))
  return items.map(item => {
    assert(typeof item.text === 'string' && item.text.trim() && item.text.length <= max)
    return { text: item.text, done: item.done === true }
  })
}
export function readBackup(data) {
  assert(data.format === backupFormat && Array.isArray(data.projects))
  const ids = new Set()
  return data.projects.map(item => {
    const repo = validateRepo({ ...item, full_name: owner + '/' + item.name })
    assert(!ids.has(repo.id) && repo.name === item.name && Object.hasOwn(states, item.state))
    ids.add(repo.id)
    return {
      ...repo, state: item.state, star: item.star === true,
      tasks: entries(item.tasks, 300), notes: entries(item.notes, 10000)
    }
  })
}
export function serialize(projects) {
  return JSON.stringify({ format: backupFormat, projects })
}
export async function listPublic() {
  const repos = []
  for (let page = 1; ; page++) {
    const response = await fetch('https://api.github.com/users/' + owner + '/repos?type=owner&per_page=100&page=' + page,
      { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(14000) })
    if (!response.ok) throw Error('GitHub no respondió. Vuelve a intentar la sincronización más tarde.')
    const batch = await response.json()
    assert(Array.isArray(batch) && batch.every(repo => repo.private === false))
    repos.push(...batch)
    if (batch.length < 100) return repos
  }
}
