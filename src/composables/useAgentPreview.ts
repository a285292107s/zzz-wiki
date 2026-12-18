import { computed, ref } from 'vue'
import {
  CHAR_LEVEL_MAX,
  CHAR_LEVEL_MIN,
  SKILL_LEVEL_CAP,
  SKILL_LEVEL_DEFAULT,
  SKILL_LEVEL_MIN,
  type SkillSlotKey,
} from '@/domain/sections'
import { levelMarksFor, useLevelQuery } from './useEntityLevel'

type Variant = 'base' | 'pot'

export function useAgentPreview(coreMax: () => number) {
  const character = { min: CHAR_LEVEL_MIN, max: CHAR_LEVEL_MAX }
  const skill = { min: SKILL_LEVEL_MIN, max: SKILL_LEVEL_CAP, default: SKILL_LEVEL_DEFAULT }
  const { lv, core, basic, special, chain, assist, dodge } = useLevelQuery({
    lv: character,
    core: { min: 1, get max() { return coreMax() }, queryKey: 'klv' },
    basic: { ...skill, queryKey: 'blv' },
    special: { ...skill, queryKey: 'slv' },
    chain: { ...skill, queryKey: 'clv' },
    assist: { ...skill, queryKey: 'alv' },
    dodge: { ...skill, queryKey: 'dlv' },
  })
  const slots = { basic, special, chain, assist, dodge }
  const levels = { ...slots, ultimate: chain, core }
  const uniformLevel = computed(() =>
    Object.values(slots).every(slot => slot.value === basic.value) ? basic.value : null,
  )
  function setAllLevels(value: number) {
    for (const slot of Object.values(slots)) slot.value = value
  }

  const variant = ref<Variant>('pot')
  const overrides = ref<Partial<Record<SkillSlotKey, Variant>>>({})
  function setVariant(value: Variant, key?: SkillSlotKey) {
    if (!key) {
      variant.value = value
      overrides.value = {}
    } else if (value === variant.value) {
      delete overrides.value[key]
    } else {
      overrides.value[key] = value
    }
  }

  return {
    charLevel: lv, levelMarks: levelMarksFor(character), levels, uniformLevel, setAllLevels,
    variant, overrides, setVariant,
  }
}
