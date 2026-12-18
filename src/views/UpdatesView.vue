<script setup lang="ts">
import { computed } from 'vue'
import { ListPage } from '@/components'
import AsyncState from '@/components/state/AsyncState.vue'
import { useUiText } from '@/composables/useUiText'
import { useLocale } from '@/composables/useLocale'
import { useDataVersion } from '@/composables/useDataVersion'
import { usePageMeta } from '@/composables/usePageMeta'
import { useAsyncResource } from '@/composables/useAsyncResource'
import { buildIndex } from '@/composables/useQuickSearch'
import { CATALOG } from '@/domain/catalog'
import { pickText } from '@/domain/lang'
import report from '@/data/changes.json'

usePageMeta()
const { t } = useUiText()
const { lang } = useLocale()
const { version } = useDataVersion()
const { data, status, error, reload } = useAsyncResource(() => buildIndex(lang.value))
const changes = new Map(Object.entries(report.items))
const groups = computed(() => CATALOG.map(category => {
  const rows = (data.value ?? [])
    .filter(entry => entry.catPath === category.path && changes.has(entry.to))
    .map(entry => {
      const fields = changes.get(entry.to) ?? []
      return {
        entry,
        added: fields.includes('added'),
        summary: fields.map(key => t.value.updates[key as 'added' | 'skill' | 'stats' | 'info']).join(' · '),
      }
    })
    .sort((a, b) => Number(b.added) - Number(a.added))
  return { category, rows }
}).filter(group => group.rows.length))
</script>

<template>
  <ListPage>
    <header class="page-head">
      <p class="eyebrow mono">{{ report.from }} → {{ version || report.live }}</p>
      <h1 class="page-title">{{ t.updates.title }}</h1>
      <p class="page-sub">{{ t.updates.note }}</p>
    </header>
    <AsyncState :status="status" :error="error" :retry="reload" :empty="!groups.length" :empty-text="t.updates.empty">
      <section v-for="{ category, rows } in groups" :key="category.path">
        <div class="section-head">
          <span class="no mono">{{ category.no }}</span>
          <h2>{{ pickText(category.label, lang) }}</h2>
          <span class="en mono">{{ rows.length }}</span>
        </div>
        <ul>
          <li v-for="{ entry, added, summary } in rows" :key="entry.to">
            <RouterLink :to="entry.to">
              <span class="mono">{{ entry.no }}</span>
              <strong>{{ entry.label }}</strong>
              <small :class="{ added }">{{ summary }}</small>
            </RouterLink>
          </li>
        </ul>
      </section>
    </AsyncState>
  </ListPage>
</template>

<style scoped>
section {
  margin-bottom: var(--space-section);
}
ul {
  list-style: none;
  padding: 0;
  margin: 0;
}
li {
  border-top: var(--rule);
}
a {
  display: grid;
  grid-template-columns: 4em minmax(0, 1fr) minmax(0, 38%);
  align-items: center;
  gap: 4px 12px;
  padding-block: 12px;
  min-height: 48px;
  overflow-wrap: anywhere;
}
a .mono, small {
  font-size: var(--fs-caption);
  color: var(--ink-1);
}
small {
  text-align: end;
}
.added, a:hover strong {
  color: var(--amber-hi);
}
@media (max-width: 600px) {
  a {
    grid-template-columns: 3em minmax(0, 1fr);
  }
  small {
    grid-column: 2;
    text-align: start;
  }
}
</style>
