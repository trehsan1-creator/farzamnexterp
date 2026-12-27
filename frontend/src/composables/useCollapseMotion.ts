import { onBeforeUnmount } from 'vue'

type Done = () => void

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function durationMs(el: Element): number {
  const raw = getComputedStyle(el).getPropertyValue('--fz-motion-duration-control').trim()
  const value = Number.parseFloat(raw)
  if (!Number.isFinite(value)) return 150
  return raw.endsWith('s') && !raw.endsWith('ms') ? value * 1000 : value
}

function easing(el: Element): string {
  return getComputedStyle(el).getPropertyValue('--fz-motion-ease').trim() || 'cubic-bezier(0.22, 1, 0.36, 1)'
}

/**
 * Height-auto collapse/expand for conditional form sections using the Web
 * Animations API (`<Transition :css="false">`). Reduced motion resolves
 * synchronously so conditional fields appear/disappear without delay.
 */
export function useCollapseMotion() {
  const active = new Map<Element, Animation>()

  function stop(el: Element) {
    const animation = active.get(el)
    if (!animation) return
    active.delete(el)
    animation.cancel()
  }

  function play(el: Element, frames: Keyframe[], done: Done) {
    stop(el)
    let settled = false
    const animation = el.animate(frames, { duration: durationMs(el), easing: easing(el) })
    active.set(el, animation)
    animation.addEventListener('finish', () => {
      if (settled) return
      settled = true
      if (active.get(el) === animation) active.delete(el)
      done()
    })
    animation.addEventListener('cancel', () => {
      if (settled) return
      settled = true
      if (active.get(el) === animation) active.delete(el)
    })
  }

  function boxFrames(el: HTMLElement, opening: boolean): Keyframe[] {
    const style = getComputedStyle(el)
    const height = el.getBoundingClientRect().height
    const expanded: Keyframe = {
      height: `${height}px`,
      opacity: 1,
      marginBlockStart: style.marginBlockStart,
      marginBlockEnd: style.marginBlockEnd,
      paddingBlockStart: style.paddingBlockStart,
      paddingBlockEnd: style.paddingBlockEnd,
      borderBlockStartWidth: style.borderBlockStartWidth,
      borderBlockEndWidth: style.borderBlockEndWidth,
      overflow: 'hidden'
    }
    const collapsed: Keyframe = {
      height: '0px',
      opacity: 0,
      marginBlockStart: '0px',
      marginBlockEnd: '0px',
      paddingBlockStart: '0px',
      paddingBlockEnd: '0px',
      borderBlockStartWidth: '0px',
      borderBlockEndWidth: '0px',
      overflow: 'hidden'
    }
    return opening ? [collapsed, expanded] : [expanded, collapsed]
  }

  function onEnter(el: Element, done: Done) {
    if (prefersReducedMotion() || typeof el.animate !== 'function') {
      done()
      return
    }
    play(el, boxFrames(el as HTMLElement, true), done)
  }

  function onLeave(el: Element, done: Done) {
    if (prefersReducedMotion() || typeof el.animate !== 'function') {
      done()
      return
    }
    // Read the current height before cancelling any in-flight animation.
    play(el, boxFrames(el as HTMLElement, false), done)
  }

  function onCancel(el: Element) {
    stop(el)
  }

  onBeforeUnmount(() => {
    for (const animation of active.values()) animation.cancel()
    active.clear()
  })

  return { onEnter, onLeave, onCancel }
}
