import { computed, ref } from 'vue'
import { CATALOG } from '@/domain/catalog'
import report from '@/data/changes.json'

type Favorite = { to: string; label: string; list: string; seen: string }
const key = 'zzz-wiki:library'
const changes: Record<string, string[]> = report.items
const storageError = ref(false)

function load(): Favorite[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (!Array.isArray(rows)) return []
    return rows.filter(row => row && ['to', 'label', 'list', 'seen'].every(k => typeof row[k] === 'string')
      && CATALOG.some(c => row.to.startsWith(c.path + '/') && /^\d+$/.test(row.to.slice(c.path.length + 1))))
  } catch {
    return []
  }
}

const favorites = ref(load())
const updated = computed(() => favorites.value.filter(item => changes[item.to] && item.seen !== report.snapshot))

function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(favorites.value))
    storageError.value = false
  } catch {
    storageError.value = true
  }
}

function toggle(to: string, label: string) {
  const index = favorites.value.findIndex(item => item.to === to)
  if (index < 0) favorites.value.unshift({ to, label, list: '', seen: report.snapshot })
  else favorites.value.splice(index, 1)
  persist()
}

function markRead(to: string) {
  const item = updated.value.find(row => row.to === to)
  if (!item) return
  item.seen = report.snapshot
  persist()
}

function assign(to: string, list: string) {
  const item = favorites.value.find(row => row.to === to)
  if (!item) return
  item.list = list.trim().slice(0, 40)
  persist()
}

export function useLibrary() {
  return { favorites, updated, storageError, toggle, assign, markRead }
}
