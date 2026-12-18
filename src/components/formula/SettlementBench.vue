<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  bonusZone,
  chainProduct,
  critExpectation,
  critZone,
  DEFENSE_FORMULA,
  defenseZone,
  enemyDefense,
  effectiveDefense,
  formatFactor,
  formatInt,
  formatPercent,
  formatStat,
  pierceBonusZone,
  pierceTradeoff,
  resistZone,
  stunVulnerabilityZone,
  vulnerabilityZone,
} from '@/domain/combatMath'
import LevelSlider from '@/components/detail/LevelSlider.vue'
import { ENEMY_PRESETS, type EnemyPresetId } from '@/data/formulaGuide'

type EnemyId = EnemyPresetId
type Key =
  | 'atk'
  | 'piercePower'
  | 'ratio'
  | 'bonus'
  | 'critRate'
  | 'critDmg'
  | 'pierceBonus'
  | 'pen'
  | 'defDown'
  | 'res'
  | 'vuln'
  | 'stunRate'

interface Row {
  key: Key
  label: string
  min: number
  max: number
  step: number
  fmt: (v: number) => string
}

interface Group {
  id: 'base' | 'attacker' | 'defender' | 'window'
  label: string
  rows: Row[]
}

const ENEMIES = ENEMY_PRESETS

const INITIAL: Record<Key, number> = {
  atk: 2000,
  piercePower: 2000,
  ratio: 500,
  bonus: 120,
  critRate: 60,
  critDmg: 120,
  pierceBonus: 60,
  pen: 0,
  defDown: 0,
  res: 0,
  vuln: 0,
  stunRate: 100,
}

const state = reactive({ ...INITIAL })
const pierceMode = ref(false)
const enemyId = ref<EnemyId>('boss')
const stunned = ref(false)

const signedPercent = (v: number) => `${v > 0 ? '+' : ''}${v}%`

const FACTOR_DIGITS = 4
const fmtFactor = (value: number) => formatFactor(value, FACTOR_DIGITS)

const GROUPS: Group[] = [
  {
    id: 'base',
    label: '基础',
    rows: [
      { key: 'atk', label: '攻击力', min: 500, max: 4000, step: 50, fmt: (v) => formatInt(v) },
      { key: 'ratio', label: '技能倍率', min: 50, max: 2000, step: 10, fmt: (v) => `${v}%` },
    ],
  },
  {
    id: 'attacker',
    label: '攻方',
    rows: [
      { key: 'bonus', label: '增伤区', min: 0, max: 600, step: 5, fmt: (v) => fmtFactor(bonusZone(v / 100)) },
      { key: 'critRate', label: '暴击率', min: 0, max: 100, step: 1, fmt: (v) => `${v}%` },
      { key: 'critDmg', label: '暴击伤害', min: 50, max: 500, step: 5, fmt: (v) => `${v}%` },
    ],
  },
  {
    id: 'defender',
    label: '受方',
    rows: [
      { key: 'pen', label: '穿透率', min: 0, max: 100, step: 1, fmt: (v) => `${v}%` },
      { key: 'defDown', label: '减防', min: 0, max: 100, step: 1, fmt: (v) => `${v}%` },
      { key: 'res', label: '敌人抗性', min: -60, max: 60, step: 5, fmt: signedPercent },
    ],
  },
  {
    id: 'window',
    label: '敌人状态',
    rows: [
      { key: 'vuln', label: '减易伤', min: -100, max: 100, step: 5, fmt: signedPercent },
    ],
  },
]

const PIERCE_ROW: Row = {
  key: 'pierceBonus',
  label: '贯穿增伤',
  min: 0,
  max: 900,
  step: 5,
  fmt: (v) => fmtFactor(pierceBonusZone(v / 100)),
}

const STUN_ROW: Row = {
  key: 'stunRate',
  label: '失衡易伤加成',
  min: 0,
  max: 200,
  step: 5,
  fmt: (v) => `${v}%`,
}

const visibleGroups = computed<Group[]>(() =>
  GROUPS.map((group) => {
    if (group.id === 'base' && pierceMode.value) {
      return { ...group, rows: group.rows.map((r): Row => r.key === 'atk' ? { ...r, key: 'piercePower', label: '贯穿力' } : r) }
    }
    if (group.id === 'attacker' && pierceMode.value) {
      return { ...group, rows: [...group.rows, PIERCE_ROW] }
    }
    if (group.id === 'defender' && pierceMode.value) {
      return { ...group, rows: group.rows.filter((r) => r.key === 'res') }
    }
    if (group.id === 'window' && stunned.value) {
      return { ...group, rows: [...group.rows, STUN_ROW] }
    }
    return group
  }),
)

const enemy = computed(() => ENEMIES.find((e) => e.id === enemyId.value) ?? ENEMIES[2])
const enemyDef = computed(() => enemyDefense(enemy.value.base1))
const defenseInputs = computed(() => ({
  defUp: enemy.value.shield ? DEFENSE_FORMULA.shieldDefenseMultiplier - 1 : 0,
  defDown: state.defDown / 100,
  penRate: state.pen / 100,
}))
const enemyDefText = computed(() => formatStat(effectiveDefense(enemyDef.value, defenseInputs.value), 2))
const shieldTakenDown = computed(() =>
  enemy.value.shield ? DEFENSE_FORMULA.shieldDamageTakenDown : 0,
)

const base = computed(() => (pierceMode.value ? state.piercePower : state.atk) * (state.ratio / 100))
const bonusFactor = computed(() => bonusZone(state.bonus / 100))
const critExpect = computed(() => critExpectation(state.critRate / 100, state.critDmg / 100))
const critHit = computed(() => critZone(state.critDmg / 100))
const defenseFactor = computed(() =>
  defenseZone(enemyDef.value, defenseInputs.value),
)
const resistFactor = computed(() => resistZone(state.res / 100))
const vulnFactor = computed(() => vulnerabilityZone(state.vuln / 100, shieldTakenDown.value))
const stunFactor = computed(() => stunVulnerabilityZone(stunned.value, stunned.value ? state.stunRate / 100 : 0))
const pierceFactor = computed(() => pierceBonusZone(state.pierceBonus / 100))

interface Gate {
  id: string
  name: string
  factor: number
}

const gates = computed<Gate[]>(() => [
  { id: 'bonus', name: '增伤区', factor: bonusFactor.value },
  { id: 'crit', name: '暴击区（期望）', factor: critExpect.value },
  pierceMode.value
    ? { id: 'pierce', name: '贯穿增伤区', factor: pierceFactor.value }
    : { id: 'def', name: '防御区', factor: defenseFactor.value },
  { id: 'res', name: '抗性区', factor: resistFactor.value },
  { id: 'vuln', name: '减易伤区', factor: vulnFactor.value },
  { id: 'stun', name: '失衡易伤区', factor: stunFactor.value },
  { id: 'special', name: '特殊乘区', factor: 1 },
])

const total = computed(() => chainProduct(gates.value.map((g) => g.factor)))
const expectDamage = computed(() => base.value * total.value)
const critDamage = computed(() => base.value * (total.value / critExpect.value) * critHit.value)

const trimmed = computed(() => {
  const notes: string[] = []
  if (state.bonus / 100 > 5) notes.push('增伤区达上限 ×6')
  if (pierceMode.value && state.pierceBonus / 100 > 8) notes.push('贯穿增伤区达上限 ×9')
  if (state.vuln / 100 - shieldTakenDown.value < -0.8) notes.push('减易伤区达下限 ×0.2')
  return notes
})

function barStyle(factor: number) {
  const width = Math.max(-50, Math.min(50, (Math.log2(factor) / 4) * 100))
  return width >= 0
    ? { left: '50%', width: `${width}%` }
    : { right: '50%', width: `${-width}%` }
}

type PresetId = 'reset' | 'pen' | 'stun' | 'shield'

const PRESET_PEN = 24

const PRESETS: { id: PresetId; label: string }[] = [
  { id: 'reset', label: '重置' },
  { id: 'pen', label: '24% 穿透率' },
  { id: 'stun', label: '失衡窗口' },
  { id: 'shield', label: '持秽盾首领' },
]

function isPresetOn(id: PresetId): boolean {
  if (id === 'pen') return !pierceMode.value && state.pen === PRESET_PEN
  if (id === 'stun') return stunned.value
  if (id === 'shield') return enemyId.value === 'shield'
  return false
}

function selectEnemy(id: EnemyId) {
  enemyId.value = id
  if (enemy.value.shield) stunned.value = false
}

function applyPreset(id: PresetId) {
  if (id === 'reset') {
    Object.assign(state, INITIAL)
    pierceMode.value = false
    enemyId.value = 'boss'
    stunned.value = false
    return
  }
  if (id === 'pen') state.pen = PRESET_PEN
  if (id === 'stun' && !enemy.value.shield) stunned.value = true
  if (id === 'shield') selectEnemy('shield')
}

const penTradeoff = computed(() =>
  pierceTradeoff(enemyDef.value, defenseInputs.value),
)

const presetNotes = computed<{ id: string; text: string }[]>(() => {
  const notes: { id: string; text: string }[] = []
  if (isPresetOn('pen')) {
    const t = penTradeoff.value
    notes.push({
      id: 'pen',
      text: `24% 穿透率即驱动盘 V 位主词条：防御区 ${fmtFactor(t.zoneBefore)} → ${fmtFactor(t.zoneAfter)}，这一刀多打 ${formatPercent(t.gain)}。`,
    })
  }
  if (isPresetOn('stun')) {
    notes.push({
      id: 'stun',
      text: `失衡窗口：敌人处于失衡，失衡易伤区 ${fmtFactor(stunFactor.value)}。`,
    })
  }
  if (isPresetOn('shield')) {
    notes.push({
      id: 'shield',
      text: pierceMode.value
        ? `贯穿伤害跳过防御区。秽盾仍提供 25% 减伤，减易伤区 ${fmtFactor(vulnFactor.value)}。`
        : `持秽盾首领：防御加成 80%，另有 ${Math.round(shieldTakenDown.value * 100)}% 减伤，防御区 ${fmtFactor(defenseFactor.value)}、减易伤区 ${fmtFactor(vulnFactor.value)}。`,
    })
  }
  return notes
})
</script>

<template>
  <section class="bench" aria-label="伤害试算">
    <header class="bench-head">
      <p class="bench-intro">双方均按 60 级计算。常规伤害使用攻击力，贯穿伤害使用贯穿力。</p>
      <div class="bench-modes" role="group" aria-label="伤害类型">
        <button
          type="button"
          class="seg mono"
          :class="{ on: !pierceMode }"
          :aria-pressed="!pierceMode"
          @click="pierceMode = false"
        >常规伤害</button>
        <button
          type="button"
          class="seg mono"
          :class="{ on: pierceMode }"
          :aria-pressed="pierceMode"
          @click="pierceMode = true"
        >贯穿伤害</button>
      </div>
    </header>

    <div class="bench-body">
      <div class="bench-controls">
        <div class="presets" role="group" aria-label="预设情境">
          <button
            v-for="p in PRESETS"
            :key="p.id"
            type="button"
            class="seg mono"
            :disabled="(p.id === 'pen' && pierceMode) || (p.id === 'stun' && enemy.shield)"
            :class="{ on: isPresetOn(p.id) }"
            :aria-pressed="p.id === 'reset' ? undefined : isPresetOn(p.id)"
            @click="applyPreset(p.id)"
          >{{ p.label }}</button>
        </div>
        <p class="preset-note">
          <span v-for="n in presetNotes" :key="n.id">
            {{ n.text }}
            <RouterLink
              v-if="n.id === 'pen'"
              :to="{ hash: '#defense-lab' }"
              class="preset-link"
            >看「穿透率与防御区」</RouterLink>
          </span>
          <span v-if="!presetNotes.length && pierceMode">贯穿伤害不受穿透率和减防影响。请直接填写面板贯穿力。</span>
          <span v-else-if="!presetNotes.length">
            驱动盘 V 位可选 24% 穿透率（
            <RouterLink :to="{ hash: '#defense-lab' }" class="preset-link">完整取舍</RouterLink>
            ），仅影响经过防御区的伤害。
          </span>
        </p>

        <div v-for="group in visibleGroups" :key="group.id" class="ctl-group">
          <p class="ctl-group-label mono">{{ group.label }}</p>

          <div v-if="group.id === 'defender'" class="ctl-enemies-row">
            <div class="ctl-enemies" role="group" aria-label="敌人档次">
              <button
                v-for="e in ENEMIES"
                :key="e.id"
                type="button"
                class="seg"
                :class="{ on: enemyId === e.id }"
                :aria-pressed="enemyId === e.id"
                @click="selectEnemy(e.id)"
              >{{ e.name }}</button>
            </div>
            <p class="ctl-hint mono">{{ enemy.note }}<span v-if="!pierceMode">，有效防御 {{ enemyDefText }}</span></p>
          </div>

          <div v-if="group.id === 'window'" class="ctl">
            <div class="ctl-head">
              <span class="ctl-label">是否失衡</span>
              <button
                type="button"
                class="seg mono"
                role="switch"
                :disabled="enemy.shield"
                :aria-checked="stunned"
                @click="stunned = !stunned"
              >{{ stunned ? '失衡中' : '未失衡' }}</button>
            </div>
            <p class="ctl-hint">
              {{ enemy.shield ? '秽盾存在时，失衡比例最高为 99.5%，无法进入失衡。' : stunned ? '填写加成值。例如失衡条显示 150% 时，填 50%。' : '按「未失衡时失衡易伤」计，默认 0，本区 ×1。' }}
            </p>
          </div>

          <div v-for="row in group.rows" :key="row.key" class="ctl">
            <label class="ctl-head" :for="`bench-${row.key}`">
              <span class="ctl-label">{{ row.label }}</span>
              <span class="ctl-value mono">{{ row.fmt(state[row.key]) }}</span>
            </label>
            <LevelSlider
              :id="`bench-${row.key}`"
              v-model="state[row.key]"
              :min="row.min"
              :max="row.max"
              :step="row.step"
              :label="row.label"
              :value-text="row.fmt(state[row.key])"
            />
          </div>

          <p v-if="group.id === 'window' && shieldTakenDown" class="ctl-hint">
            秽盾目标另有 {{ Math.round(shieldTakenDown * 100) }}% 减伤，已计入本区。
          </p>
        </div>
      </div>

      <div class="bench-output">
        <p class="out-mode mono">{{ pierceMode ? '贯穿伤害' : '常规伤害' }} · 期望伤害</p>
        <output class="out-value mono">{{ formatInt(expectDamage) }}</output>
        <p class="out-sub">
          暴击时 <span class="mono">{{ formatInt(critDamage) }}</span>
          <span class="sep" aria-hidden="true">·</span>
          基础伤害 <span class="mono">{{ formatInt(base) }}</span>
          <span class="sep" aria-hidden="true">·</span>
          总倍率 <span class="mono">{{ fmtFactor(total) }}</span>
        </p>

        <ol class="gates">
          <li v-for="g in gates" :key="g.id" class="gate">
            <span class="g-name">{{ g.name }}</span>
            <span class="g-factor mono">{{ fmtFactor(g.factor) }}</span>
            <span class="g-bar" aria-hidden="true">
              <i class="g-datum" />
              <i class="g-fill" :class="{ loss: g.factor < 1 }" :style="barStyle(g.factor)" />
            </span>
          </li>
        </ol>
        <p class="gates-legend">
          横条自中心 ×1 起算：向右放大，向左衰减；长度取对数，×2 与 ×0.5 等长。
        </p>

        <p v-if="trimmed.length" class="out-warn" role="status">
          有效范围已截断：{{ trimmed.join('；') }}。
        </p>
        <p class="out-foot">
          期望值以（1 + 暴击率 × 暴击伤害）折算暴击区。距离衰减按站桩（×1）计入，特殊乘区恒为 ×1；
          远程代理人拉开距离时低于 1。
        </p>
        <p class="out-hint">
          读数越过有效范围后不再变化，超出的加成不计入结算。
        </p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.bench {
  border: var(--rule);
  padding: clamp(16px, 2.4vw, 26px);
  margin-bottom: var(--space-group);
}

.bench-head {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.bench-intro {
  max-width: 62ch;
  font-size: var(--fs-small);
  line-height: 1.8;
  color: var(--ink-1);
}

.bench-modes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.seg {
  font-size: var(--fs-caption);
  letter-spacing: 0.06em;
  color: var(--ink-1);
  background: transparent;
  border: 1px solid var(--line-1);
  border-radius: 2px;
  padding: 5px 10px;
  min-height: 24px;
  transition: color var(--t-fast) var(--ease), border-color var(--t-fast) var(--ease),
    background var(--t-fast) var(--ease);
  cursor: pointer;
}

.seg.on {
  color: var(--ink-0);
  border-color: var(--amber);
  background: var(--amber-dim);
}

@media (hover: hover) {
  .seg:hover {
    color: var(--ink-0);
    border-color: var(--line-2);
  }
}

.bench-body {
  display: grid;
  gap: clamp(20px, 3vw, 32px);
  margin-top: 20px;
}

.bench-controls {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.ctl-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ctl-group-label {
  font-size: var(--fs-nano);
  letter-spacing: 0.18em;
  color: var(--ink-2);
  padding-bottom: 6px;
  border-bottom: 1px solid var(--line-0);
}

.ctl {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ctl-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.ctl-label {
  font-size: var(--fs-caption);
  letter-spacing: 0.06em;
  color: var(--ink-1);
}

.ctl-value {
  font-size: var(--fs-small);
  color: var(--ink-0);
  font-variant-numeric: tabular-nums;
}

.ctl-enemies-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ctl-enemies {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ctl-hint {
  font-size: var(--fs-nano);
  letter-spacing: 0.04em;
  line-height: 1.6;
  color: var(--ink-2);
}

.seg:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding-top: 4px;
}

.preset-note {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-top: 8px;
  max-width: 62ch;
  font-size: var(--fs-caption);
  line-height: 1.7;
  color: var(--ink-2);
}

.preset-link {
  color: var(--ink-0);
  border-bottom: 1px dotted var(--line-2);
  transition: color var(--t-fast) var(--ease), border-color var(--t-fast) var(--ease);
}

.preset-link:hover,
.preset-link:focus-visible {
  color: var(--amber-hi);
  border-color: var(--amber);
}

.bench-output {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.out-mode {
  font-size: var(--fs-nano);
  letter-spacing: 0.2em;
  color: var(--ink-2);
}

.out-value {
  font-size: var(--fs-display);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.01em;
  color: var(--ink-0);
  line-height: 1.1;
}

.out-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  font-size: var(--fs-small);
  color: var(--ink-1);
  line-height: 1.7;
}

.out-sub .sep {
  color: var(--line-2);
}

.gates {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(112px, 1fr));
  gap: 10px 16px;
  margin-top: 14px;
  padding-top: 14px;
  border-top: var(--rule);
}

.gate {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.g-name {
  font-size: var(--fs-nano);
  letter-spacing: 0.08em;
  color: var(--ink-2);
}

.g-factor {
  font-size: var(--fs-body);
  color: var(--ink-0);
  font-variant-numeric: tabular-nums;
}

.g-bar {
  position: relative;
  display: block;
  height: 10px;
}

.g-bar::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 1px;
  background: var(--line-0);
}

.g-datum {
  position: absolute;
  left: 50%;
  top: 0;
  bottom: 0;
  width: 1px;
  background: var(--line-2);
}

.g-fill {
  position: absolute;
  top: 2px;
  bottom: 2px;
  background: var(--amber);
}

.g-fill.loss {
  background: var(--ink-1);
}

.gates-legend {
  margin-top: 8px;
  max-width: 62ch;
  font-size: var(--fs-nano);
  line-height: 1.8;
  color: var(--ink-2);
}

.out-warn {
  margin-top: 10px;
  padding: 8px 10px;
  border-left: 2px solid var(--amber);
  background: var(--bg-2);
  font-size: var(--fs-caption);
  line-height: 1.7;
  color: var(--ink-1);
}

.out-foot,
.out-hint {
  margin-top: 12px;
  max-width: 62ch;
  font-size: var(--fs-caption);
  line-height: 1.8;
  color: var(--ink-2);
}

.out-hint {
  font-size: var(--fs-nano);
  letter-spacing: 0.02em;
}

@media (min-width: 900px) {
  .bench-body {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  .bench-output {
    padding-left: clamp(20px, 3vw, 36px);
    border-left: 1px solid var(--line-0);
  }
}
</style>
