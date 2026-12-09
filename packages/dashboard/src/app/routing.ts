import { legacyRedirect, matchRoute } from '../router'

export function normalizePath(path: string): string {
  return legacyRedirect(path) ?? path
}

export function isTraceList(path: string): boolean {
  return matchRoute(path.split('?')[0] ?? '/').page === 'traces'
}

export function initialPath(): string {
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
  const next = normalizePath(current)
  if (next !== current) window.history.replaceState({}, '', next)
  return next
}
