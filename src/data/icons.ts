export const icons = [
  '<path d="M42 66c0-15-15-15-15-35a24 24 0 0 1 48 0c0 20-15 20-15 35Z" fill="#e7ff25"/><path d="M43 73h16M45 80h12M49 86h4M11 32h8m66 0h8M15 7l6 6m58 0 6-6"/><path stroke="#1c1c1c" d="M50 63V46l-8-12 9 4 9-4-10 12"/>',
  '<rect x="15" y="10" width="70" height="25" rx="4" fill="#e7ff25"/><path d="M50 35v18M18 70V53h64v17M50 53v17"/><g fill="#f9f9f9"><rect x="6" y="70" width="24" height="18" rx="4"/><rect x="38" y="70" width="24" height="18" rx="4"/><rect x="70" y="70" width="24" height="18" rx="4"/></g>',
  '<rect x="4" y="20" width="92" height="59" rx="5" fill="white"/><text x="50" y="63" fill="#1c1c1c" text-anchor="middle" stroke="none" font-size="38">UI</text><path d="m75 58 18 11-9 2-4 9z" stroke="#1c1c1c" fill="#e7ff25"/>',
  '<g stroke="white" fill="#1c1c1c"><rect x="13" y="18" width="74" height="53" rx="6"/><path d="M12 71h76l9 10H3Z"/></g><path stroke="#e7ff25" d="M38 35 27 46l11 10m24 0 11-10-11-11m-7-4-10 30"/>',
  '<path fill="#f9f9f9" d="m49 5 36 14v24q0 30-36 48Q12 73 12 43V19Z"/><path d="m30 43 14 15 24-27" stroke="#005840" stroke-width="7"/><g stroke="#e7ff25" stroke-width="7"><circle cx="72" cy="63" r="16"/><path d="m84 76 12 13"/></g>',
  '<g transform="rotate(37 50 50)" fill="white"><path d="M36 70q-11-39 14-68 25 29 14 68ZM34 47 22 66v12l14-10M66 47l12 19v12L64 68"/><circle cx="50" cy="36" r="8" fill="#005840"/><path d="m44 76 6 19 6-19Z" fill="#e7ff25"/></g>',
]
export function serviceIcon(i: number) {
  const art =
    i === 4
      ? '<rect x="8" y="36" width="84" height="25" rx="12"/><circle cx="73" cy="48" r="6"/><path d="m77 52 6 6M17 49h35"/>'
      : i === 7
        ? '<path d="M8 80V20M8 80h84M12 70 35 43l23 8 29-33m-14 0h14v14"/>'
        : icons[Math.min(i, 5)]
  return art
}
