<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { FilterKey } from '@/components/list/FilterDropdown.vue'
import type { CatalogColumn } from '@/components/list/CatalogTable.vue'
import { ATTR_CODES, SPEC_CODES } from '@/domain/enums'
import { useAsyncResource } from '@/composables/useAsyncResource'
import { useCatalogList } from '@/composables/useCatalogList'
import { useCatalogSort } from '@/composables/useCatalogSort'
import { useAgentsViewVersion } from '@/composables/useAgentsViewVersion'
import { listFor } from '@/data/resources'
import type { CharacterListItem } from '@/data/types'
import { pickName } from '@/utils/names'
import { latinDecor } from '@/utils/latinDecor'
import { pickText } from '@/domain/lang'
import { useLocale } from '@/composables/useLocale'
import { useUiText } from '@/composables/useUiText'
import { usePageMeta } from '@/composables/usePageMeta'
import { catalogEntry } from '@/domain/catalog'
import {
  AgentCardGrid,
  AgentCardList,
  AgentTableList,
  AsyncState,
  CatalogTableSkeleton,
  FilterDropdown,
  ListPage,
  SearchField,
} from '@/components'

usePageMeta()

/** 详情路由前缀与名录取数均由 catalog 派生（单一事实源，禁止手写第二份类目路径） */
const cat = catalogEntry('/agents')
const base = cat.path

/** 当前展示语言：名录按语言落盘，语言一变这里的取数会重新拉（见 useAsyncResource） */
const { lang } = useLocale()
const { t } = useUiText()
const eyebrow = computed(() => latinDecor('Agents', pickText(cat.label, lang.value)))

/** 陈列版本：本机偏好（卡片 / 表格），切换入口就在工具栏——读者不必离开名录页 */
const { agentsViewVersion, setAgentsViewVersion } = useAgentsViewVersion()
const isCards = computed(() => agentsViewVersion.value === 'cards')

const { data, status, error, reload } = useAsyncResource(() =>
  listFor<CharacterListItem>(cat, lang.value),
)

const route = useRoute()
const router = useRouter()
const ranks = computed(() => [...new Set((data.value ?? []).flatMap(row => row.rank == null ? [] : [row.rank]))].sort((a, b) => b - a))
const camps = computed(() => {
  const map = new Map<number, string>()
  for (const row of data.value ?? []) {
    if (row.camp !== undefined && row.camp_name) map.set(row.camp, row.camp_name)
  }
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([code, name]) => ({ code, name }))
})

/** 陈列顺序两版共用：默认编号倒序（键 id/name/rarity 照读历史 ?sort=&dir= 深链） */
const choices = computed(() => ({
  attr: ATTR_CODES as readonly number[],
  prof: SPEC_CODES as readonly number[],
  camp: camps.value.map(c => c.code),
  rank: ranks.value as readonly number[],
}))
const filterKeys = Object.keys(choices.value) as FilterKey[]
const selection = computed(() => {
  const result = {} as Record<FilterKey, number[]>
  for (const key of filterKeys) {
    const raw = String(route.query[key] ?? '').split(',').map(Number)
    result[key] = choices.value[key].filter(v => raw.includes(v))
  }
  return result
})

watch([selection, data], () => {
  if (!data.value?.length || route.path !== base) return
  const next = { ...route.query }
  for (const key of filterKeys) {
    if (next[key] == null) continue
    const valid = selection.value[key].join(',')
    if (valid) next[key] = valid
    else delete next[key]
  }
  if (filterKeys.some(k => next[k] !== route.query[k])) void router.replace({ query: next })
}, { immediate: true })

function changeFilter(key: FilterKey, values: number[]) {
  void router.replace({ query: { ...route.query, [key]: values.join(',') || undefined } })
}

const { query, filtered, count } = useCatalogList<CharacterListItem>({
  items: () => (data.value ?? []).filter(row => {
    const fields = { attr: row.element, prof: row.type, camp: row.camp, rank: row.rank }
    return filterKeys.every(key => {
      const values = selection.value[key]
      const value = fields[key]
      return !values.length || (value != null && values.includes(value))
    })
  }),
  keywords: row => [row.camp_name ?? ''],
})
watch(() => route.query.q, q => { query.value = String(q ?? '') }, { immediate: true })
watch(query, q => {
  if (q !== (route.query.q ?? '')) void router.replace({ query: { ...route.query, q: q || undefined } })
})
const hasActiveFilter = computed(() => !!query.value || filterKeys.some(k => selection.value[k].length))
function reset() {
  const next = { ...route.query }
  for (const key of [...filterKeys, 'q']) delete next[key]
  void router.replace({ query: next })
}

const stats = ['hp', 'atk', 'def'] as const
const showStats = ref(stats.some(k => k === route.query.sort))
const columns = computed<CatalogColumn[]>(() => {
  const expanded = showStats.value
  return [
    { key: 'name', label: t.value.list.code, width: expanded ? '23%' : '29%' },
    { key: 'rarity', label: t.value.list.rarity, align: 'right' as const, width: '10%' },
    { key: 'attr', label: t.value.list.element, width: expanded ? '11%' : '15%' },
    { key: 'prof', label: t.value.list.profession, width: expanded ? '11%' : '15%' },
    { key: 'camp', label: t.value.list.camp, width: expanded ? '17%' : '31%' },
    ...(expanded ? stats.map(key => ({ key, label: t.value.detail[key], cls: 'stat-col', width: '8%' })) : []),
  ].map(c => ({ ...c, sortable: true }))
})
const { sorted, sortKey, sortDir, toggle } = useCatalogSort(
  filtered,
  [
    { key: 'id', value: (r) => r.Id },
    { key: 'name', value: (r) => pickName(r, lang.value) },
    { key: 'rarity', value: (r) => r.rank ?? -1 },
    { key: 'attr', value: (r) => r.element },
    { key: 'prof', value: (r) => r.type },
    { key: 'camp', value: (r) => r.camp_name },
    ...stats.map(key => ({ key, value: (r: CharacterListItem) => r.max_stats?.[key] })),
  ],
  { defaultKey: 'id', defaultDir: 'desc', syncRoute: true },
)
function setSort(key: string) {
  sortKey.value = key
  sortDir.value = key === 'id' || key === 'rarity' || stats.some(k => k === key) ? 'desc' : 'asc'
}
watch(showStats, visible => {
  if (!visible && stats.some(k => k === sortKey.value)) setSort('id')
})
</script>

<template>
  <ListPage class="agents">
    <header v-reveal class="page-head">
      <p v-if="eyebrow" class="eyebrow mono">{{ eyebrow }}</p>
      <div class="heading">
        <h1 class="page-title">{{ pickText(cat.label, lang) }}</h1>
        <span v-if="data" class="count mono" role="status">{{ count }}<template v-if="hasActiveFilter"> / {{ data.length }}</template></span>
        <button v-if="hasActiveFilter" type="button" class="reset" @click="reset">{{ t.list.resetFilters }}</button>
      </div>
    </header>

    <div v-reveal="90" class="toolbar">
      <div class="toolbar-left">
        <FilterDropdown
          :selection="selection"
          :camps="camps"
          :ranks="ranks"
          @change="changeFilter"
        />
      </div>
      <div class="toolbar-right">
        <div v-if="!isCards" class="ordering">
          <select :value="sortKey" :aria-label="t.list.sortLabel" @change="setSort(($event.target as HTMLSelectElement).value)">
            <option value="id">{{ t.list.defaultSort }}</option>
            <option v-for="col in columns" :key="col.key" :value="col.key">{{ col.label }}</option>
          </select>
          <button v-if="sortKey !== 'id'" type="button" :aria-label="t.list.sortLabel + (sortDir === 'asc' ? t.list.sortAsc : t.list.sortDesc)" @click="sortDir = sortDir === 'asc' ? 'desc' : 'asc'">{{ sortDir === 'asc' ? '↑' : '↓' }}</button>
        </div>
        <div class="view-switch" role="group" :aria-label="t.list.viewMode">
          <button
            type="button"
            class="view-btn"
            :class="{ on: agentsViewVersion === 'cards' }"
            :aria-pressed="agentsViewVersion === 'cards'"
            @click="setAgentsViewVersion('cards')"
          >
            {{ t.list.viewCards }}
          </button>
          <button
            type="button"
            class="view-btn"
            :class="{ on: agentsViewVersion === 'table' }"
            :aria-pressed="agentsViewVersion === 'table'"
            @click="setAgentsViewVersion('table')"
          >
            {{ t.list.viewTable }}
          </button>
        </div>
        <SearchField v-model="query" :placeholder="t.list.searchAgent" />
      </div>
    </div>

    <label v-if="!isCards" class="stats-toggle">
      <input v-model="showStats" type="checkbox" />
      {{ t.list.maxStats }}
    </label>

    <AsyncState
      :status="status"
      :error="error"
      :retry="reload"
      :empty="status === 'success' && !data?.length"
    >
      <template #skeleton>
        <AgentCardGrid v-if="isCards" skeleton :items="[]" :base="base" />
        <CatalogTableSkeleton v-else :cols="columns.length" />
      </template>

      <div v-reveal="160" class="list-body">
        <AgentCardList
          v-if="isCards"
          :items="sorted"
          :base="base"
          :show-clear="hasActiveFilter"
          :empty-text="t.noMatch.agents"
          @clear="reset"
        />
        <AgentTableList
          v-else
          :columns="columns"
          :sort="sortKey"
          :sort-dir="sortDir"
          @sort="toggle"
          :items="sorted"
          :base="base"
          :show-clear="hasActiveFilter"
          :empty-text="t.noMatch.agents"
          @clear="reset"
        />
      </div>
    </AsyncState>
  </ListPage>
</template>

<style scoped>
.agents.wrap.page { padding-top: clamp(20px, 3vw, 38px); }
.agents .page-head { margin-bottom: 22px; }
.heading, .ordering, .stats-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
}
.heading { align-items: baseline; gap: 16px; }
.count { color: var(--amber-hi); font-size: var(--fs-body); }
.reset, .ordering button, .ordering select {
  color: var(--ink-1);
  font-size: var(--fs-small);
  background: var(--bg-1);
  border: 0;
  cursor: pointer;
  padding: 7px 8px;
}
.reset { margin-left: auto; color: var(--amber-hi); }
.ordering { gap: 0; border: var(--rule); border-radius: 2px; }
.ordering select { min-width: 0; max-width: 145px; min-height: 35px; }
.ordering button { border-left: var(--rule); }
@media (min-width: 901px) {
  .ordering { display: none; }
}
.stats-toggle {
  width: fit-content;
  margin: -6px 0 12px auto;
  color: var(--ink-1);
  font-size: var(--fs-small);
  cursor: pointer;
  accent-color: var(--amber);
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-inline);
  margin-bottom: 20px;
}

.toolbar-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  /* 窄于一行放不下时（约 721–790 区间）这一组单独折到第二行，靠右贴齐版心右缘 */
  margin-left: auto;
}

.toolbar :deep(.search) {
  min-width: 185px;
  width: 205px;
}

/* 陈列版本切换：两格方角按钮，选中格琥珀底 + 琥珀字（与筛选触发钮同一套发丝线语言） */
.view-switch {
  display: inline-flex;
  flex: none;
  border: 1px solid var(--line-1);
  border-radius: 2px;
}

.view-btn {
  padding: 7px 12px;
  background: none;
  border: 0;
  border-radius: 0;
  color: var(--ink-1);
  font-size: var(--fs-small);
  letter-spacing: 0.06em;
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--t-fast) var(--ease), background-color var(--t-fast) var(--ease);
}

.view-btn + .view-btn {
  border-left: 1px solid var(--line-1);
}

.view-btn.on {
  color: var(--amber-hi);
  background: var(--amber-dim);
}

@media (hover: hover) {
  .view-btn:not(.on):hover {
    color: var(--ink-0);
    background: var(--bg-2);
  }
}

.view-btn:focus-visible {
  position: relative;
  z-index: 1;
  outline: 1px solid var(--focus);
  outline-offset: 2px;
}

@media (max-width: 1120px) {
  .toolbar-right {
    margin-left: 0;
    width: 100%;
  }

  .toolbar :deep(.search) {
    flex: 1 1 auto;
    min-width: 0;
  }
}

@media (max-width: 720px) {
  .toolbar {
    flex-direction: column;
    align-items: stretch;
    justify-content: flex-start;
    gap: 10px;
  }

  .toolbar-left :deep(.filter-dropdown) {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(0, 1.2fr);
    gap: 5px;
    flex: 1 1 100%;
  }

  .toolbar-left :deep(.filter-dropdown .group) {
    flex: 1 1 auto;
    min-width: 0;
  }

  .toolbar-left :deep(.filter-dropdown .trigger) {
    width: 100%;
  }

  .toolbar-left :deep(.filter-dropdown .caret) {
    margin-left: auto;
  }

  .toolbar-left :deep(.filter-dropdown .trigger-label) {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .toolbar-right {
    width: 100%;
    flex-wrap: wrap;
    justify-content: space-between;
  }

  .view-btn {
    min-height: 44px;
    padding: 7px 12px;
  }

  .toolbar-right:not(:has(.ordering)) :deep(.search) { flex: 1 1 0; }
  .toolbar-right:has(.ordering) :deep(.search) { flex-basis: 100%; }
  .toolbar-left :deep(.group:nth-child(2) .popover) { left: 0; right: auto; }
  .toolbar-left :deep(.group:nth-child(3) .popover) { right: -12vw; }
  .toolbar-left :deep(.opt-label) { white-space: normal; overflow-wrap: anywhere; }

  .ordering select, .ordering button { min-height: 42px; }
  .ordering { max-width: 50%; }
  .agents .page-head { margin-bottom: 14px; }
  .toolbar { margin-bottom: 14px; }
  .toolbar-left :deep(.popover) { width: max-content; max-width: min(68vw, 320px); }
}
</style>
