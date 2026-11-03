import artIcons from '@/data/bangboo-art.json'

const LOCAL_BANGBOO_ART = `${import.meta.env.BASE_URL ?? '/'}data/img/bangboo-art`

const ART_ICONS = new Set<string>(artIcons as string[])

export const BANGBOO_ART_RATIO = '5 / 4'

function artKey(icon?: string | null): string {
  const last = (icon ?? '').split('/').pop() ?? ''
  return last.replace(/\.[a-z0-9]+$/i, '')
}

export function bangbooArtSource(icon?: string | null): string {
  const key = artKey(icon)
  return ART_ICONS.has(key) ? `${LOCAL_BANGBOO_ART}/${key}_GaChaEF.webp` : ''
}

export function bangbooArtCardSources(icon?: string | null): string[] {
  const key = artKey(icon)
  if (!ART_ICONS.has(key)) return []
  return [`${LOCAL_BANGBOO_ART}/card/${key}_GaChaEF.webp`, `${LOCAL_BANGBOO_ART}/${key}_GaChaEF.webp`]
}
