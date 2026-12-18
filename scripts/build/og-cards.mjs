import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import subsetFont from 'subset-font'
import { getHeroFraming } from '../../src/data/heroCalibration.ts'
import { heroImageFile } from '../../src/data/heroGenderVariants.ts'
import { DEFAULT_FRAMING, rectFromFraming } from '../../src/utils/cameraRect.ts'
import { parseUnicodeRange } from './charset.mjs'

const layoutVersion = 1
const brand = '新艾利都数据终端'
const mono = 'public/fonts/JetBrainsMono-400.woff2'
const logo = 'public/logo.png'
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const xml = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

function fontMap() {
  const css = fs.readFileSync('public/fonts/noto-serif-sc.css', 'utf8')
  const map = new Map()
  for (const [, url, range] of css.matchAll(/url\('([^']+)'\)[^}]+?unicode-range: ([^;]+)/g)) {
    for (const cp of parseUnicodeRange(range)) map.set(String.fromCodePoint(cp), 'public' + url)
  }
  return map
}

async function prepareFonts(dir, files) {
  for (const file of files) {
    const data = await subsetFont(fs.readFileSync(file), '', { keepAllGlyphs: true, targetFormat: 'truetype' })
    fs.writeFileSync(path.join(dir, path.basename(file, '.woff2') + '.ttf'), data)
  }
  const root = xml(path.resolve(dir).replaceAll('\\', '/'))
  const config = path.resolve(dir, 'fonts.conf')
  fs.writeFileSync(config, `<fontconfig><dir>${root}</dir><cachedir>${root}/cache</cachedir></fontconfig>`)
  process.env.FONTCONFIG_FILE = config
}

export function cardJob(id, row, icons) {
  if (!/^\d+$/.test(id)) throw new Error(`非法代理人编号 ${id}`)
  const icon = (group, code) => {
    const file = icons[group][code]
    if (!file) throw new Error(`${id} 缺少图标映射 ${group}/${code}`)
    return `public/data/img/filter/${file}.webp`
  }
  return {
    id,
    name: row.zh || row.en || id,
    en: (row.en || row.code || id).toUpperCase(),
    framing: getHeroFraming(Number(id)) ?? DEFAULT_FRAMING,
    art: `public/data/img/hero/${heroImageFile(Number(id))}.webp`,
    crest: icons.camps[row.camp] ? icon('camps', row.camp) : null,
    badges: [
      icon('rarities', row.rank),
      icon(row.special_element ? 'specialElements' : 'elements', row.element),
      icon('professions', row.type),
    ],
  }
}

function labels({ id, name, en }, x) {
  const size = Math.min(56, Math.floor(620 / ([...name].length * 1.08)))
  const enSize = Math.min(11, 650 / ([...en].length * 1.06))
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <rect width="1200" height="630" fill="#0d0f11"/>
    <path d="M0 83.5H1200 M0 512.5H1200" stroke="#2a3137"/>
    <g font-family="Noto Serif SC" font-weight="500" fill="#e8e4da">
      <text x="100" y="41" font-size="18" letter-spacing="3.6">${brand}</text>
      <text x="${x}" y="${564 + size * 0.36}" font-size="${size}" letter-spacing="${size * 0.08}">${xml(name)}</text>
    </g>
    <g font-family="JetBrains Mono" fill="#8e8a80">
      <text x="100" y="59" font-size="10" letter-spacing="2.2">NEW ERIDU · DATA TERMINAL</text>
      <text x="1136" y="48" text-anchor="end" font-size="18" letter-spacing="4.32" fill="#d8a35c">NO. ${id}</text>
      <text x="${x}" y="608" font-size="${enSize}" letter-spacing="${enSize * 0.46}">${xml(en)}</text>
    </g>
  </svg>`)
}

async function render(sharp, job) {
  const { width, height } = await sharp(job.art).metadata()
  const { cx, cy, w, h } = rectFromFraming(job.framing, width, height, 'hero')
  const art = sharp(job.art).extract({
    left: Math.max(0, Math.min(width - Math.round(w), Math.round(cx - w / 2))),
    top: Math.max(0, Math.min(height - Math.round(h), Math.round(cy - h / 2))),
    width: Math.round(w),
    height: Math.round(h),
  }).resize(1200, 428, { fit: 'fill' })
  const layers = [
    { input: await (job.framing.flipH ? art.flop() : art).png().toBuffer(), left: 0, top: 84 },
    { input: await sharp(logo).resize(24, 26).negate({ alpha: false }).png().toBuffer(), left: 64, top: 29 },
  ]
  let x = 64
  if (job.crest) {
    const crest = await sharp(job.crest).resize({ height: 74 }).png().toBuffer({ resolveWithObject: true })
    layers.push({ input: crest.data, left: x, top: 534 })
    x += crest.info.width + 22
  }
  for (const [i, badge] of job.badges.entries()) {
    const input = await sharp(badge).resize(64, 64, { fit: 'contain', background: '#00000000' }).png().toBuffer()
    layers.push({ input, left: 884 + i * 94, top: 539 })
  }
  return sharp(labels(job, x), { density: 144 }).resize(1200, 630).composite(layers).webp({ quality: 90 }).toBuffer()
}

export async function runOgCards({
  out = 'public/og/agents',
  manifest = 'scripts/build/og-cards-manifest.json',
  list = read('public/data/live/zh/character.json'),
  force = false,
  soft = false,
} = {}) {
  const icons = read('src/data/filter-assets.json')
  const fonts = fontMap()
  const previous = fs.existsSync(manifest) ? read(manifest) : {}
  const next = { ...previous }
  const pending = []
  const digests = new Map()
  const digest = (file) => {
    if (!digests.has(file)) digests.set(file, hash(fs.readFileSync(file)))
    return digests.get(file)
  }
  for (const [id, row] of Object.entries(list)) {
    try {
      const job = cardJob(id, row, icons)
      const faces = new Set([mono])
      for (const char of brand + job.name) {
        const file = fonts.get(char)
        if (!file) throw new Error(`字体未覆盖「${char}」，请先运行 pnpm run fonts:cjk`)
        faces.add(file)
      }
      const inputs = [logo, job.art, job.crest, ...job.badges, ...faces].filter(Boolean)
      const key = hash(JSON.stringify([layoutVersion, brand, job, inputs.map(digest)]))
      const file = path.join(out, id + '.webp')
      if (!force && previous[id]?.input === key && fs.existsSync(file) && digest(file) === previous[id].output) continue
      pending.push({ job, file, key, faces })
    } catch (error) {
      if (!soft) throw error
      console.warn(`[og:cards] ${id} 沿用原图或回退图：${error.message}`)
    }
  }
  if (!pending.length) return 0
  fs.mkdirSync('temp', { recursive: true })
  const dir = fs.mkdtempSync('temp/og-render-')
  const config = process.env.FONTCONFIG_FILE
  try {
    await prepareFonts(dir, new Set(pending.flatMap(({ faces }) => [...faces])))
    const { default: sharp } = await import('sharp')
    for (const { job, key } of pending) {
      const data = await render(sharp, job)
      fs.writeFileSync(path.join(dir, job.id + '.webp'), data)
      next[job.id] = { input: key, output: hash(data) }
    }
    fs.mkdirSync(out, { recursive: true })
    for (const { file, job } of pending) fs.renameSync(path.join(dir, job.id + '.webp'), file)
    fs.writeFileSync(manifest, JSON.stringify(next, null, 2) + '\n')
    return pending.length
  } finally {
    if (config === undefined) delete process.env.FONTCONFIG_FILE
    else process.env.FONTCONFIG_FILE = config
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const count = await runOgCards({ force: process.argv.includes('--force'), soft: process.argv.includes('--soft') })
  console.log(`[og:cards] 代理人社交卡 generated=${count}`)
}
