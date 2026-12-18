<script setup lang="ts">
import { computed } from 'vue'
import { useUiText } from '@/composables/useUiText'
import { usePageMeta } from '@/composables/usePageMeta'
import { useDataVersion } from '@/composables/useDataVersion'
import { modeAspect } from '@/utils/cameraRect'
import { DECK_MAX_WIDTH, useFeaturedAgents } from '@/composables/useFeaturedAgents'
import { latinDecor } from '@/utils/latinDecor'
import FeaturedDeck from '@/components/home/FeaturedDeck.vue'

usePageMeta()

const { t } = useUiText()

const LATIN_TITLE = 'Ropeweb Archive'
const latinTitle = computed(() => latinDecor(LATIN_TITLE, t.value.meta.siteName))

const { versionLabel } = useDataVersion()
const currentVersionLabel = computed(() => versionLabel('VER'))

const { featured, date } = useFeaturedAgents()
const issueDate = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map((n) => String(n).padStart(2, '0'))
  .join('-')
</script>

<template>
  <div class="home">
    <div class="home-backdrop" aria-hidden="true" />
    <div
      class="wrap home-shell"
      :style="{ '--deck-aspect': modeAspect('hero'), '--deck-limit': DECK_MAX_WIDTH + 'px' }"
    >
      <div class="masthead" v-reveal data-vt-block>
        <h1 id="h-hero" class="page-title">
          {{ t.meta.siteName }}
          <span v-if="latinTitle" class="title-en mono">{{ latinTitle }}</span>
        </h1>
        <div class="edition mono">
          <span>{{ t.home.clientData }}</span>
          <span>{{ t.home.unofficial }}</span>
          <RouterLink class="hero-ver" to="/updates">
            {{ currentVersionLabel || 'VER ···' }} · {{ t.updates.title }} →
          </RouterLink>
        </div>
      </div>

      <section v-if="featured.length" aria-labelledby="h-today">
        <div v-reveal class="feature-heading" data-vt-block>
          <h2 id="h-today">{{ t.home.today }}</h2>
          <span class="mono" aria-hidden="true">Featured</span>
          <time class="mono" :datetime="issueDate">{{ issueDate.replaceAll('-', ' . ') }}</time>
        </div>
        <FeaturedDeck :cards="featured" />
      </section>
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
  background-image: linear-gradient(var(--scrim-4), var(--scrim-4)),
    var(--home-bg-image);
  background-size: auto, cover;
  background-position: center top;
  background-repeat: no-repeat;
  pointer-events: none;
}

.home-shell {
  --plate-width: clamp(830px, (100dvh - 420px) * var(--deck-aspect), var(--deck-limit));
  max-width: min(var(--wrap-max), calc(var(--plate-width) + 2 * var(--pad-page)));
  padding-block: clamp(24px, 4vh, 56px);
}

.masthead,
.feature-heading,
.edition {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
}

.masthead {
  justify-content: space-between;
  gap: 12px 28px;
  margin-bottom: clamp(22px, 3.6vh, 42px);
}

.page-title {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px 22px;
  letter-spacing: 0.055em;
}

.title-en,
.feature-heading .mono {
  font-size: var(--fs-micro);
  font-weight: 400;
  text-transform: uppercase;
}

.title-en {
  color: var(--amber);
  letter-spacing: 0.32em;
}

.edition {
  gap: 12px;
  font-size: var(--fs-caption);
  color: var(--ink-1);
}

.edition > * + * {
  border-left: 1px solid var(--line-2);
  padding-left: 12px;
}

.hero-ver {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  color: var(--amber);
  letter-spacing: 0.1em;
}

.hero-ver:hover {
  color: var(--amber-hi);
  text-decoration: underline;
  text-underline-offset: 4px;
}

.feature-heading {
  gap: 14px;
  margin-bottom: 12px;
  color: var(--ink-1);
}

.feature-heading::before {
  content: '';
  width: 4px;
  height: 14px;
  background: var(--amber);
}

.feature-heading h2 {
  font: 500 var(--fs-subhead)/1.3 var(--serif);
  letter-spacing: 0.08em;
  color: var(--ink-0);
}

.feature-heading .mono {
  letter-spacing: 0.2em;
}

.feature-heading::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--line-2);
}

.feature-heading time {
  order: 1;
}

@media (max-width: 860px) {
  .home-shell {
    --plate-width: min(496px, max(320px, (100dvh - 375px) * 0.8));
    padding-block: 22px;
  }

  .masthead {
    margin-bottom: 18px;
  }

  .page-title {
    display: block;
  }

  .title-en {
    display: block;
    margin-top: 6px;
    font-size: var(--fs-nano);
    letter-spacing: 0.2em;
  }

  .edition span {
    display: none;
  }

  .edition .hero-ver {
    padding: 0;
    border: 0;
  }

  .feature-heading {
    gap: 10px;
    margin-bottom: 10px;
  }

  .feature-heading .mono {
    font-size: var(--fs-nano);
    letter-spacing: 0.1em;
  }
}
</style>
