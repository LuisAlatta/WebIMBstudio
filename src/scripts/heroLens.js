import * as THREE from 'three'
import { $, clamp, reduced } from './helpers.js'

const CARD_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const CARD_FRAG = `
precision highp float;
uniform sampler2D uMap;
uniform float uImageAspect;
uniform float uPlaneAspect;
uniform float uAlpha;
varying vec2 vUv;

void main() {
  vec2 uv = vUv;
  if (uImageAspect > uPlaneAspect) {
    float scale = uPlaneAspect / uImageAspect;
    uv.x = (uv.x - 0.5) * scale + 0.5;
  } else {
    float scale = uImageAspect / uPlaneAspect;
    uv.y = (uv.y - 0.5) * scale + 0.5;
  }
  vec4 tex = texture2D(uMap, uv);
  gl_FragColor = vec4(tex.rgb, tex.a * uAlpha);
}
`

const LENS_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const LENS_FRAG = `
precision highp float;
uniform sampler2D uScene;
uniform vec2 uViewport;
uniform vec2 uPadding;
uniform float uLensStrength;
uniform float uLensScale;
varying vec2 vUv;

const float ROT_RAD = 1.13446401;
const float REF_ASPECT = 1.40077821;
const vec3 BG_COLOR = vec3(0.9764706, 0.9764706, 0.9764706);

vec2 toPaddedUv(vec2 uv) {
  return (uv * uViewport + uPadding) / (uViewport + 2.0 * uPadding);
}

void main() {
  float aspect = uViewport.x / max(uViewport.y, 1.0);
  vec2 p = (vUv - 0.5) * uLensScale;
  vec2 pa = vec2(p.x * aspect, p.y);

  // Clockwise 65-degree rotation of elliptical lens coordinates
  float c = cos(ROT_RAD);
  float s = sin(ROT_RAD);
  vec2 rot = vec2(pa.x * c + pa.y * s, -pa.x * s + pa.y * c);

  float wideScale = max(1.0, aspect / REF_ASPECT);
  vec2 halfSize = vec2(0.565, 1.0) * wideScale;
  vec2 normP = rot / halfSize;
  float dist = length(normP);

  // Smooth elliptical outer dissolve so curling ribbons melt cleanly into the background
  float outerFade = 1.0 - smoothstep(0.83, 1.0, dist);
  if (outerFade <= 0.001) {
    gl_FragColor = vec4(BG_COLOR, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  // Rim grows smoothly outside the 3 crisp center cards
  float rim = smoothstep(0.54, 0.96, dist);
  float blurAmt = pow(smoothstep(0.55, 1.0, dist), 1.35) * uLensStrength;

  vec2 radDir = length(pa) > 0.0001 ? normalize(pa) : vec2(1.0, 0.0);
  vec2 tanDir = vec2(-radDir.y, radDir.x);
  float az = atan(rot.y, rot.x);

  // Deep symmetrical S-fold wave (curls down on left, up on right)
  float wave = 0.72 * sin(2.0 * az) + 0.12 * sin(az);
  float cappedR = min(dist, 0.85);
  vec2 disp = tanDir * wave * rim * 0.70 * cappedR * uLensStrength;
  vec2 uvOffset = vec2(disp.x / aspect, disp.y);

  // Pronounced optical blur + RGB chromatic dispersion along refractive glass rims
  vec2 radUv = vec2(radDir.x / aspect, radDir.y);
  vec2 specSpan = uvOffset * (0.28 + 0.42 * blurAmt) + radUv * (0.036 * blurAmt);
  vec2 perpUv = vec2(-radDir.y / aspect, radDir.x) * (0.014 * blurAmt);

  if (length(uvOffset) < 0.00005 && blurAmt < 0.001) {
    vec4 base = texture2D(uScene, toPaddedUv(vUv));
    gl_FragColor = vec4(mix(BG_COLOR, base.rgb, outerFade), 1.0);
  } else {
    float rAcc = 0.0;
    float gAcc = 0.0;
    float bAcc = 0.0;
    float rW = 0.0;
    float gW = 0.0;
    float bW = 0.0;

    for (int i = 0; i < 16; i++) {
      float t = float(i) / 15.0;
      float sOff = t - 0.5;
      // Gentle cross-axis jitter across taps creates creamy optical glass blur
      float jitter = (mod(float(i), 2.0) - 0.5) * 2.0 * (0.35 + 0.65 * abs(sOff));
      vec2 sampleUv = toPaddedUv(vUv + uvOffset + specSpan * sOff + perpUv * jitter);
      vec4 tap = texture2D(uScene, clamp(sampleUv, 0.0, 1.0));

      float wr = exp(-pow((t - 0.08) / 0.36, 2.0));
      float wg = exp(-pow((t - 0.50) / 0.36, 2.0));
      float wb = exp(-pow((t - 0.92) / 0.36, 2.0));

      rAcc += tap.r * wr;
      gAcc += tap.g * wg;
      bAcc += tap.b * wb;
      rW += wr;
      gW += wg;
      bW += wb;
    }

    vec3 rgb = vec3(rAcc / max(rW, 0.0001), gAcc / max(gW, 0.0001), bAcc / max(bW, 0.0001));
    // Soft luminous glass diffusion at the outer curling edge
    float edgeSoft = smoothstep(0.0, 0.32, outerFade);
    vec3 finalRgb = mix(BG_COLOR, rgb, edgeSoft);
    gl_FragColor = vec4(finalRgb, 1.0);
  }

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

const CARD_ASPECT = 1.509
const PAD_RATIO = 0.52
const MAX_RT_PIXELS = 4_800_000

export function initHeroLens() {
  const stage = $('#hero-lens-stage')
  const canvas = $('#hero-lens-canvas')
  const fallbackImgs = [...document.querySelectorAll('#hero-lens-stage .hero-lens-fallback img')]
  if (!stage || !canvas || !fallbackImgs.length) return null

  const coverUrls = fallbackImgs.map((img) => img.getAttribute('src') || '')
  const count = coverUrls.length

  let renderer
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    })
  } catch {
    return null
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  renderer.setClearColor(0xf9f9f9, 1)

  const flatScene = new THREE.Scene()
  const flatCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
  flatCamera.position.z = 5
  const postScene = new THREE.Scene()
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
  postCamera.position.z = 1

  const sharedGeo = new THREE.PlaneGeometry(1, 1)
  const loader = new THREE.TextureLoader()
  const textures = []
  const materials = []
  const cardGroups = [] // 3 repeated copies x count

  const imageAspects = new Array(count).fill(1)

  for (let i = 0; i < count; i++) {
    const tex = loader.load(coverUrls[i], (loaded) => {
      if (loaded.image?.width && loaded.image?.height) {
        imageAspects[i] = loaded.image.width / loaded.image.height
        cardGroups.forEach((item) => {
          if (item.sourceIndex === i) item.material.uniforms.uImageAspect.value = imageAspects[i]
        })
        needsRender = true
      }
    })
    tex.colorSpace = THREE.SRGBColorSpace
    tex.minFilter = THREE.LinearFilter
    tex.magFilter = THREE.LinearFilter
    tex.generateMipmaps = false
    textures.push(tex)
  }

  for (let copy = 0; copy < 3; copy++) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: CARD_VERT,
        fragmentShader: CARD_FRAG,
        transparent: true,
        uniforms: {
          uMap: { value: textures[i] },
          uImageAspect: { value: imageAspects[i] },
          uPlaneAspect: { value: CARD_ASPECT },
          uAlpha: { value: reduced ? 1 : 0 },
        },
      })
      materials.push(mat)
      const mesh = new THREE.Mesh(sharedGeo, mat)
      mesh.frustumCulled = false
      flatScene.add(mesh)
      cardGroups.push({
        mesh,
        material: mat,
        copy,
        sourceIndex: i,
        globalIndex: copy * count + i,
      })
    }
  }

  let renderTarget = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: false,
    stencilBuffer: false,
  })
  renderTarget.texture.colorSpace = THREE.LinearSRGBColorSpace

  const postGeo = new THREE.PlaneGeometry(2, 2)
  const postMat = new THREE.ShaderMaterial({
    vertexShader: LENS_VERT,
    fragmentShader: LENS_FRAG,
    transparent: true,
    uniforms: {
      uScene: { value: renderTarget.texture },
      uViewport: { value: new THREE.Vector2(1, 1) },
      uPadding: { value: new THREE.Vector2(0, 0) },
      uLensStrength: { value: reduced ? 1 : 0 },
      uLensScale: { value: 1.24 },
    },
  })
  const postQuad = new THREE.Mesh(postGeo, postMat)
  postQuad.frustumCulled = false
  postScene.add(postQuad)

  stage.classList.add('webgl')

  // Layout metrics
  let vw = 1
  let vh = 1
  let padX = 0
  let padY = 0
  let cardW = 300
  let cardH = 200
  let gap = 14
  let step = 314
  let loopSpan = step * count

  // Carousel state & physics
  let targetX = 0
  let currentX = 0
  let velocity = 0
  let speedScale = 1
  let dragging = false
  let hovered = false
  let focused = false
  let prevClientX = 0
  let lastInteraction = performance.now()
  let snapPending = false
  let lastDragRelease = 0

  // Entrance timeline (wall-clock so background tab init never freezes invisible)
  const initTime = performance.now()
  const entranceStartDelay = 0.15

  // Lifecycle state
  let rafId = 0
  let inView = true
  let parentActive = true
  let disposed = false
  let needsRender = true
  let lastFrameTime = performance.now()

  function computeLayout() {
    const rect = stage.getBoundingClientRect()
    vw = Math.max(1, rect.width)
    vh = Math.max(1, rect.height)
    const isPhone = window.innerWidth <= 760
    gap = isPhone ? 10 : 14
    cardW = isPhone ? vw * 0.64 : Math.min(vw * 0.205, 470)
    cardH = Math.min(cardW / CARD_ASPECT, vh * (isPhone ? 0.44 : 0.76))
    cardW = cardH * CARD_ASPECT
    step = cardW + gap
    loopSpan = step * count

    padX = vw * PAD_RATIO
    padY = vh * PAD_RATIO

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    renderer.setPixelRatio(dpr)
    renderer.setSize(vw, vh, false)

    // Cap padded render target area to avoid excess GPU memory
    let rtW = Math.max(2, Math.round((vw + 2 * padX) * dpr))
    let rtH = Math.max(2, Math.round((vh + 2 * padY) * dpr))
    const pixels = rtW * rtH
    if (pixels > MAX_RT_PIXELS) {
      const k = Math.sqrt(MAX_RT_PIXELS / pixels)
      rtW = Math.max(2, Math.round(rtW * k))
      rtH = Math.max(2, Math.round(rtH * k))
    }
    renderTarget.setSize(rtW, rtH)

    flatCamera.left = -vw / 2 - padX
    flatCamera.right = vw / 2 + padX
    flatCamera.top = vh / 2 + padY
    flatCamera.bottom = -vh / 2 - padY
    flatCamera.updateProjectionMatrix()

    postMat.uniforms.uViewport.value.set(vw, vh)
    postMat.uniforms.uPadding.value.set(padX, padY)
    postMat.uniforms.uLensScale.value = isPhone ? 1.12 : 1.24
    needsRender = true
  }

  function snapToNearest() {
    targetX = Math.round(targetX / step) * step
    snapPending = false
  }

  function markInteraction() {
    lastInteraction = performance.now()
    needsRender = true
  }

  function shouldRun() {
    return !disposed && !document.hidden && inView && parentActive
  }

  function startLoop() {
    if (rafId || !shouldRun()) return
    lastFrameTime = performance.now()
    rafId = requestAnimationFrame(tick)
  }

  function stopLoop() {
    if (!rafId) return
    cancelAnimationFrame(rafId)
    rafId = 0
  }

  // Input handlers
  const onPointerEnter = (e) => {
    if (e.pointerType === 'mouse') hovered = true
  }
  const onPointerLeave = () => {
    hovered = false
  }
  const onFocus = () => {
    focused = true
  }
  const onBlur = () => {
    focused = false
  }
  const onPointerDown = (e) => {
    if (e.button !== 0) return
    dragging = true
    snapPending = false
    velocity = 0
    prevClientX = e.clientX
    canvas.setPointerCapture(e.pointerId)
    stage.classList.add('dragging')
    markInteraction()
    startLoop()
  }
  const onPointerMove = (e) => {
    if (!dragging) return
    const dx = prevClientX - e.clientX
    prevClientX = e.clientX
    targetX += dx
    if (reduced) currentX = targetX
    velocity = dx
    markInteraction()
  }
  const onPointerEnd = (e) => {
    if (!dragging) return
    dragging = false
    stage.classList.remove('dragging')
    if (canvas.hasPointerCapture?.(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId)
    }
    if (!reduced) {
      snapPending = true
      lastDragRelease = performance.now()
    } else {
      snapToNearest()
      currentX = targetX
    }
    markInteraction()
  }
  const onWheel = (e) => {
    const absX = Math.abs(e.deltaX)
    const absY = Math.abs(e.deltaY)
    if (absX < 0.5 && absY < 0.5) return
    // Always consume horizontal wheel; allow vertical page scroll while gently coupling horizontal drift
    if (absX >= absY) {
      e.preventDefault()
      targetX += e.deltaX * 0.9
    } else if (e.shiftKey) {
      e.preventDefault()
      targetX += e.deltaY * 0.9
    } else {
      targetX += e.deltaY * 0.28
    }
    if (reduced) currentX = targetX
    snapPending = false
    markInteraction()
    startLoop()
  }
  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      targetX = Math.round(targetX / step) * step + step
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      targetX = Math.round(targetX / step) * step - step
    } else if (e.key === 'Home') {
      e.preventDefault()
      targetX = 0
    } else {
      return
    }
    velocity = 0
    snapPending = false
    if (reduced) currentX = targetX
    markInteraction()
    startLoop()
  }
  const onVisibilityChange = () => {
    if (shouldRun()) startLoop()
    else stopLoop()
  }
  const onParentMessage = (e) => {
    if (e.origin !== window.location.origin) return
    if (e.data && typeof e.data === 'object' && typeof e.data.active === 'boolean') {
      parentActive = e.data.active
      if (shouldRun()) startLoop()
      else stopLoop()
    }
  }

  canvas.addEventListener('pointerenter', onPointerEnter)
  canvas.addEventListener('pointerleave', onPointerLeave)
  canvas.addEventListener('focus', onFocus)
  canvas.addEventListener('blur', onBlur)
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerEnd)
  canvas.addEventListener('pointercancel', onPointerEnd)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  canvas.addEventListener('keydown', onKeyDown)
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('message', onParentMessage)

  const ro = new ResizeObserver(() => {
    computeLayout()
    renderFrame(0.016, performance.now())
  })
  ro.observe(stage)

  const io = new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting
      if (shouldRun()) startLoop()
      else stopLoop()
    },
    { rootMargin: '120px 0px' },
  )
  io.observe(stage)

  function renderFrame(dt, now) {
    const frames = dt * 60

    if (!reduced) {
      const elapsed = (now - initTime) / 1000
      const tIntro = Math.max(0, elapsed - entranceStartDelay)
      const lensT = clamp((tIntro - 0.35) / 0.7, 0, 1)
      postMat.uniforms.uLensStrength.value = 1 - Math.pow(1 - lensT, 3)

      // Drag release inertia & 120ms snap to nearest card
      if (!dragging) {
        if (Math.abs(velocity) > 0.05) {
          targetX += velocity * frames
          velocity *= Math.pow(0.865, frames)
        } else {
          velocity = 0
        }
        if (snapPending && now - lastDragRelease >= 120 && Math.abs(velocity) < 1.8) {
          snapToNearest()
        }
        // Gentle idle drift after 1.8s idle (0.48px per 60Hz frame)
        if (!hovered && !focused && !snapPending && now - lastInteraction >= 1800) {
          targetX += 0.48 * frames
        }
      }

      const easeAlpha = 1 - Math.pow(1 - 0.09, frames)
      const prevCur = currentX
      currentX += (targetX - currentX) * easeAlpha

      // Speed-coupled subtle shrink up to 7% as speed approaches 60px/frame
      const pxPerFrame = Math.abs(currentX - prevCur) / Math.max(frames, 0.001)
      const desiredScale = 1 - 0.07 * clamp(pxPerFrame / 60, 0, 1)
      const rate = desiredScale < speedScale ? 0.25 : 0.06
      const scaleAlpha = 1 - Math.pow(1 - rate, frames)
      speedScale += (desiredScale - speedScale) * scaleAlpha
    } else {
      postMat.uniforms.uLensStrength.value = 1
      currentX = targetX
      speedScale = 1
    }

    // Centered modular wrapping across 3 repeated copies
    const wrappedBase = ((currentX % loopSpan) + loopSpan) % loopSpan
    const tIntro = reduced ? 10 : Math.max(0, (now - initTime) / 1000 - entranceStartDelay)

    for (let idx = 0; idx < cardGroups.length; idx++) {
      const item = cardGroups[idx]
      const baseSlot = (item.copy - 1) * loopSpan + item.sourceIndex * step - wrappedBase
      // Center modularly around 0 across 3 copies (-1.5*loopSpan .. +1.5*loopSpan)
      let x = baseSlot
      const total3 = loopSpan * 3
      x = (((x + total3 * 0.5) % total3) + total3) % total3 - total3 * 0.5

      let yOffset = 0
      let heightMul = 1
      let alpha = 1
      if (!reduced && tIntro < 1.6) {
        const distFromCenter = Math.abs(x) / Math.max(step, 1)
        const stagger = clamp(distFromCenter * 0.055, 0, 0.35)
        const riseT = clamp((tIntro - stagger) / 0.52, 0, 1)
        const easeOut = 1 - Math.pow(1 - riseT, 3)
        yOffset = -(1 - easeOut) * (cardH * 0.36)
        alpha = easeOut
        const growT = clamp((tIntro - stagger - 0.14) / 0.56, 0, 1)
        heightMul = 0.72 + 0.28 * (1 - Math.pow(1 - growT, 3))
      }

      const finalW = cardW * speedScale
      const finalH = cardH * speedScale * heightMul
      item.mesh.position.set(x, yOffset, 0)
      item.mesh.scale.set(finalW, finalH, 1)
      item.material.uniforms.uPlaneAspect.value = finalW / Math.max(finalH, 1)
      item.material.uniforms.uAlpha.value = alpha
    }

    // Pass 1: flat strip into padded render target
    renderer.setRenderTarget(renderTarget)
    renderer.clear()
    renderer.render(flatScene, flatCamera)

    // Pass 2: fullscreen liquid-glass refraction & 12-tap RGB dispersion shader
    renderer.setRenderTarget(null)
    renderer.clear()
    renderer.render(postScene, postCamera)
    needsRender = false
  }

  function tick(now) {
    rafId = 0
    if (!shouldRun()) return
    const dt = Math.min(Math.max((now - lastFrameTime) / 1000, 0.0001), 0.05)
    lastFrameTime = now
    renderFrame(dt, now)
    if (!reduced || needsRender) {
      rafId = requestAnimationFrame(tick)
    }
  }

  function dispose() {
    if (disposed) return
    disposed = true
    stopLoop()
    ro.disconnect()
    io.disconnect()
    canvas.removeEventListener('pointerenter', onPointerEnter)
    canvas.removeEventListener('pointerleave', onPointerLeave)
    canvas.removeEventListener('focus', onFocus)
    canvas.removeEventListener('blur', onBlur)
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointermove', onPointerMove)
    canvas.removeEventListener('pointerup', onPointerEnd)
    canvas.removeEventListener('pointercancel', onPointerEnd)
    canvas.removeEventListener('wheel', onWheel)
    canvas.removeEventListener('keydown', onKeyDown)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    window.removeEventListener('message', onParentMessage)
    sharedGeo.dispose()
    postGeo.dispose()
    postMat.dispose()
    materials.forEach((m) => m.dispose())
    textures.forEach((t) => t.dispose())
    renderTarget.dispose()
    renderer.dispose()
  }

  window.addEventListener('pagehide', dispose, { once: true })

  computeLayout()
  renderFrame(0.016, performance.now())
  startLoop()

  return { dispose }
}
