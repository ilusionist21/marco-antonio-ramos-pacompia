// Centralized SweetAlert2 wrapper (local v11.22.5, zero CDN, CSP-safe).
// Falls back safely to native confirm/alert/#toast if the module fails to load.
const SWAL_URL = './recursos/sweetalert2.esm.min.js?v=11.22.5'
const TONES = new Set(['success', 'info', 'warning', 'error'])
const ICONS = { success: 'success', info: 'info', warning: 'warning', error: 'error', danger: 'warning' }

let swalPromise = null
let modalOpen = false
let fallbackToastTimer = null

export function preloadAlerts() {
  if (!swalPromise) {
    swalPromise = import(SWAL_URL).then(mod => mod?.default || mod).catch(() => null)
  }
  return swalPromise
}

export function isAlertOpen() {
  return modalOpen
}

function reducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

function activeTarget() {
  const dlg = document.getElementById('dialog')
  return dlg && dlg.open ? dlg : document.body
}

function fallbackToast(message, tone = 'info', duration = 3400) {
  const toast = document.getElementById('toast')
  if (!toast) return
  clearTimeout(fallbackToastTimer)
  toast.textContent = String(message ?? '')
  toast.dataset.tone = TONES.has(tone) ? tone : 'info'
  toast.hidden = false
  fallbackToastTimer = setTimeout(() => { toast.hidden = true }, duration)
}

function inferTone(message) {
  const m = String(message || '').toLowerCase()
  if (/(sin conexi[oó]n|pendiente|manualmente|reintenta|caduc|expir)/.test(m)) return 'warning'
  if (/(error|no se pudo|rechaz[oó]|fall[oó]|inv[aá]lid|sin guardar|no encontrad)/.test(m)) return 'error'
  if (/(guardad|actualizad|copiad|completad|eliminad|archivad|restaurad|revocado|cerrada|exitos|quitada|vinculad|reprogramad)/.test(m)) return 'success'
  return 'info'
}

export async function notify(input, explicitTone) {
  const opts = typeof input === 'string' ? { text: input, tone: explicitTone } : (input || {})
  const text = String(opts.text ?? '').trim()
  if (!text) return
  const tone = TONES.has(opts.tone) ? opts.tone : inferTone(text)
  const duration = Number(opts.duration) > 0 ? Number(opts.duration) : tone === 'error' ? 4800 : 3400
  // Never clobber an active confirmation modal with a toast fire; fall back to #toast.
  if (modalOpen) {
    fallbackToast(text, tone, duration)
    return
  }
  const Swal = await preloadAlerts()
  if (!Swal) {
    fallbackToast(text, tone, duration)
    return
  }
  const nativeToast = document.getElementById('toast')
  if (nativeToast) nativeToast.hidden = true
  const isMobile = typeof matchMedia === 'function' && matchMedia('(max-width: 609px)').matches
  const noAnim = reducedMotion()
  const target = opts.target || activeTarget()
  void Swal.fire({
    toast: true,
    position: isMobile ? 'bottom' : 'bottom-end',
    target,
    icon: ICONS[tone] || 'info',
    text,
    showConfirmButton: false,
    showCloseButton: true,
    closeButtonAriaLabel: 'Cerrar aviso',
    timer: duration,
    timerProgressBar: false,
    returnFocus: false,
    focusConfirm: false,
    allowEscapeKey: false,
    animation: false,
    customClass: {
      container: 'z-swal-container z-swal-toast-wrap',
      popup: `z-swal-popup z-swal-toast z-tone-${tone}`,
      htmlContainer: 'z-swal-text',
      closeButton: 'z-swal-close',
      icon: 'z-swal-icon',
    },
    didOpen: toastEl => {
      toastEl.setAttribute('role', tone === 'error' ? 'alert' : 'status')
      toastEl.setAttribute('aria-live', tone === 'error' ? 'assertive' : 'polite')
      toastEl.addEventListener('pointerenter', () => Swal.stopTimer?.())
      toastEl.addEventListener('pointerleave', () => Swal.resumeTimer?.())
    },
  })
}

export async function confirmAction({
  title,
  text,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  tone = 'danger',
  focusCancel = true,
} = {}) {
  if (modalOpen) return false
  modalOpen = true
  try {
    const Swal = await preloadAlerts()
    if (!Swal) {
      return window.confirm([title, text].filter(Boolean).join('\n\n'))
    }
    const noAnim = reducedMotion()
    const target = activeTarget()
    const btnTone = tone === 'danger' ? 'z-btn-danger' : tone === 'warning' ? 'z-btn-warning' : 'z-btn-primary'
    const result = await Swal.fire({
      target,
      icon: ICONS[tone] || 'warning',
      title: String(title || '¿Confirmar acción?'),
      text: String(text || ''),
      showCancelButton: true,
      showCloseButton: true,
      confirmButtonText: String(confirmText),
      cancelButtonText: String(cancelText),
      closeButtonAriaLabel: 'Cancelar y cerrar',
      reverseButtons: true,
      focusCancel: Boolean(focusCancel),
      allowOutsideClick: true,
      allowEscapeKey: true,
      returnFocus: true,
      buttonsStyling: false,
      animation: !noAnim,
      customClass: {
        container: 'z-swal-container z-swal-modal-wrap',
        popup: `z-swal-popup z-swal-modal z-tone-${tone}`,
        title: 'z-swal-title',
        htmlContainer: 'z-swal-text',
        actions: 'z-swal-actions',
        confirmButton: `btn z-swal-btn ${btnTone}`,
        cancelButton: 'btn z-swal-btn z-btn-cancel',
        closeButton: 'z-swal-close',
        icon: 'z-swal-icon',
      },
    })
    return Boolean(result && result.isConfirmed)
  } finally {
    modalOpen = false
  }
}

export async function showError({ title = 'No se pudo completar', text = 'Inténtalo de nuevo más tarde.' } = {}) {
  if (modalOpen) {
    window.alert(`${title}\n\n${text}`)
    return
  }
  modalOpen = true
  try {
    const Swal = await preloadAlerts()
    if (!Swal) {
      window.alert(`${title}\n\n${text}`)
      return
    }
    await Swal.fire({
      target: activeTarget(),
      icon: 'error',
      title: String(title),
      text: String(text),
      confirmButtonText: 'Entendido',
      buttonsStyling: false,
      allowEscapeKey: true,
      allowOutsideClick: true,
      returnFocus: true,
      animation: !reducedMotion(),
      customClass: {
        container: 'z-swal-container z-swal-modal-wrap',
        popup: 'z-swal-popup z-swal-modal z-tone-error',
        title: 'z-swal-title',
        htmlContainer: 'z-swal-text',
        actions: 'z-swal-actions',
        confirmButton: 'btn z-swal-btn z-btn-primary',
        icon: 'z-swal-icon',
      },
    })
  } finally {
    modalOpen = false
  }
}

function safeGreetingName(rawName) {
  const clean = String(rawName || '').trim().split(/\s+/)[0] || ''
  if (!clean || clean.toLowerCase() === 'demo') return 'Marco'
  return clean.replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 24) || 'Marco'
}

export async function showWelcomeAlert(rawName = 'Marco') {
  const who = safeGreetingName(rawName)
  const title = `¡Bienvenido, ${who}!`
  const text = 'Tu espacio privado está listo.'
  const Swal = await preloadAlerts()
  if (!Swal) {
    fallbackToast(`${title} ${text}`, 'success', 2000)
    return false
  }
  if (modalOpen) {
    try { Swal.close() } catch { /* ignore */ }
  }
  modalOpen = true
  try {
    const noAnim = reducedMotion()
    await Swal.fire({
      target: document.body,
      icon: 'success',
      title,
      text,
      showConfirmButton: false,
      showCloseButton: false,
      timer: 1450,
      timerProgressBar: false,
      allowOutsideClick: true,
      allowEscapeKey: true,
      returnFocus: false,
      animation: !noAnim,
      customClass: {
        container: 'z-swal-container z-swal-modal-wrap',
        popup: 'z-swal-popup z-swal-modal z-swal-auth z-tone-success',
        title: 'z-swal-title',
        htmlContainer: 'z-swal-text',
        icon: 'z-swal-icon',
      },
      didOpen: popup => {
        popup.setAttribute('role', 'status')
        popup.setAttribute('aria-live', 'polite')
      },
    })
    return true
  } finally {
    modalOpen = false
  }
}

export async function showAuthAlert({
  tone = 'error',
  title = 'No se pudo iniciar sesión',
  text = 'Revisa tus datos e inténtalo de nuevo.',
  confirmText = 'Entendido',
  timer = 0,
  returnFocusTo = null,
} = {}) {
  const safeTone = TONES.has(tone) ? tone : 'error'
  const Swal = await preloadAlerts()
  if (!Swal) {
    fallbackToast(`${title}. ${text}`, safeTone, 4200)
    if (returnFocusTo && typeof returnFocusTo.focus === 'function') {
      try { returnFocusTo.focus() } catch { /* ignore */ }
    }
    return false
  }
  if (modalOpen) {
    try { Swal.close() } catch { /* ignore */ }
  }
  modalOpen = true
  try {
    const noAnim = reducedMotion()
    const autoClose = Number(timer) > 0
    await Swal.fire({
      target: document.body,
      icon: ICONS[safeTone] || 'error',
      title: String(title),
      text: String(text),
      showConfirmButton: !autoClose,
      confirmButtonText: String(confirmText),
      buttonsStyling: false,
      timer: autoClose ? Number(timer) : undefined,
      allowOutsideClick: true,
      allowEscapeKey: true,
      returnFocus: !returnFocusTo,
      animation: !noAnim,
      customClass: {
        container: 'z-swal-container z-swal-modal-wrap',
        popup: `z-swal-popup z-swal-modal z-swal-auth z-tone-${safeTone}`,
        title: 'z-swal-title',
        htmlContainer: 'z-swal-text',
        actions: 'z-swal-actions',
        confirmButton: 'btn z-swal-btn z-btn-primary',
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
  } finally {
    modalOpen = false
  }
}
