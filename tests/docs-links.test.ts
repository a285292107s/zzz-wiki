import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { expect, it } from 'vitest'

it('keeps decision numbers unique and local documentation links valid', () => {
  const ids = new Set<string>()
  const errors: string[] = []
  const docs = readdirSync('docs', { recursive: true, encoding: 'utf8' }).map(file => join('docs', file))
  for (const file of [...docs, ...readdirSync('.')].filter(file => file.endsWith('.md'))) {
    const body = readFileSync(file, 'utf8')
    const id = /^docs\/decisions\/(\d+)-/.exec(file.replaceAll('\\', '/'))?.[1]
    if (id) {
      if (ids.has(id)) errors.push('Duplicate decision ' + id)
      ids.add(id)
    }
    const prose = body.replace(/```[^]*?```/g, '').replace(/`[^`\n]*`/g, '')
    for (const [, target] of prose.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)) {
      if (!target || /^(?:[a-z]+:|\/)/i.test(target)) continue
      if (!existsSync(resolve(dirname(file), decodeURIComponent(target)))) errors.push(file + ' → ' + target)
    }
  }
  expect(ids.size).toBeGreaterThan(0)
  expect(errors).toEqual([])
})
