import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, it, vi } from 'vitest'
import { LANGS } from '../src/domain/lang'
import { CATALOG, HIDDEN_ITEM_IDS } from '../src/domain/catalog'
import { buildSearchIndex, searchEntries } from '../src/domain/search'
import { changedSections } from '../scripts/build/changes'

it('keeps search closed when the first index finishes after cancellation', async () => {
  let release!: () => void
  const wait = new Promise<void>(resolve => { release = resolve })
  vi.doMock('@/data/resources', () => ({ listFor: async () => { await wait; return [] } }))
  const { useQuickSearch, buildIndex } = await import('../src/composables/useQuickSearch')
  const search = useQuickSearch()
  search.toggle('test')
  expect(search.phase.value).toBe('loading')
  search.toggle()
  release()
  await buildIndex('zh')
  expect(search.phase.value).toBe('closed')
  expect(search.query.value).toBe('')
  vi.doUnmock('@/data/resources')
})

it('reopens cached navigation and data after a worker restart offline', async () => {
  const stores = new Map<string, Map<string, Response>>()
  const caches = {
    keys: async () => [...stores.keys()],
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map())
      const data = stores.get(name)!
      return {
        put: async (r: Request, response: Response) => data.set(r.url, response),
        match: (r: Request) => data.get(r.url)?.clone(),
      }
    },
    match: () => new Response('offline'),
  }
  function boot(online: boolean) {
    let send!: (event: unknown) => void
    const origin = 'https://local.test'
    const self = { location: { origin }, addEventListener(type: string, handler: typeof send) {
      if (type === 'fetch') send = handler
    } }
    runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, caches, URL, fetch: async (r: string | Request) => {
      if (!online) throw Error('offline')
      return typeof r === 'string' ? Response.json({ zzz: { live: 'test' }, generated: 'now' }) : new Response(r.url)
    } })
    return async (path: string) => {
      let result!: Promise<Response>
      send({ request: { method: 'GET', url: origin + path, mode: path.startsWith('/data/') ? 'cors' : 'navigate' },
        respondWith(p: Promise<Response>) { result = p } })
      return (await result).text()
    }
  }
  const online = boot(true)
  const paths = ['/agents', '/data/live/zh/character.json']
  for (const path of paths) await online(path)
  const offline = boot(false)
  for (const path of paths) expect(await offline(path)).toBe('https://local.test' + path)
})

it('distinguishes skill, stat and profile edits and ignores object key order', () => {
  expect(changedSections({ skill: { a: 1, b: 2 } }, { skill: { b: 2, a: 1 } })).toEqual([])
  expect(changedSections({}, { stats: 1, skill: {}, name: 'test' })).toEqual(['skill', 'stats', 'info'])
})

it('finds every visible record by its localized name in the first search page', () => {
  for (const lang of LANGS) {
    const groups = CATALOG.map(cat => {
      const file = 'public/data/live/' + lang + '/' + cat.listFile + '.json'
      const rows = Object.entries(JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, unknown>>)
        .filter(([id]) => !HIDDEN_ITEM_IDS.get(cat.path)?.has(Number(id)))
        .map(([id, row]) => ({ ...row, Id: Number(id) }))
      expect(rows.length).toBeGreaterThan(0)
      return { catPath: cat.path, rows, iconSrcs: () => [] }
    })
    const index = buildSearchIndex(groups, lang)
    const missed = index.filter(row => !searchEntries(index, row.label).slice(0, 60).includes(row))
    expect(missed).toEqual([])
  }
})

it('keeps the six most recent distinct visits and clears them across reloads', async () => {
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  })
  try {
    vi.resetModules()
    const search = await import('../src/composables/useQuickSearch')
    for (let id = 1; id <= 7; id++) search.recordRecentVisit('01', '/agents/' + id, String(id))
    search.recordRecentVisit('01', '/agents/3', '3')
    vi.resetModules()
    const restored = await import('../src/composables/useQuickSearch')
    expect(restored.useRecentItems().value.map(item => item.label)).toEqual(['3', '7', '6', '5', '4', '2'])
    restored.clearRecent()
    vi.resetModules()
    expect((await import('../src/composables/useQuickSearch')).useRecentItems().value).toEqual([])
  } finally {
    vi.unstubAllGlobals()
    vi.resetModules()
  }
})
