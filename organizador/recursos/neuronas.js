// Zafiro · red neuronal unificada (cerebro en acceso + red ambiental en la app).
// La capa de fibras se almacena en caché y solo se redibuja al cambiar tamaño, tema o modo.
(() => {
  const gateCanvas = document.getElementById('neuronas')
  const appCanvas = document.getElementById('app-neuronas')
  const gateCtx = gateCanvas?.getContext('2d')
  const appCtx = appCanvas?.getContext('2d')
  if (!gateCtx && !appCtx) return

  const PAUSE_KEY = 'marco:organizador:proyectos:v1:neurons-paused'
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const small = matchMedia('(max-width: 850px)')
  const tau = Math.PI * 2
  const layer = document.createElement('canvas')
  const ink = layer.getContext('2d')

  let userPaused = false
  try { userPaused = localStorage.getItem(PAUSE_KEY) === '1' } catch { userPaused = false }

  const pulses = []
  const sparks = []
  const ambientCells = []
  const ambientTracks = []

  const outline = 'M60 274 C24 241 39 176 76 151 Q81 116 116 107 Q135 74 179 77 C197 51 225 55 245 56 C272 32 310 38 330 48 C380 36 417 57 428 75 Q476 74 492 119 Q532 137 536 172 Q575 209 553 246 Q554 295 507 315 C474 320 453 301 435 319 C398 341 359 317 328 342 C285 351 272 326 261 300 C238 301 218 336 185 329 C149 350 107 334 97 302 Q70 301 60 274Z'
  const rear = 'M355 341 C389 327 420 351 456 323 C480 306 532 326 514 354 Q497 400 441 396 C391 391 387 353 355 355 Z'
  const stem = 'M296 337 Q343 363 368 340 C373 373 399 398 397 432 L369 441 Q351 390 308 369Z'
  const folds = [
    'M77 192 Q90 153 130 149 C176 151 177 100 223 108 S238 74 278 76',
    'M46 222 C70 259 104 186 152 207 S197 147 246 145 Q278 146 282 113',
    'M82 276 C139 278 106 237 163 242 S249 232 271 191 Q293 162 319 174',
    'M137 135 Q118 105 164 93 M208 197 C239 184 218 214 260 225',
    'M155 327 C146 282 173 262 212 277 Q259 296 287 252',
    'M300 58 Q327 80 310 118 C300 144 375 181 313 238',
    'M344 71 C351 111 387 91 376 147 S392 190 374 245',
    'M403 61 C382 107 457 109 432 149 S473 224 407 218',
    'M450 95 Q468 132 496 135 M499 158 C460 194 517 210 492 237 Q463 265 502 284',
    'M529 190 Q553 233 514 258 M351 298 C378 300 389 256 411 253 S424 288 462 286',
    'M248 292 C298 300 289 227 354 249 S412 211 431 203',
    'M286 328 Q296 284 350 277 M391 337 Q435 381 495 336 M398 365 Q447 411 504 353'
  ]

  let seed = 3867
  let scale = 1, x0 = 0, y0 = 0
  let ambW = 0, ambH = 0, ambRatio = 1, ambLight = false
  let activeMode = 'hidden'
  let raf = 0, last = 0, elapsed = 0, frameCount = 0
  let pointer = null
  let builtKey = ''

  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const jitter = () => rand() + rand() + rand() - 1.5
  const isLight = () => document.documentElement.classList.contains('light')

  function dot(c, x, y, r, color) {
    c.beginPath()
    c.fillStyle = color
    c.arc(x, y, r, 0, tau)
    c.fill()
  }

  function glow(c, x, y, r, red, opacity) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    const rgb = red ? '255,45,60' : (ambLight && activeMode === 'ambient' ? '68,78,108' : '209,222,255')
    g.addColorStop(0, 'rgba(' + rgb + ',' + opacity + ')')
    g.addColorStop(.26, 'rgba(' + rgb + ',' + (opacity * .3) + ')')
    g.addColorStop(1, 'rgba(' + rgb + ',0)')
    c.fillStyle = g
    c.fillRect(x - r, y - r, 2 * r, 2 * r)
  }

  function trace(d, edge) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', d)
    const size = path.getTotalLength()
    const pts = []
    for (let i = 0; i < size; i += 2) pts.push(path.getPointAtLength(i))
    const red = !edge && rand() < .28
    for (let k = 0; k < (edge ? 17 : 11); k++) {
      const offset = jitter() * (edge ? 6 : 12)
      const phase = rand() * tau, freq = rand() * .03 + .012
      ink.beginPath()
      for (let j = 0; j < pts.length; j++) {
        const p = pts[j]
        const w = Math.sin(j * freq + phase)
        const x = p.x + offset * w + jitter() * .5, y = p.y + offset * Math.cos(j * freq * 1.5 + phase) + jitter() * .4
        if (j === 0 || Math.hypot(p.x - pts[j - 1].x, p.y - pts[j - 1].y) > 7) ink.moveTo(x, y)
        else ink.lineTo(x, y)
        if (rand() < .21) {
          ink.fillStyle = 'rgba(240,244,255,' + (.12 + rand() * .66) + ')'
          ink.fillRect(x + jitter() * 6, y + jitter() * 6, rand() * 1.5 + .35, 1.15)
        }
      }
      ink.lineWidth = .48 + rand() * .42
      ink.strokeStyle = red ? 'rgba(255,74,83,.11)' : 'rgba(209,217,232,' + (edge ? .12 : .07) + ')'
      ink.stroke()
    }
    if (size > 65) pulses.push({ pts, phase: rand(), speed: .012 + rand() * .045, hot: rand() > .38 })
  }

  function buildBrain() {
    if (!gateCanvas || !gateCtx) return false
    const w = gateCanvas.clientWidth, h = gateCanvas.clientHeight
    if (!w || !h) return false
    const ratio = Math.min(devicePixelRatio || 1, small.matches ? 1.5 : 1.75)
    gateCanvas.width = layer.width = Math.round(w * ratio)
    gateCanvas.height = layer.height = Math.round(h * ratio)
    seed = 3867
    pulses.length = sparks.length = 0
    scale = ratio * Math.min(w / (small.matches ? 1060 : 690), h / (small.matches ? 440 : 675))
    x0 = gateCanvas.width * (small.matches ? .714 : .5) - 300 * scale
    y0 = gateCanvas.height * .50 - 234 * scale
    ink.setTransform(scale, 0, 0, scale, x0, y0)
    glow(ink, 300, 230, 320, false, .075)
    glow(ink, 456, 204, 247, true, .08)
    const mask = new Path2D(outline + ' ' + rear + ' ' + stem)
    const points = []
    for (let i = 0; i < 4000; i++) {
      const x = rand() * 940 - 166, y = rand() * 720 - 127
      const inside = ink.isPointInPath(mask, x0 + x * scale, y0 + y * scale)
      if (!inside) {
        dot(ink, x, y, rand() * .83 + .12, 'rgba(208,213,226,' + rand() * .21 + ')')
        continue
      }
      points.push({ x, y, energy: rand(), red: rand() < .069 })
    }
    ink.lineWidth = .52
    for (let i = 0; i < points.length; i++) {
      const a = points[i]
      const max = 33 + rand() * 25
      for (let j = 0; j < i; j++) {
        const b = points[j], dx = a.x - b.x, dy = a.y - b.y
        if (Math.abs(dx) > max || Math.abs(dy) > max) continue
        const d = Math.hypot(dx, dy)
        if (d > max) continue
        ink.beginPath()
        ink.moveTo(a.x, a.y)
        ink.lineTo(b.x, b.y)
        ink.strokeStyle = (a.red || b.red ? 'rgba(255,83,90,' : 'rgba(202,213,234,') + (1 - d / max) * .45 + ')'
        ink.stroke()
      }
    }
    for (const path of [outline, stem, rear]) trace(path, true)
    for (const path of folds) trace(path, false)
    for (const a of points) {
      if (a.red || a.energy > .96) {
        glow(ink, a.x, a.y, a.red ? 27 : 14, a.red, a.red ? .78 : .45)
        sparks.push({ ...a, phase: rand() * tau })
      }
      dot(ink, a.x, a.y, .48 + Math.pow(a.energy, 4) * 1.72, a.red ? '#ff4b55' : 'rgba(235,241,255,' + (.35 + a.energy * .61) + ')')
    }
    builtKey = `brain:${w}x${h}:${ratio}`
    return true
  }

  function frameBrain() {
    if (!gateCtx || !gateCanvas) return
    gateCtx.setTransform(1, 0, 0, 1, 0, 0)
    gateCtx.clearRect(0, 0, gateCanvas.width, gateCanvas.height)
    gateCtx.drawImage(layer, 0, 0)
    gateCtx.setTransform(scale, 0, 0, scale, x0, y0)
    gateCtx.globalCompositeOperation = 'lighter'
    for (const s of sparks) {
      const k = Math.pow((1 + Math.cos(s.phase + elapsed * 1.9)) / 2, 5)
      if (k > .18) glow(gateCtx, s.x, s.y, 10 + 18 * k, s.red, k * .7)
    }
    for (const path of pulses) {
      const { pts, phase, speed, hot } = path
      const t = (phase + elapsed * speed) % 1
      const i = Math.floor(t * pts.length)
      const p = pts[i]
      const power = Math.min(1, t * 10, (1 - t) * 10)
      for (let k = 1; k < Math.min(i, 22); k++) {
        const q = pts[i - k]
        dot(gateCtx, q.x, q.y, 1.2 - k * .04, (hot ? 'rgba(255,24,38,' : 'rgba(173,200,244,') + power * (1 - k / 22) + ')')
      }
      glow(gateCtx, p.x, p.y, hot ? 36 : 20, hot, .88 * power)
      dot(gateCtx, p.x, p.y, 2.45 * power, hot ? '#ff7366' : '#fff')
    }
    if (pointer) glow(gateCtx, pointer.x, pointer.y, 95, true, .33)
    gateCtx.globalCompositeOperation = 'source-over'
  }

  // ===== Ambient branching neural fibers (reused MUESTRA-02-N style for authenticated app) =====
  function ambientFibers(c, x, y, rot, l, depth, red) {
    const pts = [[x, y]]
    c.beginPath()
    c.moveTo(x, y)
    const steps = 10
    for (let i = 0; i < steps; i++) {
      rot += (rand() - .5) * .54
      x += Math.cos(rot) * (l / steps)
      y += Math.sin(rot) * (l / steps)
      pts.push([x, y])
      c.lineTo(x, y)
      if (rand() < .2) {
        c.fillStyle = red
          ? (ambLight ? 'rgba(193,32,50,.32)' : 'rgba(255,98,105,.46)')
          : (ambLight ? 'rgba(42,50,68,.26)' : 'rgba(194,205,231,.42)')
        c.fillRect(x, y, 1.1, 1.1)
      }
    }
    c.lineWidth = .38 + depth * .22
    const alpha = (.1 + .085 * depth + rand() * .1) * (ambLight ? .72 : 1)
    c.strokeStyle = red
      ? (ambLight ? `rgba(193,32,50,${alpha})` : `rgba(253,71,84,${alpha})`)
      : (ambLight ? `rgba(54,64,88,${alpha})` : `rgba(205,219,241,${alpha})`)
    c.stroke()
    if (depth > 1 && rand() < .42) {
      ambientTracks.push({ pts, red, offset: rand(), speed: .14 + rand() * .18 })
    }
    if (depth > 0) {
      ambientFibers(c, x, y, rot + (rand() - .5) * .72, l * (.72 + rand() * .18), depth - 1, red)
      const p = pts[4 + Math.floor(rand() * 5)]
      ambientFibers(c, p[0], p[1], rot + (rand() < .5 ? -1 : 1) * (.48 + rand() * .64), l * .56, depth - 1, red)
    }
  }

  function ambientNeuron(c, x, y, s, red) {
    ambientCells.push([x, y, s, red])
    glow(c, x, y, 66 * s, red, ambLight ? .14 : .28)
    const branches = small.matches ? 8 : 11
    const maxDepth = small.matches ? 2 : 3
    for (let i = 0; i < branches; i++) {
      ambientFibers(c, x, y, i * (tau / branches) + rand() * .25, s * (28 + rand() * 24), maxDepth, i % 3 === 2 ? !red : red)
    }
    glow(c, x, y, 15 * s, red, ambLight ? .42 : .82)
    dot(c, x, y, 2.8 * s, red ? '#ff6775' : (ambLight ? '#4b5563' : '#d5dffa'))
    dot(c, x, y, 1.25 * s, ambLight ? '#ffffff' : '#ffffff')
  }

  function buildAmbient() {
    if (!appCanvas || !appCtx) return false
    const w = appCanvas.clientWidth, h = appCanvas.clientHeight
    if (!w || !h) return false
    ambLight = isLight()
    ambW = w
    ambH = h
    ambRatio = Math.min(devicePixelRatio || 1, small.matches ? 1.5 : 1.75)
    appCanvas.width = layer.width = Math.round(w * ambRatio)
    appCanvas.height = layer.height = Math.round(h * ambRatio)
    ink.setTransform(ambRatio, 0, 0, ambRatio, 0, 0)
    ink.clearRect(0, 0, w, h)
    seed = 15207
    ambientCells.length = 0
    ambientTracks.length = 0

    // Place clusters along free edges & header zone so they frame cards cleanly without clutter
    if (small.matches) {
      ambientNeuron(ink, w * .84, 72, 1.05, true)
      ambientNeuron(ink, w * .48, 16, .58, false)
      ambientNeuron(ink, w + 4, h * .44, .78, false)
      ambientNeuron(ink, w * .82, h - 42, .88, true)
      ambientNeuron(ink, -6, h * .76, .66, false)
    } else {
      ambientNeuron(ink, w * .88, 92, 1.32, true)
      ambientNeuron(ink, w * .68, 22, .68, false)
      ambientNeuron(ink, w * .97, h * .38, .92, false)
      ambientNeuron(ink, w * .12, h * .92, .86, false)
      ambientNeuron(ink, w * .85, h - 54, 1.15, true)
      ambientNeuron(ink, w * .54, h + 18, .76, false)
      ambientNeuron(ink, -12, h * .52, .72, true)
    }
    builtKey = `ambient:${w}x${h}:${ambRatio}:${ambLight ? 'L' : 'D'}`
    return true
  }

  function frameAmbient() {
    if (!appCtx || !appCanvas || !ambW || !ambH) return
    appCtx.setTransform(ambRatio, 0, 0, ambRatio, 0, 0)
    appCtx.clearRect(0, 0, ambW, ambH)
    appCtx.drawImage(layer, 0, 0, ambW, ambH)
    appCtx.globalCompositeOperation = ambLight ? 'source-over' : 'lighter'
    for (const [x, y, s, red] of ambientCells) {
      const pulse = 15 + 9 * Math.sin(elapsed * 1.45 + x)
      glow(appCtx, x, y, pulse * s, red, ambLight ? .18 : .44)
    }
    for (const p of ambientTracks) {
      const v = (elapsed * p.speed + p.offset) % 1
      const steps = p.pts.length - 1
      const n = v * steps, i = Math.min(steps - 1, Math.floor(n)), f = n - i
      const a = p.pts[i], b = p.pts[i + 1]
      const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f
      const tail = p.pts[Math.max(0, i - 2)]
      appCtx.globalAlpha = Math.sin(Math.PI * v) * (ambLight ? .65 : 1)
      appCtx.beginPath()
      appCtx.moveTo(tail[0], tail[1])
      appCtx.lineTo(a[0], a[1])
      appCtx.lineTo(x, y)
      appCtx.strokeStyle = p.red ? '#f64b52' : (ambLight ? '#4b5563' : '#a3afcf')
      appCtx.lineWidth = .9
      appCtx.stroke()
      glow(appCtx, x, y, 8.5, p.red, ambLight ? .25 : .52)
      dot(appCtx, x, y, 1.25, p.red ? '#ffb8b5' : (ambLight ? '#1f2937' : '#ffffff'))
    }
    appCtx.globalAlpha = 1
    appCtx.globalCompositeOperation = 'source-over'
  }

  function clearOtherCanvas(mode) {
    if (mode !== 'brain' && gateCtx && gateCanvas) {
      gateCtx.setTransform(1, 0, 0, 1, 0, 0)
      gateCtx.clearRect(0, 0, gateCanvas.width, gateCanvas.height)
    }
    if (mode !== 'ambient' && appCtx && appCanvas) {
      appCtx.setTransform(1, 0, 0, 1, 0, 0)
      appCtx.clearRect(0, 0, appCanvas.width, appCanvas.height)
    }
  }

  function tick(now) {
    const fps = small.matches ? 20 : 26
    if (now - last >= 1000 / fps) {
      elapsed += Math.min((now - last) / 1000, .07)
      last = now
      frameCount += 1
      if (activeMode === 'brain') frameBrain()
      else if (activeMode === 'ambient') frameAmbient()
    }
    raf = requestAnimationFrame(tick)
  }

  function desiredMode() {
    if (document.hidden) return 'hidden'
    return document.body.classList.contains('private-lock') ? 'brain' : 'ambient'
  }

  function refresh(forceRebuild = false) {
    cancelAnimationFrame(raf)
    raf = 0
    const nextMode = desiredMode()
    if (nextMode === 'hidden') {
      activeMode = 'hidden'
      return
    }
    const modeChanged = nextMode !== activeMode
    activeMode = nextMode
    clearOtherCanvas(activeMode)
    pointer = null

    if (activeMode === 'brain') {
      const wantKey = `brain:${gateCanvas?.clientWidth || 0}x${gateCanvas?.clientHeight || 0}:${Math.min(devicePixelRatio || 1, small.matches ? 1.5 : 1.75)}`
      if (forceRebuild || modeChanged || builtKey !== wantKey) buildBrain()
      frameBrain()
    } else {
      const wantKey = `ambient:${appCanvas?.clientWidth || 0}x${appCanvas?.clientHeight || 0}:${Math.min(devicePixelRatio || 1, small.matches ? 1.5 : 1.75)}:${isLight() ? 'L' : 'D'}`
      if (forceRebuild || modeChanged || builtKey !== wantKey) buildAmbient()
      frameAmbient()
    }

    if (!still.matches && !userPaused) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  function setPaused(paused) {
    userPaused = Boolean(paused)
    try { localStorage.setItem(PAUSE_KEY, userPaused ? '1' : '0') } catch { /* ignore */ }
    refresh(false)
    window.dispatchEvent(new CustomEvent('zafiro-neurons-change', { detail: getStats() }))
    return userPaused
  }

  function getStats() {
    return {
      mode: activeMode,
      running: Boolean(raf),
      frameCount,
      userPaused,
      reducedMotion: still.matches,
      light: isLight(),
      dpr: activeMode === 'ambient' ? ambRatio : Math.min(devicePixelRatio || 1, small.matches ? 1.5 : 1.75),
      tracks: activeMode === 'ambient' ? ambientTracks.length : pulses.length,
    }
  }

  window.ZafiroNeurons = {
    isPaused: () => userPaused,
    setPaused,
    isReducedMotion: () => still.matches,
    getMode: () => activeMode,
    getStats,
    refresh: () => refresh(true),
  }

  if (gateCanvas?.parentElement) {
    gateCanvas.parentElement.addEventListener('pointermove', e => {
      if (activeMode !== 'brain' || !scale) return
      const rect = gateCanvas.getBoundingClientRect()
      pointer = {
        x: ((e.clientX - rect.left) * gateCanvas.width / rect.width - x0) / scale,
        y: ((e.clientY - rect.top) * gateCanvas.height / rect.height - y0) / scale,
      }
    })
    gateCanvas.parentElement.addEventListener('pointerleave', () => { pointer = null })
  }

  const ro = new ResizeObserver(() => refresh(false))
  if (gateCanvas) ro.observe(gateCanvas)
  if (appCanvas) ro.observe(appCanvas)
  new MutationObserver(() => refresh(false)).observe(document.body, { attributes: true, attributeFilter: ['class'] })
  new MutationObserver(() => refresh(true)).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  document.addEventListener('visibilitychange', () => refresh(false))
  still.addEventListener('change', () => {
    refresh(false)
    window.dispatchEvent(new CustomEvent('zafiro-neurons-change', { detail: getStats() }))
  })
  small.addEventListener('change', () => refresh(true))
  refresh(true)
})()
