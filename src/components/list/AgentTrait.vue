<script setup lang="ts">
import { computed } from 'vue'
import { ELEMENTS, PROFESSIONS } from '@/domain/enums'
import { elementIconUrl, professionIconUrl, specialElementIconUrl } from '@/domain/filterIcons'
import { pickText } from '@/domain/lang'
import { useLocale } from '@/composables/useLocale'
import type { CharacterListItem } from '@/data/types'

const props = defineProps<{ row: CharacterListItem; kind: 'attr' | 'prof' }>()
const { lang } = useLocale()
const trait = computed(() => {
  const { element, special_element, type } = props.row
  if (props.kind === 'prof') {
    if (type == null || !PROFESSIONS[type]) return
    return { label: pickText(PROFESSIONS[type].label, lang.value), icon: professionIconUrl(type) }
  }
  if (element == null || !ELEMENTS[element]) return
  const el = ELEMENTS[element]
  return {
    label: special_element || pickText(el.label, lang.value),
    icon: (special_element ? specialElementIconUrl(element) : null) ?? elementIconUrl(element),
    color: el.color,
  }
})
</script>

<template>
  <span v-if="trait" class="trait" :style="{ '--trait': trait.color }">
    <img v-if="trait.icon" :src="trait.icon" alt="" loading="lazy" />
    {{ trait.label }}
  </span>
</template>

<style scoped>
.trait {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--fs-small);
  color: color-mix(in srgb, var(--trait, var(--ink-1)) 65%, var(--ink-0));
}
img {
  width: 17px;
  height: 17px;
  object-fit: contain;
}
</style>
