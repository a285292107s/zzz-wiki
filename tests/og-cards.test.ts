import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { expect, it } from 'vitest'
import { cardJob } from '../scripts/build/og-cards.mjs'
import icons from '../src/data/filter-assets.json'
import { getHeroFraming } from '../src/data/heroCalibration'
import { heroImageFile } from '../src/data/heroGenderVariants'

const list = JSON.parse(fs.readFileSync('public/data/live/zh/character.json', 'utf8'))

it('社交卡复用默认形态与横幅取景，特殊属性使用专属图标', () => {
  const job = cardJob('1551', list['1551'], icons)
  expect(job.art).toContain(heroImageFile(1551))
  expect(cardJob('1011', list['1011'], icons).framing).toEqual(getHeroFraming(1011))
  const special = cardJob('1011', { ...list['1011'], element: 202, special_element: '烈霜' }, icons)
  expect(special.badges[1]).toContain(icons.specialElements[202])
  expect(() => cardJob('../1011', list['1011'], icons)).toThrow()
})

it('只更新输入变化或输出损坏的卡片，缺图时保留旧卡', async () => {
  fs.mkdirSync('temp', { recursive: true })
  const out = fs.mkdtempSync('temp/test-og-')
  const manifest = path.join(out, 'cards.json')
  const card = path.join(out, '1011.webp')
  try {
    const options = { out, manifest, list: { '1011': list['1011'], '1301': list['1301'] } }
    const result = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
      import fs from 'node:fs'
      import { runOgCards } from './scripts/build/og-cards.mjs'
      const options = JSON.parse(fs.readFileSync(0, 'utf8'))
      const render = () => runOgCards(options)
      const counts = [await render(), await render()]
      options.list['1011'].en = 'A & B'
      counts.push(await render())
      fs.writeFileSync(options.out + '/1011.webp', 'broken')
      counts.push(await render())
      options.list['1011'].rank = -1
      counts.push(await runOgCards({ ...options, soft: true }))
      console.log(JSON.stringify(counts))
    `], { encoding: 'utf8', input: JSON.stringify(options) })
    expect(JSON.parse(result)).toEqual([2, 0, 1, 1, 0])
    expect(await sharp(fs.readFileSync(card)).metadata()).toMatchObject({ width: 1200, height: 630, format: 'webp' })
    expect(Object.keys(JSON.parse(fs.readFileSync(manifest, 'utf8')))).toEqual(['1011', '1301'])
  } finally {
    fs.rmSync(out, { recursive: true, force: true })
  }
}, 30_000)
