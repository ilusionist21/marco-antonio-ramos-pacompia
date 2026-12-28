import { preloadOAuthAlerts, showOAuthAlert, summarizeApprovedScopes } from './z-oauth-alerts.js?v=2'

const OAUTH_BASE = 'https://hmnqwxtzadmendahyvyf.supabase.co/functions/v1/zafiro-oauth'
const ACCESO_URL = 'https://hmnqwxtzadmendahyvyf.supabase.co/functions/v1/zafiro-acceso'
const SESSION_KEY = 'marco:organizador:proyectos:v1:owner-session:v1'

const SCOPE_LABELS = {
  'delegations.report': ['Informar encargos propios', 'Mínimo recomendado para informar'],
  'updates.report': ['Informar de conversaciones nuevas', 'Solo avisos y resúmenes autorizados'],
  'projects.read': ['Leer proyectos públicos (catálogo, descripciones, estado y actividad)', 'Catálogo público — opcional'],
  'projects.private.read': ['Leer proyectos privados', 'Acceso ampliado — no preseleccionado'],
  'tasks.read': ['Leer tareas', 'Acceso ampliado — no preseleccionado'],
  'tasks.write': ['Crear y completar tareas', 'Acceso ampliado — no preseleccionado'],
  'calendar.read': ['Leer agenda', 'Acceso ampliado — no preseleccionado'],
  'calendar.write': ['Crear y mover eventos', 'Acceso ampliado — no preseleccionado'],
  'memory.read': ['Leer memoria personal', 'Acceso ampliado — no preseleccionado'],
  'memory.write': ['Guardar recuerdos en memoria', 'Acceso ampliado — no preseleccionado'],
  'automations.read': ['Leer automatizaciones', 'Solo lectura — no preseleccionado'],
  'automations.manage': ['Gestionar automatizaciones (crear, pausar, reactivar y papelera)', 'Gestión y cambios — no preseleccionado'],
  'notifications.read': ['Leer notificaciones', 'Solo lectura — no preseleccionado'],
  'notifications.write': ['Gestionar notificaciones (marcar, archivar y papelera)', 'Gestión y cambios — no preseleccionado'],
}

const RECOMMENDED = new Set(['delegations.report', 'updates.report'])
const $ = id => document.getElementById(id)

function activeOwnerToken() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed?.token || !parsed?.expires_at) return null
    if (Date.parse(parsed.expires_at) <= Date.now()) return null
    return parsed.token
  } catch {
    return null
  }
}

function readOAuthParams() {
  const q = new URLSearchParams(location.search)
  return {
    client_id: q.get('client_id') || '',
    redirect_uri: q.get('redirect_uri') || '',
    response_type: q.get('response_type') || '',
    scope: q.get('scope') || '',
    state: q.get('state') || '',
    code_challenge: q.get('code_challenge') || '',
    code_challenge_method: q.get('code_challenge_method') || '',
    resource: q.get('resource') || '',
  }
}

async function authenticateOwnerIfNeeded() {
  const existing = activeOwnerToken()
  if (existing) return existing
  const pass = $('owner-pass').value
  if (!pass || pass.length < 8) {
    throw new Error('Ingresa tu contraseña de propietario de Zafiro.')
  }
  const resp = await fetch(ACCESO_URL, {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op: 'password', password: pass }),
    signal: AbortSignal.timeout(20000),
  })
  if (!resp.ok) {
    const err = new Error(resp.status === 429 ? 'Demasiados intentos. Espera 10 minutos.' : 'Contraseña incorrecta. Vuelve a intentarlo.')
    err.tone = resp.status === 429 ? 'warning' : 'error'
    err.focusPass = true
    throw err
  }
  const sess = await resp.json()
  if (!sess?.token) throw new Error('No se pudo iniciar sesión.')
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: sess.token, expires_at: sess.expires_at }))
  $('owner-pass').value = ''
  return sess.token
}

function renderScopes(requested) {
  const box = $('scopes-box')
  const note = $('scope-note')
  box.replaceChildren()
  const ordered = [...new Set(requested ?? [])].filter(s => Object.hasOwn(SCOPE_LABELS, s))
  for (const sc of ordered) {
    const [title, tag] = SCOPE_LABELS[sc]
    const label = document.createElement('label')
    label.className = 'oauth-scope-option'
    const cb = document.createElement('input')
    cb.type = 'checkbox'
    cb.name = 'scope'
    cb.value = sc
    // Least privilege by default: ONLY report scopes come pre-checked. Never pre-check private/broad scopes.
    cb.checked = RECOMMENDED.has(sc)
    const textWrap = document.createElement('span')
    const strong = document.createElement('strong')
    strong.className = 'oauth-scope-title'
    strong.textContent = title
    const meta = document.createElement('small')
    meta.className = 'oauth-scope-meta'
    meta.textContent = `${tag} · ${sc}`
    textWrap.append(strong, meta)
    label.append(cb, textWrap)
    box.append(label)
  }
  const hasAutoNotif = ordered.some(s => s.startsWith('automations.') || s.startsWith('notifications.'))
  note.textContent = hasAutoNotif
    ? 'Los permisos de lectura y gestión de automatizaciones y notificaciones van por separado y no vienen marcados por defecto. Las sesiones anteriores no se amplían automáticamente.'
    : ordered.includes('projects.read')
      ? 'Marca «Leer proyectos públicos» para consultar las descripciones y los estados que guardaste en Zafiro. El catálogo público de GitHub ya se puede explorar sin iniciar sesión.'
      : 'Esta aplicación solo podrá usar los permisos que marques. Puedes revocarlos en Conexiones.'
  note.hidden = false
}

async function init() {
  const params = readOAuthParams()
  const errBox = $('entry-error')
  const summary = $('auth-summary')

  if (!params.client_id || !params.redirect_uri || !params.code_challenge) {
    summary.textContent = 'Solicitud de autorización incompleta.'
    errBox.textContent = 'Abre este acceso desde un cliente MCP compatible usando únicamente el enlace MCP de Zafiro.'
    return
  }

  let info
  try {
    const resp = await fetch(`${OAUTH_BASE}/client-info`, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(15000),
    })
    info = await resp.json()
    if (!resp.ok || !info.ok) {
      throw new Error(info.error_description || 'No se pudo validar la aplicación solicitante.')
    }
  } catch (e) {
    summary.textContent = 'No se pudo validar la solicitud.'
    errBox.textContent = e.message || 'Error de conexión.'
    return
  }

  summary.textContent = 'Revisa qué permisos concederás antes de volver a la aplicación.'
  $('client-name').textContent = info.client_name
  $('redirect-origin').textContent = info.redirect_origin
  $('connection-label').value = String(info.client_name || 'Muse').slice(0, 36)
  renderScopes(Array.isArray(info.requested_scopes) ? info.requested_scopes : [])

  const hasSession = Boolean(activeOwnerToken())
  $('owner-pass-wrap').hidden = hasSession
  $('session-ready').hidden = !hasSession
  $('auth-details').hidden = false

  $('toggle-pass').onclick = () => {
    const el = $('owner-pass')
    el.type = el.type === 'password' ? 'text' : 'password'
    $('toggle-pass').textContent = el.type === 'password' ? 'Mostrar' : 'Ocultar'
  }

  void preloadOAuthAlerts()
  let deciding = false
  let redirected = false
  const redirectOnce = (targetUrl) => {
    if (redirected) return
    redirected = true
    location.assign(targetUrl)
  }

  const submitDecision = async (approve) => {
    if (deciding || redirected) return
    deciding = true
    const approveBtn = $('approve-btn')
    const denyBtn = $('deny-btn')
    approveBtn.disabled = true
    denyBtn.disabled = true
    errBox.textContent = ''
    try {
      if (!approve) {
        const dest = new URL(params.redirect_uri)
        if (dest.origin !== info.redirect_origin || (dest.protocol !== 'https:' && !['127.0.0.1', 'localhost', '[::1]'].includes(dest.hostname))) {
          throw new Error('Destino de retorno no permitido.')
        }
        dest.searchParams.set('error', 'access_denied')
        dest.searchParams.set('error_description', 'Autorización rechazada por el propietario.')
        if (params.state) dest.searchParams.set('state', params.state)
        dest.searchParams.set('iss', 'https://hmnqwxtzadmendahyvyf.supabase.co/functions/v1/zafiro-oauth')
        await showOAuthAlert({
          tone: 'info',
          title: 'Autorización cancelada',
          text: 'No se concedió ningún permiso. Volviendo a la aplicación…',
          timer: 1200,
        })
        redirectOnce(dest.toString())
        return
      }
      const token = await authenticateOwnerIfNeeded()
      const approved_scopes = [...document.querySelectorAll('#scopes-box input[name="scope"]:checked')].map(i => i.value)
      if (approved_scopes.length === 0) {
        const err = new Error('Selecciona al menos un permiso para autorizar la conexión.')
        err.tone = 'warning'
        throw err
      }
      const resp = await fetch(`${OAUTH_BASE}/consent`, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...params,
          approve: true,
          approved_scopes,
          connection_label: $('connection-label').value.trim(),
        }),
        signal: AbortSignal.timeout(20000),
      })
      const data = await resp.json()
      if (!resp.ok || !data.ok || !data.redirect_url) {
        throw new Error(data.error_description || 'No se pudo completar la autorización.')
      }
      const appName = String(info.client_name || 'la aplicación').slice(0, 60)
      await showOAuthAlert({
        tone: 'success',
        title: `Permisos concedidos a ${appName}`,
        text: `${summarizeApprovedScopes(approved_scopes, SCOPE_LABELS)}. Volviendo automáticamente…`,
        timer: 1450,
      })
      redirectOnce(data.redirect_url)
    } catch (e) {
      const isOffline = e?.name === 'TypeError' || e?.name === 'AbortError' || e?.name === 'TimeoutError'
      const msg = isOffline ? 'Sin conexión con Zafiro. Revisa tu red e inténtalo de nuevo.' : (e?.message || 'Error al autorizar.')
      errBox.textContent = msg
      await showOAuthAlert({
        tone: isOffline ? 'warning' : (e?.tone || 'error'),
        title: isOffline ? 'Sin conexión' : (e?.tone === 'warning' ? 'Revisa tu selección' : 'No se pudo autorizar'),
        text: msg,
        returnFocusTo: e?.focusPass ? $('owner-pass') : null,
      })
      approveBtn.disabled = false
      denyBtn.disabled = false
    } finally {
      if (!redirected) deciding = false
    }
  }

  $('entry-form').onsubmit = (e) => {
    e.preventDefault()
    void submitDecision(true)
  }
  $('deny-btn').onclick = () => void submitDecision(false)
}

void init()
