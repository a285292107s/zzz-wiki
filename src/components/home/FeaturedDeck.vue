<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { FeaturedCard } from '@/composables/useFeaturedAgents'
import { prefetchDetail } from '@/composables/useDetailPrefetch'
import {
  VT_LANDING_CLASS,
  VT_SHARED_ATTR,
  VT_SHARED_NAME,
  VT_SUPPORTED,
  armDeckFlight,
  canArmDeckFlight,
  consumeDeckCard,
  deckNavigate,
  disarmDeckFlight,
} from '@/utils/viewTransition'
import { heroForm } from '@/composables/useHeroForm'

import { useMediaQuery } from '@/composables/useMediaQuery'
import { deckFigureStyle } from '@/utils/deckFraming'
import { latinDecor } from '@/utils/latinDecor'
import { heroFileForForm } from '@/data/heroGenderVariants'
import { getHeroFraming } from '@/data/heroCalibration'
import { awaitImageReady, heroDetailPrimarySrc, heroDetailViewport } from '@/data/heroImageSources'
import { catalogByPath } from '@/domain/catalog'
import { fmt } from '@/domain/uiText'
import { useUiText } from '@/composables/useUiText'
import HollowImage from '@/components/HollowImage.vue'
import {
  DRAG_INTENT_PX,
  clampIndex,
  followWithRubber,
  isDragGesture,
  lastIndexOf,
  settleIndex,
} from '@/utils/deckGesture'

const props = defineProps<{ cards: FeaturedCard[] }>()

const { t } = useUiText()

const viewport = ref<HTMLElement | null>(null)

/** 共享元素过渡（首页卡 → 代理人详情页头图，见 utils/viewTransition）：
 *  名字挂在**活动卡的 .deck-item**（<a> 元素）上，不挂 <img> 本体——
 *  <img> 带 zoom 校准的 transform，渲染盒比可视区域大 1.28×，而带名元素的快照
 *  不含祖先裁切，直接挂会起飞在一圈放大的画面上（实测的「起飞瞬间凭空放大」）。
 *  .deck-item 自身 overflow: hidden，快照=可见画面，与详情页 .hero-bg 同一策略。
 *  名字常驻是安全的：view-transition-name 只在 `startViewTransition` 采样期间起作用，
 *  平时对渲染零影响；但同一时刻同名元素必须唯一，故只给活动卡传（四张都传会让
 *  浏览器跳过整次过渡）。 */
const VT_ITEM_STYLE = { viewTransitionName: VT_SHARED_NAME } as const

/** 共享元素端点的 DOM 标记：过渡的运行时要找到**新状态那端的画**并等它可绘制
 *  （见 utils/viewTransition/awaitSharedEndImage）。同样只给活动卡挂。
 *  取值必须与详情页那头不同（'deck' vs 'hero'）：新旧两页都带标记，只按属性找会命中旧页。
 *  `data-vt-skip`：整页退场时这张画是主角，不能被淡掉 —— 收集器会把它所在的分支
 *  整支排除，只把祖先记作「装裱壳」（退边线/底色，见 chrome.ts）。 */
const VT_ITEM_MARK = { [VT_SHARED_ATTR]: 'deck', 'data-vt-skip': '' } as const

const count = computed(() => props.cards.length)
const last = computed(() => lastIndexOf(count.value))

/* ---------- 入场：标本装匣 ----------
 * 一次编排、三拍：装裱线先亮 → 画落位（缩放 + 微裁切收拢）→ 标本签与刻度随后写就。
 * 全部只动 transform/opacity/border-color（不触发布局，零 CLS），且**终态即常态**
 * ——序列结束把类摘掉，样式无缝接回，换卡时的轻淡入不受影响（is-mounting 已摘）。
 *
 * 触发不用父级的 v-reveal：两者节奏不同（v-reveal 只是整块上浮），这里要和
 * 「匣子进入视野」对齐，故自持一个 IntersectionObserver，只在**第一次**入画时播一次。 */
const frame = ref<HTMLElement | null>(null)
const mounting = ref(false)
let mountTimer: number | undefined

onMounted(() => {
  // 减少动效：整段编排不参与（全局只归零时长、不归零延迟，直接不加类最干净）
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return
  }
  // 共享元素过渡的降落端（详情页返回首页）：这一趟的入场由落地编排负责，
  // 画/标本签此时正被 ::view-transition-* 接管，别在同一段时间里再叠一套自转
  if (document.documentElement.classList.contains(VT_LANDING_CLASS)) return
  const el = frame.value
  if (!el || typeof IntersectionObserver === 'undefined') return
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      io.disconnect()
      mounting.value = true
      mountTimer = window.setTimeout(() => {
        mounting.value = false
      }, 1200)
    },
    { rootMargin: '0px 0px -10% 0px' },
  )
  io.observe(el)
  onBeforeUnmount(() => io.disconnect())
})

/** 当前槽位（真卡下标）。
 *  回程（代理人详情 → 首页）要落在**刚才点开的那张卡**上，否则共享元素会把 A 的画
 *  接到 B 的框里（两个不同角色的交叉溶解，比不飞更糟）。起飞时由路由守卫登记 id
 *  （utils/viewTransition 的 rememberDeckCard），这里挂载时取走一次。 */
const active = ref(restoreSlot())
function restoreSlot(): number {
  const id = consumeDeckCard()
  if (id == null) return 0
  const i = props.cards.findIndex((c) => c.id === id)
  return i > 0 ? i : 0
}
/** 标本签只渲染当前这一张：换卡时 :key 重挂 → 轻淡入（不给 4 张卡各留一份标签） */
const current = computed(() => props.cards[active.value])
const decorEn = computed(() => latinDecor(current.value?.en, current.value?.name ?? ''))

/** 拖动中：跟手位移必须无过渡 */
const dragging = ref(false)
/** 跟手位移（px，右为正），松手归零 */
const dragX = ref(0)
/** 换卡方向（+1 前进 / −1 后退）：只服务读数滚入的方向（见 settleTo 与 .deck-count-num） */
const dir = ref(1)

/** 拖拽判定与基准 */
let startX = 0
let maxMoved = 0
let armed = false
/** 拖动过就抑制尾随的 click（拖完松手不该跳详情） */
let suppressClick = false
/** 横向拖拽意图成立前不接管手势（让页面纵向滚动照常工作） */
let intent = false
/** 取景框内容宽（px）：**按下那一刻**量一次，只用于把跟手 px 折算成槽位。
 *  静止态不需要它（基位移走百分比），故不必常驻 ResizeObserver/窗口 resize 监听。 */
let frameWidth = 0

const slots = computed(() => Array.from({ length: count.value }, (_, s) => s))

/** 跟手位移的两端阻尼（可视值，px）：越界按 0.35 压缩，给出「到头了」的手感又不硬顶。
 *  入参必须是**槽位坐标**（active + 指针位移折算的槽位数）—— followWithRubber 的
 *  [0, last] 判定以槽位为单位；直接把「位移/宽」丢进去会被当成越界而全程阻尼。
 *  符号：dragX 是「指针向右为正」，轨道要朝反方向走，故最后取负。 */
const rubberX = computed(() => {
  const w = Math.max(1, frameWidth)
  const pos = active.value - dragX.value / w
  return -(followWithRubber(pos, count.value) - active.value) * w
})

/** 轨道位移 = 基位移（−活动槽位，百分比：轨道宽即取景框宽，正好一屏一个槽位）+ 跟手量（px）。
 *  `calc()` 在 translate3d 的分量里是可用的（实测 Chrome：
 *  `translate3d(calc(-100% + 5px),0,0)` → tx = −自身宽 + 5px，`var()` 同样生效），
 *  故一条表达式同时容下「不需要测量的百分比基位移」与「px 跟手量」，免掉
 *  「量到宽之前用另一条兜底表达式」的分支。 */
const trackStyle = computed<Record<string, string>>(() => {
  const base = `${(-active.value * 100).toFixed(4)}%`
  return { transform: `translate3d(calc(${base} + ${rubberX.value.toFixed(2)}px), 0, 0)` }
})

/** 槽位横向位置：静态常量，只有轨道在动（见文件头「不露邻卡」） */
const slotVars = (slot: number): Record<string, string> => ({ '--slot-index': String(slot) })

/** 松手：吸附到目标槽位。跟手位移必须先归零（它同时驱动轨道位移）。 */
function settleTo(index: number): void {
  dragX.value = 0
  dragging.value = false
  if (count.value <= 1) return
  const next = clampIndex(index, count.value)
  // 换卡方向（+1 前进 / −1 后退）：读数按方向滚入 —— 机械计数器的方向感与手势同向
  dir.value = next >= active.value ? 1 : -1
  active.value = next
}

function onPointerDown(e: PointerEvent): void {
  if (count.value <= 1 || (e.pointerType === 'mouse' && e.button !== 0)) return
  // 触屏没有 hover：按下即预热当前卡的详情头图（点开与这里只隔一次 pointerup，
  // 抢在路由守卫起飞前把请求发出去；鼠标路径已由 pointerenter 预热过，不必重复）
  if (e.pointerType !== 'mouse') warmHero(current.value?.id)
  // 跟手换算基准：按下这一刻量一次即可（能收到指针事件必已布局；量为 0 时不接管手势）
  const w = viewport.value?.clientWidth ?? 0
  if (w <= 0) return
  frameWidth = w
  armed = true
  intent = false
  dragging.value = true
  startX = e.clientX
  maxMoved = 0
  dragX.value = 0
  // 指针可能移出取景框（拖到分栏 / 浏览器边缘），故监听挂在 window 上而不是元素上：
  // 不依赖 pointer capture（合成指针/异常光标下 setPointerCapture 会抛 NotFoundError，
  // 一旦抛出后续 pointermove 就再也收不到，拖拽态会永久卡住）
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
}

function onPointerMove(e: PointerEvent): void {
  if (!dragging.value) return
  const dx = e.clientX - startX
  maxMoved = Math.max(maxMoved, Math.abs(dx))
  // 纵向优先（触屏混手势）：横向位移未过阈值前不接管，页面纵向滚动照常
  if (!intent && maxMoved <= DRAG_INTENT_PX) return
  intent = true
  if (e.cancelable) e.preventDefault()
  dragX.value = dx
}

function endDrag(): void {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
  suppressClick = armed && isDragGesture(maxMoved)
  armed = false
  if (!dragging.value) return
  // dragX 已是「向右拖为正」：左拖为负 → 前进到下一张（见 settleIndex 的约定）
  settleTo(settleIndex(active.value, dragX.value, frameWidth, count.value))
}

function onPointerUp(): void {
  endDrag()
}

function onKeydown(e: KeyboardEvent): void {
  if (count.value <= 1) return
  const key = e.key
  if (key === 'ArrowRight') {
    e.preventDefault()
    settleTo(active.value + 1)
  } else if (key === 'ArrowLeft') {
    e.preventDefault()
    settleTo(active.value - 1)
  } else if (key === 'Home') {
    e.preventDefault()
    settleTo(0)
  } else if (key === 'End') {
    e.preventDefault()
    settleTo(last.value)
  }
}

function goTo(index: number): void {
  if (index === active.value) return
  settleTo(index)
}

function onClickCapture(e: MouseEvent): void {
  if (suppressClick) {
    suppressClick = false
    e.preventDefault()
    e.stopPropagation()
    return
  }
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  const link = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>('.deck-item, .deck-name')
  if (!link) return
  const card = props.cards.find((c) => c.to === link.getAttribute('href'))
  if (!card || !canArmDeckFlight()) return
  e.preventDefault()
  e.stopPropagation()
  void flyWithPreflight(card.to)
}

const narrow = useMediaQuery('(max-width: 860px)')

function figureStyle(slot: number): Record<string, string> {
  return deckFigureStyle(
    props.cards[slot],
    getHeroFraming(props.cards[slot]?.id) ?? undefined,
    narrow.value,
  )
}

function heroZoom(slot: number): number {
  return getHeroFraming(props.cards[slot]?.id)?.zoom ?? 1
}

async function flyWithPreflight(to: string): Promise<void> {
  const result = await armDeckFlight(to)
  if (result === 'cancelled') return
  if (result === 'unavailable') disarmDeckFlight()
  await deckNavigate(to)
}

function warmDetail(slot: number): void {
  const card = props.cards[slot]
  if (!card) return
  const seg = card.to.split('/')
  const entry = catalogByPath(`/${seg[1]}`)
  if (entry && seg[2]) prefetchDetail(entry, seg[2])
  warmHero(card.id)
}

/** 预热详情页 hero 头图（共享元素过渡的**降落端**）。
 *  降落端与卡片端是同一张 Mindscape 的**不同派生档**（卡片走 card/wide 派生，
 *  详情按 DPR 走原图或 mobile 派生），地址不同、缓存不共享 —— 不预热的话浏览器采样
 *  「新状态」时那张画还在下载，整段飞行退化成一次黑场（实测：导航后 ~430ms 页面全黑、
 *  随后硬切到详情页，看不出任何飞行）。悬停/聚焦即预热，触屏在 pointerdown 补一发。 */
function warmHero(id: number | undefined): void {
  if (id == null) return
  const base = heroFileForForm(id, heroForm.value)
  void awaitImageReady(heroDetailPrimarySrc(base, heroDetailViewport()), 2000)
}

/** 卡片的可读名（中英名 + 编号 + 元素 + 生日）：slide 的可访问名与卡内链接名共用这一份。
 *  可见文本在**图下的标本签**里（不在链接内部），故链接名里带上同样的字串，
 *  WCAG 2.5.3（Label in Name）与 axe 的 label-content-name-mismatch 都稳。
 *  「生日」小签同样要带：标本签是 aria-hidden 的镜像，漏了它读屏就丢一条信息。 */
function labelOf(card: FeaturedCard | undefined): string {
  if (!card) return t.value.common.pendingName
  const parts = [card.name || card.en || t.value.common.pendingName]
  if (card.no) parts.push(fmt(t.value.common.noLabel, { n: card.no }))
  parts.push(...card.traits.map((trait) => trait.value))
  if (card.isBirthday) parts.push(t.value.home.birthday)
  return parts.join(' · ')
}

/** slide 容器的 DOM id：APG 要求 slide 有可访问名；刻度按钮用它声明「我控制哪一张」 */
function slideId(slot: number): string {
  return `deck-slide-${slot}`
}

/** 取景框宽变化无需处理：基位移走百分比（随布局自动正确），跟手量的基准每次按下重量 */

onBeforeUnmount(() => {
  endDrag()
  if (mountTimer !== undefined) window.clearTimeout(mountTimer)
})
</script>

<template>
  <!-- 单根节点（挂 v-reveal 之类的指令时需要）；入场编排由本组件自持，见 is-mounting -->
  <div class="featured-deck" :class="{ 'is-mounting': mounting }">
    <div ref="frame" class="deck-frame">
      <div
        ref="viewport"
        class="deck-viewport"
        role="group"
        :aria-label="t.home.today"
        :aria-roledescription="t.home.carousel"
        tabindex="0"
        :class="{ 'is-dragging': dragging }"
        @pointerdown="onPointerDown"
        @keydown="onKeydown"
        @click.capture="onClickCapture"
      >
        <div
          class="deck-track"
          :class="{ 'no-anim': dragging }"
          :style="trackStyle"
          :aria-live="dragging ? 'off' : 'polite'"
        >
          <!-- 每张卡是一个 slide：APG carousel 要求 slide 容器 role=group + 可访问名。
               卡内链接只包立绘（alt=""）：可见文本在**图下的标本签**里而不在链接内部，
               故不会触发 axe 的 label-content-name-mismatch（该规则只看元素自身的可见文本）。 -->
          <div
            v-for="s in slots"
            :id="slideId(s)"
            :key="s"
            class="deck-slide"
            role="group"
            :aria-roledescription="t.home.characterCard"
            :aria-label="fmt(t.home.position, { n: s + 1, label: labelOf(cards[s]) })"
            :style="slotVars(s)"
          >
            <RouterLink
              class="deck-item"
              :to="cards[s]?.to ?? '/agents'"
              :tabindex="s === active ? undefined : -1"
              :aria-current="s === active ? 'true' : undefined"
              :aria-label="labelOf(cards[s])"
              :data-vt-hero-zoom="heroZoom(s)"
              :style="s === active && VT_SUPPORTED ? VT_ITEM_STYLE : undefined"
              v-bind="s === active && VT_SUPPORTED ? VT_ITEM_MARK : undefined"
              @pointerenter="warmDetail(s)"
              @focus="warmDetail(s)"
              @dragstart.prevent
            >
              <!-- @dragstart.prevent：卡片是 <a> 包 <img>，鼠标按住拖动会触发**浏览器原生图片
                   拖影**——实测拖到 ~25px 就被它劫持（dragstart → pointercancel），跟手手势
                   直接中断、松手回弹。preventDefault 拦在冒泡链上即消除，触屏不受影响。 -->
              <span class="deck-figure">
                <!-- 一次只上屏一张，但仍用 eager：拖拽换人时要即时可用，懒加载会在切换瞬间才发请求。
                     srcs 是带 srcset 的派生档（card 800w / wide 1600w / 原图），由浏览器按 DPR 与
                     sizes 自选（竖幅另有等效源宽，见 useFeaturedAgents.deckSizes）。
                     逐图构图参数与详情页 AgentHead 同一坐标系（IMG_GUIDE.md）。 -->
                <HollowImage
                  unframed
                  loading="eager"
                  :srcs="cards[s]?.srcs ?? []"
                  alt=""
                  :img-style="figureStyle(s)"
                />
              </span>
            </RouterLink>
          </div>
        </div>

        <!-- 生日飘带：压在画面右上角（本站「信息在图下」的唯一例外）。
             位置在 .deck-track **之外**是硬约束：共享元素是 .deck-item（带 view-transition-name
             与 data-vt-skip），飘带若落进它里面就会跟着那张画飞进详情页 —— 而那边并没有它。
             数据来自构建期生日表、与选片同一判据；一次只渲染当前卡那一条（:key 换卡重挂）。
             内容与 slide 的可访问名重复（那边已含「生日」），故 aria-hidden。
             形状走 SVG 而不是「span + 伪元素 + rotate」：凹口是要精确到 0.5px 的几何，
             写成坐标就没有「正角顺时针、旋转原点落在哪」这类 1× 下看不见的坑
             （上一版真错过两处，见 .deck-ribbon 上方的记录）。viewBox 单位 = 1 CSS px。 -->
        <svg
          v-if="current?.isBirthday"
          :key="active"
          class="deck-ribbon"
          data-vt-block
          aria-hidden="true"
          width="46"
          height="20"
          viewBox="0 0 46 20"
          shape-rendering="geometricPrecision"
        >
          <!-- 底：燕尾剪影（bg-0 90%）。琥珀压任意立绘时对比度不可控，这层是**最坏情况**的保证 -->
          <path class="deck-ribbon-scrim" d="M 0 0 H 46 V 20 H 0 L 8 10 Z" />
          <!-- 线：上缘一条通到框内缘，右端不封口（那一竖与装裱框自己的细线共用边界，
               画上就叠成 2px）；下缘自右向左、经凹口尖 (8.5,10) 折回左上角。
               左端内缩 0.5 是给 1px 描边留外沿 —— 否则两个尖角的外半像素会被 SVG 视口切钝。 -->
          <path class="deck-ribbon-line" d="M 0.5 0.5 H 46 M 46 19.5 H 0.5 L 8.5 10 L 0.5 0.5" />
          <!-- 「生日」：方块字按 em 盒居中（dominant-baseline）；x 是**实测**出来的墨迹对中值
               （28.45 = 内容区中心 27.25 + 1.2：本字体下墨迹中心比 text-anchor 的推进盒
               中心偏左约 1.2px，补掉后左右气口各 9.9px；换字体要按 10× 逐像素采样重量） -->
          <text
            class="deck-ribbon-text"
            x="28.45"
            y="10"
            text-anchor="middle"
            dominant-baseline="central"
          >{{ t.home.birthdayBadge }}</text>
        </svg>
      </div>

      <div class="deck-meta" data-vt-block>
        <div v-if="current" :key="current.id" class="deck-label">
          <RouterLink
            v-if="current.name"
            class="deck-name"
            :to="current.to"
            @click.capture="onClickCapture"
            @pointerenter="warmDetail(active)"
            @focus="warmDetail(active)"
          >
            <span class="name">{{ current.name }}</span>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2 14 14 2M3 2h11v11" stroke="currentColor" stroke-width="1.5" />
            </svg>
            <span v-if="decorEn" class="en mono">{{ decorEn }}</span>
          </RouterLink>
          <div v-else class="placeholder" aria-hidden="true">
            <span class="name-bar" />
            <span class="en-bar" />
          </div>
          <dl v-if="current.traits.length" class="traits">
            <div v-for="trait in current.traits" :key="trait.key" class="trait">
              <dt>{{ t.list[trait.key] }}</dt>
              <dd>
                <img v-if="trait.icon" :src="trait.icon" width="22" height="22" alt="" />
                {{ trait.value }}
              </dd>
            </div>
          </dl>
        </div>
        <div class="deck-pager">
          <span class="mono deck-count" :style="{ '--deck-dir': dir }" aria-hidden="true"><span :key="active" class="deck-count-num">{{ String(active + 1).padStart(2, '0') }}</span> / <span class="deck-count-total">{{ String(count).padStart(2, '0') }}</span></span>
          <span v-if="count > 1" class="deck-ticks" role="group" :aria-label="t.home.pickCharacter">
            <button
              v-for="(c, i) in cards"
              :key="c.id"
              type="button"
              class="deck-tick"
              :class="{ 'is-active': i === active }"
              :aria-disabled="i === active ? 'true' : undefined"
              :aria-controls="slideId(i)"
              :aria-label="fmt(t.home.position, { n: i + 1, label: c.name || c.en || t.common.pendingName })"
              @click.stop="goTo(i)"
            >
              <HollowImage :srcs="c.portrait" alt="" :fallback="c.no" />
            </button>
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ---------- 装裱 ---------- */

.featured-deck {
  --deck-portrait-h: 620px;
}

.featured-deck.is-mounting .deck-frame {
  animation: deck-frame-in 460ms var(--ease) both;
}

.featured-deck.is-mounting .deck-figure {
  animation: deck-plate-in 480ms var(--ease) 60ms both;
}

.featured-deck.is-mounting .deck-meta {
  animation: deck-meta-in 420ms var(--ease) 240ms both;
}

.featured-deck.is-mounting .deck-label > * {
  animation: deck-piece-in 400ms var(--ease) both;
}

.featured-deck.is-mounting .deck-label > :nth-child(1) {
  animation-delay: 260ms;
}

.featured-deck.is-mounting .deck-label > :nth-child(2) {
  animation-delay: 320ms;
}

.featured-deck.is-mounting .deck-count {
  animation: deck-piece-in 400ms var(--ease) 380ms both;
}

.featured-deck.is-mounting .deck-ribbon {
  animation: deck-ribbon-in 420ms var(--ease) 500ms both;
}

.featured-deck.is-mounting .deck-ribbon-text {
  animation: deck-ribbon-text-in 300ms var(--ease) 620ms both;
}

@keyframes deck-frame-in {
  from {
    border-color: transparent;
  }
  to {
    border-color: var(--line-1);
  }
}

/* 画落位：从 1.03 倍收回、自半透明「显影」到位（两件都走合成器） */
@keyframes deck-plate-in {
  from {
    transform: scale(1.03);
    opacity: 0.82;
  }
  to {
    transform: none;
    opacity: 1;
  }
}

@keyframes deck-meta-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes deck-piece-in {
  from {
    opacity: 0;
    transform: translateY(5px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  /* 全局只归零时长、不归零延迟：显式清掉延迟，元素直接停在终态 */
  .featured-deck.is-mounting *,
  .featured-deck.is-mounting *::before,
  .featured-deck.is-mounting *::after {
    animation-delay: 0ms !important;
  }
}

.deck-frame {
  width: 100%;
  margin: 0 auto;
  border: 1px solid var(--line-1);
  border-radius: 2px;
  background: var(--bg-0);
  overflow: hidden;
  transition: border-color var(--t-fast) var(--ease);
}

@media (hover: hover) {
  .featured-deck:has(.deck-item:hover) .deck-frame {
    border-color: var(--line-2);
  }

}

/* ---------- 共享元素（首页卡 → 代理人详情页头图） ----------
   名字挂在**活动卡的那张画**上（HollowImage 的 vt-name prop → <img> 内联样式）：
   装裱框与详情头图尺寸本来就接近，挂框只会「整块面板挪一下」；
   挂画才是真正的共享元素——同一张 Mindscape 从这里长到详情页整栏封面。
   动画时长/缓动收在 base.css 的 ::view-transition-*（全局单一来源）。

   试过在起飞前把画「卡回取景框的可见矩形」，结论是不做：
   带名元素的截图用的是它自己的布局盒（卡内 <img> 因 zoom 校准比取景框大 1.28×），
   而要让 inset 卡准就得改动祖先定位，实测会把 .deck-item 的含有块换成整栏
   （1178×499），比不卡更失真。多出来的那一圈与卡同为深底，
   在 320ms 的飞行里不可辨——不值得为它动布局。 */

/* ---------- 取景框 ---------- */

.deck-viewport {
  position: relative;
  overflow: hidden;
  width: 100%;
  aspect-ratio: var(--deck-aspect);
  background: var(--bg-0);
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
  /* 触屏：横向手势交给我们，纵向仍归页面滚动 */
  touch-action: pan-y;
}

/* 焦点环贴内缘：装裱框 overflow:hidden 会裁掉全局那条 +2px 外偏移的环 */
.deck-viewport:focus-visible {
  outline-offset: -1px;
}

.deck-viewport.is-dragging {
  cursor: grabbing;
}

/* ---------- 生日飘带（画面右上角） ----------
   只在当天生日那张挂一条横带：右缘与装裱框内缘齐平（读成「挂在框上」），左端收成燕尾，
   文字水平。它压住画面右上角一小块 —— 本站「信息一律在图下」的**唯一例外**，
   三条约束写在下面，动摆位前先读：

   ① **不进共享元素**：共享元素是 .deck-item（带 view-transition-name 与 data-vt-skip），
      飘带挂在 .deck-viewport 直下、.deck-track 之外。落进那张画里就会跟着飞进详情页，
      而详情页没有它（当初排除「压在图上」的第二条理由正是这个，靠这条摆位消掉）。
   ② **声明 data-vt-block**：装裱壳（共享元素的祖先）只退边线与底色、不碰子树。不声明的话，
      起飞那 ~420ms 里别处都收走了，只剩这条飘带留在原处等飞行开始（一眼假）。
   ③ **垫一层 --scrim-4**（bg-0 90%）：琥珀压任意立绘时对比度不可控，垫底后最坏情况
      （纯白画面）仍有 ≈6.6:1，达标 AA；琥珀对纯 --bg-0 是 ≈8.6:1。
      真正「无底色」的版本在亮色立绘上会整条消失，故不采用（实拍见 IMG_GUIDE）。

   形状由 SVG 画（46×20 设计单位，1 单位 = 1 CSS px，见模板里的两条 path）：
     · 剪影 `M 0 0 H 46 V 20 H 0 L 8 10 Z` —— 燕尾在左端：两个尖角 (0,0)/(0,20)，凹口尖 (8,10)；
     · 描边 `M 0.5 0.5 H 46 M 46 19.5 H 0.5 L 8.5 10 L 0.5 0.5` —— 上缘一条通到框内缘，右端
       **不封口**（那一竖与装裱框自己的细线共用边界，画上就叠成 2px）；下缘自右向左、经凹口尖
       折回左上角。左端 0.5 的内缩是给 1px 描边留外沿 —— 否则两个尖角的外半像素会被 SVG 视口切钝。
   上一版是「span + 两条伪元素 + rotate」，换掉不是因为不好看，而是它把凹口表达成
   「角度 + 旋转原点」：两处写错在 1× 下**完全看不出来**（实测错过：上斜线朝外撇出本体 8px，
   下斜线绕错了角）。坐标没有这个自由度。 */
.deck-ribbon {
  position: absolute;
  top: 12px;
  right: 0;
  display: block;
  /* 这不是控件，是指记：指针事件穿过去，悬停推近与「按下即预热详情头图」照旧落在卡上 */
  pointer-events: none;
  /* 换卡重挂（:key="active"）时飘带自己滑出来 —— 与标本签的入场同一语言 */
  animation: deck-ribbon-in 260ms var(--ease) both;
}

.deck-ribbon-scrim {
  fill: var(--scrim-4);
}

.deck-ribbon-line {
  fill: none;
  stroke: var(--amber);
  stroke-width: 1;
  /* 凹口尖必须是尖角：顶角 77.3°，斜接长度 1/sin(38.7°) ≈ 1.6，远在默认上限 4 之内 */
  stroke-linejoin: miter;
}

/* 「生日」二字：字号与字距沿用标本签那套 token。`dominant-baseline: central` 让方块字按
   **em 盒**居中而不是按西文基线（后者会把两个字整体压到偏上）；y 保持几何中心 10 ——
   实测量到的 0.25px 偏低不去补：各引擎对 central 的解释本就差这个量级，补了只顾 Chrome。

   x 是**实测**值：这条带的内容区是「画出来的凹口尖 8.5 → 框内缘 46」，墨迹中心该落在 27.25。
   本字体下墨迹中心比 `text-anchor="middle"` 的推进盒中心偏左约 1.2px（**不是**末字字距的一半
   0.54 —— 字距怎么参与 SVG 的推进盒各实现不一致，按公式推会差 0.66px），故 x = 27.25 + 1.2。
   实测：墨迹 17.7 × 8.7，中心落在 27.25，左右气口各 9.9px（放大 10× 逐像素采样）。 */
.deck-ribbon-text {
  font-size: var(--fs-badge);
  letter-spacing: 0.12em;
  fill: var(--amber);
  /* 带子先滑出、字晚 60ms 落定：与「标本装匣」那条错峰同一语言（首次入画另有更慢的一拍） */
  animation: deck-ribbon-text-in 200ms var(--ease) 60ms both;
}

/* 从框外拉出来：右缘贴框，故 +6px 的起点落在框外、被 .deck-viewport 的 overflow 裁掉 */
@keyframes deck-ribbon-in {
  from {
    opacity: 0;
    transform: translateX(6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

/* 字落定：只走 opacity 与 1px 抬升（合成器可承担；SVG 元素同样吃 CSS transform） */
@keyframes deck-ribbon-text-in {
  from {
    opacity: 0;
    transform: translateY(1px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

/* 轨道：槽位绝对定位在 left: s·100%，故整排宽度即取景框宽，
   位移只靠一层平移（基位移百分比 + 跟手 px，见 trackStyle），不参与任何布局测量。
   **不露邻卡**：卡片是静态槽位、不叠 scale/opacity，故只有轨道一个常驻合成层。 */
.deck-track {
  position: absolute;
  inset: 0;
  will-change: transform;
  transition: transform var(--t-med) var(--ease);
}

.deck-track.no-anim {
  transition: none;
}

/* ---------- 每张卡（slide） ---------- */

.deck-slide {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  /* left 由静态内联的 --slot-index 驱动：百分比只与取景框宽有关，不涉及测量。
     本元素不参与动画（无 transform/opacity 变化）→ 不需要 will-change/transition */
  left: calc(var(--slot-index, 0) * 100%);
}

.deck-item {
  display: block;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--bg-1);
  cursor: pointer;
}

.deck-item:active,
.deck-viewport.is-dragging .deck-item {
  cursor: grabbing;
}

.deck-figure {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--bg-0);
}

/* 超宽全景图整幅铺满（与详情页 hero 同法：cover + 居中取景，
   再叠逐图 zoom/originY 消掉上下透明边、pos 把脸带到画面里） */
.deck-figure img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  transform-origin: 50% 50%;
}

.deck-meta {
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 18px clamp(16px, 2vw, 34px);
  border-top: var(--rule);
  background: var(--bg-1) var(--paper-noise);
}

.deck-label {
  display: flex;
  flex: 1;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px clamp(24px, 4vw, 72px);
  min-width: 0;
  animation: deck-piece-in var(--t-med) var(--ease) both;
}

.placeholder {
  display: grid;
  gap: 8px;
  width: 130px;
}

.name-bar,
.en-bar {
  height: var(--fs-section);
  background: var(--bg-3);
}

.en-bar {
  height: var(--fs-micro);
  width: 70%;
}

.deck-name {
  display: grid;
  grid-template-columns: minmax(0, auto) 16px;
  gap: 4px 12px;
  align-items: center;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.name {
  font: 500 var(--fs-section)/1.2 var(--serif);
  letter-spacing: 0.04em;
}

.deck-name svg {
  color: var(--amber);
  transition: transform var(--t-fast) var(--ease);
}

.deck-name:is(:hover, :focus-visible) svg {
  transform: translate(2px, -2px);
}

.deck-name .en {
  grid-column: 1 / -1;
  font-size: var(--fs-micro);
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--ink-1);
}

.traits {
  display: flex;
  flex-wrap: wrap;
  gap: 12px clamp(18px, 2.3vw, 40px);
  margin: 0;
  padding-left: clamp(18px, 2.3vw, 40px);
  border-left: 1px solid var(--line-2);
}

.trait dt {
  color: var(--ink-1);
  font-size: var(--fs-micro);
  letter-spacing: 0.12em;
}

.trait dd {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 4px 0 0;
  font-size: var(--fs-body);
}

.trait img {
  flex: none;
  object-fit: contain;
}

.deck-pager {
  display: flex;
  flex: none;
  align-items: center;
  gap: 18px;
  margin-left: auto;
}

.deck-count {
  font-size: var(--fs-caption);
  letter-spacing: 0.1em;
  color: var(--ink-1);
}

.deck-count-num {
  display: inline-block;
  color: var(--amber);
  animation: deck-count-roll 240ms var(--ease) both;
}

@keyframes deck-count-roll {
  from {
    transform: translateY(calc(var(--deck-dir, 1) * 50%));
    opacity: 0.35;
  }
}

.deck-ticks {
  display: flex;
  gap: 8px;
}

.deck-tick {
  position: relative;
  width: 40px;
  height: 40px;
  padding: 0;
  background: var(--bg-0);
  border: 1px solid var(--line-2);
  cursor: pointer;
  filter: grayscale(1);
  transition: filter var(--t-fast) var(--ease), border-color var(--t-fast) var(--ease);
}

.deck-tick:is(.is-active, :hover, :focus-visible) {
  border-color: var(--amber);
  filter: none;
}

.deck-tick.is-active::after {
  content: '';
  position: absolute;
  inset: auto -1px -5px;
  height: 2px;
  background: var(--amber);
}

@media (max-width: 860px) {
  .deck-frame {
    width: min(100%, calc(var(--deck-portrait-h) * 0.8));
  }

  .deck-viewport {
    aspect-ratio: 4 / 5;
    max-height: none;
  }

  .deck-meta {
    display: block;
    padding: 14px 16px 16px;
  }

  .deck-label {
    gap: 12px;
  }

  .deck-name {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 10px;
  }

  .name {
    font-size: var(--fs-hero);
  }

  .deck-name .en {
    font-size: var(--fs-nano);
  }

  .traits {
    width: 100%;
    padding: 0;
    border: 0;
    gap: 6px 16px;
  }

  .trait dt {
    position: absolute;
    clip-path: inset(50%);
  }

  .trait dd {
    margin: 0;
    font-size: var(--fs-small);
  }

  .trait img {
    width: 18px;
    height: 18px;
  }

  .deck-pager {
    justify-content: space-between;
    margin-top: 12px;
    padding-top: 10px;
    border-top: var(--rule);
    gap: 6px;
  }

  .deck-tick {
    width: 36px;
    height: 36px;
  }
}
</style>
