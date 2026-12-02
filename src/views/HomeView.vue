<script setup lang="ts">
import { computed } from 'vue'
import { useUiText } from '@/composables/useUiText'
import { usePageMeta } from '@/composables/usePageMeta'
import { useDataVersion } from '@/composables/useDataVersion'
import { useFeaturedAgents } from '@/composables/useFeaturedAgents'
import { latinDecor } from '@/utils/latinDecor'
import FeaturedDeck from '@/components/home/FeaturedDeck.vue'

usePageMeta()

const { t } = useUiText()

const LATIN_TITLE = 'Ropeweb Archive'
const latinTitle = computed(() => latinDecor(LATIN_TITLE, t.value.meta.siteName))

const { versionLabel } = useDataVersion()
const currentVersionLabel = computed(() => versionLabel('VER'))

const { featured, picks } = useFeaturedAgents()
</script>

<template>
  <div class="home">
    <div class="home-backdrop" aria-hidden="true" />

    <div class="wrap home-shell">
      <div class="plate-stage">
        <section v-if="picks.length" class="banners" aria-labelledby="h-today">
          <div v-reveal class="section-head" data-vt-block>
            <h2 id="h-today">{{ t.home.today }}</h2>
            <span class="en mono">Featured</span>
          </div>
          <FeaturedDeck :cards="featured" />
        </section>

        <section class="identity" aria-labelledby="h-hero">
          <h1 id="h-hero" v-reveal="420" class="page-title" data-vt-block>
            {{ t.meta.siteName }}
            <span v-if="latinTitle" class="title-en">{{ latinTitle }}</span>
          </h1>

          <div v-reveal="500" class="hero-meta mono" data-vt-block>
            <span class="meta-pair">
              <span>{{ t.home.clientData }}</span>
              <span class="dot" aria-hidden="true">·</span>
              <span>{{ t.home.alwaysUpdated }}</span>
            </span>
            <span class="dot meta-sep" aria-hidden="true">·</span>
            <span class="meta-pair">
              <span>{{ t.home.unofficial }}</span>
              <span class="dot" aria-hidden="true">·</span>
              <span class="hero-ver">{{ currentVersionLabel || 'VER ···' }}</span>
            </span>
          </div>

        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
:global(#main:has(> .eb-root > .home)) {
  display: flex;
  flex-direction: column;
}

:global(#main > .eb-root:has(> .home)) {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.home {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.home-backdrop {
  position: fixed;
  inset: 0;
  z-index: -1;
  background-image: linear-gradient(var(--scrim-3), var(--scrim-3)),
    var(--home-bg-image);
  background-size: auto, auto 100%;
  background-position: center top;
  background-repeat: no-repeat;
  pointer-events: none;
}

.home-shell {
  width: 100%;
}

.home-shell {
  --plate-h: clamp(220px, calc(100dvh - 506px), 620px);
}

.plate-stage {
  display: flex;
  flex-direction: column;
  width: min(100%, calc(var(--plate-h) * 2.36));
  padding-block: clamp(14px, 3vh, 34px);
}

.banners {
  width: 100%;
}

.banners :deep(.featured-deck) {
  --deck-max-h: var(--plate-h);
}

.banners :deep(.deck-frame) {
  margin-inline: 0;
}

.banners .section-head {
  margin-bottom: clamp(14px, 2vh, 22px);
}

.identity {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-2) clamp(24px, 4vw, 72px);
  margin-top: clamp(20px, 3.2vh, 36px);
}

.identity .page-title {
  font-size: var(--fs-section);
  letter-spacing: 0.03em;
}

.title-en {
  display: block;
  font-family: var(--mono);
  font-size: var(--fs-small);
  font-weight: 400;
  letter-spacing: 0.34em;
  text-transform: uppercase;
  color: var(--ink-2);
  margin-top: var(--space-1);
}

.hero-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  column-gap: var(--space-inline);
  row-gap: var(--space-1);
  font-size: var(--fs-caption);
  letter-spacing: 0.1em;
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}

.meta-pair {
  display: inline-flex;
  align-items: center;
  gap: var(--space-inline);
  white-space: nowrap;
}

.hero-meta .dot {
  color: var(--amber);
}

.hero-meta .hero-ver {
  color: var(--amber);
}

.identity .reveal,
.identity .reveal.revealed {
  transform: none;
}

@media (max-height: 820px) {
  .home-shell {
    --plate-h: clamp(200px, calc(100dvh - 452px), 620px);
  }

  .title-en {
    display: none;
  }
}

@media (max-width: 999px) {
  .identity {
    align-items: flex-start;
    flex-direction: column;
  }
}

@media (max-width: 430px) {
  .hero-meta {
    display: grid;
    row-gap: var(--space-1);
  }

  .meta-sep {
    display: none;
  }

  html:not(:lang(zh)) .hero-meta .dot {
    display: none;
  }

  html:not(:lang(zh)) .meta-pair {
    flex-wrap: wrap;
    white-space: normal;
    row-gap: 2px;
  }
}
</style>
