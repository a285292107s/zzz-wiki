<script setup lang="ts">
import { LAB_LABELS } from '@/data/formulaGuide'

defineProps<{ anchor: keyof typeof LAB_LABELS; lead: string }>()
</script>

<template>
  <details :id="anchor" class="lab" tabindex="-1">
    <summary class="lab-title">{{ LAB_LABELS[anchor] }}</summary>
    <p class="lab-lead">{{ lead }}</p>
    <slot />
  </details>
</template>

<style scoped>
.lab {
  border-top: var(--rule);
  padding-top: 24px;
  margin-bottom: var(--space-group);
}

.lab-title {
  cursor: pointer;
  font-family: var(--serif);
  font-weight: 500;
  font-size: var(--fs-lead);
  color: var(--ink-0);
}

.lab-lead {
  margin-top: 10px;
  max-width: 66ch;
  font-size: var(--fs-md);
  line-height: 1.85;
  color: var(--ink-1);
}
</style>
