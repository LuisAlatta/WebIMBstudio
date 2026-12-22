const $ = (selector) => document.querySelector(selector)
const all = (selector) => [...document.querySelectorAll(selector)]
const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n))
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const mobile = matchMedia('(max-width: 760px)')
const es = document.documentElement.lang === 'es'
const tr = (en, spanish) => (es ? spanish : en)
export { $, all, clamp, reduced, mobile, tr }
