import {
  createContext,
  type ReactElement,
  type ReactNode,
} from 'react'


export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}
export type Tone = 'good' | 'warn' | 'bad' | 'muted' | 'accent'
export type StatusKind =
  | 'observed'
  | 'not-observed'
  | 'unknown'
  | 'unsupported'
  | 'active'
  | 'configured'
  | 'error'
  | 'warning'
  | 'info'
  | 'neutral'
export function Kbd({ children }: { children: ReactNode }): ReactElement {
  return <kbd className="kbd">{children}</kbd>
}
const MOD_KEY =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
    ? '⌘'
    : 'Ctrl'
export function shortcutLabel(key: string): string {
  return MOD_KEY === '⌘' ? `⌘${key}` : `Ctrl ${key}`
}
interface PageChrome {
  breadcrumb: HTMLElement | null
  projectName: string
}
export const PageChromeContext = createContext<PageChrome>({
  breadcrumb: null,
  projectName: '',
})
