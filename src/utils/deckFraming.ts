import { framingOriginX, framingTransform } from './cameraRect'

export interface DeckCalibration {
  pos: string
  zoom: number
  originY: number
  originX?: number
  flipH?: boolean
}

export interface DeckDestination {
  pos: string
  posY: string
  zoom: number
  originY: number
  originX?: number
  flipH?: boolean
}

const DEFAULT_CALIBRATION: DeckCalibration = { pos: '50%', zoom: 1, originY: 50 }

export function deckFigureStyle(
  portrait: DeckCalibration | undefined,
  hero: DeckDestination | undefined,
  narrow: boolean,
): Record<string, string> {
  const wide = !narrow && hero
  const framing = wide || portrait || DEFAULT_CALIBRATION
  return {
    objectPosition: wide ? `${wide.pos} ${wide.posY}` : framing.pos,
    transformOrigin: `${framingOriginX(framing)}% ${framing.originY}%`,
    transform: framingTransform(framing),
  }
}
