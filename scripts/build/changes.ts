import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { LANGS, type Lang } from '../../src/domain/lang'
import { CATALOG, HIDDEN_ITEM_IDS } from '../../src/domain/catalog'

type Row = Record<string, unknown>
type Rows = Record<string, Row>
type Snapshot = Record<string, Record<Lang, { list: Rows; details: Rows }>>

const fields = {
  skill: ['skill', 'skill_list', 'skill_prop', 'talent', 'talents', 'passive', 'potential_detail', 'effect_desc', 'effect_refine', 'desc2', 'desc4'],
  stats: ['stats', 'level', 'extra_level', 'base_property', 'rand_property', 'stars', 'atk_max', 'atk', 'sub'],
}

export function changedSections(before: Row, after: Row) {
  const changed = new Set([...Object.keys(before), ...Object.keys(after)].filter(key => !isDeepStrictEqual(before[key], after[key])))
  const result = Object.entries(fields).filter(([, keys]) => keys.some(key => changed.has(key))).map(([section]) => section)
  if ([...changed].some(key => !Object.values(fields).some(keys => keys.includes(key)))) result.push('info')
  return result
}

export function changesSince(root: string, live: string, built: Snapshot, snapshot: string) {
  const read = (path: string) => JSON.parse(readFileSync(join(root, path), 'utf8'))
  if (!existsSync(join(root, 'manifest.json'))) return
  const from = read('manifest.json').zzz.live
  const items: Record<string, string[]> = {}
  for (const cat of CATALOG) {
    for (const lang of LANGS) {
      const base = 'live/' + lang + '/' + cat.detailDir
      const old: Rows = read(base + '.json')
      const next = built[cat.detailDir]![lang]
      for (const [id, detail] of Object.entries(next.details)) {
        if (HIDDEN_ITEM_IDS.get(cat.path)?.has(Number(id))) continue
        const to = cat.path + '/' + id
        const changes = old[id] ? [
          ...changedSections(old[id], next.list[id]!),
          ...changedSections(read(base + '/' + id + '.json'), detail),
        ] : ['added']
        if (changes.length) items[to] = [...new Set([...(items[to] ?? []), ...changes])]
      }
    }
  }
  return { from, live, snapshot, items }
}
