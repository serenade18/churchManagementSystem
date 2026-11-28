import { useEffect, useState, type CSSProperties } from 'react'

// The landing pages' entrance motion (classes in index.css). Everything here is for people who
// haven't asked their device for less motion; for everyone else the page simply appears.

/** When an animated element starts (see .mk-rise, .mk-word and [data-reveal] in index.css). */
export const delay = (ms: number) => ({ '--delay': `${ms}ms` }) as CSSProperties

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Show each [data-reveal] element once it scrolls into view (and at once without IntersectionObserver). */
export function useReveal() {
  useEffect(() => {
    const items = document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-shown])')
    const show = (el: Element) => el.setAttribute('data-shown', '')
    if (!('IntersectionObserver' in window)) { items.forEach(show); return }
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (entry.isIntersecting) { show(entry.target); observer.unobserve(entry.target) }
    }), { rootMargin: '0px 0px -8% 0px', threshold: 0.1 })
    items.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }) // after every render: content fetched later (directory cards, projects) gets revealed too
}

/** A headline whose words rise into place one after another (``from``: the first word's place in the line). */
export function Words({ text, from = 0, className }: { text: string; from?: number; className?: string }) {
  return (
    <>
      {text.split(/\s+/).filter(Boolean).map((word, i, all) => (
        <span key={i}>
          <span className={`mk-word ${className || ''}`} style={{ '--i': from + i } as CSSProperties}>{word}</span>
          {i < all.length - 1 ? ' ' : ''}
        </span>
      ))}
    </>
  )
}

/** A number that counts up from zero when it first appears (straight to the value without motion). */
export function CountUp({ value, start = 0, duration = 1400, format = (n: number) => n.toLocaleString('en-KE') }: {
  value: number; start?: number; duration?: number; format?: (n: number) => string
}) {
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0))
  useEffect(() => {
    if (reducedMotion()) { setShown(value); return }
    let frame = 0
    const timer = window.setTimeout(() => {
      const t0 = performance.now()
      const tick = (now: number) => {
        const p = Math.min((now - t0) / duration, 1)
        setShown(Math.round(value * (1 - (1 - p) ** 3))) // eases out, slowing into the value
        if (p < 1) frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }, start)
    return () => { clearTimeout(timer); cancelAnimationFrame(frame) }
  }, [value, start, duration])
  return <span className="tabular-nums">{format(shown)}</span>
}
