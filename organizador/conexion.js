import { storageKey } from './datos.js?v=8'

const linkKey = storageKey + ':enlace-mcp'
const endpoint = 'https://hmnqwxtzadmendahyvyf.supabase.co/functions/v1/proyectos-mcp/panel'
export const chatgptUrl = 'https://chatgpt.com/plugins/plugins_6b2f0e36379c8191a9c1b0c096dd396d'
let timer
let busy = false
let rerun = false
let error = ''

function saved() {
  try { return JSON.parse(localStorage.getItem(linkKey)) }
  catch { return null }
}

// Only these fields belong in the AI catalog. Exclude personal writing and preferences.
function records(projects) {
  return projects.map(({ id, name, language, description, state, private: restricted, archived, pushed_at }) =>
    ({ id, name, language, description, state, private: restricted, archived, pushed_at }))
}

async function checksum(items) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(items)))
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

async function request(key, data) {
  const headers = { Authorization: 'Bearer ' + key }
  if (data) headers['Content-Type'] = 'application/json'
  const response = await fetch(endpoint, {
    method: data ? 'POST' : 'GET', headers, body: data ? JSON.stringify(data) : undefined,
    credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(16000)
  })
  if (response.status === 409) throw Error('conflict')
  if ([401, 403].includes(response.status)) throw Error('auth')
  if (!response.ok) throw Error('network')
  return response.json()
}

function describeError(reason) {
  if (reason === 'auth') return 'La clave de vinculación no es válida. Importa el archivo de enlace del organizador.'
  if (reason === 'conflict') return 'El catálogo cambió en otro dispositivo. Para usar las fichas de este navegador, pulsa «Reemplazar catálogo».'
  return 'Hay cambios pendientes. Se intentará de nuevo al recuperar la conexión o abrir el organizador.'
}

function report(message = '') {
  error = message
  window.dispatchEvent(new Event('estado-mcp'))
}

export function linkStatus() {
  const link = saved()
  return {
    connected: Boolean(link), conflict: error === 'conflict', busy,
    message: error ? describeError(error) : '',
    date: link?.date ? new Date(link.date).toLocaleString('es-PE', { dateStyle:'short', timeStyle:'short' }) : '',
    count: link?.count ?? 0
  }
}

export function disconnect() {
  clearTimeout(timer)
  localStorage.removeItem(linkKey)
  report()
}

async function publish(projects, newKey, force) {
  const previous = saved()
  const key = newKey || previous?.key
  if (!key) return
  const items = records(projects)
  const digest = await checksum(items)
  if (!force && !newKey && previous.digest === digest) {
    report()
    return
  }

  busy = true
  report()
  try {
    const revision = newKey || force ? (await request(key)).revision : previous.revision
    const result = await request(key, { revision, items })
    if (!newKey && saved()?.key !== key) return
    localStorage.setItem(linkKey, JSON.stringify({
      key, revision: result.revision, digest, date: result.synced_at, count: result.total
    }))
  } catch (cause) {
    error = cause.message
    if (newKey) throw Error(describeError(error))
  } finally {
    busy = false
    report(error)
  }
}

export async function pair(key, projects) {
  if (!/^zpr_[0-9a-f]{64}$/.test(key)) throw Error('Archivo de vinculación inválido.')
  if (busy) throw Error('Espera a que finalice la actualización.')
  if (!projects.length) throw Error('Añade tus proyectos antes de vincular este navegador.')
  await publish(projects, key, true)
}

export function scheduleCatalog(force = false) {
  if (!saved()) return
  clearTimeout(timer)
  timer = setTimeout(async () => {
    if (busy) {
      rerun = true
      return
    }
    async function syncLatest() {
      const local = JSON.parse(localStorage.getItem(storageKey))
      if (local && Array.isArray(local.projects)) await publish(local.projects, null, force)
    }
    try {
      if (navigator.locks) await navigator.locks.request(linkKey, syncLatest)
      else await syncLatest()
    } catch {
      report('network')
    } finally {
      if (rerun) {
        rerun = false
        scheduleCatalog()
      }
    }
  }, force ? 0 : 350)
}

window.addEventListener('online', () => scheduleCatalog())
window.addEventListener('storage', event => {
  if (event.key === linkKey) report()
})
