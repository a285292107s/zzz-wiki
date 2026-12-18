<script setup lang="ts">
import type { SortDir } from '@/composables/useCatalogSort'
import { campIconUrl } from '@/domain/filterIcons'
import { iconSources } from '@/data/icons'
import type { CharacterListItem } from '@/data/types'
import { pickName } from '@/utils/names'
import { useLocale } from '@/composables/useLocale'
import { useUiText } from '@/composables/useUiText'
import CatalogTable, { type CatalogColumn } from './CatalogTable.vue'
import NameCell from './NameCell.vue'
import AgentTrait from './AgentTrait.vue'
import Rarity from '@/components/Rarity.vue'

defineProps<{
  items: CharacterListItem[]
  columns: CatalogColumn[]
  sort: string | null
  sortDir: SortDir
  base: string
  emptyText?: string
  showClear?: boolean
}>()

const emit = defineEmits<{ (e: 'clear'): void; (e: 'sort', key: string): void }>()

const { t } = useUiText()
const { lang } = useLocale()
</script>

<template>
  <CatalogTable
    :columns="columns"
    :sort="sort"
    :sort-dir="sortDir"
    @update:sort="emit('sort', $event)"
    :items="items"
    :caption="t.list.agentsSub"
    :show-clear="showClear"
    :empty-text="emptyText"
    @clear="emit('clear')"
  >
    <template #cell-name="{ row }">
      <NameCell
        :to="`${base}/${row.Id}`"
        :srcs="iconSources({ Id: row.Id, icon: row.icon }, 'character')"
        :alt="pickName(row, lang)"
        :fallback="pickName(row, lang)"
        :name="pickName(row, lang)"
        thumb="banner"
      />
    </template>
    <template #cell-attr="{ row }">
      <AgentTrait :row="row" kind="attr" />
    </template>
    <template #cell-prof="{ row }">
      <AgentTrait :row="row" kind="prof" />
    </template>
    <template #cell-camp="{ row }">
      <span class="camp">
        <img v-if="row.camp && campIconUrl(row.camp)" :src="campIconUrl(row.camp)!" alt="" loading="lazy" />
        {{ row.camp_name ?? `C${String(row.camp ?? '—').padStart(2, '0')}` }}
      </span>
    </template>
    <template #cell-rarity="{ row }">
      <Rarity :rank="row.rank" />
    </template>
    <template v-for="key in (['hp', 'atk', 'def'] as const)" :key="key" #[`cell-${key}`]="{ row }">
      <span class="stat mono"><span>{{ t.detail[key] }} </span>{{ row.max_stats?.[key] ?? '—' }}</span>
    </template>
  </CatalogTable>
</template>

<style scoped>
.camp {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--ink-1);
  font-size: var(--fs-small);
  overflow-wrap: anywhere;
}
.camp img {
  width: 22px;
  height: 22px;
  object-fit: contain;
}
.stat span {
  color: var(--ink-2);
  font-size: var(--fs-caption);
}
@media (min-width: 901px) {
  .stat span { display: none; }
  :deep(.d-body td:not(.empty-cell)) { padding: 10px 8px; }
  :deep(thead th) {
    padding: 12px 8px;
    letter-spacing: 0.04em;
    font-size: var(--fs-caption);
    color: var(--ink-1);
    white-space: normal;
  }
  :deep(.sort-btn:not(.active)::after) {
    content: '↕' / '';
    color: var(--ink-2);
  }
  :deep(.stat-col), :deep(thead th:nth-child(n+6)) { text-align: right; }
  :deep(.r) { text-align: center; }
}
@media (max-width: 900px) {
  :deep(.m-meta:has(.stat-col)) {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }
  :deep(.m-cell.stat-col) {
    color: var(--ink-0);
    font-size: var(--fs-small);
  }
  .stat { display: flex; flex-wrap: wrap; gap: 3px; align-items: baseline; }
  .stat span { color: var(--ink-1); }
  .camp { min-width: 0; font-size: var(--fs-caption); }
  .camp img { flex: none; }
}
</style>
