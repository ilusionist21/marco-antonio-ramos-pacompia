// Same-origin SweetAlert2 helper for OAuth consent pages (zero CDN, CSP-safe).
const SWAL_URL = './recursos/sweetalert2.esm.min.js?v=11.22.5'
let swalPromise = null

export function preloadOAuthAlerts() {
  if (!swalPromise) {
    swalPromise = import(SWAL_URL).then(m => m?.default || m).catch(() => null)
  }
  return swalPromise
}

function reducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

function showFallback(tone, title, text, waitMs = 0) {
  return new Promise(resolve => {
    let host = document.getElementById('z-alert-host')
    if (!host) {
      host = document.createElement('div')
      host.id = 'z-alert-host'
      document.body.append(host)
    }
    host.replaceChildren()
    const card = document.createElement('div')
    card.className = 'z-fallback-card'
    card.dataset.tone = tone
    card.setAttribute('role', tone === 'error' ? 'alert' : 'status')
    card.textContent = text ? `${title}. ${text}` : title
    host.append(card)
    if (waitMs > 0) {
      setTimeout(() => { card.remove(); resolve() }, waitMs)
    } else {
      setTimeout(() => card.remove(), 4500)
      resolve()
    }
  })
}

export async function showOAuthAlert({
  tone = 'info',
  title = '',
  text = '',
  timer = 0,
  confirmText = 'Entendido',
  returnFocusTo = null,
} = {}) {
  const safeTone = ['success', 'info', 'warning', 'error'].includes(tone) ? tone : 'info'
  const Swal = await preloadOAuthAlerts()
  const autoClose = Number(timer) > 0
  if (!Swal) {
    await showFallback(safeTone, String(title), String(text), autoClose ? Math.min(1300, Number(timer)) : 0)
    if (returnFocusTo && typeof returnFocusTo.focus === 'function') {
      try { returnFocusTo.focus() } catch { /* ignore */ }
    }
    return false
  }
  await Swal.fire({
    target: document.body,
    icon: safeTone,
    titleText: String(title),
    text: String(text),
    showConfirmButton: !autoClose,
    confirmButtonText: String(confirmText),
    buttonsStyling: false,
    timer: autoClose ? Number(timer) : undefined,
    allowOutsideClick: !autoClose,
    allowEscapeKey: true,
    returnFocus: !returnFocusTo,
    animation: !reducedMotion(),
    customClass: {
      container: 'z-swal-container z-swal-modal-wrap',
      popup: `z-swal-popup z-swal-modal z-tone-${safeTone}`,
      title: 'z-swal-title',
      htmlContainer: 'z-swal-text',
      actions: 'z-swal-actions',
      confirmButton: 'z-swal-btn z-btn-primary',
      icon: 'z-swal-icon',
    },
    didOpen: popup => {
      popup.setAttribute('role', safeTone === 'error' ? 'alert' : 'status')
      popup.setAttribute('aria-live', safeTone === 'error' ? 'assertive' : 'polite')
    },
    didClose: () => {
      if (returnFocusTo && typeof returnFocusTo.focus === 'function') {
        setTimeout(() => { try { returnFocusTo.focus() } catch { /* ignore */ } }, 10)
      }
    },
  })
  return true
}

export function summarizeApprovedScopes(scopes, labelMap) {
  const unique = [...new Set(scopes || [])]
  const names = unique.map(sc => {
    const raw = labelMap?.[sc]?.[0] || ''
    return raw.replace(/\s*\(.*?\)\s*/g, '').trim()
  }).filter(Boolean)
  if (names.length === 0) return 'Permisos seleccionados.'
  if (names.length <= 4) return names.join(' · ')
  return `${names.slice(0, 3).join(' · ')} y ${names.length - 3} más`
}
