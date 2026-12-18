<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { usePageMeta } from '@/composables/usePageMeta'
import { useLocale, useChinesePageLang } from '@/composables/useLocale'
import { useUiText } from '@/composables/useUiText'
import { useDataVersion } from '@/composables/useDataVersion'
import { useDetailNavigation } from '@/composables/useDetailNavigation'
import { FORMULA_GUIDE, LAB_LABELS, zoneById } from '@/data/formulaGuide'
import { ListPage } from '@/components'
import FormulaMath from '@/components/formula/FormulaMath.vue'
import FamilyMatrix from '@/components/formula/FamilyMatrix.vue'
import ZoneLedger from '@/components/formula/ZoneLedger.vue'
import SettlementBench from '@/components/formula/SettlementBench.vue'
import DefenseLab from '@/components/formula/DefenseLab.vue'
import DazeLab from '@/components/formula/DazeLab.vue'
import ShieldLab from '@/components/formula/ShieldLab.vue'
import InterruptLab from '@/components/formula/InterruptLab.vue'

const { lang } = useLocale()
const { t } = useUiText()

useChinesePageLang()
usePageMeta(FORMULA_GUIDE.title, FORMULA_GUIDE.sub)

const parts = FORMULA_GUIDE.parts
const route = useRoute()
const menuOpen = ref(false)
const menuButton = ref<HTMLButtonElement>()
const list = ref<HTMLElement>()
const normal = FORMULA_GUIDE.families.find(f => f.id === 'normal')!
const chapters = parts.map(part => ({
  id: part.id, label: part.title, no: part.no,
  items: part.blocks.flatMap(block => {
    if (block.k === 'zones') return block.ids.map(id => ({ id: 'z-' + id, label: zoneById(id)!.name }))
    if (block.k === 'bench') return [{ id: 'bench', label: '伤害试算' }]
    if (block.k === 'formula' && block.anchor) return [{ id: block.anchor, label: block.label }]
    if (block.k === 'facts' && block.anchor && block.title) return [{ id: block.anchor, label: block.title }]
    if (block.k in LAB_LABELS) return [{ id: block.k, label: LAB_LABELS[block.k as keyof typeof LAB_LABELS] }]
    return []
  }),
}))
const nav = chapters.flatMap(chapter => [chapter, ...chapter.items])
const shortcuts = nav.filter(item => item.id === 'bench' || item.id in LAB_LABELS)
const toolsMenu = ref<HTMLDetailsElement>()
const { activeSection, activate } = useDetailNavigation()
const activeChapter = computed(() => chapters.find(chapter =>
  chapter.id === activeSection.value || chapter.items.some(item => item.id === activeSection.value)
) ?? chapters[0]!)
const expandedChapter = ref(chapters[0]!.id)

watch(activeChapter, (chapter, _, onCleanup) => {
  const timer = window.setTimeout(() => { expandedChapter.value = chapter.id }, 100)
  onCleanup(() => window.clearTimeout(timer))
})

function followLink(id: string) {
  menuOpen.value = false
  if (toolsMenu.value) toolsMenu.value.open = false
  openItem(id)
}

function openItem(id: string) {
  const target = document.getElementById(id)
  if (target instanceof HTMLDetailsElement) target.open = true
}

onMounted(() => {
  openItem(route.hash.slice(1))
  activate(nav.map(item => item.id))
})
watch(() => route.hash, hash => openItem(hash.slice(1)), { flush: 'post' })
function revealCurrent() {
  const index = list.value
  if (!index?.clientHeight || expandedChapter.value !== activeChapter.value.id || toolsMenu.value?.open) return
  const current = index.querySelector<HTMLElement>('[aria-current]')
  if (!current) return
  const height = current.offsetHeight
  const margin = Math.min(height * 2, index.clientHeight / 4)
  const top = current.getBoundingClientRect().top - index.getBoundingClientRect().top + index.scrollTop
  const bottom = top + height
  if (top < index.scrollTop + margin) {
    index.scrollTo({ top: top - margin })
  } else if (bottom > index.scrollTop + index.clientHeight - margin) {
    index.scrollTo({ top: bottom + margin - index.clientHeight })
  }
}
watch([activeSection, expandedChapter, menuOpen], revealCurrent, { flush: 'post' })

const { version, updatedAt, versionLabel } = useDataVersion()
</script>

<template>
  <ListPage>
    <div class="manual">
      <header id="part-00" class="manual-head" tabindex="-1">
        <h1 class="page-title">{{ FORMULA_GUIDE.title }}</h1>
        <span class="edition">机制版本 2.0</span>
      </header>
      <p v-if="lang !== 'zh'" class="zh-only" role="note">
        <b class="mono">{{ t.longform.chineseOnly }}</b>
        <span>{{ t.longform.chineseOnlyNote }}</span>
      </p>

      <details class="sources">
        <summary>出处与版本说明</summary>
        <div class="notice">
          <p>{{ FORMULA_GUIDE.source.title }} · {{ FORMULA_GUIDE.source.byline }}</p>
          <p>{{ FORMULA_GUIDE.source.dates }}
            <a v-for="o in FORMULA_GUIDE.source.outlets" :key="o.url" :href="o.url" target="_blank" rel="noopener" :title="o.note">{{ o.label }}</a>
          </p>
          <p v-if="version">站内档案数据 {{ versionLabel('LIVE') }} <span v-if="updatedAt">（{{ updatedAt }}）</span></p>
          <p v-for="n in FORMULA_GUIDE.notice" :key="n">{{ n }}</p>
          <p>可在<RouterLink to="/agents">代理人名录</RouterLink>中查看不同等级的基础属性和技能倍率。</p>
        </div>
      </details>

      <div class="manual-body">
        <nav class="contents" aria-label="战斗公式目录" @keydown.esc="menuOpen = false; menuButton?.focus()"
          @focusout="!($event.currentTarget as HTMLElement).contains($event.relatedTarget as Node) && (menuOpen = false)">
          <button ref="menuButton" data-anchor-bar class="menu" aria-controls="formula-index" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">
            目录 <span>{{ nav.find(item => item.id === activeSection)?.label }}</span> {{ menuOpen ? '收起' : '展开' }}
          </button>
          <div id="formula-index" ref="list" :class="{ expanded: menuOpen }">
            <div v-for="chapter in chapters" :key="chapter.id" class="chapter-group">
              <RouterLink :to="{ hash: '#' + chapter.id }" class="chapter"
                :class="{ selected: activeChapter.id === chapter.id }"
                :aria-current="activeSection === chapter.id ? 'location' : undefined"
                @click="followLink(chapter.id)">
                <span class="mono">{{ chapter.no }}</span>{{ chapter.label }}
              </RouterLink>
              <div v-if="chapter.items.length" class="subnav" :inert="expandedChapter !== chapter.id"
                @transitionend.self="revealCurrent">
                <div>
                  <RouterLink v-for="item in chapter.items" :key="item.id" :to="{ hash: '#' + item.id }"
                    :aria-current="activeSection === item.id ? 'location' : undefined"
                    @click="followLink(item.id)">{{ item.label }}</RouterLink>
                </div>
              </div>
            </div>
            <details ref="toolsMenu" class="shortcuts">
              <summary>快捷工具</summary>
              <RouterLink v-for="item in shortcuts" :key="item.id" :to="{ hash: '#' + item.id }"
                @click="followLink(item.id)">{{ item.label }}</RouterLink>
            </details>
          </div>
        </nav>
        <div class="text">
          <section v-for="part in parts" :id="part.id" :key="part.id" tabindex="-1">
            <h2><span class="mono">{{ part.no }}</span>{{ part.title }}</h2>
            <p class="part-lead">{{ part.lead }}</p>
            <template v-for="(block, bi) in part.blocks" :key="bi">
              <p v-if="block.k === 'prose'" class="prose">{{ block.text }}</p>
              <template v-else-if="block.k === 'families'">
                <h3 class="block-title">{{ normal.name }}</h3>
                <p class="product">
                  <span v-for="(id, i) in normal.chain" :key="id">
                    <span v-if="i" class="times">×</span>
                    <RouterLink :to="{ hash: '#z-' + id }">{{ zoneById(id)?.name }}</RouterLink>
                  </span>
                </p>
                <p class="prose">贯穿伤害用<RouterLink to="#z-pierce">贯穿增伤区</RouterLink>替代防御区，其余乘区相同。</p>
                <details class="tool">
                  <summary>四类伤害的乘区对照</summary>
                  <FamilyMatrix />
                </details>
              </template>
              <details v-else-if="block.k === 'bench'" id="bench" class="tool" tabindex="-1">
                <summary>伤害试算<span>常规伤害 / 贯穿伤害</span></summary>
                <SettlementBench />
              </details>

              <ZoneLedger v-else-if="block.k === 'zones'" :ids="block.ids" />

              <div v-else-if="block.k === 'formula'" :id="block.anchor" :tabindex="block.anchor ? -1 : undefined" class="formula-block">
                <h3 class="block-title">{{ block.label }}</h3>
                <div class="formula-body">
                  <FormulaMath :tokens="block.formula" size="lg" />
                </div>
                <p v-if="block.note" class="block-note">{{ block.note }}</p>
              </div>

              <div v-else-if="block.k === 'table'" class="table-block">
                <h3 v-if="block.title" class="block-title">{{ block.title }}</h3>
                <div
                  v-scroll-region="block.title ? `${block.title}（表格，可横向滚动）` : '数据表（可横向滚动）'"
                  class="table-wrap"
                >
                  <table class="hairline-table" :style="{ minWidth: block.width === 'wide' ? '760px' : '440px' }">
                    <thead>
                      <tr>
                        <th v-for="col in block.columns" :key="col" scope="col">{{ col }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(row, ri) in block.rows" :key="ri">
                        <th scope="row">{{ row[0] }}</th>
                        <td v-for="(cell, ci) in row.slice(1)" :key="ci">{{ cell }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p v-if="block.note" class="block-note">{{ block.note }}</p>
              </div>

              <div v-else-if="block.k === 'cards'" class="cards">
                <h3 v-if="block.title" class="block-title">{{ block.title }}</h3>
                <p v-if="block.note" class="block-note">{{ block.note }}</p>
                <div class="card-grid">
                  <article v-for="item in block.items" :key="item.name" class="card-item">
                    <h4 class="card-name">
                      {{ item.name }}
                      <span v-if="item.en" class="card-en mono">{{ item.en }}</span>
                    </h4>
                    <ul class="card-lines">
                      <li v-for="(line, li) in item.lines" :key="li">{{ line }}</li>
                    </ul>
                  </article>
                </div>
              </div>

              <div v-else-if="block.k === 'facts'" :id="block.anchor" :tabindex="block.anchor ? -1 : undefined" class="facts">
                <h3 v-if="block.title" class="block-title">{{ block.title }}</h3>
                <dl class="fact-list">
                  <div v-for="f in block.items" :key="f.k" class="fact">
                    <dt>{{ f.k }}</dt>
                    <dd>{{ f.v }}</dd>
                  </div>
                </dl>
              </div>

              <DefenseLab v-else-if="block.k === 'defense-lab'" />
              <DazeLab v-else-if="block.k === 'daze-lab'" />
              <ShieldLab v-else-if="block.k === 'shield-lab'" />
              <InterruptLab v-else-if="block.k === 'interrupt-lab'" />
            </template>
          </section>
        </div>
      </div>
    </div>
  </ListPage>
</template>

<style scoped>
.manual {
  max-width: 1100px;
  margin: 0 auto;
}
.manual-head, h2, .menu {
  display: flex;
  align-items: baseline;
  gap: 16px;
}
.edition, .sources, .zh-only, .tool summary span {
  font-size: var(--fs-caption);
  color: var(--ink-2);
}
.sources { margin: 10px 0 24px; }
summary {
  width: fit-content;
  padding-block: 8px;
  cursor: pointer;
}
.notice {
  line-height: 1.8;
  max-width: 74ch;
}
.notice p + p { margin-top: 6px; }
.notice a, .prose a {
  color: var(--ink-0);
  text-decoration: underline;
  text-underline-offset: 4px;
  margin-inline: 4px;
}
.manual-body {
  border-top: var(--rule);
  display: grid;
  grid-template-columns: 208px minmax(0, 820px);
  gap: clamp(32px, 5vw, 72px);
  padding-top: 28px;
}
.contents {
  position: sticky;
  top: calc(var(--masthead-h) + 14px);
  align-self: start;
  border-right: var(--rule);
}
.menu { display: none; }
#formula-index {
  position: relative;
  max-height: calc(100dvh - var(--masthead-h) - 40px);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--line-2) transparent;
}
#formula-index:is(:hover, :focus-within) {
  scrollbar-color: var(--ink-2) transparent;
}
@media (prefers-reduced-motion: no-preference) {
  #formula-index {
    scroll-behavior: smooth;
    transition: scrollbar-color 180ms ease;
  }
}
.contents a {
  display: block;
  padding: 5px 8px 5px 32px;
  line-height: 1.55;
  font-size: var(--fs-small);
  color: var(--ink-2);
  border-left: 2px solid transparent;
}
.contents .chapter {
  padding-left: 9px;
  color: var(--ink-0);
  font-size: var(--fs-md);
  font-family: var(--serif);
}
.chapter-group + .chapter-group { margin-top: 6px; }
.contents .chapter.selected { color: var(--amber-hi); }
.subnav { display: grid; grid-template-rows: 1fr; }
.subnav[inert] { grid-template-rows: 0fr; }
.subnav > div { min-height: 0; overflow: hidden; }
@media (prefers-reduced-motion: no-preference) {
  .subnav { transition: grid-template-rows 180ms ease; }
}
.shortcuts {
  margin-top: 12px;
  padding-top: 8px;
  border-top: var(--rule);
}
.shortcuts summary {
  padding: 6px 11px;
  font-size: var(--fs-small);
  color: var(--ink-1);
}
.chapter span, h2 span {
  color: var(--ink-2);
  font-size: var(--fs-caption);
  margin-right: 9px;
}
.contents [aria-current] { border-color: var(--amber); }
.contents [aria-current], .manual a:hover, summary:hover, details[open] > summary {
  color: var(--amber-hi);
}
.text { min-width: 0; }
section + section {
  border-top: 1px solid var(--line-2);
  margin-top: 40px;
  padding-top: 28px;
}
h2 {
  font: 500 var(--fs-title)/1.4 var(--serif);
  color: var(--ink-0);
}
.part-lead, .prose {
  margin: 12px 0 22px;
  font-size: var(--fs-md);
  line-height: 1.85;
  color: var(--ink-1);
}
.product {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 10px;
  font: 500 var(--fs-lead)/1.8 var(--serif);
  color: var(--ink-0);
}
.product > span { white-space: nowrap; }
.times { margin-right: 10px; color: var(--ink-2); }
.tool { border-top: var(--rule); }
.tool summary { padding: 14px 0; font-size: var(--fs-md); }
.tool summary span { margin-left: 16px; }
@media (max-width: 900px) {
  .manual-body { display: block; padding-top: 0; }
  .contents {
    top: calc(var(--masthead-h) - 2px);
    z-index: 4;
    background: var(--bg-1);
    border-right: none;
    border-bottom: var(--rule);
    margin-bottom: 22px;
  }
  .menu {
    display: flex;
    width: 100%;
    align-items: center;
    min-height: 46px;
    color: var(--ink-0);
    font-size: var(--fs-small);
  }
  .menu span { flex: 1; text-align: left; color: var(--ink-2); }
  #formula-index {
    display: none;
    position: absolute;
    inset: 100% 0 auto;
    max-height: 65dvh;
    background: var(--bg-1);
    border-block: var(--rule);
    padding: 10px 0;
  }
  #formula-index.expanded { display: block; }
  .contents a { padding-block: 9px; }
  .chapter-group + .chapter-group { margin-top: 0; }
  .product { font-size: var(--fs-md); }
  .sources { margin-bottom: 12px; }
}
.formula-block {
  margin-bottom: var(--space-group);
}


.formula-body {
  margin-top: 10px;
  padding: 14px 16px;
  border-left: 2px solid var(--amber);
  background: var(--bg-2);
}

.block-note {
  margin-top: 10px;
  max-width: 68ch;
  font-size: var(--fs-caption);
  line-height: 1.8;
  color: var(--ink-2);
}

.block-title {
  font-family: var(--serif);
  font-weight: 500;
  font-size: var(--fs-lead);
  color: var(--ink-0);
  margin-bottom: 12px;
}

.table-block,
.cards,
.facts {
  margin-bottom: var(--space-group);
}

.table-wrap {
  --table-fade: 28px;
  position: relative;
  overflow-x: auto;
}

.table-wrap[data-scrollable] {
  -webkit-mask-image: linear-gradient(
    90deg,
    #000 0,
    #000 calc(100% - var(--table-fade)),
    transparent 100%
  );
  mask-image: linear-gradient(
    90deg,
    #000 0,
    #000 calc(100% - var(--table-fade)),
    transparent 100%
  );
}

.table-wrap[data-scrollable][data-at-end] {
  -webkit-mask-image: none;
  mask-image: none;
}

.table-wrap[data-scrollable][data-at-end]:not([data-at-start]) {
  -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 var(--table-fade), #000 100%);
  mask-image: linear-gradient(90deg, transparent 0, #000 var(--table-fade), #000 100%);
}

.table-wrap table {
  font-size: var(--fs-caption);
}

.table-wrap th[scope='row'] {
  font-family: var(--serif);
  font-weight: 400;
  font-size: var(--fs-caption);
  letter-spacing: 0;
  text-transform: none;
  color: var(--ink-0);
  white-space: nowrap;
}

.table-wrap td {
  font-size: var(--fs-caption);
  line-height: 1.75;
  color: var(--ink-1);
}

.cards .card-grid {
  display: grid;
  gap: 20px var(--space-group);
}

.card-item {
  padding-left: 16px;
  border-left: 1px solid var(--line-1);
}

.card-name {
  font-family: var(--serif);
  font-weight: 500;
  font-size: var(--fs-md);
  color: var(--ink-0);
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
}

.card-en {
  font-size: var(--fs-nano);
  letter-spacing: 0.16em;
  color: var(--ink-2);
}

.card-lines {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.card-lines li {
  font-size: var(--fs-caption);
  line-height: 1.8;
  color: var(--ink-1);
}

.fact-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  border-top: var(--rule);
  padding-top: 16px;
}

.fact {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 2px 16px;
}

.fact dt {
  font-size: var(--fs-caption);
  letter-spacing: 0.06em;
  color: var(--ink-2);
}

.fact dd {
  max-width: 68ch;
  font-size: var(--fs-small);
  line-height: 1.85;
  color: var(--ink-1);
}


@media (min-width: 720px) {
  .fact {
    grid-template-columns: 128px minmax(0, 1fr);
    align-items: baseline;
  }
}

@media (min-width: 900px) {
  .cards .card-grid {
    display: block;
    column-count: 2;
    column-gap: clamp(28px, 4vw, 56px);
  }

  .card-item {
    break-inside: avoid;
    margin-bottom: 20px;
  }
}
</style>
