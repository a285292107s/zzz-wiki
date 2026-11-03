<script setup lang="ts">
import { computed } from 'vue'
import { detailFor } from '@/data/resources'
import { iconSources } from '@/data/icons'
import { bangbooArtSource, BANGBOO_ART_RATIO } from '@/data/bangbooArt'
import { stripRichText } from '@/utils/text'
import { pickName } from '@/utils/names'
import { useLocale } from '@/composables/useLocale'
import { useUiText } from '@/composables/useUiText'
import { fmt } from '@/domain/uiText'
import { useRouteParam } from '@/composables/useRouteParam'
import { useAsyncResource } from '@/composables/useAsyncResource'
import { useDetailSections, type DetailSectionItem } from '@/composables/useDetailSections'
import { usePageMeta } from '@/composables/usePageMeta'
import { useEntityLevel } from '@/composables/useEntityLevel'
import { useDetailPager } from '@/composables/useDetailPager'
import { catalogEntry, HIDDEN_ITEM_IDS } from '@/domain/catalog'
import {
  bangbooBreakCount,
  bangbooStatsAtLevel,
  BANGBOO_LEVEL_MAX,
  BANGBOO_LEVEL_MIN,
  buildBangbooSkills,
  type SkillRow,
  type StatItem,
} from '@/domain/sections'
import type { BangbooDetail } from '@/data/types'
import { DetailHead, DetailPage, DetailPager, DetailSection, DetailSkeleton, KeyValueGrid, LevelSlider, SkillGroup, StatLevelPanel } from '@/components'
import Rarity from '@/components/Rarity.vue'

const id = useRouteParam('id')
/** 当前展示语言：详情正文按语言落盘，语言一变由 watchEffect 重新取数 */
const { lang } = useLocale()
const { t } = useUiText()
const { data: detail, status, error, reload } = useAsyncResource(() =>
  detailFor<BangbooDetail>(catalogEntry('/bangboos'), id.value, lang.value),
)

/** 404 与「加载失败」要分开说：档案确实不存在 vs 数据没到位（标题不能都说「缺失」） */
const isNotFound = computed(() => /HTTP 404\b/.test(error.value ?? ''))

usePageMeta(
  // 404（档案不存在）时标题给「档案缺失」：与路由级 404 一致，也让标签页/书签说真话；
  // 加载中仍走路由 meta 的默认标题（不能提前显示「缺失」）
  () => detail.value?.name ?? (status.value === 'error' ? (isNotFound.value ? t.value.detail.missing : t.value.detail.loadFailed) : undefined),
  () => {
    const name = detail.value?.name
    const d = detail.value?.desc
    return name && d ? `${name} — ${stripRichText(d).slice(0, 110)}… · ${t.value.meta.siteName}` : undefined
  },
)

const artSrc = computed(() => bangbooArtSource(detail.value?.icon))

const portraitSrcs = computed(() => {
  const icons = iconSources({ Id: id.value, icon: detail.value?.icon }, 'bangboo')
  return artSrc.value ? [artSrc.value, ...icons] : icons
})

const portraitRatio = computed(() => (artSrc.value ? BANGBOO_ART_RATIO : '1 / 1'))
const portraitFit = computed<'cover' | 'contain'>(() => (artSrc.value ? 'contain' : 'cover'))

/* ---------- 基础属性：等级滑条（默认满级；切换邦布时重置） ---------- */

const { level: bLevel, levelMarks } = useEntityLevel({
  min: BANGBOO_LEVEL_MIN,
  max: BANGBOO_LEVEL_MAX,
})

const stats = computed<StatItem[]>(() =>
  bangbooStatsAtLevel(
    detail.value?.stats,
    detail.value?.level,
    bLevel.value,
    lang.value,
  ),
)

const breakCount = computed(() => bangbooBreakCount(bLevel.value))

/* ---------- 技能（映射为通用 SkillRow 复用 SkillGroup；描述与数值随所选等级联动） ---------- */

/** 邦布技能行附等级上限（SkillGroup 的 levelCount；上限即默认满级——邦布不吃影画加成，
 *  故不传 defaultLevel。key 含详情 id，切换邦布时强制重建重置等级） */
type BangbooSkillDisplay = SkillRow & { levelCount: number; keyed: string }

const skillRows = computed<BangbooSkillDisplay[]>(() =>
  buildBangbooSkills(detail.value?.skill, detail.value?.skill_prop, lang.value).map((sk) => ({
    key: sk.key,
    keyed: `${detail.value?.id}:${sk.key}`,
    label: sk.label,
    keyEn: '', // 图标位经 #glyph 插槽用字母占位，键名不重复展示
    levelCount: sk.levelCount,
    hasNumbers: sk.stats.length > 0,
    groups: [
      {
        name: sk.names[0] || sk.label,
        // 描述随等级取（descs 与等级一一对应）
        desc: (lv: number) =>
          sk.descs[Math.min(Math.max(lv, 1), sk.descs.length) - 1] ?? sk.descs[0] ?? '',
        entries: sk.stats.map((st, i) => {
          const token = sk.tokens.map((t) => t[i]).find((t) => t?.includes('{Skill:')) ?? ''
          const ref = token.match(/Skill:(\d+),\s*Prop:(\d+)/)
          return {
            name: st.name,
            formula: token,
            props: sk.propMap,
            format: ref ? sk.propMap[ref[1]]?.[ref[2]]?.format : undefined,
            // 静态文本条目（如冷却 20秒）：各级原文按序，直接展示
            values: st.referenced ? undefined : sk.tokens.map((t) => t[i] ?? '—'),
          }
        }),
      },
    ],
  })),
)

/* ---------- 区块导航 + scrollspy + reveal ---------- */

const navItems = computed<DetailSectionItem[]>(() => {
  const items: DetailSectionItem[] = [{ id: 'stats', no: '01', label: t.value.detail.baseProps }]
  if (skillRows.value.length) items.push({ id: 'skills', no: '02', label: t.value.detail.bangbooSkills })
  return items
})

const { activeSection, revealDir: vReveal, noOf } = useDetailSections(navItems, status)

/** 相邻条目翻页：名录 Id 序，名录走 api 缓存；策展过滤与名录页同一份（隐藏伊埃斯） */
const catBangboos = catalogEntry('/bangboos')
const hidden = HIDDEN_ITEM_IDS.get('/bangboos')
const { prev: pagerPrev, next: pagerNext } = useDetailPager(
  catBangboos,
  id,
  (r) => pickName(r, lang.value),
  (r) => !hidden?.has(Number(r.Id)),
)

/** 404 时返回邦布名录 */
const backTo = computed(() => (detail.value ? undefined : '/bangboos'))
</script>

<template>
  <DetailPage
    back-to="/bangboos"
    :back-label="t.detail.backToBangboos"
    :nav="detail ? navItems : []"
    :active="activeSection"
    :status="status"
    :error="error"
    :retry="reload"
    :fallback-to="backTo"
    :recent="{ entry: catBangboos, id: () => String(id), label: () => detail?.name ?? '' }"
  >
    <template #skeleton>
      <DetailSkeleton variant="compact" :ratio="BANGBOO_ART_RATIO" wide />
    </template>

    <template v-if="detail">
      <DetailHead
        :eyebrow="`Bangboo · ${String(id).padStart(5, '0')}`"
        :title="detail.name ?? '—'"
        :portrait-srcs="portraitSrcs"
        alt=""
        :fallback="detail.name ?? '—'"
        :position="artSrc ? 'center' : 'top'"
        :ratio="portraitRatio"
        :fit="portraitFit"
        :wide="!!artSrc"
      >
        <template #meta>
          <Rarity :rank="detail.rarity" />
        </template>
        <template #sub>
          <p v-if="detail.code_name" class="codename mono">{{ detail.code_name }}</p>
          <p v-if="detail.desc" class="tagline">{{ stripRichText(detail.desc) }}</p>
        </template>
      </DetailHead>

      <DetailSection id="stats" :no="noOf('stats')" :title="t.detail.baseProps" en="Vitals">
        <StatLevelPanel
          :lv-label="`Lv.${bLevel}`"
          :meta="breakCount === 0 ? t.detail.notBroken : fmt(t.detail.breakCount, { n: breakCount })"
        >
          <template #control>
            <LevelSlider
              v-model="bLevel"
              :min="BANGBOO_LEVEL_MIN"
              :max="BANGBOO_LEVEL_MAX"
              :label="t.detail.bangbooLevel"
              :marks="levelMarks"
            />
          </template>
          <KeyValueGrid :items="stats" variant="ledger" :framed="false" />
        </StatLevelPanel>
      </DetailSection>

      <DetailSection v-if="skillRows.length" v-reveal id="skills" :no="noOf('skills')" :title="t.detail.bangbooSkills" en="Skills">
        <SkillGroup
          v-for="sk in skillRows"
          :key="sk.keyed"
          :row="sk"
          :glyph="sk.key.toUpperCase()"
          :srcs="[]"
          :level-count="sk.levelCount"
        >
          <!-- 邦布无技能图标素材：以等宽字母占位（角色页走默认 HollowImage 候选链） -->
          <template #glyph>
            <i class="glyph mono" aria-hidden="true">{{ sk.key.toUpperCase() }}</i>
          </template>
        </SkillGroup>
      </DetailSection>
    </template>

    <DetailPager :prev="pagerPrev" :next="pagerNext" :entry="catBangboos" />
  </DetailPage>
</template>

<style scoped>
.codename {
  font-size: var(--fs-caption);
  letter-spacing: 0.14em;
  color: var(--ink-2);
  margin-bottom: 6px;
}

.tagline {
  color: var(--ink-1);
  font-size: var(--fs-md);
  line-height: 1.8;
  max-width: 56ch;
}

/* 槽位方框（邦布无技能图标素材，以等宽字母占位；随 SkillGroup 的 --label-col，与编号列同轴线） */
.glyph {
  width: var(--label-col);
  height: var(--label-col);
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  border: 1px solid var(--line-1);
  border-radius: 2px;
  font-size: var(--fs-lead);
  font-style: normal;
  color: var(--amber);
}
</style>
