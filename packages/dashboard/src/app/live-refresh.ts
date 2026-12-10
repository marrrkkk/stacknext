export interface LiveRefreshKeys {
  telemetry: number
  spans: number
  errors: number
  queries: number
}

export const ZERO_REFRESH_KEYS: LiveRefreshKeys = {
  telemetry: 0,
  spans: 0,
  errors: 0,
  queries: 0,
}

/** List pages re-render the most rows per tick, so they refresh half as often. */
export function isLiveListPath(path: string): boolean {
  const pathname = path.split(/[?#]/)[0] ?? '/'
  return /(^|\/)(traces|database)$/.test(pathname)
}

export function isLiveRowTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(
      target.closest(
        '.table tbody tr, .timeline__row, .latency-chart__item, .list-row, .coverage-table tbody tr',
      ),
    )
  )
}
