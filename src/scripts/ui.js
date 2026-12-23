import { $, all, clamp, reduced, tr } from './helpers.js'

setTimeout(() => $('.loader')?.remove(), reduced ? 0 : 2200)

const menu = $('.menu')
const navTrack = $('.nav-track')
const navIndicator = $('.nav-indicator')
const links = all('nav a')
const sections = links.map((a) => $(a.hash))
let selected = -1
let navLockUntil = 0
let navLockTimer

function positionIndicator(index, animate = true) {
  if (!navTrack || !navIndicator) return
  const active = links[index]
  if (!active) return
  const trackRect = navTrack.getBoundingClientRect()
  const linkRect = active.getBoundingClientRect()
  if (!trackRect.width || !linkRect.width) return
  const x = linkRect.left - trackRect.left - navTrack.clientLeft
  const y = linkRect.top - trackRect.top - navTrack.clientTop
  navIndicator.classList.toggle('is-animating', animate && !reduced)
  if (!animate) void navIndicator.offsetWidth
  navIndicator.style.width = `${linkRect.width}px`
  navIndicator.style.height = `${linkRect.height}px`
  navIndicator.style.transform = `translate3d(${x}px, ${y}px, 0)`
  navIndicator.classList.add('is-ready')
}

function setActiveNav(index, animate = true) {
  const changed = index !== selected
  selected = index
  links.forEach((link, i) => {
    const active = i === index
    link.classList.toggle('current', active)
    if (active) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  })
  positionIndicator(index, animate && changed)
}

function releaseNavLock() {
  navLockUntil = 0
  clearTimeout(navLockTimer)
}

function showMenu(open) {
  menu.setAttribute('aria-expanded', open)
  $('header').classList.toggle('open', open)
  if (open) requestAnimationFrame(() => positionIndicator(Math.max(0, selected), false))
}
menu.onclick = () => showMenu(!$('header').classList.contains('open'))
$('#language').onclick = () => {
  $('#choices').hidden = !$('#choices').hidden
  $('#language').setAttribute('aria-expanded', !$('#choices').hidden)
}

function updateNavigation(animate = true) {
  if (Date.now() < navLockUntil) return
  const y = Math.min(innerHeight * 0.33, 260)
  const index = Math.max(
    0,
    sections.findLastIndex((s) => s.getBoundingClientRect().top <= y),
  )
  if (index === selected) return
  setActiveNav(index, animate)
}

function lockAndSelectNav(index) {
  if (!reduced) {
    navLockUntil = Date.now() + 1400
    clearTimeout(navLockTimer)
    navLockTimer = setTimeout(() => {
      releaseNavLock()
      updateNavigation(true)
    }, 1450)
  }
  setActiveNav(index, true)
}

links.forEach((link, index) => {
  link.addEventListener('click', () => lockAndSelectNav(index))
})
$('.brand')?.addEventListener('click', () => lockAndSelectNav(0))

addEventListener('scrollend', () => {
  if (navLockUntil) {
    releaseNavLock()
    updateNavigation(true)
  }
})
addEventListener('wheel', releaseNavLock, { passive: true })
addEventListener('touchstart', releaseNavLock, { passive: true })
addEventListener('keydown', (e) => {
  if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key)) {
    releaseNavLock()
  }
})
addEventListener('scroll', () => updateNavigation(true), { passive: true })
addEventListener('resize', () => {
  updateNavigation(false)
  positionIndicator(Math.max(0, selected), false)
})
if (navTrack) {
  new ResizeObserver(() => positionIndicator(Math.max(0, selected), false)).observe(navTrack)
}
document.fonts?.ready?.then(() => positionIndicator(Math.max(0, selected), false))
updateNavigation(false)
requestAnimationFrame(() => positionIndicator(Math.max(0, selected), false))

all('#choices a').forEach((link) => {
  link.addEventListener('click', () => {
    const section = all('main section').findLast((s) => s.getBoundingClientRect().top <= innerHeight * 0.38)
    link.hash = section?.id || 'home'
  })
})

document.addEventListener('click', (e) => {
  if (!e.target.closest('.languages')) {
    $('#choices').hidden = true
    $('#language').setAttribute('aria-expanded', 'false')
  }
  if (!e.target.closest('.menu')) showMenu(false)
  const project = e.target.closest('[data-project]')
  if (project && !e.defaultPrevented) study(Number(project.dataset.project))
  if (!e.target.closest('form') && e.target.closest('.call,.booking')) contact(true)
  if (e.target.closest('.message')) contact(false)
})

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    showMenu(false)
    if (!$('#choices').hidden) $('#language').click()
    if (!$('aside').hidden) toggleChat(false)
  }
})

const projects = JSON.parse($('#project-data').textContent)
const photo = (id) => '/assets/' + id + '.webp'
const arrow = '<svg aria-hidden="true"><use href="#arrow"/></svg>'
const extArrow = '<svg class="ext-arrow" aria-hidden="true"><use href="#arrow-up-right"/></svg>'

const call = '<span>' + tr('Book a free call', 'Agenda una llamada') + '</span><b>' + arrow + '</b>'
const tags = (list) =>
  '<div class="tags">' +
  list
    .split('|')
    .map((s) => '<span class="' + (s.toLowerCase().includes('chatbot') ? 'highlight' : '') + '">' + s + '</span>')
    .join('') +
  '</div>'

// Shared project and detail views
const dialog = $('dialog')
function show(html) {
  $('#detail').innerHTML = html
  $('#detail h2').id = 'modal-title'
  if (!dialog.open) dialog.showModal()
  $('#detail').scrollTop = 0
  $('dialog .close').focus({ preventScroll: true })
}
$('dialog .close').onclick = () => dialog.close()
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) dialog.close()
  const card = e.target.closest('[data-case]')
  if (card) study(Number(card.dataset.case))
})

function detail(title, subtitle, description, labels = '', url = '') {
  show(
    '<small>' +
      subtitle +
      '</small><h2>' +
      title +
      '</h2><p>' +
      description +
      '</p>' +
      (url
        ? '<div class="modal-meta">' +
          (labels ? tags(labels) : '') +
          '<a class="visit-btn" href="' +
          url +
          '" target="_blank" rel="noopener noreferrer"><span>' +
          tr('Visit website', 'Visitar sitio web') +
          '</span>' +
          arrow +
          '</a></div>'
        : (labels ? tags(labels) : '') +
          '<div class="modal-actions"><button class="call">' +
          call +
          '</button></div>'),
  )
}

function study(id) {
  const { title, category, images, description, tags: itemTags, url } = projects[id]
  detail(title, category, description, itemTags.join('|'), url)
  $('#detail').insertAdjacentHTML(
    'beforeend',
    '<img src="' +
      photo(images[2]) +
      '" alt="' +
      title +
      '"><div class="grid">' +
      images
        .slice(0, 2)
        .map((i) => '<img alt="" src="' + photo(i) + '">')
        .join('') +
      '</div>',
  )
}

$('#view-all').onclick = () =>
  show(
    '<small>IMB Studio</small><h2>' +
      tr('All projects', 'Todos los proyectos') +
      '</h2><div class="grid">' +
      projects
        .map(
          ({ title, images }, i) =>
            '<button data-case="' +
            i +
            '"><img src="' +
            photo(images[2]) +
            '" alt=""><span class="case-title">' +
            title +
            extArrow +
            '</span></button>',
        )
        .join('') +
      '</div>',
  )

$('#bio').onclick = () =>
  detail(
    'IMB Studio',
    tr('Digital Product Studio', 'Estudio de productos digitales'),
    $('.profile p').textContent,
    tr('UX / UI|Branding|Web|Mobile|SaaS', 'UX / UI|Branding|Web|Móvil|SaaS'),
  )

all('.service').forEach((row) => {
  const title = row.querySelector('strong').textContent
  const sub = row.querySelector('em').textContent
  const description = row.querySelector('.service-desc').firstChild.textContent
  const labels = Array.from(row.querySelectorAll('.tags span'), (s) => s.textContent).join('|')
  row.onclick = () => detail(title, sub, description, labels)
  row.onpointermove = (e) => {
    $('#cursor').style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'
    row.style.setProperty('--offset', clamp((e.clientX / innerWidth - 0.36) * 10, -1.8, 1) + 'vw')
  }
})

const authorBtns = all('.author')
const reviewsEl = $('#reviews')
const reviewBar = $('#review-bar')
let activeReview = 0
let reviewTimer
let reviewPaused = false
const REVIEW_MS = 6500

function restartReviewBar() {
  if (!reviewBar || reduced) return
  reviewBar.style.animation = 'none'
  void reviewBar.offsetWidth
  reviewBar.style.animation = `review-fill ${REVIEW_MS}ms linear forwards`
  reviewBar.style.animationPlayState = reviewPaused ? 'paused' : 'running'
}

function selectReview(i, animate = true) {
  const target = authorBtns[i]
  if (!target) return
  const changed = i !== activeReview
  activeReview = i
  const { quote, credit, url } = target.dataset
  authorBtns.forEach((button, index) => {
    const isAct = index === i
    button.classList.toggle('active', isAct)
    button.setAttribute('aria-pressed', String(isAct))
    button.setAttribute('aria-selected', String(isAct))
  })
  const projectLink = $('#project')
  if (projectLink && url) projectLink.href = url

  const swap = () => {
    $('blockquote').textContent = quote
    $('#credit').textContent = credit
  }

  if (!reduced && animate && changed) {
    const q = $('.quote')
    const out = q.animate(
      [
        { opacity: 1, transform: 'translateY(0)', filter: 'blur(0px)' },
        { opacity: 0, transform: 'translateY(-8px)', filter: 'blur(6px)' },
      ],
      { duration: 220, easing: 'cubic-bezier(0.4, 0, 1, 1)' },
    )
    out.onfinish = () => {
      swap()
      q.animate(
        [
          { opacity: 0, transform: 'translateY(12px)', filter: 'blur(6px)' },
          { opacity: 1, transform: 'translateY(0)', filter: 'blur(0px)' },
        ],
        { duration: 480, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      )
    }
  } else {
    swap()
  }
  restartReviewBar()
}

function scheduleReview() {
  clearInterval(reviewTimer)
  if (reduced || authorBtns.length < 2) return
  reviewTimer = setInterval(() => {
    if (!reviewPaused) selectReview((activeReview + 1) % authorBtns.length, true)
  }, REVIEW_MS)
}

authorBtns.forEach((a, i) => {
  a.onclick = () => {
    selectReview(i, true)
    scheduleReview()
  }
})

if (reviewsEl && !reduced) {
  reviewsEl.addEventListener('pointerenter', () => {
    reviewPaused = true
    if (reviewBar) reviewBar.style.animationPlayState = 'paused'
  })
  reviewsEl.addEventListener('pointerleave', () => {
    reviewPaused = false
    if (reviewBar) reviewBar.style.animationPlayState = 'running'
  })
  restartReviewBar()
  scheduleReview()
}

$('.trust').onclick = () => $('#reviews').scrollIntoView()

all('.question').forEach((item) => {
  const btn = item.querySelector('button')
  btn.onclick = () => {
    const open = btn.getAttribute('aria-expanded') === 'false'
    all('.question button').forEach((b) => {
      const expanded = open && b === btn
      b.setAttribute('aria-expanded', expanded)
      b.previousElementSibling.setAttribute('aria-hidden', !expanded)
    })
  }
})

// Contact opens a draft in the visitor's mail app.
function contact(booking) {
  const heading = booking
    ? tr('Book a free call', 'Agenda una llamada')
    : tr('Send a message', 'Envía un mensaje')
  show(
    '<small>IMB Studio</small><h2>' +
      heading +
      '</h2><p>' +
      tr(
        'Prepare an email to IMB Studio. You can review the draft before sending.',
        'Prepara un correo para IMB Studio. Podrás revisarlo antes de enviarlo.',
      ) +
      '</p>' +
      '<form id="inquiry"><label>' +
      tr('Your name', 'Nombre') +
      '<input name="visitor" required maxlength="100"></label>' +
      (booking
        ? '<label>' +
          tr('Preferred date and time (include time zone)', 'Fecha, hora y zona horaria de preferencia') +
          '<input name="time" required maxlength="120"></label>'
        : '') +
      '<label>' +
      tr('Tell us about your project', 'Cuéntanos sobre tu proyecto') +
      '<textarea rows="4" name="brief" required maxlength="1200"></textarea></label>' +
      '<button class="call"><span>' +
      tr('Open email', 'Abrir correo') +
      '</span><b>' +
      arrow +
      '</b></button></form>',
  )
  $('#inquiry').onsubmit = (e) => {
    e.preventDefault()
    const data = new FormData(e.target)
    const body = [data.get('visitor'), data.get('time'), data.get('brief')].filter(Boolean).join('\n\n')
    location.href =
      $('#email').href + '?subject=' + encodeURIComponent(heading) + '&body=' + encodeURIComponent(body)
  }
}

all('.legal button').forEach(
  (btn, i) =>
    (btn.onclick = () => {
      show(
        '<small>IMB Studio</small><h2>' +
          btn.textContent +
          '</h2><p>' +
          (i
            ? tr(
                'Contact IMB Studio directly to confirm availability, project scope and pricing.',
                'Comunícate directamente con IMB Studio para confirmar disponibilidad, alcance del proyecto y presupuesto.',
              )
            : tr(
                'Chat replies run in your browser. The contact form opens a draft in your email app. No personal data is stored automatically.',
                'El chat funciona en tu navegador. El formulario abre un borrador en tu aplicación de correo. No se almacenan datos personales automáticamente.',
              )) +
          '</p>',
      )
    }),
)

function addMessage(text, user = false) {
  const p = document.createElement('p')
  p.textContent = text
  if (user) p.className = 'user'
  $('#messages').append(p)
  $('#messages').scrollTop = $('#messages').scrollHeight
}

function toggleChat(open = true) {
  $('aside').hidden = !open
  $('#chat').setAttribute('aria-expanded', open)
  $('.hint').hidden = true
  if (open) $('#chatbox input').focus({ preventScroll: true })
  else $('#chat').focus({ preventScroll: true })
}

$('#chat').onclick = () => toggleChat($('aside').hidden)
$('.hint').onclick = $('#ask').onclick = () => toggleChat()
$('aside .close').onclick = () => toggleChat(false)

addMessage(
  tr(
    'Hi! Welcome to IMB Studio. Ask me about pricing, timelines, services or support.',
    '¡Hola! Bienvenido a IMB Studio. Pregúntame por precios, plazos, servicios o soporte.',
  ),
)

function answer(text) {
  addMessage(text, true)
  const index = [
    /cost|budget|price|pricing|much|presupuesto|precio|cu[eé]sta|costo/,
    /long|time|week|duraci|plazo|tiempo|demora|tarda/,
    /international|country|abroad|internacional|pa[ií]s/,
    /chat|\bai\b|\bia\b/,
    /care|support|after|manten|soporte/,
  ].findIndex((pattern) => pattern.test(text.toLowerCase()))
  const answers = all('.answer p > span:last-child')
  const msg =
    index >= 0 && answers[index]
      ? answers[index].textContent
      : /servic|design|diseño|desarroll|build/i.test(text)
        ? all('.service strong')
            .map((el) => el.textContent)
            .join(' · ')
        : tr(
            'I can help with common questions. For details about your project, choose Book a free call.',
            'Puedo ayudarte con preguntas frecuentes. Para detalles sobre tu proyecto, elige Agenda una llamada.',
          )
  setTimeout(() => addMessage(msg), 320)
}

tr(['Pricing', 'Timeline', 'Free call'], ['Precios', 'Plazos', 'Llamada']).forEach((s, i) => {
  const b = document.createElement('button')
  b.textContent = s
  b.onclick = () => (i === 2 ? contact(true) : answer(s))
  $('.suggestions').append(b)
})

$('#chatbox').onsubmit = (e) => {
  e.preventDefault()
  const input = $('#chatbox input')
  if (input.value.trim()) answer(input.value.trim())
  input.value = ''
}
