import { $, all, clamp, reduced, tr, mobile } from './helpers.js'
import { carousel } from './carousel.js'
import { initReel3D } from './reel3d.js'
import { drawDots } from './particles.js'

function typewriter(selector, words, delay) {
  const target = $(selector)
  target.textContent = words[0]
  if (reduced) return
  let i = 0,
    erasing = true,
    timer
  function tick() {
    const next = target.textContent.length + (erasing ? -1 : 1)
    target.textContent = words[i].slice(0, next)
    let wait = erasing ? 52 : 99
    if (!next) {
      erasing = false
      i = (i + 1) % words.length
      wait = 120
    } else if (next === words[i].length) {
      erasing = true
      wait = 1450
    }
    timer = setTimeout(tick, wait)
  }
  new IntersectionObserver(([entry]) => {
    clearTimeout(timer)
    if (entry.isIntersecting) timer = setTimeout(tick, delay)
  }).observe(target.parentElement)
}

typewriter(
  '#hero-word',
  tr(['Launch.', 'Website.', 'App.', 'SaaS.', 'Dashboard.'], ['lanzamiento.', 'sitio web.', 'app.', 'SaaS.', 'panel.']),
  3340,
)
typewriter(
  '#name',
  ['IMB Studio', tr('product designers', 'diseñadores de producto'), tr('your tech partner', 'tu equipo digital')],
  2100,
)
typewriter(
  '#cta-word',
  tr(['launch it.', 'design it.', 'build it.'], ['lanzarla.', 'diseñarla.', 'crearla.']),
  1650,
)

const started = performance.now()
const hero = carousel('#showcase', true)
const reel3d = initReel3D()
const reel = reel3d || carousel('#reel', false)
const stages = all('.step').map((el) => [Number(el.dataset.x), Number(el.dataset.y)])
const path = $('.route path'),
  tip = $('.route circle'),
  length = path.getTotalLength()
const stepNodes = all('.step')

// Progress follows the vertical position of the route, including two loops.
const milestones = [[0, 0]]
let last = 0
for (const [x, y] of [...stages, [490, 1271], [720, 1420], [1010, 1380]]) {
  let distance = Infinity,
    best = 0
  for (let l = last; l <= length; l += 5) {
    const p = path.getPointAtLength(l)
    const d = Math.hypot(p.x - x, p.y - y)
    if (d < distance) {
      distance = d
      best = l
    } else if (distance < 4) break
  }
  last = best
  milestones.push([y, best])
}
milestones.at(-2)[0] = 1500
milestones.at(-1)[0] = 1600
path.style.strokeDasharray = length

function route() {
  const rect = $('.journey').getBoundingClientRect()
  const y = reduced ? 1600 : clamp(((0.65 * innerHeight - rect.top) / rect.height) * 1440, 0, 1600)
  let index = milestones.findIndex(([height]) => height >= y)
  index = Math.max(1, index)
  const [start, a] = milestones[index - 1],
    [end, b] = milestones[index]
  const distance = a + ((b - a) * (y - start)) / (end - start)
  path.style.strokeDashoffset = length - distance
  const point = path.getPointAtLength(distance)
  tip.setAttribute('cx', point.x)
  tip.setAttribute('cy', point.y)
  stepNodes.forEach((step, i) => step.classList.toggle('visible', distance > milestones[i + 1][1] - 34))
}

// Badge pendulum. Keep the photo closer to vertical than the strap.
const badge = $('#badge'),
  hanger = $('#hanger')
let angle = 0,
  speed = 0,
  dragging = false,
  initialX = 0,
  initialAngle = 0,
  swung = false
badge.onpointerdown = (e) => {
  badge.setPointerCapture(e.pointerId)
  dragging = true
  initialX = e.clientX
  initialAngle = angle
  speed = 0
}
badge.onpointermove = (e) => {
  if (!dragging) return
  const next = clamp(
    initialAngle - ((e.clientX - initialX) / innerWidth) * 460,
    mobile.matches ? -29 : -62,
    62,
  )
  speed = clamp((next - angle) * 0.7, -6, 6)
  angle = next
}
badge.onpointerup = badge.onpointercancel = () => (dragging = false)

function pendulum(dt, delta) {
  const y = hanger.getBoundingClientRect().top
  if (y > innerHeight || y < -innerWidth * 0.6) {
    swung = false
    return
  }
  const k = dt / 16.67
  if (!swung && !reduced) {
    speed = 3.7
    swung = true
  }
  if (!dragging) {
    if (!reduced) speed += clamp(delta * 0.003, -0.3, 0.3)
    speed = (speed - angle * 0.016 * k) * Math.pow(0.944, k)
    angle = clamp(angle + speed * k, -66, 66)
  }
  hanger.style.transform = 'rotate(' + angle + 'deg)'
  badge.style.transform = 'rotate(' + (-0.82 * angle + speed * 0.6) + 'deg)'
}

const statement = $('#support h2')
const statementWords = []
;[...statement.childNodes].forEach((node) => {
  const isAccent = node.nodeType === 1 && node.classList.contains('accent')
  const text = (node.textContent || '').trim().replace(/\s+/g, ' ')
  if (!text) return
  text.split(' ').forEach((word) => {
    statementWords.push(isAccent ? '<span class="accent">' + word + '</span>' : '<span>' + word + '</span>')
  })
})
statement.innerHTML = statementWords.join(' ')
const words = all('#support h2 span')

const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.remove('waiting')
        revealObserver.unobserve(entry.target)
      }
    })
  },
  { rootMargin: '0px 0px -4%' },
)
if (!reduced)
  all('.reveal').forEach((el) => {
    el.classList.add('waiting')
    revealObserver.observe(el)
  })

const panels = [$('#reviews'), $('#contact')]
const scrollBar = $('#scroll-bar')
let lastTime = performance.now(),
  lastScroll = scrollY,
  refresh = true

addEventListener('resize', () => (refresh = true))
new ResizeObserver(() => (refresh = true)).observe($('main'))

function animate(t) {
  const dt = clamp(t - lastTime, 0, 40)
  const delta = scrollY - lastScroll
  lastTime = t
  lastScroll = scrollY
  hero(dt, delta, t - started)
  reel(dt, delta, t)
  pendulum(dt, delta)
  drawDots()
  if (delta || refresh) {
    refresh = false
    route()
    if (scrollBar) {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight)
      scrollBar.style.transform = 'scaleX(' + clamp(scrollY / maxScroll) + ')'
    }
    $('header').classList.toggle('hide', $('footer').getBoundingClientRect().top < innerHeight * 0.53)
    if (!reduced) {
      panels.forEach((panel) => {
        const top = panel.getBoundingClientRect().top
        panel.style.scale = 0.8 + 0.2 * clamp((innerHeight - top) / (innerHeight * 0.77))
      })
      const top = statement.getBoundingClientRect().top
      const n = clamp((innerHeight * 0.88 - top) / (innerHeight * 0.49)) * words.length
      words.forEach((s, i) => {
        s.style.color = i < n ? (s.classList.contains('accent') ? 'var(--green)' : 'var(--ink)') : '#cfd1ca'
      })
    }
  }
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)
