import en from './en.json'
import es from './es.json'

export type Language = 'en' | 'es'
export const content = { en, es }
export function translate(lang: Language) {
  return (english: string, spanish: string) => (lang === 'es' ? spanish : english)
}
export const brand = {
  name: 'IMB Studio',
  upper: 'IMB STUDIO',
  short: 'IMB',
  logo: '/assets/imb-logo.webp',
  logoWide: '/assets/imb-logo-wide.webp',
  favicon: '/assets/imb-favicon.png',
}
export const photo = (id: number | string) => '/assets/' + id + '.webp'
export const number = (i: number) => String(i + 1).padStart(2, '0')
export const contact = {
  email: 'info@imbinstitute.com',
  phone: '+51 941 328 673',
}
export const phone = contact.phone.replace(/\s/g, '')
export const whatsapp = 'https://wa.me/' + phone.slice(1)
