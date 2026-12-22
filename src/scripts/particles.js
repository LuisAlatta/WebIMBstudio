import { $, clamp } from './helpers.js'

const canvas = $('#dots')
const ctx = canvas.getContext('2d')
const COLS = 228
const ROWS = 52
let points = []
let pointer = null
let dirty = true
let energy = 0

function createDots() {
  const mask = document.createElement('canvas')
  const pen = mask.getContext('2d')
  mask.width = COLS
  mask.height = ROWS
  pen.clearRect(0, 0, COLS, ROWS)
  pen.fillStyle = '#fff'
  pen.font = '700 84px "Geist", "Inter", Arial, sans-serif'
  const text = 'imb studio'
  const m = pen.measureText(text)
  const textW = m.actualBoundingBoxRight + m.actualBoundingBoxLeft
  const textH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
  const padX = 2
  const padY = 2
  const sx = (COLS - padX * 2) / textW
  const sy = (ROWS - padY * 2) / textH
  pen.save()
  pen.scale(sx, sy)
  pen.fillText(text, padX / sx + m.actualBoundingBoxLeft, padY / sy + m.actualBoundingBoxAscent)
  pen.restore()

  const raw = pen.getImageData(0, 0, COLS, ROWS).data
  points = []
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const alpha = raw[(y * COLS + x) * 4 + 3]
      if (alpha > 96) {
        points.push({ x: x + 0.5, y: y + 0.5, dx: 0, dy: 0 })
      }
    }
  }

  const dpr = Math.min(devicePixelRatio || 1, 2)
  canvas.width = Math.max(1, Math.round(canvas.offsetWidth * dpr))
  canvas.height = Math.max(1, Math.round(canvas.offsetHeight * dpr))
  ctx.setTransform(canvas.width / COLS, 0, 0, canvas.height / ROWS, 0, 0)
  dirty = true
}

createDots()
document.fonts?.ready?.then(createDots)
addEventListener('resize', createDots)

canvas.onpointermove = (e) => {
  const rect = canvas.getBoundingClientRect()
  pointer = [((e.clientX - rect.left) * COLS) / rect.width, ((e.clientY - rect.top) * ROWS) / rect.height]
  energy = 1
}
canvas.onpointerleave = canvas.onpointercancel = () => {
  pointer = null
  energy = 1
}

export function drawDots() {
  if (!dirty && energy < 0.001) return
  dirty = false
  ctx.clearRect(0, 0, COLS, ROWS)
  energy *= 0.94
  const radius = 0.37
  for (const p of points) {
    const x = pointer ? p.x - pointer[0] : 0
    const y = pointer ? p.y - pointer[1] : 0
    const d = Math.sqrt(x * x + y * y) + 0.001
    const force = pointer ? Math.pow(clamp(1 - d / 18), 2) : 0
    p.dx += ((x / d) * 7.5 * force - p.dx) * 0.16
    p.dy += ((y / d) * 7.5 * force - p.dy) * 0.16
    const c = Math.min(1, (Math.abs(p.dx) + Math.abs(p.dy)) * 0.24)
    ctx.fillStyle =
      c < 0.015
        ? '#f0f1ec'
        : 'rgb(' + Math.round(240 - 9 * c) + ',' + Math.round(241 + 14 * c) + ',' + Math.round(236 - 199 * c) + ')'
    ctx.beginPath()
    ctx.arc(p.x + p.dx, p.y + p.dy, radius, 0, Math.PI * 2)
    ctx.fill()
  }
}
