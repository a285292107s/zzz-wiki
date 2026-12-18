<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ListPage } from '@/components'
import { useUiText } from '@/composables/useUiText'
import { useLocale } from '@/composables/useLocale'
import { useDataVersion } from '@/composables/useDataVersion'
import { usePageMeta } from '@/composables/usePageMeta'
import { useAsyncResource } from '@/composables/useAsyncResource'
import { useLibrary } from '@/composables/useLibrary'
import { buildIndex, clearRecent, useRecentItems } from '@/composables/useQuickSearch'
import { CATALOG, catalogByPath } from '@/domain/catalog'
import { pickText } from '@/domain/lang'
import report from '@/data/changes.json'

usePageMeta()
const { t } = useUiText()
const { lang } = useLocale()
const route = useRoute()
const { version } = useDataVersion()
const { favorites, updated, storageError, toggle, assign } = useLibrary()
const history = useRecentItems(100)
const { data, status, reload } = useAsyncResource(() => buildIndex(lang.value))
const entries = computed(() => new Map(data.value?.map(item => [item.to, item.label])))
const lists = computed(() => [...new Set(favorites.value.map(item => item.list).filter(Boolean))])
const group = ref('')
const tabs = ['saved', 'history', 'updates'] as const
const active = computed(() => tabs.find(tab => tab === route.query.tab) ?? 'saved')
const updates = Object.entries(report.items).sort((a, b) => Number(b[1].includes('added')) - Number(a[1].includes('added')))
const changes = new Map<string, string[]>(updates)
const preview = computed(() => active.value === 'saved' && !favorites.value.length)
const rows = computed(() => {
  if (preview.value) return updates.slice(0, 4).map(([to]) => ({ to, label: to.split('/').pop()! }))
  if (active.value === 'history') return history.value
  if (active.value === 'updates') return updates.map(([to]) => ({ to, label: to.split('/').pop()! }))
  return favorites.value.filter(item => !lists.value.includes(group.value) || group.value === item.list)
})
function category(to: string) {
  const entry = catalogByPath(to.slice(0, to.lastIndexOf('/')))
  return entry ? pickText(entry.label, lang.value) : ''
}
function sections(to: string) {
  return changes.get(to)?.map(key => t.value.library[key as 'added' | 'skill' | 'stats' | 'info']).join(' · ')
}
function clear() {
  if (window.confirm(t.value.library.confirm)) clearRecent()
}
function save(to: string, event: Event) {
  const form = event.currentTarget as HTMLFormElement
  assign(to, String(new FormData(form).get('list') ?? ''))
  group.value = ''
}
</script>

<template>
  <ListPage>
    <header class="page-head">
      <h1 class="page-title">{{ t.library.title }}</h1>
      <p class="page-sub">{{ t.library.hint }}</p>
    </header>
    <nav class="tabs mono" :aria-label="t.library.title">
      <RouterLink v-for="(tab, i) in tabs" :key="tab" :to="{ path: '/library', query: { tab } }"
        :aria-current-value="active === tab ? 'page' : false" :class="{ current: active === tab }">
        {{ t.library[tab] }} <small>{{ [favorites.length, history.length, updates.length][i] }}</small>
      </RouterLink>
    </nav>
    <p v-if="storageError" role="status">{{ t.library.storage }}</p>
    <button v-if="status === 'error'" type="button" @click="reload">{{ t.state.loadFailedTitle }} · {{ t.state.reload }}</button>
    <div v-if="preview" class="tools">
      <span>{{ t.library.empty }}</span>
      <RouterLink v-for="cat in CATALOG" :key="cat.path" :to="cat.path">{{ pickText(cat.label, lang) }} →</RouterLink>
    </div>
    <div v-if="active === 'updates' || preview" class="tools">
      <RouterLink v-if="preview" to="/library?tab=updates">{{ t.library.updates }} →</RouterLink>
      <strong class="mono">{{ report.from }} → {{ version || report.live }}</strong>
      <span>{{ t.library.note }}</span>
    </div>
    <div v-if="active === 'saved' && lists.length" class="tools">
      <select v-model="group" :aria-label="t.library.all">
        <option value="">{{ t.library.all }}</option>
        <option v-for="name in lists" :key="name">{{ name }}</option>
      </select>
    </div>
    <button v-if="active === 'history' && rows.length" type="button" @click="clear">{{ t.library.clear }}</button>
    <datalist id="groups"><option v-for="name in lists" :key="name" :value="name" /></datalist>
    <p v-if="!rows.length && !preview" class="tools">{{ t.library.empty }}</p>
    <ul class="records">
      <li v-for="row in rows" :key="row.to">
        <RouterLink :to="row.to">
          <span class="mono">{{ category(row.to) }}</span>
          <strong>{{ entries.get(row.to) ?? row.label }}</strong>
          <small v-if="active === 'updates' || preview">{{ sections(row.to) }}</small>
          <small v-else-if="updated.some(item => item.to === row.to)">{{ t.library.updated }} · {{ sections(row.to) }}</small>
        </RouterLink>
        <form v-if="active === 'saved' && !preview" @submit.prevent="save(row.to, $event)">
          <input name="list" list="groups" maxlength="40" :aria-label="t.library.list + ' · ' + row.label"
            :placeholder="t.library.list" :value="favorites.find(item => item.to === row.to)?.list" />
          <button type="submit">{{ t.library.apply }}</button>
          <button type="button" @click="toggle(row.to, row.label)">{{ t.library.remove }}</button>
        </form>
      </li>
    </ul>
  </ListPage>
</template>

<style scoped>
.tabs, .tools, li, li a, form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 20px;
}
.tabs { border-bottom: var(--rule); margin-block: 24px 12px; }
.tabs a { padding-block: 12px; border-bottom: 2px solid transparent; }
.tabs .current { border-color: currentColor; color: var(--amber-hi); }
.records { list-style: none; margin: 0; padding: 0; }
li { border-bottom: var(--rule); padding-block: 12px; overflow-wrap: anywhere; }
li a { flex: 1 1 260px; min-height: 42px; }
li span, .tools, button, input, select { color: var(--ink-1); font-size: var(--fs-caption); }
li span { min-width: 7em; }
.tools a { color: var(--amber); padding-block: 6px; }
.tools { padding-block: 16px; line-height: 1.7; }
small, button:hover, a:hover { color: var(--amber-hi); }
button, input, select { min-height: 40px; }
form { max-width: 100%; gap: 8px 12px; }
input, select { max-width: 100%; background: transparent; border: var(--rule); padding: 6px 10px; }
input { width: 12em; min-width: 0; }
select { color-scheme: dark; }
@media (max-width: 600px) {
  .tabs { gap: 4px 14px; font-size: var(--fs-caption); }
  form { width: 100%; }
  input { flex: 1 1 7em; }
}
</style>
