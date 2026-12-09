'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { MoonIcon, SunIcon } from './icons'
import { navPillClass } from './styles'

type Mode = 'dark' | 'light'

const STORAGE_KEY = 'stacknext-site-theme'
const EVENT = 'stacknext-site-theme-change'

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange)
  return () => window.removeEventListener(EVENT, onChange)
}

function getSnapshot(): Mode {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
}

function getServerSnapshot(): Mode {
  return 'dark'
}

export function ThemeToggle(): React.ReactElement {
  const mode = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  // The inline script in the layout sets the theme before hydration, but
  // React hydration can strip the attribute. Restore it from storage (or
  // the dark default) if it is gone, then nudge the store so the label and
  // icon match the DOM after a reload.
  useEffect(() => {
    if (!document.documentElement.dataset.theme) {
      let initial: Mode = 'dark'
      try {
        const stored = localStorage.getItem(STORAGE_KEY)
        if (stored === 'light' || stored === 'dark') initial = stored
      } catch {
        // Storage blocked: keep the dark default from the inline script.
      }
      document.documentElement.dataset.theme = initial
    }
    window.dispatchEvent(new Event(EVENT))
  }, [])

  const toggle = (): void => {
    const next: Mode = mode === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    window.dispatchEvent(new Event(EVENT))
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // The choice still applies for this page view when storage is blocked.
    }
  }

  const label = mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'

  return (
    <button
      className={`${navPillClass} cursor-pointer gap-[7px] font-sans text-[13px] leading-none max-[540px]:gap-[3px] max-[540px]:px-[7px]`}
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
    >
      {mode === 'dark' ? (
        <SunIcon width={18} height={18} className="max-[540px]:size-[14px]" />
      ) : (
        <MoonIcon width={18} height={18} className="max-[540px]:size-[14px]" />
      )}
      <span className="max-[540px]:hidden">{mode === 'dark' ? 'Light' : 'Dark'}</span>
    </button>
  )
}
