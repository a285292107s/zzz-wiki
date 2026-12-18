<script setup lang="ts">
import { computed, ref } from 'vue'
import { useCatalogList, type AttrFilter, type ProfFilter } from '@/composables/useCatalogList'
import { usePageMeta } from '@/composables/usePageMeta'
import { CATALOG } from '@/domain/catalog'
import { pickText, DEFAULT_LANG } from '@/domain/lang'
import {
  CatalogTable,
  DescRow,
  DetailSection,
  FilterDropdown,
  KeyValueGrid,
  ListPage,
  SearchField,
  type CatalogColumn,
} from '@/components'
import HollowImage from '@/components/HollowImage.vue'
import Rarity from '@/components/Rarity.vue'
import Tags from '@/components/Tags.vue'
import { contrastRatio } from '@/utils/contrast'

usePageMeta()

/* ---------- token 采集（运行时读取，杜绝二次维护） ---------- */

interface TokenRow {
  name: string
  desc: string
  value: string
}

const surfaces = readTokens([
  ['--bg-0', '页面底色'],
  ['--bg-1', '抬升面板'],
  ['--bg-2', '卡面'],
  ['--bg-3', '悬停'],
])

const lines = readTokens([
  ['--line-0', '细分隔'],
  ['--line-1', '主分隔'],
  ['--line-2', '强调分隔'],
])

const inks = readTokens([
  ['--ink-0', '正文'],
  ['--ink-1', '次级正文'],
  ['--ink-2', '弱化'],
  ['--ink-3', '最弱（装饰层）'],
])

const accents = readTokens([
  ['--amber', '信号琥珀'],
  ['--amber-hi', '琥珀高亮'],
  ['--amber-dim', '琥珀低透底'],
  ['--danger', '危险'],
  ['--ok', '通过'],
])

const semantic = readTokens([
  ['--focus', '焦点环'],
  ['--rank-s', '稀有度 S 金'],
  ['--rank-a', '稀有度 A 紫'],
  ['--rank-b', '稀有度 B 绿'],
  ['--violet', '派生技能徽标'],
])

function readTokens(keys: Array<[string, string]>): TokenRow[] {
  const cs = getComputedStyle(document.documentElement)
  return keys.map(([name, desc]) => ({ name, desc, value: cs.getPropertyValue(name).trim() }))
}

const typeTokens = readTokens([
  ['--serif', '衬线（标题族）'],
  ['--sans', '无衬线（正文族）'],
  ['--mono', '等宽（数据族）'],
])

/* 字号排版阶梯：全站唯一字号来源（组件不写裸 px） */
const typeScale = readTokens([
  ['--fs-badge', '徽标 / 键位角标'],
  ['--fs-nano', '微注释 / 编号'],
  ['--fs-micro', 'eyebrow / 表头 / 导航'],
  ['--fs-caption', '标签 / 元数据 / 表格行'],
  ['--fs-small', '辅助正文 / 筛选'],
  ['--fs-md', '次级正文 / 数值'],
  ['--fs-body', '正文基准'],
  ['--fs-lead', '强调值 / 行内标题'],
  ['--fs-subhead', '小节标题 / 卡片名'],
  ['--fs-title', '小节 / 面板标题'],
  ['--fs-hero', '大数字'],
  ['--fs-section', '区块标题'],
  ['--fs-display', '页面标题'],
  ['--fs-name', '详情页名称'],
])

const rhythm = readTokens([
  ['--pad-page', '页面水平留白'],
  ['--pad-section', '区块纵向节奏'],
  ['--space-section-tight', '详情页首块'],
  ['--space-section', '同级区块'],
  ['--space-section-loose', '换册间距'],
  ['--rule', '细线规则'],
  ['--t-fast', '快速动效'],
  ['--t-med', '常规动效'],
])

/* 浮层阴影：唯一来源（--shadow-pop），仅供脱离文档层的浮层；以页面底色染墨（非纯黑），克制无立体感 */
const shadowPop = readTokens([
  ['--shadow-pop', '浮层阴影（术语浮层 / 下拉面板）'],
])[0]

const ground = ref(surfaces[0])
const palette = computed(() => {
  const primary = inks[0]
  return [...surfaces, ...lines, ...inks, ...accents, ...semantic].map((token) => {
    const surface = surfaces.includes(token)
    const reference = surface ? primary : ground.value
    const ratio = contrastRatio(token.value, reference.value)
    const decorative = lines.includes(token) || token.name === '--ink-3'
    const focus = token.name === '--focus'
    const low = ratio !== null && !decorative && ratio < (focus ? 3 : 4.5)
    const grade = decorative ? '仅装饰'
      : ratio === null ? '需合成后测量'
      : focus ? (low ? '焦点对比不足' : '焦点达标')
      : low ? '正文对比不足' : ratio >= 7 ? 'AAA' : 'AA'
    return { ...token, ratio, grade, low, reference: reference.name }
  })
})

const sampleColumns: CatalogColumn[] = [
  { key: 'name', label: '名称' },
  { key: 'en', label: '英文' },
  { key: 'path', label: '路径', cls: 'mono' },
]

// dev 页：固定取中文（本页 UI 壳本身只有中文）
const sampleRows = CATALOG.map((c) => ({ name: pickText(c.label, DEFAULT_LANG), en: c.en, path: c.path }))
const attrFilter = ref<AttrFilter>('all')
const profFilter = ref<ProfFilter>('all')
const { query, filtered, count, hasActiveFilter, reset } = useCatalogList({
  items: () => sampleRows,
  name: (row) => row.name,
  keywords: (row) => [row.en, row.path],
})
</script>

<template>
  <ListPage>
    <header class="page-head">
      <p class="eyebrow mono">Style Guide</p>
      <h1 class="page-title">设计系统</h1>
      <p class="page-sub">查看当前样式变量，切换底色检查对比度，或在下方试用名录与详情组件。</p>
    </header>

    <DetailSection no="01" title="色彩" en="Palette">
      <fieldset class="grounds">
        <legend>对照底色</legend>
        <label v-for="surface in surfaces" :key="surface.name">
          <input v-model="ground" type="radio" name="ground" :value="surface" />
          {{ surface.desc }}
          <span class="mono">{{ surface.name }}</span>
        </label>
      </fieldset>
      <p class="scale-note" role="status">
        当前底色为 {{ ground.desc }}。正文对比度达到 4.5:1 记为 AA，达到 7:1 记为 AAA。
        焦点环按 3:1 检查。四种底色始终与 <code>--ink-0</code> 比较，装饰色不评正文等级。
      </p>
      <div class="grid">
        <div v-for="c in palette" :key="c.name" class="swatch">
          <span class="chip-color" aria-hidden="true" :style="{ backgroundColor: ground.value }">
            <span :style="{ backgroundColor: c.value }" />
          </span>
          <span class="meta mono"><b>{{ c.name }}</b> · {{ c.desc }}</span>
          <span class="val mono">{{ c.value }}</span>
          <span class="cr mono" :class="{ low: c.low }">
            <template v-if="c.ratio !== null">{{ c.ratio }}:1 / {{ c.reference }} · </template>{{ c.grade }}
          </span>
        </div>
      </div>
    </DetailSection>

    <DetailSection no="02" title="字体与排版阶梯">
      <div class="type-block">
        <div v-for="t in typeTokens" :key="t.name" class="type-row">
          <span class="type-name mono">{{ t.name }}</span>
          <span class="type-preview" :style="{ fontFamily: t.value }">
            绳网档案 Ropeweb Archive 0123456789
          </span>
          <span class="val mono">{{ t.value }}</span>
        </div>
      </div>
      <p class="scale-note">
        标题用 <code>--serif</code>，正文用 <code>--sans</code>，编号和需要逐位比较的数值用 <code>--mono</code>。
        字号一律取自 <code>--fs-*</code> 排版阶梯，组件禁止写裸 px；相邻档位语义不可混用。
      </p>
      <div class="type-scale">
        <div v-for="s in typeScale" :key="s.name" class="scale-row">
          <span class="scale-name mono">{{ s.name }}</span>
          <span
            class="scale-preview"
            :style="{ fontSize: s.value, lineHeight: 1.4 }"
          >绳网档案 0123456789</span>
          <span class="val mono">{{ s.value }}</span>
          <span class="scale-desc">{{ s.desc }}</span>
        </div>
      </div>
      <ul class="rhythm">
        <li v-for="r in rhythm" :key="r.name" class="mono">
          <b>{{ r.name }}</b> = {{ r.value }} · {{ r.desc }}
        </li>
      </ul>
    </DetailSection>

    <DetailSection no="03" title="浮层与阴影">
      <div class="shadow-stage">
        <div class="shadow-demo">
          <b>浮层示例</b>
          <span>术语浮层 / 下拉面板</span>
        </div>
        <div class="shadow-token mono">
          <b>{{ shadowPop.name }}</b> = {{ shadowPop.value }}
        </div>
      </div>
      <p class="scale-note">
        <code>--shadow-pop</code> 仅用于术语浮层和下拉面板。普通区块用留白和标题区分，卡片不加投影。
      </p>
    </DetailSection>

    <DetailSection no="04" title="筛选与徽记" seam>
      <div class="demo-col">
        <FilterDropdown v-model:attr="attrFilter" v-model:prof="profFilter" />
        <Tags
          v-if="attrFilter !== 'all' || profFilter !== 'all'"
          :element="attrFilter === 'all' ? null : attrFilter"
          :specialty="profFilter === 'all' ? null : profFilter"
        />
        <p v-else class="scale-note">选择属性或职业，预览对应徽记。</p>
      </div>
    </DetailSection>

    <DetailSection no="05" title="名录检索">
      <SearchField v-model="query" :count="count" placeholder="检索名称、英文或路径" />
      <CatalogTable :columns="sampleColumns" :items="filtered" caption="名录检索示例" :show-clear="hasActiveFilter" @clear="reset">
        <template #cell-name="{ row }">
          <RouterLink :to="row.path" class="name-link">{{ row.name }}</RouterLink>
        </template>
      </CatalogTable>
    </DetailSection>

    <DetailSection no="06" title="详情行与数值网格">
      <ol>
        <DescRow
          no="01"
          title="普通攻击"
          :html="'<svg class=\'rich-key\' viewBox=\'0 0 24 24\' aria-hidden=\'true\'><rect x=\'1.5\' y=\'1.5\' width=\'21\' height=\'21\' rx=\'1\' fill=\'none\' stroke=\'currentColor\'/><path d=\'M8 8h8v3l-2 2v3h-4v-3l-2-2z\' fill=\'currentColor\'/></svg> 三连击'"
          variant="skill"
        />
        <DescRow no="02" title="影画一" text="纯文本描述示例" text2="剧情札记（lore）示例：发丝线分隔的档案注记。" variant="talent" />
      </ol>
      <KeyValueGrid
        :items="[
          { label: '生命值', value: '12,340' },
          { label: '暴击率', value: '5.00%' },
          { label: '冲击力', value: '96', tag: '主属性' },
        ]"
      />
    </DetailSection>

    <DetailSection no="07" title="稀有度与图片占位">
      <div class="inline-row">
        <Rarity :rank="4" />
        <Rarity :rank="3" />
        <Rarity :rank="2" />
        <span class="img-wrap">
          <HollowImage :srcs="[]" alt="占位" :fallback="'占位'" />
        </span>
      </div>
    </DetailSection>

    <DetailSection no="08" title="命名与样式约定">
      <ul class="norms">
        <li>组件：PascalCase 单文件（<code>SearchField.vue</code>），职责单一、纯 props/emits。</li>
        <li>组合函数：<code>useXxx</code>（异步状态机 / 列表筛选 / 路由参数 / 页面元信息）。</li>
        <li>字号取自 <code>--fs-*</code>，区块间距取自 <code>--space-section</code> 及其变体。</li>
        <li>信息文字使用 <code>--ink-0</code> 至 <code>--ink-2</code>。仅可移除且不影响理解的装饰使用 <code>--ink-3</code>。</li>
      </ul>
    </DetailSection>
  </ListPage>
</template>

<style scoped>
.grounds {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-col);
  padding: 0;
  border: 0;
  min-width: 0;
}

.grounds legend {
  font-size: var(--fs-small);
  color: var(--ink-1);
}

.grounds label {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  min-height: 44px;
  font-size: var(--fs-md);
  cursor: pointer;
  accent-color: var(--amber);
}

.grounds .mono {
  font-size: var(--fs-caption);
  color: var(--ink-2);
}

.grounds label:has(:checked) {
  color: var(--amber);
}

.grid {
  margin-top: var(--space-2);
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 238px), 1fr));
  gap: 1px;
  background: var(--bg-1);
  border: var(--rule);
}

.swatch {
  background: var(--bg-2);
  padding: var(--space-2);
  outline: var(--rule);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.chip-color > span {
  display: block;
  height: 100%;
}

.chip-color {
  height: 34px;
  border: 1px solid var(--line-1);
  border-radius: 2px;
}

.meta,
.val {
  font-size: var(--fs-micro);
}

.meta b {
  color: var(--ink-0);
}

.val {
  color: var(--ink-2);
}

.cr {
  font-size: var(--fs-caption);
  color: var(--ink-1);
}

.cr.low {
  color: var(--amber-hi);
}

.type-block {
  border: var(--rule);
}

.type-row {
  display: grid;
  grid-template-columns: 90px minmax(0, 1fr) minmax(0, 1.3fr);
  gap: var(--space-col);
  align-items: center;
  padding: 14px 16px;
  border-bottom: var(--rule);
}

.type-name {
  color: var(--ink-2);
  font-size: var(--fs-caption);
}

.type-preview {
  font-size: var(--fs-body);
  color: var(--ink-0);
}

/* 排版阶梯陈列：token 名 / 真实字号预览 / 值 / 用途 */
.scale-note {
  margin-top: 18px;
  font-size: var(--fs-small);
  color: var(--ink-2);
  line-height: 1.7;
}

.scale-note code {
  font-family: var(--mono);
  font-size: var(--fs-caption);
  color: var(--amber);
}

.type-scale {
  margin-top: 14px;
  border: var(--rule);
}

.scale-row {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr) minmax(0, 190px) 130px;
  gap: var(--space-col);
  align-items: baseline;
  padding: 10px 16px;
  border-bottom: var(--rule);
}

.type-row:last-child,
.scale-row:last-child {
  border-bottom: none;
}

.scale-name {
  color: var(--ink-2);
  font-size: var(--fs-caption);
}

.scale-preview {
  font-family: var(--sans);
  color: var(--ink-0);
  overflow-wrap: anywhere;
}

.scale-desc {
  font-size: var(--fs-caption);
  color: var(--ink-2);
  text-align: right;
}

.rhythm {
  list-style: none;
  margin-top: 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: var(--fs-caption);
  color: var(--ink-2);
}

.rhythm b {
  color: var(--ink-1);
}

/* ---------- 浮层与阴影陈列 ----------
   深底染墨阴影的实况：浮层盒压在抬升面板上，仅以 --shadow-pop 提供层次，无纯黑投影。 */
.shadow-stage {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 24px;
  padding: 24px;
  border: var(--rule);
  background: var(--bg-1);
}

.shadow-demo {
  display: flex;
  flex-direction: column;
  gap: 5px;
  max-width: 320px;
  padding: 14px 18px;
  background: var(--bg-2);
  border: 1px solid var(--line-1);
  border-radius: 2px;
  box-shadow: var(--shadow-pop);
  color: var(--ink-0);
}

.shadow-demo b {
  font-weight: 500;
}

.shadow-demo span {
  font-size: var(--fs-caption);
  letter-spacing: 0.1em;
  color: var(--ink-2);
}

.shadow-token {
  font-size: var(--fs-micro);
  color: var(--ink-2);
  line-height: 1.6;
}

.shadow-token b {
  color: var(--ink-1);
  font-weight: 500;
}

.demo-col {
  display: flex;
  flex-direction: column;
  gap: 14px;
  align-items: flex-start;
}

.name-link {
  color: var(--amber-hi);
  font-size: var(--fs-body);
}

.inline-row {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.img-wrap {
  width: 40px;
  height: 40px;
  display: block;
}

.norms {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: var(--fs-small);
  color: var(--ink-1);
  line-height: 1.7;
}

.norms code {
  font-family: var(--mono);
  font-size: var(--fs-caption);
  color: var(--amber);
}

.val,
.shadow-token,
.rhythm,
.norms,
.type-preview {
  overflow-wrap: anywhere;
}

@media (max-width: 900px) {
  .type-row,
  .scale-row {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-1);
  }

  .scale-desc {
    text-align: left;
  }
}
</style>
