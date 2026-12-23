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
export const clientBrands = [
  { name: 'IMB Institute', src: '/assets/brands/imb-institute.webp', colorSrc: '/assets/brands/color/imb-institute.webp', width: 289, height: 112, scale: 0.78 },
  { name: 'Marca Peruana', src: '/assets/brands/marcaperuana.webp', colorSrc: '/assets/brands/color/marcaperuana.webp', width: 332, height: 128, scale: 1.18 },
  { name: 'TituLab', src: '/assets/brands/titulab.webp', colorSrc: '/assets/brands/color/titulab.webp', width: 148, height: 136, scale: 1.3 },
  { name: 'IESL Institute', src: '/assets/brands/iesl-institute.webp', colorSrc: '/assets/brands/color/iesl-institute.webp', width: 151, height: 55, scale: 1.12 },
  { name: 'ExpediKids', src: '/assets/brands/expedikids.webp', colorSrc: '/assets/brands/color/expedikids.webp', width: 482, height: 120, scale: 1.12 },
  { name: 'CIFL', src: '/assets/brands/cifl.webp', colorSrc: '/assets/brands/color/cifl.webp', width: 442, height: 120, scale: 1.15 },
  { name: 'Habilab', src: '/assets/brands/habilab.webp', colorSrc: '/assets/brands/color/habilab.webp', width: 292, height: 112, scale: 1.04 },
  { name: 'Amerandú', src: '/assets/brands/amerandu.webp', colorSrc: '/assets/brands/color/amerandu.webp', width: 159, height: 160, scale: 1.48 },
]
export const photo = (id: number | string) => '/assets/' + id + '.webp'
export const number = (i: number) => String(i + 1).padStart(2, '0')
export const contact = {
  email: 'info@imbinstitute.com',
  phone: '+51 941 328 673',
}
export const phone = contact.phone.replace(/\s/g, '')
export const whatsapp = 'https://wa.me/' + phone.slice(1)
