import {
  classifySpanCategory,
  type StackNextSpan,
  type StackNextSpanCategory,
} from '@stacknext/core'

export interface SpanRow {
  span: StackNextSpan
  depth: number
  hasChildren: boolean
  collapsed: boolean
}

export type CategoryFilter = 'all' | StackNextSpanCategory | 'error'

export const CATEGORY_FILTERS: Array<{ key: CategoryFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'framework', label: 'Framework' },
  { key: 'app', label: 'App' },
  { key: 'database', label: 'Database' },
  { key: 'fetch', label: 'Fetch' },
  { key: 'error', label: 'Errors' },
]

export function spanTree(spans: StackNextSpan[]): {
  roots: StackNextSpan[]
  children: Map<string, StackNextSpan[]>
} {
  const ids = new Set(spans.map((span) => span.spanId))
  const children = new Map<string, StackNextSpan[]>()
  const roots: StackNextSpan[] = []
  for (const span of spans) {
    const parent =
      span.parentSpanId && ids.has(span.parentSpanId) ? span.parentSpanId : undefined
    if (!parent) {
      roots.push(span)
    } else {
      const list = children.get(parent) ?? []
      list.push(span)
      children.set(parent, list)
    }
  }
  return { roots, children }
}

export function sortSpans(list: StackNextSpan[]): StackNextSpan[] {
  return [...list].sort(
    (a, b) => a.startTime - b.startTime || a.spanId.localeCompare(b.spanId),
  )
}

export function orderedRows(spans: StackNextSpan[], collapsed: Set<string>): SpanRow[] {
  const { roots, children } = spanTree(spans)
  const rows: SpanRow[] = []
  const seen = new Set<string>()
  const visit = (span: StackNextSpan, depth: number): void => {
    if (seen.has(span.spanId)) return
    seen.add(span.spanId)
    const childList = sortSpans(children.get(span.spanId) ?? [])
    const isCollapsed = collapsed.has(span.spanId)
    rows.push({
      span,
      depth,
      hasChildren: childList.length > 0,
      collapsed: isCollapsed,
    })
    if (isCollapsed) {
      const markSeen = (child: StackNextSpan): void => {
        if (seen.has(child.spanId)) return
        seen.add(child.spanId)
        for (const descendant of children.get(child.spanId) ?? []) markSeen(descendant)
      }
      for (const child of childList) markSeen(child)
      return
    }
    for (const child of childList) visit(child, Math.min(depth + 1, 12))
  }
  for (const root of sortSpans(roots)) visit(root, 0)
  for (const span of sortSpans(spans)) {
    if (!seen.has(span.spanId)) visit(span, 0)
  }
  return rows
}

export function categoryOf(span: StackNextSpan): StackNextSpanCategory {
  return classifySpanCategory(span)
}

export function barTone(span: StackNextSpan): string {
  if (span.status === 'error') return 'timeline__bar--error'
  switch (categoryOf(span)) {
    case 'framework':
      return 'timeline__bar--framework'
    case 'app':
      return 'timeline__bar--app'
    case 'database':
      return 'timeline__bar--database'
    case 'fetch':
      return 'timeline__bar--fetch'
  }
}

export function matchesCategory(span: StackNextSpan, filter: CategoryFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'error') return span.status === 'error'
  return categoryOf(span) === filter
}

export function searchableText(span: StackNextSpan): string {
  return [
    span.name,
    span.nextSpanName,
    span.nextSpanType,
    span.nextRoute,
    span.nextPage,
    span.route,
    span.spanId,
    span.kind,
    span.status,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

export function ancestorsOf(spans: StackNextSpan[], ids: Set<string>): Set<string> {
  const byId = new Map(spans.map((span) => [span.spanId, span]))
  const visible = new Set(ids)
  for (const id of ids) {
    let parent = byId.get(id)?.parentSpanId
    const guard = new Set<string>()
    while (parent && !guard.has(parent)) {
      guard.add(parent)
      visible.add(parent)
      parent = byId.get(parent)?.parentSpanId
    }
  }
  return visible
}

export function focusAdjacentRow(
  current: HTMLElement,
  delta: number | 'first' | 'last',
): void {
  const container = current.closest('.timeline__rows')
  if (!container) return
  const rows = [...container.querySelectorAll<HTMLElement>('.timeline__row')]
  if (rows.length === 0) return
  const index = rows.indexOf(current)
  const target =
    delta === 'first'
      ? 0
      : delta === 'last'
        ? rows.length - 1
        : Math.max(0, Math.min(rows.length - 1, index + delta))
  rows[target]?.focus()
}
