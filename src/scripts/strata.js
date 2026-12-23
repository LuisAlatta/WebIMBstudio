import { $, clamp } from './helpers.js'

const TWO_PI = Math.PI * 2
const FPS_INTERVAL = 1000 / 30
const MAX_DROPS = 28
const DROP_LIFE_MS = 1100

function fract(x) {
  return x - Math.floor(x)
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

function seededHash(x, y, s) {
  return fract(Math.sin(127.1 * x + 311.7 * y + 74.7 * s) * 43758.5453)
}

function coherentNoise(x, y, s) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const a = seededHash(ix, iy, s)
  const b = seededHash(ix + 1, iy, s)
  const c = seededHash(ix, iy + 1, s)
  const d = seededHash(ix + 1, iy + 1, s)
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy)
}

function strataOctave(x, y, s) {
  return (
    0.66 * coherentNoise(x, y, s) +
    0.34 * coherentNoise(2.03 * (0.8 * x + 0.6 * y), 2.03 * (-0.6 * x + 0.8 * y), s)
  )
}

function strataWarpedNoise(x, y, s) {
  const a = strataOctave(x, y, s)
  const b = strataOctave(x + 5.2, y + 1.3, s)
  const c = strataOctave(x + 1.25 * a, y + 1.25 * b, s)
  const d = strataOctave(4.1 * x + a, 4.1 * y + b, s)
  const raw = 0.84 * c + 0.16 * d
  return Math.tanh((raw - 0.478) / 0.26)
}

function smootherstep(t) {
  const x = clamp01(t)
  return x * x * x * (x * (x * 6 - 15) + 10)
}

function round1(v) {
  return Math.round(v * 10) / 10
}

export function initStrata() {
  const runway = $('#strata-runway')
  if (!runway) return null

  const stage = runway.querySelector('.strata-stage')
  const paper = runway.querySelector('.strata-paper')
  const bgImg = runway.querySelector('.strata-bg')
  const pauseBtn = runway.querySelector('[data-strata-pause]')
  const replayBtn = runway.querySelector('[data-strata-replay]')
  if (!stage || !paper) return null

  const supportsClipPath =
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('clip-path', 'path(evenodd, "M0 0 H10 V10 H0 Z")')

  const reduceMql = window.matchMedia('(prefers-reduced-motion: reduce)')
  let isReduced = reduceMql.matches

  // Layout & cached field/marching-squares typed arrays
  let W = 0
  let H = 0
  let cols = 0
  let rows = 0
  let nx = 0
  let ny = 0
  let dx = 16
  let dy = 16
  let hEdgeCount = 0
  let totalEdges = 0
  let minArea = 500

  let n0 = new Float32Array(0)
  let n1 = new Float32Array(0)
  let cArr = new Float32Array(0)
  let field = new Float32Array(0)
  let rippleGrid = new Float32Array(0)

  let edgeX = new Float32Array(0)
  let edgeY = new Float32Array(0)
  let adj0 = new Int32Array(0)
  let adj1 = new Int32Array(0)
  let deg = new Uint8Array(0)
  let visited = new Uint8Array(0)
  let touched = new Int32Array(0)
  let touchedCount = 0
  let polyBuf = new Int32Array(0)

  // Animation state
  let progress = 0
  let prevProgress = 0
  let velocity = 0
  let lifePhase = 0
  let lastRenderTime = performance.now()
  let lastScrollCheck = -1
  let lastAppliedState = ''

  // Pointer ripples (fine pointer only; touch ignored)
  const drops = []
  let lastPtrY = 0
  let lastPtrTime = 0
  let hasLastPtr = false

  // Lifecycle gates
  let ready = false
  let inView = false
  let userPaused = false
  let modalBlocked = false
  let disposed = false
  let rafId = 0
  let needsForceRender = true

  function allocateGrid(width, height) {
    W = Math.max(1, Math.round(width))
    H = Math.max(1, Math.round(height))
    const step = W < 420 ? Math.max(8, Math.round(W / 24)) : 16
    const innerCols = Math.max(8, Math.ceil(W / step))
    const innerRows = Math.max(8, Math.ceil(H / step))
    cols = innerCols + 2
    rows = innerRows + 2
    nx = cols + 1
    ny = rows + 1
    dx = W / innerCols
    dy = H / innerRows

    const vertCount = nx * ny
    if (n0.length !== vertCount) {
      n0 = new Float32Array(vertCount)
      n1 = new Float32Array(vertCount)
      cArr = new Float32Array(vertCount)
      field = new Float32Array(vertCount)
      rippleGrid = new Float32Array(vertCount)
    }

    hEdgeCount = ny * cols
    const vEdgeCount = rows * nx
    totalEdges = hEdgeCount + vEdgeCount
    if (edgeX.length !== totalEdges) {
      edgeX = new Float32Array(totalEdges)
      edgeY = new Float32Array(totalEdges)
      adj0 = new Int32Array(totalEdges)
      adj1 = new Int32Array(totalEdges)
      deg = new Uint8Array(totalEdges)
      visited = new Uint8Array(totalEdges)
      touched = new Int32Array(totalEdges)
      polyBuf = new Int32Array(totalEdges)
    }

    const scaleFactor = Math.max(0.3, W / 1440)
    const noiseScale = 230 * scaleFactor
    minArea = Math.pow(45 * scaleFactor, 2) * 0.25

    // Pad grid by 1 sentinel cell outside [0..W, 0..H] so outer -1e9 frame sits off-canvas (no side/bottom slivers)
    for (let gy = 0; gy < ny; gy++) {
      const py = (gy - 1) * dy
      const sy = clamp(py, 0, H) / noiseScale
      const rowOff = gy * nx
      for (let gx = 0; gx < nx; gx++) {
        const px = (gx - 1) * dx
        const sx = clamp(px, 0, W) / noiseScale
        const idx = rowOff + gx
        n0[idx] = strataWarpedNoise(sx, sy, 1)
        n1[idx] = strataWarpedNoise(sx, sy, 138.13)
        cArr[idx] = Math.max(0, Math.cos(Math.PI * clamp(px / W - 0.5, -0.5, 0.5)))
      }
    }

    lastAppliedState = ''
    needsForceRender = true
  }

  function readProgress() {
    const r = runway.getBoundingClientRect()
    const sh = stage.getBoundingClientRect().height || window.innerHeight || 1
    const span = Math.max(1, r.height - sh)
    return clamp01(-r.top / span)
  }

  function applyExactSolid() {
    if (lastAppliedState === 'solid') return
    lastAppliedState = 'solid'
    paper.style.clipPath = 'none'
    paper.style.webkitClipPath = 'none'
    paper.style.visibility = 'visible'
    paper.style.opacity = '1'
    runway.dataset.strataState = 'solid'
  }

  function applyExactUncovered() {
    if (lastAppliedState === 'uncovered') return
    lastAppliedState = 'uncovered'
    paper.style.clipPath = 'inset(0 0 100% 0)'
    paper.style.webkitClipPath = 'inset(0 0 100% 0)'
    paper.style.visibility = 'hidden'
    paper.style.opacity = '0'
    runway.dataset.strataState = 'uncovered'
  }

  function applyFallbackWipe(p) {
    const pct = round1(p * 100)
    const key = 'fb:' + pct
    if (lastAppliedState === key) return
    lastAppliedState = key
    paper.style.visibility = 'visible'
    paper.style.opacity = '1'
    const val = `inset(0 0 ${pct}% 0)`
    paper.style.clipPath = val
    paper.style.webkitClipPath = val
    runway.dataset.strataState = 'active'
  }

  function touchEdge(id, x, y) {
    if (deg[id] === 0 && visited[id] === 0) {
      edgeX[id] = x
      edgeY[id] = y
      adj0[id] = -1
      adj1[id] = -1
      touched[touchedCount++] = id
    }
  }

  function linkEdges(a, b) {
    if (a === b) return
    const da = deg[a]
    if (da === 0) {
      adj0[a] = b
      deg[a] = 1
    } else if (da === 1 && adj0[a] !== b) {
      adj1[a] = b
      deg[a] = 2
    }
    const db = deg[b]
    if (db === 0) {
      adj0[b] = a
      deg[b] = 1
    } else if (db === 1 && adj0[b] !== a) {
      adj1[b] = a
      deg[b] = 2
    }
  }

  function buildClipPath(threshold) {
    // Reset only previously touched edge nodes
    for (let i = 0; i < touchedCount; i++) {
      const id = touched[i]
      deg[id] = 0
      visited[id] = 0
      adj0[id] = -1
      adj1[id] = -1
    }
    touchedCount = 0

    for (let cy = 0; cy < rows; cy++) {
      const row0 = cy * nx
      const row1 = row0 + nx
      const y0 = (cy - 1) * dy
      const y1 = y0 + dy
      const hRow0 = cy * cols
      const hRow1 = hRow0 + cols
      const vRow = hEdgeCount + row0

      for (let cx = 0; cx < cols; cx++) {
        const tl = field[row0 + cx]
        const tr = field[row0 + cx + 1]
        const br = field[row1 + cx + 1]
        const bl = field[row1 + cx]

        const mask =
          (tl < threshold ? 8 : 0) |
          (tr < threshold ? 4 : 0) |
          (br < threshold ? 2 : 0) |
          (bl < threshold ? 1 : 0)

        if (mask === 0 || mask === 15) continue

        const x0 = (cx - 1) * dx
        const x1 = x0 + dx

        const needT = (mask & 8) !== ((mask & 4) << 1)
        const needR = ((mask & 4) >> 1) !== (mask & 2)
        const needB = ((mask & 2) >> 1) !== (mask & 1)
        const needL = ((mask & 8) >> 3) !== (mask & 1)

        let idT = -1
        let idR = -1
        let idB = -1
        let idL = -1

        if (needT) {
          idT = hRow0 + cx
          if (deg[idT] === 0) {
            const denom = tr - tl
            const u = Math.abs(denom) < 1e-12 ? 0.5 : clamp01((threshold - tl) / denom)
            touchEdge(idT, x0 + u * dx, y0)
          }
        }
        if (needR) {
          idR = vRow + cx + 1
          if (deg[idR] === 0) {
            const denom = br - tr
            const u = Math.abs(denom) < 1e-12 ? 0.5 : clamp01((threshold - tr) / denom)
            touchEdge(idR, x1, y0 + u * dy)
          }
        }
        if (needB) {
          idB = hRow1 + cx
          if (deg[idB] === 0) {
            const denom = br - bl
            const u = Math.abs(denom) < 1e-12 ? 0.5 : clamp01((threshold - bl) / denom)
            touchEdge(idB, x0 + u * dx, y1)
          }
        }
        if (needL) {
          idL = vRow + cx
          if (deg[idL] === 0) {
            const denom = bl - tl
            const u = Math.abs(denom) < 1e-12 ? 0.5 : clamp01((threshold - tl) / denom)
            touchEdge(idL, x0, y0 + u * dy)
          }
        }

        switch (mask) {
          case 1:
          case 14:
            linkEdges(idL, idB)
            break
          case 2:
          case 13:
            linkEdges(idB, idR)
            break
          case 3:
          case 12:
            linkEdges(idL, idR)
            break
          case 4:
          case 11:
            linkEdges(idT, idR)
            break
          case 6:
          case 9:
            linkEdges(idT, idB)
            break
          case 7:
          case 8:
            linkEdges(idT, idL)
            break
          case 5:
          case 10: {
            const mean = 0.25 * (tl + tr + br + bl)
            if ((mask === 5) === (mean < threshold)) {
              linkEdges(idT, idL)
              linkEdges(idB, idR)
            } else {
              linkEdges(idT, idR)
              linkEdges(idL, idB)
            }
            break
          }
        }
      }
    }

    const padX = round1(dx * 2)
    const padY = round1(dy * 2)
    const parts = [`M${-padX} ${-padY} H${round1(W + padX)} V${round1(H + padY)} H${-padX} Z`]

    for (let i = 0; i < touchedCount; i++) {
      const start = touched[i]
      if (visited[start] || deg[start] < 2) continue

      let len = 0
      let prev = -1
      let curr = start
      let closed = false

      while (curr !== -1) {
        if (visited[curr]) {
          if (curr === start) closed = true
          break
        }
        visited[curr] = 1
        polyBuf[len++] = curr

        const nA = adj0[curr]
        const nB = adj1[curr]
        const next = nA !== prev ? nA : nB
        prev = curr
        curr = next
        if (curr === start) {
          closed = true
          break
        }
      }

      if (!closed || len < 3) continue

      // Shoelace polygon area filter
      let area2 = 0
      for (let k = 0; k < len; k++) {
        const a = polyBuf[k]
        const b = polyBuf[(k + 1) % len]
        area2 += edgeX[a] * edgeY[b] - edgeX[b] * edgeY[a]
      }
      if (Math.abs(area2) * 0.5 < minArea) continue

      // Midpoint quadratic contour smoothing (smoothing = 1)
      const lastNode = polyBuf[len - 1]
      const firstNode = polyBuf[0]
      const startX = round1((edgeX[lastNode] + edgeX[firstNode]) * 0.5)
      const startY = round1((edgeY[lastNode] + edgeY[firstNode]) * 0.5)
      let dStr = `M${startX} ${startY}`
      for (let k = 0; k < len; k++) {
        const cur = polyBuf[k]
        const nxt = polyBuf[(k + 1) % len]
        const cx = round1(edgeX[cur])
        const cy = round1(edgeY[cur])
        const mx = round1((edgeX[cur] + edgeX[nxt]) * 0.5)
        const my = round1((edgeY[cur] + edgeY[nxt]) * 0.5)
        dStr += ` Q${cx} ${cy} ${mx} ${my}`
      }
      dStr += ' Z'
      parts.push(dStr)
    }

    return `path(evenodd, "${parts.join(' ')}")`
  }

  function evaluateRipples(now) {
    rippleGrid.fill(0)
    if (!drops.length || isReduced) return

    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i]
      const age = (now - drop.born) / DROP_LIFE_MS
      if (age >= 1) {
        drops.splice(i, 1)
        continue
      }
      const easeOutQuad = 1 - (1 - age) * (1 - age)
      const radius = drop.r0 * (1 + 1.6 * easeOutQuad)
      const invR2 = 1 / Math.max(1, radius * radius)
      const curAmp = drop.amp * Math.pow(drop.r0 / radius, 0.9) * smootherstep(1 - age)

      const gx0 = Math.max(1, Math.floor((drop.x - radius) / dx) + 1)
      const gx1 = Math.min(cols - 1, Math.ceil((drop.x + radius) / dx) + 1)
      const gy0 = Math.max(1, Math.floor((drop.y - radius) / dy) + 1)
      const gy1 = Math.min(rows - 2, Math.ceil((drop.y + radius) / dy) + 1)

      for (let gy = gy0; gy <= gy1; gy++) {
        const yDiff = (gy - 1) * dy - drop.y
        const yDiff2 = yDiff * yDiff
        const rowOff = gy * nx
        for (let gx = gx0; gx <= gx1; gx++) {
          const xDiff = (gx - 1) * dx - drop.x
          const dist2 = (xDiff * xDiff + yDiff2) * invR2
          if (dist2 < 1) {
            const oneMinus = 1 - dist2
            rippleGrid[rowOff + gx] += curAmp * oneMinus * oneMinus * oneMinus
          }
        }
      }
    }
  }

  function renderFrame(now, dt) {
    if (W < 2 || H < 2) return

    const nextP = readProgress()
    if (isReduced) {
      progress = nextP
      prevProgress = nextP
      velocity = 0
      drops.length = 0
      if (progress < 0.5) applyExactSolid()
      else applyExactUncovered()
      return
    }

    const safeDt = Math.max(dt, 1 / 120)
    const rawVel = clamp(((nextP - prevProgress) * H) / safeDt / 2600, -1, 1)
    velocity += (rawVel - velocity) * 0.13
    prevProgress = nextP
    progress = nextP

    if (progress <= 0.002) {
      applyExactSolid()
      return
    }
    if (progress >= 0.995) {
      applyExactUncovered()
      return
    }

    if (!supportsClipPath) {
      applyFallbackWipe(progress)
      return
    }

    lifePhase += safeDt * 0.15 * (1 + Math.abs(velocity) * 2.2) * TWO_PI
    if (lifePhase > TWO_PI * 1000) lifePhase %= TWO_PI

    evaluateRipples(now)

    const cosP = Math.cos(lifePhase)
    const sinP = Math.sin(lifePhase)
    const ampH = 0.13 * H
    const threshold = H * (1.22 - 1.5 * progress) - velocity * 0.55 * ampH

    for (let gy = 0; gy < ny; gy++) {
      const py = (gy - 1) * dy
      const rowOff = gy * nx
      const isOuterY = gy === 0 || gy === rows
      const isPenultimateY = gy === rows - 1

      for (let gx = 0; gx < nx; gx++) {
        const idx = rowOff + gx
        if (isOuterY || gx === 0 || gx === cols) {
          field[idx] = -1e9
        } else if (isPenultimateY) {
          field[idx] = 1e9
        } else {
          const c = cArr[idx]
          const base0 = n0[idx]
          const base1 = n1[idx]
          let noise = base0 + (0.15 + 0.85 * c) * 0.85 * (base0 * cosP - base0 + base1 * sinP)
          if (noise < 0) noise *= 0.4
          field[idx] = py + progress * (ampH * c * c + rippleGrid[idx] + ampH * (0.5 + 0.5 * c) * noise)
        }
      }
    }

    const clipVal = buildClipPath(threshold)
    lastAppliedState = 'active'
    paper.style.visibility = 'visible'
    paper.style.opacity = '1'
    paper.style.clipPath = clipVal
    paper.style.webkitClipPath = clipVal
    runway.dataset.strataState = 'active'
  }

  function isModalOpen() {
    return Boolean(document.querySelector('dialog[open]'))
  }

  function shouldRunLoop() {
    return ready && !disposed && inView && !document.hidden && !modalBlocked && !userPaused && !isReduced
  }

  function startLoop() {
    if (rafId || !shouldRunLoop()) return
    lastRenderTime = performance.now()
    rafId = requestAnimationFrame(tick)
  }

  function stopLoop() {
    if (!rafId) return
    cancelAnimationFrame(rafId)
    rafId = 0
  }

  function tick(now) {
    rafId = 0
    if (!shouldRunLoop()) return

    const elapsedMs = now - lastRenderTime
    if (elapsedMs >= FPS_INTERVAL - 1 || needsForceRender) {
      const dt = Math.min(elapsedMs / 1000, 0.08)
      lastRenderTime = now
      needsForceRender = false
      renderFrame(now, dt)
    }

    rafId = requestAnimationFrame(tick)
  }

  // Event handlers
  const onScroll = () => {
    if (disposed || !ready) return
    if (userPaused || modalBlocked) return
    const sy = window.scrollY
    if (sy === lastScrollCheck && !needsForceRender) return
    lastScrollCheck = sy

    const r = runway.getBoundingClientRect()
    inView = r.bottom > -120 && r.top < window.innerHeight + 120
    if (!inView) {
      stopLoop()
      return
    }

    const now = performance.now()
    if (isReduced) {
      renderFrame(now, 0.016)
      return
    }

    const dt = Math.min(Math.max((now - lastRenderTime) / 1000, 1 / 120), 0.08)
    const nextP = readProgress()
    const jumped = Math.abs(nextP - prevProgress) > 0.01 || nextP <= 0.002 || nextP >= 0.995
    if (jumped || now - lastRenderTime >= FPS_INTERVAL - 1) {
      lastRenderTime = now
      needsForceRender = false
      renderFrame(now, dt)
    } else {
      needsForceRender = true
    }
    if (shouldRunLoop()) startLoop()
  }

  const onPointerMove = (e) => {
    if (disposed || !ready || isReduced || userPaused || modalBlocked) return
    // Ignore touch ripples so vertical touch scrolling stays completely native
    if (e.pointerType !== 'mouse') return
    if (progress <= 0.002 || progress >= 0.998) {
      hasLastPtr = false
      return
    }
    const now = performance.now()
    if (!hasLastPtr) {
      lastPtrY = e.clientY
      lastPtrTime = now
      hasLastPtr = true
      return
    }
    const pdt = Math.max((now - lastPtrTime) / 1000, 1 / 120)
    const pdy = e.clientY - lastPtrY
    lastPtrY = e.clientY
    lastPtrTime = now
    if (Math.abs(pdy) < 1.5) return

    const rect = stage.getBoundingClientRect()
    const amp = clamp(-pdy / pdt / 900, -1, 1) * 0.18 * H
    if (Math.abs(amp) < 0.4) return

    drops.push({
      x: clamp(e.clientX - rect.left, 0, W),
      y: clamp(e.clientY - rect.top, 0, H),
      amp,
      r0: (90 * W) / 1440,
      born: now,
    })
    if (drops.length > MAX_DROPS) drops.shift()
    needsForceRender = true
    if (now - lastRenderTime >= FPS_INTERVAL - 1) {
      const dt = Math.min(Math.max((now - lastRenderTime) / 1000, 1 / 120), 0.08)
      lastRenderTime = now
      needsForceRender = false
      renderFrame(now, dt)
    }
    startLoop()
  }

  const onPointerLeave = () => {
    hasLastPtr = false
  }

  const onVisibilityChange = () => {
    if (shouldRunLoop()) startLoop()
    else stopLoop()
  }

  const onReduceChange = (e) => {
    isReduced = e.matches
    if (isReduced) {
      stopLoop()
      drops.length = 0
      renderFrame(performance.now(), 0.016)
    } else if (!userPaused) {
      needsForceRender = true
      renderFrame(performance.now(), 0.016)
      startLoop()
    }
  }

  const onPauseClick = () => {
    userPaused = !userPaused
    if (pauseBtn) {
      pauseBtn.setAttribute('aria-pressed', String(userPaused))
      const label = pauseBtn.querySelector('[data-pause-label]')
      if (label) {
        label.textContent = userPaused
          ? pauseBtn.dataset.resumeLabel || 'Resume'
          : pauseBtn.dataset.pauseLabel || 'Pause'
      }
      pauseBtn.classList.toggle('is-paused', userPaused)
    }
    if (userPaused) {
      stopLoop()
    } else {
      needsForceRender = true
      renderFrame(performance.now(), 0.016)
      startLoop()
    }
  }

  const onReplayClick = () => {
    if (userPaused) {
      userPaused = false
      if (pauseBtn) {
        pauseBtn.setAttribute('aria-pressed', 'false')
        const label = pauseBtn.querySelector('[data-pause-label]')
        if (label) label.textContent = pauseBtn.dataset.pauseLabel || 'Pause'
        pauseBtn.classList.remove('is-paused')
      }
    }
    drops.length = 0
    velocity = 0
    lifePhase = 0
    prevProgress = 0
    progress = 0
    lastAppliedState = ''
    applyExactSolid()

    const top = runway.getBoundingClientRect().top + window.scrollY
    window.scrollTo({ top, behavior: isReduced ? 'auto' : 'smooth' })
    needsForceRender = true
    startLoop()
  }

  // Modal observer (dialog[open] pauses STRATA loop per modalblocked contract)
  const dialogEl = document.querySelector('dialog')
  const mo = dialogEl
    ? new MutationObserver(() => {
        modalBlocked = isModalOpen()
        if (shouldRunLoop()) startLoop()
        else stopLoop()
      })
    : null
  if (mo && dialogEl) {
    mo.observe(dialogEl, { attributes: true, attributeFilter: ['open'] })
    modalBlocked = isModalOpen()
  }

  const ro = new ResizeObserver(() => {
    if (disposed) return
    const rect = stage.getBoundingClientRect()
    if (rect.width < 2 || rect.height < 2) return
    allocateGrid(rect.width, rect.height)
    if (ready && !userPaused) renderFrame(performance.now(), 0.016)
  })
  ro.observe(stage)

  const io = new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting
      if (inView && ready && !userPaused) {
        needsForceRender = true
        renderFrame(performance.now(), 0.016)
        startLoop()
      } else {
        stopLoop()
      }
    },
    { rootMargin: '120px 0px' },
  )
  io.observe(runway)

  window.addEventListener('scroll', onScroll, { passive: true })
  stage.addEventListener('pointermove', onPointerMove, { passive: true })
  stage.addEventListener('pointerleave', onPointerLeave, { passive: true })
  document.addEventListener('visibilitychange', onVisibilityChange)
  if (reduceMql.addEventListener) reduceMql.addEventListener('change', onReduceChange)
  else if (reduceMql.addListener) reduceMql.addListener(onReduceChange)
  pauseBtn?.addEventListener('click', onPauseClick)
  replayBtn?.addEventListener('click', onReplayClick)

  async function boot() {
    const waits = []
    if (bgImg && typeof bgImg.decode === 'function') {
      waits.push(bgImg.decode().catch(() => {}))
    }
    if (document.fonts?.ready) {
      waits.push(document.fonts.ready.catch(() => {}))
    }
    await Promise.all(waits)
    if (disposed) return

    const rect = stage.getBoundingClientRect()
    allocateGrid(rect.width || window.innerWidth, rect.height || window.innerHeight)
    ready = true
    progress = readProgress()
    prevProgress = progress
    renderFrame(performance.now(), 0.016)
    if (shouldRunLoop()) startLoop()
  }

  boot()

  function destroy() {
    if (disposed) return
    disposed = true
    stopLoop()
    ro.disconnect()
    io.disconnect()
    mo?.disconnect()
    window.removeEventListener('scroll', onScroll)
    stage.removeEventListener('pointermove', onPointerMove)
    stage.removeEventListener('pointerleave', onPointerLeave)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    if (reduceMql.removeEventListener) reduceMql.removeEventListener('change', onReduceChange)
    else if (reduceMql.removeListener) reduceMql.removeListener(onReduceChange)
    pauseBtn?.removeEventListener('click', onPauseClick)
    replayBtn?.removeEventListener('click', onReplayClick)
    drops.length = 0
  }

  window.addEventListener('pagehide', destroy, { once: true })
  return { destroy }
}
