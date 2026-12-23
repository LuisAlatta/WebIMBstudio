import { $, clamp, mobile, reduced } from './helpers.js'

const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

const FRAG = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform float u_offset;
uniform float u_repeat;
uniform vec3 u_bg;

void main() {
  float sx = v_uv.x * 2.0 - 1.0;
  float sy = v_uv.y * 2.0 - 1.0;
  float ax = abs(sx);

  // Flat center band, concave cylindrical flare at both left & right edges
  float e = clamp((ax - 0.55) / 0.45, 0.0, 1.0);
  float curve = pow(e, 2.05);
  float halfH = 0.60 + 0.39 * curve;

  float vy = sy / halfH;
  float av = abs(vy);
  if (av > 1.01) {
    gl_FragColor = vec4(u_bg, 0.0);
    return;
  }

  // Soft anti-aliased top/bottom edge (crisp in center, gently feathered on flared edges)
  float feather = mix(0.006, 0.048, curve);
  float vAlpha = 1.0 - smoothstep(1.0 - feather, 1.005, av);

  // Perspective foreshortening along the curved walls
  float warpedX = sign(sx) * (ax - 0.13 * pow(e, 2.2));
  float baseU = warpedX * 0.5 * u_repeat + u_offset;
  float texV = vy * 0.5 + 0.5;

  // Directional horizontal lens blur along curved outer wings
  float blur = pow(e, 1.8) * 0.028;
  vec3 col = vec3(0.0);
  if (blur < 0.0005) {
    col = texture2D(u_tex, vec2(fract(baseU), texV)).rgb;
  } else {
    float w0 = 0.227027;
    float w1 = 0.194595;
    float w2 = 0.121622;
    float w3 = 0.054054;
    float w4 = 0.016216;
    col += texture2D(u_tex, vec2(fract(baseU), texV)).rgb * w0;
    col += texture2D(u_tex, vec2(fract(baseU - blur * 0.25), texV)).rgb * w1;
    col += texture2D(u_tex, vec2(fract(baseU + blur * 0.25), texV)).rgb * w1;
    col += texture2D(u_tex, vec2(fract(baseU - blur * 0.55), texV)).rgb * w2;
    col += texture2D(u_tex, vec2(fract(baseU + blur * 0.55), texV)).rgb * w2;
    col += texture2D(u_tex, vec2(fract(baseU - blur * 0.85), texV)).rgb * w3;
    col += texture2D(u_tex, vec2(fract(baseU + blur * 0.85), texV)).rgb * w3;
    col += texture2D(u_tex, vec2(fract(baseU - blur * 1.15), texV)).rgb * w4;
    col += texture2D(u_tex, vec2(fract(baseU + blur * 1.15), texV)).rgb * w4;
  }

  // Smooth fade into page paper background at extreme left/right edges
  float hAlpha = 1.0 - smoothstep(0.75, 1.0, ax);
  float alpha = vAlpha * hAlpha;
  vec3 outCol = mix(u_bg, col, alpha);
  gl_FragColor = vec4(outCol, 1.0);
}
`

export function initReel3D() {
  const stage = $('#reel-stage')
  const canvas = $('#reel-canvas')
  const fallbackBtns = [...document.querySelectorAll('#reel button')]
  if (!stage || !canvas || !fallbackBtns.length) return () => {}

  const gl = canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'high-performance' })
  if (!gl) return null

  function compile(type, source) {
    const sh = gl.createShader(type)
    gl.shaderSource(sh, source)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null
    return sh
  }

  const vs = compile(gl.VERTEX_SHADER, VERT)
  const fs = compile(gl.FRAGMENT_SHADER, FRAG)
  if (!vs || !fs) return null

  const prog = gl.createProgram()
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null

  gl.useProgram(prog)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
  const aPos = gl.getAttribLocation(prog, 'a_pos')
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

  const uOffset = gl.getUniformLocation(prog, 'u_offset')
  const uRepeat = gl.getUniformLocation(prog, 'u_repeat')
  const uBg = gl.getUniformLocation(prog, 'u_bg')
  gl.uniform3f(uBg, 249 / 255, 249 / 255, 249 / 255)

  const count = fallbackBtns.length
  const atlasW = 4096
  const atlasH = 384
  const atlas = document.createElement('canvas')
  atlas.width = atlasW
  atlas.height = atlasH
  const actx = atlas.getContext('2d')
  actx.imageSmoothingEnabled = true
  actx.imageSmoothingQuality = 'high'

  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

  let texReady = false
  const items = fallbackBtns.map((btn) => ({
    btn,
    src: btn.querySelector('img')?.getAttribute('src') || '',
    img: null,
  }))

  function drawAtlas() {
    actx.fillStyle = '#f9f9f9'
    actx.fillRect(0, 0, atlasW, atlasH)
    const slotW = atlasW / count
    const gap = 14
    const cardW = slotW - gap
    items.forEach((item, i) => {
      const x = i * slotW + gap * 0.5
      if (!item.img || !item.img.complete || !item.img.naturalWidth) {
        actx.fillStyle = '#eceee9'
        actx.fillRect(x, 0, cardW, atlasH)
        return
      }
      const iw = item.img.naturalWidth
      const ih = item.img.naturalHeight
      const scale = Math.max(cardW / iw, atlasH / ih)
      const sw = cardW / scale
      const sh = atlasH / scale
      const sx = (iw - sw) * 0.5
      const sy = (ih - sh) * 0.5
      actx.drawImage(item.img, sx, sy, sw, sh, x, 0, cardW, atlasH)
    })
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas)
    texReady = true
  }

  drawAtlas()
  items.forEach((item) => {
    const im = new Image()
    im.decoding = 'async'
    im.onload = () => {
      item.img = im
      drawAtlas()
    }
    im.src = item.src
  })

  stage.classList.add('webgl')

  let offset = 0.08
  let velocity = 0
  let drag = false
  let moved = false
  let hover = false
  let startX = 0
  let prevX = 0

  const repeatSpan = () => (mobile.matches ? 0.2 : 0.36)

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr))
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      gl.viewport(0, 0, w, h)
    }
  }
  resize()
  addEventListener('resize', resize)

  stage.onpointerenter = (e) => (hover = e.pointerType === 'mouse')
  stage.onpointerleave = () => (hover = false)
  stage.onpointerdown = (e) => {
    if (e.button !== 0) return
    drag = true
    moved = false
    velocity = 0
    startX = prevX = e.clientX
    stage.classList.add('dragging')
    stage.setPointerCapture(e.pointerId)
  }
  stage.onpointermove = (e) => {
    if (!drag) return
    if (Math.abs(e.clientX - startX) > 5) moved = true
    const dx = ((prevX - e.clientX) / Math.max(1, stage.clientWidth)) * repeatSpan()
    velocity = dx
    offset += dx
    prevX = e.clientX
  }
  stage.onpointerup = stage.onpointercancel = (e) => {
    if (!drag) return
    drag = false
    stage.classList.remove('dragging')
    if (!moved && e.type === 'pointerup') {
      const rect = stage.getBoundingClientRect()
      const sx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const ax = Math.abs(sx)
      const edge = clamp((ax - 0.55) / 0.45, 0, 1)
      const warped = Math.sign(sx) * (ax - 0.13 * Math.pow(edge, 2.2))
      const u = (((warped * 0.5 * repeatSpan() + offset) % 1) + 1) % 1
      const idx = Math.min(count - 1, Math.floor(u * count))
      items[idx]?.btn.click()
    }
  }

  return (dt, delta) => {
    const rect = stage.getBoundingClientRect()
    if (rect.bottom < -100 || rect.top > innerHeight + 100) return
    resize()
    if (!texReady) return
    if (!drag && !reduced) {
      velocity *= Math.pow(0.92, dt / 16.67)
      offset += (velocity * dt) / 16.67 + (hover ? 0 : dt * 0.000018) + (delta / innerWidth) * 0.075
    }
    gl.useProgram(prog)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.uniform1f(uOffset, offset)
    gl.uniform1f(uRepeat, repeatSpan())
    gl.drawArrays(gl.TRIANGLES, 0, 6)
  }
}
