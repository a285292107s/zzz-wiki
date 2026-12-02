import { describe, expect, it } from 'vitest'
import { FeaturedPoolSchema, type FeaturedPool, type Framing } from '@/domain/featuredPool'
import {
  FRAMING_MODES,
  deriveFraming,
  deriveHeroFraming,
  framingFromRect,
  framingOriginX,
  framingTransform,
  modeAspect,
  rectFromFraming,
} from '@/utils/cameraRect'
import poolJson from '@/data/featured-pool.json'

/** 常见素材画幅：宽幅全景（比所有模式都宽）与窄幅（只比 16:9 / hero 窄）。 */
const WIDE = { W: 2552, H: 1080 }
const NARROW = { W: 1326, H: 840 }

const framing = (p: Partial<Framing>): Framing => ({ pos: '50%', posY: '50%', zoom: 1, originY: 50, ...p })

describe('featured-pool.json 契约', () => {
  it('通过 FeaturedPoolSchema 校验，pool 非空', () => {
    const r = FeaturedPoolSchema.safeParse(poolJson)
    expect(r.success).toBe(true)
    if (r.success) expect(r.data.pool.length).toBeGreaterThan(0)
  })

  it('每个角色的每个画幅都是完整四件套（originX 可选），且画幅键都在登记表内', () => {
    const known = new Set<string>(FRAMING_MODES.map((m) => m.key))
    const cal = (poolJson as FeaturedPool).calibrated
    for (const [id, entry] of Object.entries(cal)) {
      expect(entry.modes['9:16'], `${id} 缺 9:16 母版`).toBeTruthy()
      for (const [mode, f] of Object.entries(entry.modes)) {
        expect(known.has(mode), `${id} 未知画幅 ${mode}`).toBe(true)
        expect(typeof f.pos).toBe('string')
        expect(typeof f.posY).toBe('string')
        expect(typeof f.zoom).toBe('number')
        expect(typeof f.originY).toBe('number')
        expect(f.originX === undefined || typeof f.originX === 'number', `${id}/${mode} originX 类型`).toBe(true)
        expect(f.flipH === undefined || typeof f.flipH === 'boolean', `${id}/${mode} flipH 类型`).toBe(true)
        expect(f.flipH, `${id}/${mode} flipH 只有 true 才落盘`).not.toBe(false)
        expect(f.zoom, `${id}/${mode} zoom 低于下限`).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it('pool 与 calibrated 的 9:16 母版一致（入池子集由同一份取景派生，不许两处漂移）', () => {
    const cal = (poolJson as FeaturedPool).calibrated
    for (const item of (poolJson as FeaturedPool).pool) {
      const master = cal[String(item.id)]?.modes['9:16']
      expect(master, `${item.id} 入池但无 9:16 校准`).toBeTruthy()
      expect({ pos: item.pos, zoom: item.zoom, originY: item.originY, originX: item.originX, flipH: item.flipH }).toEqual({
        pos: master!.pos,
        zoom: master!.zoom,
        originY: master!.originY,
        originX: master!.originX,
        flipH: master!.flipH,
      })
    }
  })
})

describe('cameraRect：取景参数 ↔ 相机窗口', () => {
  it('9:16 母版往返一致（pos / zoom / originY）', () => {
    const f = framing({ pos: '50%', zoom: 1.3, originY: 49.8 })
    const r = rectFromFraming(f, WIDE.W, WIDE.H, '9:16')
    expect(r.cx).toBeCloseTo(WIDE.W / 2, 3)
    expect(r.h).toBeCloseTo(WIDE.H / 1.3, 3)
    expect(r.w / r.h).toBeCloseTo(9 / 16, 6)
    const back = framingFromRect(r, WIDE.W, WIDE.H, '9:16')
    expect(back.pos).toBe('50%')
    expect(back.zoom).toBeCloseTo(1.3, 4)
    expect(back.originY).toBeCloseTo(49.8, 1)
  })

  it('所有画幅的窗口比例都等于画幅比，且完整落在源图内', () => {
    for (const { key } of FRAMING_MODES) {
      const W = key === 'hero' || key === '16:9' ? NARROW.W : WIDE.W
      const H = key === 'hero' || key === '16:9' ? NARROW.H : WIDE.H
      for (const f of [
        framing({ pos: '0%', posY: '0%' }),
        framing({ pos: '100%', posY: '100%' }),
        framing({ pos: '37%', posY: '63%', zoom: 1.7, originY: 30 }),
      ]) {
        const r = rectFromFraming(f, W, H, key)
        expect(r.w / r.h, `${key} 比例`).toBeCloseTo(modeAspect(key), 4)
        expect(r.cx - r.w / 2, `${key} 左缘`).toBeGreaterThanOrEqual(-1e-6)
        expect(r.cx + r.w / 2, `${key} 右缘`).toBeLessThanOrEqual(W + 1e-6)
        expect(r.cy - r.h / 2, `${key} 上缘`).toBeGreaterThanOrEqual(-1e-6)
        expect(r.cy + r.h / 2, `${key} 下缘`).toBeLessThanOrEqual(H + 1e-6)
      }
    }
  })

  it('源图比画幅窄时（hero / 16:9）：横向铺满不可平移，纵向由 posY 控制', () => {
    const top = rectFromFraming(framing({ pos: '0%', posY: '0%' }), NARROW.W, NARROW.H, 'hero')
    const bottom = rectFromFraming(framing({ pos: '100%', posY: '100%' }), NARROW.W, NARROW.H, 'hero')
    expect(top.w).toBeCloseTo(NARROW.W, 6)
    expect(top.cx).toBeCloseTo(bottom.cx, 6)
    expect(top.cy).toBeLessThan(bottom.cy)
    expect(top.cy - top.h / 2).toBeCloseTo(0, 6)
    expect(bottom.cy + bottom.h / 2).toBeCloseTo(NARROW.H, 6)
    expect(framingFromRect(top, NARROW.W, NARROW.H, 'hero').posY).toBe('0%')
    expect(framingFromRect(bottom, NARROW.W, NARROW.H, 'hero').posY).toBe('100%')
  })

  it('zoom 下限恒为 1（窗口不得大于源图，否则框外没有像素）', () => {
    const r = rectFromFraming(framing({ zoom: 0.5 }), WIDE.W, WIDE.H, '9:16')
    expect(r.h).toBeCloseTo(WIDE.H, 6)
    expect(framingFromRect(r, WIDE.W, WIDE.H, '9:16').zoom).toBe(1)
  })

  it('hero 画幅允许缩放：宽幅源图的 pos/zoom/originY 往返一致（校准页与详情页同一套公式）', () => {
    const ULTRA = { W: 3000, H: 900 }
    const f = framing({ pos: '70%', zoom: 1.6, originY: 35 })
    const r = rectFromFraming(f, ULTRA.W, ULTRA.H, 'hero')
    expect(r.w / r.h).toBeCloseTo(modeAspect('hero'), 6)
    expect(r.w).toBeLessThan(ULTRA.W)
    expect(r.h).toBeLessThan(ULTRA.H)
    const back = framingFromRect(r, ULTRA.W, ULTRA.H, 'hero')
    expect(back.pos).toBe('70%')
    expect(back.zoom).toBeCloseTo(1.6, 4)
    expect(back.originY).toBeCloseTo(35, 1)
  })

  it('hero 画幅允许缩放：窄幅源图的 posY/zoom 往返一致', () => {
    const f = framing({ posY: '80%', zoom: 1.4 })
    const r = rectFromFraming(f, NARROW.W, NARROW.H, 'hero')
    const back = framingFromRect(r, NARROW.W, NARROW.H, 'hero')
    expect(back.posY).toBe('80%')
    expect(back.zoom).toBeCloseTo(1.4, 4)
    expect(back.pos).toBe('50%')
  })

  it('hero 画幅缩放后可横向平移：窄幅源图用 originX 补 pos 的失效', () => {
    const z = 1.7
    const w = NARROW.W / z
    const h = w / modeAspect('hero')
    const cx = 850
    const back = framingFromRect({ cx, cy: 420, w, h }, NARROW.W, NARROW.H, 'hero')
    expect(back.originX).toBeGreaterThan(50)
    expect(back.pos).toBe('50%')
    const r = rectFromFraming(back, NARROW.W, NARROW.H, 'hero')
    expect(Math.abs(r.cx - cx)).toBeLessThan(0.6)
    expect(r.w).toBeCloseTo(w, 6)
  })

  it('未存 originX 的旧数据仍居中（originX 缺省 50，不改变既有校准）', () => {
    const r = rectFromFraming(framing({ zoom: 1.7 }), NARROW.W, NARROW.H, 'hero')
    expect(r.cx).toBeCloseTo(NARROW.W / 2, 6)
  })

  it('缩放后纵向可平移到源图上下缘：posY 允许超出 0–100%（窗口中心才是语义）', () => {
    const z = 1.7
    const w = NARROW.W / z
    const h = w / modeAspect('hero')
    const cx = NARROW.W / 2

    const top = framingFromRect({ cx, cy: h / 2, w, h }, NARROW.W, NARROW.H, 'hero')
    expect(parseFloat(top.posY)).toBeLessThan(0)
    expect(top.originY).toBe(50)
    const rt = rectFromFraming(top, NARROW.W, NARROW.H, 'hero')
    expect(rt.cy - rt.h / 2).toBeCloseTo(0, 1)

    const bottom = framingFromRect({ cx, cy: NARROW.H - h / 2, w, h }, NARROW.W, NARROW.H, 'hero')
    expect(parseFloat(bottom.posY)).toBeGreaterThan(100)
    expect(bottom.originY).toBe(50)
    const rb = rectFromFraming(bottom, NARROW.W, NARROW.H, 'hero')
    expect(rb.cy + rb.h / 2).toBeCloseTo(NARROW.H, 1)
  })

  it('纵向仍在缩放前那段范围内时 posY 留在 0–100%（旧校准的数值不漂移）', () => {
    const z = 1.7
    const w = NARROW.W / z
    const h = w / modeAspect('hero')
    const h0 = NARROW.W / modeAspect('hero')
    const cy = h0 / 2 + 0.3 * (NARROW.H - h0)
    const f = framingFromRect({ cx: NARROW.W / 2, cy, w, h }, NARROW.W, NARROW.H, 'hero')
    expect(f.originY).toBe(50)
    expect(parseFloat(f.posY)).toBeGreaterThanOrEqual(0)
    expect(parseFloat(f.posY)).toBeLessThanOrEqual(100)
    expect(Math.abs(rectFromFraming(f, NARROW.W, NARROW.H, 'hero').cy - cy)).toBeLessThan(2)
  })

  it('宽幅源图缩放后横向可贴边：pos 允许超出 0–100%（窗口中心才是语义）', () => {
    const ULTRA = { W: 3000, H: 900 }
    const z = 1.6
    const w = (modeAspect('hero') * ULTRA.H) / z
    const h = ULTRA.H / z
    const right = framingFromRect(
      { cx: ULTRA.W - w / 2, cy: ULTRA.H / 2, w, h },
      ULTRA.W,
      ULTRA.H,
      'hero',
    )
    expect(parseFloat(right.pos)).toBeGreaterThan(100)
    const rr = rectFromFraming(right, ULTRA.W, ULTRA.H, 'hero')
    expect(Math.abs(rr.cx + rr.w / 2 - ULTRA.W)).toBeLessThan(3)

    const left = framingFromRect({ cx: w / 2, cy: ULTRA.H / 2, w, h }, ULTRA.W, ULTRA.H, 'hero')
    expect(parseFloat(left.pos)).toBeLessThan(0)
    const rl = rectFromFraming(left, ULTRA.W, ULTRA.H, 'hero')
    expect(Math.abs(rl.cx - rl.w / 2)).toBeLessThan(3)
  })

  it('zoom=1 时 pos 仍收敛在 0–100%（旧数据与基准段行为不变）', () => {
    const ULTRA = { W: 3000, H: 900 }
    const w0 = modeAspect('hero') * ULTRA.H
    const right = framingFromRect(
      { cx: ULTRA.W - w0 / 2, cy: ULTRA.H / 2, w: w0, h: ULTRA.H },
      ULTRA.W,
      ULTRA.H,
      'hero',
    )
    expect(parseFloat(right.pos)).toBeCloseTo(100, 0)
    expect(right.zoom).toBe(1)
  })
})

describe('cameraRect：取景 transform', () => {
  it('默认只有 scale 与 scaleX(1)', () => {
    expect(framingTransform({ zoom: 1 })).toBe('scale(1) scaleX(1)')
    expect(framingTransform({ zoom: 1.25, flipH: false })).toBe('scale(1.25) scaleX(1)')
  })

  it('翻转时 scale 之后追加 scaleX(-1)', () => {
    expect(framingTransform({ zoom: 1.25, flipH: true })).toBe('scale(1.25) scaleX(-1)')
  })

  it('未翻转时 transform-origin 直接取 originX（缺省 50）', () => {
    expect(framingOriginX({ zoom: 1.6 })).toBe(50)
    expect(framingOriginX({ originX: 87.2, zoom: 1.6 })).toBe(87.2)
  })

  it('翻转时绕画面中心换算原点：zoom=1 必为 50，zoom>1 向中心收', () => {
    expect(framingOriginX({ originX: 100, zoom: 1, flipH: true })).toBe(50)
    expect(framingOriginX({ originX: 100, zoom: 1.591, flipH: true })).toBeCloseTo(61.4, 1)
    expect(framingOriginX({ originX: 0, zoom: 1.591, flipH: true })).toBeCloseTo(38.6, 1)
    // 左右对称：镜像后的原点关于 50% 对称
    const l = framingOriginX({ originX: 30, zoom: 2.2, flipH: true })
    const r = framingOriginX({ originX: 70, zoom: 2.2, flipH: true })
    expect(l + r).toBeCloseTo(100, 1)
  })

  it('翻转 + 横向平移后画面仍盖住取景框（原点换算错了会被翻到框外）', () => {
    const zoom = 1.591
    for (const originX of [0, 37, 50, 73, 100]) {
      const g = framingOriginX({ originX, zoom, flipH: true }) / 100
      const atLeft = g * (1 + zoom)
      const atRight = atLeft - zoom
      expect(Math.min(atLeft, atRight)).toBeLessThanOrEqual(1e-9)
      expect(Math.max(atLeft, atRight)).toBeGreaterThanOrEqual(1 - 1e-9)
    }
  })
})

describe('派生：9:16 母版 → 其他画幅的初始取景', () => {
  const { W, H } = WIDE
  const master = rectFromFraming(framing({ pos: '62%', zoom: 1.25, originY: 22 }), W, H, '9:16')

  it('新窗口把整块母版收进画面（画幅装得下时）', () => {
    for (const key of ['3:4', '1:1', '4:3', '16:9'] as const) {
      const r = rectFromFraming(deriveFraming(master, W, H, key), W, H, key)
      expect(r.cx - r.w / 2 - 1e-6).toBeLessThanOrEqual(master.cx - master.w / 2)
      expect(r.cx + r.w / 2 + 1e-6).toBeGreaterThanOrEqual(master.cx + master.w / 2)
      expect(r.cy - r.h / 2).toBeCloseTo(master.cy - master.h / 2, 0)
      expect(r.h).toBeGreaterThanOrEqual(master.h - 1e-6)
    }
  })

  it('装不下母版高度时保住上缘（头部），不是把头顶裁掉居中', () => {
    const narrowMaster = rectFromFraming(framing({ zoom: 1.2 }), NARROW.W, NARROW.H, '9:16')
    const r = rectFromFraming(deriveFraming(narrowMaster, NARROW.W, NARROW.H, 'hero'), NARROW.W, NARROW.H, 'hero')
    expect(r.h).toBeLessThan(narrowMaster.h)
    expect(r.cy - r.h / 2).toBeLessThan(narrowMaster.cy - narrowMaster.h / 2 + 0.03 * r.h)
    expect(r.cy - r.h / 2).toBeGreaterThanOrEqual(-1e-6)
  })

  it('hero 派生起点是 cover 平移（zoom 恒 1，窗口＝cover 窗口）', () => {
    const f = deriveHeroFraming(master, W, H)
    expect(f.zoom).toBe(1)
    const r = rectFromFraming(f, W, H, 'hero')
    // WIDE 的宽高比 2.36 < hero 画幅 2.8 ⇒ 横向铺满、纵向裁切（cover 窗口）
    expect(r.w).toBeCloseTo(W, 6)
    expect(r.h).toBeCloseTo(W / modeAspect('hero'), 6)
  })

  it('窄幅源图的 hero 派生：横向铺满、只平移纵向', () => {
    const narrowMaster = rectFromFraming(framing({ zoom: 1.2 }), NARROW.W, NARROW.H, '9:16')
    const f = deriveHeroFraming(narrowMaster, NARROW.W, NARROW.H)
    expect(f.zoom).toBe(1)
    expect(f.pos).toBe('50%')
    const r = rectFromFraming(f, NARROW.W, NARROW.H, 'hero')
    expect(r.w).toBeCloseTo(NARROW.W, 6)
    expect(r.cx).toBeCloseTo(NARROW.W / 2, 6)
  })
})
