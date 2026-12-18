<script setup lang="ts">
import { computed } from 'vue'
import { zoneById, type Zone } from '@/data/formulaGuide'
import FormulaMath from './FormulaMath.vue'
import ZoneRuler from './ZoneRuler.vue'

const props = defineProps<{ ids: string[] }>()

const zones = computed(() =>
  props.ids.map((id) => zoneById(id)).filter((z): z is Zone => Boolean(z)),
)

</script>

<template>
  <div class="ledger">
    <article v-for="zone in zones" :id="`z-${zone.id}`" :key="zone.id" class="zone" tabindex="-1">
      <header class="z-head">
        <h3 class="z-name">{{ zone.name }}</h3>
        <span v-for="band in zone.bands" :key="band.label" class="z-range mono">
          {{ band.label }}　×{{ band.min }} – ×{{ band.max }}
        </span>
      </header>
      <div class="z-math"><FormulaMath :tokens="zone.formula" size="lg" /></div>
      <p class="z-summary">{{ zone.summary }}</p>
      <details v-if="zone.variants?.length || zone.facts?.length || zone.traps?.length">
        <summary>{{ zone.variants?.length ? '分项公式与说明' : '适用条件与例外' }}</summary>
        <ZoneRuler v-if="zone.bands && zone.bands.length > 1" :bands="zone.bands" :axis-max="5" />
        <ul v-if="zone.variants?.length" class="z-variants">
          <li v-for="v in zone.variants" :key="v.label" class="z-variant">
            <span class="v-label mono">{{ v.label }}</span>
            <FormulaMath :tokens="v.formula" size="sm" />
          </li>
        </ul>

        <dl v-if="zone.facts?.length" class="z-facts">
          <div v-for="f in zone.facts" :key="f.k" class="z-fact">
            <dt>{{ f.k }}</dt>
            <dd>{{ f.v }}</dd>
          </div>
        </dl>

        <ul v-if="zone.traps?.length" class="z-traps">
          <li v-for="(t, i) in zone.traps" :key="i">{{ t }}</li>
        </ul>
      </details>
    </article>
  </div>
</template>

<style scoped>
.zone {
  padding: 24px 0;
  border-top: var(--rule);
}

.z-range, summary {
  color: var(--ink-2);
  font-size: var(--fs-caption);
}

summary {
  cursor: pointer;
  width: fit-content;
  padding: 10px 0 4px;
}

summary:hover, details[open] summary {
  color: var(--amber-hi);
}

.z-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
}

.z-name {
  font-family: var(--serif);
  font-weight: 500;
  font-size: var(--fs-subhead);
  letter-spacing: 0.01em;
  color: var(--ink-0);
}

.z-summary {
  margin-top: 8px;
  max-width: 64ch;
  font-size: var(--fs-md);
  line-height: 1.85;
  color: var(--ink-1);
}

.z-math {
  margin-top: 14px;
  padding: 10px 14px;
  border-left: 1px solid var(--line-2);
  background: var(--bg-2);
}

.z-variants {
  margin-top: 10px;
  padding-left: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.z-variant {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
}

.v-label {
  flex: none;
  min-width: 52px;
  font-size: var(--fs-nano);
  letter-spacing: 0.14em;
  color: var(--ink-2);
}

.z-facts {
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 66ch;
}

.z-fact {
  display: grid;
  grid-template-columns: 118px minmax(0, 1fr);
  gap: 4px 14px;
  align-items: baseline;
}

.z-fact dt {
  font-size: var(--fs-caption);
  letter-spacing: 0.08em;
  color: var(--ink-2);
}

.z-fact dd {
  font-size: var(--fs-small);
  line-height: 1.8;
  color: var(--ink-1);
}

.z-traps {
  margin-top: 14px;
  max-width: 66ch;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.z-traps li {
  position: relative;
  padding-left: 20px;
  font-size: var(--fs-small);
  line-height: 1.8;
  color: var(--ink-1);
}

.z-traps li::before {
  content: '—';
  position: absolute;
  left: 0;
  top: 0;
  font-family: var(--mono);
  font-size: var(--fs-caption);
  color: var(--amber);
}

@media (max-width: 600px) {
  .z-fact {
    grid-template-columns: 1fr;
    gap: 2px;
  }
}
</style>
