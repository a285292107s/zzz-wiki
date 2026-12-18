<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { detailFor, listFor } from '@/data/resources'
import { iconSources, skillIconSources, type SkillSlot } from '@/data/icons'
import { HIT_TYPES, type HitCode } from '@/domain/enums'
import { pickText } from '@/domain/lang'
import { signatureEngineFor } from '@/domain/signatureEngine'
import { stripRichText } from '@/utils/text'
import { pickName } from '@/utils/names'
import { useLocale } from '@/composables/useLocale'
import { useUiText } from '@/composables/useUiText'
import { fmt } from '@/domain/uiText'
import { useRouteParam } from '@/composables/useRouteParam'
import { useAsyncResource } from '@/composables/useAsyncResource'
import { useDetailSections, type DetailSectionChild, type DetailSectionItem } from '@/composables/useDetailSections'
import { usePageMeta } from '@/composables/usePageMeta'
import { useAgentPreview } from '@/composables/useAgentPreview'
import { richDesc } from '@/utils/rich'
import { useDetailPager } from '@/composables/useDetailPager'
import { catalogEntry } from '@/domain/catalog'
import { playLandingEntrance } from '@/utils/viewTransition'
import {
  buildCoreEnhance,
  buildCoreSkill,
  buildPotentialCinema,
  buildPotentialGates,
  buildSkillRows,
  buildSkinRows,
  CHAR_LEVEL_MAX,
  CHAR_LEVEL_MIN,
  charBreakSegment,
  SKILL_LEVEL_CAP,
  SKILL_LEVEL_DEFAULT,
  SKILL_LEVEL_MIN,
  characterStatsAtLevel,
  dictToRows,
  synthesizePotentialCinema,
  SKILL_KEYS,
  type CoreEnhanceLevel,
  type CoreSkill,
  type DetailRow,
  type PotentialCinema,
  type SkillRow,
  type SkillSlotKey,
  type SkinRow,
  type StatItem,
} from '@/domain/sections'

interface SkillDisplay extends SkillRow {
  glyph: string
  srcs: string[]
  key: SkillSlotKey
}
import type { CharacterDetail, WEngineListItem } from '@/data/types'
import { awakenArtSource, awakenCropPosition, awakenNameSource } from '@/data/awakenImageSources'
import { AgentHead, CoreSkillGroup, DetailPager, DescRow, DetailPage, DetailSection, DetailSkeleton, KeyValueGrid, LevelSlider, PotentialCinemaGroup, SkillGroup, StatLevelPanel } from '@/components'
import HollowImage from '@/components/HollowImage.vue'

const id = useRouteParam('id')
/** 当前展示语言：详情正文（技能/天赋/皮肤/介绍）按语言落盘，语言一变由 watchEffect 重新取数 */
const { lang } = useLocale()
const { t } = useUiText()
const { data: detail, status, error, reload } = useAsyncResource(() =>
  detailFor<CharacterDetail>(catalogEntry('/agents'), id.value, lang.value),
)

/** 404 与「加载失败」要分开说：档案确实不存在 vs 数据没到位（标题不能都说「缺失」） */
const isNotFound = computed(() => /HTTP 404\b/.test(error.value ?? ''))

usePageMeta(
  // 404（档案不存在）时标题给「档案缺失」：与路由级 404 一致，也让标签页/书签说真话；
  // 加载中仍走路由 meta 的默认标题（不能提前显示「缺失」）
  () => detail.value?.name ?? (status.value === 'error' ? (isNotFound.value ? t.value.detail.missing : t.value.detail.loadFailed) : undefined),
  () => {
    // profileParas computed 定义在本调用之后（TDZ），此处直接从 detail 取介绍摘要
    const raw = detail.value?.partner_info?.profile_desc
    const p = raw ? stripRichText(raw) : ''
    // 站名取文案表（与三个同级详情页同一写法；原先此处写死「绳网档案」，
    // 会随语言切换的页面里留下中文站名，并进分享卡/SERP 摘要）
    return p ? `${detail.value?.name ?? ''} — ${p.slice(0, 110)}… · ${t.value.meta.siteName}` : undefined
  },
)

/** 武器名录：用于解析当前代理人的专属音擎（domain/signatureEngine 命名约定 + 覆盖表）。
 *  作为独立资源加载，避免阻塞角色详情主链路。 */
const { data: weapons, status: weaponStatus, reload: reloadWeapons } = useAsyncResource(() =>
  listFor<WEngineListItem>(catalogEntry('/w-engines'), lang.value),
)

const signatureEngine = computed(() =>
  signatureEngineFor(detail.value?.id, weapons.value ?? []),
)

const hitText = computed<string | null>(() => {
  const h = detail.value?.hit_type
  const key = h ? Object.keys(h)[0] : null
  const meta = key ? HIT_TYPES[Number(key) as HitCode] : undefined
  return meta ? pickText(meta.label, lang.value) : null
})

/* ---------- 基础属性：等级滑条 ---------- */

/** 核心技（核心被动 + 额外能力，passive 数据源） */
const coreSkill = computed<CoreSkill | null>(() => buildCoreSkill(detail.value?.passive, lang.value))

const {
  charLevel, levelMarks, levels, uniformLevel, setAllLevels, variant, overrides, setVariant,
} = useAgentPreview(() => coreSkill.value?.levelCount ?? 0)
const hideMetrics = ref(false)
const hideNotes = ref(false)
const skillOptions = Array.from({ length: SKILL_LEVEL_CAP - SKILL_LEVEL_MIN + 1 }, (_, i) => i + SKILL_LEVEL_MIN)

/** 该等级下的基础面板（等级 + 突破成长；潜能为独立养成系统，不随等级并入） */
const stats = computed<StatItem[]>(() =>
  characterStatsAtLevel(
    detail.value?.stats,
    detail.value?.level,
    charLevel.value,
    lang.value,
  ),
)

/** 当前等级所属突破段（meta 行） */
const breakPhase = computed(() =>
  charBreakSegment(detail.value?.level, charLevel.value),
)

/** 突破计数（段号-1）：段 1 = 未突破，段 6 = 突破 5 次满 */
const breakCount = computed(() =>
  breakPhase.value ? Math.max(0, breakPhase.value.phase - 1) : null,
)

const skills = computed<SkillDisplay[]>(() =>
  buildSkillRows(detail.value?.skill, lang.value).map((sk) => ({
    ...sk,
    glyph: SKILL_KEYS[sk.key as SkillSlotKey]?.glyph ?? '□',
    srcs: skillIconSources(sk.key as SkillSlot),
    key: sk.key as SkillSlotKey,
  })),
)

const talents = computed<DetailRow[]>(() => dictToRows(detail.value?.talent))
const skinList = computed<SkinRow[]>(() => buildSkinRows(detail.value?.skin))

/** 核心技强化档位（extra_level 数据源，A-F） */
const coreEnhance = computed<CoreEnhanceLevel[]>(() =>
  buildCoreEnhance(detail.value?.extra_level),
)

/** 潜能影像档位（potential_detail 数据源，V2.5 激发潜能）；
 *  对 description 为空的档位（如档 I）用技能门控信息反推一句话概述 */
const potentialCinema = computed<PotentialCinema[]>(() =>
  synthesizePotentialCinema(
    skills.value,
    buildPotentialCinema(detail.value?.potential_detail),
    coreSkill.value,
    lang.value,
  ),
)

const awakenArt = computed(() => awakenArtSource(potentialCinema.value[0]?.image))
const awakenName = computed(() => awakenNameSource(potentialCinema.value[0]?.image))
const awakenCrop = computed(() => awakenCropPosition(potentialCinema.value[0]?.image))
const potentialGates = computed(() =>
  buildPotentialGates(skills.value, coreSkill.value, lang.value),
)

/* ---------- 绳网印象（partner_info 网络引语） ---------- */

const impressions = computed<string[]>(() =>
  (detail.value?.partner_info?.impressions ?? [])
    .map((t) => stripRichText(t))
    .filter(Boolean),
)

const voices = computed<string[]>(() => {
  const i = detail.value?.partner_info
  if (!i) return []
  return [i.impression_f, i.impression_m]
    .filter((t): t is string => !!t)
    .map((t) => stripRichText(t))
})

const hasImpressions = computed(
  () => impressions.value.length > 0 || voices.value.length > 0,
)

/* ---------- 角色介绍（profile_desc 摘要；过长故独立成块） ---------- */

const profileParas = computed<string[]>(() => {
  const t = detail.value?.partner_info?.profile_desc
  if (!t) return []
  return stripRichText(t)
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
})

/* ---------- 档案详情 ---------- */

/** 源数据生日既有 `02/20` 也有 `3/21`：统一补零为 `MM/DD`，同一张档案表内不混排 */
function padBirthday(value: string): string {
  const m = /^(\d{1,2})\s*\/\s*(\d{1,2})$/.exec(value.trim())
  return m ? `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}` : value
}

const dossier = computed(() => {
  const d = detail.value
  if (!d) return []
  const i = d.partner_info
  const campEntry = d.camp
  const campKey = campEntry ? Object.keys(campEntry)[0] : null
  const camp = campKey && campEntry ? String(campEntry[campKey]) : null

  const items: Array<{ k: string; v: string }> = []
  if (i?.full_name) items.push({ k: t.value.detail.fullName, v: i.full_name })
  if (i?.gender) items.push({ k: t.value.detail.gender, v: i.gender })
  if (i?.birthday) items.push({ k: t.value.detail.birthday, v: padBirthday(i.birthday) })
  if (i?.stature) items.push({ k: t.value.detail.height, v: `${i.stature}cm` })
  if (camp) items.push({ k: t.value.detail.camp, v: camp })
  if (hitText.value) items.push({ k: t.value.detail.attackType, v: hitText.value })
  return items
})

/* ---------- 区块导航（条件区块）+ scrollspy + reveal ---------- */

/** 技能子导航：各键位招式，映射为技能区块内锚点（skill-<key>） */
const skillChildren = computed<DetailSectionChild[]>(() =>
  skills.value.map((sk) => ({ id: `skill-${sk.key}`, label: sk.label })),
)

/** 区块导航：00 固定为封面锚点（AgentHead 根，标签仅角色名，省导航宽度），其余连续编号
 * 由添加序派生（与 DetailSection :no 同源，杜绝编号双份事实漂移） */
const navItems = computed(() => {
  const items: DetailSectionItem[] = [
    { id: 'head', no: '00', label: detail.value?.name ?? '' },
  ]
  let n = 0
  const add = (id: string, label: string, children?: DetailSectionChild[]) =>
    items.push({ id, no: String(++n).padStart(2, '0'), label, children })
  add('stats', t.value.detail.baseProps)
  if (coreSkill.value) add('core', t.value.detail.coreSkill)
  if (skills.value.length) add('skills', t.value.detail.skills, skillChildren.value)
  if (talents.value.length) add('talents', t.value.detail.mindscape)
  if (potentialCinema.value.length) add('potential', t.value.detail.potentialFootage)
  if (dossier.value.length) add('dossier', t.value.detail.profile)
  if (profileParas.value.length) add('profile', t.value.detail.intro)
  if (skinList.value.length) add('skins', t.value.detail.skins)
  if (hasImpressions.value) add('impressions', t.value.detail.impressions)
  return items
})

const { activeSection, revealDir: vReveal, noOf } = useDetailSections(navItems, status)

/** 相邻条目翻页：名录 Id 序（与名录页默认排序一致），名录走 api 缓存 */
const catAgents = catalogEntry('/agents')
const { prev: pagerPrev, next: pagerNext } = useDetailPager(catAgents, id, (r) =>
  pickName(r, lang.value),
)

/** 404 时返回名录 */
const backTo = computed(() => (detail.value ? undefined : '/agents'))

/** 首屏入场：骨架 → 逐条入场（与首页点卡那条路的降落编排同一套词汇）。
 *  在这里触发而不是在 DetailPage：只有视图自己知道"数据到了、首屏内容真的上屏了"。
 *  正在飞行（首页点卡进来）时 playLandingEntrance 会自己让位，不会两套编排打架。 */
watch(detail, (d) => {
  if (!d) return
  void nextTick(() => playLandingEntrance())
})
</script>

<template>
  <DetailPage
    back-to="/agents"
    :back-label="t.detail.backToAgents"
    :nav="detail ? navItems : []"
    :active="activeSection"
    :status="status"
    :error="error"
    :retry="reload"
    :fallback-to="backTo"
    :recent="{ entry: catAgents, id: () => String(id), label: () => detail?.name ?? '' }"
  >
    <template #skeleton>
      <DetailSkeleton />
    </template>

    <template v-if="detail">
      <!-- 封面锚点：00 导航直达；scrollspy 亦观察此 id（滚动回顶时高亮 00） -->
      <AgentHead
        id="head"
        :detail="detail"
        :signature-engine="signatureEngine"
        :signature-status="weaponStatus"
        @retry-signature="reloadWeapons"
      />

      <DetailSection v-reveal id="stats" :no="noOf('stats')" :title="t.detail.baseProps" en="Vitals">
        <StatLevelPanel
          :lv-label="`Lv.${charLevel}`"
          :meta="
            breakCount == null
              ? undefined
              : breakCount === 0
                ? t.detail.notBroken
                : fmt(t.detail.breakCount, { n: breakCount })
          "
        >
          <template #control>
            <LevelSlider
              v-model="charLevel"
              :min="CHAR_LEVEL_MIN"
              :max="CHAR_LEVEL_MAX"
              :label="t.detail.charLevel"
              :marks="levelMarks"
            />
          </template>
          <KeyValueGrid :items="stats" variant="ledger" :framed="false" />
        </StatLevelPanel>
      </DetailSection>

      <!-- 核心技：passive 数据源，独立区块（含基础/潜能版本与核心技强化档）；
      char-level 同步角色等级滑块，核心技强化档位按角色等级门槛解锁 -->
      <DetailSection
        v-if="coreSkill"
        v-reveal
        id="core"
        :no="noOf('core')"
        :title="t.detail.coreSkill"
        en="Core"
      >
        <CoreSkillGroup
          :row="coreSkill"
          v-model:level="levels.core.value"
          :enhance="coreEnhance"
          :cinema="potentialCinema"
          :char-level="charLevel"
          :variant="overrides.core ?? variant"
          :overridden="!!overrides.core"
          @update:variant="setVariant($event, 'core')"
        />
      </DetailSection>

      <DetailSection v-if="skills.length" v-reveal id="skills" :no="noOf('skills')" :title="t.detail.skills" en="Skills">
        <div class="preview-tools">
          <div v-if="potentialCinema.length" class="tool-group" role="group" :aria-label="t.detail.allPotential">
            <span>{{ t.detail.allPotential }}</span>
            <button type="button" :aria-pressed="variant === 'base'" @click="setVariant('base')">{{ t.detail.basePreview }}</button>
            <button type="button" :aria-pressed="variant === 'pot'" @click="setVariant('pot')">{{ t.detail.potentialAwaken }}</button>
            <button v-if="Object.keys(overrides).length" type="button" @click="setVariant(variant)">{{ t.detail.resetPreview }}</button>
          </div>
          <label class="tool-group">
            {{ t.detail.allLevels }}
            <select :value="uniformLevel ?? ''" class="mono" @change="setAllLevels(Number(($event.target as HTMLSelectElement).value))">
              <option disabled value="">{{ t.detail.mixedLevels }}</option>
              <option v-for="n in skillOptions" :key="n" :value="n">Lv.{{ n }}</option>
            </select>
          </label>
          <button type="button" :aria-expanded="!hideMetrics" @click="hideMetrics = !hideMetrics">
            {{ hideMetrics ? t.detail.showMetrics : t.detail.hideMetrics }}
          </button>
        </div>
        <!-- 锚点 id 直接挂在 SkillGroup 根上（Vue 属性继承）：技能组必须互为兄弟，
             组件内的 .skill-group + .skill-group 分隔规则才生效（勿再套包裹层） -->
        <SkillGroup
          v-for="sk in skills"
          :key="sk.key"
          :id="`skill-${sk.key}`"
          :row="sk"
          :glyph="sk.glyph"
          :srcs="sk.srcs"
          tabindex="-1"
          :level="levels[sk.key].value"
          :variant="overrides[sk.key] ?? variant"
          :overridden="!!overrides[sk.key]"
          :hide-metrics="hideMetrics"
          @update:variant="setVariant($event, sk.key)"
          :level-count="SKILL_LEVEL_CAP"
          :default-level="SKILL_LEVEL_DEFAULT"
          transpose
          segmented
          @update:level="levels[sk.key].value = $event ?? SKILL_LEVEL_DEFAULT"
        />
      </DetailSection>

      <DetailSection v-if="talents.length" v-reveal id="talents" :no="noOf('talents')" :title="t.detail.mindscape" en="Mindscape">
        <div class="preview-tools">
          <nav class="tool-group" :aria-label="t.detail.mindscape">
            <RouterLink
              v-for="row in talents"
              :key="row.no"
              :to="{ query: $route.query, hash: '#talent-' + row.no }"
              class="mono"
              :aria-current="$route.hash === '#talent-' + row.no ? 'location' : undefined"
              :aria-label="[row.no, stripRichText(row.name)].join(' ')"
            >{{ String(row.no).padStart(2, '0') }}</RouterLink>
          </nav>
          <button v-if="talents.some(row => row.desc2)" type="button" :aria-expanded="!hideNotes" @click="hideNotes = !hideNotes">
            {{ hideNotes ? t.detail.showNotes : t.detail.hideNotes }}
          </button>
        </div>
        <ol class="talents-list">
          <!-- 循环变量改名 row：本组件模板里的 `t` 是界面文案树（useUiText） -->
          <DescRow
            v-for="row in talents"
            :key="row.no"
            :id="'talent-' + row.no"
            tabindex="-1"
            :no="String(row.no).padStart(2, '0')"
            :title="row.name ? stripRichText(row.name) : t.common.unnamed"
            :html="richDesc(row.desc)"
            :text2="hideNotes ? undefined : stripRichText(row.desc2)"
            variant="talent"
          />
        </ol>
      </DetailSection>

      <DetailSection
        v-if="potentialCinema.length"
        v-reveal
        id="potential"
        :no="noOf('potential')"
        :title="t.detail.potentialFootage"
        en="Potential"
      >
        <PotentialCinemaGroup
          :cinema="potentialCinema"
          :gates="potentialGates"
          :art="awakenArt"
          :name="awakenName"
          :crop="awakenCrop"
        />
      </DetailSection>

      <DetailSection v-if="dossier.length" v-reveal seam id="dossier" :no="noOf('dossier')" :title="t.detail.profile" en="Dossier">
        <dl class="dossier mono">
          <div v-for="d in dossier" :key="d.k" class="d-item">
            <dt>{{ d.k }}</dt>
            <dd>{{ d.v }}</dd>
          </div>
        </dl>
      </DetailSection>

      <DetailSection v-if="profileParas.length" v-reveal id="profile" :no="noOf('profile')" :title="t.detail.intro" en="Profile">
        <div class="profile-body">
          <p v-for="(para, pi) in profileParas" :key="pi" class="profile-desc">{{ para }}</p>
        </div>
      </DetailSection>

      <DetailSection v-if="skinList.length" v-reveal id="skins" :no="noOf('skins')" :title="t.detail.skins" en="Outfits">
        <ul class="skin-list">
          <li v-for="(s, i) in skinList" :key="s.id" class="skin">
            <!-- figcaption 必须是 figure 的子元素（HTML 规范）；两栏栅格设在 figure 上 -->
            <figure class="skin-figure">
              <HollowImage
                :srcs="iconSources({ icon: s.img }, 'character')"
                :alt="s.name"
                :fallback="s.name"
                fit="contain"
                ratio="3 / 4"
              />
              <figcaption class="skin-info">
                <span class="skin-index mono">{{ fmt(t.detail.skinIndex, { n: String(i + 1).padStart(2, '0') }) }}</span>
                <h3 class="skin-name serif">{{ s.name || '—' }}</h3>
                <p v-if="s.desc" class="skin-desc">{{ stripRichText(s.desc) }}</p>
              </figcaption>
            </figure>
          </li>
        </ul>
      </DetailSection>

      <DetailSection
        v-if="hasImpressions"
        v-reveal
        id="impressions"
        :no="noOf('impressions')"
        :title="t.detail.impressions"
        en="Inter-Knot"
      >
        <ol class="im-list">
          <li v-for="(line, i) in impressions" :key="i" class="im-row">
            <span class="no mono" aria-hidden="true">{{ String(i + 1).padStart(2, '0') }}</span>
            <p class="im-text">{{ line }}</p>
          </li>
        </ol>
        <div v-if="voices.length" class="voices">
          <figure v-for="(v, i) in voices" :key="i" class="voice">
            <blockquote class="serif">「{{ v }}」</blockquote>
            <figcaption class="mono">VOICE · {{ String(i + 1).padStart(2, '0') }}</figcaption>
          </figure>
        </div>
      </DetailSection>
      </template>

      <DetailPager :prev="pagerPrev" :next="pagerNext" :entry="catAgents" />
    </DetailPage>
</template>

<style scoped>
.preview-tools,
.tool-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
}
.preview-tools {
  gap: 8px 20px;
  margin-bottom: var(--space-group);
  padding: 8px 0;
  border-block: var(--rule);
  font-size: var(--fs-small);
  color: var(--ink-2);
}
.preview-tools :is(button, a, select) {
  min-height: 36px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--ink-0);
  border-radius: 2px;
  cursor: pointer;
}
.preview-tools select {
  background: var(--bg-1);
  border: var(--rule);
}
.preview-tools > button {
  margin-inline-start: auto;
  color: var(--amber);
}
.preview-tools :is(button, a):hover,
.preview-tools [aria-pressed="true"],
.preview-tools a[aria-current="location"] {
  color: var(--amber-hi);
  background: var(--amber-dim);
}
.preview-tools [aria-pressed="true"] {
  border-bottom: 2px solid var(--amber);
}
.preview-tools nav {
  gap: 2px;
}
.preview-tools nav a {
  min-width: 36px;
}
@media (pointer: coarse) {
  .preview-tools :is(button, a, select) {
    min-height: 44px;
  }
}

/* ---------- 档案详情：hairline 网格小表，键浅值深、等宽数字 ---------- */

.dossier {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr));
  gap: 1px;
  background: var(--line-1); /* 网格线：gap + 底色充当 hairline */
  border: 1px solid var(--line-1);
  border-radius: 2px;
  overflow: hidden;
  font-variant-numeric: tabular-nums;
}

.d-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 14px 16px;
  background: var(--bg-1);
}

.d-item dt {
  font-size: var(--fs-nano);
  letter-spacing: 0.2em;
  color: var(--ink-2);
}

.d-item dd {
  font-size: var(--fs-md);
  letter-spacing: 0.03em;
  color: var(--ink-0);
}

/* ---------- 角色介绍：整篇双栏 + 标准 initial-letter 首字下沉
   用 CSS 标准属性 initial-letter（而非 float）：
   - 首字下沉天然与多栏 columns 协作，右栏顶行永远不空，零 artifact
   - 整篇持续双栏，不再切分为 lede/body，双栏结构不丢失
   - 不支持 initial-letter 的旧浏览器退化为 inline-block 放大（不 float） ---------- */

.profile-body {
  font-family: var(--serif);
  color: var(--ink-0);
  font-size: var(--fs-body);
  line-height: 2;
  letter-spacing: 0.012em;
  column-count: 2;
  column-gap: 3em;
  column-rule: 1px solid var(--line-1);
  max-width: none;
  text-wrap: pretty;
}

.profile-desc {
  text-indent: 2em;
  orphans: 3;
  widows: 3;
}

.profile-body > .profile-desc:first-child {
  text-indent: 0;
}

/* 标准首字下沉：放大 2.2 倍视觉尺寸，向下沉 2 行，琥珀色 */
.profile-body > .profile-desc:first-child::first-letter {
  font-family: inherit;
  color: var(--amber);
  font-weight: 500;
  initial-letter: 2.2 2;
  -webkit-initial-letter: 2.2 2;
  margin-right: 0.12em;
  /* 浏览器无 initial-letter 时的回退：大字号 inline，不使用 float 避免 columns artifact */
  @supports not ((initial-letter: 2 2) or (-webkit-initial-letter: 2 2)) {
    display: inline-block;
    font-size: 2.4em;
    line-height: 0.85;
    padding: 0.05em 0.08em 0 0;
    vertical-align: baseline;
  }
}

/* 窄屏回落：双栏并单栏，字号略调，首字下沉缩小 */
@media (max-width: 820px) {
  .profile-body {
    column-count: 1;
    column-gap: 0;
    column-rule: none;
    font-size: var(--fs-md);
    line-height: 2;
  }
  .profile-body > .profile-desc:first-child::first-letter {
    initial-letter: 2.5 2;
    -webkit-initial-letter: 2.5 2;
  }
}

/* ---------- talents ---------- */

.talents-list {
  list-style: none;
}

/* ---------- skins ---------- */

.skin-list {
  list-style: none;
}

.skin {
  padding: 18px 4px;
  border-bottom: var(--rule);
}

.skin:last-child {
  border-bottom: none;
}

/* 立绘主位 + 说明两栏：直立画幅完整呈现全身皮肤照（figcaption 是 figure 子元素，
   故两栏栅格/间距设在 figure 上，li 只负责列表分隔）。
   立绘列宽从 132px 提到 clamp(260px, 26vw, 400px)：皮肤立绘是 **原生尺寸（宽 756–2128）/ 均 259KB**
   的全身大图（解包母版转出，实测），按 132px 展示等于把一张大画印成邮票，区块右侧大片空白。
   说明文字另有 72ch 上限，不会随栏宽拉长。 */
.skin-figure {
  display: grid;
  grid-template-columns: clamp(260px, 26vw, 400px) minmax(0, 1fr);
  /* 文字与立绘垂直居中：立绘近 500px 高、说明常只有两三行，顶端对齐会让右栏大面积留白 */
  align-items: center;
  gap: clamp(20px, 3vw, 40px);
  margin: 0;
}

.skin-info {
  min-width: 0;
  padding-top: 2px;
}

.skin-index {
  display: block;
  font-size: var(--fs-micro);
  letter-spacing: 0.14em;
  color: var(--ink-2);
  margin-bottom: 7px;
}

.skin-name {
  font-size: var(--fs-lead);
  font-weight: 500;
  color: var(--ink-0);
  line-height: 1.4;
  margin-bottom: 8px;
}

.skin-desc {
  font-size: var(--fs-caption);
  color: var(--ink-2);
  line-height: 1.75;
  max-width: 72ch;
}

@media (max-width: 560px) {
  .skin {
    padding-block: 14px;
  }
  /* 手机单列：立绘在上、说明在下；立绘不占满整屏（留出上下文，避免「一屏一张图」） */
  .skin-figure {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }
  .skin-figure > :first-child {
    max-width: min(64vw, 280px);
  }
}

/* ---------- 绳网印象 ---------- */

.im-list {
  list-style: none;
}

.im-row {
  display: grid;
  grid-template-columns: 36px 1fr;
  gap: 14px;
  padding: 14px 4px;
  border-bottom: var(--rule);
}

.im-row .no {
  color: var(--ink-2);
  font-size: var(--fs-caption);
  padding-top: 3px;
}

.im-text {
  color: var(--ink-1);
  font-size: var(--fs-small);
  line-height: 1.85;
  max-width: 76ch;
  white-space: pre-line;
}

.voices {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
  gap: 24px;
  margin-top: 30px;
}

.voice {
  border-left: 1px solid var(--line-2);
  padding-left: 18px;
}

.voice blockquote {
  font-size: var(--fs-body);
  color: var(--ink-0);
  line-height: 1.9;
}

.voice figcaption {
  margin-top: 10px;
  font-size: var(--fs-nano);
  letter-spacing: 0.2em;
  color: var(--amber);
}
</style>



