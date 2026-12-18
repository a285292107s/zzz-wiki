<script setup lang="ts">
import { RouterLink } from 'vue-router'
import AgentTrait from './AgentTrait.vue'
import Rarity from '@/components/Rarity.vue'
import { campIconUrl } from '@/domain/filterIcons'
import type { CharacterListItem } from '@/data/types'
import { heroFileForForm } from '@/data/heroGenderVariants'
import { heroGridSources } from '@/data/heroImageSources'
import { getCardFraming } from '@/data/heroCalibration'
import { framingOriginX, framingTransform } from '@/utils/cameraRect'
import { pickName } from '@/utils/names'
import { useHeroForm } from '@/composables/useHeroForm'
import { useLocale } from '@/composables/useLocale'
import { useUiText } from '@/composables/useUiText'
import { useMediaQuery } from '@/composables/useMediaQuery'
import HollowImage from '@/components/HollowImage.vue'
import NoMatchState from '@/components/list/NoMatchState.vue'

const props = withDefaults(
  defineProps<{
    items: readonly CharacterListItem[]
    /** 详情页路径前缀（由 catalog 派生，单一事实源） */
    base: string
    /** 加载态：渲染等量骨架格（与真卡同几何，避免骨架→内容的布局跳动） */
    skeleton?: boolean
    /** 骨架格数量 */
    skeletonCount?: number
    /** 无匹配空态标题 */
    emptyText?: string
    /** 是否有可清除的检索/筛选条件（true 才给「清除」按钮） */
    showClear?: boolean
  }>(),
  { skeleton: false, skeletonCount: 12, emptyText: undefined, showClear: false },
)

const emit = defineEmits<{ (e: 'clear'): void }>()

/** 形态偏好：佩洛伊斯（1551）双形态，切换入口在设置页 */
const { heroForm } = useHeroForm()
/** 当前展示语言：标本签上的角色名取该语言的名录名（名录本身按语言落盘，由调用方取） */
const { lang } = useLocale()
const { t } = useUiText()
/** 卡片档位判定：DPR≥1.5 走 wide/，否则 card/（见 heroGridSources 的取景说明） */
const retina = useMediaQuery('(min-resolution: 1.5dppx)')

function heroSrcs(id: number) {
  return heroGridSources(heroFileForForm(id, heroForm.value), { retina: retina.value })
}

/** 校准构图（水平脸对焦 + 放大消透明边）；未校准返回 undefined → 居中取景 */
function calStyle(id: number): Record<string, string> | undefined {
  const c = getCardFraming(id)
  return c
    ? {
        objectPosition: c.pos,
        transformOrigin: `${framingOriginX(c)}% ${c.originY}%`,
        transform: framingTransform(c),
      }
    : undefined
}

/** 阵营图标（本地资产，与筛选下拉同一份）；无阵营码或无图 → null（转细线圆圈占位） */
function campIcon(row: CharacterListItem): string | null {
  return row.camp == null ? null : campIconUrl(row.camp)
}
</script>

<template>
  <div class="cards-wrap">
    <ol
      v-if="props.skeleton || props.items.length"
      class="grid"
      :class="{ skel: props.skeleton }"
      :aria-busy="props.skeleton || undefined"
    >
      <template v-if="props.skeleton">
        <li v-for="i in props.skeletonCount" :key="i" aria-hidden="true">
          <span class="card-art"><span class="bar" /></span>
        </li>
      </template>

      <template v-else>
        <li v-for="row in props.items" :key="row.Id">
          <RouterLink class="card" :to="`${props.base}/${row.Id}`">
            <span class="card-art">
              <!-- alt 留空：名字就在同一链接的签条上，读屏不必念第二遍 -->
              <HollowImage unframed :srcs="heroSrcs(row.Id)" :img-style="calStyle(row.Id)" />
              <Rarity class="card-rank" :rank="row.rank" />
            </span>

            <span class="plate">
              <span class="plate-name" :title="pickName(row, lang)">{{ pickName(row, lang) }}</span>
              <span class="plate-meta">
                <AgentTrait :row="row" kind="attr" />
                <AgentTrait :row="row" kind="prof" />
              </span>
              <span
                v-if="row.camp_name || row.camp != null"
                class="plate-camp"
                :title="row.camp_name"
              >
                <img v-if="campIcon(row)" class="camp-ic" :src="campIcon(row)!" alt="" loading="lazy" />
                <svg v-else class="camp-ic" viewBox="0 0 16 16" aria-hidden="true">
                  <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2" />
                </svg>
                <span v-if="row.camp_name" class="camp-text">{{ row.camp_name }}</span>
              </span>
            </span>
          </RouterLink>
        </li>
      </template>
    </ol>

    <!-- 空态分工：AsyncState 管「数据级为空」；「筛掉全部结果」由这里承担 -->
    <div v-else class="grid-empty">
      <NoMatchState :title="props.emptyText ?? t.noMatch.agents" :show-clear="props.showClear" @clear="emit('clear')" />
    </div>
  </div>
</template>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(154px, 1fr));
  gap: 24px 14px;
  list-style: none;
  padding: 0;
  margin: 0;
}

@media (max-width: 480px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px 10px;
  }
}

.card {
  display: block;
  color: inherit;
  text-decoration: none;
}

/* ---------- 取景格 ---------- */

.card-art {
  position: relative;
  display: block;
  aspect-ratio: 9 / 16;
  overflow: hidden;
  border: 1px solid var(--line-1);
  border-radius: 2px;
  background: var(--bg-0);
  transition: border-color var(--t-fast) var(--ease);
}

/* 立绘铺满取景格；校准参数经 imgStyle 内联覆盖（inline 优先于本规则） */
.card-art :deep(img) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
}

/* ---------- 图下标本签 ---------- */

.plate {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 5px 8px;
  padding: 9px 1px 0;
}

.plate-name {
  grid-column: 1;
  line-height: 1.25;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-family: var(--serif);
  font-size: var(--fs-subhead);
  letter-spacing: 0.01em;
  color: var(--ink-0);
  transition: color var(--t-fast) var(--ease);
}

.plate-camp {
  grid-column: 2;
  grid-row: 1 / 3;
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--ink-1);
}

.camp-ic {
  flex: none;
  width: 32px;
  height: 32px;
  object-fit: contain;
}

.card-art .card-rank {
  position: absolute;
  top: 7px;
  left: 7px;
  background: var(--bg-0);
}
.plate-meta {
  grid-column: 1;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  line-height: 18px;
}

.plate-meta :deep(.trait) {
  font-size: var(--fs-caption);
  overflow-wrap: anywhere;
}

.plate-meta :deep(img) {
  flex: none;
  width: 16px;
  height: 16px;
}

@media (hover: hover) and (min-width: 721px) {
  .camp-text {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}

@media (hover: none), (max-width: 720px) {
  .plate {
    grid-template-columns: minmax(0, 1fr);
    row-gap: 4px;
  }

  .plate-camp {
    grid-column: 1;
    grid-row: 3;
    align-items: flex-start;
    font-size: var(--fs-caption);
    line-height: 18px;
    overflow-wrap: anywhere;
  }

  .camp-ic {
    width: 16px;
    height: 18px;
  }
}

:lang(en) .plate-meta, :lang(ko) .plate-meta {
  flex-direction: column;
  align-items: flex-start;
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .card-art :deep(img) {
    transition: scale var(--t-base, 220ms) var(--ease);
  }
  .card:hover .card-art :deep(img), .card:focus-visible .card-art :deep(img) {
    scale: 1.035;
  }
}

@media (hover: hover) {
  .card:hover .card-art {
    border-color: var(--amber);
  }

  .card:hover .plate-name {
    color: var(--amber-hi);
  }

}

.card:focus-visible .card-art {
  border-color: var(--amber);
}

.card:focus-visible .plate-name {
  color: var(--amber-hi);
}

/* ---------- 骨架（加载态） ---------- */

.skel .card-art .bar {
  display: block;
  width: 100%;
  height: 100%;
}

/* ---------- 空态（沿用 CardGrid 的空态框） ---------- */

.grid-empty {
  padding: 46px 16px 50px;
  border: 1px solid var(--line-0);
  border-radius: 2px;
}
</style>
