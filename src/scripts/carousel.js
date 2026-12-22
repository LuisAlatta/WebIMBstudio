import { $, mobile, reduced, clamp } from './helpers.js'
// Each carousel uses a circular layout so dragging never hits an edge.
export function carousel(selector, hero) {
  const root = $(selector)
  let offset = 0,
    velocity = 0,
    start = 0,
    previous = 0,
    drag = false,
    moved = false,
    hover = false
  const spacing = () => (mobile.matches ? (hero ? 44 : 51) : hero ? 14.82 : 24.8)

  const cards = [...root.querySelectorAll('button')]
  root.addEventListener('click', (e) => {
    if (moved && e.detail) e.preventDefault()
  })
  root.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.preventDefault()
    velocity = 0
    offset = (Math.round(offset / spacing()) + (e.key === 'ArrowRight' ? 1 : -1)) * spacing()
    delete root.dataset.ready
    const center = (hero ? 3 : 2) + Math.round(offset / spacing())
    const target = cards[((center % cards.length) + cards.length) % cards.length]
    cards.forEach((c) => (c.tabIndex = c === target ? 0 : -1))
    target.style.visibility = 'visible'
    target.focus({ preventScroll: true })
  })
  root.onpointerenter = (e) => (hover = e.pointerType === 'mouse')
  root.onpointerleave = () => (hover = false)
  root.onpointerdown = (e) => {
    if (e.button !== 0) return
    drag = true
    moved = false
    velocity = 0
    previous = start = e.clientX
    e.target.setPointerCapture(e.pointerId)
  }
  root.onpointermove = (e) => {
    if (!drag) return
    if (Math.abs(e.clientX - start) > 4) moved = true
    velocity = ((previous - e.clientX) / root.clientWidth) * 100
    offset += velocity
    previous = e.clientX
  }
  root.onpointerup = root.onpointercancel = () => {
    drag = false
    delete root.dataset.ready
  }
  return (dt, delta, t) => {
    const rect = root.getBoundingClientRect()
    if (rect.bottom < 0 || rect.top > innerHeight) return
    if (reduced && !drag && root.dataset.ready === String(innerWidth)) return
    if (reduced) root.dataset.ready = String(innerWidth)
    const step = spacing(),
      span = step * cards.length
    const focused = root.matches(':has(:focus-visible)')
    if (!drag && !reduced && !focused) {
      velocity *= Math.pow(0.92, dt / 16.67)
      offset +=
        (velocity * dt) / 16.67 +
        (hover ? 0 : hero ? (t < 3650 ? 0 : dt * 0.00355) : dt * 0.0047) +
        (delta / innerWidth) * (hero ? 92 : 18)
    }
    cards.forEach((card, i) => {
      const x = (((((i - (hero ? 3 : 2)) * step - offset + span / 2) % span) + span) % span) - span / 2
      card.style.transform = 'translateX(calc(-50% + ' + x + 'vw))'
      card.style.visibility = Math.abs(x) > 50 + step / 2 ? 'hidden' : 'visible'
      if (!focused) {
        const stop = x >= -step / 2 && x < step / 2 ? 0 : -1
        if (card.tabIndex !== stop) card.tabIndex = stop
      }
      if (hero) {
        const inset = (d) => clamp((Math.abs(d) - step / 2) / 46) * 21
        const l = inset(x - step / 2),
          r = inset(x + step / 2)
        card.style.clipPath =
          'polygon(0 ' + l + '%,100% ' + r + '%,100% ' + (100 - r) + '%,0 ' + (100 - l) + '%)'
        card.style.filter = 'blur(' + Math.max(0, Math.abs(x) - 32) * 0.011 + 'vw)'
      }
    })
  }
}
