import type { Directive } from 'vue'

const observers = new WeakMap<HTMLElement, ResizeObserver>()
const listeners = new WeakMap<HTMLElement, () => void>()

export const scrollRegion: Directive<HTMLElement, string> = {
  mounted(el, binding) {
    el.setAttribute('role', 'region')
    el.setAttribute('aria-label', binding.value)
    const sync = () => {
      const overflow = el.scrollWidth > el.clientWidth + 1
      if (overflow) el.setAttribute('tabindex', '0')
      else el.removeAttribute('tabindex')
      el.toggleAttribute('data-scrollable', overflow)
      el.toggleAttribute('data-at-start', el.scrollLeft <= 1)
      el.toggleAttribute('data-at-end', el.scrollLeft + el.clientWidth >= el.scrollWidth - 1)
    }
    sync()
    const onScroll = () => sync()
    el.addEventListener('scroll', onScroll, { passive: true })
    listeners.set(el, onScroll)
    const observer = new ResizeObserver(sync)
    observer.observe(el)
    observers.set(el, observer)
  },
  unmounted(el) {
    observers.get(el)?.disconnect()
    observers.delete(el)
    const onScroll = listeners.get(el)
    if (onScroll) {
      el.removeEventListener('scroll', onScroll)
      listeners.delete(el)
    }
  },
}
