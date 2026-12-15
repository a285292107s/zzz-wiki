import { describe, expect, it } from 'vitest'
import { deckFigureStyle, type DeckCalibration, type DeckDestination } from '../src/utils/deckFraming'

/** 池内一张真实校准（1541 佩洛伊斯；zoom 1.2965 是池内最常见档） */
const CAL: DeckCalibration = { pos: '94%', zoom: 1.29496, originY: 48.6 }

/** 同一张卡开了左右翻转（9:16 母版的 flipH） */
const CAL_FLIPPED: DeckCalibration = { ...CAL, flipH: true }

/** 目的地取景（桌面详情页 hero）：hero 画幅的取景参数（含缩放与横向原点） */
const DESTINATION: DeckDestination = { pos: '64%', posY: '5%', zoom: 1.18, originY: 42, originX: 37 }

/** 目的地画幅自己开了翻转（hero 的 flipH，与卡片那套互不串用） */
const DESTINATION_FLIPPED: DeckDestination = { ...DESTINATION, flipH: true }

const DESTINATION_STYLE = {
  objectPosition: '64% 5%',
  transformOrigin: '37% 42%',
  transform: 'scale(1.18) scaleX(1)',
}

describe('deckFigureStyle 首页按画幅取景', () => {
  it('宽屏直接应用横幅校准，忽略竖图的翻转', () => {
    expect(deckFigureStyle(CAL_FLIPPED, DESTINATION, false)).toEqual(DESTINATION_STYLE)
  })

  it('横幅翻转时按缩放修正横向原点', () => {
    expect(deckFigureStyle(CAL, DESTINATION_FLIPPED, false)).toEqual({
      objectPosition: '64% 5%',
      transformOrigin: '48.9% 42%',
      transform: 'scale(1.18) scaleX(-1)',
    })
  })

  it('窄屏保留独立的竖图构图和朝向', () => {
    expect(deckFigureStyle(CAL_FLIPPED, DESTINATION, true)).toEqual({
      objectPosition: '94%',
      transformOrigin: '50% 48.6%',
      transform: 'scale(1.29496) scaleX(-1)',
    })
  })

  it('缺横幅时保留已校准的竖图，两者都缺时居中', () => {
    expect(deckFigureStyle(CAL, undefined, false)).toEqual(deckFigureStyle(CAL, DESTINATION, true))
    expect(deckFigureStyle(undefined, undefined, false)).toEqual({
      objectPosition: '50%',
      transformOrigin: '50% 50%',
      transform: 'scale(1) scaleX(1)',
    })
  })
})
